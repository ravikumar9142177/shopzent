// Smart Search: typo-tolerant, Hindi/Hinglish/English synonyms, live product & category suggestions.
import { api } from './api.js';
import { esc, inr } from './util.js';
import { media, categories, decorate } from './layout.js';

const DEVANAGARI_MAP = {
  'शर्ट': 'shirt', 'कमीज': 'shirt', 'कमीज़': 'shirt', 'टीशर्ट': 'tshirt', 'टी-शर्ट': 'tshirt',
  'कुर्ता': 'kurta', 'कुर्ती': 'kurti', 'जींस': 'jeans', 'पैंट': 'pants', 'ट्राउजर': 'trousers',
  'जूता': 'shoes', 'जूते': 'shoes', 'चप्पल': 'slippers', 'सैंडल': 'sandals', 'स्नीकर': 'sneakers',
  'घड़ी': 'watch', 'घडी': 'watch', 'स्मार्टवॉच': 'smartwatch',
  'साड़ी': 'saree', 'साडी': 'saree', 'सूट': 'suit', 'लहंगा': 'lehenga', 'दुपट्टा': 'dupatta', 'ड्रेस': 'dress', 'टॉप': 'top',
  'कपड़े': 'fashion', 'कपडे': 'fashion', 'कपड़ा': 'fashion', 'फैशन': 'fashion',
  'लड़का': 'boys', 'लडका': 'boys', 'लड़कों': 'boys', 'मेंस': 'mens',
  'लड़की': 'ladies', 'लडकी': 'ladies', 'महिला': 'ladies', 'लेडीज': 'ladies', 'वुमन': 'women',
  'मोबाइल': 'mobile', 'फ़ोन': 'phone', 'फोन': 'phone', 'चार्जर': 'charger', 'ईयरबड्स': 'earbuds',
  'हेडफोन': 'headphones', 'ईयरफोन': 'earphones', 'स्पीकर': 'speaker', 'इलेक्ट्रॉनिक्स': 'electronics',
  'सजावट': 'decor', 'पार्टी': 'party', 'गुब्बारे': 'balloon', 'लाइट': 'light', 'झालर': 'lights', 'दिया': 'diya',
  'ब्यूटी': 'beauty', 'क्रीम': 'cream', 'लिपस्टिक': 'lipstick', 'मेकअप': 'makeup', 'परफ्यूम': 'perfume', 'फेस': 'face',
  'बैग': 'bag', 'बटुआ': 'wallet', 'पर्स': 'purse', 'बेल्ट': 'belt', 'चश्मा': 'sunglasses',
  'किचन': 'kitchen', 'घर': 'home', 'बोतल': 'bottle', 'खिलौना': 'toys', 'खिलौने': 'toys', 'गिफ्ट': 'gift',
  'जैकेट': 'jacket', 'हुडी': 'hoodie', 'स्वेटर': 'sweater', 'शॉर्ट्स': 'shorts', 'लोअर': 'lower', 'ट्रैकपैंट': 'trackpant',
};

