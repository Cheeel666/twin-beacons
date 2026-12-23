'use strict';
/* =====================================================================
   Extra life for the picture: the Twin, the train, light trails, burned ground, wet streets,
   storm light, city screens, and how the camera feels
   ===================================================================== */
let cityHeat = 0;       // 0..1, follows the Flow of the player. The city gets brighter and moves faster.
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
  updateStorm(dt);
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
  for (let i = 0; i < 3; i++) spot(MID_X + Math.sin(t * 0.11 + i * 2.1) * (1500 + i * 500), LANE_MID_Y + Math.sin(t * 0.17 + i * 1.7) * 480, 300, '#9fc4ff', 0.34 * power);
  for (const s of state.trails) if (((s.x / 34) | 0) % 2) spot(s.x, s.y, 130, s.h.look.accent, 0.5 * clamp(s.until - state.time, 0, 1));
  const r = state.train;
  if (r.on) for (let i = -1; i < 6; i++) { const y = r.y - r.dir * i * 260; spot(trackX(y), y, i < 0 ? 430 : 260, i < 0 ? '#fff0cf' : '#ffc777', i < 0 ? 0.55 : 0.3); }
  else if (r.warned) spot(MID_X, LANE_MID_Y, 420, '#ff3b3b', 0.35 + 0.35 * Math.sin(t * 9));
  for (const f of state.fx) if (f.type === 'muzzle') spot(f.x, f.y, 160, f.color, 0.45); else if (f.type === 'sunset') spot(f.x, f.y, 900, '#ff8fb4', 0.8 * Math.min(1, f.t * 2, (f.life - f.t) * 1.2));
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
  if (!quality.light || !lightCanvas) return;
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
    ctx.globalAlpha = 0.62 * a; ctx.drawImage(glowSprite('#04050b'), d.x - d.r * 1.2, d.y - d.r, d.r * 2.4, d.r * 2);
    ctx.globalAlpha = 1;
    if (age < 1.6) glow(d.x, d.y, d.r * 0.8, '#ff6a2e', 0.5 * (1 - age / 1.6));
  }
  while (state.decals.length && t - state.decals[0].at > 16) state.decals.shift();
}

/* ---------- light trails ---------- */
function drawTrails() {
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
  for (const s of state.trails) {
    const a = clamp((s.until - state.time) / 1.2, 0, 1), c = s.h.look.accent;
    line(s.x, s.y, s.x2, s.y2, rgba(c, 0.22 * a), 26); line(s.x, s.y, s.x2, s.y2, rgba(c, 0.85 * a), 7); line(s.x, s.y, s.x2, s.y2, `rgba(255,255,255,${0.9 * a})`, 2.4);
  }
  ctx.globalCompositeOperation = 'source-over';
}

