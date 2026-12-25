'use strict';
/* =====================================================================
   Extra life for the picture: the Twin, the train, light trails, burned ground, wet streets,
   storm light, posters on the roofs, and how the camera feels
   ===================================================================== */
let cityHeat = 0;       // 0..1, follows the Swing of the player. The city gets brighter and moves faster.
let rushLevel = 0;      // 0..1, speed lines in slow moments

let exposure = 1;        // like a camera: many bright effects at the same time make the glow softer, so you can still see the heroes
function updateJuice(dt) {
  let bright = 0;
  for (const f of state.fx) bright += f.type === 'flash' ? 9 : f.type === 'beam' || f.type === 'bolt' || f.type === 'pillar' ? 6 : f.type === 'ring' || f.type === 'slash' ? 3 : f.type === 'ripple' || f.type === 'debris' ? 0 : 0.35;
  exposure += (1 - 0.6 * clamp((bright - 18) / 130, 0, 1) - exposure) * Math.min(1, dt * 14);
  const f = state.flow, want = state.mode === 'play' && !state.over ? clamp(f.v / 100, 0, 1) : 0.25;
  cityHeat += (want - cityHeat) * Math.min(1, dt * 2);
  rushLevel += ((state.slow > 0 && !reducedMotion ? 0.8 : 0) - rushLevel) * Math.min(1, dt * 12);
  cam.punch *= Math.exp(-dt * 6); cam.kx *= Math.exp(-dt * 13); cam.ky *= Math.exp(-dt * 13);
  updateStorm(dt); updateRedMoon(dt);
  if (stands()) return;
  if (state.train.on && Math.abs(cam.x - MID_X) < 1100) state.shake = Math.max(state.shake, 0.3);
  for (const h of state.heroes) if (h.alive && h.moving && !h.hidden && h.walk - (h.stepAt || 0) > 46) { h.stepAt = h.walk; state.fx.push({ type: 'ripple', x: h.x, y: h.y, life: 0.5, t: 0 }); }     // steps on the wet street
}
// Does the match stand still now? A match with friends never does.
const stands = () => !net.on && (ui.paused || !!ui.offer || !!ui.intro);

/* ---------- storm: lightning in the clouds, and search lights ---------- */
const storm = { next: 12, flash: 0, again: 0 };
function updateStorm(dt) {
  storm.flash = Math.max(0, storm.flash - dt * 3.2);
  if (!settings.flashes || reducedMotion || (ui.paused && !net.on)) return;
  storm.next -= dt;
  if (storm.again > 0 && (storm.again -= dt) <= 0) storm.flash = 0.8;
  if (storm.next < 0) { storm.next = rand(16, 38); storm.flash = 0.6; storm.again = 0.14; setTimeout(() => sfx('thunder'), 700); }
}
function extraLights(spot) {
  const t = clock();
  for (let i = 0; i < 3; i++) spot(MID_X + Math.sin(t * 0.11 + i * 2.1) * (1500 + i * 500), LANE_MID_Y + Math.sin(t * 0.17 + i * 1.7) * 900, 300, '#e6dcc0', 0.3 * power);
  parkSpots(spot);
  for (const s of state.trails) if (((s.x / 34) | 0) % 2) spot(s.x, s.y, 130, s.h.look.accent, 0.5 * clamp(s.until - state.time, 0, 1));
  const r = state.train;
  if (r.on) for (let i = -1; i < 6; i++) { const y = r.y - r.dir * i * 260; spot(trackX(y), y, i < 0 ? 430 : 260, i < 0 ? '#eafff0' : '#9fe0bc', i < 0 ? 0.55 : 0.3); }
  else if (r.warned) for (const l of LANES) spot(MID_X, laneY(MID_X, l), 380, '#ff5a3a', 0.35 + 0.35 * Math.sin(t * 9));
  for (const f of state.fx) if (f.type === 'muzzle') spot(f.x, f.y, 160, f.color, 0.45); else if (f.type === 'sunset') spot(f.x, f.y, 900, '#ffa070', 0.8 * Math.min(1, f.t * 2, (f.life - f.t) * 1.2));
}

