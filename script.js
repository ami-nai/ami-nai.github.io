(() => {
  const root = document.documentElement;
  const $ = (sel, el = document) => el.querySelector(sel);
  const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
  const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
  const clamp01 = (v) => clamp(v, 0, 1);
  const smooth = (t) => t * t * (3 - 2 * t);

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canAnimate = !reduceMotion && typeof Element.prototype.animate === 'function';
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const INK = getComputedStyle(root).getPropertyValue('--ink').trim() || '#20211f';

  let introActive = false;

  /* ------------------------------------------------------------------------
     Animation runner: starts a batch of animations and cancels them together
     when done (end states match the CSS defaults, so nothing jumps).
     ------------------------------------------------------------------------ */
  function createRunner() {
    let running = [];
    let cleanups = [];
    let busy = false;
    let timer;
    const stop = () => {
      clearTimeout(timer);
      running.forEach((a) => a.cancel());
      running = [];
      busy = false;
      const fns = cleanups;
      cleanups = [];
      fns.forEach((fn) => fn());
    };
    return {
      track: (anim) => { running.push(anim); return anim; },
      finally: (fn) => { cleanups.push(fn); },
      get busy() { return busy; },
      run(timeline) {
        if (busy) return false;
        stop();
        busy = true;
        const total = timeline();
        timer = setTimeout(stop, total + 150);
        return true;
      },
      stop,
    };
  }

  // Keyframes placed on a millisecond timeline: [{ at: 0, ... }, { at: 400, ... }]
  function keyed(el, start, frames, track) {
    const end = frames[frames.length - 1].at || 1;
    const keyframes = frames.map(({ at, ...props }) => ({ ...props, offset: at / end }));
    return track(el.animate(keyframes, { duration: end, delay: start, fill: 'both' }));
  }

  /* ------------------------------------------------------------------------
     Letters that arrive as coloured shapes (name + greeting)
     ------------------------------------------------------------------------ */
  const SHAPES = [
    { cls: 'sh-0', color: '#7045ff' },
    { cls: 'sh-1', color: '#e0a800' },
    { cls: 'sh-2', color: '#00a368' },
    { cls: 'sh-3', color: '#e8368a' },
    { cls: 'sh-4', color: '#1677ff' },
  ];

  function splitLetters(source) {
    const letters = [];
    const visual = document.createElement('span');
    visual.className = 'letters';
    visual.setAttribute('aria-hidden', 'true');

    const words = source.textContent.trim().split(/\s+/);
    words.forEach((word, wi) => {
      const w = document.createElement('span');
      w.className = 'word';
      for (const ch of word) {
        const shape = SHAPES[letters.length % SHAPES.length];
        const group = document.createElement('span');
        group.className = 'ltr';
        const s = document.createElement('i');
        s.className = 'ltr-shape ' + shape.cls;
        const g = document.createElement('span');
        g.className = 'ltr-glyph';
        g.textContent = ch;
        group.append(s, g);
        w.append(group);
        letters.push({ shape: s, glyph: g, color: shape.color });
      }
      visual.append(w);
      if (wi < words.length - 1) visual.append(' ');
    });

    source.classList.add('sr-only');
    source.after(visual);
    return letters;
  }

  function animateLetters(letters, start, track, { pop = 34, gap = 520, swap = 42 } = {}) {
    const swapStart = start + gap;
    letters.forEach(({ shape, glyph, color }, i) => {
      const popAt = start + i * pop;
      const swapAt = swapStart + i * swap;

      track(shape.animate([
        { opacity: 0, transform: 'scale(0) rotate(-120deg)' },
        { opacity: 1, transform: 'scale(1.18) rotate(10deg)', offset: .7 },
        { opacity: 1, transform: 'scale(1) rotate(0deg)' },
      ], { duration: 420, delay: popAt, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }));

      // forwards-only so it doesn't override the pop while it waits
      track(shape.animate([
        { opacity: 1, transform: 'scale(1) rotate(0deg)' },
        { opacity: 0, transform: 'scale(0) rotate(90deg)' },
      ], { duration: 220, delay: swapAt, easing: 'ease-in', fill: 'forwards' }));

      track(glyph.animate([
        { opacity: 0, transform: 'translateY(.1em) scale(.4)', color },
        { opacity: 1, transform: 'translateY(0) scale(1.12)', color, offset: .3 },
        { opacity: 1, transform: 'translateY(0) scale(1)', color, offset: .5 },
        { opacity: 1, transform: 'translateY(0) scale(1)', color: INK },
      ], { duration: 950, delay: swapAt + 70, easing: 'ease-out', fill: 'both' }));
    });
    return swapStart + letters.length * swap + 1020;
  }

  /* ------------------------------------------------------------------------
     Scroll: one rAF loop for the header, the opening and the deck
     ------------------------------------------------------------------------ */
  const scrollFns = [];
  let scrollTick = false;
  const runScrollFns = () => scrollFns.forEach((fn) => fn());
  const onScroll = () => {
    if (scrollTick) return;
    scrollTick = true;
    requestAnimationFrame(() => { scrollTick = false; runScrollFns(); });
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);

  const header = $('.site-header');
  const signature = $('.signature');
  const sigText = signature && $('.signature-text', signature);
  const sigLetters = sigText ? splitLetters(sigText) : [];
  const aboutButton = $('.about-button');
  const openingInner = $('.opening-inner');
  let openingVisible = true;

  scrollFns.push(() => {
    const y = scrollY;
    header?.classList.toggle('is-scrolled', y > 24);
    if (openingInner) {
      const p = clamp01(y / (innerHeight * .45));
      openingInner.style.opacity = String(1 - p);
      openingInner.style.transform = canAnimate ? `translateY(${(-p * 40).toFixed(1)}px) scale(${(1 - p * .04).toFixed(3)})` : '';
      openingInner.style.visibility = p >= 1 ? 'hidden' : '';
      openingVisible = p < 1;
    }
  });

  // Headline: second line cycles through phrases
  const h1 = $('.opening h1');
  const phrases = $$('.rotating-phrase');
  if (h1 && phrases.length) {
    const line1 = $('.opening-line', h1)?.textContent.trim() ?? '';
    h1.setAttribute('aria-label', `${line1} ${phrases[0].textContent.replace(/\s+/g, ' ').trim()}`);
    // first phrase starts in place (no flip-in on load)
    phrases[0].classList.add('no-transition', 'is-current');
    void phrases[0].offsetWidth;
    phrases[0].classList.remove('no-transition');

    let current = 0;
    if (canAnimate && phrases.length > 1) {
      setInterval(() => {
        if (introActive || document.hidden || !openingVisible || root.classList.contains('about-open')) return;
        const prev = phrases[current];
        current = (current + 1) % phrases.length;
        const next = phrases[current];
        // reset the incoming phrase below the line without animating
        next.classList.add('no-transition');
        next.classList.remove('is-leaving', 'is-current');
        void next.offsetWidth;
        next.classList.remove('no-transition');
        prev.classList.remove('is-current');
        prev.classList.add('is-leaving');
        next.classList.add('is-current');
      }, 2800);
    }
  }

  /* ------------------------------------------------------------------------
     Faces + floating quote card (both fed by the testimonials further down)
     ------------------------------------------------------------------------ */
  const FACE_COLORS = ['#7045ff', '#e0a800', '#00a368', '#e8368a'];
  const personOf = (name) => name.split('·')[0].trim();
  const initialsOf = (name) => personOf(name)
    .replace(/[’']s\b/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

  // A hidden testimonials section (index.html) also hides the faces and quote card up top
  const quotes = $$('.peers:not([hidden]) .peer-card').map((fig) => ({
    text: $('blockquote', fig)?.textContent.trim() ?? '',
    name: $('figcaption span', fig)?.textContent.trim() ?? '',
    company: $('figcaption strong', fig)?.textContent.trim() ?? '',
    photo: fig.dataset.photo || '',
  })).filter((q) => q.text);

  const stack = $('.peer-stack');
  const facesEl = $('.peer-faces');
  if (stack) {
    if (!quotes.length) {
      stack.hidden = true;
      if (facesEl) facesEl.hidden = true;
    } else {
      const pop = $('.peer-pop', stack);
      const quoteEl = $('blockquote', pop);
      const nameEl = $('figcaption span', pop);
      const companyEl = $('figcaption strong', pop);
      const nextBtn = $('.peer-next', stack);
      const faces = [];
      let qi = 0;
      let flipping = false;
      let pending = null;

      const render = () => {
        const q = quotes[qi];
        quoteEl.textContent = q.text;
        nameEl.textContent = q.name;
        companyEl.textContent = q.company;
        faces.forEach((f, i) => f.classList.toggle('is-active', i === qi));
      };

      const show = (i) => {
        const target = ((i % quotes.length) + quotes.length) % quotes.length;
        if (flipping) { pending = target; return; }
        if (target === qi) return;
        qi = target;
        if (!canAnimate) { render(); return; }
        flipping = true;
        const out = pop.animate([
          { transform: 'none', opacity: 1 },
          { transform: 'translate(34px, -16px) rotate(5deg)', opacity: 0 },
        ], { duration: 220, easing: 'cubic-bezier(.5,0,.75,0)', fill: 'forwards' });
        out.onfinish = () => {
          render();
          const back = pop.animate([
            { transform: 'translateY(12px) scale(.95)', opacity: 0 },
            { transform: 'none', opacity: 1 },
          ], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
          out.cancel();
          back.onfinish = back.oncancel = () => {
            flipping = false;
            if (pending !== null) { const p = pending; pending = null; show(p); }
          };
        };
      };

      if (facesEl) {
        quotes.slice(0, 4).forEach((q, i) => {
          const face = document.createElement('button');
          face.type = 'button';
          face.className = 'peer-face';
          face.style.setProperty('--face', FACE_COLORS[i % FACE_COLORS.length]);
          face.setAttribute('aria-label', `Read what ${personOf(q.name) || 'they'} said`);
          if (q.photo) {
            const img = document.createElement('img');
            img.src = q.photo;
            img.alt = '';
            face.append(img);
          } else {
            face.textContent = initialsOf(q.name) || '“';
          }
          face.addEventListener('click', () => show(i));
          if (finePointer) face.addEventListener('pointerenter', () => show(i));
          facesEl.append(face);
          faces.push(face);
        });
      }

      render();
      if (quotes.length < 2) nextBtn.hidden = true;
      nextBtn.addEventListener('click', () => show(qi + 1));
    }
  }

  /* ------------------------------------------------------------------------
     Work deck: pinned while you scroll; the top card peels up to show the next
     ------------------------------------------------------------------------ */
  const work = $('.work');
  const deck = $('.deck');
  const region = $('.deck-region');
  if (work && deck) initDeck();

  function initDeck() {
    const scroller = $('.deck-scroller', work);
    const sticky = $('.deck-sticky', work);
    const cards = $$('.card', deck);
    const n = cards.length;
    const status = $('.deck-status', work);
    const toggle = $('.view-toggle', work);
    const prevBtn = $('.deck-prev', work);
    const nextBtn = $('.deck-next', work);
    scroller.style.setProperty('--cards', String(n));

    // Title pill, meta pill, open button, shine, veil and grid label from each card's data-*
    cards.forEach((card) => {
      const { title = '', company = '', meta = '' } = card.dataset;
      const link = $('.card-front', card);
      const tilt = $('.tilt', card);
      const name = `${title}${company ? ', ' + company : ''}`;
      const isLink = link.tagName === 'A' && link.hasAttribute('href');
      link.draggable = false;
      if (isLink) {
        let where = 'Open project';
        try {
          const host = new URL(link.href).hostname;
          if (host === 'play.google.com') where = 'Get it on Google Play';
          else if (host.endsWith('github.com')) where = 'View on GitHub';
          else if (host !== location.hostname) where = 'Visit the live site';
        } catch { /* keep the default */ }
        link.setAttribute('aria-label', `${name}. ${where}`);
      } else {
        link.setAttribute('role', 'group');
        link.setAttribute('aria-label', `${name}${'private' in card.dataset ? ' (private repository)' : ''}`);
      }

      const pill = document.createElement('span');
      pill.className = 'stack-title';
      pill.setAttribute('aria-hidden', 'true');
      pill.textContent = title;
      if (company) {
        const c = document.createElement('span');
        c.className = 'stack-company';
        c.textContent = company;
        pill.append(c);
      }

      const metaPill = document.createElement('span');
      metaPill.className = 'stack-meta';
      metaPill.setAttribute('aria-hidden', 'true');
      metaPill.textContent = meta;
      if (!meta) metaPill.hidden = true;

      const open = document.createElement('span');
      open.className = 'art-open';
      open.setAttribute('aria-hidden', 'true');
      open.innerHTML = isLink
        ? '<svg viewBox="0 0 24 24"><path d="M7 17 17 7M8 7h9v9"/></svg>'
        : '<svg viewBox="0 0 24 24"><rect x="5.5" y="10.5" width="13" height="9" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>';
      if (!isLink) open.title = 'Private repository';
      if (!isLink) open.hidden = !('private' in card.dataset);

      const shine = document.createElement('span');
      shine.className = 'card-shine';
      const veil = document.createElement('span');
      veil.className = 'card-veil';
      tilt.append(pill, metaPill, open, shine, veil);

      const label = document.createElement('p');
      label.className = 'grid-label';
      label.setAttribute('aria-hidden', 'true');
      label.textContent = title;
      const sub = [company, meta].filter(Boolean).join(' · ');
      if (sub) {
        const s = document.createElement('span');
        s.textContent = sub;
        label.append(s);
      }
      card.append(label);
    });

    let grid = false;
    let front = -1;
    let step = 1;
    const HOLD = .14; // share of each step where the card just sits there

    const measure = () => {
      if (grid || !sticky.offsetHeight) return;
      // How far the deck sits below the top of its pinned frame (used by .page-flow)
      root.style.setProperty('--deck-offset', deck.offsetTop + 'px');
      step = Math.max((scroller.offsetHeight - sticky.offsetHeight) / Math.max(n - .6, .4), 1);
    };

    const progress = () => clamp(-scroller.getBoundingClientRect().top / step, 0, n - 1);

    const setFront = (i) => {
      if (i === front) return;
      front = i;
      cards.forEach((c, j) => {
        c.classList.toggle('is-front', j === i);
        c.inert = !grid && j !== i;
      });
      const c = cards[i];
      if (status) status.textContent = `Project ${i + 1} of ${n}: ${c.dataset.title || ''}${c.dataset.company ? ', ' + c.dataset.company : ''}`;
      prevBtn?.setAttribute('aria-disabled', String(i === 0));
      nextBtn?.setAttribute('aria-disabled', String(i === n - 1));
    };

    const render = (p) => {
      const q = reduceMotion ? Math.round(p) : p;
      const base = Math.min(Math.floor(q), n - 1);
      const e = smooth(clamp01((q - base - HOLD) / (1 - HOLD)));
      cards.forEach((card, i) => {
        const s = card.style;
        s.zIndex = String(100 - i);
        if (i < base) {
          s.visibility = 'hidden';
          s.opacity = '0';
          return;
        }
        s.visibility = '';
        if (i === base) {
          // peel: the bottom edge lifts toward you as the card flips up and away
          s.transform = `translate3d(0, ${(-e * 108).toFixed(2)}%, 0) rotateX(${(e * 42).toFixed(2)}deg)`;
          s.opacity = String(1 - clamp01((e - .72) / .28));
          s.setProperty('--veil', '0');
          return;
        }
        // waiting underneath, peeking out at the bottom
        const k = Math.min(i - base - e, 3);
        const scale = 1 - .05 * k;
        const ty = (1 - scale) * 100 + 3.4 * k;
        s.transform = `translate3d(0, ${ty.toFixed(2)}%, 0) scale(${scale.toFixed(4)})`;
        s.opacity = String(clamp01(3 - k));
        s.setProperty('--veil', (Math.min(k, 2) * .2).toFixed(3));
      });
      setFront(clamp(Math.round(q), 0, n - 1));
    };

    const update = () => { if (!grid) render(progress()); };
    scrollFns.push(update);
    addEventListener('resize', () => { measure(); update(); });

    // Scroll the page so card i is on top
    const goTo = (i) => {
      if (grid) return;
      const target = clamp(i, 0, n - 1);
      const top = scroller.getBoundingClientRect().top + scrollY + (target ? (target + HOLD / 2) * step : 0);
      scrollTo({ top: Math.ceil(top), behavior: canAnimate ? 'smooth' : 'auto' });
    };
    const next = () => { if (front < n - 1) goTo(front + 1); };
    const prev = () => { if (front > 0) goTo(front - 1); };

    prevBtn?.addEventListener('click', prev);
    nextBtn?.addEventListener('click', next);

    deck.addEventListener('keydown', (e) => {
      if (grid) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    });

    // Sideways swipe (touch or mouse) also moves through the deck
    let sx = 0;
    let sy = 0;
    let tracking = false;
    let swiped = false;
    deck.addEventListener('pointerdown', (e) => {
      if (grid || (e.pointerType === 'mouse' && e.button !== 0)) return;
      sx = e.clientX;
      sy = e.clientY;
      tracking = true;
      swiped = false;
    });
    deck.addEventListener('pointerup', (e) => {
      if (!tracking) return;
      tracking = false;
      const dx = e.clientX - sx;
      const dy = e.clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        swiped = true;
        if (dx < 0) next(); else prev();
      }
    });
    deck.addEventListener('pointercancel', () => { tracking = false; });
    deck.addEventListener('click', (e) => {
      if (swiped) { e.preventDefault(); swiped = false; }
    }, true);

    // Stack <-> grid
    const setGrid = (on) => {
      const keep = Math.max(front, 0);
      const apply = () => {
        grid = on;
        work.classList.toggle('is-grid', on);
        toggle?.setAttribute('aria-pressed', String(on));
        toggle?.setAttribute('aria-label', on ? 'Show projects as a stack' : 'Show all projects in a grid');
        const top = scroller.getBoundingClientRect().top + scrollY;
        if (on) {
          cards.forEach((c) => { c.inert = false; });
          scrollTo({ top, behavior: 'instant' });
        } else {
          measure();
          front = -1;
          scrollTo({ top: top + (keep ? (keep + HOLD / 2) * step : 0), behavior: 'instant' });
          update();
        }
      };
      if (canAnimate && document.startViewTransition) {
        cards.forEach((c, i) => { c.style.viewTransitionName = `deck-card-${i}`; });
        const vt = document.startViewTransition(apply);
        const clear = () => cards.forEach((c) => { c.style.viewTransitionName = ''; });
        vt.ready.catch(() => {}); // skipped transitions (e.g. hidden tab) still apply the change
        vt.finished.then(clear, clear);
      } else {
        apply();
      }
    };
    toggle?.addEventListener('click', () => setGrid(!grid));

    // Gentle 3D tilt + light that follows the cursor
    if (canAnimate && finePointer) {
      cards.forEach((card) => {
        const link = $('.card-front', card);
        const tilt = $('.tilt', card);
        link.addEventListener('pointermove', (e) => {
          if (!grid && !card.classList.contains('is-front')) return;
          const r = link.getBoundingClientRect();
          const x = clamp01((e.clientX - r.left) / r.width);
          const y = clamp01((e.clientY - r.top) / r.height);
          tilt.style.setProperty('--rx', ((.5 - y) * 6).toFixed(2) + 'deg');
          tilt.style.setProperty('--ry', ((x - .5) * 8).toFixed(2) + 'deg');
          tilt.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
          tilt.style.setProperty('--my', (y * 100).toFixed(1) + '%');
        });
        link.addEventListener('pointerleave', () => {
          tilt.style.removeProperty('--rx');
          tilt.style.removeProperty('--ry');
        });
      });
    }

    measure();
  }

  runScrollFns();

  /* ------------------------------------------------------------------------
     Testimonial carousel
     ------------------------------------------------------------------------ */
  function initCarousel(section) {
    const row = section && !section.hidden && $('.peer-row', section);
    if (!row) return;
    const cards = $$('.peer-card', row);
    const count = $('.peer-count', section);
    const toggle = $('.peer-toggle', section);
    const AUTOPLAY_MS = 6000;

    let active = 0;
    let paused = !canAnimate;
    let hovering = false;
    let focused = false;
    let inView = false;
    let dragging = false;
    let lockUntil = 0;
    let timer;

    const centerOf = (i) => cards[i].offsetLeft + cards[i].offsetWidth / 2 - row.clientWidth / 2;

    const setActive = (i) => {
      active = i;
      cards.forEach((c, j) => c.classList.toggle('is-active', j === i));
      if (count) count.textContent = `${i + 1} / ${cards.length}`;
    };

    const goTo = (i, smoothly = true) => {
      const target = (i + cards.length) % cards.length;
      setActive(target);
      lockUntil = performance.now() + 700;
      row.scrollTo({ left: centerOf(target), behavior: smoothly && canAnimate ? 'smooth' : 'auto' });
    };

    const nearest = () => {
      const mid = row.scrollLeft + row.clientWidth / 2;
      let best = 0;
      let bestDist = Infinity;
      cards.forEach((c, i) => {
        const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
        if (d < bestDist) { bestDist = d; best = i; }
      });
      return best;
    };

    const schedule = () => {
      clearTimeout(timer);
      if (paused || hovering || focused || dragging || !inView || document.hidden || root.classList.contains('about-open')) return;
      timer = setTimeout(() => { goTo(active + 1); schedule(); }, AUTOPLAY_MS);
    };

    const renderToggle = () => {
      toggle?.classList.toggle('is-paused', paused);
      toggle?.setAttribute('aria-label', paused ? 'Play testimonials' : 'Pause testimonials');
    };

    let ticking = false;
    row.addEventListener('scroll', () => {
      if (ticking || dragging) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        if (performance.now() < lockUntil) return;
        const i = nearest();
        if (i !== active) setActive(i);
      });
    }, { passive: true });

    $('.peer-prev', section)?.addEventListener('click', () => { goTo(active - 1); schedule(); });
    $('.peer-next-card', section)?.addEventListener('click', () => { goTo(active + 1); schedule(); });
    toggle?.addEventListener('click', () => { paused = !paused; renderToggle(); schedule(); });

    row.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); goTo(active + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(active - 1); }
    });

    // Mouse drag (touch uses native scrolling + snap)
    let startX = 0;
    let startScroll = 0;
    let moved = false;
    let pointerId = null;

    row.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      pointerId = e.pointerId;
      startX = e.clientX;
      startScroll = row.scrollLeft;
      moved = false;
    });
    row.addEventListener('pointermove', (e) => {
      if (pointerId !== e.pointerId) return;
      const dx = e.clientX - startX;
      if (!dragging && Math.abs(dx) > 5) {
        dragging = true;
        moved = true;
        row.classList.add('is-dragging');
        row.setPointerCapture(e.pointerId);
        schedule();
      }
      if (dragging) row.scrollLeft = startScroll - dx;
    });
    const endDrag = (e) => {
      if (pointerId !== e.pointerId) return;
      pointerId = null;
      if (!dragging) return;
      dragging = false;
      row.classList.remove('is-dragging');
      const dx = e.clientX - startX;
      let target = nearest();
      if (target === active && Math.abs(dx) > 60) target = active + (dx < 0 ? 1 : -1);
      goTo(target);
      schedule();
    };
    row.addEventListener('pointerup', endDrag);
    row.addEventListener('pointercancel', endDrag);

    row.addEventListener('click', (e) => {
      if (moved) { moved = false; e.preventDefault(); return; }
      const card = e.target.closest('.peer-card');
      if (!card) return;
      const i = cards.indexOf(card);
      if (i !== active) { goTo(i); schedule(); }
    });

    section.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hovering = true; schedule(); } });
    section.addEventListener('pointerleave', () => { hovering = false; schedule(); });
    section.addEventListener('focusin', () => { focused = true; schedule(); });
    section.addEventListener('focusout', (e) => {
      if (!section.contains(e.relatedTarget)) { focused = false; schedule(); }
    });
    document.addEventListener('visibilitychange', schedule);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; schedule(); }, { threshold: .35 }).observe(row);
    }

    let resizeTimer;
    addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { if (row.offsetParent) goTo(active, false); }, 120);
    });

    setActive(0);
    renderToggle();
  }
  initCarousel($('.peers'));

  /* ------------------------------------------------------------------------
     About overlay: orange spills out of the avatar, and back in when it closes
     ------------------------------------------------------------------------ */
  const about = $('#about');
  if (about) initAbout();

  function initAbout() {
    const scroller = $('.about-scroll', about);
    const dim = $('.about-dim', about);
    const backdrop = $('.about-backdrop', about);
    const fade = $('.about-fade', about);
    const pills = $('.about-pills', about);
    const spill = $('.spill', about);
    const blobs = $$('.spill-blob', about);
    const portrait = $('.portrait', about);
    const greeting = $('.hero-title', about);
    const greetText = $('.hero-title-text', about);
    const greetLetters = greetText ? splitLetters(greetText) : [];
    const reveals = $$('[data-about-reveal]', about);
    const closeBtn = $('.about-close', about);
    const runner = createRunner();
    let opener = null;
    let originImg = null;
    let closing = false;

    // Where the blobs grow from, and the shape each one ends at
    function spillPlan(origin) {
      const or = origin.getBoundingClientRect();
      const cx = or.left + or.width / 2;
      const cy = or.top + or.height / 2;
      const corners = [[0, 0], [innerWidth, 0], [0, innerHeight], [innerWidth, innerHeight]];
      const reach = Math.max(...corners.map(([x, y]) => Math.hypot(x - cx, y - cy)));
      const scale = (reach / ((blobs[0]?.offsetWidth || 900) / 2)) * 1.35;
      const drift = [[-.28, .18], [.32, .08], [-.08, .34], [0, 0]];
      blobs.forEach((b) => { b.style.left = cx + 'px'; b.style.top = cy + 'px'; });
      return {
        or, cx, cy,
        frames: blobs.map((_, i) => {
          const [dx, dy] = drift[i % drift.length].map((d) => d * reach * .45);
          return [
            { transform: 'translate(0, 0) scale(0) rotate(0deg)', borderRadius: '46% 54% 60% 40% / 45% 40% 60% 55%' },
            { transform: `translate(${dx * .6}px, ${dy * .6}px) scale(${scale * .45}) rotate(${50 + i * 25}deg)`, borderRadius: '62% 38% 36% 64% / 58% 52% 48% 42%', offset: .5 },
            { transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(${90 + i * 30}deg)`, borderRadius: '40% 60% 55% 45% / 40% 58% 42% 60%' },
          ];
        }),
      };
    }

    function openTimeline(origin) {
      const t = runner.track;
      const plan = spillPlan(origin);
      const BLOB_START = 60;
      const BLOB_STAGGER = 120;
      const BLOB_DUR = 1000;

      t(dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out', fill: 'both' }));
      plan.frames.forEach((kf, i) => t(blobs[i].animate(kf, {
        duration: BLOB_DUR, delay: BLOB_START + i * BLOB_STAGGER, easing: 'cubic-bezier(.55,.05,.35,1)', fill: 'both',
      })));

      const covered = BLOB_START + (blobs.length - 1) * BLOB_STAGGER + BLOB_DUR;
      [backdrop, fade].forEach((el) => el && t(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1, delay: covered, fill: 'both' })));
      t(spill.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: covered + 40, fill: 'forwards' }));

      // Portrait flies from where you clicked into place, with a little bounce
      const pr = portrait.getBoundingClientRect();
      const fx = plan.cx - (pr.left + pr.width / 2);
      const fy = plan.cy - (pr.top + pr.height / 2);
      const fs = plan.or.width / pr.width;
      t(portrait.animate([
        { transform: `translate(${fx}px, ${fy}px) scale(${fs})` },
        { transform: `translate(${fx * .35}px, ${fy * .5 - 30}px) scale(${(fs + 1) / 2})`, offset: .45 },
        { transform: 'translate(0, -8px) scale(1.08, .94)', offset: .82 },
        { transform: 'none' },
      ], { duration: 1050, delay: 120, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'both' }));

      const lettersEnd = animateLetters(greetLetters, 820, t);
      t(closeBtn.animate([
        { opacity: 0, transform: 'scale(.4) rotate(-90deg)' },
        { opacity: 1, transform: 'none' },
      ], { duration: 450, delay: 900, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }));

      const revealStart = 1250;
      reveals.forEach((el, i) => t(el.animate([
        { opacity: 0, transform: 'translateY(16px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 650, delay: revealStart + i * 90, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' })));

      return Math.max(lettersEnd, covered + 340, revealStart + reveals.length * 90 + 650);
    }

    // The same spill, played backwards into the corner it came from
    function closeTimeline(origin) {
      const t = runner.track;
      const plan = spillPlan(origin);
      const START = 200;
      const STAGGER = 80;
      const DUR = 650;

      [scroller, pills, closeBtn, fade].forEach((el) => el && t(el.animate(
        [{ opacity: 1 }, { opacity: 0 }],
        { duration: 200, easing: 'ease-in', fill: 'forwards' },
      )));
      t(backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1, delay: START, fill: 'forwards' }));
      plan.frames.forEach((kf, i) => t(blobs[i].animate(kf, {
        duration: DUR,
        delay: START + (blobs.length - 1 - i) * STAGGER, // top layer goes first
        easing: 'cubic-bezier(.55,.05,.35,1)',
        direction: 'reverse',
        fill: 'both',
      })));
      const end = START + (blobs.length - 1) * STAGGER + DUR;
      t(dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: end - 180, fill: 'both' }));
      return end + 80;
    }

    const openAbout = (trigger) => {
      if (about.open) return;
      opener = trigger || null;
      root.classList.add('about-open');
      about.showModal();
      scroller.scrollTop = 0;
      if (!canAnimate) return;
      const fromFinale = trigger?.closest('.finale');
      originImg = (fromFinale && $('.finale-portrait')) || $('.avatar', aboutButton) || portrait;
      runner.stop();
      runner.run(() => openTimeline(originImg));
    };

    const finishClose = () => {
      runner.stop();
      if (about.open) about.close();
      root.classList.remove('about-open');
      closing = false;
    };

    function closeAbout() {
      if (!about.open || closing) return;
      closing = true;
      const done = () => {
        finishClose();
        const back = opener && document.contains(opener) ? opener : aboutButton;
        back?.focus({ preventScroll: true });
      };
      if (!canAnimate) { done(); return; }
      const origin = originImg && document.contains(originImg) ? originImg : ($('.avatar', aboutButton) || portrait);
      let total = 0;
      runner.stop();
      runner.run(() => (total = closeTimeline(origin)));
      setTimeout(done, total);
    }

    $$('[data-open-about]').forEach((btn) => btn.addEventListener('click', () => openAbout(btn)));
    closeBtn?.addEventListener('click', closeAbout);
    about.addEventListener('cancel', (e) => { e.preventDefault(); closeAbout(); });
    about.addEventListener('close', finishClose);

    const replayGreeting = () => {
      if (canAnimate && !closing) runner.run(() => animateLetters(greetLetters, 0, runner.track));
    };
    portrait?.addEventListener('click', replayGreeting);
    greeting?.addEventListener('click', replayGreeting);
  }

  /* ------------------------------------------------------------------------
     Arrival: avatar, name and faces gather in the middle, fly to their
     corners, then the headline arrives inside a ring of stickers
     ------------------------------------------------------------------------ */
  const homeRunner = createRunner();

  // ✏️ EDIT: the stickers that float around the headline on arrival
  const STICKERS = ['🎨', '💡', '🧩', '📐', '✏️', '🚀', '📱', '☕', '🔍', '⚙️', '🧪', '✨'];
  const STICKER_SPOTS = [[10, 30], [24, 16], [41, 23], [60, 17], [77, 13], [90, 32], [88, 70], [73, 84], [55, 77], [36, 85], [19, 76], [7, 58]];

  // translate that moves an element's centre to (x, y)
  const toPoint = (el, x, y) => {
    const r = el.getBoundingClientRect();
    return { dx: x - (r.left + r.width / 2), dy: y - (r.top + r.height / 2), r };
  };

  function homeIntro() {
    window.__introStarted = true;
    introActive = true;
    homeRunner.finally(() => { introActive = false; });

    const t = homeRunner.track;
    const W = root.clientWidth;
    const H = innerHeight;
    const cx = W / 2;
    const small = W < 700;
    const FLY = 1650;
    const FLY_DUR = 900;
    const flyEase = 'cubic-bezier(.7,0,.2,1)';
    const popEase = 'cubic-bezier(.2,.8,.2,1)';
    const ends = [];

    // Where the stickers gather: measured before anything below starts moving
    const icon = $('.rotating-phrase.is-current .phrase-icon');
    const iconBox = icon?.getBoundingClientRect();

    // 1. Avatar pops up in the middle with a burst of shapes
    const avatarY = H / 2 - (small ? 70 : 92);
    if (aboutButton) {
      const { dx, dy, r } = toPoint(aboutButton, cx, avatarY);
      const s = (small ? 76 : 96) / r.width;
      const at = `translate(${dx}px, ${dy}px)`;
      keyed(aboutButton, 100, [
        { at: 0, opacity: 0, transform: `${at} scale(0)`, easing: popEase },
        { at: 420, opacity: 1, transform: `${at} scale(${s * 1.1})` },
        { at: 600, opacity: 1, transform: `${at} scale(${s})` },
        { at: FLY - 100, opacity: 1, transform: `${at} scale(${s})`, easing: flyEase },
        { at: FLY - 100 + FLY_DUR, opacity: 1, transform: 'translate(0px, 0px) scale(1)' },
      ], t);

      const wave = $('.wave', aboutButton);
      if (wave) {
        t(wave.animate([
          { transform: 'scale(0) rotate(0deg)' },
          { transform: 'scale(1) rotate(-16deg)', offset: .2 },
          { transform: 'scale(1) rotate(14deg)', offset: .4 },
          { transform: 'scale(1) rotate(-12deg)', offset: .6 },
          { transform: 'scale(1) rotate(8deg)', offset: .8 },
          { transform: 'scale(1) rotate(0deg)' },
        ], { duration: 1300, delay: 520, easing: 'ease-in-out', fill: 'both' }));
      }

      const burst = document.createElement('div');
      burst.className = 'burst';
      burst.setAttribute('aria-hidden', 'true');
      burst.style.transform = `translate(${cx}px, ${avatarY}px)`;
      document.body.append(burst);
      homeRunner.finally(() => burst.remove());
      const pieces = 12;
      for (let i = 0; i < pieces; i++) {
        const piece = document.createElement('i');
        piece.className = SHAPES[i % SHAPES.length].cls;
        burst.append(piece);
        const angle = (i / pieces) * Math.PI * 2 + .3;
        const dist = (small ? 66 : 92) + (i % 3) * 18;
        const x = Math.cos(angle) * dist;
        const y = Math.sin(angle) * dist;
        const spin = (i % 2 ? 1 : -1) * (120 + i * 15);
        keyed(piece, 260 + i * 14, [
          { at: 0, opacity: 0, transform: 'translate(0px, 0px) scale(0) rotate(0deg)', easing: popEase },
          { at: 520, opacity: 1, transform: `translate(${x}px, ${y}px) scale(1) rotate(${spin}deg)`, easing: 'ease-in' },
          { at: 1000, opacity: 0, transform: `translate(${x * 1.15}px, ${y * 1.15 + 24}px) scale(.3) rotate(${spin * 1.5}deg)` },
        ], t);
      }
    }

    // 2. Name arrives letter by letter under the avatar
    const nameY = avatarY + (small ? 76 : 100);
    if (signature) {
      const { dx, dy } = toPoint(signature, cx, nameY);
      const s = small ? 1.7 : 2.1;
      const at = `translate(${dx}px, ${dy}px)`;
      keyed(signature, 0, [
        { at: 0, opacity: 1, transform: `${at} scale(${s})` },
        { at: FLY, opacity: 1, transform: `${at} scale(${s})`, easing: flyEase },
        { at: FLY + FLY_DUR, opacity: 1, transform: 'translate(0px, 0px) scale(1)' },
      ], t);
      ends.push(animateLetters(sigLetters, 380, t, { pop: 45, gap: 380, swap: 45 }));
    }

    // 3. Faces pop in underneath
    if (facesEl && !facesEl.hidden && facesEl.children.length) {
      const { dx, dy } = toPoint(facesEl, cx, nameY + (small ? 56 : 72));
      const at = `translate(${dx}px, ${dy}px)`;
      keyed(facesEl, 0, [
        { at: 0, opacity: 1, transform: `${at} scale(1.25)` },
        { at: FLY + 120, opacity: 1, transform: `${at} scale(1.25)`, easing: flyEase },
        { at: FLY + 120 + FLY_DUR, opacity: 1, transform: 'translate(0px, 0px) scale(1)' },
      ], t);
      [...facesEl.children].forEach((face, i) => t(face.animate([
        { opacity: 0, transform: 'scale(0)' },
        { opacity: 1, transform: 'scale(1.15)', offset: .6 },
        { opacity: 1, transform: 'scale(1)' },
      ], { duration: 450, delay: 950 + i * 80, easing: popEase, fill: 'both' })));
    }

    // 4. Headline rises once everything has landed
    const HEAD = FLY + FLY_DUR - 250;
    [...$$('.opening-line'), $('.rotator')].filter(Boolean).forEach((el, i) => t(el.animate([
      { opacity: 0, transform: 'translateY(28px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ], { duration: 900, delay: HEAD + i * 130, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' })));

    // 5. Stickers float around it, then get pulled into the little icon
    const STICK_IN = HEAD + 200;
    const STICK_OUT = STICK_IN + 1800;
    let gathered = STICK_IN;
    if (openingInner && icon && iconBox) {
      const layer = document.createElement('div');
      layer.className = 'stickers';
      layer.setAttribute('aria-hidden', 'true');
      const spots = small ? STICKER_SPOTS.filter((_, i) => i % 3 !== 2) : STICKER_SPOTS;
      spots.forEach(([x, y], i) => {
        const el = document.createElement('span');
        el.className = 'sticker';
        el.style.left = x + '%';
        el.style.top = y + '%';
        el.style.setProperty('--r', `${(i % 2 ? 1 : -1) * (5 + (i * 7) % 13)}deg`);
        el.style.setProperty('--d', `${-((i * .43) % 2.6).toFixed(2)}s`);
        const art = document.createElement('span');
        art.className = 'sticker-art';
        art.textContent = STICKERS[i % STICKERS.length];
        el.append(art);
        layer.append(el);
      });
      openingInner.append(layer);
      homeRunner.finally(() => layer.remove());

      const ix = iconBox.left + iconBox.width / 2;
      const iy = iconBox.top + iconBox.height / 2;
      [...layer.children].forEach((el, i) => {
        const r = el.getBoundingClientRect();
        const dx = ix - r.left;
        const dy = iy - r.top;
        const inAt = i * 55;
        const outAt = STICK_OUT - STICK_IN + i * 30;
        keyed(el, STICK_IN, [
          { at: 0, transform: 'translate(0px, 0px) scale(0)', easing: popEase },
          { at: inAt, transform: 'translate(0px, 0px) scale(0)', easing: popEase },
          { at: inAt + 450, transform: 'translate(0px, 0px) scale(1.12)' },
          { at: inAt + 600, transform: 'translate(0px, 0px) scale(1)' },
          { at: outAt, transform: 'translate(0px, 0px) scale(1)', easing: 'cubic-bezier(.5,-0.35,.8,.4)' },
          { at: outAt + 560, transform: `translate(${dx}px, ${dy}px) scale(.15)` },
        ], t);
        keyed(el.firstChild, STICK_IN, [
          { at: 0, opacity: 1 },
          { at: outAt + 400, opacity: 1 },
          { at: outAt + 560, opacity: 0 },
        ], t);
        gathered = Math.max(gathered, STICK_IN + outAt + 560);
      });

      // the icon gulps them up
      t(icon.animate([
        { transform: 'scale(1) rotate(0deg)' },
        { transform: 'scale(1.5) rotate(-12deg)', offset: .4 },
        { transform: 'scale(.92) rotate(4deg)', offset: .7 },
        { transform: 'scale(1) rotate(0deg)' },
      ], { duration: 620, delay: gathered - 320, easing: 'ease-out' }));
    }

    // 6. Work rises, then the hint and the quote card
    const DECK = Math.max(gathered - 250, HEAD + 600);
    if (region) {
      t(region.animate([
        { opacity: 0, transform: 'translateY(90px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 1100, delay: DECK, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'both' }));
      ends.push(DECK + 1100);
    }

    const hint = $('.opening-scroll');
    if (hint) t(hint.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: DECK + 700, fill: 'both' }));

    if (stack && !stack.hidden) {
      t(stack.animate([
        { opacity: 0, transform: 'translateY(-18px) scale(.96)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' },
      ], { duration: 700, delay: DECK + 800, easing: popEase, fill: 'both' }));
      ends.push(DECK + 1500);
    }

    return Math.max(...ends, gathered);
  }

  if (root.classList.contains('intro')) {
    if (canAnimate && scrollY < 40 && !location.hash) homeRunner.run(homeIntro);
    // The animations above hold their first frame, so nothing flashes.
    root.classList.remove('intro');
  }

  // Any scroll, click, tap or key press skips straight to the end of the intro
  const skipIntro = () => { if (introActive) homeRunner.stop(); };
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((type) => addEventListener(type, skipIntro, { passive: true, capture: true }));
  scrollFns.push(() => { if (introActive && scrollY > 8) homeRunner.stop(); });

  signature?.addEventListener('click', () => {
    if (canAnimate) homeRunner.run(() => animateLetters(sigLetters, 0, homeRunner.track, { pop: 40, gap: 420, swap: 46 }));
  });

  /* ------------------------------------------------------------------------
     Fade the lower sections in as they scroll into view
     ------------------------------------------------------------------------ */
  if (canAnimate && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.animate([
          { opacity: 0, transform: 'translateY(28px)' },
          { opacity: 1, transform: 'translateY(0)' },
        ], { duration: 800, easing: 'cubic-bezier(.2,.7,.2,1)' });
        entry.target.style.opacity = '';
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });

    $$('.finale-content, .peers-title, .home-footer').forEach((el) => {
      if (el.getBoundingClientRect().top < innerHeight) return;
      el.style.opacity = '0';
      io.observe(el);
    });
  }

  $$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
})();