/* ---------- the Twin ---------- */
const twinLook = team => { const t = TEAM[team]; return { armor: mix('#060a1c', t.main, 0.3), cloth: mix('#060a1c', t.main, 0.5), accent: t.light, hair: mix('#060a1c', t.main, 0.75), visor: '#ffffff' }; };
const TWIN_LOOKS = [twinLook(DAWN), twinLook(DUSK)];
function drawTwin(u) {
  const t = TEAM[u.team], time = clock(), r = u.r, mine = u.owner === state.player, wait = u.clock < 0, k = clamp(u.clock / u.len, 0, 1);
  const flicker = reducedMotion ? 1 : 0.86 + 0.14 * Math.sin(time * 31 + u.id) - (Math.sin(time * 7.3 + u.id * 3) > 0.93 ? 0.35 : 0);
  disc(u.x, u.y, r + 14, 'rgba(5,8,24,.55)'); glow(u.x, u.y, r * 2.6, t.main, 0.16);
  // time ring: how much of the tape is left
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
  figure(slip, 0.92 * flicker, false); figure(-6 - slip, 0.1, true);
  // scan lines that move over the hologram
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = rgba(t.main, 0.4); ctx.lineWidth = 1.2; ctx.beginPath();
  for (let i = -5; i <= 5; i++) { const y = ((i * 7 + time * 26) % 77 + 77) % 77 - 38.5, w = Math.sqrt(Math.max(0, (r * 1.25) ** 2 - y * y)); ctx.moveTo(u.x - w, u.y + y); ctx.lineTo(u.x + w, u.y + y); }
  ctx.stroke(); ctx.restore();
  if (stunned(u)) drawStun(u);
}
// Where the Twin will come out, and the way it will go. Only the player sees this.
function drawMemory() {
  const p = state.player;
  if (!p || !p.alive || p.twinCd > 0 || liveTwin(p) || state.over) return;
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
  for (let i = 0; i < 16; i++) { const y = ((i * 120 + time * 620) % 1920) - 100, Y = r.dir > 0 ? y : WORLD_H - y, X = trackX(Y); ctx.beginPath(); ctx.moveTo(X - 30, Y - r.dir * 22); ctx.lineTo(X, Y); ctx.lineTo(X + 30, Y - r.dir * 22); ctx.stroke(); }
  ctx.globalCompositeOperation = 'source-over';
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = MID_X + sx * 165, y = LANE_MID_Y + sy * 150; disc(x, y, 9, '#0a0d1a'); glow(x, y, 60, '#ff2438', (Math.sin(time * 14) * sx > 0 ? 1 : 0.15)); }
}
function drawTrain() {
  const r = state.train, z = 34, time = clock();
  if (!r.on || Math.abs(cam.x - MID_X) > view.w / 2 + 300) return;
  const cars = 6, L = 236, at = y => ({ x: px(trackX(y), z), y: py(y, z) });
  // light of the front lamps on the street
  const n = r.y, g = ctx.createLinearGradient(0, n, 0, n + r.dir * 620); g.addColorStop(0, 'rgba(255,240,200,.18)'); g.addColorStop(1, 'rgba(255,244,210,0)');
  ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; const X = trackX(n); ctx.beginPath(); ctx.moveTo(X - 34, n); ctx.lineTo(X - 170, n + r.dir * 620); ctx.lineTo(X + 170, n + r.dir * 620); ctx.lineTo(X + 34, n); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  for (let i = cars - 1; i >= 0; i--) {
    const yc = r.y - r.dir * (L * 0.5 + i * (L + 12)), a = at(yc - 100), b = at(yc + 100), c = at(yc);
    if (c.y < cam.y - view.h / 2 - 260 || c.y > cam.y + view.h / 2 + 260) continue;
    shadow(trackX(yc) + 16, yc, 62, L * 0.52, 0.5);
    glow(trackX(yc), yc, 210, i % 2 ? '#1fe5ff' : '#ffb03d', 0.13, 0.9);
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(Math.atan2(b.x - a.x, a.y - b.y) + (r.dir > 0 ? Math.PI : 0));       // the front looks up (-y) in this space
    const w = 50 * up(z), h = L / 2 * up(z);
    if (i === 0) shape([-w, h, -w, -h * 0.5, -w * 0.55, -h, w * 0.55, -h, w, -h * 0.5, w, h], '#1b2140', INK, 6); else shape([-w, h, -w, -h, w, -h, w, h], '#1b2140', INK, 6);
    ctx.fillStyle = '#2a3260'; ctx.fillRect(-w * 0.62, -h * 0.9, w * 1.24, h * 1.8); ctx.fillStyle = '#10142a'; for (let k = -2; k <= 2; k++) ctx.fillRect(-w * 0.42, k * h * 0.36 - 11, w * 0.84, 22);
    ctx.fillStyle = '#ffe9b0'; for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) ctx.fillRect(s * w * 0.86 - 4, k * h * 0.27 - 11, 8, 22);
    ctx.fillStyle = i % 2 ? '#1fe5ff' : '#ff2e7e'; for (const s of [-1, 1]) ctx.fillRect(s * w * 0.7 - 2, -h * 0.96, 4, h * 1.92);
    if (i === 0) { ctx.fillStyle = '#0a0d1a'; ctx.fillRect(-w * 0.5, -h * 0.86, w, h * 0.2); ctx.fillStyle = '#ffffff'; for (const s of [-1, 1]) ctx.fillRect(s * w * 0.4 - 9, -h * 0.99, 18, 9); }
    ctx.restore();
    if (i === 0) for (const s of [-1, 1]) glow(c.x + s * 22, c.y + r.dir * h, 48, '#fff3cf', 0.6);
    if (!stands() && Math.random() < 0.5) state.fx.push({ type: 'spark', x: trackX(yc) + pick([-46, 46]), y: yc, vx: rand(-160, 160), vy: -r.dir * rand(100, 500), life: 0.3, t: 0, color: '#ffd23d', size: 4 });
  }
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 12; i++) { const y = r.y - r.dir * ((i * 137 + time * 2200) % TRAIN.length), s = i % 2 ? 1 : -1, x = trackX(y) + s * (62 + (i * 13) % 30); line(x, y, x, y - r.dir * 150, 'rgba(210,235,255,.35)', 3); }
  ctx.globalCompositeOperation = 'source-over';
}

