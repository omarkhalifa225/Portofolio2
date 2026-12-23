'use strict';
/* Puts content.json (edited from admin.html) into the page.
   The HTML keeps a copy of the content, so the site still works if this fails. */

const Content = (() => {
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  // Always textContent / attributes, never innerHTML.
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    Object.entries(props).forEach(([key, value]) => node.setAttribute(key, value));
    node.append(...children);
    return node;
  }
  const text = (selector, value) => { const n = $(selector); if (n && value != null) n.textContent = value; };

  // **word** → <strong>word</strong>
  const rich = value => String(value).split('**').map((part, i) => i % 2 ? el('strong', {}, part) : part);

  const safeLink = url => /^(https?:|mailto:)/i.test((url || '').trim()) ? url.trim() : '#';
  const safeImage = src => /^(data:image\/|https:|[\w-]+\/)/i.test(src || '') ? src : '';

  const chips = (items, label) =>
    el('ul', label ? { class: 'chips', 'aria-label': label } : { class: 'chips' }, ...items.map(i => el('li', {}, i)));

  function head(id, data) {
    text(`#${id} .section-head h2`, data.title);
    text(`#${id} .section-head p`, data.subtitle);
  }

  function projectCard(p) {
    return el('div', { class: 'col reveal' },
      el('article', { class: 'project' },
        el('img', { class: 'project-img', src: safeImage(p.image), loading: 'lazy', alt: `${p.title} website screenshot` }),
        el('div', { class: 'project-body' },
          el('h3', { class: 'project-title' }, p.title),
          el('p', { class: 'project-desc' }, p.desc),
          chips(p.tags, 'Technologies'),
          el('div', { class: 'project-actions' },
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm js-details', 'aria-haspopup': 'dialog', 'aria-label': `Details about ${p.title}` }, 'Details'),
            el('a', { class: 'btn btn-accent btn-sm project-link', href: safeLink(p.link), target: '_blank', rel: 'noopener', 'aria-label': `View ${p.title} website (opens in a new tab)` }, 'View Website')))));
  }

  function track(t) {
    const icons = ['bi-cup-hot', 'bi-database', 'bi-diagram-3'];
    const list = el('ul', {}, ...t.items.map(i => el('li', {}, i)));
    if (t.pending) list.append(el('li', { class: 'pending' }, `${t.pending} `, el('span', {}, 'In Progress')));
    return index => el('div', { class: 'col-md-4 reveal' },
      el('div', { class: 'track' },
        el('h3', {}, el('i', { class: `bi ${icons[index] || 'bi-award'}`, 'aria-hidden': 'true' }), t.name),
        list));
  }

  function apply(c) {
    text('#brand', c.brandName);
    text('#heroTitle', c.fullName);
    const status = $('.status');
    status.replaceChildren(status.firstElementChild, c.status);
    $('.hero-bio').replaceChildren(...rich(c.bio));
    if (safeImage(c.photo)) $('.portrait img').src = c.photo;
    $('.portrait img').alt = `Portrait of ${c.brandName}`;
    text('.hero-role .visually-hidden', c.roles.join(', '));
    text('#typedRole', c.roles[0] || '');
    $('.stats').replaceChildren(...c.stats.map(s => el('div', {}, el('dt', {}, s.label), el('dd', {}, s.value))));

    const a = c.about;
    head('about', a);
    $('.prose').replaceChildren(...a.paragraphs.map(p => el('p', {}, ...rich(p))));
    text('#about .panel h3', a.cardTitle);
    text('#about .panel > p', a.cardText);
    $('.skills').replaceChildren(...a.skills.map(s => el('div', {}, el('dt', {}, s.group), el('dd', {}, chips(s.items)))));

    head('projects', c.projects);
    $('#projects .row').replaceChildren(...c.projects.items.map(projectCard));
    head('certifications', c.certs);
    $('#certifications .row').replaceChildren(...c.certs.tracks.map((t, i) => track(t)(i)));

    const k = c.contact;
    head('contact', k);
    text('#contact h3', k.heading);
    text('#contact h3 + p', k.text);
    const mail = `mailto:${k.email}`;
    $$('.socials a').forEach((link, i) => link.href = safeLink([k.linkedin, k.github, mail][i]));
    const rows = [[mail, k.email, k.email], [k.linkedin, 'LinkedIn profile', k.linkedin], [k.github, k.github.replace(/^https?:\/\//, ''), k.github]];
    $$('.contact-list li').forEach((row, i) => {
      const [href, label, copy] = rows[i];
      $('a', row).href = safeLink(href);
      $('a', row).textContent = label;
      $('.copy-btn', row).dataset.copy = copy;
    });
    $('.site-footer a').href = safeLink(k.github);
    $('.site-footer p').replaceChildren('Designed & Built by ', el('strong', {}, c.footer.name), `, ${c.footer.role}`);
  }

  // ?preview shows the unpublished draft saved by the dashboard on this device.
  async function load() {
    try {
      const preview = new URLSearchParams(location.search).has('preview');
      let data = preview ? JSON.parse(localStorage.getItem('portfolioDraft')) : null;
      if (data) document.body.append(el('div', { class: 'preview-flag' }, 'Preview: not published yet'));
      else {
        const response = await fetch('content.json', { cache: 'no-cache', signal: AbortSignal.timeout(2500) });
        if (!response.ok) return null;
        data = await response.json();
      }
      apply(data);
      return data;
    } catch (error) {
      console.warn('Using the built-in content.', error.message);
      return null;
    }
  }

  return { load };
})();
