import { api } from './api.js';
import { $, esc, toast, confirmBox } from './util.js';

// Admin-only fast product lookup. Writes remain protected by database RLS.
async function mount() {
  let tries = 0;
  const wait = () => new Promise((resolve) => setTimeout(resolve, 120));
  let host;
  while (tries++ < 80 && !(host = document.querySelector('#adm-main'))) await wait();
  if (!host || location.pathname.includes('index.html')) return;
  const existing = document.getElementById('sz-admin-product-search');
  if (existing) existing.remove();
  const box = document.createElement('section');
  box.id = 'sz-admin-product-search';
  box.className = 'card pad';
  box.style.marginBottom = '14px';
  box.innerHTML = `<h2 style="margin-top:0">Quick product search & stock</h2><p class="tiny muted">Find by product name or product code; set out-of-stock / unpublish without opening a long list.</p><div class="row" style="gap:8px;flex-wrap:wrap"><input id="sz-pq" type="search" placeholder="Product name or ID" aria-label="Search products" style="flex:1;min-width:220px"><button type="button" class="btn sm" id="sz-pgo">Search</button></div><div id="sz-pr" style="margin-top:10px"></div>`;
  host.prepend(box);
  const run = async () => {
    const q = box.querySelector('#sz-pq').value.trim();
    if (!q) { box.querySelector('#sz-pr').textContent = 'Enter a product name, code, or ID.'; return; }
    box.querySelector('#sz-pr').textContent = 'Searching…';
    try {
      let rows = await api.select('products', { search: { text: q, cols: ['name', 'product_code'] }, order: { col: 'name', asc: true }, limit: 30 });
      if (!rows.length) rows = await api.select('products', { eq: { id: q }, limit: 5 }).catch(() => []);
      box.querySelector('#sz-pr').innerHTML = rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Product</th><th>Stock</th><th>Visibility</th><th>Quick actions</th></tr></thead><tbody>${rows.map((p) => `<tr data-product="${esc(p.id)}"><td><b>${esc(p.name)}</b><div class="tiny muted">${esc(p.product_code || p.id)}</div></td><td>${p.availability === 'out_of_stock' ? '<span class="tag red">Out of stock</span>' : `<span class="tag green">${esc(p.availability || 'in_stock')}${p.stock_qty == null ? '' : ` · ${p.stock_qty} left`}</span>`}</td><td>${p.published ? '<span class="tag green">Published</span>' : '<span class="tag gray">Hidden</span>'}</td><td><div class="row" style="gap:5px"><button class="btn xs sec" data-stock="${p.availability === 'out_of_stock' ? 'in_stock' : 'out_of_stock'}">${p.availability === 'out_of_stock' ? 'Mark in stock' : 'Out of stock'}</button><button class="btn xs ghost" data-pub="${p.published ? '0' : '1'}">${p.published ? 'Hide' : 'Publish'}</button><a class="btn xs ghost" href="products.html#${encodeURIComponent(p.id)}">Open products</a></div></td></tr>`).join('')}</tbody></table></div>` : '<p class="small muted">No products found.</p>';
      box.querySelector('#sz-pr').onclick = async (e) => {
        const button = e.target.closest('[data-stock],[data-pub]'); if (!button) return;
        const row = button.closest('[data-product]'), id = row?.dataset.product; if (!id) return;
        try {
          if (button.dataset.stock) await api.update('products', id, { availability: button.dataset.stock });
          else await api.update('products', id, { published: button.dataset.pub === '1' });
          toast('Product updated ✓', 'ok'); await run();
        } catch (x) { toast(x.message || 'Update failed.', 'bad'); }
      };
    } catch (e) { box.querySelector('#sz-pr').textContent = e.message || 'Product search failed.'; }
  };
  box.querySelector('#sz-pgo').onclick = run;
  box.querySelector('#sz-pq').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
}

mount().catch(() => {});
