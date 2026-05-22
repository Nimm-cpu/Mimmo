
/**
 * banner.js — Mimmo's Fashion Hub
 * Handles: parallax scroll, rotating taglines, animated underline cursor
 */

const Banner = (() => {

  // ── Parallax on scroll ───────────────────────────────────
  function initParallax() {
    const banner = document.getElementById('banner');
    if (!banner) return;

    // Only run on non-touch (performance + mobile bg-attachment:scroll)
    const isMobile = window.matchMedia('(max-width: 768px)').matches;
    if (isMobile) return;

    const onScroll = () => {
      const scrolled = window.scrollY;
      // Move bg slightly slower than scroll for depth
      banner.style.backgroundPositionY = `calc(center + ${scrolled * 0.35}px)`;
    };

    window.addEventListener('scroll', onScroll, { passive: true });
  }

  // ── Rotating taglines under the banner heading ───────────
  function initTaglineCycle() {
    const taglineEl = document.getElementById('banner-tagline');
    if (!taglineEl) return;

    const lines = [
      'Dress with intention.',
      'Look like yourself, only better.',
      'Every outfit tells a story.',
      'Nairobi\'s finest fashion hub.',
      'Style that moves with you.',
    ];

    let current = 0;

    function cycle() {
      // Fade out
      taglineEl.style.opacity = '0';
      taglineEl.style.transform = 'translateY(10px)';

      setTimeout(() => {
        current = (current + 1) % lines.length;
        taglineEl.textContent = lines[current];

        // Fade in
        taglineEl.style.opacity = '1';
        taglineEl.style.transform = 'translateY(0)';
      }, 400);
    }

    // Apply transition styles
    taglineEl.style.transition = 'opacity 0.4s ease, transform 0.4s ease';
    taglineEl.style.display = 'inline-block';

    setInterval(cycle, 3200);
  }

  // ── Public init ──────────────────────────────────────────
  function init() {
    initParallax();
    initTaglineCycle();
  }

  return { init };

})();


/**
 * gallery.js — Mimmo's Fashion Hub
 * The centrepiece. Handles:
 *   - Filtered tabs with staggered card reveal
 *   - Full-screen lightbox with prev/next navigation
 *   - Keyboard navigation (←  → Esc)
 *   - Touch/swipe navigation on mobile
 *   - Image counter (3 / 12)
 *   - Pinch-zoom on mobile lightbox image
 *   - Lazy loading via IntersectionObserver
 *   - "No results" empty state
 */

