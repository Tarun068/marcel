/*
  Appointo calendar: the whole consultation day at a glance (client, 2026-11-28).
  Appointo lists only the bookable slots. This adds the other times of the day (for example 10 AM to 10 PM)
  as greyed "Not available" chips around them, plus a small legend, so the day reads like a showtime grid.
  The added chips are never clickable and only ever say "Not available": nothing claims they were booked.
  Settings come from the "Marcel booking details" section (script#MtApptHours). The greyed times are skipped
  when the visitor picks a timezone outside India, because the day would no longer line up.
*/
(() => {
  // Not window.MtApptHours: the settings script has that id, and browsers expose element ids as globals.
  if (window.__mtApptHoursReady) return;
  window.__mtApptHoursReady = true;

  const cfgEl = document.getElementById('MtApptHours');
  if (!cfgEl) return;
  let cfg;
  try {
    cfg = JSON.parse(cfgEl.textContent);
  } catch (e) {
    return;
  }
  if (!cfg.show) return;

  const toMin = (hhmm) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };
  const dayFrom = toMin(cfg.from);
  const dayTo = toMin(cfg.to);
  if (dayFrom === null || dayTo === null || dayTo <= dayFrom) return;

  // "11:00 AM" (Appointo's own format, hours with a leading zero) <-> minutes after midnight.
  const parse = (text) => {
    const m = /(\d{1,2}):(\d{2})\s*([AP])M/i.exec(text || '');
    if (!m) return null;
    let h = Number(m[1]) % 12;
    if (m[3].toUpperCase() === 'P') h += 12;
    return h * 60 + Number(m[2]);
  };
  const format = (min) => {
    const h24 = Math.floor(min / 60);
    const h12 = h24 % 12 || 12;
    return `${String(h12).padStart(2, '0')}:${String(min % 60).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
  };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  const indiaTime = (modal) => {
    const sel = modal.querySelector('.appointo-timezone-select');
    if (!sel || !sel.value) return true; // Appointo shows the shop's own time (India) until one is picked.
    const opt = sel.options[sel.selectedIndex];
    return /\+05:30|Calcutta|Kolkata/i.test(`${sel.value} ${opt ? opt.textContent : ''}`);
  };

  let observer = null;
  let timer = null;

  const clear = (list) => {
    list.querySelectorAll('.mt-appt-na-wrap').forEach((n) => n.remove());
    list.classList.remove('mt-appt-grid');
    const legend = list.parentElement && list.parentElement.querySelector('.mt-appt-legend');
    if (legend) legend.remove();
  };

  const decorate = () => {
    const modal = document.getElementById('appointo-modal');
    const list = modal && modal.querySelector('.appointo-calendar-slots');
    if (!list) return;
    if (observer) observer.disconnect();
    try {
      clear(list);
      const real = [...list.querySelectorAll(':scope > .appointo-time-div')]
        .map((wrap) => ({ wrap, min: parse((wrap.querySelector('.appointo-slot') || wrap).textContent) }))
        .filter((r) => r.min !== null);
      if (!real.length || !indiaTime(modal)) return;

      // The day steps in the same interval as the real slots (15 minutes today).
      let step = 0;
      for (let i = 1; i < real.length; i++) {
        const d = real[i].min - real[i - 1].min;
        if (d > 0 && (!step || d < step)) step = d;
      }
      if (!step) step = Number(cfg.step) || 15;

      const open = new Set(real.map((r) => r.min));
      for (let t = dayFrom; t < dayTo; t += step) {
        if (open.has(t)) continue;
        const wrap = document.createElement('div');
        wrap.className = 'mt-appt-na-wrap';
        wrap.innerHTML = `<div class="mt-appt-na" aria-disabled="true" title="${esc(cfg.label)}">${format(t)}<span class="visually-hidden">, ${esc(cfg.label)}</span></div>`;
        const before = real.find((r) => r.min > t);
        list.insertBefore(wrap, before ? before.wrap : null);
      }
      list.classList.add('mt-appt-grid');

      const legend = document.createElement('div');
      legend.className = 'mt-appt-legend';
      legend.innerHTML = `<span class="is-open"><i aria-hidden="true"></i>${esc(cfg.open_label)}</span><span class="is-na"><i aria-hidden="true"></i>${esc(cfg.label)}</span>`;
      list.parentElement.insertBefore(legend, list);

      // Start the list at the first open slot, with the greyed times before it just above.
      const first = real[0].wrap;
      list.scrollTop = 0;
      const gap = first.getBoundingClientRect().top - list.getBoundingClientRect().top;
      list.scrollTop = Math.max(0, gap - first.offsetHeight * 1.6);
    } finally {
      if (observer) observer.observe(document.body, { childList: true, subtree: true });
    }
  };

  observer = new MutationObserver((records) => {
    const relevant = records.some((r) =>
      [...r.addedNodes].some((n) => n.nodeType === 1 && !n.classList.contains('mt-appt-na-wrap') && !n.classList.contains('mt-appt-legend') &&
        (n.matches('.appointo-time-div, .appointo-calendar-slots, #appointo-modal') || n.querySelector('.appointo-time-div')))
    );
    if (!relevant) return;
    clearTimeout(timer);
    timer = setTimeout(decorate, 40);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  // Appointo builds the calendar (and the first day's slots) before the visitor opens it, so a new slot list is
  // not the only signal: check again when its button or a calendar date is clicked, and once at the start.
  const later = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(decorate, ms);
  };
  document.addEventListener(
    'click',
    (e) => {
      const t = e.target;
      if (!t || !t.closest) return;
      if (t.closest('[id^="appointo-btn"], #appointo-modal .vanilla-calendar, #appointo-modal [class*="vanilla-calendar"]')) later(350);
    },
    true
  );
  // A different timezone re-lists the slots; check again once Appointo has redrawn them.
  document.addEventListener('change', (e) => {
    if (e.target && e.target.classList && e.target.classList.contains('appointo-timezone-select')) later(400);
  });
  later(300);
})();
