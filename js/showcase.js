/* ============================================================
   Showcase cards -> modal.

   The markup stays a <details> per card, so with JavaScript off the
   write-up still expands inline and remains readable and indexable.
   With JavaScript on, opening a card instead moves its content into one
   shared <dialog> and calls showModal(), which gives us for free:

     * only one card open at a time (there is only one dialog);
     * Esc to close, and a focus trap, and the rest of the page inert;
     * a ::backdrop to tint and blur behind.

   The content is moved rather than cloned, so images already decoded
   are not fetched twice and there is only ever one copy in the DOM.

   Two further things live here because they need the same list of
   cards: each card's address (/#rimfax opens that write-up), and the
   row of buttons that filters the grid by field.
   ============================================================ */
(function () {
	'use strict';

	var cards = document.querySelectorAll('details.showcase-item');
	if (!cards.length) { return; }

	// No <dialog> support: leave the plain inline <details> behaviour alone.
	var dialog = document.createElement('dialog');
	if (typeof dialog.showModal !== 'function') { return; }

	dialog.className = 'showcase-modal';
	dialog.innerHTML =
		'<button type="button" class="showcase-modal-close" aria-label="Close">' +
		'<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">' +
		'<path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="1.8" ' +
		'stroke-linecap="round" fill="none"/></svg></button>' +
		'<div class="showcase-modal-body"></div>';
	document.body.appendChild(dialog);

	var body = dialog.querySelector('.showcase-modal-body');
	var openCard = null;

	function close() {
		if (dialog.open) { dialog.close(); }
	}

	function restore() {
		// Put the write-up back where it came from.
		if (openCard) {
			var card = openCard;
			var detail = body.firstElementChild;
			if (detail) { card.appendChild(detail); }
			card.open = false;
			openCard = null;

			// Take the card out of the address bar again. If opening it
			// added a history entry, step back over that entry, so Back
			// does not reopen what was just closed; if the reader arrived
			// on a link to the card there is nothing to step back to, and
			// the hash is simply removed.
			if (card.id && location.hash === '#' + card.id) {
				if (history.state && history.state.showcase === card.id) { history.back(); }
				else { history.replaceState(null, '', location.pathname + location.search); }
			}
		}
		document.body.style.overflow = '';
	}

	// viaUrl: the address bar already names this card (a link to it, or
	// Back/Forward), so it must not be given another history entry.
	function show(card, viaUrl) {
		var detail = card.querySelector('.showcase-detail');
		if (!detail) { return; }

		openCard = card;
		body.appendChild(detail);

		// Name the dialog after the card's own heading.
		var h = detail.querySelector('h3');
		if (h) {
			if (!h.id) { h.id = 'showcase-title-' + (card.id || Math.random().toString(36).slice(2)); }
			dialog.setAttribute('aria-labelledby', h.id);
		} else {
			dialog.removeAttribute('aria-labelledby');
		}

		// No banner image: the write-up carries its own captioned figure,
		// and a strip cropped from the same figure above it only repeated
		// it with the axes sliced off.
		document.body.style.overflow = 'hidden';   // showModal does not lock scroll
		dialog.showModal();
		body.scrollTop = 0;

		// Each card has an address: /#rimfax opens that write-up. Opening
		// one by hand puts its address in the bar, as a history entry, so
		// it can be copied and so Back closes it (which is what Back does
		// to an overlay on a phone).
		if (!viaUrl && card.id) {
			history.pushState({ showcase: card.id }, '', '#' + card.id);
		}
	}

	cards.forEach(function (card) {
		card.addEventListener('toggle', function () {
			if (!card.open || openCard === card) { return; }

			// Undo the inline expansion; the dialog is doing the work.
			card.open = false;
			show(card, false);
		});
	});

	// The close event is queued, not immediate. If route() has already
	// swapped one card for another by the time it arrives, the dialog is
	// open again and there is nothing to tidy.
	dialog.addEventListener('close', function () {
		if (!dialog.open) { restore(); }
	});
	dialog.querySelector('.showcase-modal-close').addEventListener('click', close);

	// Click outside the panel closes. showModal makes the backdrop part of
	// the dialog's own box, so a click landing on the dialog itself rather
	// than its contents is a backdrop click.
	dialog.addEventListener('click', function (e) {
		if (e.target === dialog) { close(); }
	});

	// ---- Addresses --------------------------------------------------------
	// Make the dialog agree with the address bar: on arrival, and on
	// Back/Forward. A hash that is not a card (#quick-start) is left to
	// the browser.
	function route() {
		var id = '';
		try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { /* malformed escape */ }
		var card = id ? document.getElementById(id) : null;
		if (card && !card.classList.contains('showcase-item')) { card = null; }

		if (card === openCard) { return; }
		if (dialog.open) { dialog.close(); restore(); }
		if (card) { show(card, true); }
	}

	window.addEventListener('popstate', route);
	window.addEventListener('hashchange', route);
	route();

	// ---- Filter by field --------------------------------------------------
	// One button per category, read from the cards' own pills, plus "All".
	// The bar is empty and hidden in the markup: without this script there
	// is nothing to filter with, so nothing is shown.
	var bar = document.getElementById('showcase-filter');
	if (bar) {
		var tagOf = function (card) {
			var t = card.querySelector('.showcase-tag');
			return t ? t.textContent.replace(/^\s+|\s+$/g, '') : '';
		};
		var tags = [];
		cards.forEach(function (card) {
			var t = tagOf(card);
			if (t && tags.indexOf(t) === -1) { tags.push(t); }
		});
		tags.sort();

		if (tags.length > 1) {
			var status = document.createElement('span');
			status.className = 'visually-hidden';
			status.setAttribute('role', 'status');

			var buttons = [];
			var choose = function (tag) {
				var shown = 0;
				cards.forEach(function (card) {
					var on = !tag || tagOf(card) === tag;
					card.hidden = !on;
					if (on) { shown++; }
				});
				buttons.forEach(function (b) {
					b.setAttribute('aria-pressed', String(b.getAttribute('data-tag') === (tag || '')));
				});
				status.textContent = shown + (shown === 1 ? ' study shown' : ' studies shown');
			};

			[''].concat(tags).forEach(function (tag) {
				var b = document.createElement('button');
				b.type = 'button';
				b.className = 'chip';
				b.textContent = tag || 'All';
				b.setAttribute('data-tag', tag);
				b.setAttribute('aria-pressed', String(!tag));
				b.addEventListener('click', function () { choose(tag); });
				buttons.push(b);
				bar.appendChild(b);
			});
			bar.appendChild(status);
			bar.hidden = false;
		}
	}
})();
