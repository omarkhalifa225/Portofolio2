'use strict';

window.portfolioReady = true;

const root = document.documentElement;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let whatsappNumber = '201098236588';
let typingRoles = ['Frontend Developer', 'Java Engineer', 'Database Architect', 'UI/UX Enthusiast'];

/* ---------- 1. Name intro: center → navbar (FLIP) ---------- */
function initIntro() {
  if (!root.classList.contains('intro')) return;

  const brand = document.getElementById('brand');
  // Skip if the browser restored a scroll position, or motion is not wanted.
  if (window.scrollY > 10 || reduceMotion.matches || !brand.animate) {
    root.classList.remove('intro');
    return;
  }

  const HOLD_MS = 2100;             // letters + line, then a short beat
  const FLIGHT_MS = 950;
  const triggers = ['pointerdown', 'keydown', 'wheel', 'touchmove', 'scroll'];
  let state = 'preparing';          // preparing → holding → flying → done
  let skipRequested = false;
  let timer;
  let flight;

  // One span per letter so CSS can stagger them. Screen readers still get the full name.
  const name = brand.textContent.trim();
  brand.setAttribute('aria-label', name);
  brand.replaceChildren(...(/[\u0600-\u06FF]/.test(name) ? [name] : [...name]).map((letter, n) => {
    const span = document.createElement('span');
    span.className = 'brand-letter';
    span.setAttribute('aria-hidden', 'true');
    span.style.setProperty('--n', n);
    span.textContent = letter;
    return span;
  }));

  // "First": where the name appears. "Last": its real navbar slot (no transform).
  function centeredTransform() {
    brand.style.transform = 'none';
    const last = brand.getBoundingClientRect();
    const vw = root.clientWidth;
    const vh = window.innerHeight;
    const scale = Math.max(1, Math.min(vw * 0.86, 760) / last.width);
    const x = (vw - last.width * scale) / 2 - last.left;
    const y = (vh - last.height * scale) / 2 - last.top;
    return `translate(${x}px, ${y}px) scale(${scale})`;   // "Invert"
  }

  function finish() {
    if (state === 'done') return;
    state = 'done';
    clearTimeout(timer);
    window.removeEventListener('resize', onResize);
    triggers.forEach(type => window.removeEventListener(type, play));
    brand.style.transform = '';
    brand.style.willChange = '';
    if (flight) flight.cancel();
    root.classList.remove('intro', 'intro-ready', 'intro-flying');
  }

  function play() {                  // "Play"
    if (state === 'preparing') { skipRequested = true; return; }
    if (state !== 'holding') return;
    state = 'flying';
    clearTimeout(timer);

    const from = brand.style.transform;

    // Aim the closing backdrop at the navbar slot.
    brand.style.transform = 'none';
    const slot = brand.getBoundingClientRect();
    const backdrop = document.getElementById('introBackdrop');
    backdrop.style.setProperty('--x', `${slot.left + slot.width / 2}px`);
    backdrop.style.setProperty('--y', `${slot.top + slot.height / 2}px`);
    brand.style.transform = from;

    root.classList.add('intro-flying');
    root.classList.remove('intro', 'intro-ready');
    brand.style.transform = '';

    flight = brand.animate(
      [{ transformOrigin: '0 0', transform: from }, { transformOrigin: '0 0', transform: 'none' }],
      { duration: FLIGHT_MS, easing: 'cubic-bezier(.65, 0, .25, 1)' }
    );
    flight.onfinish = finish;
    timer = setTimeout(finish, FLIGHT_MS + 300);   // fallback for background tabs
  }

  function onResize() {
    if (state === 'holding') brand.style.transform = centeredTransform();
    else if (state === 'flying') finish();
  }

  triggers.forEach(type => window.addEventListener(type, play, { passive: true }));
  window.addEventListener('resize', onResize);

  // Wait for the display font (max 700 ms) so the measurement is exact.
  const fonts = document.fonts
    ? document.fonts.load('800 22px "Bricolage Grotesque"').catch(() => {})
    : Promise.resolve();

  Promise.race([fonts, new Promise(resolve => setTimeout(resolve, 700))]).then(() => {
    if (state !== 'preparing') return;
    brand.style.transform = centeredTransform();
    root.classList.add('intro-ready');
    state = 'holding';
    if (skipRequested) play();
    else timer = setTimeout(play, HOLD_MS);
  });
}

/* ---------- 2. Typing role ---------- */
function initTyping() {
  const target = document.getElementById('typedRole');
  const roles = typingRoles.filter(Boolean);
  if (reduceMotion.matches || !roles.length) return;

  let role = 0;
  let length = roles[0].length;
  let deleting = true;

  function tick() {
    length += deleting ? -1 : 1;
    target.textContent = roles[role].slice(0, length);
    let delay = deleting ? 45 : 85;
    if (!deleting && length === roles[role].length) { deleting = true; delay = 1800; }
    else if (deleting && length === 0) { deleting = false; role = (role + 1) % roles.length; delay = 250; }
    setTimeout(tick, delay);
  }
  setTimeout(tick, 3500);
}

