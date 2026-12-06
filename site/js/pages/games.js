// Games hub (games.html) and the mini-game host (play.html?g=<id>).
// Supports both Weekly Coin Prize arcade games (Top-3 winners per week + photo upload) and Free practice games.
import { $, esc, toast, errText } from '../util.js';
import { api } from '../api.js';
import { GAMES } from '../games/hub-list.js';
import { href, profile } from '../layout.js';

const bestKey = (id) => 'sz_arc_best_' + id;
const getBest = (id) => Number(localStorage.getItem(bestKey(id))) || 0;
const fmt = (n) => Number(n || 0).toLocaleString('en-IN');

function tile(g) {
  const tone = `--c1:${g.tone[0]};--c2:${g.tone[1]}`;
  const isPrize = g.kind === 'prize' || g.kind === 'arcade_prize';
  const art = g.icon
    ? `<img class="ht-img" src="${href(g.icon)}" alt="" width="96" height="96" loading="lazy" decoding="async">`
    : `<span class="ht-emoji" aria-hidden="true">${esc(g.icon_emoji || '🎮')}</span>`;
  const inner = `<span class="ht-art" style="${tone}">${art}<span class="ht-shine" aria-hidden="true"></span></span>
    <span class="ht-body"><span class="ht-tag ${isPrize ? 'prize' : ''}">${esc(g.tag)}</span>
    <b class="ht-title">${esc(g.title)}</b><span class="ht-line">${esc(g.line)}</span>
    ${g.kind !== 'prize' && getBest(g.id) ? `<span class="ht-best">Best ${fmt(getBest(g.id))}</span>` : ''}
    <span class="ht-play">${g.kind === 'soon' ? 'Jald aayega' : 'Play →'}</span></span>`;
  if (g.kind === 'soon') return `<div class="hub-tile soon" aria-disabled="true">${inner}</div>`;
  const to = g.kind === 'prize' ? href(g.href) : href('play.html?g=' + encodeURIComponent(g.id));
  return `<a class="hub-tile" href="${to}" aria-label="${esc(g.title)} — play">${inner}</a>`;
}

export async function gamesHub() {
  $('#main').innerHTML = `<div class="phead"><div class="container"><div class="crumbs"><a href="index.html">Home</a> / Games</div><h1>Games 🎮</h1><p class="small muted">4 Weekly Coin Games (Tap Rush, Memory Match, Neon Snake, Whack-a-Mole) — har game mein har hafte Top 3 winners ko 30 / 20 / 10 coins milte hain!</p></div></div>
    <div class="container hub-wrap"><div class="hub-grid" id="hub-grid">${GAMES.map(tile).join('')}</div>
    <p class="tiny muted hub-note">Har weekly coin game mein hafte mein sirf pehle 3 alag logged-in players ko coins (30 / 20 / 10) milte hain aur winners apna photo add kar sakte hain. Coins pehle wale shopping rules ke hisab se use honge.</p></div>`;
}

