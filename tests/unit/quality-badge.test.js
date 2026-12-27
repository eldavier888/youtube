const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SOURCE = fs.readFileSync(
	path.join(__dirname, '../../js&css/web-accessible/www.youtube.com/player.js'),
	'utf8'
);

// Cut one section out of player.js: from `startText` up to the comment block that holds `endText`
function slice(startText, endText) {
	const start = SOURCE.indexOf(startText);
	const endMarker = SOURCE.indexOf(endText, start);
	if (start < 0 || endMarker < 0) throw new Error('Section not found: ' + startText);
	const end = SOURCE.lastIndexOf('/*---', endMarker);
	return SOURCE.slice(start, end > start ? end : endMarker);
}

const BADGE_CODE = slice('/*------------------------------------------------------------------------------\nQUALITY BADGE', 'HOVER PREVIEW QUALITY');
const SIZE_CODE = slice('ImprovedTube.qualityForPlayerSize = function', 'ImprovedTube.qualityAutoSizeUpdate = function');
const FULLSCREEN_CODE = slice('ImprovedTube.playerQualityFullScreen = function', 'FIT TO WINDOW + FULLSCREEN: PREFER 4K');

function fakePlayer({label, level, stats, className = 'html5-video-player'} = {}) {
	const listeners = {};
	const player = {
		className,
		dataset: {},
		children: [],
		getPlaybackQualityLabel: () => (typeof label === 'function' ? label() : label),
		getPlaybackQuality: () => level,
		getStatsForNerds: () => (typeof stats === 'function' ? stats() : stats),
		addEventListener: (name, fn) => { (listeners[name] = listeners[name] || []).push(fn); },
		appendChild: el => { if (el.parentNode !== player) { player.children.push(el); el.parentNode = player; } },
		listeners
	};
	return player;
}

function badgeHarness({player, setting} = {}) {
	const timers = [];
	const observers = [];
	let badge = null;
	const context = {
		Object, String, Number, RegExp, console,
		setTimeout: (fn, delay) => { timers.push({fn, delay}); return timers.length; },
		clearTimeout: () => {},
		MutationObserver: function (callback) {
			this.observe = (target, options) => { observers.push({callback, target, options}); };
		},
		document: {
			getElementById: id => (id === 'it-quality-badge' ? badge : null),
			createElement: () => {
				badge = {id: '', textContent: '', parentNode: null, style: {cssText: '', opacity: '', display: ''}};
				return badge;
			}
		},
		ImprovedTube: {elements: {player}, storage: setting === undefined ? {} : {player_quality_badge: setting}}
	};
	vm.createContext(context);
	vm.runInContext(BADGE_CODE, context);
	return {
		it: context.ImprovedTube,
		timers,
		observers,
		badge: () => badge,
		runTimers: () => { while (timers.length) timers.shift().fn(); }
	};
}

const text = player => badgeHarness({player}).it.qualityBadgeText(player);

