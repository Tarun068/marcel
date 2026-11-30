/* Marcel product page: gallery carousel, quantity stepper and variant picker. */

/* Full-screen picture viewer for the product gallery (client, 2026-11-30). One native <dialog> per gallery with
   every product picture: arrows, swipe and the arrow keys change the picture; a tap or click zooms in at that point
   and again zooms out; drag (or move the mouse) to look around; pinch on phones and the mouse wheel on computers
   zoom step by step. Closing returns to the same picture in the gallery. */
// Assigned to window (not a class declaration) so loading this file twice cannot throw a redeclaration error.
window.MtZoomView = window.MtZoomView || class MtZoomView {
  constructor(gallery) {
    this.gallery = gallery;
    try {
      this.labels = JSON.parse(gallery.dataset.zoomLabels || '{}');
    } catch (e) {
      this.labels = {};
    }
    this.items = gallery.slides
      .filter((s) => s.dataset.zoom)
      .map((s) => ({ key: s.dataset.slide, src: s.dataset.zoom, w: Number(s.dataset.zoomW) || 0, h: Number(s.dataset.zoomH) || 0, alt: s.dataset.zoomAlt || '' }));
    this.index = 0;
    this.scale = 1;
    this.tx = 0;
    this.ty = 0;
    this.pointers = new Map();
    this.build();
  }

  esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  }

  icon(name) {
    return `<svg class="mt-i" aria-hidden="true" focusable="false"><use href="#mt-i-${name}"/></svg>`;
  }

  thumbSrc(src) {
    try {
      const url = new URL(src, window.location.href);
      url.searchParams.set('width', '160');
      return url.toString();
    } catch (e) {
      return src;
    }
  }

  build() {
    const d = document.createElement('dialog');
    d.className = 'mt-zoom';
    d.setAttribute('aria-label', this.labels.title || '');
    const many = this.items.length > 1;
    d.innerHTML = `
      <div class="mt-zoom-top">
        <span class="mt-zoom-count"${many ? '' : ' hidden'}></span>
        <button type="button" class="mt-zoom-close" aria-label="${this.esc(this.labels.close)}">${this.icon('x')}</button>
      </div>
      <div class="mt-zoom-stage">
        <img class="mt-zoom-img" alt="" draggable="false">
        ${many ? `<button type="button" class="mt-zoom-nav mt-zoom-prev" aria-label="${this.esc(this.labels.prev)}">${this.icon('chevron-left')}</button>
        <button type="button" class="mt-zoom-nav mt-zoom-next" aria-label="${this.esc(this.labels.next)}">${this.icon('chevron-right')}</button>` : ''}
      </div>
      <div class="mt-zoom-foot">
        ${this.labels.hint ? `<p class="mt-zoom-hint">${this.esc(this.labels.hint)}</p>` : ''}
        ${many ? `<div class="mt-zoom-thumbs">${this.items
          .map((it, i) => `<button type="button" class="mt-zoom-thumb" data-i="${i}" aria-label="${this.esc(`${i + 1} / ${this.items.length}`)}"><img src="${this.esc(this.thumbSrc(it.src))}" alt="" loading="lazy" draggable="false"></button>`)
          .join('')}</div>` : ''}
      </div>`;
    document.body.appendChild(d);
    this.dialog = d;
    this.stage = d.querySelector('.mt-zoom-stage');
    this.img = d.querySelector('.mt-zoom-img');
    this.count = d.querySelector('.mt-zoom-count');
    this.prevBtn = d.querySelector('.mt-zoom-prev');
    this.nextBtn = d.querySelector('.mt-zoom-next');
    this.thumbs = Array.from(d.querySelectorAll('.mt-zoom-thumb'));

    d.querySelector('.mt-zoom-close').addEventListener('click', () => this.close());
    this.prevBtn?.addEventListener('click', () => this.show(this.index - 1));
    this.nextBtn?.addEventListener('click', () => this.show(this.index + 1));
    this.thumbs.forEach((t) => t.addEventListener('click', () => this.show(Number(t.dataset.i))));
    d.addEventListener('cancel', (e) => {
      e.preventDefault();
      this.close();
    });
    d.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') this.show(this.index - 1);
      else if (e.key === 'ArrowRight') this.show(this.index + 1);
      else if (e.key === '+' || e.key === '=') this.zoomAt(this.scale * 1.5);
      else if (e.key === '-') this.zoomAt(this.scale / 1.5);
      else return;
      e.preventDefault();
    });

    // Pointer gestures on the picture area: tap to zoom, drag to pan, pinch to zoom, swipe to change picture.
    this.stage.addEventListener('pointerdown', (e) => this.down(e));
    this.stage.addEventListener('pointermove', (e) => this.move(e));
    this.stage.addEventListener('pointerup', (e) => this.up(e));
    this.stage.addEventListener('pointercancel', (e) => this.up(e, true));
    this.stage.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.zoomAt(this.scale * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY);
      },
      { passive: false }
    );
    this.img.addEventListener('load', () => this.stage.classList.remove('is-loading'));
  }

  open(key, opener) {
    this.opener = opener || null;
    const i = Math.max(0, this.items.findIndex((it) => it.key === key));
    this.show(i, true);
    document.documentElement.classList.add('mt-zoom-lock');
    this.dialog.showModal();
    this.dialog.querySelector('.mt-zoom-close').focus({ preventScroll: true });
  }

  close() {
    if (!this.dialog.open) return;
    this.dialog.close();
    document.documentElement.classList.remove('mt-zoom-lock');
    const item = this.items[this.index];
    if (item) this.gallery.show(item.key);
    if (this.opener && this.opener.focus) this.opener.focus({ preventScroll: true });
  }

  show(i, instant) {
    if (i < 0 || i >= this.items.length) return;
    this.index = i;
    const it = this.items[i];
    this.reset(true);
    if (this.img.getAttribute('src') !== it.src) {
      this.stage.classList.add('is-loading');
      if (it.w && it.h) {
        this.img.width = it.w;
        this.img.height = it.h;
      }
      this.img.src = it.src;
    }
    this.img.alt = it.alt;
    if (this.count) this.count.textContent = `${i + 1} / ${this.items.length}`;
    if (this.prevBtn) this.prevBtn.disabled = i === 0;
    if (this.nextBtn) this.nextBtn.disabled = i === this.items.length - 1;
    this.thumbs.forEach((t, n) => {
      t.setAttribute('aria-current', n === i ? 'true' : 'false');
      if (n === i) t.scrollIntoView({ block: 'nearest', inline: 'center', behavior: instant ? 'auto' : 'smooth' });
    });
    [i - 1, i + 1].forEach((n) => {
      if (this.items[n]) new Image().src = this.items[n].src;
    });
  }

  /* Zoom to scale s keeping the point (cx, cy) on screen under the finger or cursor (default: the centre). */
  zoomAt(s, cx, cy) {
    const next = Math.min(4, Math.max(1, s));
    const r = this.stage.getBoundingClientRect();
    const px = (cx === undefined ? r.left + r.width / 2 : cx) - (r.left + r.width / 2);
    const py = (cy === undefined ? r.top + r.height / 2 : cy) - (r.top + r.height / 2);
    this.tx = px - (next * (px - this.tx)) / this.scale;
    this.ty = py - (next * (py - this.ty)) / this.scale;
    this.scale = next;
    if (next === 1) {
      this.tx = 0;
      this.ty = 0;
    }
    this.apply();
  }

  reset(instant) {
    this.scale = 1;
    this.tx = 0;
    this.ty = 0;
    this.apply(instant);
  }

  /* Keep the zoomed picture covering the stage: it can move only as far as its edges. */
  clamp() {
    const w = this.img.offsetWidth * this.scale;
    const h = this.img.offsetHeight * this.scale;
    const maxX = Math.max(0, (w - this.stage.clientWidth) / 2);
    const maxY = Math.max(0, (h - this.stage.clientHeight) / 2);
    this.tx = Math.min(maxX, Math.max(-maxX, this.tx));
    this.ty = Math.min(maxY, Math.max(-maxY, this.ty));
    return { maxX, maxY };
  }

  apply(instant) {
    this.clamp();
    this.stage.classList.toggle('is-zoomed', this.scale > 1);
    this.stage.classList.toggle('is-instant', !!instant);
    this.img.style.transform = `translate(${this.tx}px, ${this.ty}px) scale(${this.scale})`;
  }

  down(e) {
    if (e.target.closest('.mt-zoom-nav')) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.stage.setPointerCapture?.(e.pointerId);
    if (this.pointers.size === 1) {
      // Remember whether it started on the picture: after setPointerCapture later events report the stage instead.
      this.gesture = { x: e.clientX, y: e.clientY, tx: this.tx, ty: this.ty, t: Date.now(), moved: false, pinched: false, onImg: e.target === this.img };
    } else if (this.pointers.size === 2) {
      const [a, b] = Array.from(this.pointers.values());
      this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, scale: this.scale };
      if (this.gesture) this.gesture.pinched = true;
    }
  }

  move(e) {
    // A mouse over a zoomed picture looks around without dragging.
    if (e.pointerType === 'mouse' && !this.pointers.has(e.pointerId)) {
      if (this.scale > 1) {
        const r = this.stage.getBoundingClientRect();
        const { maxX, maxY } = this.clamp();
        this.tx = maxX * (1 - 2 * ((e.clientX - r.left) / r.width));
        this.ty = maxY * (1 - 2 * ((e.clientY - r.top) / r.height));
        this.stage.classList.add('is-panning');
        this.apply();
      }
      return;
    }
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 2 && this.pinch) {
      const [a, b] = Array.from(this.pointers.values());
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      this.stage.classList.add('is-panning');
      this.zoomAt((this.pinch.scale * d) / this.pinch.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
      return;
    }
    const g = this.gesture;
    if (!g) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) g.moved = true;
    if (this.scale > 1 && g.moved) {
      this.tx = g.tx + dx;
      this.ty = g.ty + dy;
      this.stage.classList.add('is-panning');
      this.apply();
    }
  }

  up(e, cancelled) {
    if (!this.pointers.has(e.pointerId)) return;
    this.pointers.delete(e.pointerId);
    if (this.pointers.size === 1) return; // one finger of a pinch lifted: wait for the other
    this.pinch = null;
    this.stage.classList.remove('is-panning');
    const g = this.gesture;
    this.gesture = null;
    if (!g || cancelled || g.pinched) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.moved && Date.now() - g.t < 500) {
      // A tap or click: on the picture it zooms in or out; on the empty area around it it closes.
      if (g.onImg || this.scale > 1) {
        if (this.scale > 1) this.zoomAt(1);
        else this.zoomAt(2.5, e.clientX, e.clientY);
      } else {
        this.close();
      }
      return;
    }
    if (this.scale === 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.2) this.show(this.index + (dx < 0 ? 1 : -1));
  }
};

