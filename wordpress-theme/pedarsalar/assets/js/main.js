/**
 * Pedarsalar Landing — front-end behaviour.
 * No dependencies: sticky header shadow, mobile menu, language menu, reveal on scroll.
 */
(function () {
	'use strict';

	var header = document.getElementById('site-header');
	var navToggle = document.querySelector('.nav-toggle');
	var siteNav = document.getElementById('site-nav');

	function setMenu(open) {
		if (!header || !navToggle) {
			return;
		}
		header.classList.toggle('nav-open', open);
		navToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
		navToggle.setAttribute(
			'aria-label',
			open ? navToggle.getAttribute('data-close-label') : navToggle.getAttribute('data-open-label')
		);
	}

	if (navToggle && header && siteNav) {
		navToggle.addEventListener('click', function () {
			setMenu(!header.classList.contains('nav-open'));
		});

		siteNav.addEventListener('click', function (event) {
			if (event.target.closest('a')) {
				setMenu(false);
			}
		});

		document.addEventListener('click', function (event) {
			if (!header.classList.contains('nav-open')) {
				return;
			}
			if (!header.contains(event.target)) {
				setMenu(false);
			}
		});

		document.addEventListener('keydown', function (event) {
			if (event.key === 'Escape' && header.classList.contains('nav-open')) {
				setMenu(false);
				navToggle.focus();
			}
		});

		window.addEventListener('resize', function () {
			if (window.innerWidth > 1200) {
				setMenu(false);
			}
		});
	}

	// Shadow under the sticky header once the page is scrolled.
	if (header) {
		var updateHeader = function () {
			header.classList.toggle('is-scrolled', window.scrollY > 8);
		};
		updateHeader();
		window.addEventListener('scroll', updateHeader, { passive: true });
	}

	// Close the language dropdown when clicking elsewhere or pressing Escape.
	var langSwitch = document.querySelector('details.lang-switch');
	if (langSwitch) {
		document.addEventListener('click', function (event) {
			if (!langSwitch.contains(event.target)) {
				langSwitch.removeAttribute('open');
			}
		});
		document.addEventListener('keydown', function (event) {
			if (event.key === 'Escape') {
				langSwitch.removeAttribute('open');
			}
		});
	}

	// Reveal sections as they scroll into view.
	var revealItems = document.querySelectorAll('.reveal');
	var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	if (!revealItems.length) {
		return;
	}

	if ('IntersectionObserver' in window && !reduceMotion) {
		var observer = new IntersectionObserver(
			function (entries) {
				entries.forEach(function (entry) {
					if (entry.isIntersecting) {
						entry.target.classList.add('is-visible');
						observer.unobserve(entry.target);
					}
				});
			},
			{ threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
		);

		revealItems.forEach(function (item) {
			observer.observe(item);
		});
	} else {
		revealItems.forEach(function (item) {
			item.classList.add('is-visible');
		});
	}
})();