describe('quality badge text', () => {
	test('the reported case: hd2160, AV1 (format 401), 50 fps', () => {
		expect(text(fakePlayer({label: '2160p50', level: 'hd2160', stats: {codecs: 'av01.0.13M.08 (401) / opus (251)', resolution: '3840x2160@50 / 3840x2160@50'}})))
			.toBe('2160p50 · AV1');
	});

	test('every quality level YouTube can report gets a real name when the label is missing', () => {
		const expected = {
			tiny: '144p', small: '240p', medium: '360p', large: '480p', hd720: '720p', hd1080: '1080p',
			hd1440: '1440p', hd2160: '2160p', hd2880: '2880p', highres: '4320p'
		};
		Object.keys(expected).forEach(level => {
			expect(text(fakePlayer({label: null, level}))).toBe(expected[level]);
		});
	});

	test.each([
		[null], [undefined], ['null'], ['undefined'], ['NaN'], [''], ['   '], [0], [2160], [{}], [[]], [true]
	])('a broken label (%p) never reaches the badge; the level name is used instead', label => {
		const result = text(fakePlayer({label, level: 'hd2160', stats: {codecs: 'vp09.00.51.08', resolution: '3840x2160@60'}}));
		expect(result).toBe('2160p60 · VP9');
		expect(result).not.toMatch(/null|undefined|NaN|object/i);
	});

	test.each([
		[null], [undefined], ['null'], ['undefined'], ['auto'], ['unknown'], [''], [0], [{}], ['toString'], ['constructor']
	])('no real quality yet (level %p, no label) gives no text at all', level => {
		expect(text(fakePlayer({label: null, level, stats: {codecs: 'av01.0.13M.08'}}))).toBe('');
	});

	test('high frame rate and HDR labels are kept', () => {
		expect(text(fakePlayer({label: '2160p60 HDR', level: 'hd2160', stats: {codecs: 'vp09.02.51.10.01.09.16.09.00', color: 'bt2020 / smpte2084'}})))
			.toBe('2160p60 · VP9 · HDR');
		expect(text(fakePlayer({label: '1440p60', level: 'hd1440'}))).toBe('1440p60');
		expect(text(fakePlayer({label: '720p50', level: 'hd720'}))).toBe('720p50');
		expect(text(fakePlayer({label: '4320p60 HDR', level: 'highres'}))).toBe('4320p60 · HDR');
		expect(text(fakePlayer({label: '1080p Premium', level: 'hd1080', stats: {codecs: 'avc1.640028'}}))).toBe('1080p · H.264');
	});

	test('HDR is detected from the codec or colour info even without a label', () => {
		expect(text(fakePlayer({label: undefined, level: 'hd1440', stats: {codecs: 'vp09.02.50.10', resolution: '2560x1440@60'}}))).toBe('1440p60 · VP9 · HDR');
		expect(text(fakePlayer({label: undefined, level: 'hd2160', stats: {codecs: 'av01.0.13M.10', color: 'bt2020 / arib-std-b67', resolution: '3840x2160@30'}}))).toBe('2160p · AV1 · HDR');
	});

	test('30 fps and below add no frame-rate suffix', () => {
		expect(text(fakePlayer({label: null, level: 'hd1080', stats: {resolution: '1920x1080@30'}}))).toBe('1080p');
		expect(text(fakePlayer({label: null, level: 'hd1080', stats: {resolution: '1920x1080@24'}}))).toBe('1080p');
	});

	test('broken stats (null fields, wrong types, a thrown error) do no harm', () => {
		expect(text(fakePlayer({label: '1080p60', level: 'hd1080', stats: {codecs: null, color: undefined, resolution: 12}}))).toBe('1080p60');
		expect(text(fakePlayer({label: '1080p60', level: 'hd1080', stats: 'null'}))).toBe('1080p60');
		expect(text(fakePlayer({label: '1080p60', level: 'hd1080', stats: () => { throw new Error('not ready'); }}))).toBe('1080p60');
		expect(text(fakePlayer({label: () => { throw new Error('not ready'); }, level: 'hd1080'}))).toBe('1080p');
	});

	test('a player without the quality functions gives no text', () => {
		const h = badgeHarness({player: {}});
		expect(h.it.qualityBadgeText({})).toBe('');
		expect(h.it.qualityBadgeText(null)).toBe('');
	});
});