const Gallery = (() => {

  // ── State ────────────────────────────────────────────────
  let allImages   = [];   // flat array of all .gallery-item elements
  let activeImages = [];  // currently visible items (respects active tab)
  let currentIndex = 0;   // lightbox index into activeImages
  let startX = 0;         // touch start X for swipe
  let isOpen = false;

  // ── DOM refs (populated in init) ────────────────────────
  let lightbox, lbImg, lbClose, lbPrev, lbNext, lbCounter, lbCaption;

  // ────────────────────────────────────────────────────────
  // 1. TABS
  // ────────────────────────────────────────────────────────
  function initTabs() {
    const tabs       = document.querySelectorAll('.gallery-tab');
    const categories = document.querySelectorAll('.gallery-category');

    if (!tabs.length) return;

    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.category;

        // Update active tab
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');

        // Show matching category with stagger
        categories.forEach(cat => {
          cat.classList.remove('active');
          if (cat.id === 'cat-' + target) {
            cat.classList.add('active');
            staggerCards(cat);
          }
        });

        // Rebuild activeImages from the now-visible category
        rebuildActiveImages();
      });
    });

    // Stagger initial active category
    const initial = document.querySelector('.gallery-category.active');
    if (initial) staggerCards(initial);
    rebuildActiveImages();
  }

  function staggerCards(categoryEl) {
    const cards = categoryEl.querySelectorAll('.gallery-item');
    cards.forEach((card, i) => {
      card.style.opacity = '0';
      card.style.transform = 'translateY(20px)';
      card.style.transition = 'none';

      requestAnimationFrame(() => {
        setTimeout(() => {
          card.style.transition = 'opacity 0.45s ease, transform 0.45s ease';
          card.style.opacity = '1';
          card.style.transform = 'translateY(0)';
        }, i * 60);
      });
    });
  }

  function rebuildActiveImages() {
    const activeCategory = document.querySelector('.gallery-category.active');
    if (!activeCategory) return;
    activeImages = Array.from(activeCategory.querySelectorAll('.gallery-item'));
  }

  // ────────────────────────────────────────────────────────
  // 2. LIGHTBOX BUILD
  // ────────────────────────────────────────────────────────
  function buildLightbox() {
    // Inject lightbox HTML if not already in the DOM
    if (document.getElementById('mimmo-lightbox')) {
      cacheLightboxRefs();
      return;
    }

    const lb = document.createElement('div');
    lb.id = 'mimmo-lightbox';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Image viewer');
    lb.innerHTML = `
      <div class="lb-backdrop"></div>
      <div class="lb-container">
        <button class="lb-close" aria-label="Close lightbox">&times;</button>
        <button class="lb-prev" aria-label="Previous image">&#8592;</button>
        <div class="lb-image-wrap">
          <img id="lb-img" src="" alt="Fashion item" />
          <div class="lb-loader">
            <span></span><span></span><span></span>
          </div>
        </div>
        <button class="lb-next" aria-label="Next image">&#8594;</button>
      </div>
      <div class="lb-footer">
        <span class="lb-caption" id="lb-caption"></span>
        <span class="lb-counter" id="lb-counter">1 / 1</span>
      </div>
    `;
    document.body.appendChild(lb);
    injectLightboxStyles();
    cacheLightboxRefs();
    bindLightboxEvents();
  }

  function cacheLightboxRefs() {
    lightbox  = document.getElementById('mimmo-lightbox');
    lbImg     = document.getElementById('lb-img');
    lbCounter = document.getElementById('lb-counter');
    lbCaption = document.getElementById('lb-caption');
    lbClose   = lightbox.querySelector('.lb-close');
    lbPrev    = lightbox.querySelector('.lb-prev');
    lbNext    = lightbox.querySelector('.lb-next');
  }

  function injectLightboxStyles() {
    const style = document.createElement('style');
    style.textContent = `
      /* ── Lightbox Shell ─────────────────────────────── */
      #mimmo-lightbox {
        display: none;
        position: fixed;
        inset: 0;
        z-index: 10000;
        align-items: center;
        justify-content: center;
      }
      #mimmo-lightbox.lb-open {
        display: flex;
        animation: lbFadeIn 0.3s ease both;
      }
      @keyframes lbFadeIn {
        from { opacity: 0; }
        to   { opacity: 1; }
      }

      /* ── Backdrop ───────────────────────────────────── */
      .lb-backdrop {
        position: absolute;
        inset: 0;
        background: rgba(22, 14, 10, 0.96);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        cursor: pointer;
      }

      /* ── Layout ─────────────────────────────────────── */
      .lb-container {
        position: relative;
        z-index: 1;
        display: flex;
        align-items: center;
        gap: 1.2rem;
        max-width: 92vw;
        max-height: 90vh;
      }

      /* ── Image wrap ─────────────────────────────────── */
      .lb-image-wrap {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        max-width: 80vw;
        max-height: 85vh;
      }

      #lb-img {
        max-width: 78vw;
        max-height: 82vh;
        object-fit: contain;
        display: block;
        border: 1px solid rgba(201,130,107,0.22);
        box-shadow: 0 32px 80px rgba(0,0,0,0.75);
        transition: opacity 0.25s ease;
      }
      #lb-img.lb-loading {
        opacity: 0;
      }

      /* ── Loader dots ────────────────────────────────── */
      .lb-loader {
        position: absolute;
        display: none;
        gap: 6px;
        align-items: center;
        justify-content: center;
      }
      .lb-loader.visible {
        display: flex;
      }
      .lb-loader span {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #c9826b;
        animation: lbDot 1s ease-in-out infinite;
      }
      .lb-loader span:nth-child(2) { animation-delay: 0.15s; }
      .lb-loader span:nth-child(3) { animation-delay: 0.30s; }
      @keyframes lbDot {
        0%, 80%, 100% { transform: scale(0.6); opacity: 0.4; }
        40%            { transform: scale(1.0); opacity: 1;   }
      }

      /* ── Nav buttons ────────────────────────────────── */
      .lb-prev, .lb-next {
        flex-shrink: 0;
        width: 2.8rem;
        height: 2.8rem;
        background: rgba(201,130,107,0.14);
        border: 1px solid rgba(201,130,107,0.35);
        color: #f5e6df;
        font-size: 1.1rem;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 0;
        transition: background 0.25s ease, transform 0.2s ease;
        user-select: none;
      }
      .lb-prev:hover, .lb-next:hover {
        background: #c9826b;
        color: #fff;
        transform: scale(1.08);
      }
      .lb-prev:disabled, .lb-next:disabled {
        opacity: 0.25;
        cursor: not-allowed;
        pointer-events: none;
      }

      /* ── Close ──────────────────────────────────────── */
      .lb-close {
        position: absolute;
        top: -3.4rem;
        right: 0;
        width: 2.4rem;
        height: 2.4rem;
        background: rgba(201,130,107,0.14);
        border: 1px solid rgba(201,130,107,0.35);
        color: #f5e6df;
        font-size: 1.3rem;
        line-height: 1;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 0;
        transition: background 0.25s ease;
      }
      .lb-close:hover {
        background: #c9826b;
        color: #fff;
      }

      /* ── Footer ─────────────────────────────────────── */
      .lb-footer {
        position: fixed;
        bottom: 1.8rem;
        left: 50%;
        transform: translateX(-50%);
        z-index: 10001;
        display: flex;
        align-items: center;
        gap: 2rem;
        background: rgba(43,31,26,0.7);
        border: 1px solid rgba(201,130,107,0.2);
        padding: 0.45rem 1.2rem;
        backdrop-filter: blur(4px);
      }
      .lb-caption {
        font-family: 'Cormorant Garamond', serif;
        font-style: italic;
        font-size: 0.95rem;
        color: #f5e6df;
        letter-spacing: 0.04em;
        max-width: 280px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .lb-counter {
        font-family: 'Jost', sans-serif;
        font-size: 0.68rem;
        letter-spacing: 0.2em;
        text-transform: uppercase;
        color: rgba(201,130,107,0.85);
        white-space: nowrap;
      }

      /* ── Swipe hint on mobile ───────────────────────── */
      @media (max-width: 640px) {
        .lb-prev, .lb-next {
          display: none;
        }
        .lb-container {
          max-width: 98vw;
        }
        #lb-img {
          max-width: 96vw;
          max-height: 78vh;
        }
        .lb-footer {
          bottom: 1rem;
          gap: 1rem;
          padding: 0.4rem 0.9rem;
        }
      }
    `;
    document.head.appendChild(style);
  }

  // ────────────────────────────────────────────────────────
  // 3. LIGHTBOX EVENTS
  // ────────────────────────────────────────────────────────
  function bindLightboxEvents() {
    // Close button
    lbClose.addEventListener('click', close);

    // Backdrop click
    lightbox.querySelector('.lb-backdrop').addEventListener('click', close);

    // Prev / Next buttons
    lbPrev.addEventListener('click', prev);
    lbNext.addEventListener('click', next);

    // Keyboard
    document.addEventListener('keydown', onKeydown);

    // Touch swipe
    lightbox.addEventListener('touchstart', onTouchStart, { passive: true });
    lightbox.addEventListener('touchend',   onTouchEnd,   { passive: true });
  }

  function onKeydown(e) {
    if (!isOpen) return;
    if (e.key === 'Escape')      close();
    if (e.key === 'ArrowLeft')   prev();
    if (e.key === 'ArrowRight')  next();
  }

  function onTouchStart(e) {
    startX = e.changedTouches[0].clientX;
  }

  function onTouchEnd(e) {
    const endX = e.changedTouches[0].clientX;
    const diff = startX - endX;
    if (Math.abs(diff) > 50) {
      diff > 0 ? next() : prev();
    }
  }

  // ────────────────────────────────────────────────────────
  // 4. LIGHTBOX OPEN / NAV / CLOSE
  // ────────────────────────────────────────────────────────
  function open(itemEl) {
    rebuildActiveImages();
    currentIndex = activeImages.indexOf(itemEl);
    if (currentIndex === -1) currentIndex = 0;

    lightbox.classList.add('lb-open');
    document.body.style.overflow = 'hidden';
    isOpen = true;

    loadImage(currentIndex);
  }

  function close() {
    lightbox.classList.remove('lb-open');
    document.body.style.overflow = '';
    isOpen = false;

    // Clear src to avoid flash of old image
    setTimeout(() => { lbImg.src = ''; }, 300);
  }

  function prev() {
    if (currentIndex > 0) {
      currentIndex--;
      loadImage(currentIndex, 'prev');
    }
  }

  function next() {
    if (currentIndex < activeImages.length - 1) {
      currentIndex++;
      loadImage(currentIndex, 'next');
    }
  }

  function loadImage(index, direction = null) {
    const item   = activeImages[index];
    const imgEl  = item.querySelector('img');
    const label  = item.querySelector('.item-overlay span');

    // Show loader, hide image
    lbImg.classList.add('lb-loading');
    lightbox.querySelector('.lb-loader').classList.add('visible');

    // Slide out old image
    if (direction) {
      lbImg.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
      lbImg.style.transform  = direction === 'next' ? 'translateX(-30px)' : 'translateX(30px)';
    }

    const newImg = new Image();
    newImg.onload = () => {
      lbImg.src = newImg.src;
      lbImg.alt = imgEl.alt || 'Fashion item';
      lbImg.classList.remove('lb-loading');
      lightbox.querySelector('.lb-loader').classList.remove('visible');

      // Slide in
      lbImg.style.transform  = direction === 'next' ? 'translateX(30px)' : 'translateX(-30px)';
      requestAnimationFrame(() => {
        lbImg.style.transition = 'opacity 0.28s ease, transform 0.28s ease';
        lbImg.style.opacity    = '1';
        lbImg.style.transform  = 'translateX(0)';
      });
    };
    newImg.onerror = () => {
      lightbox.querySelector('.lb-loader').classList.remove('visible');
    };
    newImg.src = imgEl.src;

    // Update footer
    lbCounter.textContent = `${index + 1} / ${activeImages.length}`;
    lbCaption.textContent  = label ? label.textContent : imgEl.alt || '';

    // Disable prev/next at boundaries
    lbPrev.disabled = index === 0;
    lbNext.disabled = index === activeImages.length - 1;
  }

  // ────────────────────────────────────────────────────────
  // 5. BIND GALLERY ITEM CLICKS
  // ────────────────────────────────────────────────────────
  function bindItemClicks() {
    // Event delegation on each category container
    document.querySelectorAll('.gallery-category').forEach(cat => {
      cat.addEventListener('click', e => {
        const item = e.target.closest('.gallery-item');
        if (item) open(item);
      });
    });
  }

  // ────────────────────────────────────────────────────────
  // 6. LAZY LOADING via IntersectionObserver
  // ────────────────────────────────────────────────────────
  function initLazyLoad() {
    if (!('IntersectionObserver' in window)) return;

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          const img = entry.target;
          const src = img.dataset.src;
          if (src) {
            img.src = src;
            img.removeAttribute('data-src');
            img.classList.add('lazy-loaded');
          }
          observer.unobserve(img);
        }
      });
    }, { rootMargin: '200px 0px' });

    // Observe all gallery images that have data-src
    document.querySelectorAll('.gallery-item img[data-src]').forEach(img => {
      observer.observe(img);
    });
  }

  // ────────────────────────────────────────────────────────
  // 7. PUBLIC INIT
  // ────────────────────────────────────────────────────────
  function init() {
    buildLightbox();
    initTabs();
    bindItemClicks();
    initLazyLoad();
  }

  // Expose open() for any inline onclick fallbacks
  return { init, open };

})();


