/*------------------------------------------------------------------------------
  APPEARANCE
------------------------------------------------------------------------------*/
ImprovedTube.YouTubeExperiments = function () {
	if ((this.storage.undo_the_new_sidebar === "true" || this.storage.description === "sidebar")
		&& document.documentElement.dataset.pageType === 'video') {
	if (window.yt?.config_?.EXPERIMENT_FLAGS) {
		const newSidebarFlags = [
			'kevlar_watch_grid',
			'small_avatars_for_comments',
			'small_avatars_for_comments_ep',
			'web_watch_rounded_player_large'
		];
	        if (this.storage.undo_the_new_sidebar === "true") {
		if (window.yt.config_.EXPERIMENT_FLAGS.kevlar_watch_grid !== false) {
			try {
                	newSidebarFlags.forEach(F => {
                  	  Object.defineProperty(window.yt.config_.EXPERIMENT_FLAGS, F, { get: () => false });
			});
			} catch (error) { console.error("can't undo description on the side", error); }
		}} else if (this.storage.description === "sidebar" && window.yt.config_.EXPERIMENT_FLAGS.kevlar_watch_grid !== true) {
			try {
                	newSidebarFlags.forEach(F => {
                   	Object.defineProperty(window.yt.config_.EXPERIMENT_FLAGS, F, { get: () => true });
			});
			} catch (error) { console.error("tried to move description to the sidebar", error); }
		}
	} else { console.log ("yt.config_.EXPERIMENT_FLAGS is not yet defined") }
	}
}
/*try {
		yt.config_.EXPERIMENT_FLAGS.kevlar_watch_grid = false;
		yt.config_.EXPERIMENT_FLAGS.small_avatars_for_comments = false;
		yt.config_.EXPERIMENT_FLAGS.small_avatars_for_comments_ep = false;
		yt.config_.EXPERIMENT_FLAGS.web_watch_rounded_player_large = false;
	} catch (error) { console.error("can't undo description on the side", error); }

	try {
		yt.config_.EXPERIMENT_FLAGS.kevlar_watch_grid = true;
		yt.config_.EXPERIMENT_FLAGS.small_avatars_for_comments = true;
		yt.config_.EXPERIMENT_FLAGS.small_avatars_for_comments_ep = true;
	} catch (error) { console.error("tried to move description to the sidebar", error); }
*/
/*------------------------------------------------------------------------------
  PLAYER
------------------------------------------------------------------------------*/
/*------------------------------------------------------------------------------
 PLAYER SIZE
------------------------------------------------------------------------------*/
ImprovedTube.playerSize = function () {
	if (this.storage.player_size === "custom") {
		var width = Number(this.storage.custom_player_size_width) || 1280,
			height = Number(this.storage.custom_player_size_height) || 720,
			style = this.elements.player_size_style || document.createElement("style");

		style.textContent = ':root {';
		style.textContent += "--it-player-width:" + width + "px;";
		style.textContent += "--it-player-height:" + height + "px;";
		style.textContent += "}";

		document.body.appendChild(style);
		if (document.documentElement.dataset.pageType === 'video') { window.dispatchEvent(new Event('resize')); }
	}
};
/*------------------------------------------------------------------------------
 FORCED THEATER MODE
------------------------------------------------------------------------------*/
ImprovedTube.forcedTheaterMode = function (attempt) {
	if (ImprovedTube.storage.forced_theater_mode === true && ImprovedTube.elements.ytd_watch && ImprovedTube.elements.player) {
		var button = ImprovedTube.elements.player.querySelector("button.ytp-size-button");
		var theater = ImprovedTube.elements.ytd_watch.theater === true || ImprovedTube.elements.ytd_watch.hasAttribute('theater');

		if (button && theater === false) {
			document.cookie = "wide=1;domain=.youtube.com;path=/";
			//     ImprovedTube.elements.ytd_watch.theater = true;
			setTimeout(function () {
				button.click();
			}, 100);
		} else if (theater === false && (attempt || 0) < 10) {
			setTimeout(function () {
				ImprovedTube.forcedTheaterMode((attempt || 0) + 1);
			}, 250);
		}
	}
};

