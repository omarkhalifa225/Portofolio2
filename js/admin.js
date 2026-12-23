'use strict';
/* Dashboard: reads content.json from the repo and commits changes back through the GitHub API.
   Security comes from GitHub: without a token that can write to the repo, nothing can be saved. */

const $ = selector => document.querySelector(selector);
const TOKEN_KEY = 'portfolioAdmin';
let session;               // { repo, token, branch }
let content;               // the object being edited
let loadedSha;             // version of content.json we started from
let dirty = false;
const thumbs = new Map();  // new image paths, until GitHub Pages redeploys

/* ---------- What can be edited ---------- */
const f = (path, label, type = 'text', extra = {}) => ({ path, label, type, ...extra });
const headings = prefix => [f(`${prefix}.title`, 'عنوان القسم'), f(`${prefix}.subtitle`, 'العنوان الفرعي')];
const SECTIONS = [
  ['الاسم والصورة والمقدمة', [f('brandName', 'الاسم (في الأنيميشن والـ navbar)', 'text', { max: 22 }), f('fullName', 'الاسم الكامل'),
    f('photo', 'الصورة الشخصية', 'image'), f('status', 'الحالة'), f('roles', 'المسميات (كل واحد في سطر)', 'lines'), f('bio', 'النبذة', 'textarea')]],
  ['الأرقام', [f('stats', 'رقم', 'list', { fields: [f('value', 'الرقم'), f('label', 'الوصف')] })]],
  ['عني والمهارات', [...headings('about'), f('about.paragraphs', 'الفقرات (كل فقرة في سطر)', 'lines'), f('about.cardTitle', 'عنوان الكارت'), f('about.cardText', 'نص الكارت', 'textarea'),
    f('about.skills', 'مجموعة مهارات', 'list', { fields: [f('group', 'اسم المجموعة'), f('items', 'المهارات (كل واحدة في سطر)', 'lines')] })]],
  ['المشاريع', [...headings('projects'), f('projects.items', 'مشروع', 'list', { fields: [f('title', 'اسم المشروع'), f('image', 'صورة المشروع', 'image'),
    f('desc', 'الوصف', 'textarea'), f('tags', 'التقنيات (كل واحدة في سطر)', 'lines'), f('link', 'رابط الموقع', 'url')] })]],
  ['الشهادات', [...headings('certs'), f('certs.tracks', 'مسار', 'list', { fields: [f('name', 'اسم المسار'), f('items', 'الشهادات (كل واحدة في سطر)', 'lines'), f('pending', 'شهادة لسه شغال عليها (اختياري)')] })]],
  ['التواصل', [...headings('contact'), f('contact.heading', 'العنوان'), f('contact.text', 'النص', 'textarea'), f('contact.email', 'الإيميل'),
    f('contact.linkedin', 'رابط LinkedIn', 'url'), f('contact.github', 'رابط GitHub', 'url'), f('contact.whatsapp', 'رقم واتساب (بكود الدولة)')]],
  ['آخر الصفحة', [f('footer.name', 'الاسم'), f('footer.role', 'المسمى')]]
];

/* ---------- Helpers ---------- */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
function say(message, isError = false) {
  $('#message').textContent = message;
  $('#message').className = isError ? 'error' : '';
}
const parentOf = (object, path) => {
  const keys = path.split('.');
  const last = keys.pop();
  return [keys.reduce((o, k) => o[k], object), last];
};
const changed = () => { dirty = true; };

