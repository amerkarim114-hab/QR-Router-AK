import { encodeQR } from './qr.js';

const $ = (s) => document.querySelector(s);
let lang = 'ar';
const LINKS_KEY = 'qrrouter.links.v1';

const I18N = {
  ar: {
    role: 'باني المشروع', tagline: 'أكواد ثابتة، وجهات متغيّرة', docs: 'التوثيق',
    eyebrow: 'مكتوب من الصفر، لا مكتبات',
    title: 'كود QR ثابت، وجهة تتغيّر في أي وقت',
    lede: 'مولّد QR كامل (Byte، إصدارات ١–١٠، أربعة مستويات تصحيح) ومعه إدارة روابط بمعرّف ثابت: اطبع الكود مرة، وغيّر وجهته بعدين.',
    tabGen: 'مولّد QR', tabLinks: 'الروابط الديناميكية',
    content: 'المحتوى أو الرابط', level: 'مستوى التصحيح', margin: 'الهامش (موديول)',
    dlPng: 'نزّل PNG', dlSvg: 'نزّل SVG', copyLink: 'انسخ المحتوى',
    verLabel: 'الإصدار', levelLabel: 'التصحيح', sizeLabel: 'المقاس', modulesLabel: 'موديول',
    note: 'كل الموديولات تُحسب في المتصفح: ترميز Byte، تصحيح خطأ Reed–Solomon على GF(256)، وثمانية أقنعة تُقيَّم بقواعد الجزاء القياسية لاختيار الأفضل.',
    newLink: 'رابط جديد', dest: 'الوجهة', desc: 'وصف قصير', add: 'أضف رابطًا',
    export: 'صدّر links.json', import: 'استورد', pickLink: 'اختر رابطًا لعرض كوده',
    slugLabel: 'المعرّف', copyUrl: 'انسخ رابط الكود',
    thId: 'المعرّف', thDest: 'الوجهة', thDesc: 'الوصف', thActions: 'أدوات',
    linksNote: 'الروابط محفوظة على جهازك، وتُقرأ أيضًا من ملف links.json على الاستضافة إن وُجد. زر «صدّر links.json» يجهّز الملف الذي ترفعه مع الموقع ليعمل الكود لأي شخص.',
    foot: 'مشروع من مشاريع Eng Amer Karim', hub: 'الموقع الرئيسي',
    open: 'افتح', del: 'حذف', copy: 'نسخ',
    tooLong: 'المحتوى أطول من سعة الإصدار ١٠ — قلّله.', empty: 'اكتب محتوى أولًا.',
    added: 'تمت الإضافة', exported: 'تم تصدير links.json', imported: 'تم الاستيراد',
    badFile: 'الملف غير صالح', copied: 'تم النسخ', noDest: 'اكتب وجهة صحيحة (تبدأ بـ http)'
  },
  en: {
    role: 'Project author', tagline: 'Fixed codes, changing destinations', docs: 'Docs',
    eyebrow: 'Written from scratch, no libraries',
    title: 'A fixed QR code, a destination you can change later',
    lede: 'A complete QR encoder (byte mode, versions 1–10, four correction levels) plus link management with a permanent ID: print the code once, repoint it any time.',
    tabGen: 'QR generator', tabLinks: 'Dynamic links',
    content: 'Content or URL', level: 'Correction level', margin: 'Quiet zone (modules)',
    dlPng: 'Download PNG', dlSvg: 'Download SVG', copyLink: 'Copy content',
    verLabel: 'Version', levelLabel: 'Level', sizeLabel: 'Size', modulesLabel: 'modules',
    note: 'Every module is computed in the browser: byte-mode encoding, Reed–Solomon error correction over GF(256), and eight masks scored with the standard penalty rules.',
    newLink: 'New link', dest: 'Destination', desc: 'Short description', add: 'Add link',
    export: 'Export links.json', import: 'Import', pickLink: 'Pick a link to see its code',
    slugLabel: 'ID', copyUrl: 'Copy code URL',
    thId: 'ID', thDest: 'Destination', thDesc: 'Description', thActions: 'Actions',
    linksNote: 'Links live on this device and are also read from links.json on the host when present. “Export links.json” prepares the file to upload next to the site so the code works for anyone.',
    foot: 'A project by Eng Amer Karim', hub: 'Main site',
    open: 'Open', del: 'Delete', copy: 'Copy',
    tooLong: 'Content exceeds version 10 capacity — shorten it.', empty: 'Type something first.',
    added: 'Added', exported: 'links.json exported', imported: 'Imported',
    badFile: 'Invalid file', copied: 'Copied', noDest: 'Enter a valid destination (starts with http)'
  }
};
const T = (k) => I18N[lang][k] || k;