export const SEARCH_ALIASES = {
  shirt: ['shirts', 'tshirt', 't-shirt', 'tshirts', 'tee', 'tees', 'polo', 'top', 'shert', 'sirt', 'kameez', 'kurta', 'boys', 'fashion'],
  tshirt: ['t-shirt', 't-shirts', 'tshirts', 'shirt', 'shirts', 'tee', 'tees', 'polo', 'tsirt', 'tshert', 'top'],
  kurta: ['kurtas', 'kurti', 'kurtis', 'ethnic', 'shirt', 'suit', 'kurtha'],
  kurti: ['kurta', 'kurtas', 'kurtis', 'ethnic', 'ladies', 'suit', 'top', 'dress'],
  jeans: ['jean', 'denim', 'trousers', 'pants', 'pant', 'jins', 'lower', 'bottom', 'jogger'],
  pants: ['pant', 'trousers', 'jeans', 'lower', 'trackpant', 'jogger', 'chinos'],
  shoes: ['shoe', 'footwear', 'sneakers', 'sneaker', 'juta', 'joota', 'joote', 'jute', 'shose', 'shooes', 'boots', 'loafers', 'sandals', 'slippers', 'chappal'],
  juta: ['shoes', 'shoe', 'footwear', 'sneakers', 'slippers', 'sandals', 'chappal'],
  joota: ['shoes', 'shoe', 'footwear', 'sneakers'],
  chappal: ['slippers', 'sandals', 'footwear', 'shoes'],
  watch: ['watches', 'smartwatch', 'ghadi', 'ghari', 'wacht', 'wach', 'timepiece', 'band'],
  ghadi: ['watch', 'watches', 'smartwatch'],
  saree: ['sari', 'ladies', 'ethnic', 'dress', 'suit', 'lehenga'],
  suit: ['kurti', 'kurta', 'salwar', 'ethnic', 'ladies', 'dress'],
  dress: ['frock', 'gown', 'kurti', 'top', 'ladies', 'women', 'fashion'],
  boys: ['boy', 'men', 'mens', 'male', 'ladka', 'ladke', 'shirt', 'tshirt', 'jeans', 'fashion'],
  ladka: ['boys', 'boy', 'men', 'mens', 'fashion'],
  ladies: ['lady', 'women', 'woman', 'girls', 'girl', 'female', 'ladki', 'mahila', 'kurti', 'saree', 'dress', 'fashion'],
  ladki: ['ladies', 'women', 'girls', 'girl', 'fashion'],
  mahila: ['ladies', 'women', 'saree', 'kurti', 'fashion'],
  kapde: ['fashion', 'shirt', 'tshirt', 'kurta', 'kurti', 'jeans', 'dress', 'boys', 'ladies'],
  mobile: ['phone', 'smartphone', 'mobiles', 'charger', 'cable', 'cover', 'electronics'],
  phone: ['mobile', 'smartphone', 'mobiles', 'charger', 'earbuds', 'electronics'],
  charger: ['chajar', 'adapter', 'cable', 'usb', 'mobile', 'electronics'],
  earbuds: ['earbud', 'earphones', 'earphone', 'headphones', 'headphone', 'tws', 'bluetooth', 'neckband', 'audio'],
  earphones: ['earphone', 'earbuds', 'headphones', 'neckband', 'bluetooth', 'audio'],
  headphones: ['headphone', 'earphones', 'earbuds', 'audio', 'bluetooth'],
  electronics: ['electronic', 'mobile', 'charger', 'earbuds', 'earphones', 'speaker', 'watch', 'smartwatch', 'gadget', 'led', 'light'],
  decor: ['decoration', 'sajawat', 'party', 'home', 'lights', 'balloon', 'banner', 'diya', 'gift'],
  sajawat: ['decor', 'decoration', 'party', 'home', 'lights'],
  party: ['decor', 'decoration', 'balloon', 'balloons', 'birthday', 'lights', 'gift'],
  beauty: ['makeup', 'cream', 'lipstick', 'kajal', 'serum', 'facewash', 'skincare', 'perfume', 'cosmetics', 'hair'],
  makeup: ['beauty', 'lipstick', 'cream', 'cosmetics', 'skincare'],
  bag: ['bags', 'backpack', 'purse', 'handbag', 'wallet', 'batua', 'sling', 'school'],
  wallet: ['batua', 'purse', 'bag', 'cardholder', 'leather'],
  home: ['kitchen', 'decor', 'bottle', 'lamp', 'light', 'bedsheet', 'organizer', 'storage'],
  kitchen: ['home', 'bottle', 'flask', 'container', 'cookware', 'utensil'],
  jacket: ['hoodie', 'sweater', 'winter', 'coat', 'sweatshirt', 'boys', 'ladies'],
  hoodie: ['jacket', 'sweater', 'sweatshirt', 'winter', 'tshirt'],
  sunglasses: ['chashma', 'goggles', 'glasses', 'shades'],
  chashma: ['sunglasses', 'glasses', 'goggles'],
};

const COMMON_TYPOS = {
  shert: 'shirt', sirt: 'shirt', shrt: 'shirt', shrit: 'shirt', shart: 'shirt', shirtt: 'shirt',
  tsirt: 'tshirt', tshert: 'tshirt', tshrt: 'tshirt', tshrit: 'tshirt', teeshirt: 'tshirt',
  krta: 'kurta', kurtha: 'kurta', krtii: 'kurti', kurty: 'kurti',
  jins: 'jeans', jeens: 'jeans', jaens: 'jeans', jens: 'jeans',
  shose: 'shoes', shooes: 'shoes', shoo: 'shoes', shues: 'shoes', soes: 'shoes', sniker: 'sneakers',
  wach: 'watch', wacht: 'watch', wotch: 'watch', watc: 'watch', ghari: 'ghadi',
  mobail: 'mobile', moble: 'mobile', fon: 'phone', fone: 'phone', chajar: 'charger', charjer: 'charger',
  erbud: 'earbuds', erbuds: 'earbuds', airbud: 'earbuds', airbuds: 'earbuds', hedphone: 'headphones',
  buti: 'beauty', beuty: 'beauty', byuti: 'beauty', mekup: 'makeup', krim: 'cream',
  ledez: 'ladies', ledis: 'ladies', ladis: 'ladies', boyz: 'boys', fashon: 'fashion', fashan: 'fashion',
  dekor: 'decor', parti: 'party', pirty: 'party', elektronics: 'electronics', elektric: 'electronics',
  sari: 'saree', sadi: 'saree', lahenga: 'lehenga', jaket: 'jacket', hudi: 'hoodie',
};