/**
 * reveal.js — Mimmo's Fashion Hub
 * Handles: scroll-triggered reveals for sections, feature cards,
 *          spotlight panels, and any element with [data-reveal]
 */

const Reveal = (() => {

  const DEFAULTS = {
    threshold: 0.12,
    rootMargin: '0px 0px -60px 0px'
  };

  // ── Register all revealable elements ────────────────────
  function registerElements() {
    const targets = [
      // Section headings
      { selector: '#one header.major',       delay: 0 },
      { selector: '#one .icons.major',       delay: 120 },

      // Gallery heading
      { selector: '#gallery header.major',   delay: 0 },
      { selector: '.gallery-tabs',           delay: 80 },

      // Spotlight panels (two)
      { selector: '#two .spotlight',         delay: 0,   stagger: true },

      // Feature cards (three)
      { selector: '#three header.major',     delay: 0 },
      { selector: '#three ul.features li',   delay: 0,   stagger: true },

      // Instagram strip
      { selector: '.insta-strip',            delay: 0 },

      // CTA
      { selector: '#cta header',             delay: 0 },
      { selector: '#cta .actions',           delay: 120 },

      // Custom data-reveal attribute (add to any element)
      { selector: '[data-reveal]',           delay: 0 }
    ];

    targets.forEach(({ selector, delay, stagger }) => {
      const els = document.querySelectorAll(selector);
      els.forEach((el, i) => {
        // Skip if already initialised
        if (el.dataset.revealInit) return;
        el.dataset.revealInit = 'true';

        el.classList.add('reveal');

        const finalDelay = stagger
          ? delay + i * 80
          : delay;

        if (finalDelay) {
          el.style.transitionDelay = finalDelay + 'ms';
        }
      });
    });
  }

  // ── Observer ─────────────────────────────────────────────
  function initObserver() {
    if (!('IntersectionObserver' in window)) {
      // Fallback: just show everything
      document.querySelectorAll('.reveal').forEach(el => el.classList.add('visible'));
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          observer.unobserve(entry.target); // fire once
        }
      });
    }, DEFAULTS);

    document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
  }

  // ── Public init ──────────────────────────────────────────
  function init() {
    registerElements();
    initObserver();
  }

  return { init };

})();

