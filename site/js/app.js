// Entry point for every public page: preserve existing behavior and apply Shopzent improvements.
import { chrome, decorate, productCard, wishlistIds, media, categories } from './layout.js';
import * as C from './pages/catalog.js';
import * as A from './pages/account.js';
import * as G from './pages/game.js';
import * as GH from './pages/games.js';
import { api, DEMO } from './api.js';
import { watchForms, waLink, esc } from './util.js';
import { smartRankedProducts, rememberDisplayed, rotateAvailableProducts } from './smart-search.js';

const PAGES = {
  home: C.home, products: () => C.listing('products'), trending: () => C.listing('trending'), deals: () => C.listing('deals'), featured: () => C.listing('featured'),
  product: C.product, categories: C.categoriesPage, brands: C.brandsPage, apps: () => C.appsPage(false), apk: () => C.appsPage(true), app: C.appDetail,
  videos: () => C.videosPage('tutorial'), 'promo-videos': () => C.videosPage('promo'), ads: C.adsPage, offers: C.offersPage, about: C.aboutPage, contact: C.contactPage,
  login: A.login, register: A.register, forgot: A.forgot, reset: A.reset, dashboard: A.dashboard, profile: A.profilePage, wishlist: A.wishlistPage, cart: A.cartPage, checkout: A.checkout,
  payment: A.payment, 'payment-submit': A.paymentSubmit, orders: A.orders, order: A.orderDetail, wallet: A.walletPage, returns: A.returnsPage,
  game: G.gamePage, games: GH.gamesHub, play: GH.arcadePage,
};

async function enhanceCategoryPhotos() {
  try {
    const cats = await categories();
    if (!Array.isArray(cats)) return;
    const bySlug = new Map(cats.map((c) => [c.slug, c]));
    document.querySelectorAll('a[href*="category="]').forEach((a) => {
      let slug = '';
      try { slug = new URL(a.href, location.href).searchParams.get('category') || ''; } catch {}
      const cat = bySlug.get(slug);
      if (!cat) return;
      const icon = a.querySelector('.ic');
      if (!icon) return;
      const src = media(cat.banner_url || cat.image_url || cat.icon) || '';
      if (!src || /^data:text|javascript:/i.test(src)) return;
      icon.innerHTML = `<img src="${esc(src)}" alt="${esc(cat.name)}" loading="lazy" decoding="async">`;
      icon.setAttribute('aria-label', cat.name);
      icon.classList.add('has-photo');
    });
  } catch (e) { console.warn('Category photos unavailable', e); }
}

function geoAsk(vid) {
  try {
    if (!navigator.geolocation) return;
    const day = new Date().toISOString().slice(0, 10);
    if (localStorage.getItem('sz_geo_day') === day || localStorage.getItem('sz_geo_deny') === day) return;
    setTimeout(async () => {
      try {
        const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: false, timeout: 20000, maximumAge: 86400000 }));
        const u = 'https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + pos.coords.latitude.toFixed(2) + '&longitude=' + pos.coords.longitude.toFixed(2) + '&localityLanguage=en';
        const j = await (await fetch(u)).json();
        const adm = (j.localityInfo && j.localityInfo.administrative) || [];
        const dist = (adm.find((a) => a.adminLevel === 5 && /district/i.test(a.name)) || adm.find((a) => a.adminLevel === 5) || {}).name || j.city || '';
        const vill = j.locality || j.city || '';
        if (j.principalSubdivision) await api.rpc('track_visit_geo', { p_vid: vid, p_state: j.principalSubdivision, p_district: dist, p_village: vill });
        localStorage.setItem('sz_geo_day', day);
      } catch (e) { try { if (e && e.code === 1) localStorage.setItem('sz_geo_deny', new Date().toISOString().slice(0, 10)); } catch {} }
    }, 3000);
  } catch {}
}

async function applySmartCatalog(page) {
  const params = new URLSearchParams(location.search);
  const q = (params.get('q') || '').trim().slice(0, 80);
  if (page === 'products' && q) {
    try {
      const all = await smartRankedProducts(q);
      const box = document.getElementById('list');
      if (box) {
        await decorate(all);
        const wish = await wishlistIds();
        box.innerHTML = all.length ? all.slice(0, 24).map((p) => productCard(p, wish)).join('') : '<div class="empty" style="grid-column:1/-1"><p>No exact match found.</p><a class="btn sec" href="products.html">Browse all available products</a></div>';
        const count = document.getElementById('count');
        if (count) count.textContent = `${all.length} product${all.length === 1 ? '' : 's'}`;
        rememberDisplayed('search:' + q, all.slice(0, 24));
      }
    } catch (e) { console.warn('smart search ranking unavailable', e); }
  }
  if (['home', 'categories', 'trending', 'deals', 'featured', 'products'].includes(page)) {
    try {
      const all = await api.select('products', { eq: { published: true }, limit: 500 });
      const key = page + ':' + (params.get('category') || 'all');
      rememberDisplayed(key, rotateAvailableProducts(all, key).slice(0, 24));
    } catch (e) { console.warn('catalog rotation unavailable', e); }
  }
  await enhanceCategoryPhotos();
}

(async () => {
  const page = document.body.dataset.page;
  const statusP = DEMO ? Promise.resolve(null) : api.rpc('public_site_status').catch(() => null);
  try { await chrome(); } catch (e) { console.error(e); }
  try { (await import('./helper.js')).mountHelper(); } catch (e) { console.error(e); }
  watchForms();
  const st = await statusP;
  if (st && st.published === false) {
    const me = await api.auth.profile().catch(() => null);
    if (me && ['admin', 'super_admin'].includes(me.role)) document.body.insertAdjacentHTML('afterbegin', '<div style="background:#dc2626;color:#fff;text-align:center;padding:8px;font-weight:600;position:relative;z-index:9999">Preview: website is unpublished.</div>');
    else {
      const wa = window.SHOPZENT_CONFIG?.WHATSAPP_FALLBACK || '9942598154';
      document.title = 'SHOPZENT — Back soon'; document.body.innerHTML = `<main id="main" style="min-height:100vh;display:grid;place-items:center;padding:20px;background:#0E0818"><div style="max-width:440px;background:#1B1230;color:#fff;text-align:center;border-radius:28px;padding:28px 22px"><div style="font-size:3rem">🛠️</div><h1>Website abhi thodi der ke liye band hai</h1><p>Jaldi wapas aayenge 🙏</p><a class="btn" href="${waLink(wa, 'Hi SHOPZENT')}" target="_blank" rel="noopener">WhatsApp support</a></div></main>`; return;
    }
  }
  try {
    if (!DEMO) {
      let vid = localStorage.getItem('sz_vid');
      if (!vid) { vid = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2); localStorage.setItem('sz_vid', vid); }
      geoAsk(vid);
    }
  } catch {}
  try {
    if (page && page.startsWith('legal-')) await C.legalPage(page.slice(6));
    else if (PAGES[page]) await PAGES[page]();
    await applySmartCatalog(page);
  } catch (e) {
    if (e && e.message === 'redirect') return;
    console.error(e);
  }
})();
