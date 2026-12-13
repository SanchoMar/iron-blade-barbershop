(function () {
  'use strict';

  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));
  const pad = (n) => String(n).padStart(2, '0');
  const toISO = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const money = (n) => Number(n).toLocaleString('ru-RU') + ' ₽';

  /* ---------- Шапка и меню-бургер ---------- */
  const header = $('.header');
  const burger = $('#burger');
  const nav = $('#nav');

  function onScroll() {
    header.classList.toggle('header--scrolled', window.scrollY > 8);
  }

  function setMenu(open) {
    nav.classList.toggle('nav--open', open);
    burger.classList.toggle('burger--open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  }

  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  burger.addEventListener('click', () => setMenu(!nav.classList.contains('nav--open')));
  $$('a', nav).forEach((a) => a.addEventListener('click', () => setMenu(false)));
  window.addEventListener('resize', () => { if (window.innerWidth > 860) setMenu(false); });

  $('#year').textContent = new Date().getFullYear();

  /* ---------- Модальное окно записи ---------- */
  const modal = $('#modal');
  const dialog = $('.modal__dialog', modal);
  const form = $('#booking-form');
  const success = $('#success');
  const fService = $('#service');
  const fMaster = $('#master');
  const fDate = $('#date');
  const fName = $('#name');
  const fPhone = $('#phone');
  const slotsBox = $('#slots');
  const slotsField = $('#slots-field');
  const summary = $('#summary');

  const FIRST_HOUR = 10;
  const LAST_HOUR = 19; // последняя запись на 19:00, чтобы успеть до закрытия в 21:00
  const BOOKING_DAYS = 30;
  let lastFocused = null;

  /* Занятые окна имитируются стабильно: одна и та же дата и мастер всегда дают одинаковый результат */
  function hash(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
    return Math.abs(h);
  }
  const isBusy = (date, master, hour) => hash(date + master + hour) % 5 === 0;

  function isPast(date, hour) {
    const now = new Date();
    if (date !== toISO(now)) return false;
    return hour * 60 <= now.getHours() * 60 + now.getMinutes() + 30;
  }

  function setError(el, message) {
    const wrap = el.closest('.field');
    const out = $('.error', wrap);
    if (out) out.textContent = message || '';
    if (el.tagName !== 'FIELDSET') el.setAttribute('aria-invalid', message ? 'true' : 'false');
  }

  function clearErrors() {
    $$('.error', form).forEach((e) => { e.textContent = ''; });
    $$('[aria-invalid]', form).forEach((e) => e.removeAttribute('aria-invalid'));
  }

  function renderSlots() {
    const date = fDate.value;
    const master = fMaster.value;
    const checked = $('input[name="time"]:checked', slotsBox);
    const previous = checked ? checked.value : '';
    slotsBox.innerHTML = '';

    if (!date) {
      slotsBox.innerHTML = '<p class="slots__hint">Сначала выберите дату.</p>';
      return;
    }

    let available = 0;
    for (let h = FIRST_HOUR; h <= LAST_HOUR; h++) {
      const time = pad(h) + ':00';
      const disabled = isPast(date, h) || isBusy(date, master, h);
      if (!disabled) available++;
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.innerHTML =
        '<input type="radio" name="time" id="slot-' + h + '" value="' + time + '"' +
        (disabled ? ' disabled' : '') +
        (!disabled && time === previous ? ' checked' : '') + '>' +
        '<label for="slot-' + h + '">' + time + '</label>';
      slotsBox.appendChild(slot);
    }

    if (!available) {
      const hint = document.createElement('p');
      hint.className = 'slots__hint';
      hint.textContent = 'На эту дату свободных окон нет. Выберите другую дату или мастера.';
      slotsBox.appendChild(hint);
    }
  }

  function updateSummary() {
    const opt = fService.selectedOptions[0];
    if (!fService.value || !opt) { summary.textContent = ''; return; }
    summary.textContent = 'Стоимость: ' + money(opt.dataset.price) + ', длительность: ' + opt.dataset.duration + ' мин.';
  }

  function resetForm() {
    form.reset();
    clearErrors();
    const today = new Date();
    const max = new Date();
    max.setDate(today.getDate() + BOOKING_DAYS);
    fDate.min = toISO(today);
    fDate.max = toISO(max);
    renderSlots();
    updateSummary();
    success.hidden = true;
    form.hidden = false;
  }

  function openModal(opts) {
    lastFocused = document.activeElement;
    resetForm();
    if (opts && opts.service) fService.value = opts.service;
    if (opts && opts.master) fMaster.value = opts.master;
    updateSummary();
    modal.hidden = false;
    document.body.classList.add('no-scroll');
    setMenu(false);
    (opts && opts.service ? fDate : fService).focus();
  }

  function closeModal() {
    modal.hidden = true;
    document.body.classList.remove('no-scroll');
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  }

  function validate() {
    let focusTarget = null;
    const fail = (el, message, focusEl) => {
      setError(el, message);
      if (!focusTarget) focusTarget = focusEl || el;
    };

    if (!fService.value) fail(fService, 'Выберите услугу.'); else setError(fService, '');

    const today = toISO(new Date());
    if (!fDate.value) fail(fDate, 'Выберите дату.');
    else if (fDate.value < today) fail(fDate, 'Эта дата уже прошла.');
    else if (fDate.value > fDate.max) fail(fDate, 'Запись открыта на ' + BOOKING_DAYS + ' дней вперёд.');
    else setError(fDate, '');

    const time = $('input[name="time"]:checked', slotsBox);
    if (!time) fail(slotsField, 'Выберите свободное время.', $('input:not(:disabled)', slotsBox) || fDate);
    else setError(slotsField, '');

    if (fName.value.trim().length < 2) fail(fName, 'Введите имя, не короче двух символов.'); else setError(fName, '');

    const digits = fPhone.value.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 12) fail(fPhone, 'Введите телефон полностью, например +7 900 000-00-00.');
    else setError(fPhone, '');

    return focusTarget;
  }

  function showSuccess() {
    const opt = fService.selectedOptions[0];
    const masterName = fMaster.selectedOptions[0].textContent.toLowerCase();
    const [y, m, d] = fDate.value.split('-').map(Number);
    const dateText = new Date(y, m - 1, d).toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
    const time = $('input[name="time"]:checked', slotsBox).value;
    const name = fName.value.trim();

    $('#success-text').textContent =
      name + ', мы записали вас: ' + opt.textContent.split(' — ')[0].toLowerCase() + ', ' +
      dateText + ' в ' + time + ', ' + masterName + '. ' +
      'Позвоним на ' + fPhone.value.trim() + ', чтобы подтвердить запись.';

    form.hidden = true;
    success.hidden = false;
    $('#success-title').focus();
  }

  /* Открытие и закрытие окна по data-атрибутам */
  document.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-open-booking]');
    if (opener) {
      e.preventDefault();
      openModal({ service: opener.dataset.service, master: opener.dataset.master });
      return;
    }
    if (!modal.hidden && e.target.closest('[data-close]')) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!modal.hidden) closeModal();
      else if (nav.classList.contains('nav--open')) { setMenu(false); burger.focus(); }
      return;
    }
    if (e.key !== 'Tab' || modal.hidden) return;

    /* Фокус не уходит из диалога, пока он открыт */
    const focusable = $$('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])', dialog)
      .filter((el) => !el.disabled && el.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault(); first.focus();
    }
  });

  fService.addEventListener('change', () => { updateSummary(); setError(fService, ''); });
  fMaster.addEventListener('change', renderSlots);
  fDate.addEventListener('change', () => { renderSlots(); setError(fDate, ''); setError(slotsField, ''); });
  slotsBox.addEventListener('change', () => setError(slotsField, ''));
  fName.addEventListener('input', () => setError(fName, ''));
  fPhone.addEventListener('input', () => {
    fPhone.value = fPhone.value.replace(/[^\d+()\s-]/g, '');
    setError(fPhone, '');
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const invalid = validate();
    if (invalid) { invalid.focus(); return; }
    showSuccess();
  });
})();