/* Gallery: .mt-gtrack is a row of slides that swipes and snaps. Arrows (data-dir="-1|1"), thumbnails
   (data-mt-slide = a slide's data-slide) and the arrow keys move it; the counter, arrows and thumbnails
   follow the scroll position, and the current thumbnail is scrolled into view inside its own row. */
if (!customElements.get('mt-gallery')) {
  customElements.define(
    'mt-gallery',
    class MtGallery extends HTMLElement {
      connectedCallback() {
        this.track = this.querySelector('.mt-gtrack');
        if (!this.track) return;
        // Every slide; this.slides is the ones on show (a product with sizes shows the chosen size's pictures).
        this.allSlides = Array.from(this.track.querySelectorAll('[data-slide]'));
        this.slides = this.allSlides.filter((s) => !s.hidden);
        this.thumbs = Array.from(this.querySelectorAll('[data-mt-slide]'));
        this.strip = this.querySelector('.mt-gthumbs');
        this.arrows = Array.from(this.querySelectorAll('.mt-garrow'));
        this.counter = this.querySelector('.mt-gcount b');
        this.reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.index = -1;

        this.thumbArrows = Array.from(this.querySelectorAll('[data-thumbs-dir]'));

        this.thumbs.forEach((thumb) => thumb.addEventListener('click', () => this.show(thumb.dataset.mtSlide)));
        this.arrows.forEach((btn) => btn.addEventListener('click', () => this.go(this.position() + Number(btn.dataset.dir))));
        this.thumbArrows.forEach((btn) => btn.addEventListener('click', () => this.pageThumbs(Number(btn.dataset.thumbsDir))));
        this.strip?.addEventListener('scroll', () => this.queueThumbs(), { passive: true });
        this.track.addEventListener('scroll', () => this.queueUpdate(), { passive: true });
        this.track.addEventListener('keydown', (event) => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          this.go(this.position() + (event.key === 'ArrowRight' ? 1 : -1));
        });

        const start = this.slides.findIndex((s) => s.dataset.slide === this.dataset.start);
        if (start > 0) this.go(start, true);

        // Keep the current slide in place when the gallery changes width (rotating a phone, resizing), and
        // show the thumbnail arrows only while the thumbnail row overflows.
        this.width = this.track.clientWidth;
        this.resizeObserver = new ResizeObserver(() => {
          this.updateThumbs();
          if (this.track.clientWidth === this.width) return;
          this.width = this.track.clientWidth;
          if (this.index > 0) this.go(this.index, true);
        });
        this.resizeObserver.observe(this.track);
        if (this.strip) this.resizeObserver.observe(this.strip);
        this.update();
        this.updateThumbs();
        this.setupZoom();
      }

      /* Picture zoom (client, 2026-11-30). Slides with data-zoom (product pictures) magnify under the mouse
         (data-zoom-hover, computers only) and open full screen in MtZoomView (data-zoom-view): a click on the
         picture or the magnifier button. Taps that end a swipe never fire a click, so swiping still works. */
      setupZoom() {
        this.main = this.querySelector('.mt-gmain');
        const zoomSlides = this.slides.filter((s) => s.dataset.zoom);
        if (!zoomSlides.length) return;

        if (this.hasAttribute('data-zoom-view') && typeof HTMLDialogElement === 'function') {
          this.querySelector('[data-mt-zoom]')?.addEventListener('click', (e) => this.openZoom(e.currentTarget));
          this.track.addEventListener('click', (e) => {
            const slide = e.target.closest('.mt-gslide[data-zoom]');
            if (slide) this.openZoom(slide);
          });
          zoomSlides.forEach((s) => s.classList.add('mt-zoom-open-on-click'));
        } else {
          this.querySelector('[data-mt-zoom]')?.setAttribute('hidden', '');
        }

        if (!this.hasAttribute('data-zoom-hover') || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        const SCALE = 2.2;
        zoomSlides.forEach((slide) => {
          const img = slide.querySelector('img');
          if (!img) return;
          slide.classList.add('mt-zoomable');
          const aim = (e) => {
            const r = slide.getBoundingClientRect();
            const x = Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100));
            const y = Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100));
            slide.style.setProperty('--zx', `${x}%`);
            slide.style.setProperty('--zy', `${y}%`);
          };
          slide.addEventListener('pointerenter', (e) => {
            if (e.pointerType !== 'mouse') return;
            // Ask for a sharper file the first time: the browser picks a bigger size from the srcset.
            if (!img.dataset.zoomSized) {
              img.sizes = `${Math.ceil(slide.clientWidth * SCALE)}px`;
              img.dataset.zoomSized = '1';
            }
            aim(e);
            slide.classList.add('is-zoomed');
            this.main?.classList.add('is-zooming');
          });
          slide.addEventListener('pointermove', (e) => {
            if (e.pointerType === 'mouse') aim(e);
          });
          slide.addEventListener('pointerleave', () => {
            slide.classList.remove('is-zoomed');
            this.main?.classList.remove('is-zooming');
          });
        });
      }

      openZoom(from) {
        if (!this.zoomView) this.zoomView = new window.MtZoomView(this);
        const current = this.slides[Math.max(0, this.position())];
        const key = from && from.dataset && from.dataset.slide ? from.dataset.slide : current && current.dataset.slide;
        this.zoomView.open(key, from);
      }

      /* Thumbnail arrows: scroll the row by a page of thumbnails, landing on a thumbnail edge. */
      pageThumbs(dir) {
        if (!this.strip || !this.thumbs.length) return;
        const step = this.thumbs[1] ? this.thumbs[1].offsetLeft - this.thumbs[0].offsetLeft : this.thumbs[0].offsetWidth;
        const perPage = Math.max(1, Math.floor((this.strip.clientWidth + 2) / step));
        const from = Math.round(this.strip.scrollLeft / step);
        this.strip.scrollTo({ left: (from + dir * Math.max(1, perPage - 1)) * step, behavior: this.reduce.matches ? 'auto' : 'smooth' });
      }

      queueThumbs() {
        if (this.thumbFrame) return;
        this.thumbFrame = requestAnimationFrame(() => {
          this.thumbFrame = null;
          this.updateThumbs();
        });
      }

      updateThumbs() {
        if (!this.strip || this.thumbArrows.length !== 2) return;
        const overflow = this.strip.scrollWidth > this.strip.clientWidth + 2;
        this.thumbArrows.forEach((btn) => (btn.hidden = !overflow));
        if (!overflow) return;
        this.thumbArrows[0].disabled = this.strip.scrollLeft < 4;
        this.thumbArrows[1].disabled = this.strip.scrollLeft > this.strip.scrollWidth - this.strip.clientWidth - 4;
      }

      disconnectedCallback() {
        this.resizeObserver?.disconnect();
      }

      position() {
        return Math.round(this.track.scrollLeft / (this.track.clientWidth || 1));
      }

      go(i, instant) {
        const slide = this.slides[Math.min(Math.max(i, 0), this.slides.length - 1)];
        if (!slide) return;
        this.track.scrollTo({ left: slide.offsetLeft, behavior: instant || this.reduce.matches ? 'auto' : 'smooth' });
      }

      show(key) {
        const i = this.slides.findIndex((s) => s.dataset.slide === key);
        if (i >= 0) this.go(i);
      }

      /* Size pictures (client, 2026-11-30): slides carry data-variants, the size ids whose group they belong to
         ("all" for pictures every size shares). Choosing a size shows its group and the shared pictures and opens on
         the size's own photo; a size without a group shows every picture. Returns false when the page has no groups,
         so the caller can simply move to the size's photo. */
      filterVariant(variantId, mediaId) {
        if (!this.allSlides || !this.allSlides.some((s) => s.dataset.variants)) return false;
        const id = String(variantId);
        const member = (s) => s.dataset.variants && s.dataset.variants !== 'all' && s.dataset.variants.split(',').includes(id);
        const hasGroup = this.allSlides.some(member);
        this.allSlides.forEach((s) => {
          const show = !hasGroup || !s.dataset.variants || s.dataset.variants === 'all' || member(s);
          s.hidden = !show;
          this.querySelectorAll(`[data-mt-slide="${s.dataset.slide}"]`).forEach((thumb) => (thumb.hidden = !show));
        });
        this.slides = this.allSlides.filter((s) => !s.hidden);
        const total = this.slides.length;
        this.slides.forEach((s, n) => s.setAttribute('aria-label', `${n + 1} / ${total}`));
        const count = this.querySelector('.mt-gcount');
        if (count) {
          count.innerHTML = `<b>1</b> / ${total}`;
          count.hidden = total < 2;
        }
        this.counter = this.querySelector('.mt-gcount b');
        this.arrows.forEach((a) => (a.hidden = total < 2));
        const row = this.querySelector('.mt-gthumbs-row');
        if (row) row.hidden = total < 2;
        // The full-screen viewer is rebuilt with the pictures now on show the next time it opens.
        if (this.zoomView) {
          this.zoomView.dialog.remove();
          this.zoomView = null;
        }
        const target = Math.max(0, this.slides.findIndex((s) => s.dataset.mediaId === String(mediaId)));
        this.index = -1;
        this.track.scrollTo({ left: this.slides[target] ? this.slides[target].offsetLeft : 0, behavior: 'auto' });
        this.update();
        this.updateThumbs();
        return true;
      }

      showMedia(mediaId) {
        const i = this.slides.findIndex((s) => s.dataset.mediaId === String(mediaId));
        if (i >= 0) this.go(i);
      }

      queueUpdate() {
        if (this.frame) return;
        this.frame = requestAnimationFrame(() => {
          this.frame = null;
          this.update();
        });
      }

      update() {
        const i = Math.min(this.position(), this.slides.length - 1);
        if (i === this.index) return;
        this.index = i;
        const key = this.slides[i].dataset.slide;

        let active = null;
        this.thumbs.forEach((thumb) => {
          const on = thumb.dataset.mtSlide === key;
          thumb.setAttribute('aria-current', on ? 'true' : 'false');
          if (on) active = thumb;
        });
        if (active && this.strip && this.strip.scrollWidth > this.strip.clientWidth) {
          const left = active.offsetLeft - (this.strip.clientWidth - active.offsetWidth) / 2;
          this.strip.scrollTo({ left: Math.max(0, left), behavior: this.reduce.matches ? 'auto' : 'smooth' });
        }

        if (this.counter) this.counter.textContent = i + 1;
        if (this.arrows.length === 2) {
          this.arrows[0].disabled = i === 0;
          this.arrows[1].disabled = i === this.slides.length - 1;
        }

        // Fetch the pictures either side now, so the next slide is ready before it scrolls in.
        [i - 1, i + 1].forEach((n) => {
          this.slides[n]?.querySelectorAll('img[loading="lazy"]').forEach((img) => (img.loading = 'eager'));
        });
      }
    }
  );
}

