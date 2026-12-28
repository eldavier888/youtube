const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = file => fs.readFileSync(path.join(__dirname, '../../js&css/web-accessible', file), 'utf8');

function load({gpu = {}, storage = {}, withModel = true} = {}) {
	const context = {
		self: {}, console: {log: jest.fn(), warn: jest.fn()}, navigator: {gpu}, window: {devicePixelRatio: 1},
		performance: {now: () => 0}, atob: s => Buffer.from(s, 'base64').toString('binary')
	};
	context.self.ImprovedTube = {storage, elements: {}, videoFilters: jest.fn()};
	vm.createContext(context);
	vm.runInContext(read('video-restore.js'), context);
	if (withModel) vm.runInContext(read('video-restore-model.js'), context);
	return context.ImprovedTube;
}
const video = (w, h, shownW = 1920, shownH = 1080) => ({videoWidth: w, videoHeight: h, currentSrc: 'blob:1', getBoundingClientRect: () => ({width: shownW, height: shownH})});

describe('old video restoration', () => {
	test('only for videos up to 480p that are shown enlarged', () => {
		const r = load().restore;
		expect(r.wanted(video(256, 144))).toBe(true);
		expect(r.wanted(video(320, 240))).toBe(true);
		expect(r.wanted(video(640, 360))).toBe(true);
		expect(r.wanted(video(854, 480))).toBe(true);
		expect(r.wanted(video(1280, 720))).toBe(false);
		expect(r.wanted(video(640, 360, 640, 360))).toBe(false);
		expect(r.wanted(video(0, 0))).toBe(false);
		expect(r.wanted(null)).toBe(false);
	});

	test('switch off, no WebGPU or no weights: never used', () => {
		expect(load({storage: {player_restore_old_videos: false}}).restore.wanted(video(640, 360))).toBe(false);
		expect(load({gpu: null}).restore.wanted(video(640, 360))).toBe(false);
		expect(load({withModel: false}).restore.wanted(video(640, 360))).toBe(false);
	});

	test('gives up for one video, starts again on the next', () => {
		const r = load().restore, v = video(640, 360);
		r.giveUp(v);
		expect(r.wanted(v)).toBe(false);
		v.currentSrc = 'blob:2';
		expect(r.wanted(v)).toBe(true);
	});

	test('the weights file fits the network exactly', () => {
		const r = load().restore, net = r.unpack(r.model), C = net.C, sizes = net.layers.map(l => l.map(x => x.full.length));
		expect(net.layers).toHaveLength(net.N + 2);
		expect(sizes[0]).toEqual([9 * 4 * C, C]);
		for (let i = 1; i <= net.N; i++) expect(sizes[i]).toEqual([9 * C * C, C]);
		expect(sizes[net.N + 1]).toEqual([9 * C * 28, 28]);
		expect(net.layers.flat().reduce((n, x) => n + x.full.length, 0) * 2).toBe(Buffer.from(r.model.data, 'base64').length);
		expect(net.layers.flat().every(x => x.full.every(Number.isFinite))).toBe(true);
	});

	test('too slow means the graphics card, compared with the time between frames', () => {
		const r = load().restore;
		r.cost = 17;
		expect(r.tooSlow(1000 / 30)).toBe(false);
		expect(r.tooSlow(1000 / 60)).toBe(true);
		expect(r.tooSlow(undefined)).toBe(true);
	});

	test('16-bit numbers are decoded correctly', () => {
		const data = Buffer.from(new Uint16Array([0x3C00, 0xC000, 0x3555, 0x0001, 0, 0x7BFF]).buffer).toString('base64');
		const [k, b] = load().restore.unpack({C: 4, N: 0, sizes: [[4, 2]], data}).layers[0];
		expect([...k.full]).toEqual([1, -2, expect.closeTo(1 / 3, 3), expect.closeTo(2 ** -24, 10)]);
		expect([...b.full]).toEqual([0, 65504]);
	});

	test('waits for the graphics card instead of queueing frames, and a failure falls back quietly', () => {
		const it = load(), r = it.restore, waiting = [];
		r.net = {run: jest.fn(), canvas: {width: 1920, height: 1080}, device: {queue: {onSubmittedWorkDone: () => ({then: done => waiting.push(done)})}}};
		r.inFlight = 0; r.cost = 0;
		for (let i = 0; i < 3; i++) expect(r.frame(video(640, 360))).toBe(r.net.canvas);
		expect(r.frame(video(640, 360))).toBe('busy');
		waiting[0]();
		expect(r.frame(video(640, 360))).toBe(r.net.canvas);
		waiting[1]();
		r.net.run = () => { throw new Error('lost'); };
		expect(r.frame(video(640, 360))).toBe(null);
		expect(r.wanted(video(640, 360))).toBe(false);
		expect(it.videoFilters).toHaveBeenCalled();
	});
});

describe('Enhanced renderer with restoration', () => {
	test('a video that was loaded before the extension is still picked up', () => {
		jest.useFakeTimers();
		const context = {self: {}, console: {log: jest.fn()}, setTimeout, clearTimeout, window: {addEventListener: jest.fn()}, document: {addEventListener: jest.fn()}};
		vm.createContext(context);
		vm.runInContext(read('video-filters-engine.js'), context);
		context.ImprovedTube.elements = {};
		context.ImprovedTube.videoFilters = jest.fn();
		context.ImprovedTube.videoFiltersWatch();
		jest.advanceTimersByTime(400);
		expect(context.ImprovedTube.videoFilters).toHaveBeenCalledTimes(1);
		jest.useRealTimers();
		const init = read('init.js'), start = init.indexOf('ImprovedTube.init = function');
		expect(init.slice(init.indexOf('this.videoFiltersWatch()', start), init.indexOf('this.pageType();', start))).toContain('videoFiltersWatch');
	});

	test('too slow: restoration goes first, the filters stay', () => {
		const context = {self: {}, console: {log: jest.fn(), warn: jest.fn()}};
		vm.createContext(context);
		vm.runInContext(read('video-filters-engine.js'), context);
		const it = context.ImprovedTube, gl = it.glVideo;
		it.elements = {};
		it.restore = {giveUp: jest.fn(), tooSlow: jest.fn(() => false)};
		it.videoFilters = jest.fn();
		gl.video = {currentSrc: 'a'};
		gl.params = {restore: true};
		gl.frameTime = 33;
		gl.stepDown(); // frames missing, but the graphics card is quick enough: the page was busy
		expect(it.restore.tooSlow).toHaveBeenCalledWith(33);
		expect(it.restore.giveUp).not.toHaveBeenCalled();
		it.restore.tooSlow = () => true;
		gl.stepDown();
		expect(it.restore.giveUp).toHaveBeenCalledWith(gl.video);
		expect(it.videoFilters).toHaveBeenCalledTimes(1);
		expect(gl.level || 0).toBe(0);
	});
});
