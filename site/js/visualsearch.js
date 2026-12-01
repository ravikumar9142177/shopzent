// Storefront smart-search helpers. The catalog is fetched once per page and ranked
// locally, so short misspellings and Hindi/English terms don't become blank results.
import { api } from './api.js';
import { esc } from './util.js';
import { productCard, decorate, wishlistIds, media } from './layout.js';

const WORDS = new Map([
  ['shi','shirt'],['shert','shirt'],['sirt','shirt'],['shrit','shirt'],['shirts','shirt'],
  ['tshirt','t-shirt'],['tshirts','t-shirt'],['tee','t-shirt'],['tees','t-shirt'],['t shirt','t-shirt'],
  ['kurti','kurta'],['kurtas','kurta'],['जूता','shoes'],['जूते','shoes'],['जूती','shoes'],
  ['घड़ी','watch'],['घड़़ी','watch'],['कुर्ता','kurta'],['कुर्ती','kurta'],['शर्ट','shirt'],['जूते','shoes']
]);
export const normalizeSearchText = (value) => {
  const s = String(value || '').toLowerCase().normalize('NFKC').replace(/[‐‑‒–—]/g, '-').replace(/[^a-z0-9\u0900-\u097f\s_-]/g, ' ').replace(/\s+/g, ' ').trim();
  return WORDS.get(s) || s;
};

export function levenshtein(a, b) {
  const x = normalizeSearchText(a), y = normalizeSearchText(b);
  if (!x || !y) return Math.max(x.length, y.length);
  let prev = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const row = [i];
    for (let j = 1; j <= y.length; j++) row[j] = Math.min(row[j - 1] + 1, prev[j] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    prev = row;
  }
  return prev[y.length];
}

export function scoreProduct(query, p) {
  const q = normalizeSearchText(query);
  if (!q) return 0;
  const fields = [p.name, p.description, p._brand, p._cat?.name, ...(Array.isArray(p.search_aliases) ? p.search_aliases : [])].map(normalizeSearchText).filter(Boolean);
  const title = normalizeSearchText(p.name);
  if (title === q) return 10000;
  if (title.startsWith(q)) return 8000;
  if (title.includes(q)) return 7000;
  let best = 0;
  for (const field of fields) {
    if (field === q) best = Math.max(best, 6500);
    if (field.includes(q)) best = Math.max(best, 5500);
    for (const token of field.split(/\s+/)) {
      if (Math.min(token.length, q.length) < 3) continue;
      const d = levenshtein(q, token), ratio = 1 - d / Math.max(q.length, token.length);
      if (ratio >= 0.6 && d <= Math.max(2, Math.floor(q.length * 0.4))) best = Math.max(best, 4000 + Math.round(ratio * 1000));
    }
  }
  return best;
}

let catalogPromise;
async function catalog() {
  if (!catalogPromise) catalogPromise = api.select('products', { eq: { published: true }, order: { col: 'created_at', asc: false }, limit: 500 }).then((rows) => rows || []).catch(() => []);
  return catalogPromise;
}

const searchUrl = (p) => `products.html?q=${encodeURIComponent(p.name || '')}`;
function attachSuggestions(form) {
  const input = form.querySelector('input[name="q"]');
  if (!input || input.dataset.smartSearch) return;
  input.dataset.smartSearch = '1';
  const box = document.createElement('div'); box.className = 'sz-search-suggestions'; box.hidden = true;
  form.insertAdjacentElement('afterend', box);
  let timer;
  const paint = async () => {
    const q = input.value.trim();
    if (q.length < 2) { box.hidden = true; return; }
    const rows = await catalog();
    const ranked = rows.map((p) => ({ p, score: scoreProduct(q, p) })).filter((x) => x.score > 0 && x.p.availability !== 'out_of_stock' && x.p.availability !== 'discontinued').sort((a,b) => b.score-a.score).slice(0,5);
    if (!ranked.length) { box.innerHTML = `<div class="sz-search-empty">No exact match — try another spelling or browse <a href="products.html">all available products</a>.</div>`; box.hidden = false; return; }
    await decorate(ranked.map((x) => x.p));
    box.innerHTML = `<div class="sz-search-suggestion-grid">${ranked.map(({p}) => `<a class="sz-search-suggestion" href="${searchUrl(p)}"><img src="${esc(media((p.images||[])[0]) || 'assets/img/placeholder.svg')}" alt="" loading="lazy"><span>${esc(p.name)}</span><b>${p.price == null ? '' : `₹${Number(p.price).toLocaleString('en-IN')}`}</b></a>`).join('')}</div>`;
    box.hidden = false;
  };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(paint, 140); });
  input.addEventListener('focus', () => { if (input.value.trim().length > 1) paint(); });
  document.addEventListener('click', (e) => { if (!form.contains(e.target) && !box.contains(e.target)) box.hidden = true; });
  form.addEventListener('submit', async (e) => {
    const q = input.value.trim(); if (!q) return;
    e.preventDefault();
    const rows = await catalog();
    const ranked = rows.map((p) => ({ p, score: scoreProduct(q, p) })).filter((x) => x.score > 0 && x.p.availability !== 'out_of_stock' && x.p.availability !== 'discontinued').sort((a,b) => b.score-a.score);
    const exact = ranked.find((x) => x.score >= 6500);
    const term = exact ? exact.p.name : normalizeSearchText(q);
    location.href = `products.html?q=${encodeURIComponent(term)}`;
  });
}
export function initSmartSearch() { document.querySelectorAll('form.search').forEach(attachSuggestions); }