/* ---------- wet streets: water on the ground mirrors the light that is near it ----------
   It uses the light of the picture before this one, so it can lie under the units. */
let wetTile = null, wetCanvas = null, wctx = null;
function makeWetTile() {
  const N = 256, c = makeCanvas(N, N), g = c.getContext('2d'), img = g.createImageData(N, N), R = seeded(4242), oct = [5, 11, 23].map(n => ({ n, v: Array.from({ length: n * n }, R) }));
  const smooth = k => k * k * (3 - 2 * k);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let sum = 0, amp = 0.6;
    for (const o of oct) {
      const u = x / N * o.n, v = y / N * o.n * 1.7 % o.n, x0 = u | 0, y0 = v | 0, x1 = (x0 + 1) % o.n, y1 = (y0 + 1) % o.n, a = smooth(u - x0), b = smooth(v - y0);
      sum += amp * lerp(lerp(o.v[y0 * o.n + x0], o.v[y0 * o.n + x1], a), lerp(o.v[y1 * o.n + x0], o.v[y1 * o.n + x1], a), b); amp *= 0.5;
    }
    img.data[(y * N + x) * 4 + 3] = clamp((sum - 0.55) * 5, 0, 1) * 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}
function drawWet() {
  if (!quality.light) { ctx.fillStyle = 'rgba(11,9,9,.42)'; ctx.fillRect(cam.x - view.w / 2 - 80, cam.y - view.h / 2 - 80, view.w + 160, view.h + 160); return; }       // low quality has no light map, but it is still night
  if (!lightCanvas) return;
  const D = 5, w = Math.ceil(view.cw / D), h = Math.ceil(view.ch / D), k = view.scale / D;
  if (!wetTile) wetTile = makeWetTile();
  if (!wetCanvas || wetCanvas.width !== w || wetCanvas.height !== h) { wetCanvas = makeCanvas(w, h); wctx = wetCanvas.getContext('2d'); }
  const g = wctx, S = 620 * k;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'copy'; g.drawImage(lightCanvas, 0, -h * 0.03, w, h * 1.06);
  g.globalCompositeOperation = 'multiply'; g.drawImage(lightCanvas, 0, h * 0.02, w, h * 0.98);       // more contrast: only strong light is mirrored
  g.globalCompositeOperation = 'destination-in';
  const p = g.createPattern(wetTile, 'repeat'), z = S / 256;
  p.setTransform(new DOMMatrix([z, 0, 0, z, w / 2 - cam.x * k, h / 2 - cam.y * k]));
  g.fillStyle = p; g.fillRect(0, 0, w, h);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.24;
  ctx.drawImage(wetCanvas, cam.x - view.w / 2, cam.y - view.h / 2, view.w * (w * D / view.cw), view.h * (h * D / view.ch));
  ctx.restore();
}

/* ---------- burned ground ---------- */
function drawDecals(x0, x1) {
  const t = state.time;
  for (const d of state.decals) {
    const age = t - d.at, a = clamp((16 - age) / 6, 0, 1);
    if (a <= 0 || d.x < x0 - 200 || d.x > x1 + 200) continue;
    ctx.globalAlpha = 0.62 * a; ctx.drawImage(glowSprite('#080706'), d.x - d.r * 1.2, d.y - d.r, d.r * 2.4, d.r * 2);
    ctx.globalAlpha = 1;
    if (age < 1.6) glow(d.x, d.y, d.r * 0.8, '#ff6a2e', 0.5 * (1 - age / 1.6));
  }
  while (state.decals.length && t - state.decals[0].at > 16) state.decals.shift();
}