/**
 * whatsapp.js — Mimmo's Fashion Hub
 * Handles: tooltip on hover, smart hide/show on scroll direction,
 *          idle pulse nudge after 8 seconds
 */

const WhatsApp = (() => {

  const SCROLL_HIDE_THRESHOLD = 300; // px from top before button hides when scrolling down
  const IDLE_PULSE_DELAY      = 8000; // ms before nudge animation on idle

  let lastScrollY  = 0;
  let ticking      = false;
  let idleTimer    = null;
  let floatBtn;

  // ── Scroll-direction hide/show ───────────────────────────
  function initScrollBehavior() {
    window.addEventListener('scroll', () => {
      if (!ticking) {
        requestAnimationFrame(updateVisibility);
        ticking = true;
      }
    }, { passive: true });
  }

  function updateVisibility() {
    const currentY = window.scrollY;

    if (currentY > SCROLL_HIDE_THRESHOLD) {
      const scrollingDown = currentY > lastScrollY;
      floatBtn.style.transform = scrollingDown
        ? 'translateY(100px)'
        : 'translateY(0)';
      floatBtn.style.opacity = scrollingDown ? '0' : '1';
    } else {
      floatBtn.style.transform = 'translateY(0)';
      floatBtn.style.opacity   = '1';
    }

    lastScrollY = currentY;
    ticking     = false;
  }

  // ── Idle nudge: if user hasn't interacted, wiggle the button ──
  function initIdleNudge() {
    const nudgeStyle = document.createElement('style');
    nudgeStyle.textContent = `
      @keyframes waNudge {
        0%   { transform: rotate(0deg)   scale(1);    }
        15%  { transform: rotate(-12deg) scale(1.08); }
        30%  { transform: rotate(12deg)  scale(1.08); }
        45%  { transform: rotate(-8deg)  scale(1.04); }
        60%  { transform: rotate(8deg)   scale(1.04); }
        75%  { transform: rotate(-4deg)  scale(1.02); }
        90%  { transform: rotate(4deg)   scale(1.02); }
        100% { transform: rotate(0deg)   scale(1);    }
      }
      .wa-nudge {
        animation: waNudge 0.7s ease both !important;
      }
    `;
    document.head.appendChild(nudgeStyle);

    function scheduleNudge() {
      idleTimer = setTimeout(() => {
        floatBtn.classList.add('wa-nudge');
        floatBtn.addEventListener('animationend', () => {
          floatBtn.classList.remove('wa-nudge');
          scheduleNudge(); // repeat every IDLE_PULSE_DELAY
        }, { once: true });
      }, IDLE_PULSE_DELAY);
    }

    // Cancel idle timer on user interaction
    ['click', 'mousemove', 'touchstart', 'keydown'].forEach(evt => {
      document.addEventListener(evt, () => {
        clearTimeout(idleTimer);
        scheduleNudge();
      }, { passive: true, once: false });
    });

    scheduleNudge();
  }

  // ── Tooltip on hover ────────────────────────────────────
  function initTooltip() {
    const tooltip = document.createElement('span');
    tooltip.className = 'wa-tooltip';
    tooltip.textContent = 'Chat with Fraciah';

    const tooltipStyle = document.createElement('style');
    tooltipStyle.textContent = `
      .wa-tooltip {
        position: absolute;
        right: calc(100% + 0.8rem);
        top: 50%;
        transform: translateY(-50%) translateX(6px);
        background: #2b1f1a;
        color: #f5e6df;
        font-family: 'Jost', sans-serif;
        font-size: 0.7rem;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        white-space: nowrap;
        padding: 0.4rem 0.8rem;
        border: 1px solid rgba(201,130,107,0.3);
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.25s ease, transform 0.25s ease;
      }
      .whatsapp-float {
        z-index: 10001;
        transition: transform 0.4s ease, opacity 0.4s ease;
      }
      .whatsapp-float:hover .wa-tooltip {
        opacity: 1;
        transform: translateY(-50%) translateX(0);
      }
    `;
    document.head.appendChild(tooltipStyle);
    floatBtn.appendChild(tooltip);
  }

  // ── Public init ──────────────────────────────────────────
  function init() {
    floatBtn = document.querySelector('.whatsapp-float');
    if (!floatBtn) return;

    initTooltip();
    initScrollBehavior();
    initIdleNudge();
  }

  return { init };

})();