export async function arcadePage() {
  const id = new URLSearchParams(location.search).get('g');
  const g = GAMES.find((x) => x.id === id && (x.kind === 'free' || x.kind === 'arcade_prize'));
  const host = $('#main');
  if (!g) { host.innerHTML = `<div class="container" style="padding:24px 0"><div class="alert warn">Ye game nahi mila.</div><p><a href="${href('games.html')}">← Games par wapas jayein</a></p></div>`; return; }
  const isPrize = g.kind === 'arcade_prize';
  const mod = await import(`../arcade/${g.id}.js`);
  host.innerHTML = `<div class="phead"><div class="container"><div class="crumbs"><a href="index.html">Home</a> / <a href="games.html">Games</a> / ${esc(g.title)}</div><h1>${esc(g.title)} ${isPrize ? '🏆' : ''}</h1>${isPrize ? `<p class="small muted">Target ${fmt(g.target)}+ score lao — is hafte pehle 3 winners ko 30 / 20 / 10 coins + podium photo!</p>` : ''}</div></div>
    <div class="container arc-wrap">
      ${isPrize ? `<div id="arc-prize-bar" class="card pad" style="margin-bottom:12px">Loading weekly prize status…</div>` : ''}
      <div class="arc-hud"><div><span>Score</span><b id="arc-score">0</b></div><div><span>Best</span><b id="arc-best">${fmt(getBest(g.id))}</b></div><button class="btn sm sec" type="button" id="arc-restart">Phir se</button></div>
      <div class="arc-stage" id="arc-stage"></div>
      <p class="tiny muted arc-help">${esc(mod.HELP || '')}</p>
      ${isPrize ? `<div id="arc-my-win" style="margin-top:16px"></div><div id="arc-podium" style="margin-top:18px"></div>` : ''}
      <p class="tiny" style="margin-top:16px"><a href="${href('games.html')}">← Saare games</a></p>
    </div>`;

  let prizeState = null;
  const drawPrizeUI = async () => {
    if (!isPrize) return;
    try {
      prizeState = await api.rpc('arcade_game_state', { p_game_id: g.id });
    } catch { return; }
    const bar = $('#arc-prize-bar');
    if (bar) {
      const left = prizeState.spots_left || 0;
      bar.innerHTML = `<div class="row between" style="gap:8px;flex-wrap:wrap;align-items:center">
        <div><b>🏆 Weekly Coin Prize:</b> Target <b>${fmt(prizeState.target)}+</b> · Prizes: <b>30 / 20 / 10 coins</b></div>
        <span class="tag ${left > 0 ? 'ok' : ''}">${left > 0 ? `${left} / 3 spots bache hain` : 'Is hafte ke 3 winners poore ho gaye'}</span>
      </div>`;
    }
    const pod = $('#arc-podium');
    if (pod) {
      const ws = prizeState.winners || [];
      pod.innerHTML = `<div class="card pad"><h3 style="margin:0 0 10px">🏆 Is Hafte ke Top 3 Winners (${esc(g.title)})</h3>${ws.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px">${ws.map((w) => `
        <div class="card pad" style="text-align:center;background:#0f172a;color:#f8fafc">
          <div class="tiny" style="color:#fbbf24;font-weight:800">#${w.place} · +${w.coins} coins</div>
          ${w.photo_url ? `<img src="${esc(w.photo_url)}" alt="" style="width:72px;height:72px;border-radius:50%;object-fit:cover;margin:8px auto;border:2px solid #fbbf24">` : `<div style="width:72px;height:72px;border-radius:50%;background:#1e293b;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:1.3rem;margin:8px auto;border:2px solid #fbbf24">${esc(String(w.name || 'W').charAt(0).toUpperCase())}</div>`}
          <div style="font-weight:700">${esc(w.name)}</div>
          <div class="tiny" style="color:#94a3b8">Score: ${fmt(w.score)}</div>
        </div>`).join('')}</div>` : '<p class="small muted">Abhi tak koi winner nahi — pehla ban kar 30 coins jeeto!</p>'}</div>`;
    }
    const mw = $('#arc-my-win');
    if (mw && prizeState.my_win) {
      const w = prizeState.my_win;
      mw.innerHTML = `<div class="card pad" style="border:2px solid #f59e0b"><h3 style="margin:0 0 6px">🎉 Aap #${w.place} Winner ho (+${w.coins} coins mile!)</h3>
        <p class="small muted" style="margin:0 0 10px">Podium par dikhne ke liye apna naam aur photo yahan add karein:</p>
        <div class="row" style="gap:10px;flex-wrap:wrap;align-items:end">
          <label class="small" style="flex:1;min-width:160px">Aapka naam<input id="aw-name" maxlength="30" value="${esc(w.display_name || '')}" placeholder="Apna naam likhein"></label>
          <label class="btn sm sec" style="cursor:pointer">📷 Photo chunein<input type="file" id="aw-file" accept="image/png,image/jpeg,image/webp" hidden></label>
          <button class="btn sm" type="button" id="aw-save">Save karein</button>
        </div>
        <div class="tiny muted" id="aw-msg" style="margin-top:6px">${w.photo_url ? 'Photo uploaded ✓' : ''}</div>
      </div>`;
      let uploadedUrl = w.photo_url || null;
      const fi = $('#aw-file');
      if (fi) fi.onchange = async () => {
        const f = fi.files[0]; fi.value = ''; if (!f) return;
        if (f.size > 3 * 1024 * 1024) { $('#aw-msg').textContent = 'Photo 3 MB se chhoti honi chahiye.'; return; }
        try {
          $('#aw-msg').textContent = 'Photo upload ho rahi hai…';
          const meNow = await profile(); const up = await api.upload('public-media', f, 'game-winners/' + (meNow?.id || 'u'));
          uploadedUrl = up.url;
          $('#aw-msg').textContent = 'Photo upload ho gayi ✓ Ab Save karein.';
        } catch (e) { $('#aw-msg').textContent = errText(e); }
      };
      $('#aw-save').onclick = async () => {
        const nm = $('#aw-name').value.trim();
        if (nm.length < 2) { $('#aw-msg').textContent = 'Kam se kam 2 akshar ka naam likhein.'; return; }
        try {
          await api.rpc('arcade_submit_winner', { p_winner_id: w.id, p_name: nm, p_photo_url: uploadedUrl });
          toast('Winner naam/photo save ho gaya! 🎉', 'ok');
          drawPrizeUI();
        } catch (e) { $('#aw-msg').textContent = errText(e); }
      };
    } else if (mw) {
      mw.innerHTML = '';
    }
  };
  if (isPrize) drawPrizeUI();

  const stage = $('#arc-stage');
  let cur = null;
  let startedAt = Date.now();
  const gameApi = {
    score(n) { $('#arc-score').textContent = fmt(n); },
    async over(n) {
      const score = Math.max(0, Math.floor(Number(n) || 0));
      const durMs = Math.max(0, Date.now() - startedAt);
      const prev = getBest(g.id); const isBest = score > prev;
      if (isBest) localStorage.setItem(bestKey(g.id), String(score));
      $('#arc-best').textContent = fmt(Math.max(prev, score));
      let prizeMsg = '';
      if (isPrize && score >= (g.target || 0)) {
        const me = await profile();
        if (!me) {
          prizeMsg = `<div class="tiny" style="margin:6px 0;color:#fbbf24">Target poora hua! Coins jeetne ke liye <a href="${href('account.html')}">Login karein</a>.</div>`;
        } else {
          try {
            const res = await api.rpc('arcade_game_claim', { p_game_id: g.id, p_score: score, p_duration_ms: durMs });
            if (res?.won) {
              prizeMsg = `<div style="margin:8px 0;padding:8px 10px;border-radius:10px;background:rgba(245,158,11,.18);color:#fde68a;font-weight:800">🎉 Mubarak! Aap #${res.place} Winner bane — +${res.coins} coins wallet mein add ho gaye! Neeche apna photo add karein.</div>`;
              drawPrizeUI();
            } else if (res?.reason === 'already_won_this_week') {
              prizeMsg = `<div class="tiny muted" style="margin:6px 0">Is hafte aap is game mein pehle hi coins jeet chuke ho.</div>`;
            } else if (res?.reason === 'winners_decided') {
              prizeMsg = `<div class="tiny muted" style="margin:6px 0">Is hafte ke 3 winners poore ho chuke hain. Agle hafte phir try karein!</div>`;
            }
          } catch {}
        }
      }
      const ov = document.createElement('div'); ov.className = 'arc-over'; ov.setAttribute('role', 'dialog');
      ov.innerHTML = `<div class="arc-over-card"><div class="arc-over-k">Game over</div><div class="arc-over-score">${fmt(score)}</div>${isBest ? '<div class="arc-newbest">🏆 Naya best!</div>' : `<div class="tiny muted">Best ${fmt(Math.max(prev, score))}</div>`}${prizeMsg}<button class="btn" type="button" id="arc-again">Phir khelo</button></div>`;
      stage.appendChild(ov); ov.querySelector('#arc-again').onclick = () => start();
      requestAnimationFrame(() => ov.classList.add('show'));
    },
    best: () => getBest(g.id),
  };
  const start = () => {
    if (cur && cur.destroy) cur.destroy();
    startedAt = Date.now();
    stage.innerHTML = ''; $('#arc-score').textContent = '0';
    cur = mod.mount(stage, gameApi) || null;
  };
  $('#arc-restart').onclick = start;
  window.addEventListener('pagehide', () => cur && cur.destroy && cur.destroy(), { once: true });
  start();
}