/* ---------- big screens on the roofs: they show what happens in the match ---------- */
const BOARDS = BLOCKS.filter(b => b.w >= 330 && Math.abs(b.x + b.w / 2 - MID_X) < 1500).map((b, i) => ({ b, i, x: b.x + b.w / 2, y: b.y + b.h / 2, z: b.z + 34, w: Math.min(330, b.w - 40), page: -1, key: '', c: null, turn: -9 }));
const ADS = [['TWIN INC.', 'Be in two places at once', '#1fe5ff'], ['SYNTH COLA', 'Now with real sugar*', '#ff2e7e'], ['LOST CAT', 'Answers to the name Byte', '#f6ff4a'], ['HOTEL ネオン', 'Sleep when you win', '#a26bff'], ['NIGHT EXPRESS', 'We do not stop', '#ff8a2e'], ['RIPPER CLINIC', 'New arms while you wait', '#3dffa2']];
const faceImages = {};
function faceImage(h) {
  const key = h.def.id + h.look.accent;
  if (!faceImages[key]) { const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(faceOf(h.def.id, h.look).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="136" height="164" ')); faceImages[key] = img; }
  return faceImages[key];
}
function boardPage(q, turn) {
  const top = state.heroes.filter(h => h.kills > 0).sort((a, b) => b.streak - a.streak || b.kills - a.kills)[0], k = (turn + q.i) % 4;
  if (k === 0 && top) return { kind: 'wanted', h: top, key: 'w' + top.id + top.streak + top.kills };
  if (k === 2 && state.night) return { kind: 'text', a: 'WAVE ' + state.night.wave, b: 'Hold the line', c: '#ff2e7e', key: 'n' + state.night.wave };
  if (k === 2) { const s = t => state.heroes.reduce((n, h) => n + (h.team === t ? h.kills : 0), 0); return { kind: 'score', a: s(DAWN), b: s(DUSK), key: 's' + s(DAWN) + '-' + s(DUSK) }; }
  const ad = ADS[(turn * 5 + q.i * 2) % ADS.length];
  return { kind: 'text', a: ad[0], b: ad[1], c: ad[2], key: 'a' + ad[0] };
}
function paintBoard(q, page) {
  const W = 480, H = 250, c = q.c || (q.c = makeCanvas(W, H)), g = c.getContext('2d');
  g.globalAlpha = 1; g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(8,10,26,.9)'; g.fillRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'middle';
  const fit = (text, x, y, size, max, color, font) => { g.font = `800 ${size}px ${font || FONT_BIG}`; const w = g.measureText(text).width; if (w > max) g.font = `800 ${size * max / w}px ${font || FONT_BIG}`; g.fillStyle = color; g.fillText(text, x, y); };
  if (page.kind === 'wanted') {
    const h = page.h, t = TEAM[h.team], img = faceImage(h);
    g.fillStyle = rgba(t.main, 0.24); g.fillRect(14, 14, 182, 222); if (img.complete && img.naturalWidth) g.drawImage(img, 14, 14, 182, 222); else q.key = '';
    fit('WANTED', 338, 54, 58, 250, '#ff4d6a'); fit(h === state.player ? 'YOU' : h.def.name.toUpperCase(), 338, 122, 52, 250, '#ffffff'); fit(`${KILL_GOLD + BOUNTY * clamp(h.streak - 1, 0, 5)} credits`, 338, 186, 36, 250, '#ffe066', FONT);
    g.strokeStyle = t.main;
  } else if (page.kind === 'score') { fit(String(page.a), 128, 136, 132, 180, TEAM[DAWN].main); fit(String(page.b), 352, 136, 132, 180, TEAM[DUSK].main); fit('LIVE', 240, 34, 28, 90, '#ffffff'); fit(':', 240, 128, 80, 60, '#a9b3dc'); g.strokeStyle = '#8fb8ff'; }
  else { fit(page.a, W / 2, 104, 76, W - 50, page.c); fit(page.b, W / 2, 178, 32, W - 60, '#e8ecff', FONT); g.strokeStyle = page.c; }
  g.lineWidth = 6; g.strokeRect(5, 5, W - 10, H - 10); g.fillStyle = 'rgba(5,6,16,.35)'; for (let y = 0; y < H; y += 5) g.fillRect(0, y, W, 1.6);
}
function drawBoards(x0, x1) {
  const time = clock();
  for (const q of BOARDS) {
    if (q.x < x0 - 420 || q.x > x1 + 420) continue;
    const turn = Math.floor(time / 5.5 + q.i * 0.31), page = boardPage(q, turn);
    if (page.key !== q.key) { q.key = page.key; q.turn = time; paintBoard(q, page); }
    const k = up(q.z), X = px(q.x, q.z), Y = py(q.y, q.z), w = q.w * k, h = w * 250 / 480, a = flick(), fresh = clamp(1 - (time - q.turn) * 3, 0, 1);
    if (Y < cam.y - view.h / 2 - 200 || Y > cam.y + view.h / 2 + 200) continue;
    ctx.globalAlpha = (0.2 + 0.72 * a);
    if (fresh > 0 && !reducedMotion) for (let i = 0; i < 5; i++) ctx.drawImage(q.c, 0, i * 50, 480, 50, X - w / 2 + rand(-34, 34) * fresh, Y - h / 2 + i * h / 5, w, h / 5);
    else ctx.drawImage(q.c, X - w / 2, Y - h / 2, w, h);
    ctx.globalAlpha = 1; glow(X, Y, w * 0.75, page.c || (page.h ? TEAM[page.h.team].main : '#8fb8ff'), (0.14 + 0.12 * beat()) * a, 0.6);
  }
}

/* ---------- the tape on the screen: what the Twin would do again ---------- */
function drawTape() {
  const c = el.tape, p = state.player, D = Math.min(2, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
  if (!W || !p) return;
  if (c.width !== Math.round(W * D)) { c.width = Math.round(W * D); c.height = Math.round(H * D); }
  const g = c.getContext('2d'), live = liveTwin(p), mem = live ? live.len : memoryOf(p), from = live ? live.start : state.time - mem, X = t => 6 + (t - from) / mem * (W - 12), ready = live || p.twinCd <= 0;
  const frames = live ? live.frames : p.tape.f, events = live ? live.events : p.tape.e;
  g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); g.globalAlpha = ready ? 1 : 0.45;
  g.fillStyle = 'rgba(9,12,26,.86)'; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(31,229,255,.5)';             // how fast you moved
  for (let i = 1; i < frames.length; i += 2) { const a = frames[i - 1], b = frames[i], v = clamp(Math.hypot(b.x - a.x, b.y - a.y) / 20, 0, 1), h = 1.5 + v * 7; g.fillRect(X(b.t), H - 3 - h, 2, h); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const e of events) {
    const x = X(e.t); if (x < 6) continue;
    if (e.kind === 'attack') { g.fillStyle = e.tgt.kind === 'hero' ? '#ff2e7e' : '#ffffff'; g.fillRect(x - 1, 5, 2.5, 9); continue; }
    g.fillStyle = e.kind === 'cast' && p.def.abilities[e.i].ult ? ACID : '#cdd6ff'; g.fillRect(x - 8, 3, 16, 15); g.fillStyle = '#0a0d1c'; g.font = `700 12px ${FONT}`; g.fillText(e.kind === 'cast' ? keyName(e.i)[0] : keyName(4)[0], x, 11.5);
  }
  if (!events.length && !live) { g.fillStyle = '#a9b3dc'; g.font = `600 14px ${FONT}`; g.fillText('Your last 5 seconds', W / 2, 12); }
  if (live) { const x = X(live.start + Math.max(0, live.clock)); g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(0, 0, x, H); g.fillStyle = '#fff'; g.fillRect(x - 1, 0, 3, H); }
  g.globalAlpha = 1; g.strokeStyle = live ? '#ffffff' : ready ? '#1fe5ff' : '#2c3768'; g.lineWidth = 1.5; g.strokeRect(0.75, 0.75, W - 1.5, H - 1.5);
}

/* ---------- more effects (see drawFx in units.js) ---------- */
function drawExtraFx(f, k) {
  if (f.type === 'voxel') {
    if (f.t < 0) return;
    const s = f.size * (1 - k * 0.6), x = px(f.x, f.z), y = py(f.y, f.z); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = (1 - k) * (Math.random() < 0.12 ? 0.3 : 1); ctx.fillStyle = f.color; ctx.fillRect(x - s / 2, y - s / 2, s, s); ctx.globalAlpha *= 0.3; ctx.fillRect(x - s, y - s, s * 2, s * 2);
  } else if (f.type === 'muzzle') {
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(f.x, f.y); ctx.rotate(f.a); ctx.globalAlpha = 1 - k; shape([0, -7, 34, 0, 0, 7, -5, 0], '#ffffff'); shape([0, -3, 12, -19, 9, 0, 12, 19, 0, 3], f.color); ctx.restore(); glow(f.x, f.y, 34, f.color, (1 - k) * 0.6);
  } else if (f.type === 'glitch') {
    ctx.globalCompositeOperation = 'lighter'; for (let i = 0; i < 9; i++) { const y = f.y + rand(-f.r, f.r), w = rand(0.3, 1.5) * f.r; ctx.globalAlpha = (1 - k) * 0.9; ctx.fillStyle = i % 3 ? f.color : '#ffffff'; ctx.fillRect(f.x - w / 2 + rand(-20, 20), y, w, rand(2, 6)); }
  } else if (f.type === 'ripple') {
    ctx.globalAlpha = (1 - k) * 0.4; ctx.strokeStyle = '#bcd6ff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(f.x, f.y, 5 + 20 * k, (5 + 20 * k) * 0.75, 0, 0, TAU); ctx.stroke();
  }
}