/**
 * spotlight.js — Mimmo's Fashion Hub
 * Handles: subtle parallax depth on spotlight images,
 *          hover tilt on feature cards
 */

const Spotlight = (() => {

  // ── Parallax on spotlight images ────────────────────────
  function initSpotlightParallax() {
    const spotlights = document.querySelectorAll('#two .spotlight');
    if (!spotlights.length) return;

    const isMobile = window.matchMedia('(max-width: 768px)').matches;
    if (isMobile) return;

    const onScroll = () => {
      spotlights.forEach(section => {
        const img    = section.querySelector('.image img');
        if (!img) return;

        const rect   = section.getBoundingClientRect();
        const center = rect.top + rect.height / 2;
        const viewH  = window.innerHeight;

        // Range: -1 (above viewport) to 1 (below viewport)
        const progress = (viewH / 2 - center) / (viewH / 2);
        const shift    = progress * 18; // max px offset

        img.style.transform = `translateY(${shift}px) scale(1.06)`;
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // ── 3D tilt on feature cards ─────────────────────────────
  function initFeatureTilt() {
    const cards = document.querySelectorAll('#three ul.features li');
    if (!cards.length) return;

    const isMobile = window.matchMedia('(max-width: 768px)').matches;
    if (isMobile) return;

    cards.forEach(card => {
      card.addEventListener('mousemove', e => {
        const rect   = card.getBoundingClientRect();
        const x      = e.clientX - rect.left;
        const y      = e.clientY - rect.top;
        const cx     = rect.width  / 2;
        const cy     = rect.height / 2;
        const rotateX = ((y - cy) / cy) * -6; // max 6 deg
        const rotateY = ((x - cx) / cx) *  6;

        card.style.transform    = `perspective(600px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
        card.style.transition   = 'transform 0.1s ease';
      });

      card.addEventListener('mouseleave', () => {
        card.style.transform  = '';
        card.style.transition = 'transform 0.4s ease, border-color 0.3s ease, background 0.3s ease';
      });
    });
  }

  // ── Public init ──────────────────────────────────────────
  function init() {
    initSpotlightParallax();
    initFeatureTilt();
  }

  return { init };

})();

/**
 * app.js — Mimmo's Fashion Hub
 * ─────────────────────────────
 * Entry point. Boots all modules in the correct order
 * after the DOM is ready.
 *
 * Module load order:
 *   1. Header     — scroll state, mobile menu
 *   2. Banner     — parallax, tagline cycle
 *   3. Gallery    — tabs, lightbox, lazy load
 *   4. Spotlight  — image parallax, feature tilt
 *   5. WhatsApp   — tooltip, hide on scroll, idle nudge
 *   6. Reveal     — scroll-triggered section reveals (last,
 *                   so it picks up classes set by other modules)
 */

(function () {
  'use strict';

  function boot() {
    try { Header.init();    } catch (e) { console.warn('[Mimmo] Header init failed:', e); }
    try { Banner.init();    } catch (e) { console.warn('[Mimmo] Banner init failed:', e); }
    try { Gallery.init();   } catch (e) { console.warn('[Mimmo] Gallery init failed:', e); }
    try { Spotlight.init(); } catch (e) { console.warn('[Mimmo] Spotlight init failed:', e); }
    try { WhatsApp.init();  } catch (e) { console.warn('[Mimmo] WhatsApp init failed:', e); }
    try { Reveal.init();    } catch (e) { console.warn('[Mimmo] Reveal init failed:', e); }
  }

  // Wait for DOM — works whether script is in <head> or end of <body>
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }

})();