/* ---------- trails of cold fire ---------- */
function drawTrails() {
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const s of state.trails) {
    const a = clamp((s.until - state.time) / 1.2, 0, 1), c = s.h.look.accent;
    line(s.x, s.y, s.x2, s.y2, rgba(c, 0.2 * a), 26); line(s.x, s.y, s.x2, s.y2, rgba(c, 0.55 * a), 6);
    const w = Math.sin(clock() * 9 + s.x * 0.13), q = 12 + 9 * w; ctx.fillStyle = rgba(c, 0.6 * a); ctx.beginPath(); ctx.moveTo(s.x - 6, s.y + 4); ctx.quadraticCurveTo(s.x - 5, s.y - q * 0.5, s.x + w * 5, s.y - q - 6); ctx.quadraticCurveTo(s.x + 7, s.y - q * 0.4, s.x + 6, s.y + 4); ctx.fill();      // small flames
  }
  ctx.globalCompositeOperation = 'source-over';
}

/* ---------- the Twin ---------- */
const twinLook = team => { const t = TEAM[team]; return { armor: mix('#14100c', t.main, 0.3), cloth: mix('#14100c', t.main, 0.5), accent: t.light, hair: mix('#14100c', t.main, 0.75), visor: '#ffffff' }; };
const TWIN_LOOKS = [twinLook(DAWN), twinLook(DUSK)];
function drawTwin(u) {
  const t = TEAM[u.team], time = clock(), r = u.r, mine = u.owner === state.player, wait = u.clock < 0, k = clamp(u.clock / u.len, 0, 1);
  const flicker = reducedMotion ? 1 : 0.86 + 0.14 * Math.sin(time * 31 + u.id) - (Math.sin(time * 7.3 + u.id * 3) > 0.93 ? 0.35 : 0);
  disc(u.x, u.y, r + 14, 'rgba(17,13,10,.55)'); glow(u.x, u.y, r * 2.6, t.main, 0.16);
  // time ring: how much of the film is left
  ctx.strokeStyle = rgba(t.main, 0.25); ctx.lineWidth = 5; circle(u.x, u.y, r + 17); ctx.stroke();
  ctx.strokeStyle = mine ? '#ffffff' : t.light; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(u.x, u.y, r + 17, -Math.PI / 2 + TAU * k, Math.PI * 1.5); ctx.stroke();
  const fly = flightHeight(u);
  const figure = (dx, alpha, add) => {
    ctx.save(); ctx.globalAlpha = alpha * (wait ? 0.4 : 1); if (add) ctx.globalCompositeOperation = 'lighter';
    ctx.translate(px(u.x, fly) + dx, py(u.y, fly) - fly * 0.25); ctx.rotate(u.facing); ctx.scale(1.14 * u.scale, 1.14 * u.scale);
    heroFigure(u.def.id, TWIN_LOOKS[u.team], r / u.scale * (u.scale > 1 ? 1.1 : 1), { time, walk: u.walk, moving: u.moving, car: u.def.id === 'dev' && !!u.dash, swing: u.swing, cast: state.time - (u.castAt || -9) < 0.25, flash: u.flash > 0.04, skin: t.light, flip: u.id % 2 ? 1 : -1, air: fly > 0, love: u.def.id === 'charmer' ? loveOf(u.owner) : 0 });
    ctx.restore();
  };
  const slip = reducedMotion ? 0 : Math.sin(time * 9 + u.id) > 0.8 ? rand(-9, 9) : 0;
  figure(-15 - slip, 0.2, false); figure(slip, 0.82 * flicker, false); figure(-7 - slip, 0.1, true);          // like an old photo that was taken twice
  // cold smoke goes up from the ghost
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) { const q = (time * 0.55 + i / 5 + u.id * 0.13) % 1, x = u.x + Math.sin(i * 2.6) * r * 0.75, y = u.y - q * 62; ctx.strokeStyle = rgba(t.light, 0.42 * Math.sin(q * Math.PI)); ctx.lineWidth = 3.4 * (1 - q) + 1; ctx.beginPath(); ctx.moveTo(x + Math.sin(q * 7 + i) * 7, y); ctx.quadraticCurveTo(x + Math.sin(q * 7 + i + 1) * 11, y - 11, x + Math.sin(q * 7 + i + 2) * 7, y - 23); ctx.stroke(); }
  ctx.restore();
  if (stunned(u)) drawStun(u);
}
// Where the Twin will come out, and the way it will go. Only the player sees this.
function drawMemory() {
  const p = state.player;
  if (!p || !p.alive || p.level < UNLOCK.twin || p.twinCd > 0 || liveTwin(p) || state.over) return;
  const f = p.tape.f, c = TEAM[DAWN].main;
  if (f.length < 20) return;
  const a = f[0];
  if (Math.hypot(a.x - p.x, a.y - p.y) > 60) {
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = rgba(c, 0.5);
    for (let i = 6; i < f.length - 6; i += 5) { circle(f[i].x, f[i].y, 2.6); ctx.fill(); }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.save(); ctx.globalAlpha = 0.24; ctx.translate(a.x, a.y); ctx.rotate(a.a); ctx.scale(1.14 * p.scale, 1.14 * p.scale);
  heroFigure(p.def.id, TWIN_LOOKS[DAWN], p.def.base.r, { time: 0, walk: 0, moving: false, swing: 0, skin: TEAM[DAWN].light }); ctx.restore();
  ctx.strokeStyle = rgba(c, 0.6); ctx.lineWidth = 2; ctx.setLineDash([5, 8]); ctx.lineDashOffset = clock() * 20; circle(a.x, a.y, p.r + 12); ctx.stroke(); ctx.setLineDash([]);
}

/* ---------- the Night Express ---------- */
function drawTrack(x0, x1) {
  const r = state.train, time = clock();
  if (x0 > MID_X + 200 || x1 < MID_X - 200 || (!r.on && !r.warned)) return;
  const on = 0.5 + 0.5 * Math.sin(time * 11);
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath(); for (let y = BAND_TOP - 260; y <= BAND_BOTTOM + 260; y += 40) ctx.lineTo(trackX(y) - TRAIN.half - 14, y); for (let y = BAND_BOTTOM + 260; y >= BAND_TOP - 260; y -= 40) ctx.lineTo(trackX(y) + TRAIN.half + 14, y); ctx.closePath();
  ctx.fillStyle = `rgba(255,60,50,${0.1 + 0.12 * on})`; ctx.fill(); ctx.strokeStyle = `rgba(255,90,70,${0.5 + 0.5 * on})`; ctx.lineWidth = 4; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,120,.85)'; ctx.lineWidth = 8; ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  for (let i = 0; i < 16; i++) { const y = ((i * 190 + time * 620) % (WORLD_H + 240)) - 120, Y = r.dir > 0 ? y : WORLD_H - y, X = trackX(Y); ctx.beginPath(); ctx.moveTo(X - 30, Y - r.dir * 22); ctx.lineTo(X, Y); ctx.lineTo(X + 30, Y - r.dir * 22); ctx.stroke(); }
  ctx.globalCompositeOperation = 'source-over';
  for (const l of LANES) for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = MID_X + sx * 150, y = laneY(MID_X, l) + sy * 122; disc(x, y, 9, '#14110e'); glow(x, y, 60, '#ff4a2e', (Math.sin(time * 14) * sx > 0 ? 1 : 0.15)); }
}
function drawTrain() {
  const r = state.train, z = 34, time = clock();
  if (!r.on || Math.abs(cam.x - MID_X) > view.w / 2 + 300) return;
  const cars = 6, L = 236, at = y => ({ x: px(trackX(y), z), y: py(y, z) });
  // light of the front lamps on the street
  const n = r.y, g = ctx.createLinearGradient(0, n, 0, n + r.dir * 620); g.addColorStop(0, 'rgba(222,255,232,.2)'); g.addColorStop(1, 'rgba(222,255,232,0)');
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; const X = trackX(n); ctx.beginPath(); ctx.moveTo(X - 34, n); ctx.lineTo(X - 170, n + r.dir * 620); ctx.lineTo(X + 170, n + r.dir * 620); ctx.lineTo(X + 34, n); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  for (let i = cars - 1; i >= 0; i--) {
    const yc = r.y - r.dir * (L * 0.5 + i * (L + 12)), a = at(yc - 100), b = at(yc + 100), c = at(yc);
    if (c.y < cam.y - view.h / 2 - 260 || c.y > cam.y + view.h / 2 + 260) continue;
    shadow(trackX(yc) + 16, yc, 62, L * 0.52, 0.5);
    glow(trackX(yc), yc, 210, '#8ff0b8', 0.16, 0.9);
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(Math.atan2(b.x - a.x, a.y - b.y) + (r.dir > 0 ? Math.PI : 0));       // the front looks up (-y) in this space
    const w = 50 * up(z), h = L / 2 * up(z);
    if (i === 0) {          // the engine: a long boiler, a chimney, brass rings, and the cabin at the back
      shape([-w * 0.8, h * 0.9, -w * 0.8, -h * 0.84, -w * 0.5, -h, w * 0.5, -h, w * 0.8, -h * 0.84, w * 0.8, h * 0.9], '#1b1917', INK, 6);
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { ctx.fillStyle = INK; ctx.fillRect(s * w * 0.86 - 7, -h * 0.72 + k * h * 0.36, 14, h * 0.3); ctx.fillStyle = '#7d6c50'; ctx.fillRect(s * w * 0.86 - 4, -h * 0.72 + k * h * 0.36 + ((time * 300) % (h * 0.24)), 8, 5); }
      const b = ctx.createLinearGradient(-w * 0.6, 0, w * 0.6, 0); b.addColorStop(0, '#171513'); b.addColorStop(0.38, '#6c675a'); b.addColorStop(1, '#141210'); ctx.beginPath(); ctx.roundRect(-w * 0.58, -h * 0.97, w * 1.16, h * 1.34, w * 0.3); ctx.fillStyle = b; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#b08d4e'; for (const k of [-0.56, -0.2, 0.16]) ctx.fillRect(-w * 0.58, k * h, w * 1.16, 5);
      disc(0, -h * 0.74, w * 0.27, INK); disc(0, -h * 0.74, w * 0.2, '#b08d4e'); disc(0, -h * 0.74, w * 0.14, '#050404'); disc(0, -h * 0.02, w * 0.16, '#b08d4e');
      shape([-w, h, -w, h * 0.36, w, h * 0.36, w, h], '#2b2621', INK, 5); ctx.fillStyle = '#c8ffd8'; for (const s of [-1, 1]) ctx.fillRect(s * w * 0.55 - 11, h * 0.42, 22, 8);
      disc(0, -h * 0.99, 13, '#b08d4e'); disc(0, -h * 0.99, 9, '#f2fff4');
      ctx.restore(); glow(c.x, c.y + r.dir * h, 66, '#d8ffe4', 0.7);
      for (let k = 0; k < 7; k++) puff(c.x + Math.sin(k * 2.2 + time * 3) * 16, c.y + r.dir * (h * 0.7 - k * 62), 46 + k * 15, 0.34 - k * 0.035, true);
      if (!stands() && Math.random() < 0.5) state.fx.push({ type: 'spark', x: trackX(yc) + pick([-46, 46]), y: yc, vx: rand(-160, 160), vy: -r.dir * rand(100, 500), life: 0.3, t: 0, color: '#c8ffd8', size: 4 });
      continue;
    }
    shape([-w, h, -w, -h, w, -h, w, h], '#2b2621', INK, 6);
    ctx.fillStyle = '#3f3a30'; ctx.fillRect(-w * 0.62, -h * 0.9, w * 1.24, h * 1.8); ctx.strokeStyle = '#b08d4e'; ctx.lineWidth = 2; ctx.strokeRect(-w * 0.62, -h * 0.9, w * 1.24, h * 1.8); ctx.fillStyle = '#1d1915'; for (let k = -2; k <= 2; k++) ctx.fillRect(-w * 0.3, k * h * 0.36 - 11, w * 0.6, 22);
    ctx.fillStyle = '#c8ffd8'; for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) ctx.fillRect(s * w * 0.86 - 4, k * h * 0.27 - 11, 8, 22);
    ctx.restore();
    if (!stands() && Math.random() < 0.5) state.fx.push({ type: 'spark', x: trackX(yc) + pick([-46, 46]), y: yc, vx: rand(-160, 160), vy: -r.dir * rand(100, 500), life: 0.3, t: 0, color: '#c8ffd8', size: 4 });
  }
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i++) { const y = r.y - r.dir * ((i * 137 + time * 2200) % TRAIN.length), s = i % 2 ? 1 : -1, x = trackX(y) + s * (62 + (i * 13) % 30); line(x, y, x, y - r.dir * 150, 'rgba(200,255,218,.28)', 3); }
  ctx.globalCompositeOperation = 'source-over';
}

