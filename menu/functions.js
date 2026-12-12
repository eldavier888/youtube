/*--------------------------------------------------------------
>>> FUNCTIONS:
----------------------------------------------------------------
# Attributes
# Export settings
# Import settings
--------------------------------------------------------------*/

/*--------------------------------------------------------------
# HARDWARE CODEC SUPPORT
  Which codecs the GPU decodes in hardware (powerEfficient) at 1080p60.
  Resolves to {h264, vp9, av1} booleans, or null if the API is missing.
--------------------------------------------------------------*/

extension.hardwareCodecSupport = function () {
	if (extension._hwCodecs) return extension._hwCodecs;
	var configs = {
		h264: 'video/mp4; codecs="avc1.640028"',
		vp9: 'video/webm; codecs="vp09.00.40.08"',
		av1: 'video/mp4; codecs="av01.0.08M.08"'
	};
	if (!navigator.mediaCapabilities || !navigator.mediaCapabilities.decodingInfo) {
		return extension._hwCodecs = Promise.resolve(extension.hardwareCodecSupportFromGPU());
	}
	return extension._hwCodecs = Promise.all(Object.keys(configs).map(function (key) {
		return navigator.mediaCapabilities.decodingInfo({
			type: 'media-source',
			video: {contentType: configs[key], width: 1920, height: 1080, bitrate: 4000000, framerate: 60}
		}).then(function (info) {
			return [key, !!(info.supported && info.powerEfficient)];
		}).catch(function () {
			return [key, false];
		});
	})).then(function (results) {
		var hw = {};
		results.forEach(function (r) { hw[r[0]] = r[1]; });
		// API answered but reported nothing hardware-accelerated: cross-check the GPU table
		if (!(hw.h264 || hw.vp9 || hw.av1)) return extension.hardwareCodecSupportFromGPU() || hw;
		return hw;
	}).catch(function () {
		return extension.hardwareCodecSupportFromGPU();
	});
};

/* Fallback: identify the GPU via WebGL and look up hardware decode support.
   Returns {h264, vp9, av1, gpu} or null when the GPU is unknown. */
extension.hardwareCodecSupportFromGPU = function () {
	var gpu = '';
	try {
		var gl = document.createElement('canvas').getContext('webgl');
		var ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
		gpu = (gl && (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))) || '';
	} catch (e) {}
	var g = gpu.toLowerCase();
	if (!g) return null;
	var num = function (re) { var m = g.match(re); return m ? parseInt(m[1], 10) : 0; };
	var hw = null;
	if (/nvidia|geforce|rtx|gtx|quadro/.test(g)) {
		var rtx = num(/rtx\s*a?(\d{4})/), gtx = num(/gtx\s*(\d{3,4})/);
		hw = {h264: true, vp9: rtx > 0 || gtx >= 1050, av1: rtx >= 3000 || /rtx\s*a\d{4}|ada|blackwell/.test(g)};
	} else if (/amd|radeon/.test(g)) {
		var rx = num(/rx\s*(\d{4})/);
		hw = {h264: true, vp9: rx >= 5000 || /vega|780m|760m|680m|660m/.test(g), av1: (rx >= 6000 && !/rx\s*65\d\d/.test(g)) || /780m|760m|680m|660m|890m|880m/.test(g)};
	} else if (/intel/.test(g)) {
		hw = {h264: true, vp9: !/hd graphics [234]\d{3}/.test(g), av1: /arc|iris xe|xe graphics|uhd graphics 7\d\d|graphics \(?(1[1-9]|2\d)/.test(g)};
	} else if (/apple/.test(g)) {
		hw = {h264: true, vp9: true, av1: /m[3-9]/.test(g)};
	} else if (/adreno|mali|qualcomm/.test(g)) {
		hw = {h264: true, vp9: true, av1: /adreno.*(7[3-9]\d|8\d\d)/.test(g)};
	}
	if (hw) hw.gpu = gpu;
	return hw;
};

/*--------------------------------------------------------------
# ATTRIBUTES
--------------------------------------------------------------*/

extension.attributes = function () {
	var attributes = {
		theme: true,
		improvedtube_home: true,
		title_version: true,
		it_general: true,
		it_appearance: true,
		it_themes: true,
		it_player: true,
		it_playlist: true,
		it_channel: true,
		it_shortcuts: true,
		it_blocklist: true,
		it_analyzer: true,
		layer_animation_scale: false
	};

	for (var attribute in attributes) {
		var value = satus.storage.get(attribute);

		if (attribute === 'improvedtube_home') {
			attribute = 'home-style';
		}

		if (attribute === 'theme' && !value) {
			extension.skeleton.rendered.removeAttribute('theme');
		}

		if (satus.isset(value)) {
			extension.skeleton.rendered.setAttribute(attribute.replace('it_', '').replace(/_/g, '-'), value);
		}
	}
};

/*--------------------------------------------------------------
# TEXT PROMPT
--------------------------------------------------------------*/
// In-menu replacement for window.prompt(). Firefox draws the native
// prompt wider than the popup, so it gets cut off (#4444).
extension.prompt = function (message, defaultValue, callback) {
	var field = {
		component: 'text-field',
		storage: false,
		rows: 1,
		lineNumbers: false
	};
	var modal = satus.render({
		component: 'modal',
		variant: 'confirm',
		content: {
			message: {
				component: 'span',
				text: message
			},
			field: field
		},
		ok: function () {
			callback(field.rendered.value);
		}
	}, extension.skeleton.rendered);