async function api(path, options = {}) {
  const response = await fetch(`https://api.github.com/repos/${session.repo}${path}`, {
    ...options,
    cache: 'no-store',
    headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${session.token}` }
  });
  if (!response.ok) {
    const error = new Error({
      401: 'الـ token غلط أو انتهت صلاحيته.',
      403: 'الـ token مالوش صلاحية. لازم Contents: Read and write.',
      404: 'مش لاقي المستودع أو الملف. راجع الاسم وصلاحية الـ token.',
      422: 'المستودع اتغير أثناء الحفظ. اعمل تحديث للصفحة وجرب تاني.'
    }[response.status] || `GitHub رجّع خطأ ${response.status}.`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

async function readContent(ref) {
  const file = await api(`/contents/content.json?ref=${encodeURIComponent(ref)}`);
  const bytes = Uint8Array.from(atob(file.content.replace(/\n/g, '')), c => c.charCodeAt(0));
  return { sha: file.sha, data: JSON.parse(new TextDecoder().decode(bytes)) };
}

/* ---------- Editor ---------- */
// Shrinks an uploaded picture so the site stays fast.
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = el('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const webp = canvas.toDataURL('image/webp', 0.82);
  return webp.startsWith('data:image/webp') ? webp : canvas.toDataURL('image/jpeg', 0.85);
}

let fieldId = 0;
function field(object, def) {
  const [owner, key] = parentOf(object, def.path);
  if (def.type === 'list') return list(owner, key, def);

  const id = `field${fieldId++}`;
  const wrap = el('div', { className: 'field' }, el('label', { className: 'form-label', htmlFor: id, textContent: def.label }));

  if (def.type === 'image') {
    const image = el('img', { className: 'thumb', alt: '', src: thumbs.get(owner[key]) || owner[key] || '' });
    const input = el('input', { id, type: 'file', accept: 'image/*', className: 'form-control' });
    input.onchange = async () => {
      if (!input.files[0]) return;
      try {
        owner[key] = image.src = await shrink(input.files[0]);
        changed();
      } catch { say('الملف ده مش صورة مدعومة.', true); }
    };
    wrap.append(image, input);
    return wrap;
  }

  const multi = def.type === 'textarea' || def.type === 'lines';
  const input = el(multi ? 'textarea' : 'input', { id, className: 'form-control', dir: 'auto' });
  if (multi) input.rows = 4; else input.type = def.type;
  if (def.max) input.maxLength = def.max;
  input.value = def.type === 'lines' ? (owner[key] || []).join('\n') : owner[key] || '';
  input.oninput = () => {
    owner[key] = def.type === 'lines' ? input.value.split('\n').map(s => s.trim()).filter(Boolean) : input.value;
    changed();
  };
  wrap.append(input);
  return wrap;
}

// Cards that can be added, removed and reordered.
function list(owner, key, def) {
  const box = el('div');
  const draw = () => {
    const items = owner[key];
    const button = (text, style, onclick, disabled = false) =>
      el('button', { type: 'button', className: `btn btn-sm btn-outline-${style}`, textContent: text, onclick, disabled });
    const move = (from, to) => { items.splice(to, 0, ...items.splice(from, 1)); changed(); draw(); };

    box.replaceChildren(...items.map((item, i) => el('div', { className: 'item' },
      el('div', { className: 'd-flex gap-2 align-items-center mb-2' },
        el('strong', { className: 'me-auto', textContent: `${def.label} ${i + 1}` }),
        button('↑', 'secondary', () => move(i, i - 1), i === 0),
        button('↓', 'secondary', () => move(i, i + 1), i === items.length - 1),
        button('حذف', 'danger', () => {
          if (confirm(`تحذف ${def.label} ${i + 1}؟`)) { items.splice(i, 1); changed(); draw(); }
        })),
      ...def.fields.map(child => field(item, child)))),
      button(`+ إضافة ${def.label}`, 'info', () => {
        items.push(Object.fromEntries(def.fields.map(c => [c.path, c.type === 'lines' ? [] : ''])));
        changed();
        draw();
      }));
    box.classList.add('mb-3');
  };
  draw();
  return box;
}

function render() {
  $('#editor').replaceChildren(...SECTIONS.map(([title, fields]) =>
    el('details', {}, el('summary', { textContent: title }), ...fields.map(def => field(content, def)))));
}

/* ---------- Publish: one commit with the new images and content.json ---------- */
async function publish() {
  const button = $('#publish');
  button.disabled = true;
  say('جاري النشر…');
  try {
    const { object: { sha: head } } = await api(`/git/ref/heads/${session.branch}`);
    const { tree: { sha: baseTree } } = await api(`/git/commits/${head}`);
    if ((await readContent(head)).sha !== loadedSha) {
      throw new Error('المحتوى اتعدل من مكان تاني. اعمل تحديث للصفحة قبل الحفظ.');
    }

    const next = structuredClone(content);
    const files = [];
    const slots = [[next, 'photo'], ...next.projects.items.map(p => [p, 'image'])];
    for (const [i, [owner, key]] of slots.entries()) {
      const match = /^data:image\/(\w+);base64,(.+)$/.exec(owner[key]);
      if (!match) continue;
      const path = `uploads/${Date.now()}-${i}.${match[1] === 'jpeg' ? 'jpg' : match[1]}`;
      const blob = await api('/git/blobs', { method: 'POST', body: JSON.stringify({ content: match[2], encoding: 'base64' }) });
      files.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
      thumbs.set(path, owner[key]);
      owner[key] = path;
    }
    files.push({ path: 'content.json', mode: '100644', type: 'blob', content: JSON.stringify(next, null, 2) });

    const tree = await api('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: baseTree, tree: files }) });
    const commit = await api('/git/commits', { method: 'POST', body: JSON.stringify({ message: 'Update portfolio content', tree: tree.sha, parents: [head] }) });
    await api(`/git/refs/heads/${session.branch}`, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha }) });

    content = next;
    loadedSha = (await readContent(commit.sha)).sha;
    dirty = false;
    render();
    say('اتنشر ✅ الموقع هيتحدث خلال دقيقة أو اتنين.');
  } catch (error) {
    say(error.message, true);
  } finally {
    button.disabled = false;
  }
}

/* ---------- Login ---------- */
async function start(repo, token, remember) {
  session = { repo: repo.trim(), token: token.trim() };
  say('جاري الدخول…');
  try {
    if (!/^[\w.-]+\/[\w.-]+$/.test(session.repo)) throw new Error('اكتب المستودع بالشكل user/repo');
    const info = await api('');
    if (!info.permissions?.push) throw new Error('الحساب ده مالوش صلاحية تعديل على المستودع.');
    session.branch = info.default_branch;
    ({ data: content, sha: loadedSha } = await readContent(session.branch));
    (remember ? localStorage : sessionStorage).setItem(TOKEN_KEY, JSON.stringify({ repo: session.repo, token: session.token, remember }));
    render();
    $('#login').hidden = true;
    $('#dashboard').hidden = false;
    $('#token').value = '';
    say('');
  } catch (error) {
    say(error.message, true);
  }
}

$('#login').addEventListener('submit', event => {
  event.preventDefault();
  start($('#repo').value, $('#token').value, $('#remember').checked);
});
$('#publish').addEventListener('click', publish);
$('#preview').addEventListener('click', () => {
  try {
    localStorage.setItem('portfolioDraft', JSON.stringify(content));
    window.open('index.html?preview', '_blank');
  } catch {
    say('الصور كبيرة على المعاينة. انشر على طول أو قلل عددها.', true);
  }
});
$('#logout').addEventListener('click', () => {
  if (dirty && !confirm('في تعديلات متحفظتش. تخرج؟')) return;
  dirty = false;
  [localStorage, sessionStorage].forEach(s => s.removeItem(TOKEN_KEY));
  localStorage.removeItem('portfolioDraft');
  location.reload();
});
window.addEventListener('beforeunload', event => { if (dirty) event.preventDefault(); });

const saved = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY) || 'null');
if (saved) start(saved.repo, saved.token, saved.remember);
