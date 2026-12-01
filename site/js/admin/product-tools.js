// Admin product lookup and safe stock / visibility / minimum quantity controls.
import { api } from '../api.js';
import { toast, confirmBox, esc } from '../util.js';

async function mount() {
  const wait = () => new Promise((resolve) => setTimeout(resolve, 120));
  let tries = 0, host;
  while (tries++ < 80 && !(host = document.querySelector('#adm-main'))) await wait();
  if (!host || location.pathname.includes('index.html')) return;
  document.getElementById('sz-admin-product-search')?.remove();
  const box = document.createElement('section'); box.id = 'sz-admin-product-search'; box.className = 'card pad'; box.style.marginBottom = '14px';
  box.innerHTML = `<h2 style="margin-top:0">Product search & stock</h2><p class="tiny muted">Find by name, product code or UUID. Changes are recorded by database audit triggers.</p><div class="row" style="gap:8px;flex-wrap:wrap"><input id="sz-pq" type="search" placeholder="Product name, ID, or code" aria-label="Search products" style="flex:1;min-width:220px"><button type="button" class="btn sm" id="sz-pgo">Search</button><button type="button" class="btn sm sec" id="sz-poos">Out of stock</button></div><div id="sz-pr" style="margin-top:10px"></div>`;
  host.prepend(box);
  let onlyOos = false;
  const run = async () => {
    const q = box.querySelector('#sz-pq').value.trim();
    box.querySelector('#sz-pr').textContent = 'Searching…';
    try {
      let rows;
      if (onlyOos) rows = await api.select('products', { eq: { availability: 'out_of_stock' }, order: { col: 'name', asc: true }, limit: 500 });
      else if (!q) { box.querySelector('#sz-pr').textContent = 'Enter a product name, code, or ID.'; return; }
      else {
        rows = await api.select('products', { search: { text: q, cols: ['name', 'product_code'] }, order: { col: 'name', asc: true }, limit: 40 });
        if (!rows.length) rows = await api.select('products', { eq: { id: q }, limit: 5 }).catch(() => []);
      }
      box.querySelector('#sz-pr').innerHTML = rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th>Availability / stock</th><th>Published</th><th>Minimum order</th><th>Quick actions</th></tr></thead><tbody>${rows.map((p) => `<tr data-product="${esc(p.id)}"><td><b>${esc(p.name)}</b><div class="tiny muted">${esc(p.product_code || p.id)} · ${esc(p.id)}</div></td><td>${p.availability === 'out_of_stock' ? '<span class="tag red">Out of stock</span>' : `<span class="tag green">${esc(p.availability || 'in_stock')}${p.stock_qty == null ? '' : ` · ${p.stock_qty} left`}</span>`}</td><td>${p.published ? '<span class="tag green">Published</span>' : '<span class="tag gray">Hidden</span>'}</td><td>${p.minimum_order_enabled ? `${Number(p.minimum_order_qty)} pieces` : 'Off'}</td><td><div class="row" style="gap:5px"><button class="btn xs sec" data-stock="${p.availability === 'out_of_stock' ? 'in_stock' : 'out_of_stock'}">${p.availability === 'out_of_stock' ? 'Mark in stock' : 'Out of stock'}</button><button class="btn xs ghost" data-pub="${p.published ? '0' : '1'}">${p.published ? 'Hide' : 'Publish'}</button><button class="btn xs ghost" data-moq="1">MOQ</button></div></td></tr>`).join('')}</tbody></table></div>` : '<p class="small muted">No products found.</p>';
    } catch (e) { box.querySelector('#sz-pr').textContent = e.message || 'Product search failed.'; }
  };
  box.querySelector('#sz-pgo').onclick = () => { onlyOos = false; run(); };
  box.querySelector('#sz-poos').onclick = () => { onlyOos = true; run(); };
  box.querySelector('#sz-pq').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); onlyOos = false; run(); } });
  box.querySelector('#sz-pr').addEventListener('click', async (e) => {
    const button = e.target.closest('[data-stock],[data-pub],[data-moq]'); if (!button) return;
    const row = button.closest('[data-product]'), id = row?.dataset.product; if (!id) return;
    const product = await api.select('products', { eq: { id }, single: true }).catch(() => null); if (!product) return toast('Product not found.', 'bad');
    try {
      if (button.dataset.stock) await api.update('products', id, { availability: button.dataset.stock });
      else if (button.dataset.pub) await api.update('products', id, { published: button.dataset.pub === '1' });
      else {
        const enabled = await confirmBox('Minimum Order Quantity', `Current: ${product.minimum_order_enabled ? product.minimum_order_qty + ' pieces' : 'Off'}. Turn MOQ ${product.minimum_order_enabled ? 'off' : 'on'}?`, { ok: 'Continue' });
        if (!enabled) return;
        let quantity = Number(product.minimum_order_qty) || 1;
        if (!product.minimum_order_enabled) { const text = window.prompt('Minimum quantity (1–20 pieces):', String(quantity)); if (text == null) return; quantity = Number(text); if (!Number.isInteger(quantity) || quantity < 1 || quantity > 20) return toast('Enter a whole number from 1 to 20.', 'bad'); }
        await api.update('products', id, { minimum_order_enabled: !product.minimum_order_enabled, minimum_order_qty: quantity });
      }
      toast('Product updated ✓', 'ok'); await run();
    } catch (x) { toast(x.message || 'Update failed.', 'bad'); }
  });
}
mount().catch(() => {});