/* ---------------- rendering ---------------- */
function svgFor(matrix, margin = 4, dark = '#0b0b0c', light = '#ffffff') {
  const n = matrix.length;
  const total = n + margin * 2;
  let rects = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) rects += `M${c + margin} ${r + margin}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" width="100%" height="100%">
    <rect width="${total}" height="${total}" fill="${light}"/>
    <path d="${rects}" fill="${dark}"/>
  </svg>`;
}

function canvasFor(matrix, margin = 4, scale = 10) {
  const n = matrix.length;
  const total = (n + margin * 2) * scale;
  const cv = document.createElement('canvas');
  cv.width = total;
  cv.height = total;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, total, total);
  ctx.fillStyle = '#0b0b0c';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
    }
  }
  return cv;
}

function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------------- generator ---------------- */
let current = null;

function generate() {
  const text = $('#in-text').value.trim();
  const level = $('#sel-level').value;
  const margin = Math.max(0, Math.min(10, Number($('#in-margin').value) || 0));
  if (!text) {
    $('#gen-info').textContent = T('empty');
    return;
  }
  let out;
  try {
    out = encodeQR(text, level);
  } catch (e) {
    $('#gen-info').textContent = T('tooLong');
    return;
  }
  current = { ...out, margin, text };
  $('#gen-preview').innerHTML = svgFor(out.matrix, margin);
  $('#gen-ver').textContent = out.version;
  $('#gen-size').textContent = out.size + '×' + out.size;
  $('#gen-modules').textContent = out.size * out.size;
  $('#gen-info').textContent = `${text.length} ${lang === 'ar' ? 'حرفًا' : 'chars'} · ${out.size}×${out.size} · ${level}`;
}

/* ---------------- links ---------------- */
function loadLinks() {
  try { return JSON.parse(localStorage.getItem(LINKS_KEY) || '[]'); } catch (e) { return []; }
}
function saveLinks(list) { localStorage.setItem(LINKS_KEY, JSON.stringify(list)); }

function slug() {
  const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return s;
}

function codeUrl(id) {
  const base = location.origin + location.pathname;
  return `${base}#/r/${id}`;
}

function renderLinks() {
  const list = loadLinks();
  const body = $('#links-body');
  if (!list.length) {
    body.innerHTML = `<tr><td colspan="4" class="muted">${lang === 'ar' ? 'لا روابط بعد' : 'No links yet'}</td></tr>`;
    return;
  }
  body.innerHTML = list.map((l) => `
    <tr>
      <td><code>${l.id}</code></td>
      <td style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${l.dest}</td>
      <td>${l.desc || '—'}</td>
      <td class="row-btns">
        <button class="mini" data-act="show" data-id="${l.id}">${T('open')}</button>
        <button class="mini" data-act="copy" data-id="${l.id}">${T('copy')}</button>
        <button class="mini" data-act="del" data-id="${l.id}">${T('del')}</button>
      </td>
    </tr>`).join('');
  body.querySelectorAll('button[data-act]').forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.id;
      if (b.dataset.act === 'del') {
        saveLinks(loadLinks().filter((x) => x.id !== id));
        renderLinks();
        return;
      }
      if (b.dataset.act === 'copy') {
        navigator.clipboard?.writeText(codeUrl(id));
        $('#links-info').textContent = T('copied');
        return;
      }
      showSlug(id);
    };
  });
}

let slugCurrent = null;
function showSlug(id) {
  const link = loadLinks().find((x) => x.id === id);
  if (!link) return;
  const url = codeUrl(id);
  const out = encodeQR(url, 'M');
  slugCurrent = { out, url };
  $('#slug-preview').innerHTML = svgFor(out.matrix, 4);
  $('#slug-id').textContent = id;
}

function addLink() {
  const dest = $('#in-dest').value.trim();
  if (!/^https?:\/\//i.test(dest)) {
    $('#links-info').textContent = T('noDest');
    return;
  }
  const list = loadLinks();
  const id = slug();
  list.push({ id, dest, desc: $('#in-desc').value.trim(), created: Date.now() });
  saveLinks(list);
  $('#in-dest').value = '';
  $('#in-desc').value = '';
  $('#links-info').textContent = T('added');
  renderLinks();
  showSlug(id);
}

function exportLinks() {
  const data = {};
  for (const l of loadLinks()) data[l.id] = { url: l.dest, desc: l.desc || '' };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), 'links.json');
  $('#links-info').textContent = T('exported');
}

async function importLinks(file) {
  try {
    const text = await file.text();
    const data = JSON.parse(text);
    const list = loadLinks();
    for (const [id, v] of Object.entries(data)) {
      const dest = typeof v === 'string' ? v : v.url;
      if (!dest) continue;
      if (!list.some((l) => l.id === id)) list.push({ id, dest, desc: (v && v.desc) || '', created: Date.now() });
    }
    saveLinks(list);
    renderLinks();
    $('#links-info').textContent = T('imported');
  } catch (e) {
    $('#links-info').textContent = T('badFile');
  }
}

