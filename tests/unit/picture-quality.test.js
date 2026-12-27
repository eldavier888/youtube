const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = file => fs.readFileSync(path.join(__dirname, '../../js&css/web-accessible', file), 'utf8').replace(/\r\n/g, '\n');
const PLAYER = read('www.youtube.com/player.js');
const SIZE_CODE = PLAYER.slice(PLAYER.indexOf('ImprovedTube.qualityForPlayerSize = function'), PLAYER.indexOf('ImprovedTube.qualityAutoSizeUpdate = function'));
const CHECK_CODE = PLAYER.slice(PLAYER.indexOf('ImprovedTube.qualityExtraCheck = function'), PLAYER.indexOf('/*---', PLAYER.indexOf('ImprovedTube.qualityExtraCheck = function')));

function qualityHarness({width = 1920, height = 1080, storage = {}} = {}) {
	const video = {getBoundingClientRect: () => ({width, height})};
	const context = {
		console: {log: jest.fn()},
		window: {devicePixelRatio: 1},
		location: {href: 'https://www.youtube.com/watch?v=a'},
		document: {querySelector: () => null},
		ImprovedTube: {storage, elements: {video}, qualityAutoSizeUpdate: jest.fn()}
	};
	vm.createContext(context);
	vm.runInContext(SIZE_CODE + CHECK_CODE, context);
	return context;
}

describe('one step sharper than needed', () => {
	const pick = (width, height, storage) => qualityHarness({width, height, storage}).ImprovedTube.qualityForPlayerSize();

	test('asks for one step more from 720p up, never above 2160p', () => {
		expect(pick(1280, 720)).toBe('hd1080');
		expect(pick(1920, 1080)).toBe('hd1440');
		expect(pick(2560, 1440)).toBe('hd2160');
		expect(pick(3840, 2160)).toBe('hd2160');
		expect(pick(7680, 4320)).toBe('highres');
		expect(pick(426, 240)).toBe('small');
	});

	test('switched off: exactly the matching quality', () => {
		expect(pick(1920, 1080, {player_quality_extra: false})).toBe('hd1080');
	});

	const played = (total, dropped, videoHeight = 1440) => ({videoHeight, getVideoPlaybackQuality: () => ({totalVideoFrames: total, droppedVideoFrames: dropped})});

	test('steps back for this video when frames drop, and stays back', () => {
		const context = qualityHarness(), it = context.ImprovedTube;
		it.qualityExtraCheck(played(100, 0));
		expect(it.qualityExtraCheck(played(700, 60))).toBe(true);
		expect(it.qualityAutoSizeUpdate).toHaveBeenCalledTimes(1);
		expect(it.qualityForPlayerSize()).toBe('hd1080');
		context.location.href = 'https://www.youtube.com/watch?v=b';
		expect(it.qualityForPlayerSize()).toBe('hd1440');
	});

	test('smooth playback, a quality switch or a new video never triggers it', () => {
		const it = qualityHarness().ImprovedTube;
		it.qualityExtraCheck(played(100, 0));
		expect(it.qualityExtraCheck(played(700, 5))).toBe(false);
		expect(it.qualityExtraCheck(played(1300, 200, 2160))).toBe(false);
		expect(it.qualityExtraCheck(played(50, 40, 2160))).toBe(false);
	});
});

describe('Enhanced renderer frame-rate guard', () => {
	function renderer() {
		const context = {self: {}, console: {log: jest.fn(), warn: jest.fn()}};
		vm.createContext(context);
		vm.runInContext(read('video-filters-engine.js'), context);
		context.ImprovedTube.elements = {};
		return context.ImprovedTube;
	}
	// plays `seconds` at 60 fps delivered, `drawnPerSecond` drawn; true if the guard fired
	function play(gl, seconds, drawnPerSecond) {
		for (let t = 0; t <= seconds * 1000; t += 50) {
			if (gl.guardStep(t, Math.floor(t * 0.06), Math.floor(t * drawnPerSecond / 1000))) return true;
		}
		return false;
	}

	test('fires when the picture cannot keep up, not when it can', () => {
		expect(play(renderer().glVideo, 10, 60)).toBe(false);
		expect(play(renderer().glVideo, 10, 57)).toBe(false);
		expect(play(renderer().glVideo, 10, 9)).toBe(true);
	});

	test('one short hiccup is not enough', () => {
		expect(play(renderer().glVideo, 3, 9)).toBe(false);
	});

	test('time in a hidden tab does not count', () => {
		const gl = renderer().glVideo;
		gl.guardStep(0, 0, 0);
		expect(gl.guardStep(60000, 3600, 0)).toBe(false);
		expect(gl._guard.slow).toBe(0);
	});

	test('first fewer pixels, then the standard filters, and only for that video', () => {
		const it = renderer(), gl = it.glVideo, video = {currentSrc: 'blob:1'};
		it.videoFilters = jest.fn();
		gl.draw = jest.fn();
		gl._levelSrc = 'blob:1';
		gl.stepDown();
		expect(gl.draw).toHaveBeenCalledTimes(1);
		expect(gl.tooSlowFor(video)).toBe(false);
		gl.stepDown();
		expect(it.videoFilters).toHaveBeenCalledTimes(1);
		expect(gl.tooSlowFor(video)).toBe(true);
		expect(gl.tooSlowFor({currentSrc: 'blob:2'})).toBe(false);
	});
});

describe('Enhanced renderer draws every new video frame', () => {
	function loop({VideoFrame} = {}) {
		const raf = [], noop = () => {};
		const context = {self: {}, console, performance: {now: () => 0}, VideoFrame, requestAnimationFrame: fn => raf.push(fn),
			window: {addEventListener: noop, removeEventListener: noop}, document: {addEventListener: noop, removeEventListener: noop}};
		vm.createContext(context);
		vm.runInContext(read('video-filters-engine.js'), context);
		const gl = context.ImprovedTube.glVideo, callbacks = [];
		const video = {readyState: 4, paused: false, currentTime: 0, stamp: 0, counter: 1,
			getVideoPlaybackQuality: () => ({totalVideoFrames: video.counter}),
			requestVideoFrameCallback: fn => callbacks.push(fn)};
		gl.video = video;
		gl.draw = jest.fn();
		gl.loop();
		return {gl, video, callbacks, tick: () => raf.pop()()};
	}

	test('follows the frame timestamp even while the frame counter stands still', () => {
		const h = loop({VideoFrame: function (v) { this.timestamp = v.stamp; this.close = () => {}; }});
		for (let i = 1; i <= 5; i++) { h.video.stamp = i; h.tick(); h.tick(); } // two refreshes per frame
		expect(h.gl.draw).toHaveBeenCalledTimes(5);
		expect(h.callbacks).toHaveLength(0);
	});

	test('unreadable frames: uses the counter and stays subscribed until stopped', () => {
		const h = loop({VideoFrame: function () { throw new Error('SecurityError'); }});
		h.tick();
		h.video.counter = 2;
		h.tick();
		expect(h.gl.draw).toHaveBeenCalledTimes(2);
		expect(h.callbacks).toHaveLength(1);
		h.callbacks[0]();
		expect(h.callbacks).toHaveLength(2);
		h.gl.stop();
		h.callbacks[1]();
		expect(h.callbacks).toHaveLength(2);
	});
});