/* ---------- big posters on the roofs: they show what happens in the match ---------- */
const BOARDS = BLOCKS.filter(b => b.w >= 330 && true).map((b, i) => ({ b, i, x: b.x + b.w / 2, y: b.y + b.h / 2, z: b.z + 34, w: Math.min(330, b.w - 40), page: -1, key: '', c: null, turn: -9 }));
const ADS = [['Twin & Sons', 'Be in two places at once', '#8c2f1c'], ['Spook Cola', 'Now with real sugar*', '#7a1f22'], ['Lost Cat', 'Black. Answers to the name Lucifer', '#241c16'], ['Hotel Eternal', 'Sleep when you win', '#33475a'], ['Night Express', 'We do not stop', '#24503a'], ['Dr. Mortis', 'New hearts while you wait', '#5c1624'], ['Midnight Apple', 'One bite is enough', '#6a2a1a'], ['Madame Zora', 'She knows why you are here', '#40306a']];
const faceImages = {};
function faceImage(h) {
  const key = h.def.id + h.look.accent;
  if (!faceImages[key]) { const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(faceOf(h.def.id, h.look).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="136" height="164" ')); faceImages[key] = img; }
  return faceImages[key];
}
function boardPage(q, turn) {
  const top = state.heroes.filter(h => h.kills > 0).sort((a, b) => b.streak - a.streak || b.kills - a.kills)[0], k = (turn + q.i) % 4;
  if (k === 0 && top) return { kind: 'wanted', h: top, key: 'w' + top.id + top.streak + top.kills };
  if (k === 2 && state.night) return { kind: 'text', a: 'Wave ' + state.night.wave, b: 'Lock your doors. Hold the line', c: '#7a1f22', key: 'n' + state.night.wave };
  if (k === 2) { const s = t => state.heroes.reduce((n, h) => n + (h.team === t ? h.kills : 0), 0); return { kind: 'score', a: s(DAWN), b: s(DUSK), key: 's' + s(DAWN) + '-' + s(DUSK) }; }
  const ad = ADS[(turn * 5 + q.i * 2) % ADS.length];
  return { kind: 'text', a: ad[0], b: ad[1], c: ad[2], key: 'a' + ad[0] };
}
function paintBoard(q, page) {
  const W = 480, H = 250, c = q.c || (q.c = makeCanvas(W, H)), g = c.getContext('2d'), ink = '#241a12', R = seeded(q.i * 31 + 7);
  g.globalAlpha = 1; g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
  // old paper with dirty edges
  g.fillStyle = '#9a8860'; g.fillRect(0, 0, W, H); const v = g.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 290); v.addColorStop(0, 'rgba(232,212,166,.34)'); v.addColorStop(1, 'rgba(52,34,18,.62)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(60,40,22,.1)'; for (let i = 0; i < 26; i++) { const r = 6 + R() * 34; g.beginPath(); g.arc(R() * W, R() * H, r, 0, TAU); g.fill(); }
  const fit = (text, x, y, size, max, color, font, weight) => { const set = s => { g.font = `${weight || 400} ${s}px ${font || FONT_SIGN}`; }; set(size); const w = g.measureText(text).width; if (w > max) set(size * max / w); g.fillStyle = color; g.fillText(text, x, y); };
  const rule = (x, y, w, h) => { g.fillStyle = ink; g.fillRect(x, y, w, h || 2); };
  if (page.kind === 'wanted') {
    const h = page.h, t = TEAM[h.team], img = faceImage(h);
    g.fillStyle = mix(t.main, '#8a7550', 0.5); g.fillRect(20, 20, 172, 210); if (img.complete && img.naturalWidth) g.drawImage(img, 20, 20, 172, 210); else q.key = '';
    g.fillStyle = 'rgba(120,84,40,.24)'; g.fillRect(20, 20, 172, 210); g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(20, 20, 172, 210);
    fit('WANTED', 335, 52, 60, 250, '#7a1f16'); rule(212, 86, 246, 3); fit(h === state.player ? 'You' : h.def.name, 335, 126, 54, 240, ink); fit('dead or alive', 335, 166, 22, 240, ink, FONT, 600); fit(`${killGold(h.level) + BOUNTY * clamp(h.streak - 1, 0, 5)} dollars`, 335, 204, 36, 240, '#7a1f16', FONT_BIG, 700);
  } else if (page.kind === 'score') {          // the front page of the newspaper
    fit('The Midnight Apple Times', W / 2, 36, 38, W - 50, ink); rule(20, 60, W - 40, 3); rule(20, 66, W - 40, 1); fit('WAR FOR THE NIGHT', W / 2, 88, 26, W - 70, ink, FONT_BIG, 700); rule(20, 106, W - 40, 1);
    fit(String(page.a), 128, 164, 92, 160, '#8f4f0c', FONT_BIG, 700); fit(String(page.b), 352, 164, 92, 160, '#4b2a86', FONT_BIG, 700); fit('Dawn', 128, 224, 24, 120, ink, FONT_BIG, 700); fit('Dusk', 352, 224, 24, 120, ink, FONT_BIG, 700); fit('to', 240, 168, 32, 60, ink, FONT, 600);
  } else {
    fit(page.a, W / 2, 104, 74, W - 74, page.c); rule(W / 2 - 90, 148, 180, 2); fit(page.b, W / 2, 182, 30, W - 80, ink, FONT, 600);
    for (const s of [-1, 1]) { g.fillStyle = page.c; g.beginPath(); for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + (i - 3) * 0.2; g.moveTo(W / 2 + s * 0, 46); g.lineTo(W / 2 + Math.cos(a) * 200 * 0.5, 46 + Math.sin(a) * 34); g.lineTo(W / 2 + Math.cos(a + 0.07) * 200 * 0.5, 46 + Math.sin(a + 0.07) * 34); } g.fill(); }
  }
  g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(9, 9, W - 18, H - 18); g.lineWidth = 9; g.strokeStyle = '#2c221a'; g.strokeRect(0, 0, W, H);
}
function drawBoards(x0, x1) {
  const time = clock();
  for (const q of BOARDS) {
    if (q.x < x0 - 420 || q.x > x1 + 420) continue;
    const turn = Math.floor(time / 5.5 + q.i * 0.31), page = boardPage(q, turn);
    if (page.key !== q.key) { q.key = page.key; q.turn = time; paintBoard(q, page); }
    const k = up(q.z), X = px(q.x, q.z), Y = py(q.y, q.z), w = q.w * k, h = w * 250 / 480, a = flick(), fresh = clamp(1 - (time - q.turn) * 3, 0, 1);
    if (Y < cam.y - view.h / 2 - 200 || Y > cam.y + view.h / 2 + 200) continue;
    ctx.globalAlpha = (0.42 + 0.5 * a);
    if (fresh > 0 && !reducedMotion) ctx.drawImage(q.c, 0, 0, 480, 250 * (1 - fresh * fresh), X - w / 2, Y - h / 2, w, h * (1 - fresh * fresh));          // a new poster rolls down
    else ctx.drawImage(q.c, X - w / 2, Y - h / 2, w, h);
    ctx.globalAlpha = 1; glow(X, Y, w * 0.75, '#ffd9a0', (0.1 + 0.04 * beat()) * a, 0.6);
  }
}

/* ---------- the film on the screen: what the Twin would do again ---------- */
function drawTape() {
  const c = el.tape, p = state.player, D = Math.min(2, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
  if (!W || !p) return;
  if (c.width !== Math.round(W * D) || c.height !== Math.round(H * D)) { c.width = Math.round(W * D); c.height = Math.round(H * D); }
  const g = c.getContext('2d'), live = liveTwin(p), mem = live ? live.len : memoryOf(p), from = live ? live.start : state.time - mem, X = t => 6 + (t - from) / mem * (W - 12), ready = live || p.twinCd <= 0;
  const frames = live ? live.frames : p.tape.f, events = live ? live.events : p.tape.e;
  g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); g.globalAlpha = ready ? 1 : 0.45;
  g.fillStyle = 'rgba(20,16,13,.9)'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(241,230,204,.34)'; for (let x = 4; x < W - 4; x += 11) { g.fillRect(x, 1.5, 5, 2.5); g.fillRect(x, H - 4, 5, 2.5); }       // holes of the film
  g.fillStyle = 'rgba(233,196,106,.5)';             // how fast you moved
  for (let i = 1; i < frames.length; i += 2) { const a = frames[i - 1], b = frames[i], v = clamp(Math.hypot(b.x - a.x, b.y - a.y) / 20, 0, 1), h = 1.5 + v * 7; g.fillRect(X(b.t), H - 6 - h, 2, h); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const e of events) {
    const x = X(e.t); if (x < 6) continue;
    if (e.kind === 'attack') { g.fillStyle = !e.tgt ? '#ff6a4a' : '#f1e6cc'; g.fillRect(x - 1, 6, 2.5, 9); continue; }
    g.fillStyle = e.kind === 'cast' && p.def.abilities[e.i].ult ? BRASS : '#f0eadc'; g.fillRect(x - 8, 3, 16, 15); g.fillStyle = '#15120e'; g.font = `700 12px ${FONT}`; g.fillText(e.kind === 'cast' ? keyName(e.i)[0] : keyName(4)[0], x, 11.5);
  }
  if (!events.length && !live) { g.fillStyle = '#cec6b7'; g.font = `600 14px ${FONT}`; g.fillText('Your last 5 seconds', W / 2, 12); }
  if (live) { const x = X(live.start + Math.max(0, live.clock)); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 0, x, H); g.fillStyle = '#fff'; g.fillRect(x - 1, 0, 3, H); }
  g.globalAlpha = 1; g.strokeStyle = live ? '#ffffff' : ready ? BRASS : '#51443a'; g.lineWidth = 1.5; g.strokeRect(0.75, 0.75, W - 1.5, H - 1.5);
}