export function normalizeQuery(raw) {
  let s = String(raw || '').trim().toLowerCase();
  if (!s) return '';
  // Translate Devanagari Hindi words to English equivalents
  for (const [hi, en] of Object.entries(DEVANAGARI_MAP)) {
    if (s.includes(hi)) s = s.split(hi).join(' ' + en + ' ');
  }
  // Collapse t-shirt -> tshirt before splitting so "t-shirt" matches cleanly
  s = s.replace(/\bt[\s-]+shirts?\b/g, 'tshirt');
  const rawTerms = s.replace(/[^a-z0-9\s]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  return rawTerms.map((t) => COMMON_TYPOS[t] || t).join(' ');
}

function editDistance(a, b) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 99;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
      // Damerau transposition (e.g. "shrit" -> "shirt")
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        cur[j] = Math.min(cur[j], (i === 2 ? j - 2 : prev[j - 1]) + cost);
      }
    }
    prev = cur;
  }
  return prev[b.length];
}

function consonantSkeleton(w) {
  return w.replace(/(.)\1+/g, '$1').replace(/[aeiou]/g, '');
}

export function productSearchScore(p, rawQuery) {
  const normQ = normalizeQuery(rawQuery);
  if (!normQ) return 0;
  const titleText = String(p.name || '').toLowerCase().replace(/\bt[\s-]+shirts?\b/g, 'tshirt').replace(/[^a-z0-9]+/g, ' ').trim();
  const extraText = [p._cat?.name, p._brand, p.description, p._cat?.description, p.product_code, p.tags]
    .filter(Boolean).join(' ').toLowerCase().replace(/\bt[\s-]+shirts?\b/g, 'tshirt').replace(/[^a-z0-9]+/g, ' ').trim();
  const titleWords = titleText.split(/\s+/).filter(Boolean);
  const allWords = (titleText + ' ' + extraText).split(/\s+/).filter(Boolean);
  const terms = normQ.split(/\s+/).filter(Boolean);

  let total = 0;
  let matchedTerms = 0;

  // Big boost for full phrase match in title
  if (titleText.includes(normQ)) total += 35;

  for (const term of terms) {
    const aliases = SEARCH_ALIASES[term] || [];
    const skel = term.length >= 3 ? consonantSkeleton(term) : '';
    let best = 0;

    const scoreWord = (word, isTitle) => {
      const mult = isTitle ? 1.5 : 1;
      if (word === term) return 14 * mult;
      if (word.startsWith(term) && term.length >= 2) return 11 * mult; // "shi" -> "shirt"
      if (aliases.includes(word)) return 10 * mult;
      if (aliases.some((x) => word.startsWith(x) || (x.startsWith(word) && word.length >= 3))) return 8 * mult;
      if (term.length >= 3 && word.includes(term)) return 7 * mult;
      const maxEd = term.length >= 6 ? 2 : 1;
      if (term.length >= 3 && Math.abs(word.length - term.length) <= maxEd && editDistance(word, term) <= maxEd) return 7.5 * mult;
      // Match typo against alias keys (e.g. "shert" or "sirt" -> "shirt")
      if (skel.length >= 3 && word.length >= 3 && consonantSkeleton(word) === skel) return 6 * mult;
      if (term.length >= 4 && term.startsWith(word) && word.length >= 3) return 5 * mult;
      return 0;
    };

    for (const w of titleWords) best = Math.max(best, scoreWord(w, true));
    if (best < 12) {
      for (const w of allWords) best = Math.max(best, scoreWord(w, false));
    }

    // Also match via alias expansion when query term itself is a prefix/typo of an alias key
    if (best < 6 && term.length >= 3) {
      for (const [key, list] of Object.entries(SEARCH_ALIASES)) {
        if (key.startsWith(term) || editDistance(key, term) <= 1) {
          if (titleWords.some((w) => w === key || w.startsWith(key) || list.includes(w))) {
            best = Math.max(best, 8.5);
          } else if (allWords.some((w) => w === key || w.startsWith(key) || list.includes(w))) {
            best = Math.max(best, 6);
          }
        }
      }
    }

    if (best > 0) {
      matchedTerms++;
      total += best;
    }
  }

  if (!matchedTerms) return 0;
  // Require all terms for strong score, or partial match with lower weight for multi-word queries
  if (matchedTerms < terms.length) return total * (matchedTerms / terms.length) * 0.45;
  return total;
}

