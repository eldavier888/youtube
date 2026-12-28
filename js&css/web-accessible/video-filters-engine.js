/*------------------------------------------------------------------------------
VIDEO FILTER ENGINE (shared)
Used by YouTube (page world, with the full ImprovedTube object) and by every other
website (content script, with a small ImprovedTube shim from all-sites-video.js).
Needs: ImprovedTube.storage, ImprovedTube.elements.{video,player}, optional
ImprovedTube.showStatus, optional ImprovedTube.videoFilterSelector (CSS target).
------------------------------------------------------------------------------*/
// YouTube page world: reuses the real ImprovedTube; other sites: start from an empty stand-in
var ImprovedTube = self.ImprovedTube || {};
/*------------------------------------------------------------------------------
VIDEO FILTERS (BRIGHTNESS, CONTRAST, SATURATION, HUE, SHARPNESS, GAMMA)
------------------------------------------------------------------------------*/
ImprovedTube.videoFilters = function () {
	const st = this.storage;
	const activate = st.video_filters_activate === true;
	const preset = st.video_filters_preset || 'normal';
	const num = (v, d) => { v = Number(v); return isFinite(v) ? v : d; };

	let b = num(st.video_filter_brightness, 100),
		c = num(st.video_filter_contrast, 100),
		s = num(st.video_filter_saturation, 100),
		h = num(st.video_filter_hue, 0),
		sh = num(st.video_filter_sharpness, 0),
		g = num(st.video_filter_gamma, 1),
		soften = num(st.video_filter_soften, 0),          // 0..1   light blur that hides compression blocks/noise
		clarity = num(st.video_filter_clarity, 0),        // 0..1   large-radius local contrast ("depth")
		temp = num(st.video_filter_temperature, 0),       // -50..50 warm(+)/cool(-) white balance
		shadows = num(st.video_filter_shadows, 0),        // 0..30  lift dark detail without greying blacks
		vibrance = num(st.video_filter_vibrance, 0);      // 0..100 boosts muted colours more than vivid ones

	if (preset === 'vivid') {
		b = 105; c = 115; s = 140; h = 0; sh = 1; g = 1;
	} else if (preset === 'cinema') {
		b = 95; c = 120; s = 85; h = 0; sh = 0.5; g = 1.1;
	} else if (preset === 'warm') {
		b = 100; c = 105; s = 115; h = -10; sh = 0; g = 1;
	} else if (preset === 'cool') {
		b = 102; c = 105; s = 105; h = 10; sh = 0; g = 1;
	} else if (preset === 'sharp') {
		// "Sharp & clean": measured recommendation (Enhanced engine, natural colours)
		b = 100; c = 100; s = 100; h = 0; sh = 2; g = 1;
		soften = 0; clarity = 0.2; temp = 0; shadows = 0; vibrance = 0;
	} else if (preset === 'normal') {
		b = 100; c = 100; s = 100; h = 0; sh = 0; g = 1;
	}
	if (!activate) {
		b = 100; c = 100; s = 100; h = 0; sh = 0; g = 1;
		soften = 0; clarity = 0; temp = 0; shadows = 0; vibrance = 0;
	}

	/* ADAPTIVE SHARPENING: works independently of the manual filters.
	   Amount follows how much the video is ENLARGED on screen (device pixels / stream pixels):
	   none at 1:1 (4K on 4K), more for 1080p on a 4K TV, most for 480p blown up. */
	const video = this.elements.video || document.querySelector('video.html5-main-video');
	let adaptive = 0, adaptiveRadius = 0.6, scale = 1;
	// old / low-quality video (up to 480p): AI restoration, its own switch, see video-restore.js
	const restore = !!this.restore && this.restore.wanted(video);
	// the filters button / "Activate" is the master switch: off means everything off (incl. adaptive)
	if (activate && (st.video_filter_adaptive_sharpen === true || preset === 'sharp') && video && video.videoHeight) {
		const rect = video.getBoundingClientRect();
		const shown = Math.min(rect.height, rect.width * video.videoHeight / Math.max(video.videoWidth, 1)) * (window.devicePixelRatio || 1);
		scale = shown / video.videoHeight / (restore ? 3 : 1); // restoration already enlarges 3x
		const strength = num(st.video_filter_adaptive_strength, 1); // 0.5 subtle .. 2 strong
		if (scale > 1.1) {
			adaptive = Math.min((scale - 1) * 0.45, 1.2) * strength;
			adaptiveRadius = Math.min(Math.max(0.45 * scale, 0.5), 1.6);
		}
	}

	/* KEEP THE GPU PATH FREE: in fullscreen, optionally drop every filter so hardware
	   enhancement (NVIDIA RTX Video Super Resolution / RTX Video HDR, Edge "Enhance videos")
	   stays active - any CSS/SVG filter on <video> disables them. */
	let gpuPriority = st.video_filters_gpu_priority === true && !!document.fullscreenElement;

	/* HDR GUARD: HDR streams (PQ / HLG, BT.2020, 10-bit) must never go through the
	   filters. CSS/SVG filters force them to SDR, and the WebGL renderer reads frames
	   as 8-bit SDR, so bright HDR values overflow into psychedelic noise (seen live on
	   a 4K HDR video). While HDR plays, every filter steps aside; they return for SDR. */
	const isHdr = this.isHdrStream ? this.isHdrStream() : false;
	if ( isHdr ) {
		if ( this._videoFiltersOn && this.showStatus && this.elements.player && this._hdrNoticeFor !== video?.src ) {
			this._hdrNoticeFor = video?.src;
			try { this.showStatus('HDR video – video filters paused to keep true HDR'); } catch (e) {}
		}
		gpuPriority = true; // reuse the "remove everything" path below
	}

	const neutral = b === 100 && c === 100 && s === 100 && h === 0 && sh === 0 && g === 1 &&
		!soften && !clarity && !temp && !shadows && !vibrance && !adaptive;

	let styleEl = document.getElementById('it-video-filters-style');
	let svgEl = document.getElementById('it-video-filters-svg');
	const btn = document.querySelector('#it-video-filters-button');
	const deband = !activate ? 0 : preset === 'sharp' ? 0.3 : num(st.video_filter_deband, 0); // like every manual filter, only when filters are activated

	/* WEBGL RENDERER: one GPU shader pass per frame for everything, including the
	   effects SVG can't do well (CAS sharpening, true vibrance, debanding). */
	const filtering = !neutral || deband > 0;
	if ((restore || ((st.video_filter_renderer === 'webgl' || preset === 'sharp') && filtering)) && !gpuPriority && this.glVideo && video && !this.glVideo.tooSlowFor(video)) {
		const ok = this.glVideo.start(video, {
			brightness: b / 100, contrast: c / 100, saturation: s / 100, hue: h,
			gamma: g, temperature: temp / 100, shadows: shadows / 100,
			vibrance: vibrance / 100, sharpen: Math.min(sh / 3 + adaptive * 0.6, 1),
			soften: soften, clarity: clarity, deband: deband, restore: restore
		});
		if (ok) {
			if (styleEl) styleEl.remove();
			if (svgEl) svgEl.remove();
			if (btn) { btn.style.opacity = filtering ? '1' : '0.55'; btn.classList.toggle('it-video-filters-active', filtering); }
			if (filtering && !this._videoFiltersOn && st.video_filters_gpu_notice !== false && this.showStatus && this.elements.player) {
				try { this.showStatus('Enhanced renderer on – GPU video enhancement paused'); } catch (e) {}
			}
			this._videoFiltersOn = filtering;
			return;
		}
		// WebGL unavailable or video frames not readable -> fall through to SVG filters
	}
	if (this.glVideo) this.glVideo.stop();

	if (neutral || gpuPriority) {
		if (styleEl) styleEl.remove();
		if (svgEl) svgEl.remove();
		if (btn) {
			btn.style.opacity = '0.55';
			btn.classList.remove('it-video-filters-active');
		}
		this._videoFiltersOn = false;
		return;
	}

	if (!svgEl) {
		svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svgEl.id = 'it-video-filters-svg';
		svgEl.style.cssText = 'position: absolute; width: 0; height: 0; pointer-events: none;';
		svgEl.setAttribute('color-interpolation-filters', 'sRGB');
		document.documentElement.appendChild(svgEl);
	}

	/* SVG FILTER GRAPH. Built from GPU-friendly primitives (blur, colour matrix,
	   component transfer, arithmetic composite). The old 3x3 feConvolveMatrix runs on
	   the CPU in Chromium and stutters on 4K, so it is only used for method 'classic'. */
	const ns = 'http://www.w3.org/2000/svg';
	const el = (tag, attrs, parent) => {
		const n = document.createElementNS(ns, tag);
		for (const k in attrs) n.setAttribute(k, attrs[k]);
		(parent || filter).appendChild(n);
		return n;
	};
	const LUMA = '0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0.2126 0.7152 0.0722 0 0  0 0 0 1 0';
	let last = 'SourceGraphic', n = 0;
	const id = () => 'r' + (++n);

	svgEl.textContent = '';
	const filter = el('filter', {id: 'it-video-filter', x: '0', y: '0', width: '1', height: '1', 'color-interpolation-filters': 'sRGB'}, svgEl);

	/* Unsharp mask in ONE arithmetic step: out = (1+a)*in - a*blur(in).
	   (feComposite arithmetic also runs on the alpha channel and on premultiplied
	   colours, so every step must keep k1+k2+k3+k4 = 1 for alpha - an encoded
	   "detail around 0.5" intermediate breaks; measured, see tests.) */
	const lumaUnsharp = (amount, radius) => {
		const blur = id(), out = id();
		el('feGaussianBlur', {in: last, stdDeviation: radius.toFixed(2), edgeMode: 'duplicate', result: blur});
		el('feComposite', {in: last, in2: blur, operator: 'arithmetic', k1: 0, k2: (1 + amount).toFixed(3), k3: (-amount).toFixed(3), k4: 0, result: out});
		last = out;
	};

	// 1. Soften / de-block first, so sharpening does not amplify compression noise
	if (soften > 0) {
		const blur = id(), out = id();
		el('feGaussianBlur', {in: last, stdDeviation: (0.4 + soften * 0.9).toFixed(2), edgeMode: 'duplicate', result: blur});
		const m = Math.min(soften, 1) * 0.85;
		el('feComposite', {in: last, in2: blur, operator: 'arithmetic', k1: 0, k2: (1 - m).toFixed(3), k3: m.toFixed(3), k4: 0, result: out});
		last = out;
	}

	// 2. Sharpening: manual slider (0..5) + adaptive amount
	const method = st.video_filter_sharpen_method || 'luma';
	if (sh > 0 && method === 'classic') {
		const center = (1 + 4 * sh).toFixed(2), neg = (-sh).toFixed(2), out = id();
		el('feConvolveMatrix', {in: last, order: '3', preserveAlpha: 'true', kernelMatrix: `0 ${neg} 0 ${neg} ${center} ${neg} 0 ${neg} 0`, result: out});
		last = out;
	} else if (sh > 0) {
		lumaUnsharp(sh * 0.35, 0.8);
	}
	if (adaptive > 0) lumaUnsharp(adaptive, adaptiveRadius);

	// 3. Clarity: very wide, gentle unsharp mask = local contrast / depth
	if (clarity > 0) lumaUnsharp(clarity * 0.45, 12);

	/* 4. Vibrance (SVG fallback): a gentle saturation lift. True per-pixel vibrance
	   (muted colours boosted more than vivid ones) needs the WebGL renderer. */
	if (vibrance > 0) {
		const out = id();
		el('feColorMatrix', {in: last, type: 'saturate', values: (1 + vibrance / 100 * 0.5).toFixed(3), result: out});
		last = out;
	}

	// 5. Tone: temperature (white balance), shadow lift, gamma
	if (temp || shadows || g !== 1) {
		const t = temp / 100, lift = shadows / 100, exp = g > 0 ? 1 / g : 1;
		const ct = el('feComponentTransfer', {in: last, result: id()});
		const table = gain => {
			const pts = [];
			for (let i = 0; i <= 16; i++) {
				let x = i / 16;
				x = Math.pow(x, exp);                                  // gamma
				x = x + lift * Math.pow(1 - x, 3) * (x > 0.004 ? 1 : 0); // lift shadows, keep true black
				pts.push(Math.min(Math.max(x * gain, 0), 1).toFixed(4));
			}
			return pts.join(' ');
		};
		el('feFuncR', {type: 'table', tableValues: table(1 + t * 0.35)}, ct);
		el('feFuncG', {type: 'table', tableValues: table(1 + t * 0.05)}, ct);
		el('feFuncB', {type: 'table', tableValues: table(1 - t * 0.35)}, ct);
		last = ct.getAttribute('result');
	}

	const needsSvg = last !== 'SourceGraphic';
	if (!needsSvg) svgEl.textContent = '';

	if (!styleEl) {
		styleEl = document.createElement('style');
		styleEl.id = 'it-video-filters-style';
		document.documentElement.appendChild(styleEl);
	}
	const css = [];
	if (b !== 100) css.push(`brightness(${b}%)`);
	if (c !== 100) css.push(`contrast(${c}%)`);
	if (s !== 100) css.push(`saturate(${s}%)`);
	if (h !== 0) css.push(`hue-rotate(${h}deg)`);
	if (needsSvg) css.push('url(#it-video-filter)');
	styleEl.textContent = `${this.videoFilterSelector || '.html5-video-player video'} { filter: ${css.join(' ')} !important; }`;

	if (btn) {
		btn.style.opacity = '1';
		btn.classList.add('it-video-filters-active');
	}

	// one-time notice: filters pause hardware enhancement (RTX VSR / Edge "Enhance videos")
	if (!this._videoFiltersOn && st.video_filters_gpu_notice !== false && this.showStatus && this.elements.player) {
		try { this.showStatus('Video filters on – GPU video enhancement paused'); } catch (e) {}
	}
	this._videoFiltersOn = true;
};

