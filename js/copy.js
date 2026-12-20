/* ============================================================
   Copy buttons.

   <button class="copy-btn" data-copy="#some-id" hidden>Copy</button>
   copies the text of the element the selector names. The buttons are
   hidden in the markup and revealed here, so one never appears where it
   cannot work: no JavaScript, or no Clipboard API (which needs https).

   Used for the install command and the quick-start script on the home
   page and for the BibTeX entry on Publications.
   ============================================================ */
(function () {
	'use strict';

	if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') { return; }

	Array.prototype.forEach.call(document.querySelectorAll('.copy-btn[data-copy]'), function (btn) {
		var target = document.querySelector(btn.getAttribute('data-copy'));
		if (!target) { return; }

		var label = btn.textContent;
		var timer = null;
		// Announces "Copied" to a screen reader when the label changes.
		btn.setAttribute('aria-live', 'polite');
		btn.hidden = false;

		function say(text, cls) {
			btn.textContent = text;
			btn.classList.toggle('is-copied', cls === 'ok');
			clearTimeout(timer);
			timer = setTimeout(function () {
				btn.textContent = label;
				btn.classList.remove('is-copied');
			}, 1800);
		}

		btn.addEventListener('click', function () {
			// Trimmed, because the markup around a code block is not part of
			// it; a block of several lines gets its final newline back.
			var text = target.textContent.replace(/^\s+|\s+$/g, '');
			if (text.indexOf('\n') !== -1) { text += '\n'; }
			navigator.clipboard.writeText(text).then(
				function () { say('Copied', 'ok'); },
				function () { say('Copy failed'); }
			);
		});
	});
})();
