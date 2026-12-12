/*------------------------------------------------------------------------------
VIDEO FILTERS ON EVERY WEBSITE (except YouTube, which has the full extension)
Content script. Uses the shared engine (video-filters-engine.js, loaded first)
with a small ImprovedTube stand-in, so the same settings, presets, Enhanced
(WebGL) renderer and HDR protection apply to any HTML5 <video>.
  - Off switch for everything:  all_sites_video_filters === false
  - Off for one site:           hostname in video_filters_off_sites
    (toggled from the right-click menu "Video filters on this site")
Where frames cannot be read (cross-origin video without CORS, DRM), the
Enhanced renderer falls back to the standard CSS filters by itself.
------------------------------------------------------------------------------*/
(function () {
	'use strict';
	if (typeof ImprovedTube === 'undefined' || typeof ImprovedTube.videoFilters !== 'function') { return; }

	const IT = ImprovedTube;
	const MARK = 'data-it-filtered';
	IT.storage = {};
	IT.elements = { video: null, player: null };
	IT.videoFilterSelector = `video[${MARK}]`;

	// small on-video message, like YouTube's status bubble
	IT.showStatus = function (text) {
		const host = this.elements.player;
		if (!host || !document.body) { return; }
		let el = document.getElementById('it-site-status');
		if (!el) {
			el = document.createElement('div');
			el.id = 'it-site-status';
			el.style.cssText = 'position:fixed;z-index:2147483647;padding:6px 12px;border-radius:6px;background:rgba(0,0,0,.75);color:#fff;font:600 13px/1.4 system-ui,sans-serif;pointer-events:none;transition:opacity .4s;';
			document.body.appendChild(el);
		}
		const r = (this.elements.video || host).getBoundingClientRect();
		el.style.left = Math.max(8, r.left + 12) + 'px';
		el.style.top = Math.max(8, r.top + 12) + 'px';
		el.textContent = text;
		el.style.opacity = '1';
		clearTimeout(IT._siteStatusTimer);
		IT._siteStatusTimer = setTimeout(() => { el.style.opacity = '0'; }, 2500);
	};

	const enabledHere = () => IT.storage.all_sites_video_filters !== false &&
		!(Array.isArray(IT.storage.video_filters_off_sites) && IT.storage.video_filters_off_sites.includes(location.hostname));

	// the "main" video: the largest visible one
	function pickVideo() {
		let best = null, bestArea = 0;
		for (const v of document.querySelectorAll('video')) {
			const r = v.getBoundingClientRect();
			const area = r.width * r.height;
			if (r.width < 200 || r.height < 120) { continue; }
			if (getComputedStyle(v).visibility === 'hidden') { continue; }
			if (area > bestArea) { best = v; bestArea = area; }
		}
		return best;
	}

	function turnOff() {
		if (IT.glVideo && IT.glVideo.gl) { IT.glVideo.stop(); }
		document.getElementById('it-video-filters-style')?.remove();
		document.getElementById('it-video-filters-svg')?.remove();
		for (const v of document.querySelectorAll(`video[${MARK}]`)) { v.removeAttribute(MARK); }
	}

	function apply() {
		if (!enabledHere()) { turnOff(); return; }
		const video = pickVideo();
		if (video !== IT.elements.video) {
			if (IT.glVideo && IT.glVideo.gl) { IT.glVideo.stop(); }
			for (const v of document.querySelectorAll(`video[${MARK}]`)) { v.removeAttribute(MARK); }
			IT.elements.video = video;
			IT.elements.player = video ? video.parentElement : null;
		}
		if (!video) { return; }
		video.setAttribute(MARK, '');
		try { IT.videoFilters(); } catch (e) { console.warn('[ImprovedTube] video filters:', e); }
	}

	let queued = false;
	function applySoon() {
		if (queued) { return; }
		queued = true;
		setTimeout(() => { queued = false; apply(); }, 400);
	}

	chrome.storage.local.get(null, items => {
		if (chrome.runtime.lastError) { return; }
		IT.storage = items || {};
		try { IT.videoFiltersWatch(); } catch (e) {}
		apply();
		// videos appear late on most sites (players load after the page)
		new MutationObserver(applySoon).observe(document.documentElement, { childList: true, subtree: true });
		document.addEventListener('play', applySoon, true);
		document.addEventListener('loadedmetadata', applySoon, true);
		window.addEventListener('resize', applySoon, { passive: true });
	});

	chrome.storage.onChanged.addListener((changes, area) => {
		if (area !== 'local') { return; }
		let relevant = false;
		for (const key in changes) {
			IT.storage[key] = changes[key].newValue;
			if (/^video_filter|^all_sites_video_filters$/.test(key)) { relevant = true; }
		}
		if (relevant) { apply(); }
	});
})();
