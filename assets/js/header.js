/**
 * header.js — Mimmo's Fashion Hub
 * Handles: sticky scroll class, header shrink, mobile menu close-on-click
 */

const Header = (() => {

  const SCROLL_THRESHOLD = 80;

  // ── Sticky / scrolled state ──────────────────────────────
  function initScrollState() {
    const header = document.getElementById('header');
    if (!header) return;

    const onScroll = () => {
      if (window.scrollY > SCROLL_THRESHOLD) {
        header.classList.add('scrolled');
      } else {
        header.classList.remove('scrolled');
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll(); // run once on load
  }

  // ── Close mobile menu when a nav link is clicked ────────
  function initMobileMenuClose() {
    const menuLinks = document.querySelectorAll('#menu ul li a');
    const body = document.body;

    menuLinks.forEach(link => {
      link.addEventListener('click', () => {
        // Spectral's main.js uses these classes to toggle the menu
        body.classList.remove('is-menu-visible');
        const menu = document.getElementById('menu');
        if (menu) menu.classList.remove('visible');
      });
    });
  }

  // ── Public init ──────────────────────────────────────────
  function init() {
    initScrollState();
    initMobileMenuClose();
  }

  // Explicitly attach to window to ensure global visibility
  window.Header = { init };
  return { init };

})();