/* ---------------- router mode ---------------- */
async function routeIfNeeded() {
  const m = location.hash.match(/^#\/r\/([a-z0-9]+)$/i);
  if (!m) return false;
  const id = m[1];
  let dest = loadLinks().find((l) => l.id === id)?.dest;
  if (!dest) {
    try {
      const res = await fetch('links.json', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        const v = data[id];
        dest = typeof v === 'string' ? v : v?.url;
      }
    } catch (e) { /* no links.json next to the site */ }
  }
  if (dest) {
    document.body.innerHTML = `<div style="font-family:Tajawal,sans-serif;display:grid;place-items:center;height:100vh;text-align:center;color:#f3f1fa;background:#0b0b0c">
      <div><p style="opacity:.7;margin:0 0 8px">${lang === 'ar' ? 'جارٍ التحويل' : 'Redirecting'}</p>
      <a href="${dest}" style="color:#c8f751">${dest}</a></div></div>`;
    location.replace(dest);
  } else {
    document.body.innerHTML = `<div style="font-family:Tajawal,sans-serif;display:grid;place-items:center;height:100vh;text-align:center;color:#f3f1fa;background:#0b0b0c">
      <div><h1 style="font-size:1.2rem">${lang === 'ar' ? 'هذا المعرّف غير موجود' : 'This ID is not defined'}</h1>
      <p style="opacity:.6">${id}</p><a href="index.html" style="color:#c8f751">${lang === 'ar' ? 'رجوع' : 'Back'}</a></div></div>`;
  }
  return true;
}

/* ---------------- ui ---------------- */
function applyLang(next) {
  lang = next;
  document.documentElement.lang = next;
  document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const v = I18N[lang][el.dataset.i18n];
    if (typeof v === 'string') el.textContent = v;
  });
  $('#btn-lang').textContent = next === 'ar' ? 'EN' : 'ع';
  document.title = next === 'ar' ? 'QR Router AK — Eng Amer Karim | أكواد QR وروابط ديناميكية'
                                 : 'QR Router AK — Eng Amer Karim | QR codes and dynamic links';
  generate();
  renderLinks();
}

function init() {
  applyLang('ar');
  $('#btn-lang').onclick = () => applyLang(lang === 'ar' ? 'en' : 'ar');
  $('#btn-theme').onclick = () => {
    document.body.dataset.theme = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
    $('#btn-theme').textContent = document.body.dataset.theme === 'dark' ? '☾' : '☀';
  };
  document.querySelectorAll('.tab').forEach((t) => {
    t.onclick = () => {
      document.querySelectorAll('.tab').forEach((x) => x.classList.remove('active'));
      document.querySelectorAll('.pane').forEach((x) => x.classList.remove('active'));
      t.classList.add('active');
      $('#pane-' + t.dataset.pane).classList.add('active');
    };
  });
  ['#in-text', '#sel-level', '#in-margin'].forEach((s) => {
    $(s).addEventListener('input', generate);
    $(s).addEventListener('change', generate);
  });
  $('#btn-png').onclick = () => {
    if (!current) return;
    canvasFor(current.matrix, current.margin, 12).toBlob((b) => downloadBlob(b, 'qr-router.png'));
  };
  $('#btn-svg').onclick = () => {
    if (!current) return;
    downloadBlob(new Blob([svgFor(current.matrix, current.margin)], { type: 'image/svg+xml' }), 'qr-router.svg');
  };
  $('#btn-copy').onclick = () => {
    navigator.clipboard?.writeText($('#in-text').value);
    $('#gen-info').textContent = T('copied');
  };
  $('#btn-add').onclick = addLink;
  $('#btn-export').onclick = exportLinks;
  $('#in-import').onchange = (e) => e.target.files?.[0] && importLinks(e.target.files[0]);
  $('#btn-slug-png').onclick = () => {
    if (!slugCurrent) return;
    canvasFor(slugCurrent.out.matrix, 4, 12).toBlob((b) => downloadBlob(b, 'qr-link.png'));
  };
  $('#btn-slug-copy').onclick = () => {
    if (!slugCurrent) return;
    navigator.clipboard?.writeText(slugCurrent.url);
    $('#links-info').textContent = T('copied');
  };

  // hero preview: a code for the site itself
  const hero = encodeQR('https://eng-amer-karim.vercel.app/', 'M');
  $('#hero-preview').innerHTML = svgFor(hero.matrix, 4);
  $('#hero-ver').textContent = hero.version;

  routeIfNeeded().then((routed) => {
    if (routed) return;
    generate();
    renderLinks();
  });
}

init();
