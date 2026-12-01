// Shopzent smart search helpers: typo-tolerant, Hindi-aware, exact-match first.
export function normalizeSearchText(value) {
  let s = String(value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-za-z0-9\u0900-\u097f\s_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const aliases = {
    't shirt': 't-shirt', 'tshirt': 't-shirt', 'tees': 't-shirt', 'kurti': 'kurta',
    'sirt': 'shirt', 'shert': 'shirt', 'shi': 'shirt', 'shrit': 'shirt',
    'जुत': 'shoes', 'जूता': 'shoes', 'जूते': 'shoes', 'घड़ी': 'watch', 'घड': 'watch'
  };
  for (const [from, to] of Object.entries(aliases)) if (s === from || s.startsWith(from + ' ') || s.endsWith(' ' + from)) s = s.replace(from, to);
  return s;
}

export function levenshtein(a, b) {
  a = normalizeSearchText(a); b = normalizeSearchText(b);
  const dp = Array.from({ length: b.length + 1 }, (_, i) => [i]);
  for (let i = 0; i <= a.length; i++) dp[0][i] = i;
  for (let i = 1; i <= b.length; i++) for (let j = 1; j <= a.length; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (b[i - 1] === a[j - 1] ? 0 : 1));
  return dp[b.length][a.length];
}

export function smartTextScore(query, product) {
  const q = normalizeSearchText(query);
  if (!q) return 0;
  const name = normalizeSearchText(product.name || '');
  const desc = normalizeSearchText(product.description || '');
  const brand = normalizeSearchText(product._brand || '');
  const category = normalizeSearchText(product._cat?.name || '');
  const alias = (product.search_aliases || []).map(normalizeSearchText).join(' ');
  if (name === q) return 1000;
  if (name.startsWith(q)) return 850;
  if (` ${name} `.includes(` ${q} `) || name.includes(q)) return 700;
  if (alias.includes(q)) return 650;
  const fields = [name, brand, category, desc, alias].filter(Boolean);
  let best = 0;
  for (const field of fields) {
    const words = field.split(/\s+/);
    for (const word of words) {
      const d = levenshtein(q, word);
      const ratio = 1 - d / Math.max(q.length, word.length, 1);
      if (ratio >= 0.72) best = Math.max(best, Math.round(ratio * 600));
    }
  }
  return best;
}

export function rotateAvailableProducts(products, seedKey = '') {
  const available = (products || []).filter((p) => p.published !== false && p.availability !== 'out_of_stock' && p.availability !== 'discontinued');
  const seen = JSON.parse(localStorage.getItem('sz_seen_products') || '{}');
  const key = String(seedKey || location.pathname);
  const day = new Date().toISOString().slice(0, 10);
  const h = [...key, day].join('|').split('').reduce((a, c) => ((a * 33) ^ c.charCodeAt(0)) >>> 0, 5381);
  const sorted = available.map((p, i) => ({ p, i })).sort((a, b) => {
    const ah = ((h ^ a.p.id.split('').reduce((n, c) => n + c.charCodeAt(0), 0)) >>> 0);
    const bh = ((h ^ b.p.id.split('').reduce((n, c) => n + c.charCodeAt(0), 0)) >>> 0);
    return ah - bh;
  }).map((x) => x.p);
  sorted.sort((a, b) => (seen[key]?.includes(a.id) ? 1 : 0) - (seen[key]?.includes(b.id) ? 1 : 0));
  return sorted;
}

export function rememberDisplayed(key, products) {
  try {
    const seen = JSON.parse(localStorage.getItem('sz_seen_products') || '{}');
    seen[key] = [...new Set([...(seen[key] || []), ...(products || []).map((p) => p.id)])].slice(-200);
    localStorage.setItem('sz_seen_products', JSON.stringify(seen));
  } catch {}
}