/* Re-evaluate when the stream resolution or the on-screen size changes
   (adaptive sharpening depends on both; GPU-priority depends on fullscreen). */
ImprovedTube.videoFiltersWatch = function () {
	if (this._videoFiltersWatching) return;
	this._videoFiltersWatching = true;
	let timer;
	const later = () => { clearTimeout(timer); timer = setTimeout(() => ImprovedTube.videoFilters(), 300); };
	window.addEventListener('resize', later, {passive: true});
	document.addEventListener('fullscreenchange', later, {passive: true});
	document.addEventListener('resize', e => { if (e.target && e.target.tagName === 'VIDEO') later(); }, true); // video 'resize' = new stream resolution
	document.addEventListener('loadedmetadata', e => { if (e.target && e.target.tagName === 'VIDEO') later(); }, true);
	// SDR <-> HDR can switch at the same resolution: also re-check on quality changes
	const hookPlayer = () => {
		const p = ImprovedTube.elements.player;
		if (!p || p.dataset.itFiltersHdrHook) return;
		p.dataset.itFiltersHdrHook = '1';
		p.addEventListener('onPlaybackQualityChange', later);
	};
	hookPlayer();
	document.addEventListener('yt-navigate-finish', () => { hookPlayer(); later(); });
	later(); // the video may be loaded already
};

