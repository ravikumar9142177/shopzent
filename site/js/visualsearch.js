// Fast visual search: Camera capture + Gallery upload, 9-zone colour + edge/pattern matching, cached signatures.
import { api } from './api.js';
import { media, decorate, productCard, wishlistIds } from './layout.js';
import { modal, esc } from './util.js';

const GRID = 3; // 3x3 spatial colour + pattern blocks
const SZ = 36;
const SIG_CACHE_KEY = 'sz_vs_sigs_v2';
let memCache = null;

function loadImg(src, anon = true, timeoutMs = 3500) {
  return new Promise((res, rej) => {
    const i = new Image();
    let done = false;
    const t = setTimeout(() => { if (!done) { done = true; rej(new Error('timeout')); } }, timeoutMs);
    if (anon) i.crossOrigin = 'anonymous';
    i.decoding = 'async';
    i.onload = () => { if (!done) { done = true; clearTimeout(t); res(i); } };
    i.onerror = () => { if (!done) { done = true; clearTimeout(t); rej(new Error('load')); } };
    i.src = src;
  });
}

// Extract compact visual signature: 3x3 spatial RGB (27 floats) + 3x3 edge/pattern energy (9 floats) + global saturation/luma (2 floats) = 38 values
function extractFeat(img) {
  const c = document.createElement('canvas');
  c.width = SZ; c.height = SZ;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, SZ, SZ);
  const d = ctx.getImageData(0, 0, SZ, SZ).data;
  const lum = new Float32Array(SZ * SZ);
  const out = [];
  const step = SZ / GRID;
  let satSum = 0, lumSum = 0;

  for (let y = 0; y < SZ; y++) {
    for (let x = 0; x < SZ; x++) {
      const k = (y * SZ + x) * 4;
      const r = d[k] / 255, g = d[k + 1] / 255, b = d[k + 2] / 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      lum[y * SZ + x] = 0.299 * r + 0.587 * g + 0.114 * b;
      satSum += mx > 0 ? (mx - mn) / mx : 0;
      lumSum += lum[y * SZ + x];
    }
  }

  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      let r = 0, g = 0, b = 0, edge = 0, n = 0;
      const y0 = Math.floor(gy * step), y1 = Math.floor((gy + 1) * step);
      const x0 = Math.floor(gx * step), x1 = Math.floor((gx + 1) * step);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const k = (y * SZ + x) * 4;
          r += d[k] / 255; g += d[k + 1] / 255; b += d[k + 2] / 255;
          if (x + 1 < SZ) edge += Math.abs(lum[y * SZ + x] - lum[y * SZ + x + 1]);
          if (y + 1 < SZ) edge += Math.abs(lum[y * SZ + x] - lum[(y + 1) * SZ + x]);
          n++;
        }
      }
      out.push(r / n, g / n, b / n, Math.min(1, (edge / n) * 2.2));
    }
  }
  out.push(satSum / (SZ * SZ), lumSum / (SZ * SZ));
  return out;
}

function featDist(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    // Give slightly more weight to center zone (zone index 4 -> indices 16..19) & pattern edges
    const w = (i >= 16 && i < 20) ? 1.6 : (i % 4 === 3 ? 1.15 : 1);
    s += diff * diff * w;
  }
  return s;
}

async function getCatalogSigs(onProgress) {
  if (memCache && memCache.length) return memCache;
  let stored = {};
  try { stored = JSON.parse(sessionStorage.getItem(SIG_CACHE_KEY) || '{}') || {}; } catch {}

  const ps = await api.select('products', {
    eq: { published: true, availability: 'in_stock' },
    order: { col: 'view_count', asc: false },
    limit: 180,
  });
  const list = ps.filter((p) => p.images && p.images[0]);
  const out = [];
  const need = [];
  for (const p of list) {
    const url = media(p.images[0]);
    if (stored[p.id] && stored[p.id].u === url && Array.isArray(stored[p.id].f)) {
      out.push({ p, f: stored[p.id].f });
    } else {
      need.push({ p, url });
    }
  }

  let done = out.length;
  const total = list.length;
  let idx = 0;
  const worker = async () => {
    while (idx < need.length) {
      const item = need[idx++];
      try {
        const f = extractFeat(await loadImg(item.url, true, 3000));
        out.push({ p: item.p, f });
        stored[item.p.id] = { u: item.url, f: f.map((v) => Math.round(v * 1000) / 1000) };
      } catch {}
      done++;
      if (onProgress && (done % 12 === 0 || done === total)) onProgress(done, total);
    }
  };
  if (need.length) {
    await Promise.all(Array.from({ length: 10 }, () => worker()));
    try { sessionStorage.setItem(SIG_CACHE_KEY, JSON.stringify(stored)); } catch {}
  }
  memCache = out;
  return out;
}