if (!customElements.get('mt-variant-select')) {
  customElements.define(
    'mt-variant-select',
    class MtVariantSelect extends HTMLElement {
      connectedCallback() {
        this.select = this.querySelector('select');
        this.form = document.getElementById(this.dataset.form);
        try {
          this.variants = JSON.parse(this.querySelector('script[type="application/json"]').textContent);
        } catch (e) {
          this.variants = [];
        }
        this.radios = Array.from(this.querySelectorAll('input[type="radio"]'));
        if (this.select) this.select.addEventListener('change', () => this.update());
        this.radios.forEach((r) => r.addEventListener('change', () => this.update()));
      }

      update() {
        const checked = this.radios.find((r) => r.checked);
        const value = this.select ? this.select.value : checked && checked.value;
        const v = this.variants.find((x) => String(x.id) === value);
        if (!v || !this.form) return;
        const input = this.form.querySelector('input[name="id"]');
        input.value = v.id;
        input.dispatchEvent(new Event('change', { bubbles: true }));

        const button = this.form.querySelector('[name="add"]');
        const label = button && button.querySelector('.mt-btn-label');
        if (button) button.disabled = !v.available;
        if (label) {
          const icon = label.querySelector('svg');
          label.textContent = v.available ? (this.dataset.addLabel || '').replace('[price]', v.short || v.price) : this.dataset.soldLabel;
          if (icon) label.prepend(icon);
        }

        const box = this.closest('.mt-buy-box');
        const price = box && box.querySelector('[data-mt-price]');
        if (price && !this.hasAttribute('data-hide-price')) {
          price.innerHTML = '';
          const b = document.createElement('b');
          b.textContent = v.price;
          price.append(b);
          if (v.compare) {
            const s = document.createElement('s');
            s.textContent = v.compare;
            price.append(s);
          }
        }

        const gallery = this.closest('.mt-pdp')?.querySelector('mt-gallery');
        if (gallery) {
          const grouped = typeof gallery.filterVariant === 'function' && gallery.filterVariant(v.id, v.media);
          if (!grouped && v.media) gallery.showMedia(v.media);
        }

        const url = new URL(window.location.href);
        url.searchParams.set('variant', v.id);
        window.history.replaceState({}, '', url.toString());
      }
    }
  );
}

/* Quantity steppers: buttons with data-mt-qty="-1" / "1" next to a number input. */
if (!window.mtQtyBound) {
  window.mtQtyBound = true;
  document.addEventListener('click', (event) => {
    const btn = event.target.closest('.mt-qty [data-mt-qty]');
    if (!btn) return;
    const input = btn.parentElement.querySelector('input');
    const min = Number(input.min) || 1;
    const max = Number(input.max) || 99;
    const next = Math.min(max, Math.max(min, (Number(input.value) || min) + Number(btn.dataset.mtQty)));
    input.value = next;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