export async function smartRankedProducts(query, all) {
  const rows = (all || await catalog()).filter((p) => p.published !== false && p.availability !== 'out_of_stock' && p.availability !== 'discontinued');
  const ranked = rows.map((p) => ({ p, score: scoreProduct(query,p) })).filter((x) => x.score > 0).sort((a,b) => b.score-a.score);
  if (ranked.length) return ranked.map((x) => x.p);
  // When there is no textual match, show available same-category products if the query resembles a category.
  const q = normalizeSearchText(query);
  return rows.filter((p) => normalizeSearchText(p._cat?.name || '').includes(q) || normalizeSearchText(p._cat?.slug || '').includes(q));
}

// Camera/gallery visual search, processed locally; user photos are never uploaded.
const N = 6, HB = 18;
function feat(img) {
  const c = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d', { willReadFrequently: true });
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, s = Math.min(w, h) * 0.9, sx = (w - s) / 2, sy = (h - s) / 2;
  x.fillStyle = '#fff'; x.fillRect(0, 0, 48, 48); x.drawImage(img, sx, sy, s, s, 0, 0, 48, 48);
  const d = x.getImageData(0, 0, 48, 48).data, g = new Float32Array(N * N * 3), cnt = new Float32Array(N * N), hue = new Float32Array(HB);
  for (let py = 0; py < 48; py++) for (let px = 0; px < 48; px++) {
    const i = (py * 48 + px) * 4, r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, cell = Math.floor(py / 8) * N + Math.floor(px / 8);
    g[cell * 3] += r; g[cell * 3 + 1] += gg; g[cell * 3 + 2] += b; cnt[cell]++;
    const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), dl = mx - mn;
    if (dl > 0.12 && mx > 0.15) { let hh = mx === r ? ((gg - b) / dl) % 6 : mx === gg ? (b - r) / dl + 2 : (r - gg) / dl + 4; hh = (hh * 60 + 360) % 360; hue[Math.floor(hh / (360 / HB)) % HB] += dl * (1.4 - Math.max(Math.abs(px - 24) / 24, Math.abs(py - 24) / 24)); }
  }
  for (let k = 0; k < N * N; k++) for (let j = 0; j < 3; j++) g[k * 3 + j] /= cnt[k] || 1;
  const hs = hue.reduce((a,b)=>a+b,0) || 1; for (let k=0;k<HB;k++) hue[k] /= hs;
  return { g, hue };
}
const dist = (a,b) => { let d1=0,d2=0; for(let k=0;k<a.g.length;k++) d1+=(a.g[k]-b.g[k])**2; for(let k=0;k<HB;k++) d2+=Math.abs(a.hue[k]-b.hue[k]); return Math.sqrt(d1/a.g.length)+d2*.35; };
const load = (src,cors=false) => new Promise((res,rej)=>{ const i=new Image(); if(cors)i.crossOrigin='anonymous'; i.onload=()=>res(i); i.onerror=rej; i.src=src; });
let imageCatalogPromise;
async function imageCatalog() {
  if (!imageCatalogPromise) imageCatalogPromise = catalog().then(async (rows) => {
    const list = rows.filter((p) => p.availability !== 'out_of_stock' && p.availability !== 'discontinued').slice(0,160), out=[];
    for(let i=0;i<list.length;i+=6) await Promise.all(list.slice(i,i+6).map(async p=>{const u=media((p.images||[])[0]); if(!u)return; try{out.push({p,f:feat(await load(u,true))});}catch{}}));
    return out;
  }).catch(()=>[]);
  return imageCatalogPromise;
}
export function initCameraSearch() {
  initSmartSearch();
  document.querySelectorAll('form.search').forEach((f) => {
    let b = f.querySelector('.cam-btn');
    if (!b) { b=document.createElement('button'); b.type='button'; b.className='cam-btn'; b.setAttribute('aria-label','Search with a camera or photo'); b.title='Search with camera or gallery'; b.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>'; f.appendChild(b); }
    let inp=f.querySelector('input[type=file]'); if(!inp){ inp=document.createElement('input'); inp.type='file'; inp.accept='image/*'; inp.setAttribute('capture','environment'); inp.hidden=true; f.appendChild(inp); }
    if(b.dataset.cameraBound)return; b.dataset.cameraBound='1'; b.addEventListener('click',()=>inp.click());
    inp.addEventListener('change',()=>{const file=inp.files?.[0];inp.value='';if(file)runPhotoSearch(file);});
  });
}
async function runPhotoSearch(file) {
  if(!/^image\//.test(file.type)||file.size>15*1024*1024){return;}
  const url=URL.createObjectURL(file);
  const m=(await import('./util.js')).modal(`<div class="row between"><h3 style="margin:0">Search by photo</h3><button class="btn ghost sm" data-close>✕</button></div><div class="vs-q"><img src="${url}" alt="Selected photo"><div><b>Similar available products</b><div class="small muted" id="vs-st">Searching on this device…</div></div></div><div class="grid" id="vs-res" style="margin-top:12px"></div><p class="tiny muted">Photo stays on this device. Choose camera or a gallery image from the picker.</p>`,{wide:true});
  try { const q=feat(await load(url)); const cat=await imageCatalog(); const top=cat.map(c=>({p:c.p,d:dist(q,c.f)})).sort((a,b)=>a.d-b.d).slice(0,8); const st=m.el.querySelector('#vs-st'); if(!top.length){st.textContent='No catalog photos are available yet.';return;} const ps=top.map(x=>x.p); await decorate(ps); const w=await wishlistIds(); st.textContent=`${ps.length} visual matches`; m.el.querySelector('#vs-res').innerHTML=ps.map(p=>productCard(p,w)).join(''); }
  catch { const st=m.el.querySelector('#vs-st'); if(st)st.textContent='Could not compare this photo. Try another image.'; }
  finally { URL.revokeObjectURL(url); }
}