describe('quality badge on the page', () => {
	test('shows the quality top-left, not over the top-right buttons', () => {
		const player = fakePlayer({label: '2160p50', level: 'hd2160', stats: {codecs: 'av01.0.13M.08'}});
		const h = badgeHarness({player});
		h.it.qualityBadgeShow();
		const badge = h.badge();
		expect(badge.textContent).toBe('2160p50 · AV1');
		expect(badge.style.opacity).toBe('1');
		expect(badge.style.cssText).toMatch(/left:12px/);
		expect(badge.style.cssText).toMatch(/top:12px/);
		expect(badge.style.cssText).not.toMatch(/right:/);
		expect(player.children).toEqual([badge]);
	});

	test('sits below the title in fullscreen', () => {
		const player = fakePlayer({label: '1080p', level: 'hd1080', className: 'html5-video-player ytp-fullscreen ytp-big-mode'});
		const h = badgeHarness({player});
		h.it.qualityBadgeShow();
		expect(h.badge().style.cssText).toMatch(/top:84px/);
	});

	test('with a broken label and no level it creates no badge at all', () => {
		const player = fakePlayer({label: 'null', level: undefined});
		const h = badgeHarness({player});
		h.it.qualityBadgeShow();
		expect(h.badge()).toBe(null);
		expect(player.children).toEqual([]);
	});

	test('an existing badge is emptied and hidden when the quality goes away', () => {
		let label = '1080p60';
		const player = fakePlayer({label: () => label, level: undefined});
		const h = badgeHarness({player});
		h.it.qualityBadgeShow();
		expect(h.badge().textContent).toBe('1080p60');
		label = null;
		h.it.qualityBadgeShow();
		expect(h.badge().textContent).toBe('');
		expect(h.badge().style.display).toBe('none');
		expect(h.badge().style.opacity).toBe('0');
	});

	test('fades out after it was shown', () => {
		const player = fakePlayer({label: '1080p', level: 'hd1080'});
		const h = badgeHarness({player});
		h.it.qualityBadgeShow();
		expect(h.timers[0].delay).toBe(3500);
		h.runTimers();
		expect(h.badge().style.opacity).toBe('0');
	});

	test('stays hidden while an ad plays', () => {
		const player = fakePlayer({label: '480p', level: 'large', className: 'html5-video-player ad-showing ad-interrupting'});
		const h = badgeHarness({player});
		h.it.qualityBadgeShow();
		expect(h.badge()).toBe(null);
	});

	test('does nothing visible when the switch is off, and clears a badge left on screen', () => {
		const player = fakePlayer({label: '1080p', level: 'hd1080'});
		const h = badgeHarness({player});
		h.it.qualityBadgeShow();
		expect(h.badge().textContent).toBe('1080p');
		h.it.storage.player_quality_badge = false;
		h.it.qualityBadgeShow();
		expect(h.badge().textContent).toBe('');
		expect(h.badge().style.display).toBe('none');
		h.it.qualityBadgeInit();
		expect(player.listeners.onPlaybackQualityChange).toBeUndefined();
	});
});

describe('quality badge updates', () => {
	test('a new video clears the old text first, then shows the new quality', () => {
		let label = '2160p60';
		const player = fakePlayer({label: () => label, level: 'hd2160'});
		const h = badgeHarness({player});
		h.it.qualityBadgeInit();
		h.runTimers();
		expect(h.badge().textContent).toBe('2160p60');

		label = '720p';
		h.it.qualityBadgeInit(); // next video
		expect(h.badge().textContent).toBe('');
		expect(h.badge().style.display).toBe('none');
		h.timers.shift().fn(); // the delayed first show
		expect(h.badge().textContent).toBe('720p');
		expect(h.badge().style.display).not.toBe('none');
	});

	test('listens for quality changes only once per player', () => {
		const player = fakePlayer({label: '1080p', level: 'hd1080'});
		const h = badgeHarness({player});
		h.it.qualityBadgeInit();
		h.it.qualityBadgeInit();
		h.it.qualityBadgeInit();
		expect(player.listeners.onPlaybackQualityChange.length).toBe(1);
		expect(h.observers.length).toBe(1);
	});

	test('a quality change refreshes the text', () => {
		let label = '1080p';
		const player = fakePlayer({label: () => label, level: 'hd1080'});
		const h = badgeHarness({player});
		h.it.qualityBadgeInit();
		h.runTimers();
		label = '1440p60';
		player.listeners.onPlaybackQualityChange[0]();
		h.runTimers();
		expect(h.badge().textContent).toBe('1440p60');
	});

	test('ad start hides the badge at once, ad end shows the video quality again', () => {
		let label = '2160p60';
		const player = fakePlayer({label: () => label, level: 'hd2160'});
		const h = badgeHarness({player});
		h.it.qualityBadgeInit();
		h.runTimers();
		expect(h.badge().textContent).toBe('2160p60');
		expect(h.observers[0].options).toEqual({attributes: true, attributeFilter: ['class']});

		player.className = 'html5-video-player ad-showing';
		label = '480p'; // the ad's own quality
		h.observers[0].callback();
		expect(h.badge().textContent).toBe('');
		expect(h.badge().style.display).toBe('none');
		player.listeners.onPlaybackQualityChange[0](); // quality event during the ad
		h.runTimers();
		expect(h.badge().textContent).toBe('');

		player.className = 'html5-video-player';
		label = '2160p60';
		h.observers[0].callback();
		h.runTimers();
		expect(h.badge().textContent).toBe('2160p60');
	});

	test('class changes that are not about ads do nothing', () => {
		const player = fakePlayer({label: '1080p', level: 'hd1080'});
		const h = badgeHarness({player});
		h.it.qualityBadgeInit();
		h.runTimers();
		const before = h.timers.length;
		player.className = 'html5-video-player ytp-autohide';
		h.observers[0].callback();
		expect(h.timers.length).toBe(before);
	});
});