export function initCameraSearch() {
  document.querySelectorAll('form.search').forEach((f) => {
    let b = f.querySelector('.cam-btn');
    if (!b) {
      b = document.createElement('button');
      b.type = 'button';
      b.className = 'cam-btn';
      b.setAttribute('aria-label', 'Search with a photo');
      b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>';
      const sub = f.querySelector('button:not(.cam-btn)');
      if (sub) f.insertBefore(b, sub); else f.appendChild(b);
    }
    if (b.dataset.vsBound) return;
    b.dataset.vsBound = '1';
    b.addEventListener('click', openPicker);
  });
}

function openPicker() {
  const m = modal(`<div class="row between" style="margin-bottom:10px"><h3 style="margin:0">Photo se product dhoondhein</h3><button class="btn ghost sm" data-close aria-label="Close">✕</button></div>
    <p class="small muted" style="margin:0 0 14px">Camera se seedhe photo kheenchein ya mobile gallery se upload karein — colour, design aur pattern ke hisaab se milte-julte products dikhenge.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <button type="button" class="btn" id="vs-cam">📷 Camera se photo</button>
      <button type="button" class="btn sec" id="vs-gal">🖼️ Gallery se chunein</button>
    </div>
    <input type="file" id="vs-inp-cam" accept="image/*" capture="environment" hidden>
    <input type="file" id="vs-inp-gal" accept="image/*" hidden>`);
  const ic = m.querySelector('#vs-inp-cam');
  const ig = m.querySelector('#vs-inp-gal');
  m.querySelector('#vs-cam').onclick = () => ic.click();
  m.querySelector('#vs-gal').onclick = () => ig.click();
  const handle = (inp) => {
    const file = inp.files[0];
    inp.value = '';
    if (!file) return;
    m.querySelector('[data-close]')?.click();
    runVisualSearch(file);
  };
  ic.onchange = () => handle(ic);
  ig.onchange = () => handle(ig);
}

async function runVisualSearch(file) {
  if (!/^image\//.test(file.type) || file.size > 15 * 1024 * 1024) {
    modal('<h3>Photo sahi nahi hai</h3><p class="muted">Koi image file (15 MB tak) chunein.</p><button class="btn block" data-close>OK</button>');
    return;
  }
  const url = URL.createObjectURL(file);
  modal(`<div class="row between"><h3 style="margin:0">Photo se search</h3><button class="btn ghost sm" data-close aria-label="Close">✕</button></div>
    <div class="vs-q"><img src="${url}" alt="Your photo"><div><b>Milte-julte products</b><div class="small muted" id="vs-st">Fast scan chal raha hai…</div></div></div>
    <div class="grid" id="vs-res" style="margin-top:12px"></div>
    <p class="tiny muted" style="margin-top:10px">Colour, layout aur pattern ke hisaab se sabse milte-julte in-stock products dikh rahe hain (aapki photo phone se bahar nahi jaati).</p>`, { wide: true });
  try {
    const qf = extractFeat(await loadImg(url, false, 5000));
    const cat = await getCatalogSigs((done, tot) => {
      const st = document.getElementById('vs-st');
      if (st) st.textContent = `Products match ho rahe hain… (${done}/${tot})`;
    });
    const top = cat.map((c) => ({ p: c.p, d: featDist(qf, c.f) })).sort((a, b) => a.d - b.d).slice(0, 10);
    const st = document.getElementById('vs-st');
    if (!top.length) { if (st) st.textContent = 'Abhi koi matching in-stock product nahi mila.'; return; }
    const ps = top.map((t) => t.p);
    await decorate(ps);
    const w = await wishlistIds();
    if (st) st.textContent = `${ps.length} sabse milte-julte products`;
    const resEl = document.getElementById('vs-res');
    if (resEl) resEl.innerHTML = ps.map((p) => productCard(p, w)).join('');
  } catch (e) {
    const st = document.getElementById('vs-st');
    if (st) st.textContent = 'Search nahi ho paya, dobara try karein.';
  }
}