	field.rendered.style.marginTop = '8px';
	field.rendered.value = defaultValue || '';
	field.rendered.pre.update();
	field.rendered.input.addEventListener('keydown', function (event) {
		if (event.key === 'Enter') {
			event.preventDefault();
			modal.close();
			callback(field.rendered.value);
		}
	});
	field.rendered.focus();
};

/*--------------------------------------------------------------
# EXPORT SETTINGS
--------------------------------------------------------------*/

extension.exportSettings = function () {
	if (location.href.indexOf('action=export-settings') !== -1) {
		satus.render({
			component: 'modal',
			variant: 'confirm',
			content: 'areYouSureYouWantToExportTheData',
			buttons: {
				cancel: {
					component: 'button',
					text: 'cancel',
					on: {
						click: function () {
							this.modalProvider.close();
						}
					}
				},
				ok: {
					component: 'button',
					text: 'ok',
					on: {
						click: function () {
							try {
								var now = new Date();
								var pad = function (value) {
									return (value < 10 ? '0' : '') + value;
								};
								var timestamp = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + '_' + pad(now.getHours()) + '-' + pad(now.getMinutes());
								var filename = 'improvedtube-settings-' + timestamp + '.json';
								var blob = new Blob([JSON.stringify(satus.storage.data)], {
									type: 'application/json;charset=utf-8'
								});
								var url = URL.createObjectURL(blob);

								// Detect Safari: Safari doesn't support chrome.downloads API
								var isSafari = /^((?!chrome|android|Firefox|Vivaldi|Edge|Brave|Opera|MSIE|OPR).)*safari/i.test(navigator.userAgent);
								var isChrome = typeof chrome !== 'undefined' && chrome.downloads;

								if (isSafari || !isChrome) {
									// Fallback for Safari: use anchor tag with download attribute
									var a = document.createElement('a');
									a.href = url;
									a.download = filename;
									document.body.appendChild(a);
									a.click();
									document.body.removeChild(a);
									setTimeout(function () {
										close();
									}, 1000);
								} else {
									// Use chrome.downloads API for Chrome/Edge/Firefox
									chrome.permissions.request({
										permissions: ['downloads']
									}, function (granted) {
										if (granted) {
											chrome.downloads.download({
												url: url,
												filename: filename,
												saveAs: true
											}, function () {
												setTimeout(function () {
													close();
												}, 1000);
											});
										}
									});
								}
							} catch (error) {
								console.error(error);
							}
						}
					}
				}
			}
		}, extension.skeleton.rendered);
	}
};

/*--------------------------------------------------------------
# IMPORT SETTINGS
--------------------------------------------------------------*/

extension.importSettings = function () {
	if (location.href.indexOf('action=import-settings') !== -1) {
		satus.render({
			component: 'modal',
			variant: 'confirm',
			content: 'areYouSureYouWantToImportTheData',
			buttons: {
				cancel: {
					component: 'button',
					text: 'cancel',
					on: {
						click: function () {
							this.modalProvider.close();
						}
					}
				},
				ok: {
					component: 'button',
					text: 'ok',
					on: {
						click: function () {
							var input = document.createElement('input');

							input.type = 'file';

							input.addEventListener('change', function () {
								var file_reader = new FileReader();

								file_reader.onload = function () {
									var data = JSON.parse(this.result);
									for (var key in data) {
										satus.storage.set(key, data[key]);
									}

									setTimeout(function () {
										chrome.runtime.sendMessage({
											action: 'import-settings'
										});

										setTimeout(function () {
											close();
										}, 128);
									}, 256);
								};

								file_reader.readAsText(this.files[0]);
							});

							input.click();
						}
					}
				}
			}
		}, extension.skeleton.rendered);
	}
};

/*--------------------------------------------------------------
# sync SETTINGS
--------------------------------------------------------------*/

extension.pushSettings = function () {
	satus.render({
		component: 'modal',
		variant: 'confirm',
		content: 'areYouSureYouWantToSyncTheData',
		buttons: {
			cancel: {
				component: 'button',
				text: 'cancel',
				on: {
					click: function () {
						this.modalProvider.close();
					}
				}
			},
			ok: {
				component: 'button',
				text: 'ok',
				on: {
					click: function () {
						try {
							chrome.storage.sync.clear();
							var blob = JSON.stringify(satus.storage.data);
							chrome.storage.sync.set({settings: blob});
						} catch (error) {
							console.error(error);
						}
						this.modalProvider.close();
					}
				}
			}
		}
	}, extension.skeleton.rendered);
}

extension.pullSettings = function () {

	satus.render({
		component: 'modal',
		variant: 'confirm',
		content: 'areYouSureYouWantToImportTheData',
		buttons: {
			cancel: {
				component: 'button',
				text: 'cancel',
				on: {
					click: function () {
						this.modalProvider.close();
					}
				}
			},
			ok: {
				component: 'button',
				text: 'ok',
				on: {
					click: function () {
						chrome.storage.sync.get('settings', function (r) {
							var data = JSON.parse(r['settings']);
							for (var key in data) {
								satus.storage.set(key, data[key]);
							}
						});
						this.modalProvider.close();
					}
				}
			}
		}
	}, extension.skeleton.rendered);
}