export function categorySearchMatch(cats, rawQuery) {
  const normQ = normalizeQuery(rawQuery);
  if (!normQ) return [];
  const terms = normQ.split(/\s+/).filter(Boolean);
  return (cats || []).filter((c) => {
    const txt = `${c.name || ''} ${c.slug || ''} ${c.description || ''}`.toLowerCase();
    return terms.some((t) => {
      const al = SEARCH_ALIASES[t] || [];
      return txt.includes(t) || al.some((x) => txt.includes(x)) || txt.split(/[^a-z0-9]+/).some((w) => w && t.length >= 3 && (w.startsWith(t) || editDistance(w, t) <= 1));
    });
  });
}

// ---------- Cached catalog for instant live suggestions ----------
let _idxPromise = null;
const CACHE_KEY = 'sz_search_idx_v2';
const CACHE_TTL = 5 * 60 * 1000;

async function getSearchIndex() {
  if (_idxPromise) return _idxPromise;
  _idxPromise = (async () => {
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Date.now() - parsed.t < CACHE_TTL && Array.isArray(parsed.p) && parsed.p.length) {
          return parsed;
        }
      }
    } catch {}
    const [ps, cs] = await Promise.all([
      api.select('products', { eq: { published: true, availability: 'in_stock' }, order: { col: 'view_count', asc: false }, limit: 400 }),
      categories(),
    ]);
    await decorate(ps);
    const slim = ps.map((p) => ({
      id: p.id, slug: p.slug, name: p.name, price: p.price, original_price: p.original_price,
      img: (p.images || [])[0] || '', _brand: p._brand || '', _cat: p._cat ? { name: p._cat.name, slug: p._cat.slug } : null,
      product_code: p.product_code || '', tags: p.tags || '', description: (p.description || '').slice(0, 120),
    }));
    const data = { t: Date.now(), p: slim, c: cs || [] };
    try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(data)); } catch {}
    return data;
  })().catch(() => { _idxPromise = null; return { p: [], c: [] }; });
  return _idxPromise;
}

export function initSmartSearch() {
  document.querySelectorAll('form.search').forEach((form) => {
    if (form.dataset.smartInit) return;
    form.dataset.smartInit = '1';
    const input = form.querySelector('input[name="q"]');
    if (!input) return;
    input.setAttribute('autocomplete', 'off');

    const box = document.createElement('div');
    box.className = 'search-sug';
    box.setAttribute('role', 'listbox');
    box.hidden = true;
    form.style.position = 'relative';
    form.appendChild(box);

    let timer = null;
    const hide = () => { box.hidden = true; };

    const render = async () => {
      const val = input.value.trim();
      if (val.length < 2) { hide(); return; }
      const { p: items, c: cats } = await getSearchIndex();
      if (!items.length && !cats.length) { hide(); return; }

      const scored = items
        .map((it) => ({ it, s: productSearchScore(it, val) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, 6);

      const mCats = categorySearchMatch(cats, val).slice(0, 4);
      const isRelated = !scored.length && items.length > 0;
      const display = isRelated ? items.slice(0, 4).map((it) => ({ it, s: 0 })) : scored;

      const base = location.pathname.includes('/admin/') ? '../' : '';
      let html = '';
      if (mCats.length) {
        html += `<div class="sug-cats">${mCats.map((c) => `<a class="sug-chip" href="${base}products.html?category=${encodeURIComponent(c.slug)}">${esc(c.name)}</a>`).join('')}</div>`;
      }
      if (isRelated) {
        html += `<div class="sug-head">Exact nahi mila — ye milte-julte products dekhein</div>`;
      }
      html += display.map(({ it }) => {
        const img = media(it.img) || `${base}assets/img/placeholder.svg`;
        return `<a class="sug-row" href="${base}product.html?slug=${encodeURIComponent(it.slug)}">
          <img src="${esc(img)}" alt="" loading="lazy" decoding="async">
          <div class="sug-meta">
            <div class="sug-name">${esc(it.name)}</div>
            <div class="sug-sub">${esc(it._cat?.name || '')}${it.price != null ? ` · <b>${inr(it.price)}</b>` : ''}</div>
          </div>
        </a>`;
      }).join('');
      html += `<a class="sug-all" href="${base}products.html?q=${encodeURIComponent(val)}">See all results for “${esc(val)}” →</a>`;
      box.innerHTML = html;
      box.hidden = false;
    };

    input.addEventListener('focus', () => { getSearchIndex(); if (input.value.trim().length >= 2) render(); });
    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(render, 110);
    });
    document.addEventListener('click', (e) => { if (!form.contains(e.target)) hide(); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  });
}
