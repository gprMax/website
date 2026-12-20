/* ============================================================
   Mini community map for the shared "Usage" sidebar panel
   (_includes/sidebar.html). Non-interactive: the whole strip is a
   link through to usermap.shtml, where the full map lives.
   Reads the same users/pins.geojson the full map uses.

   Leaflet is loaded from here, and only when the map is about to
   be seen. It used to sit in <head> on every page, which cost a
   render-blocking stylesheet, 42 KB of script, four tiles and the
   pins file even on a phone, where this panel starts collapsed
   and most visitors never open it.
   ============================================================ */

(function () {
	'use strict';

	var box = document.getElementById('gprmax-usermap');
	if (!box || !document.getElementById('gprmax-usermap-canvas')) { return; }

	// The site root, worked out from this script's own address so the
	// paths below hold under a baseurl. currentScript is only set while
	// the script is first running, so it is read here and not later.
	var here = document.currentScript && document.currentScript.src;
	var root = here ? here.replace(/js\/usage-map\.js.*$/, '') : '';

	// ------------------------------------------------ loading Leaflet ---

	function loadLeaflet(done) {
		// usermap.shtml loads Leaflet in <head>; if a page ever carries
		// both maps there is nothing to fetch.
		if (window.L) { done(); return; }

		var waiting = 2;
		function arrived() {
			waiting -= 1;
			if (waiting === 0 && window.L) { done(); }
		}

		// The map is built only once both have arrived: without its
		// stylesheet Leaflet lays the tiles out as a column of images.
		var css = document.createElement('link');
		css.rel = 'stylesheet';
		css.href = root + 'lib/leaflet/leaflet.css';
		css.onload = arrived;

		var js = document.createElement('script');
		js.src = root + 'lib/leaflet/leaflet.js';
		js.onload = arrived;

		// If either fails the strip stays as it is in the markup: a
		// plain panel reading "Users around the world", still a link.
		document.head.appendChild(css);
		document.head.appendChild(js);
	}

	// Wait for the panel to come within reach of the viewport. A closed
	// <details> has no box, so on a phone this fires when the reader opens
	// the Usage panel and not before.
	function whenNear(el, run) {
		if (!('IntersectionObserver' in window)) { run(); return; }
		var io = new IntersectionObserver(function (entries) {
			for (var i = 0; i < entries.length; i++) {
				if (entries[i].isIntersecting) { io.disconnect(); run(); return; }
			}
		}, { rootMargin: '300px 0px' });
		io.observe(el);
	}

	// And not until the page itself has finished loading: on a desktop
	// the panel is on screen from the start, and the map should not
	// compete with the page's own images for the connection.
	function whenLoaded(run) {
		if (document.readyState === 'complete') { run(); return; }
		window.addEventListener('load', run, { once: true });
	}

	whenLoaded(function () {
		whenNear(box, function () { loadLeaflet(init); });
	});

	// ---------------------------------------------------------- the map ---

	function init() {
		var L = window.L;

		var map = L.map('gprmax-usermap-canvas', {
			center: [22, 8],
			zoom: 1,
			zoomSnap: 0,          // fit the pins exactly rather than to whole zoom levels
			zoomControl: false,
			attributionControl: true,
			dragging: false,
			scrollWheelZoom: false,
			doubleClickZoom: false,
			boxZoom: false,
			keyboard: false,
			touchZoom: false
		});

		// Basemap and pins follow the site theme: dark tiles and the dark
		// heading token (brand pink) on the dark page; light tiles and
		// brand purple otherwise.
		var gmDark = (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
			&& document.documentElement.dataset.theme !== 'light')
			|| document.documentElement.dataset.theme === 'dark';
		var gmPin = (getComputedStyle(document.body).getPropertyValue('--heading') || '#55037F').trim() || '#55037F';
		// Esri Gray Canvas: near-monochrome, so it carries no colour that competes
		// with the pins, and needs no API key. (CARTO's basemaps started demanding
		// one and now serve "API KEY REQUIRED" watermarked tiles.)
		function tileUrl(dark) {
			return 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_'
				+ (dark ? 'Dark' : 'Light') + '_Gray_Base/MapServer/tile/{z}/{y}/{x}';
		}

		var tiles = L.tileLayer(tileUrl(gmDark), {
			attribution: 'Tiles &copy; <a href="https://www.esri.com">Esri</a> &mdash; Esri, DeLorme, NAVTEQ',
			maxZoom: 16,
			noWrap: true          // one world only; a repeated copy with no pins reads as a bug
		}).addTo(map);

		var halo = L.canvas({ padding: 0.5 });
		var core = L.canvas({ padding: 0.5 });

		var pinBounds = null;

		// Show every pin, with a hair of margin so none sits on an edge.
		// An earlier version fitted the longitude span to the width and
		// let the top and bottom crop, which cut off the New Zealand and
		// west-coast pins; fitting the bounds themselves keeps the lot.
		function showAllPins() {
			if (!pinBounds || !pinBounds.isValid()) { return; }

			map.fitBounds(pinBounds, { padding: [4, 4], animate: false });

			// The pins straddle the Pacific, so fitBounds centres the view
			// far enough east that the strip runs past the antimeridian —
			// and with noWrap there is nothing to draw out there, leaving a
			// blank band. Slide the centre back until the world covers the
			// full width; the pins stay inside because the strip is wider
			// than their longitude span at this zoom.
			var size = map.getSize();
			var worldPx = 256 * Math.pow(2, map.getZoom());
			if (worldPx > size.x) {
				var halfSpan = (size.x / 2) / (worldPx / 360);
				var c = map.getCenter();
				var lng = Math.min(180 - halfSpan, Math.max(-180 + halfSpan, c.lng));
				if (lng !== c.lng) {
					map.setView([c.lat, lng], map.getZoom(), { animate: false });
				}
			}
		}

		// Leaflet resizes the canvas with the frame but keeps the centre and
		// zoom it was given, so without this the view stays at whatever the
		// window was on load: pins drop off the edges as it narrows, and the
		// sides go grey as it widens. Fires after Leaflet's own rAF-debounced
		// invalidateSize, so it costs one fitBounds per settled resize.
		map.on('resize', showAllPins);

		// The basemap and pin colour are chosen in JS, so the CSS-only theme
		// switch cannot restyle them; swap them when the theme changes.
		document.addEventListener('gprmax:themechange', function (e) {
			tiles.setUrl(tileUrl(e.detail.dark));
			var colour = (getComputedStyle(document.body).getPropertyValue('--heading') || '').trim();
			if (colour) {
				map.eachLayer(function (l) {
					if (l.setStyle && l.options && l.options.fillColor) {
						l.setStyle({ fillColor: colour });
					}
				});
			}
		});

		fetch(root + 'users/pins.geojson', { cache: 'no-cache' })
			.then(function (r) {
				if (!r.ok) throw new Error('HTTP ' + r.status);
				return r.json();
			})
			.then(function (data) {
				var features = data.features || [];
				var bounds = L.latLngBounds([]);

				features.forEach(function (f) {
					var c = f.geometry && f.geometry.coordinates;
					if (!c || c.length < 2) return;
					bounds.extend([c[1], c[0]]);
					// Radii scaled down from the old homepage teaser for the
					// panel-sized strip.
					L.circleMarker([c[1], c[0]], {
						renderer: halo, radius: 5, stroke: false,
						fillColor: gmPin, fillOpacity: 0.15, interactive: false
					}).addTo(map);
					L.circleMarker([c[1], c[0]], {
						renderer: core, radius: 1.8, stroke: false,
						fillColor: gmPin, fillOpacity: 0.95, interactive: false
					}).addTo(map);
				});

				pinBounds = bounds;
				showAllPins();

				document.getElementById('gprmax-usermap-text').innerHTML =
					'<b>' + features.length + '</b> users worldwide';
			})
			.catch(function () {
				document.getElementById('gprmax-usermap-text').textContent =
					'Users worldwide';
			});
	}
})();