/* ---------- more effects (see drawFx in units.js) ---------- */
function drawExtraFx(f, k) {
  if (f.type === 'voxel') {
    if (f.t < 0) return;
    const s = f.size * (1 - k * 0.6), x = px(f.x, f.z), y = py(f.y, f.z); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - k) * (Math.random() < 0.12 ? 0.3 : 1); disc(x, y, s * 0.55, f.color); ctx.globalAlpha *= 0.3; disc(x, y, s * 1.2, f.color);          // sparks of ash
  } else if (f.type === 'muzzle') {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(f.x, f.y); ctx.rotate(f.a); ctx.globalAlpha = 1 - k; shape([0, -7, 34, 0, 0, 7, -5, 0], '#ffffff'); shape([0, -3, 12, -19, 9, 0, 12, 19, 0, 3], f.color); ctx.restore(); glow(f.x, f.y, 34, f.color, (1 - k) * 0.6);
  } else if (f.type === 'glitch') {
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + k * 3, d = f.r * (0.2 + k * 1.1); ctx.globalAlpha = (1 - k) * 0.8; ctx.strokeStyle = i % 3 ? f.color : '#ffffff'; ctx.lineWidth = 5 * (1 - k) + 1; ctx.beginPath(); ctx.arc(f.x, f.y, d + (i % 3) * 7, a, a + 0.5); ctx.stroke(); }          // smoke that turns
  } else if (f.type === 'ripple') {
    ctx.globalAlpha = (1 - k) * 0.4; ctx.strokeStyle = '#ece3cf'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(f.x, f.y, 5 + 20 * k, (5 + 20 * k) * 0.75, 0, 0, TAU); ctx.stroke();
  }
}
