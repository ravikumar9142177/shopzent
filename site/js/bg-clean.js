// Client-side automatic background cleaner for Category photos (transparent PNG cutout + auto-crop).
// Works instantly in the browser on uniform/light/studio backgrounds with smooth edge feathering.
export async function cleanImageBackground(file, opts = {}) {
  const tol = opts.tolerance ?? 38;
  const feather = opts.feather ?? 16;
  const maxDim = opts.maxDim ?? 480;

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('Image load failed'));
      i.src = url;
    });

    const scale0 = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(1, Math.round((img.naturalWidth || 1) * scale0));
    const h = Math.max(1, Math.round((img.naturalHeight || 1) * scale0));

    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    // Sample border pixels to estimate background colour (median R, G, B)
    const rs = [], gs = [], bs = [];
    const stepX = Math.max(1, Math.floor(w / 14));
    const stepY = Math.max(1, Math.floor(h / 14));
    const pushPx = (x, y) => {
      const k = (y * w + x) * 4;
      if (d[k + 3] > 20) { rs.push(d[k]); gs.push(d[k + 1]); bs.push(d[k + 2]); }
    };
    for (let x = 0; x < w; x += stepX) { pushPx(x, 0); pushPx(x, h - 1); }
    for (let y = 0; y < h; y += stepY) { pushPx(0, y); pushPx(w - 1, y); }
    if (!rs.length) return file; // already transparent

    const med = (arr) => { arr.sort((a, b) => a - b); return arr[arr.length >> 1]; };
    const bgR = med(rs), bgG = med(gs), bgB = med(bs);

    const nPx = w * h;
    const dist = new Float32Array(nPx);
    for (let i = 0; i < nPx; i++) {
      const k = i * 4;
      const dr = d[k] - bgR, dg = d[k + 1] - bgG, db = d[k + 2] - bgB;
      dist[i] = Math.sqrt(dr * dr + dg * dg + db * db);
    }

    // BFS flood-fill from border pixels matching background
    const visited = new Uint8Array(nPx);
    const bgMask = new Uint8Array(nPx);
    const queue = new Int32Array(nPx);
    let qh = 0, qt = 0;

    const trySeed = (x, y) => {
      const idx = y * w + x;
      if (!visited[idx] && (d[idx * 4 + 3] < 20 || dist[idx] <= tol * 1.45)) {
        visited[idx] = 1; bgMask[idx] = 1; queue[qt++] = idx;
      }
    };
    for (let x = 0; x < w; x++) { trySeed(x, 0); trySeed(x, h - 1); }
    for (let y = 0; y < h; y++) { trySeed(0, y); trySeed(w - 1, y); }

    while (qh < qt) {
      const idx = queue[qh++];
      const cx = idx % w, cy = (idx - cx) / w;
      const ck = idx * 4;
      const cr = d[ck], cg = d[ck + 1], cb = d[ck + 2];
      const nbrs = [];
      if (cx > 0) nbrs.push(idx - 1);
      if (cx + 1 < w) nbrs.push(idx + 1);
      if (cy > 0) nbrs.push(idx - w);
      if (cy + 1 < h) nbrs.push(idx + w);
      for (let j = 0; j < nbrs.length; j++) {
        const ni = nbrs[j];
        if (visited[ni]) continue;
        const dbBg = dist[ni];
        const nk = ni * 4;
        const dnb = Math.hypot(d[nk] - cr, d[nk + 1] - cg, d[nk + 2] - cb);
        if (dbBg <= tol || (dbBg <= tol * 1.6 && dnb <= 18)) {
          visited[ni] = 1; bgMask[ni] = 1; queue[qt++] = ni;
        }
      }
    }

    // Guard: don't erase >92% of pixels
    if (qt / nPx > 0.92) return file;

    // Apply alpha + soft 1px edge feathering + find tight subject bounding box
    let minX = w, minY = h, maxX = 0, maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const k = idx * 4;
        if (bgMask[idx]) {
          d[k + 3] = 0;
        } else {
          const nearBg = (x === 0 || bgMask[idx - 1]) || (x + 1 === w || bgMask[idx + 1])
            || (y === 0 || bgMask[idx - w]) || (y + 1 === h || bgMask[idx + w]);
          if (nearBg && feather > 0) {
            const fade = Math.max(0.25, Math.min(1, (dist[idx] - tol) / feather));
            d[k + 3] = Math.round(d[k + 3] * fade);
          }
          if (d[k + 3] > 20) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
    }
    ctx.putImageData(imgData, 0, 0);

    // Center cropped subject cleanly into a 320x320 transparent PNG
    const outC = document.createElement('canvas');
    outC.width = 320; outC.height = 320;
    const octx = outC.getContext('2d');
    if (maxX > minX && maxY > minY) {
      const cw = maxX - minX + 1, ch = maxY - minY + 1;
      const target = 276;
      const sc = Math.min(target / cw, target / ch);
      const nw = Math.max(1, Math.round(cw * sc)), nh = Math.max(1, Math.round(ch * sc));
      octx.drawImage(c, minX, minY, cw, ch, Math.round((320 - nw) / 2), Math.round((320 - nh) / 2), nw, nh);
    } else {
      octx.drawImage(c, 0, 0, 320, 320);
    }

    const blob = await new Promise((res) => outC.toBlob(res, 'image/png'));
    if (!blob) return file;
    const baseName = (file.name || 'category').replace(/\.[^.]+$/, '');
    return new File([blob], `${baseName}-clean.png`, { type: 'image/png' });
  } finally {
    URL.revokeObjectURL(url);
  }
}
