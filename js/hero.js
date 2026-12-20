/* ============================================================
   Home page hero: the looping wavefield.

   The markup carries two poster images (light and dark), which is the
   whole picture when JavaScript is off. This script lays the video over
   them, and only after the page has loaded, so the loop never competes
   with the stylesheet, the fonts or the poster for the first paint.

   It does not start by itself when the reader has asked for reduced
   motion or for data saving; the poster stays, with a play button. The
   button is always there once the script runs: a loop that starts on its
   own and runs for more than five seconds needs a way to stop it.

   Two encodings per theme: WebM (VP9), about 130 KB, and MP4 (H.264),
   about 280 KB, for browsers without VP9. The theme switch swaps the
   file and carries the playback position across.
   ============================================================ */
(function () {
	'use strict';

	var frame = document.getElementById('hero-frame');
	if (!frame) { return; }
	var video = frame.querySelector('video');
	var btn = document.getElementById('hero-toggle');
	var base = frame.getAttribute('data-video');
	if (!video || !btn || !base || typeof video.canPlayType !== 'function') { return; }

	var ICONS = {
		pause: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4.5 3v10M11.5 3v10" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" fill="none"/></svg>',
		play: '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M5 2.8v10.4L13 8z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>'
	};

	var media = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
	var saver = !!(navigator.connection && navigator.connection.saveData);

	var wanted = !((media && media.matches) || saver);   // should the loop be running?
	var onScreen = true;
	var started = false;                                 // set once the page has loaded
	var loaded = null;                                   // theme of the file in the element

	function isDark() {
		var attr = document.documentElement.dataset.theme;
		if (attr === 'dark') { return true; }
		if (attr === 'light') { return false; }
		return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
	}

	function file(theme) {
		var vp9 = video.canPlayType('video/webm; codecs="vp9"');
		return base + '-' + theme + (vp9 ? '.webm' : '.mp4');
	}

	// Put the current theme's file in the element, keeping the position.
	function load() {
		var theme = isDark() ? 'dark' : 'light';
		if (loaded === theme) { return; }
		var at = loaded ? video.currentTime : 0;
		loaded = theme;
		// Back to the poster until the new file has a frame to show, so a
		// theme switch never flashes a frame of the wrong theme.
		frame.classList.remove('is-live');
		video.preload = 'auto';
		video.src = file(theme);
		video.load();
		if (at) {
			video.addEventListener('loadedmetadata', function seek() {
				video.removeEventListener('loadedmetadata', seek);
				video.currentTime = at;
			});
		}
	}

	function draw() {
		btn.innerHTML = wanted ? ICONS.pause : ICONS.play;
		btn.setAttribute('aria-label', wanted ? 'Pause the animation' : 'Play the animation');
		btn.setAttribute('title', wanted ? 'Pause' : 'Play');
	}

	function sync() {
		if (wanted && onScreen) {
			load();
			var p = video.play();
			if (p && p.catch) {
				// Autoplay refused (iOS Low Power Mode, a browser setting):
				// fall back to the poster and offer the button.
				p.catch(function () {
					if (video.paused && wanted && onScreen) { wanted = false; draw(); }
				});
			}
		} else {
			video.pause();
		}
		draw();
	}

	// The video becomes visible once it has a frame of its own to show.
	function live() { if (loaded) { frame.classList.add('is-live'); } }
	video.addEventListener('playing', live);
	video.addEventListener('seeked', live);

	btn.addEventListener('click', function () {
		wanted = !wanted;
		sync();
	});

	document.addEventListener('gprmax:themechange', function () {
		if (!loaded) { return; }        // nothing fetched yet: the posters follow the theme in CSS
		load();
		if (wanted && onScreen) { sync(); }
	});

	// No point decoding a loop nobody can see.
	if ('IntersectionObserver' in window) {
		new IntersectionObserver(function (entries) {
			onScreen = entries[entries.length - 1].isIntersecting;
			if (started) { sync(); }
		}, { threshold: 0.05 }).observe(frame);
	}

	function start() {
		started = true;
		btn.hidden = false;
		sync();
	}

	draw();
	if (document.readyState === 'complete') { start(); }
	else { window.addEventListener('load', start); }
})();