describe('match quality to player size', () => {
	function pick(width, height, dpr) {
		const rect = {width, height};
		const video = {getBoundingClientRect: () => rect};
		const context = {
			Math, console: {log: () => {}},
			window: {devicePixelRatio: dpr},
			document: {querySelector: () => null},
			ImprovedTube: {elements: {video, player: video}, storage: {player_quality_extra: false}}
		};
		vm.createContext(context);
		vm.runInContext(SIZE_CODE, context);
		return context.ImprovedTube.qualityForPlayerSize();
	}

	test('the reported 1547x870 player: the right quality depends on the display scaling', () => {
		expect(pick(1547, 870, 1)).toBe('hd1080');
		expect(pick(1547, 870, 1.25)).toBe('hd1080');
		expect(pick(1547, 870, 1.5)).toBe('hd1440');
		expect(pick(1547, 870, 1.75)).toBe('hd1440');
		expect(pick(1547, 870, 2)).toBe('hd2160');
	});

	test('common sizes', () => {
		expect(pick(1280, 720, 1)).toBe('hd720');
		expect(pick(1920, 1080, 1)).toBe('hd1080');
		expect(pick(2560, 1440, 1)).toBe('hd1440');
		expect(pick(3840, 2160, 1)).toBe('hd2160');
		expect(pick(1920, 1080, 2)).toBe('hd2160');
		expect(pick(3440, 1440, 1)).toBe('hd2160'); // zoomed ultrawide: width decides
		expect(pick(426, 240, 1)).toBe('small');
	});

	test('no size yet gives no pick', () => {
		expect(pick(0, 0, 1)).toBe(null);
	});
});

describe('fullscreen quality does not override the size-based choice in a window', () => {
	function run({fullscreen, storage}) {
		const calls = [];
		const context = {
			URLSearchParams,
			console: {log: () => {}},
			location: {search: '?v=abc'},
			setTimeout: fn => fn(),
			document: {
				fullscreenElement: fullscreen ? {} : null,
				querySelector: () => null
			},
			ImprovedTube: {
				elements: {player: {}},
				storage,
				playerQuality: function (quality) { calls.push(['explicit', quality]); },
				qualityAutoSizeUpdate: function () { calls.push(['size']); }
			}
		};
		vm.createContext(context);
		vm.runInContext(FULLSCREEN_CODE, context);
		context.ImprovedTube.playerQualityFullScreen();
		return calls;
	}

	test('windowed, size matching on: the stored quality is not forced', () => {
		const calls = run({fullscreen: false, storage: {full_screen_quality: 'hd1440', player_quality: 'hd2160'}});
		expect(calls.length).toBeGreaterThan(0);
		calls.forEach(call => expect(call).toEqual(['size']));
	});

	test('fullscreen with an explicit fullscreen quality: that quality is used', () => {
		const calls = run({fullscreen: true, storage: {full_screen_quality: 'hd1440', player_quality: 'hd2160'}});
		expect(calls.length).toBeGreaterThan(0);
		calls.forEach(call => expect(call).toEqual(['explicit', 'hd1440']));
	});

	test('fullscreen with fullscreen quality "auto": size matching decides', () => {
		const calls = run({fullscreen: true, storage: {full_screen_quality: 'auto', player_quality: 'hd2160'}});
		calls.forEach(call => expect(call).toEqual(['size']));
	});

	test('size matching switched off: the stored quality is used as before', () => {
		const calls = run({fullscreen: false, storage: {full_screen_quality: 'hd1440', player_quality: 'hd2160', player_quality_auto_size: false}});
		expect(calls.length).toBeGreaterThan(0);
		calls.forEach(call => expect(call).toEqual(['explicit', 'hd2160']));
	});
});