/*------------------------------------------------------------------------------
 HD THUMBNAIL (Smart Hardware & Network Probe)
------------------------------------------------------------------------------*/
ImprovedTube.playerHdThumbnail = function (thumbnailElement) {
    if (this.storage.player_hd_thumbnail === true) {
        var thumbnail = thumbnailElement || ImprovedTube.elements.player_thumbnail;

        if (!thumbnail || !thumbnail.style) return;

        var currentBg = thumbnail.style.backgroundImage;
        if (currentBg && currentBg.indexOf("/hqdefault.jpg") !== -1) {

            var rect = thumbnail.getBoundingClientRect();
            var physicalWidth = (rect.width || thumbnail.clientWidth || 0) * (window.devicePixelRatio || 1);

            if (physicalWidth === 0) {
                return;
            }

            if (physicalWidth > 400) {

                var maxResUrl = currentBg.replace("/hqdefault.jpg", "/maxresdefault.jpg");
                var extractedUrl = maxResUrl.replace(/^url\(["']?/, '').replace(/["']?\)$/, '');

                var probe = new Image();
                probe.onload = function () {
                    thumbnail.style.backgroundImage = maxResUrl;
                };
                probe.onerror = function () {
                };
                probe.src = extractedUrl;
            }
        }
    }
};
/*------------------------------------------------------------------------------
 ALWAYS SHOW PROGRESS BAR
------------------------------------------------------------------------------*/
ImprovedTube.showProgressBar = function () {
	const player = ImprovedTube.elements.player;

	if (player && player.className.indexOf("ytp-autohide") !== -1) {
		const played = (player.getCurrentTime() * 100) / player.getDuration(),
			loaded = player.getVideoBytesLoaded() * 100,
			play_bars = player.querySelectorAll(".ytp-play-progress"),
			load_bars = player.querySelectorAll(".ytp-load-progress");
		let width = 0,
			progress_play = 0,
			progress_load = 0;

		for (let i = 0, l = play_bars.length; i < l; i++) {
			width += play_bars[i].offsetWidth;
		}
		const width_percent = width / 100;

		for (let i = 0, l = play_bars.length; i < l; i++) {
			let a = play_bars[i].offsetWidth / width_percent,
				b = 0,
				c = 0;

			if (played - progress_play >= a) {
				b = 100;
			} else if (played > progress_play && played < a + progress_play) {
				b = (100 * ((played - progress_play) * width_percent)) / play_bars[i].offsetWidth;
			}

			play_bars[i].style.transform = "scaleX(" + b / 100 + ")";

			if (loaded - progress_load >= a) {
				c = 100;
			} else if (loaded > progress_load && loaded < a + progress_load) {
				c = (100 * ((loaded - progress_load) * width_percent)) / play_bars[i].offsetWidth;
			}

			load_bars[i].style.transform = "scaleX(" + c / 100 + ")";

			progress_play += a;
			progress_load += a;
		}
	}
};
/*------------------------------------------------------------------------------
 VIDEO REMAINING DURATION
------------------------------------------------------------------------------*/
ImprovedTube.formatSecond = function (rTime) {
	var time = new Date(null);
	if (this.storage.duration_with_speed === true) {
		var playbackRate = this.elements.video.playbackRate;
		time.setSeconds(rTime / playbackRate);
	} else {
		time.setSeconds(rTime);
	}

	if (rTime / 3600 < 1) {
		return time.toISOString().substr(14, 5);
	} else {
		return time.toISOString().substr(11, 8);
	}
};

ImprovedTube.playerRemainingDuration = function () {
	const liveBadge = document.querySelector('button.ytp-live-badge.ytp-button.ytp-live-badge-is-livehead');
	if (liveBadge) return;

	const durationEl = document.querySelector('.ytp-time-duration');
	if (!durationEl) return;

	const player = ImprovedTube.elements.player;
	if (!player) return;

	const currentTime = player.getCurrentTime();
	const duration = player.getDuration();

	if (!isFinite(duration) || !isFinite(currentTime) || duration <= 0) return;

	const remainingSeconds = Math.max(0, duration - currentTime);
	const rTime = ImprovedTube.formatSecond(Math.floor(remainingSeconds));

	if (!rTime || rTime.includes('NaN')) return;

	var remainingEl = document.querySelector('.ytp-time-remaining-duration');
	if (!remainingEl) {
		remainingEl = document.createElement('span');
		remainingEl.className = 'ytp-time-remaining-duration';
		durationEl.insertAdjacentElement('afterend', remainingEl);
	}
	remainingEl.textContent = '  (-' + rTime + ')';
};


/*------------------------------------------------------------------------------
 Comments Sidebar Simple
------------------------------------------------------------------------------*/
ImprovedTube.commentsSidebarSimple = function () { if (ImprovedTube.storage.comments_sidebar_simple === true) {
	if (window.matchMedia("(min-width: 1599px)").matches) {
		document.querySelector("#primary").insertAdjacentElement('afterend', document.querySelector("#comments"));}
	if (window.matchMedia("(max-width: 1598px)").matches) {
		document.querySelector("#related").insertAdjacentElement('beforebegin', document.querySelector("#comments"));
		setTimeout(function () {
			document.querySelector("#primary-inner").appendChild(document.querySelector("#related"));}
		);}
}
}
/*------------------------------------------------------------------------------
 Comments Sidebar
------------------------------------------------------------------------------*/
ImprovedTube.commentsSidebar = function () { if (ImprovedTube.storage.comments_sidebar === true) {
	const state = ImprovedTube.commentsSidebarState || (ImprovedTube.commentsSidebarState = {
		hasApplied: 0,
		initialized: false
	});
	if (/watch\?/.test(location.href)) {
		sidebar();
		styleScrollbars();
		setGrid();
		applyObserver();
		observeLayoutChanges();
		handlePlaylistOverflow();
		if (!state.initialized) {
			window.addEventListener("resize", sidebar);
			// Listen for fullscreen changes to properly recalculate player size
			document.addEventListener("fullscreenchange", function() {
				// Delay to let YouTube update its attributes first
				setTimeout(sidebar, 100);
			});
			state.initialized = true;
		}
	}

	function sidebar () {
		resizePlayer();
		if (window.matchMedia("(min-width: 1952px)").matches) {

			if (!state.hasApplied || !isLayoutApplied(true)) {
				initialSetup()
				setTimeout(() => {moveNode(document.getElementById("columns"), document.getElementById("related"))})
			}
			else if (state.hasApplied == 2) { //from medium to big size
				setTimeout(() => {moveNode(document.getElementById("columns"), document.getElementById("related"))})
			}
			state.hasApplied = 1
		}
		else if (window.matchMedia("(min-width: 1000px)").matches) {
			if (!state.hasApplied || !isLayoutApplied(false)) {
				initialSetup();
			}
			else if (state.hasApplied == 1) { //from big to medium
				moveNode(document.getElementById("primary-inner"), document.getElementById("related"));
			}
			state.hasApplied = 2
		}
		else { /// <1000
			restoreAskPanel();
			if (state.hasApplied == 1) {
				moveNode(document.getElementById("primary-inner"), document.getElementById("related"));
				let comments = document.querySelector("#comments");
				let below = document.getElementById("below");
				moveNode(below, comments);
			}
			else if (state.hasApplied == 2) {
				let comments = document.querySelector("#comments");
				let below = document.getElementById("below");
				moveNode(below, comments);
			}
			state.hasApplied = 0;
		}
		handlePlaylistOverflow();
	}
	function setGrid () {
		let checkParentInterval = setInterval(() => {
			container = document.querySelector("#related ytd-compact-video-renderer.style-scope")?.parentElement;
			if (container) {
				clearInterval(checkParentInterval);
				container.style.display = "flex";
				container.style.flexWrap = "wrap";
				container.style.flexDirection = "row";
			}
		}, 250);
	}
	function initialSetup () {
		if (!document.getElementById("secondary-inner") || !document.getElementById("primary-inner") || !document.querySelector("#comments")) {
			scheduleSidebar();
			return;
		}
		setTimeout(() => {
			let secondaryInner = document.getElementById("secondary-inner");
			let primaryInner = document.getElementById("primary-inner");
			let comments = document.querySelector("#comments");
			if (!secondaryInner || !primaryInner || !comments) {
				scheduleSidebar();
				return;
			}
			moveNode(primaryInner, document.getElementById("panels"));
			moveNode(primaryInner, document.getElementById("related"))
			moveNode(secondaryInner, document.getElementById("chat-template"));
			moveNode(secondaryInner, comments);
			placeAskPanel(secondaryInner, comments);
		})
	}
	function moveNode (parent, child) {
		if (parent && child && child.parentElement !== parent) {
			parent.appendChild(child);
		}
	}
	function placeAskPanel(secondaryInner, comments) {
		const askPanel = document.querySelector('ytd-engagement-panel-section-list-renderer[target-id="PAyouchat"]');
		if (!askPanel || !secondaryInner) return;
		if (comments && comments.parentElement === secondaryInner) {
			secondaryInner.insertBefore(askPanel, comments);
		} else if (askPanel.parentElement !== secondaryInner) {
			secondaryInner.appendChild(askPanel);
		}
	}
	function restoreAskPanel() {
		const askPanel = document.querySelector('ytd-engagement-panel-section-list-renderer[target-id="PAyouchat"]');
		const panels = document.getElementById("panels");
		if (askPanel && panels && askPanel.parentElement !== panels) {
			panels.appendChild(askPanel);
		}
	}
	function isLayoutApplied (wideLayout) {
		const secondaryInner = document.getElementById("secondary-inner");
		const comments = document.querySelector("#comments");
		const related = document.getElementById("related");
		const relatedParent = wideLayout ? document.getElementById("columns") : document.getElementById("primary-inner");
		const askPanel = document.querySelector('ytd-engagement-panel-section-list-renderer[target-id="PAyouchat"]');

		const askPanelOk = !askPanel || (
			askPanel.parentElement === secondaryInner &&
			(!comments || comments.parentElement !== secondaryInner ||
				!!(askPanel.compareDocumentPosition(comments) & Node.DOCUMENT_POSITION_FOLLOWING))
		);
		return comments && comments.parentElement === secondaryInner && related && related.parentElement === relatedParent && askPanelOk;
	}
	function scheduleSidebar () {
		clearTimeout(state.sidebarRetryTimer);
		state.sidebarRetryTimer = setTimeout(sidebar, 250);
	}
	function resizePlayer () {
		const player = document.querySelector("#player.style-scope.ytd-watch-flexy");
		const video = document.querySelector("#player .ytp-chrome-bottom") || document.querySelector("#container .ytp-chrome-bottom");
		const watchFlexy = document.querySelector("ytd-watch-flexy");
		const primary = document.getElementById("primary");

		// Don't set inline widths in fullscreen or theater mode - let CSS handle it
		if (watchFlexy && (watchFlexy.hasAttribute("fullscreen") || watchFlexy.hasAttribute("theater"))) {
			// Clear any previously set inline widths to let CSS rules apply
			if (primary) primary.style.width = "";
			if (player) player.style.width = "";
			return;
		}

		const width = video ? video.offsetWidth + 24 : 24;
		if (width != 24 && primary && player) {
			primary.style.width = `${width}px`;
			player.style.width = `${width}px`;
		}
	}
	function styleScrollbars () {
		if (!navigator.userAgent.toLowerCase().includes("mac")) {
			let color, colorHover
			const isDarkMode = getComputedStyle(document.querySelector('ytd-app') || document.documentElement).getPropertyValue('--yt-spec-base-background') == "#0f0f0f";
			if (isDarkMode) [color, colorHover] = ["#616161", "#909090"];
			else [color, colorHover] = ["#aaaaaa", "#717171"];
			const style = document.getElementById("it-comments-sidebar-scrollbars") || document.createElement("style");
			style.id = "it-comments-sidebar-scrollbars";
			style.textContent = "";
			if (ImprovedTube.storage.comments_sidebar_scrollbars === true) {
				const cssRule = `
            #primary, #secondary {
                overflow: auto !important;
            }

            ::-webkit-scrollbar
            {
                width: 16px;
                height: 7px;
            }

            ::-webkit-scrollbar-thumb{
                background-color: ${color};
                border-radius: 10px;
                border: 4px solid transparent;
                background-clip: padding-box;
            }

            ::-webkit-scrollbar-thumb:hover{
                background-color: ${colorHover};
            }`;
				style.appendChild(document.createTextNode(cssRule));
			}
			else {	const cssRule = `
            #primary, #secondary {
                overflow: auto !important;
            }
            ::-webkit-scrollbar
            {
                width: 0px;
                height: 0px;
            }`;
			style.appendChild(document.createTextNode(cssRule));
			}
			if (!style.parentNode) {
				document.head.appendChild(style);
			}
		}
	}
	function applyObserver () {
		const video = document.querySelector("#player .ytp-chrome-bottom") || document.querySelector("#container .ytp-chrome-bottom");
		if (!video || typeof ResizeObserver === "undefined" || state.observedVideo === video) {
			return;
		}
		if (state.resizeObserver) {
			state.resizeObserver.disconnect();
		}
		const debouncedResizePlayer = debounce(resizePlayer, 200);
		state.resizeObserver = new ResizeObserver(debouncedResizePlayer);
		state.resizeObserver.observe(video);
		state.observedVideo = video;
	}
	function observeLayoutChanges () {
		const root = document.getElementById("columns") || document.body || document.documentElement;
		if (!root || typeof MutationObserver === "undefined" || state.observedLayoutRoot === root) {
			return;
		}
		if (state.layoutObserver) {
			state.layoutObserver.disconnect();
		}
		state.layoutObserver = new MutationObserver(function () {
			// Skip if the sidebar layout is already applied correctly
			const wideLayout = window.matchMedia("(min-width: 1952px)").matches;
			const mediumLayout = window.matchMedia("(min-width: 1000px)").matches;
			if ((wideLayout && state.hasApplied === 1 && isLayoutApplied(true)) ||
				(!wideLayout && mediumLayout && state.hasApplied === 2 && isLayoutApplied(false)) ||
				(!mediumLayout && state.hasApplied === 0)) {
				handlePlaylistOverflow();
				return;
			}
			clearTimeout(state.layoutTimer);
			state.layoutTimer = setTimeout(sidebar, 300);
		});
		state.layoutObserver.observe(root, {
			childList: true,
			subtree: true
		});
		state.observedLayoutRoot = root;
	}
	function debounce (callback, delay) {
		let timerId;
		return function (...args) {
			clearTimeout(timerId);
			timerId = setTimeout(() => {
				callback.apply(this, args);
			}, delay);
		};
	}
	function handlePlaylistOverflow () {
		const columns = document.getElementById("columns");
		if (!columns) return;
		// When a playlist or live chat is present, the sidebar content (playlist + comments)
		// can exceed the viewport height. The #columns overflow:hidden rule in comments.css
		// clips the bottom of the content, making the playlist and related videos invisible.
		// Allow vertical overflow so the full content is accessible.
		const playlist = document.querySelector("#playlist");
		const liveChat = document.querySelector("#chat-container");
		if (playlist || liveChat) {
			columns.style.overflow = "visible";
		} else {
			columns.style.overflow = "";
		}
	}
}
/*------------------------------------------------------------------------------
 HIDE TOP PROGRESS BAR
------------------------------------------------------------------------------*/
ImprovedTube.hideTopProgressBar = function () {
    var progressBar = document.querySelector(".top-progress-bar");
    if (progressBar) {
        progressBar.style.display = "none";
    }
};
}
/*------------------------------------------------------------------------------
 SIDEBAR
------------------------------------------------------------------------------*/
/*----------------------------------------------------------------
 TRANSCRIPT
--------------------------------------------------------------*/
ImprovedTube.transcript = function (el) { if (ImprovedTube.storage.transcript === true) {
	const available = el.querySelector('[target-id*=transcript][visibility*=HIDDEN]') || el.querySelector('[target-id*=transcript]')?.clientHeight;
	if (available) {
		if (!ImprovedTube.originalFocus) {ImprovedTube.originalFocus = HTMLElement.prototype.focus;}  // Backing up default method. Youtube doesn't use alternatives Element.prototype.scrollIntoView  window.scrollTo  window.scrollBy)
		ImprovedTube.forbidFocus =  function (ms) {
			HTMLElement.prototype.focus = function() {console.log("Preventing YouTube's scripted scrolling for a moment."); }
			if(document.hidden) ms = 3*ms;
			setTimeout(function() { HTMLElement.prototype.focus = ImprovedTube.originalFocus; }, ms); 	// Restoring JS's "focus()"
		}
		ImprovedTube.forbidFocus(2100);
		const descriptionTranscript = el.querySelector('ytd-video-description-transcript-section-renderer button[aria-label]');
		descriptionTranscript ? descriptionTranscript.click() : el.querySelector('[target-id*=transcript]')?.removeAttribute('visibility');
		if ( yt.config_.EXPERIMENT_FLAGS.kevlar_watch_grid === true ) { available.setAttribute('z-index', '98765') }
	}
}};
/*----------------------------------------------------------------
 CHAPTERS
--------------------------------------------------------------*/
ImprovedTube.chapters = function (el) { if (ImprovedTube.storage.chapters === true) {
	const available = el.querySelector('[target-id*=chapters][visibility*=HIDDEN]') || el.querySelector('[target-id*=chapters]')?.clientHeight;
	if (available) {
		if (!ImprovedTube.originalFocus) { ImprovedTube.originalFocus = HTMLElement.prototype.focus;}  // Backing up default method. Youtube doesn't use alternatives Element.prototype.scrollIntoView  window.scrollTo  window.scrollBy)
		ImprovedTube.forbidFocus =  function (ms) {
			HTMLElement.prototype.focus = function() {console.log("Preventing YouTube's scripted scrolling for a moment."); }
			if(document.hidden) ms = 3*ms;
			setTimeout(function() { HTMLElement.prototype.focus = ImprovedTube.originalFocus; }, ms); 	// Restoring JS's "focus()"
		}
		ImprovedTube.forbidFocus(2100);
		const modernChapters = el.querySelector('[modern-chapters] #navigation-button button[aria-label]');
		modernChapters ? modernChapters.click() : el.querySelector('[target-id*=chapters]')?.removeAttribute('visibility');
		if ( yt.config_.EXPERIMENT_FLAGS.kevlar_watch_grid === true ) { available.setAttribute('z-index', '98765') }
	}
}};
/*------------------------------------------------------------------------------
 LIVECHAT
------------------------------------------------------------------------------*/
ImprovedTube.livechat = function () {
	if (this.storage.livechat === "collapsed") {
		var button = this.elements.livechat && this.elements.livechat.button;
		if (button && !this.elements.livechat.collapsed) {
			button.click();
			this.elements.livechat.collapsed = true;
		}
	} else if (this.elements.livechat) {
		this.elements.livechat.collapsed = false;
	}
};
/*------------------------------------------------------------------------------
  DETAILS
------------------------------------------------------------------------------*/
/*------------------------------------------------------------------------------
  EXTRA BUTTONS BELOW THE PLAYER
------------------------------------------------------------------------------*/
ImprovedTube.improvedtubeYoutubeButtonsUnderPlayer = function () {
	if (window.self !== window.top) {	return false; 	}
	if (document.documentElement.dataset.pageType === 'video') {

		var section = document.querySelector('#subscribe-button');
	 /*  if (this.storage.description == "classic"
		||  this.storage.description == "classic_expanded" || this.storage.description == "classic_hidden"  )
	   {var section = document.querySelector('#flex.ytd-video-primary-info-renderer');}
   */
		if (section) {
			if (this.storage.below_player_loop !== false && !document.querySelector('#it-below-player-loop')) {
				var button = document.createElement('button'),
					svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
					path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
		                var transparentOrOn = .5; if (this.storage.player_always_repeat === true ) { transparentOrOn = 1; }
				button.className = 'improvedtube-player-button';
				button.id = 'it-below-player-loop';
				button.dataset.tooltip = 'Loop';
				svg.style.opacity = transparentOrOn;
				svg.setAttributeNS(null, 'viewBox', '0 0 24 24');
				path.setAttributeNS(null, 'd', 'M7 7h10v3l4-4-4-4v3H5v6h2V7zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2v4zm-4-2V9h-1l-2 1v1h1.5v4H13z');

				button.onclick = function () {
					var video = ImprovedTube.elements.video,
						svg = this.children[0];

					function matchLoopState (opacity) {
		    svg.style.opacity = opacity;
						if (ImprovedTube.storage.player_repeat_button === true) {
                   	 var otherButton = document.querySelector('#it-repeat-button');
                    	 otherButton.style.opacity = opacity;
          	        }
	            }
					if (video.hasAttribute('loop')) {
						video.removeAttribute('loop');
						matchLoopState('.5')
					} else if (!/ad-showing/.test(ImprovedTube.elements.player.className)) {
						video.setAttribute('loop', '');
						matchLoopState('1')
					}
				};

				svg.appendChild(path); 	button.appendChild(svg);
				section.insertAdjacentElement('afterend', button)
			}
			if (this.storage.below_player_pip === true && !document.querySelector('#it-below-player-pip')) {
				var button = document.createElement('button'),
					svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
					path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

				button.className = 'improvedtube-player-button';
				button.id = 'it-below-player-pip';
				button.dataset.tooltip = 'PiP';
				svg.style.opacity = '.64';
				svg.setAttributeNS(null, 'viewBox', '0 0 24 24');
				path.setAttributeNS(null, 'd', 'M19 7h-8v6h8V7zm2-4H3C2 3 1 4 1 5v14c0 1 1 2 2 2h18c1 0 2-1 2-2V5c0-1-1-2-2-2zm0 16H3V5h18v14z');

				button.onclick = function () {
					ImprovedTube.enterPip();
				};

				svg.appendChild(path);	button.appendChild(svg);
				section.insertAdjacentElement('afterend', button)
			}

			if (this.storage.below_player_screenshot !== false && !document.querySelector('#it-below-player-screenshot')) {
				var button = document.createElement('button'),
					svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
					path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

				button.className = 'improvedtube-player-button';
				button.id = 'it-below-player-screenshot';
				button.dataset.tooltip = 'Screenshot';
				svg.style.opacity = '.55';
				svg.setAttributeNS(null, 'viewBox', '0 0 24 24');
				path.setAttributeNS(null, 'd', 'M21 19V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z');

				button.onclick = ImprovedTube.screenshot;

				svg.appendChild(path);	button.appendChild(svg);
				section.insertAdjacentElement('afterend', button)
			}

			if (this.storage.below_player_keyscene !== false && !document.querySelector('#it-below-player-keyscene')) {
				var button = document.createElement('button'),
				svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
				g = document.createElementNS('http://www.w3.org/2000/svg', 'g'),
				path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

				button.className = 'improvedtube-player-button';
				button.id = 'it-below-player-keyscene';
				button.style.marginRight = '-0.2px';
				button.dataset.tooltip = 'Key Scene';
				svg.style.opacity = '.55';
				svg.setAttributeNS(null, 'viewBox', '0 0 24 24');
				g.setAttributeNS(null, 'transform', 'translate(5, 0)');
				path.setAttributeNS(null, 'd', 'M13 2 L3 14 H10 L8 22 L20 10 H13 L15 2 Z');

				button.onclick = ImprovedTube.jumpToKeyScene;

				g.appendChild(path);
				svg.appendChild(path);
				button.appendChild(svg);
				if (this.storage.below_player_screenshot !== false) {
					const screenshotButton = document.querySelector('[data-tooltip="Screenshot"]');
					screenshotButton?.parentElement?.insertBefore(button, screenshotButton);
				} else { section.insertAdjacentElement('afterend', button) }
			}

			let copyVideoUrlButton = this.storage.copy_video_url === true;

			if (this.storage.copy_video_id === true && !document.querySelector('#it-below-player-copy-video-id')) {
				var button = document.createElement('button'),
					svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
					path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

				button.className = 'improvedtube-player-button';
				button.id = 'it-below-player-copy-video-id';
				button.dataset.tooltip = 'CopyVideoId';
				svg.style.opacity = '.5';
				svg.setAttributeNS(null, 'viewBox', '0 0 24 24');
				path.setAttributeNS(null, 'd', 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2m0 16H8V7h11z');
				button.onclick = function () {
					svg.style.opacity = '1';
					const videoURL = ImprovedTube.elements.player?.getVideoUrl();
					if (copyVideoUrlButton) {
						navigator.clipboard.writeText(videoURL);
					} else {
						const videoId = videoURL.match(ImprovedTube.regex.video_id)?.[1];
						navigator.clipboard.writeText(videoId);
					}
					button.dataset.tooltip = 'Copied!';
					setTimeout(function() {
						button.dataset.tooltip = 'CopyVideoID';
						svg.style.opacity = '.5';
					}, 500);
				}

				svg.appendChild(path);	button.appendChild(svg);
				section.insertAdjacentElement('afterend', button)
			}

			if (this.storage.copy_transcript !== false && !document.querySelector('#it-below-player-copy-transcript')) {
				var button = document.createElement('button'),
					svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
					path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

				button.className = 'improvedtube-player-button';
				button.id = 'it-below-player-copy-transcript';
				button.dataset.tooltip = 'CopyTranscript';
				svg.style.opacity = '.5';
				svg.setAttributeNS(null, 'viewBox', '0 0 24 24');
				path.setAttributeNS(null, 'd', 'M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z');

				button.onclick = function () {
					ImprovedTube.copyTranscript(svg, button);
				};

				svg.appendChild(path);
				button.appendChild(svg);
				section.insertAdjacentElement('afterend', button);
			}

			if (this.storage.download_transcript === true && !document.querySelector('#it-below-player-download-transcript')) {
				const button = document.createElement('button'),
					svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
					path = document.createElementNS('http://www.w3.org/2000/svg', 'path');

				button.className = 'improvedtube-player-button';
				button.id = 'it-below-player-download-transcript';
				button.dataset.tooltip = 'DownloadTranscript';
				svg.style.opacity = '.5';
				svg.setAttributeNS(null, 'viewBox', '0 0 24 24');
				path.setAttributeNS(null, 'd', 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z');

				button.onclick = function () {
					ImprovedTube.downloadTranscript(svg, button);
				};

				svg.appendChild(path);
				button.appendChild(svg);
				section.insertAdjacentElement('afterend', button);
			}
	  }
	}
};
/*------------------------------------------------------------------------------
 EXPAND DESCRIPTION
------------------------------------------------------------------------------*/
ImprovedTube.expandDescription = function (el) {
	if (this.storage.description === "expanded") {
		if (!ImprovedTube.originalFocus) { ImprovedTube.originalFocus = HTMLElement.prototype.focus;}  // Backing up default method. Youtube doesn't use alternatives Element.prototype.scrollIntoView  window.scrollTo  window.scrollBy)
		ImprovedTube.forbidFocus =  function (ms) {
			HTMLElement.prototype.focus = function() {console.log("Preventing YouTube's scripted scrolling for a moment."); }
			if(document.hidden) ms = 3*ms;
			setTimeout(function() { HTMLElement.prototype.focus = ImprovedTube.originalFocus; }, ms); 	// Restoring JS's "focus()"
		}
		if (el) {
			ImprovedTube.forbidFocus(2100); // setTimeout(function () {ImprovedTube.elements.player.focus();}, 2500);
			el.click();
		}
		else { // wait for the description
			var tries = 0; 	var intervalMs = 210; if (location.href.indexOf('/watch?') !== -1) {var maxTries = 10;} else {var maxTries = 0;} // ...except when it is an embedded player?
			var waitForDescription = setInterval(() => {
				if (++tries >= maxTries) {
					if (el) {
						ImprovedTube.forbidFocus(2600);  // setTimeout(function () {ImprovedTube.elements.player.focus();}, 1000);
						el.click();
						clearInterval(waitForDescription);
					}
					el = document.querySelector('#description-inline-expander')
					intervalMs *= 1.11;	}}, intervalMs);
		}
	}
}
/*------------------------------------------------------------------------------
 HIDE DETAIL BUTTON
------------------------------------------------------------------------------*/
// ImprovedTube.hideDetailButton = function (el) {
//     if (el.length === 4) {
//         el[3].setAttribute("id", "Save-button");
//         el[2].setAttribute("id", "Clip-button");
//         el[1].setAttribute("id", "Thanks-button");
//     }
//     else if (el.length === 3) {
//         el[2].setAttribute("id", "Save-button");
//         el[1].setAttribute("id", "Clip-button");
//     }
// };
/*--------------------------------------------------------------
 DAY OF WEEK
--------------------------------------------------------------*/
ImprovedTube.dayOfWeek = function () {
	if (this.storage.day_of_week === true) {
		var days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
		setTimeout(function () { //YouTube related video or internal link?:
			var videoDate; try { videoDate = JSON.parse(document.querySelector('#microformat script')?.textContent)?.uploadDate
				 } catch { try { videoDate = document.querySelector("[itemprop=datePublished]").content; } catch { } }
								//..no? must be new session?
			var tempDate = new Date(videoDate);
			var element = document.querySelector(".ytd-day-of-week");
			if (!element) {
				var label = document.createElement("span");
				label.textContent = days[tempDate.getDay()] + '  ';
				label.className = "ytd-day-of-week";
				//update please:
				try { document.querySelector("#info span:nth-child(2)")?.append(label);	}
					catch {	try {document.querySelector("#info #info-strings yt-formatted-string")?.append(label);
					} catch {}
				}
			} // else { element.textContent = days[tempDate.getDay()] + ", "; }
		}, 4321);
	}
};
/*------------------------------------------------------------------------------
 SHOW EXACT UPLOAD DATE
------------------------------------------------------------------------------*/
// ImprovedTube.exactUploadDate = function () {
// 	if(this.exact_date==true && this.elements.yt_channel_link) {
// 		// var xhr = new XMLHttpRequest(),
// 		// 	key = this.storage["google-api-key"] || ImprovedTube.defaultApiKey,
// 		// 	id = this.getParam(location.href.slice(location.href.indexOf("?") + 1), "v");
// 		// xhr.open("GET", "https://www.googleapis.com/youtube/v3/videos?part=snippet&id=" + id + "&key=" + key, false);
// 		// xhr.send();
// 		// if (xhr.readyState === xhr.DONE && xhr.status === 200) {
// 		// 	var response = JSON.parse(xhr.responseText);
// 		// 	var date = response.items[0].snippet.publishedA;
// 		// 	var element = ImprovedTube.elements.exact_upload_date || document.createElement("div");
// 		// 	ImprovedTube.empty(element);
// 		// 	element.appendChild(document.createTextNode("• " + date.toLocaleDateString()));
// 		// 	element.className = "it-exact-upload-date";
// 		// 	ImprovedTube.elements.exact_upload_date = element;
// 		// 	document.querySelector("#info #info-text").appendChild(element);
// 		// }
// 		var xhr = new XMLHttpRequest(),
// 			key = this.storage["google-api-key"] || ImprovedTube.defaultApiKey,

// 			id = this.getParam(location.href.slice(location.href.indexOf("?") + 1), "v");
// 		xhr.addEventListener("load", function () {
// 			var response = JSON.parse(this.responseText);
// 				element = ImprovedTube.elements.exact_date || document.createElement("div");

// 			ImprovedTube.empty(element);

// 			if (response.error) {
// 				element.appendChild(document.createTextNode("• Error: " + response.error.code));
// 			} else {
// 				element.appendChild(document.createTextNode("• " + response.items[0].snippet.publishedAt));
// 			}

// 			element.className = "it-channel-exact-upload-date";

// 			ImprovedTube.elements.exact_date = element;

// 			document.querySelector("#info #info-text").appendChild(element);
// 		});

// 		xhr.open("GET", "https://www.googleapis.com/youtube/v3/videos?part=snippet&id=" + id + "&key=" + key, true);
// 		xhr.send();
// 		console.log("exact date toggle on")
// 	}
// 	console.log("exact date tesst")
// };
ImprovedTube.exactUploadDate = function () {
    if (this.storage.exact_date === true) {
        const xhr = new XMLHttpRequest();
        const key = this.storage["google-api-key"] || ImprovedTube.defaultApiKey;
        const id = this.getParam(location.href.slice(location.href.indexOf("?") + 1), "v");

        xhr.addEventListener("load", function () {
            const response = JSON.parse(this.responseText);
            const element = ImprovedTube.elements.exact_date || document.createElement("div");

            ImprovedTube.empty(element);

            if (response.error) {
                element.appendChild(document.createTextNode(`• Error: ${response.error.code}`));
            } else {
                const publishedDate = new Date(response.items[0].snippet.publishedAt);
                element.appendChild(document.createTextNode(`• ${publishedDate.toLocaleDateString()}`));
            }

            element.className = "it-channel-exact-upload-date";
            ImprovedTube.elements.exact_date = element;
            document.querySelector("#info #info-text").appendChild(element);
        });

        xhr.open("GET", `https://www.googleapis.com/youtube/v3/videos?part=snippet&id=${id}&key=${key}`, true);
        xhr.send();
        // console.log("exact date toggle on");
    }
};
/*------------------------------------------------------------------------------
 HOW LONG AGO THE VIDEO WAS UPLOADED
------------------------------------------------------------------------------*/
ImprovedTube.howLongAgoTheVideoWasUploaded = function () {
	if (this.storage.how_long_ago_the_video_was_uploaded === true && this.elements.yt_channel_name) {
		var xhr = new XMLHttpRequest(),
			key = this.storage["google-api-key"] || ImprovedTube.defaultApiKey,
			id = this.getParam(location.href.slice(location.href.indexOf("?") + 1), "v");

		function timeSince (date) {
			var seconds = Math.floor((new Date() - new Date(date)) / 1000),
				interval = Math.floor(seconds / 31536000);

			if (interval > 1) {
				return interval + " years ago";
			}
			interval = Math.floor(seconds / 2592000);
			if (interval > 1) {
				return interval + " months ago";
			}
			interval = Math.floor(seconds / 86400);
			if (interval > 1) {
				return interval + " days ago";
			}
			interval = Math.floor(seconds / 3600);
			if (interval > 1) {
				return interval + " hours ago";
			}
			interval = Math.floor(seconds / 60);
			if (interval > 1) {
				return interval + " minutes ago";
			}

			return Math.floor(seconds) + " seconds ago";
		}

		xhr.addEventListener("load", function () {
			var response = JSON.parse(this.responseText),
				element = ImprovedTube.elements.how_long_ago_the_video_was_uploaded || document.createElement("div");

			ImprovedTube.empty(element);

			if (response.error) {
				element.appendChild(document.createTextNode("• Error: " + response.error.code));
			} else {
				element.appendChild(document.createTextNode("• " + timeSince(response.items[0].snippet.publishedAt)));
			}

			element.className = "it-how-long-ago-the-video-was-uploaded";

			ImprovedTube.elements.how_long_ago_the_video_was_uploaded = element;

			document.querySelector("#info #info-text").appendChild(element);
		});

		xhr.open("GET", "https://www.googleapis.com/youtube/v3/videos?part=snippet&id=" + id + "&key=" + key, true);
		xhr.send();
	}
};
/*------------------------------------------------------------------------------
 SHOW CHANNEL VIDEOS COUNT
------------------------------------------------------------------------------*/
ImprovedTube.channelVideosCount = function () {
	if (this.storage.channel_videos_count === true && this.elements.yt_channel_link) {
		var key = this.storage["google-api-key"] || ImprovedTube.defaultApiKey;
		if (this.elements.yt_channel_link.href.indexOf("/channel/") == -1) {
			var xhr = new XMLHttpRequest(),
				id = this.getParam(location.href.slice(location.href.indexOf("?") + 1), "v");
			xhr.open("GET", "https://www.googleapis.com/youtube/v3/videos?part=snippet&id=" + id + "&key=" + key, false);
			xhr.send();
			if (xhr.readyState === xhr.DONE && xhr.status === 200) {
				var response = JSON.parse(xhr.responseText);
				id = response.items[0].snippet.channelId;
			}
		} else {
			id = this.elements.yt_channel_link.href.slice(this.elements.yt_channel_link.href.indexOf("/channel/") + "/channel/".length);
			if (id.indexOf("/") !== -1) {
				id = id.match(/.+?(?=\/)/)[0];
			}
		}

		xhr = new XMLHttpRequest();

		xhr.addEventListener("load", function () {
			var response = JSON.parse(this.responseText),
				parent = document.querySelector("#meta ytd-channel-name + yt-formatted-string"),
				element = ImprovedTube.elements.channel_videos_count || document.createElement("div");

			ImprovedTube.empty(element);

			if (response.error) {
				element.appendChild(document.createTextNode("• Error: " + response.error.code));
			} else {
				element.appendChild(document.createTextNode("• " + response.items[0].statistics.videoCount + " videos"));
			}

			element.className = "it-channel-videos-count";

			ImprovedTube.elements.channel_videos_count = element;

			parent.appendChild(element);

			ImprovedTube.elements.channel_videos_count = element;
		});

		xhr.open("GET", "https://www.googleapis.com/youtube/v3/channels?part=statistics&id=" + id + "&key=" + key, true);
		xhr.send();
	}
};
/*------------------------------------------------------------------------------
SHOW HDR BADGE NEXT TO THE VIDEO TITLE
------------------------------------------------------------------------------*/
ImprovedTube.hdrBadge = function () {
	var badgeClass = 'it-hdr-badge';

	function clearBadge () {
		var old = document.querySelectorAll('.' + badgeClass),
			i;
		for (i = 0; i < old.length; i++) {
			old[i].remove();
		}
	}

	clearBadge();

	var self = this || ImprovedTube;

	// Not every caller reaches this function through the storage-guarded
	// wrapper in functions.js (unit tests invoke hdrBadge directly), so the
	// function honors the setting itself: with hdr_badge off, a call only
	// clears stale badges.
	if (!self.storage || self.storage.hdr_badge !== true) { return; }

	var videoId = null;
	try { videoId = self.getParam(location.href.slice(location.href.indexOf('?') + 1), 'v'); } catch (e) {}

	function belongsToVideo (resp) {
		if (!resp || typeof resp !== 'object') { return false; }
		var id = resp.videoDetails && resp.videoDetails.videoId;
		return !id || !videoId || id === videoId;
	}

	function isHdrResponse (resp) {
		var formats, i, format, colorInfo, tc, primaries;
		if (!resp || typeof resp !== 'object' || !resp.streamingData) { return false; }
		formats = resp.streamingData.adaptiveFormats || [];
		for (i = 0; i < formats.length; i++) {
			format = formats[i] || {};
			colorInfo = format.colorInfo || {};
			tc = String(colorInfo.transferCharacteristics || '').toUpperCase();
			// PQ (SMPTE 2084 / HDR10)
			if (tc.indexOf('2084') !== -1 || tc.indexOf('PQ') !== -1) { return true; }
			// HLG (ARIB STD-B67)
			if (tc.indexOf('HLG') !== -1 || tc.indexOf('B67') !== -1 || tc.indexOf('ARIB') !== -1) { return true; }
			primaries = String(colorInfo.primaries || colorInfo.colorGamut || '').toUpperCase();
			if (primaries.indexOf('2020') !== -1 || primaries.indexOf('2100') !== -1) { return true; }
			if (String(format.qualityLabel || '').toUpperCase().indexOf('HDR') !== -1) { return true; }
			// VP9 Profile 2 is YouTube's HDR carrier codec
			if (/VP0?9[\._]0?2/i.test(format.mimeType || '')) { return true; }
		}
		return false;
	}

	function getResponse () {
		var player, resp;
		try {
			player = document.getElementById('movie_player');
			if (player && typeof player.getPlayerResponse === 'function') {
				resp = player.getPlayerResponse();
				if (resp && belongsToVideo(resp)) { return resp; }
			}
		} catch (e) {}
		try {
			if (belongsToVideo(window.ytInitialPlayerResponse)) { return window.ytInitialPlayerResponse; }
		} catch (e) {}
		return null;
	}

	function ensureBadge () {
		var title = document.querySelector('ytd-watch-metadata #title') || document.querySelector('#above-the-fold #title'),
			badge;
		if (!title) { return false; }
		if (title.querySelector('.' + badgeClass)) { return true; }
		badge = document.createElement('span');
		badge.className = badgeClass;
		badge.textContent = 'HDR';
		badge.title = 'This video offers HDR (shown even while Windows is in SDR mode)';
		title.appendChild(badge);
		return true;
	}

	function attempt (retriesLeft) {
		if (self.storage.hdr_badge !== true || document.documentElement.dataset.pageType !== 'video') { return; }
		var resp = getResponse();
		if (resp && isHdrResponse(resp)) {
			if (ensureBadge()) {
				// Title node may be re-created by YouTube after we checked; verify briefly.
				if (retriesLeft > 0) {
					setTimeout(function () {
						if (!document.querySelector('.' + badgeClass)) { attempt(retriesLeft - 1); }
					}, 1500);
				}
			} else if (retriesLeft > 0) {
				// HDR confirmed but the title node is not in the DOM yet; wait for it.
				setTimeout(function () { attempt(retriesLeft - 1); }, 1200);
			}
			return;
		}
		// Player response may not be populated yet (or belong to the previous
		// video right after SPA navigation); retry a few times, then give up.
		if (retriesLeft > 0) {
			setTimeout(function () { attempt(retriesLeft - 1); }, 1200);
		}
	}

	attempt(4);
};
if (ImprovedTube.storage.header_transparent2 === true) {
	/*------------------------------------------------------------------------------
    TURN TOP BAR TRANSPARENT WHEN SCROLLING
    ------------------------------------------------------------------------------*/
	window.addEventListener('scroll', function () {
		var masthead = document.querySelector('html[it-header-transparent=true] ytd-masthead');
		var endButtons = masthead.querySelector('#end');

		if (window.scrollY === 0) {
			endButtons.style.visibility = 'visible';
		} else {
			endButtons.style.visibility = 'hidden';
		}
	});

	function handleScroll () {
		var scrollTop = window.pageYOffset || document.documentElement.scrollTop;
		var buttonsContainer = document.getElementById('buttons');

		if (scrollTop > 100) {
			buttonsContainer.classList.add('hidden');
		} else {
			buttonsContainer.classList.remove('hidden');
		}
	}

	/*------------------------------------------------------------------------------
    CHECK IF USER IS SCROLLING
    ------------------------------------------------------------------------------*/
	window.addEventListener("scroll", handleScroll);

	function getScrollDirection () {
		var lastScrollTop = 0;
		return function () {
			var st = window.pageYOffset || document.documentElement.scrollTop;
			var scrollDirection = st > lastScrollTop ? 'down' : 'up';
			lastScrollTop = st <= 0 ? 0 : st;
			return scrollDirection;
		};
	}

	var scrollDirection = getScrollDirection();

	window.addEventListener('scroll', function () {
		var direction = scrollDirection();
		if (direction === 'down') {
			document.documentElement.setAttribute('data-scroll-direction', 'down');
		} else {
			document.documentElement.removeAttribute('data-scroll-direction');
		}
	});
}

/*------------------------------------------------------------------------------
REVERT THEATER MODE BUTTON SIZES
------------------------------------------------------------------------------*/
// sets variable condition based on player switch
ImprovedTube.playerRevertTheaterButtonSize = function () {
	if (ImprovedTube.storage.player_revert_theater_button_sizes === true) {
		document.documentElement.setAttribute('it-revert-theater-button-size', 'true');
	} else {
		document.documentElement.removeAttribute('it-revert-theater-button-size');
	}
}

// initializer
ImprovedTube.playerRevertTheaterButtonSize();

// call function on page load and on navigation
(function() {
    var run = function() { ImprovedTube.playerRevertTheaterButtonSize && ImprovedTube.playerRevertTheaterButtonSize(); };
    document.addEventListener('yt-page-data-updated', run);
    document.addEventListener('yt-navigate-finish', run);
    window.addEventListener('load', run);
    setTimeout(run, 2000); // fallback for late loads
})();

/*------------------------------------------------------------------------------
DISABLE LIKES ANIMATION
------------------------------------------------------------------------------*/
if (ImprovedTube.storage.disable_likes_animation === true) {
ImprovedTube.disableLikesAnimation = function () {
        // Find all like counters with animation
        var likeAnimated = document.querySelectorAll('yt-animated-rolling-number');
        likeAnimated.forEach(function (el) {
            // Replace with static number
            var staticValue = el.getAttribute('value') || el.textContent;
            if (staticValue) {
                var span = document.createElement('span');
                span.textContent = staticValue;
                span.style.verticalAlign = 'baseline';
                span.style.fontVariantNumeric = 'tabular-nums'; // align digits
                el.replaceWith(span);
            }
        });
    }
// Call this on page load and on navigation
(function() {
    var run = function() { ImprovedTube.disableLikesAnimation && ImprovedTube.disableLikesAnimation(); };
    document.addEventListener('yt-page-data-updated', run);
    document.addEventListener('yt-navigate-finish', run);
    window.addEventListener('load', run);
    setTimeout(run, 2000); // fallback for late loads
})();
};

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
	// the filters button / "Activate" is the master switch: off means everything off (incl. adaptive)
	if (activate && (st.video_filter_adaptive_sharpen === true || preset === 'sharp') && video && video.videoHeight) {
		const rect = video.getBoundingClientRect();
		const shown = Math.min(rect.height, rect.width * video.videoHeight / Math.max(video.videoWidth, 1)) * (window.devicePixelRatio || 1);
		scale = shown / video.videoHeight;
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
	if ((st.video_filter_renderer === 'webgl' || preset === 'sharp') && !gpuPriority && (!neutral || deband > 0) && this.glVideo && video) {
		const ok = this.glVideo.start(video, {
			brightness: b / 100, contrast: c / 100, saturation: s / 100, hue: h,
			gamma: g, temperature: temp / 100, shadows: shadows / 100,
			vibrance: vibrance / 100, sharpen: Math.min(sh / 3 + adaptive * 0.6, 1),
			soften: soften, clarity: clarity, deband: deband
		});
		if (ok) {
			if (styleEl) styleEl.remove();
			if (svgEl) svgEl.remove();
			if (btn) { btn.style.opacity = '1'; btn.classList.add('it-video-filters-active'); }
			if (!this._videoFiltersOn && st.video_filters_gpu_notice !== false && this.showStatus && this.elements.player) {
				try { this.showStatus('Enhanced renderer on – GPU video enhancement paused'); } catch (e) {}
			}
			this._videoFiltersOn = true;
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
	styleEl.textContent = `.html5-video-player video { filter: ${css.join(' ')} !important; }`;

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
	   good image scaler; when enlarging, plain bilinear. Effects then run in pass 2 on
	   real screen pixels. (A single-pass version blurred or aliased: measured.) */
	DOWN: [
		'precision highp float;',
		'varying vec2 uv; uniform sampler2D t; uniform vec2 srcPx; uniform vec2 ratio;',
		'void main(){',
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

	start: function (video, params) {
		this.params = params;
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
		// render at on-screen device resolution (keeps upscale+sharpen in one pass), capped at 4K area
		let W = Math.round(vw * k * dpr), H = Math.round(vh * k * dpr);
		const cap = Math.sqrt((3840 * 2160) / Math.max(W * H, 1));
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
		const W = this.canvas.width, H = this.canvas.height;
		// upload the current video frame
		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, this.texVideo);
		try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v); }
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
		gl.uniform2f(this.uD.srcPx, 1 / v.videoWidth, 1 / v.videoHeight);
		gl.uniform2f(this.uD.ratio, v.videoWidth / W, v.videoHeight / H);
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
		const shrink = Math.max(v.videoWidth / W, v.videoHeight / H);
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
		const tick = () => {
			if (!self.looping || self.video !== v || self._loopGen !== gen) return;
			const q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality().totalVideoFrames : -2;
			const seeked = v.paused && v.currentTime !== lastTime; // frame stepping / seeking while paused
			if (q !== lastQ || seeked || self._dirty) {
				lastQ = q; lastTime = v.currentTime; self._dirty = false;
				self.draw();
			}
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

/*------------------------------------------------------------------------------
CC (SUBTITLES) INDICATOR ON CHANNEL VIDEOS PAGE
------------------------------------------------------------------------------*/
if (ImprovedTube.storage.cc_indicator === true) {
ImprovedTube.ccIndicator = function () {
	// Selectors for video renderer elements across different YouTube page layouts
	var VIDEO_RENDERERS = [
		'ytd-grid-video-renderer',
		'ytd-rich-item-renderer',
		'ytd-compact-video-renderer',
		'ytd-video-renderer',
		'ytd-playlist-video-renderer'
	].join(',');

	function isChannelVideosPage() {
		return /\/(channel|user|c|@)[^/]+\/(videos|search)/.test(location.pathname);
	}

	/**
	 * Check if a video renderer element has captions available by examining
	 * YouTube's internal data model (__dataHost.__data.data).
	 */
	function hasCaptions(rendererEl) {
		try {
			var data = rendererEl.__dataHost && rendererEl.__dataHost.__data
				? rendererEl.__dataHost.__data.data
				: (rendererEl.data || null);

			if (!data) return false;

			// Check for "CC" badge in badges array
			var badges = data.badges || data.ownerBadges || [];
			for (var i = 0; i < badges.length; i++) {
				var badge = badges[i];
				var metadata = badge.metadataBadgeRenderer || badge;
				var label = metadata.label || metadata.style || '';
				if (label === 'CC' || label === 'Captions' ||
					metadata.style === 'BADGE_STYLE_TYPE_CC') {
					return true;
				}
			}

			// Check for captionTrackingParams
			if (data.captionTrackingParams) return true;

			// Check detailedMetadataSnippets for captionEndpoint references
			if (data.detailedMetadataSnippets) {
				for (var j = 0; j < data.detailedMetadataSnippets.length; j++) {
					var snippets = data.detailedMetadataSnippets[j].snippetText;
					if (snippets && snippets.runs) {
						for (var k = 0; k < snippets.runs.length; k++) {
							var ep = snippets.runs[k].navigationEndpoint;
							if (ep && ep.captionEndpoint) return true;
						}
					}
				}
			}

			return false;
		} catch (e) {
			return false;
		}
	}

	function updateCcIndicator(rendererEl) {
		if (!rendererEl) return;
		var hasCc = hasCaptions(rendererEl);
		var existing = rendererEl.querySelector('.it-cc-indicator');

		if (hasCc && !existing) {
			var titleAnchor = rendererEl.querySelector('#video-title a, h3#video-title a');
			if (!titleAnchor) return;

			var indicator = document.createElement('span');
			indicator.className = 'it-cc-indicator';
			indicator.textContent = 'CC';
			indicator.title = 'Captions available';
			indicator.style.cssText = 'font-family:Roboto,Arial,sans-serif;font-size:10px;font-weight:500;color:var(--yt-spec-text-secondary);background:var(--yt-spec-badge-chip-background);border-radius:2px;padding:1px 4px;margin-left:4px;vertical-align:middle;display:inline-block;line-height:14px;cursor:default;';
			titleAnchor.parentNode.insertBefore(indicator, titleAnchor.nextSibling);
		} else if (!hasCc && existing) {
			existing.remove();
		}
	}

	function scanAllRenderers() {
		if (!isChannelVideosPage()) return;
		document.querySelectorAll(VIDEO_RENDERERS).forEach(updateCcIndicator);
	}

	scanAllRenderers();

	document.addEventListener('yt-navigate-finish', function () {
		setTimeout(scanAllRenderers, 300);
	});

	var ccObserver = new MutationObserver(function (mutations) {
		if (!isChannelVideosPage()) return;
		for (var i = 0; i < mutations.length; i++) {
			if (mutations[i].type !== 'childList') continue;
			for (var j = 0; j < mutations[i].addedNodes.length; j++) {
				var node = mutations[i].addedNodes[j];
				if (node.nodeType !== 1) continue;
				if (node.nodeName && VIDEO_RENDERERS.indexOf(node.nodeName.toLowerCase()) !== -1) {
					updateCcIndicator(node);
				}
				var children = node.querySelectorAll ? node.querySelectorAll(VIDEO_RENDERERS) : [];
				for (var k = 0; k < children.length; k++) {
					updateCcIndicator(children[k]);
				}
			}
		}
	});

	ccObserver.observe(document.body, { childList: true, subtree: true });
};

(function() {
	var run = function() { ImprovedTube.ccIndicator && ImprovedTube.ccIndicator(); };
	document.addEventListener('yt-navigate-finish', run);
	window.addEventListener('load', run);
	setTimeout(run, 1000);
})();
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
