// Product minimum-quantity storefront enforcement. The database trigger remains
// authoritative; this module prevents avoidable user errors and explains totals.
import { api } from './api.js';
import { toast, inr } from './util.js';
import { cart } from './layout.js';

const asProduct = (p) => p && p.minimum_order_enabled ? Math.max(1, Number(p.minimum_order_qty) || 1) : 1;
const clampQty = (value, min, max = 20) => Math.max(min, Math.min(max, Number.parseInt(value, 10) || min));

async function productMinimum() {
  const slug = new URLSearchParams(location.search).get('slug');
  if (!slug) return;
  const p = await api.select('products', { eq: { slug, published: true }, single: true }).catch(() => null);
  if (!p || !p.minimum_order_enabled) return;
  const min = asProduct(p), qty = document.getElementById('qty');
  if (!qty) return;
  qty.min = String(min);
  qty.value = String(clampQty(qty.value, min, 20));
  const info = document.createElement('p'); info.className = 'small moq-note';
  info.textContent = `Minimum order: ${min} pieces · ${inr(p.price)} each`;
  qty.closest('.qty')?.insertAdjacentElement('afterend', info);
  const update = () => { qty.value = String(clampQty(qty.value, min, 20)); };
  qty.addEventListener('change', update);
  qty.addEventListener('blur', update);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#qminus');
    if (b && Number(qty.value) <= min) { e.preventDefault(); e.stopImmediatePropagation(); toast(`Minimum order is ${min} pieces.`); qty.value = String(min); }
  }, true);
}

async function cartMinimums() {
  const host = document.getElementById('ci');
  if (!host) return;
  const refresh = async () => {
    const lines = cart.get();
    if (!lines.length) return;
    const products = await api.select('products', { in: { id: lines.map((x) => x.product_id) } }).catch(() => []);
    const minima = new Map((products || []).map((p) => [p.id, { min: asProduct(p), price: Number(p.price) || 0 }]));
    host.querySelectorAll('[data-q]').forEach((input) => {
      const min = minima.get(input.dataset.q);
      if (!min || min.min <= 1) return;
      input.min = String(min.min);
      const row = input.closest('.cart-line, .card, article');
      if (row && !row.querySelector('.moq-note')) {
        const note = document.createElement('div'); note.className = 'tiny muted moq-note';
        note.textContent = `Minimum ${min.min} pieces · ${inr(min.price)} each`;
        row.appendChild(note);
      }
      if (Number(input.value) < min.min) {
        input.value = String(min.min);
        const line = lines.find((x) => x.product_id === input.dataset.q && (x.size || '') === (input.dataset.sz || ''));
        if (line) cart.qty(line.product_id, min.min, line.size || '');
      }
    });
  };
  const observer = new MutationObserver(() => { observer.disconnect(); refresh().finally(() => observer.observe(host, { childList: true, subtree: true })); });
  observer.observe(host, { childList: true, subtree: true });
  await refresh();
  host.addEventListener('change', async (e) => {
    const input = e.target.closest('[data-q]'); if (!input) return;
    const product = await api.select('products', { eq: { id: input.dataset.q }, single: true }).catch(() => null);
    if (!product?.minimum_order_enabled) return;
    const min = asProduct(product), n = Number(input.value) || 1;
    if (n < min) {
      input.value = String(min);
      const line = cart.get().find((x) => x.product_id === input.dataset.q && (x.size || '') === (input.dataset.sz || ''));
      if (line) cart.qty(line.product_id, min, line.size || '');
      toast(`Minimum order is ${min} pieces.`);
      await refresh();
    }
  });
}

export async function initMinimumOrder(page) {
  if (page === 'product') await productMinimum();
  if (page === 'cart') await cartMinimums();
}
