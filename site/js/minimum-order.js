// Product-level minimum quantity and verified-order invoice hooks.
import { api } from './api.js';
import { cart } from './layout.js';
import { toast, inr } from './util.js';
const minimum = (p) => p?.minimum_order_enabled ? Math.max(1, Number(p.minimum_order_qty) || 1) : 1;
export async function initMinimumOrder(page) {
  if (page === 'product') {
    const slug = new URLSearchParams(location.search).get('slug');
    const p = slug ? await api.select('products',{eq:{slug,published:true},single:true}).catch(()=>null) : null;
    if (!p?.minimum_order_enabled) return;
    const q = document.getElementById('qty'); if (!q) return;
    const min=minimum(p); q.min=String(min); q.value=String(Math.max(min,Number(q.value)||min));
    const note=document.createElement('p'); note.className='small muted'; note.textContent=`Minimum order ${min} pieces · ${inr(p.price)} per piece · total updates with quantity.`;
    q.closest('.qty')?.insertAdjacentElement('afterend',note);
    q.addEventListener('change',()=>{if(Number(q.value)<min){q.value=String(min);toast(`Minimum order is ${min} pieces.`);}});
  }
  if (page === 'cart') {
    const host=document.getElementById('ci'); if(!host)return;
    const refresh=async()=>{const lines=cart.get();if(!lines.length)return;const ps=await api.select('products',{in:{id:lines.map(x=>x.product_id)}}).catch(()=>[]);for(const input of host.querySelectorAll('[data-q]')){const p=ps.find(x=>x.id===input.dataset.q);if(!p?.minimum_order_enabled)continue;const min=minimum(p);input.min=String(min);const line=lines.find(x=>x.product_id===p.id&&(x.size||'')===(input.dataset.sz||''));if(line&&line.qty<min){cart.qty(line.product_id,min,line.size||'');input.value=String(min);}const row=input.closest('.card,article,.cart-line');if(row&&!row.querySelector('.moq-note')){const n=document.createElement('div');n.className='tiny muted moq-note';n.textContent=`Minimum ${min} pieces · ${inr(p.price)} each`;row.append(n);}}};
    await refresh();
    host.addEventListener('change',async(e)=>{const input=e.target.closest('[data-q]');if(!input)return;const p=await api.select('products',{eq:{id:input.dataset.q},single:true}).catch(()=>null);if(!p?.minimum_order_enabled)return;const min=minimum(p);if(Number(input.value)<min){input.value=String(min);const line=cart.get().find(x=>x.product_id===p.id&&(x.size||'')===(input.dataset.sz||''));if(line)cart.qty(line.product_id,min,line.size||'');toast(`Minimum order is ${min} pieces.`);await refresh();}});
  }
}