/*------------------------------------------------------------------------------
ENHANCED RENDERER (WebGL)  - video_filter_renderer = 'webgl'
Draws every video frame through one fragment shader on a canvas laid exactly over
the <video> (same box, same object-fit), rendered at the on-screen DEVICE resolution
so upscaling + sharpening happen together. The <video> keeps playing underneath at
full opacity (covered by the opaque canvas; opacity 0 would stop frame delivery). Falls back to SVG filters if WebGL is missing or frames aren't readable.
Effects: CAS-style contrast-adaptive sharpening (no halos), true vibrance, debanding
(with dither), soften, clarity, and all tone/colour controls.
------------------------------------------------------------------------------*/
ImprovedTube.glVideo = {
	VERT: 'attribute vec2 p; uniform float flip; varying vec2 uv; void main(){ uv = vec2(p.x*.5+.5, flip > .5 ? .5-p.y*.5 : .5+p.y*.5); gl_Position = vec4(p,0.,1.); }',
	/* PASS 1: resize the video frame to the on-screen size. When shrinking (4K in a
	   smaller player) average a 4x4 grid across each screen pixel's footprint, like a
	   good image scaler; when enlarging, Catmull-Rom (4x4 taps): 1.8 to 3.4 dB closer to
	   the original than bilinear for about 0.03 ms more (measured, 720p to 1080p on an
	   RTX 4070 Ti). Effects then run in pass 2 on real screen pixels. (A single-pass version blurred or aliased: measured.) */
	DOWN: [
		'precision highp float;',
		'varying vec2 uv; uniform sampler2D t; uniform vec2 srcPx; uniform vec2 ratio;',
		'vec4 cubic(float f){',
		'  vec4 x = abs(vec4(1. + f, f, 1. - f, 2. - f));',
		'  return mix(1. + x*x*(1.5*x - 2.5), 2. + x*(x*(2.5 - .5*x) - 4.), step(1., x));',
		'}',
		'float pick(vec4 w, int i){ return i == 0 ? w.x : i == 1 ? w.y : i == 2 ? w.z : w.w; }',
		'void main(){',
		'  if ( ratio.x < .99 && ratio.y < .99 ) {',
		'    vec2 p = uv / srcPx - .5, b = floor(p), f = p - b;',
		'    vec4 wx = cubic(f.x), wy = cubic(f.y); vec3 sum = vec3(0.);',
		'    for ( int j = 0; j < 4; j++ ) { for ( int i = 0; i < 4; i++ ) {',
		'      sum += texture2D(t, (b + vec2(float(i), float(j)) - .5) * srcPx).rgb * pick(wx, i) * pick(wy, j);',
		'    } }',
		'    gl_FragColor = vec4(clamp(sum, 0., 1.), 1.); return;',
		'  }',
		'  if ( ratio.x <= 1.01 && ratio.y <= 1.01 ) { gl_FragColor = vec4(texture2D(t, uv).rgb, 1.); return; }',
		'  vec3 acc = vec3(0.);',
		'  for ( int i = 0; i < 4; i++ ) { for ( int j = 0; j < 4; j++ ) {',
		'    vec2 o = (vec2(float(i), float(j)) + .5) / 4. - .5;',
		'    acc += texture2D(t, uv + o * .5 * ratio * srcPx).rgb;',
		'  } }',
		'  gl_FragColor = vec4(acc / 16., 1.);',
		'}'
	].join('\n'),
	FRAG: [
		'precision highp float;',
		'varying vec2 uv; uniform sampler2D t; uniform vec2 px;',
		'uniform float bri, con, sat, hue, gam, temp, sha, vib, shp, sof, cla, deb;',
		'float L(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }',
		'vec3 T(vec2 o){ return texture2D(t, uv + o*px).rgb; }',
		'float hash(vec2 q){ return fract(sin(dot(q, vec2(12.9898,78.233))) * 43758.5453); }',
		'void main(){',
		'  vec3 c = T(vec2(0.));',
		'  vec3 n = T(vec2(0.,-1.)), s = T(vec2(0.,1.)), w = T(vec2(-1.,0.)), e = T(vec2(1.,0.));',
		/* deband: if 4 far samples are all close to the pixel, it is a smooth gradient -> average + dither */
		'  if (deb > 0.) {',
		'    float a = hash(uv) * 6.2832, r = 4. + 12. * deb;',
		'    vec2 d1 = vec2(cos(a), sin(a)) * r, d2 = vec2(-d1.y, d1.x);',
		'    vec3 s1 = T(d1), s2 = T(-d1), s3 = T(d2), s4 = T(-d2);',
		'    vec3 avg = (s1+s2+s3+s4) * .25;',
		'    vec3 diff = max(max(abs(s1-c), abs(s2-c)), max(abs(s3-c), abs(s4-c)));',
		'    float th = .006 + .012 * deb;',
		'    if (max(diff.r, max(diff.g, diff.b)) < th) c = avg;',
		'    c += (hash(uv * 1.7 + .31) - .5) / 255.;',
		'  }',
		/* soften: blend toward the 5-tap mean */
		'  if (sof > 0.) c = mix(c, (c + n + s + w + e) * .2, sof * .8);',
		/* CAS-style sharpening: weight from local min/max, so already-contrasty edges get less */
		'  if (shp > 0.) {',
		'    vec3 mn = min(c, min(min(n, s), min(w, e)));',
		'    vec3 mx = max(c, max(max(n, s), max(w, e)));',
		'    vec3 amp = sqrt(clamp(min(mn, 1. - mx) / max(mx, 1e-4), 0., 1.));',
		'    vec3 wgt = -amp * shp * .2;',  /* CAS range: denominator 1+4w stays >= 0.2 */  /* scales from exactly 0 (old form had a built-in minimum of -1/8) */
		'    c = clamp((c + wgt * (n + s + w + e)) / (1. + 4. * wgt), 0., 1.);',
		'  }',
		/* clarity: luminance local contrast against a wide 8-tap ring */
		'  if (cla > 0.) {',
		'    float R = 14.; vec3 ring = vec3(0.);',
		'    for (int i = 0; i < 8; i++) { float a = float(i) * .7854; ring += T(vec2(cos(a), sin(a)) * R); }',
		'    float d = L(c) - L(ring / 8.);',
		'    c = clamp(c + d * cla * .6, 0., 1.);',
		'  }',
		/* tone */
		'  c = pow(max(c, 0.), vec3(1. / gam));',
		'  c = c + sha * pow(1. - c, vec3(3.)) * step(.004, c);',
		'  c = (c - .5) * con + .5;',
		'  c *= bri;',
		'  c *= vec3(1. + temp * .35, 1. + temp * .05, 1. - temp * .35);',
		/* saturation, then vibrance weighted by how muted the pixel is */
		'  float y = L(c);',
		'  c = mix(vec3(y), c, sat);',
		'  if (vib > 0.) { float cs = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)); c = mix(vec3(y), c, 1. + vib * 1.2 * (1. - clamp(cs * 1.6, 0., 1.))); }',
		/* hue rotation around the grey axis */
		'  if (hue != 0.) { float a = radians(hue), cs = cos(a), sn = sin(a); vec3 k = vec3(.57735); c = c * cs + cross(k, c) * sn + k * dot(k, c) * (1. - cs); }',
		'  gl_FragColor = vec4(clamp(c, 0., 1.), 1.);',
		'}'
	].join('\n'),

	/* FRAME-RATE GUARD: the picture must never cost frames. Every 2 s of steady playback,
	   compare frames drawn with frames the video delivered. Under 90% twice in a row
	   (graphics card busy with something else): first draw fewer pixels, then hand this
	   video over to the standard filters. A new video starts at full quality again. */
	LEVEL_PIXELS: [3840 * 2160, 1920 * 1080],
	guardReset: function () { this._guard = null; },
	guardStep: function (now, delivered, drawn) {
		const g = this._guard;
		if (!g || delivered < g.delivered || now - g.last > 1000) { // first tick, new stream, or the tab was hidden
			this._guard = {start: now, last: now, delivered, drawn, slow: 0};
			return false;
		}
		g.last = now;
		if (now - g.start < 2000) return false;
		const got = delivered - g.delivered, done = drawn - g.drawn;
		g.slow = got >= 20 && done < got * 0.9 ? g.slow + 1 : 0;
		if (got) this.frameTime = (now - g.start) / got; // ms between two frames of this video
		g.start = now; g.delivered = delivered; g.drawn = drawn;
		return g.slow >= 2;
	},
	tooSlowFor: function (video) { return !!video && this.level >= this.LEVEL_PIXELS.length && this._levelSrc === video.currentSrc; },
	stepDown: function () {
		// restoration is the most work, so it goes first; the filters themselves stay as they are
		if (this.params && this.params.restore && ImprovedTube.restore) {
			this.guardReset();
			// a page that is still loading also skips frames: then restoration is not the cause, keep it
			if (!ImprovedTube.restore.tooSlow(this.frameTime)) return;
			ImprovedTube.restore.giveUp(this.video);
			console.log('[ImprovedTube] Restoration could not keep up, switched off for this video');
			ImprovedTube.videoFilters();
			return;
		}
		this.level = (this.level || 0) + 1;
		this.guardReset();
		const heavy = this.level >= this.LEVEL_PIXELS.length;
		if (ImprovedTube.showStatus && ImprovedTube.elements.player) {
			try { ImprovedTube.showStatus(heavy ? 'Graphics card busy – standard filters to keep video smooth' : 'Graphics card busy – lighter filters to keep video smooth'); } catch (e) {}
		}
		console.log('[ImprovedTube] Enhanced renderer could not keep up, ' + (heavy ? 'using the standard filters for this video' : 'drawing fewer pixels'));
		if (heavy) ImprovedTube.videoFilters(); else this.draw();
	},

	start: function (video, params) {
		this.params = params;
		if (this._levelSrc !== video.currentSrc) { this._levelSrc = video.currentSrc; this.level = 0; this.guardReset(); }
		this._dirty = true;
		if (this.video !== video) this.stop();
		if (!this.gl && !this.init(video)) return false;
		if (!this.testUpload()) { this.stop(); this.failed = true; return false; }
		// the <video> stays visible underneath: at opacity 0 Chrome stops presenting frames (measured: 0 fps)
		this.draw();
		this.loop();
		return true;
	},

	init: function (video) {
		if (this.failed) return false;
		const canvas = document.createElement('canvas');
		canvas.id = 'it-gl-video';
		canvas.style.cssText = 'position:absolute;pointer-events:none;z-index:1;';
		// no 'desynchronized': with it, resizing the canvas left a stale old frame around the new one (measured)
		const ctxOpts = {alpha: false, antialias: false, premultipliedAlpha: false, powerPreference: 'high-performance'};
		const gl = canvas.getContext('webgl2', ctxOpts) || canvas.getContext('webgl', ctxOpts);
		if (!gl) return false;
		const sh = (type, src) => { const o = gl.createShader(type); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) { console.warn('[ImprovedTube] shader', gl.getShaderInfoLog(o)); return null; } return o; };
		const link = fragSrc => {
			const vs = sh(gl.VERTEX_SHADER, this.VERT), fs = sh(gl.FRAGMENT_SHADER, fragSrc);
			if (!vs || !fs) return null;
			const prog = gl.createProgram();
			gl.attachShader(prog, vs); gl.attachShader(prog, fs);
			gl.bindAttribLocation(prog, 0, 'p');
			gl.linkProgram(prog);
			return gl.getProgramParameter(prog, gl.LINK_STATUS) ? prog : null;
		};
		// pass 1: resize to screen size; pass 2: effects at screen pixels
		const progDown = link(this.DOWN), progFx = link(this.FRAG);
		if (!progDown || !progFx) return false;
		const buf = gl.createBuffer();
		gl.bindBuffer(gl.ARRAY_BUFFER, buf);
		gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
		gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
		const mkTex = () => {
			const t = gl.createTexture();
			gl.bindTexture(gl.TEXTURE_2D, t);
			[[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]].forEach(p => gl.texParameteri(gl.TEXTURE_2D, p[0], p[1]));
			return t;
		};
		this.texVideo = mkTex();   // unit 0: the video frame
		this.texScreen = mkTex();  // unit 1: frame resized to screen size (render target of pass 1)
		this.fbo = gl.createFramebuffer();
		this.fboSize = '';
		this.progDown = progDown; this.progFx = progFx;
		this.uD = {}; ['t', 'srcPx', 'ratio', 'flip'].forEach(k => { this.uD[k] = gl.getUniformLocation(progDown, k); });
		this.u = {}; ['t', 'px', 'flip', 'bri', 'con', 'sat', 'hue', 'gam', 'temp', 'sha', 'vib', 'shp', 'sof', 'cla', 'deb'].forEach(k => { this.u[k] = gl.getUniformLocation(progFx, k); });
		gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texVideo);
		this.canvas = canvas; this.gl = gl; this.video = video;
		video.parentNode.insertBefore(canvas, video.nextSibling);
		return true;
	},

	// reading frames of a cross-origin video throws SecurityError; detect once
	testUpload: function () {
		const gl = this.gl, v = this.video;
		if (v.readyState < 2) return true; // not decodable yet; checked again in draw()
		// must target the VIDEO texture on unit 0: uploading into whatever was bound (the screen-size
		// buffer on unit 1) resized it to the video size -> zoomed picture + stale old frame (measured)
		gl.activeTexture(gl.TEXTURE0);
		if (this.texVideo) gl.bindTexture(gl.TEXTURE_2D, this.texVideo);
		try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); return true; }
		catch (e) { console.warn('[ImprovedTube] Enhanced renderer: video frames not readable, using SVG filters', e); return false; }
	},

	place: function () {
		const v = this.video, cv = this.canvas;
		const vw = v.videoWidth, vh = v.videoHeight;
		if (!vw || !vh) return false;
		const vr = v.getBoundingClientRect(), op = cv.offsetParent ? cv.offsetParent.getBoundingClientRect() : {left: 0, top: 0};
		const fit = getComputedStyle(v).objectFit === 'cover' ? 'cover' : 'contain';
		const k = fit === 'cover' ? Math.max(vr.width / vw, vr.height / vh) : Math.min(vr.width / vw, vr.height / vh);
		const dpr = window.devicePixelRatio || 1;
		// render at on-screen device resolution (keeps upscale+sharpen in one pass), capped at 4K area (less when the guard stepped down)
		let W = Math.round(vw * k * dpr), H = Math.round(vh * k * dpr);
		const cap = Math.sqrt(this.LEVEL_PIXELS[Math.min(this.level || 0, this.LEVEL_PIXELS.length - 1)] / Math.max(W * H, 1));
		if (cap < 1) { W = Math.round(W * cap); H = Math.round(H * cap); }
		if (cv.width !== W || cv.height !== H) {
			// A resize used to leave a stale older frame around the new one (seen in smaller
			// players). Rebuild the renderer cleanly at the new size instead of resizing in place.
			if (cv.width > 0 && this.frames > 0 && !this._rebuilding) { this._needsRebuild = true; return false; }
			cv.width = W; cv.height = H;
		}
		const css = `left:${vr.left - op.left}px;top:${vr.top - op.top}px;width:${vr.width}px;height:${vr.height}px;object-fit:${fit};`;
		if (this._css !== css) { this._css = css; cv.style.cssText = 'position:absolute;pointer-events:none;z-index:1;' + css; }
		return true;
	},

	draw: function () {
		const gl = this.gl, v = this.video, P = this.params;
		if (!gl || !v || !P) return;
		if (!this.place()) {
			if (this._needsRebuild) {
				this._needsRebuild = false;
				const video = this.video, params = this.params;
				this.stop();
				this._rebuilding = true;
				try { this.start(video, params); } finally { this._rebuilding = false; }
			}
			return;
		}
		// no decoded frame yet (not started, poster showing): keep the canvas hidden, or it paints black over the poster
		if (v.readyState < 2) { this.canvas.style.visibility = 'hidden'; return; }
		if (this.canvas.style.visibility === 'hidden') { this.canvas.style.visibility = ''; }
		const W = this.canvas.width, H = this.canvas.height;
		// restoration: the AI model cleans and enlarges the frame 3x, everything below then works on its result
		let source = v, srcW = v.videoWidth, srcH = v.videoHeight;
		if (P.restore && ImprovedTube.restore) {
			const restored = ImprovedTube.restore.frame(v);
			if (restored === 'busy') { this._dirty = true; return; } // graphics card still on earlier frames: try again at the next refresh
			if (restored) { source = restored; srcW = restored.width; srcH = restored.height; }
		}
		// upload the current video frame
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.texVideo);
		try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); }
		catch (e) { this.failed = true; this.stop(); ImprovedTube.videoFilters(); return; }
		// (re)size the screen-size target when the player size changes
		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, this.texScreen);
		if ( this.fboSize !== W + 'x' + H ) {
			this.fboSize = W + 'x' + H;
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
			gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
			gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texScreen, 0);
		}
		// PASS 1: video frame -> screen-size texture (quality downscale / bilinear upscale)
		gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
		gl.viewport(0, 0, W, H);
		gl.useProgram(this.progDown);
		gl.uniform1i(this.uD.t, 0);
		gl.uniform1f(this.uD.flip, 1);
		gl.uniform2f(this.uD.srcPx, 1 / srcW, 1 / srcH);
		gl.uniform2f(this.uD.ratio, srcW / W, srcH / H);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		// PASS 2: effects on real screen pixels -> canvas
		gl.bindFramebuffer(gl.FRAMEBUFFER, null);
		gl.viewport(0, 0, W, H);
		gl.useProgram(this.progFx);
		const u = this.u;
		gl.uniform1i(u.t, 1);
		gl.uniform1f(u.flip, 0);
		// neighbourhood size = one SCREEN pixel: sharpening/softening/debanding act on what you see
		gl.uniform2f(u.px, 1 / W, 1 / H);
		gl.uniform1f(u.bri, P.brightness); gl.uniform1f(u.con, P.contrast); gl.uniform1f(u.sat, P.saturation);
		gl.uniform1f(u.hue, P.hue); gl.uniform1f(u.gam, P.gamma || 1); gl.uniform1f(u.temp, P.temperature);
		gl.uniform1f(u.sha, P.shadows); gl.uniform1f(u.vib, P.vibrance);
		// shrinking (e.g. 4K in a smaller player) softens: add a light, measured compensation so
		// "no extra sharpness" looks as crisp as the browser's own scaler, then the user's amount on top
		const shrink = Math.max(srcW / W, srcH / H);
		const comp = shrink > 1.1 ? (this.COMP ?? 0.3) : 0;
		gl.uniform1f(u.shp, Math.min(P.sharpen + comp, 1));
		gl.uniform1f(u.sof, P.soften); gl.uniform1f(u.cla, P.clarity); gl.uniform1f(u.deb, P.deband);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		this.frames = (this.frames || 0) + 1;
	},

	loop: function () {
		if (this.looping) return;
		this.looping = true;
		const gen = this._loopGen = (this._loopGen || 0) + 1; // an older loop (before a rebuild) must stop
		const self = this, v = this.video;
		/* Draw on every display refresh in which the video moved on. requestVideoFrameCallback
		   alone fires only ~every other frame once the <video> is covered (measured 30 of 60). */
		// only redraw when a NEW decoded frame exists (or settings/layout changed) - not every refresh
		let lastQ = -1, lastTime = -1;
		/* Once the canvas covers a 4K video, Edge treats the video as not visible and moves
		   its frame COUNTER only ~8 times a second, so waiting on it drew 8 fps. The current
		   frame's own timestamp is always right. Measured at 4K60 with a fully loaded GPU:
		   timestamp 60 different frames/s, evenly spaced; counter + subscription 52, uneven. */
		let lastStamp = -1, stamps = typeof VideoFrame === 'function';
		const newFrame = q => {
			if (stamps && v.readyState >= 2) {
				try {
					const frame = new VideoFrame(v), stamp = frame.timestamp;
					frame.close();
					if (stamp === lastStamp) return false;
					lastStamp = stamp;
					return true;
				} catch (e) { stamps = false; keepLive(); }
			}
			return q !== lastQ;
		};
		// without timestamps: stay subscribed to new frames, which keeps the counter live
		const keepLive = () => { if (v.requestVideoFrameCallback && self.looping && self.video === v && self._loopGen === gen) v.requestVideoFrameCallback(keepLive); };
		if (!stamps) keepLive();
		/* What the video delivered, for the guard. The counter lags on a covered video, so
		   count new timestamps too and believe whichever saw more. */
		let seen = 0, startQ = -1;
		const tick = () => {
			if (!self.looping || self.video !== v || self._loopGen !== gen) return;
			const q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality().totalVideoFrames : -2;
			const seeked = v.paused && v.currentTime !== lastTime; // frame stepping / seeking while paused
			if (startQ < 0 || q < lastQ) { startQ = q; seen = 0; } // first tick or a new stream
			const fresh = newFrame(q);
			if (fresh) seen++;
			if (fresh || seeked || self._dirty) {
				lastQ = q; lastTime = v.currentTime; self._dirty = false;
				self.draw();
			}
			if (v.paused || v.seeking || document.hidden || q < 0) self.guardReset();
			else if (self.guardStep(performance.now(), Math.max(q - startQ, seen), self.frames || 0)) self.stepDown();
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
		// layout changes while paused (resize, fullscreen) need a redraw too
		this._onResize = () => self.draw();
		window.addEventListener('resize', this._onResize, {passive: true});
		document.addEventListener('fullscreenchange', this._onResize, {passive: true});
	},

	stop: function () {
		this.looping = false;
		if (this._onResize) {
			window.removeEventListener('resize', this._onResize);
			document.removeEventListener('fullscreenchange', this._onResize);
			this._onResize = null;
		}
		// (video was never hidden; the opaque canvas simply covered it)
		if (this.canvas) this.canvas.remove();
		const lose = this.gl && this.gl.getExtension('WEBGL_lose_context');
		if (lose) lose.loseContext();
		this.canvas = this.gl = this.video = null;
		this._css = null;
	}
};

/* Is the stream currently playing HDR? Uses the player's own stats (colour
   transfer / primaries) with the codec string as a fallback. */
ImprovedTube.isHdrStream = function () {
	try {
		const p = this.elements.player;
		const stats = p && p.getStatsForNerds ? p.getStatsForNerds() : null;
		const color = (stats && stats.color) || '';
		if ( /smpte2084|arib-std-b67|bt2020/i.test(color) ) { return true; }
		const codecs = (stats && stats.codecs) || '';
		if ( /vp09\.02/.test(codecs) ) { return true; } // VP9 profile 2 = YouTube HDR
		const label = p && p.getPlaybackQualityLabel ? p.getPlaybackQualityLabel() : '';
		return /HDR/i.test(label || '');
	} catch (e) {
		return false;
	}
};