/* ---------- 3. Navbar: mobile menu + active section ---------- */
function initNavbar() {
  const menu = document.getElementById('navMenu');
  const toggler = document.querySelector('.navbar-toggler');
  const links = [...document.querySelectorAll('.navbar-nav .nav-link')];
  const sections = links.map(link => document.querySelector(link.getAttribute('href')));

  const closeMenu = () => {
    if (window.bootstrap && menu.classList.contains('show')) {
      bootstrap.Collapse.getOrCreateInstance(menu, { toggle: false }).hide();
    }
  };

  links.forEach(link => link.addEventListener('click', closeMenu));
  document.getElementById('brand').addEventListener('click', closeMenu);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.classList.contains('show')) {
      closeMenu();
      toggler.focus();
    }
  });
  document.addEventListener('click', event => {
    if (!event.target.closest('#siteNav')) closeMenu();
  });

  let queued = false;
  function setActive() {
    queued = false;
    const line = window.innerHeight * 0.35;
    let current = 0;
    sections.forEach((section, i) => {
      if (section.getBoundingClientRect().top <= line) current = i;
    });
    if (window.scrollY + window.innerHeight >= root.scrollHeight - 4) current = sections.length - 1;
    links.forEach((link, i) => {
      link.classList.toggle('active', i === current);
      if (i === current) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }
  window.addEventListener('scroll', () => {
    if (!queued) { queued = true; requestAnimationFrame(setActive); }
  }, { passive: true });
  setActive();
}

/* ---------- 4. Reveal on scroll ---------- */
function initReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach(item => item.classList.add('is-visible'));
    return;
  }
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
  items.forEach(item => observer.observe(item));
}

/* ---------- 5. Project details modal ---------- */
function initModal() {
  const element = document.getElementById('projectModal');
  const buttons = document.querySelectorAll('.js-details');
  if (!window.bootstrap) { buttons.forEach(button => button.hidden = true); return; }

  const modal = new bootstrap.Modal(element);   // Escape closes it by default
  let opener = null;

  buttons.forEach(button => button.addEventListener('click', () => {
    const card = button.closest('.project');
    const image = card.querySelector('.project-img');
    const title = card.querySelector('.project-title').textContent;

    element.querySelector('#modalTitle').textContent = title;
    element.querySelector('#modalDesc').textContent = card.querySelector('.project-desc').textContent;
    element.querySelector('#modalImg').src = image.src;
    element.querySelector('#modalImg').alt = image.alt;
    element.querySelector('#modalTags').replaceChildren(
      ...[...card.querySelectorAll('.chips li')].map(tag => tag.cloneNode(true))
    );
    const link = element.querySelector('#modalLink');
    link.href = card.querySelector('.project-link').href;
    link.setAttribute('aria-label', `View ${title} website (opens in a new tab)`);

    opener = button;
    modal.show();
  }));

  // Move focus out before Bootstrap sets aria-hidden, then return it to the card.
  element.addEventListener('hide.bs.modal', () => document.activeElement.blur());
  element.addEventListener('hidden.bs.modal', () => opener && opener.focus());
}

/* ---------- 6. Copy buttons ---------- */
function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
  return new Promise((resolve, reject) => {
    const field = document.createElement('textarea');
    field.value = text;
    field.style.cssText = 'position:fixed;opacity:0';
    document.body.append(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    ok ? resolve() : reject(new Error('copy failed'));
  });
}

function initCopy() {
  const status = document.getElementById('copyStatus');
  let timer;
  document.querySelectorAll('.copy-btn').forEach(button => button.addEventListener('click', async () => {
    const icon = button.querySelector('i');
    try {
      await copyText(button.dataset.copy);
      status.textContent = `${button.dataset.label} copied`;
      icon.className = 'bi bi-check-lg';
    } catch {
      status.textContent = `Couldn't copy. Select it and copy manually: ${button.dataset.copy}`;
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      status.textContent = '';
      document.querySelectorAll('.copy-btn i').forEach(i => i.className = 'bi bi-copy');
    }, 3000);
  }));
}

/* ---------- 7. WhatsApp form ---------- */
function initForm() {
  const form = document.getElementById('contactForm');
  const fields = ['cName', 'cEmail', 'cMsg'].map(id => document.getElementById(id));

  form.addEventListener('submit', event => {
    event.preventDefault();
    // Treat whitespace-only input as empty.
    fields.forEach(field => field.value = field.value.trim());
    form.classList.add('was-validated');
    if (!form.checkValidity()) {
      form.querySelector(':invalid').focus();
      return;
    }
    const [name, email, message] = fields.map(field => field.value);
    const text = `Hello Omar! 👋\n\n*Name:* ${name}\n*Email:* ${email}\n\n*Message:*\n${message}`;
    window.open(`https://wa.me/${whatsappNumber}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  });
}

// Content first (name, cards…), then wire up the page.
Content.load().then(data => {
  if (data) {
    whatsappNumber = data.contact.whatsapp.replace(/\D/g, '');
    typingRoles = data.roles;
  }
  initIntro();
  initTyping();
  initNavbar();
  initReveal();
  initModal();
  initCopy();
  initForm();
});
