'use strict';
/* =====================================================================
   Drawing the city: ground, light, buildings, signs, rain, traffic
   The picture is made in this order: ground - units - light (multiply) - glow, buildings, signs, weather - text.
   ===================================================================== */
const canvas = $('game'), ctx = canvas.getContext('2d', { alpha: false });
const mm = $('minimap'), mctx = mm.getContext('2d');
let dpr = 1;
const QUALITY = {
  high:   { label: 'High',   dpr: 2,    post: true,  light: true,  rain: 1,   bake: 1.5 },
  medium: { label: 'Medium', dpr: 1.25, post: true,  light: true,  rain: 0.6, bake: 1.2 },
  low:    { label: 'Low',    dpr: 1,    post: false, light: false, rain: 0,   bake: 0.9 },
};
let quality = QUALITY.high;
const clock = () => performance.now() / 1000;     // city life goes on even when the game is paused

function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
function polyOn(g, x, y, r, n, rot) {
  g.beginPath();
  for (let i = 0; i < n; i++) { const a = rot + i * TAU / n; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
  g.closePath();
}
const poly = (x, y, r, n, rot) => polyOn(ctx, x, y, r, n, rot);
function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function mix(a, b, k) {
  const p = parseInt(a.slice(1), 16), q = parseInt(b.slice(1), 16), f = s => Math.round(lerp((p >> s) & 255, (q >> s) & 255, k));
  return '#' + ((1 << 24) + (f(16) << 16) + (f(8) << 8) + f(0)).toString(16).slice(1);
}

// Soft light spots, made one time for each color.
const glows = {};
function glowSprite(color) {
  if (glows[color]) return glows[color];
  const c = glows[color] = makeCanvas(128, 128), g = c.getContext('2d'), k = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.fillStyle = color; g.globalAlpha = 1;
  g.fillRect(0, 0, 128, 128);
  g.globalCompositeOperation = 'destination-in';
  k.addColorStop(0, 'rgba(0,0,0,1)'); k.addColorStop(0.18, 'rgba(0,0,0,.72)'); k.addColorStop(0.45, 'rgba(0,0,0,.26)'); k.addColorStop(0.75, 'rgba(0,0,0,.06)'); k.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = k; g.fillRect(0, 0, 128, 128);
  return c;
}
// Adds light to the picture.
function glow(x, y, r, color, alpha, squash) {
  if (alpha <= 0.004) return;
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, alpha);
  const ry = r * (squash || 1);
  ctx.drawImage(glowSprite(color), x - r, y - ry, r * 2, ry * 2);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}

/* ---------- height: things that are high move away from the middle of the screen ---------- */
const HEIGHT = 1150;
const up = z => 1 + z / HEIGHT;
const px = (x, z) => cam.x + (x - cam.x) * up(z);
const py = (y, z) => cam.y + (y - cam.y) * up(z);

/* =====================================================================
   Ground (drawn one time into big tiles)
   ===================================================================== */
const CHUNK = 800, CHUNKS = WORLD_W / CHUNK, GROUND_PAD = 40;
const ground = { tiles: [], scale: 0, light: null, roofs: [] };
const FONT = '"Chakra Petch", "Arial Narrow", sans-serif', FONT_BIG = 'Tektur, "Chakra Petch", Impact, sans-serif', FONT_JP = '"Hiragino Kaku Gothic StdN", "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif';
const canalL = y => MID_X - 85 + 28 * Math.sin(y / 150), canalR = y => MID_X + 85 + 28 * Math.sin(y / 150 + 1.2);
const NEON = ['#ff2e7e', '#1fe5ff', '#f6ff4a', '#a26bff', '#ff8a2e', '#3dffa2'];

const decor = { puddles: [], cracks: [], manholes: [], vents: [], lamps: [], signs: [], towersBg: [], cars: [], paint: [] };
(function buildDecor() {
  const R = seeded(77);
  const onLane = (x, y, pad) => Math.abs(y - laneY(x)) < 126 + pad;
  for (let i = 0; i < 120; i++) {
    const x = R() * WORLD_W, y = BAND_TOP + R() * (BAND_BOTTOM - BAND_TOP);
    if (inWall(x, y, 20)) continue;
    decor.puddles.push({ x, y, r: 26 + R() * 62, sq: 0.35 + R() * 0.35, seed: Math.floor(R() * 1e6), color: x < MID_X - 700 ? pickR(R, ['#1fe5ff', '#a26bff', '#3d7bff']) : x > MID_X + 700 ? pickR(R, ['#ff2e7e', '#ff8a2e', '#a26bff']) : pickR(R, NEON) });
  }
  for (let i = 0; i < 90; i++) decor.cracks.push({ x: R() * WORLD_W, y: BAND_TOP + R() * (BAND_BOTTOM - BAND_TOP), n: 3 + Math.floor(R() * 5), a: R() * TAU, seed: Math.floor(R() * 1e6) });
  for (let x = 380; x < WORLD_W; x += 640) decor.manholes.push({ x, y: laneY(x) + (R() - 0.5) * 130 });
  for (let i = 0; i < 26; i++) {
    const x = 150 + R() * (WORLD_W - 300), y = BAND_TOP + 40 + R() * (BAND_BOTTOM - BAND_TOP - 80);
    if (onLane(x, y, 40) || inWall(x, y, 50)) continue;
    decor.vents.push({ x, y, phase: R() * 6 });
  }
  let side = 1;
  for (let x = 420; x < WORLD_W - 300; x += 330) {
    side = -side;
    const y = laneY(x) + side * 168;
    if (inWall(x, y, 14) || Math.abs(x - MID_X) < 150) continue;
    decor.lamps.push({ x, y, side, color: x < MID_X ? '#8fdcff' : '#ff9ec4', seed: R() });
  }
  // neon signs on the city blocks, on the side that looks at the road
  const words = ['NOODLES', 'ラーメン', 'SYNTH BAR', '24H', 'HOTEL', 'ネオン', 'CHROME', 'PAWN', 'サイバー', 'KARAOKE', 'VR-DEN', '電力', 'CLINIC', 'ARCADE', '酒場', 'TATTOO', 'GARAGE', '薬局', 'LUCKY 7', 'OPEN', 'RIPPER', '夜市'];
  BLOCKS.forEach((b, i) => {
    const south = b.y + b.h / 2 < laneY(b.x + b.w / 2), y = south ? b.y + b.h : b.y;
    const n = b.w > 300 ? 2 : 1;
    for (let k = 0; k < n; k++) decor.signs.push({ x: b.x + b.w * (n === 1 ? 0.5 : 0.27 + 0.46 * k), y, z: b.z * 0.62, text: words[(i * 2 + k) % words.length], color: NEON[(i + k * 2) % NEON.length], size: 30 + R() * 14, max: b.w * (n === 1 ? 0.92 : 0.44), south, flicker: R() < 0.3, seed: R() * 100 });
  });
  // tall buildings behind the edges of the battlefield
  for (const top of [true, false]) {
    let x = -160;
    while (x < WORLD_W + 160) {
      const w = 220 + R() * 260, z = 260 + R() * 420, d = 200 + R() * 90;
      const b = { x, y: top ? BAND_TOP - 14 - d : BAND_BOTTOM + 14, w: w - 26, h: d, z, i: 100 + decor.towersBg.length, half: x + w / 2 < MID_X ? DAWN : DUSK };
      decor.towersBg.push(b);
      if (R() < 0.75) decor.signs.push({ x: b.x + b.w * (0.3 + R() * 0.4), y: top ? b.y + b.h : b.y, z: 60 + R() * 110, text: words[Math.floor(R() * words.length)], color: NEON[Math.floor(R() * NEON.length)], size: 38 + R() * 22, south: top, flicker: R() < 0.2, seed: R() * 100 });
      x += w;
    }
  }
  for (let i = 0; i < 16; i++) {
    const across = i < 9;
    decor.cars.push({ across, lane: across ? (i % 2 ? BAND_TOP - 90 - R() * 90 : BAND_BOTTOM + 90 + R() * 90) : MID_X + (i % 2 ? 62 : -62) + R() * 20, z: across ? 210 + R() * 160 : 300 + R() * 130, speed: (260 + R() * 320) * (i % 2 ? 1 : -1), phase: R() * 7000, color: NEON[i % NEON.length], len: 74 + R() * 34 });
  }
})();
function pickR(R, list) { return list[Math.floor(R() * list.length)]; }

function strokeLane(g, x0, x1, off, width, style) {
  g.beginPath();
  for (let x = x0; x <= x1; x += 40) g.lineTo(x, laneY(x) + off);
  g.strokeStyle = style; g.lineWidth = width; g.stroke();
}
function sideGradient(g, a, b, c) {
  const k = g.createLinearGradient(0, 0, WORLD_W, 0);
  k.addColorStop(0, a); k.addColorStop(0.42, a); k.addColorStop(0.5, b); k.addColorStop(0.58, c); k.addColorStop(1, c);
  return k;
}

function bakeGround(index) {
  const x0 = index * CHUNK, S = ground.scale, c = makeCanvas(CHUNK * S, (WORLD_H + GROUND_PAD * 2) * S), g = c.getContext('2d');
  g.setTransform(S, 0, 0, S, -x0 * S, GROUND_PAD * S);
  const a = x0 - 120, b = x0 + CHUNK + 120, R = seeded(1000 + index);
  g.lineCap = 'round'; g.lineJoin = 'round';
  // paving
  g.fillStyle = '#2a3050'; g.fillRect(a, -GROUND_PAD, b - a, WORLD_H + GROUND_PAD * 2);
  const T = 80;
  for (let ty = -1; ty < WORLD_H / T + 1; ty++) for (let tx = Math.floor(a / T); tx < b / T; tx++) {
    const Q = seeded(tx * 7919 + ty * 104729 + 13), v = Q(), x = tx * T, y = ty * T;
    g.fillStyle = v < 0.5 ? `rgba(12,14,34,${0.06 + v * 0.3})` : `rgba(120,140,210,${(v - 0.5) * 0.13})`;
    g.fillRect(x + 1.5, y + 1.5, T - 3, T - 3);
    g.fillStyle = 'rgba(150,170,240,.10)'; g.fillRect(x + 1.5, y + 1.5, T - 3, 1.5); g.fillRect(x + 1.5, y + 1.5, 1.5, T - 3);
    if (Q() < 0.035) { g.strokeStyle = 'rgba(8,10,24,.7)'; g.lineWidth = 4; for (let k = 10; k < T - 6; k += 10) { g.beginPath(); g.moveTo(x + 12, y + k); g.lineTo(x + T - 12, y + k); g.stroke(); } }
    else if (Q() < 0.03) { g.strokeStyle = Q() < 0.5 ? 'rgba(246,255,74,.3)' : 'rgba(255,255,255,.16)'; g.lineWidth = 5; g.beginPath(); g.moveTo(x + 14, y + T - 14); g.lineTo(x + T - 14, y + 14); g.stroke(); }
  }
  g.strokeStyle = 'rgba(6,8,20,.75)'; g.lineWidth = 3; g.beginPath();
  for (let x = Math.floor(a / 320) * 320; x < b; x += 320) { g.moveTo(x, -40); g.lineTo(x, WORLD_H + 40); }
  for (let y = 0; y < WORLD_H; y += 320) { g.moveTo(a, y); g.lineTo(b, y); }
  g.stroke();
  for (const k of decor.cracks) {
    if (k.x < a - 100 || k.x > b + 100) continue;
    const Q = seeded(k.seed); let x = k.x, y = k.y, an = k.a;
    g.strokeStyle = 'rgba(5,6,16,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < k.n; i++) { an += (Q() - 0.5) * 1.6; x += Math.cos(an) * 26; y += Math.sin(an) * 26; g.lineTo(x, y); }
    g.stroke();
  }
  // home platforms and Beacon squares
  for (const team of [DAWN, DUSK]) {
    const f = FOUNTAIN[team], B = structureLayout(team).beacon, t = TEAM[team];
    if (Math.abs(f.x - x0 - CHUNK / 2) > 1300) continue;
    for (const [x, y, r] of [[B.x, B.y, 300], [f.x, f.y, FOUNTAIN_R]]) {
      g.fillStyle = '#1c2138'; polyOn(g, x, y, r, 12, Math.PI / 12); g.fill();
      g.strokeStyle = '#4a5684'; g.lineWidth = 8; g.stroke();
      g.strokeStyle = rgba(t.main, 0.85); g.lineWidth = 3; polyOn(g, x, y, r - 14, 12, Math.PI / 12); g.stroke();
    }
    g.save(); g.beginPath(); g.arc(f.x, f.y, FOUNTAIN_R - 24, 0, TAU); g.clip();
    g.strokeStyle = rgba(t.main, 0.2); g.lineWidth = 2;
    for (let hy = -9; hy <= 9; hy++) for (let hx = -9; hx <= 9; hx++) { polyOn(g, f.x + hx * 45 + (hy & 1) * 22.5, f.y + hy * 39, 24, 6, Math.PI / 6); g.stroke(); }
    g.restore();
    g.fillStyle = '#11152a'; polyOn(g, f.x, f.y, 92, 6, 0); g.fill(); g.strokeStyle = t.main; g.lineWidth = 5; g.stroke();
    g.fillStyle = rgba(t.main, 0.9); g.fillRect(f.x - 12, f.y - 44, 24, 88); g.fillRect(f.x - 44, f.y - 12, 88, 24);
    for (let i = 0; i < 18; i++) {     // cables from the Beacon
      const an = i * TAU / 18 + 0.1, r1 = 125, r2 = 200 + (i * 47) % 80;
      g.strokeStyle = i % 3 ? 'rgba(8,10,24,.8)' : rgba(t.main, 0.7); g.lineWidth = i % 3 ? 7 : 4;
      g.beginPath(); g.moveTo(B.x + Math.cos(an) * r1, B.y + Math.sin(an) * r1); g.lineTo(B.x + Math.cos(an) * r2, B.y + Math.sin(an) * r2); g.lineTo(B.x + Math.cos(an + 0.12) * 286, B.y + Math.sin(an + 0.12) * 286); g.stroke();
    }
  }
  // the road
  strokeLane(g, a, b, 0, 268, '#59628f'); strokeLane(g, a, b, 0, 256, '#12152a'); strokeLane(g, a, b, 0, 248, '#282d47');
  for (const off of [-64, -30, 34, 68]) strokeLane(g, a, b, off, 16, 'rgba(8,10,24,.18)');
  g.fillStyle = 'rgba(170,185,240,.10)';
  for (let i = 0; i < 900; i++) { const x = a + R() * (b - a), y = laneY(x) + (R() - 0.5) * 240; g.fillRect(x, y, 1.5 + R() * 2, 1.5 + R() * 2); }
  g.setLineDash([54, 46]); g.lineDashOffset = a % 100; strokeLane(g, a, b, 0, 6, 'rgba(246,255,74,.5)'); g.setLineDash([]);
  const edge = sideGradient(g, TEAM[DAWN].main, '#c9a6ff', TEAM[DUSK].main);
  for (const off of [-117, 117]) { strokeLane(g, a, b, off, 14, 'rgba(6,8,20,.8)'); strokeLane(g, a, b, off, 5, edge); strokeLane(g, a, b, off, 1.6, '#ffffff'); }
  // signs on the road
  const mark = (x, y, rot, text, font, color) => { if (x < a - 200 || x > b + 200) return; g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 0); g.restore(); };
  const tilt = x => Math.atan((laneY(x + 5) - laneY(x - 5)) / 10);
  for (const m of [1, -1]) {
    const X = x => (m === 1 ? x : WORLD_W - x);
    for (const x of [1010, 1860, 2700]) {     // arrows toward the middle
      g.save(); g.translate(X(x), laneY(X(x)) - 58 * m); g.rotate(tilt(X(x)) + (m === 1 ? 0 : Math.PI)); g.fillStyle = 'rgba(235,240,255,.5)';
      for (const k of [0, 34]) { g.beginPath(); g.moveTo(k, -20); g.lineTo(k + 22, 0); g.lineTo(k, 20); g.lineTo(k - 10, 20); g.lineTo(k + 12, 0); g.lineTo(k - 10, -20); g.fill(); }
      g.restore();
    }
    mark(X(2050), laneY(X(2050)) + 56 * m, tilt(X(2050)) + (m === 1 ? 0 : Math.PI), '止まれ', `800 50px ${FONT_JP}`, 'rgba(235,240,255,.5)');
    mark(X(1240), laneY(X(1240)) + 56 * m, tilt(X(1240)), m === 1 ? 'DAWN' : 'DUSK', `800 52px ${FONT_BIG}`, 'rgba(235,240,255,.42)');
    for (const x of [1330, 2170]) {            // crossings next to the towers
      g.save(); g.translate(X(x), laneY(X(x))); g.rotate(tilt(X(x))); g.fillStyle = 'rgba(225,232,255,.34)';
      for (let k = -96; k <= 80; k += 32) g.fillRect(-32, k, 64, 17);
      g.restore();
    }
  }
  // striped ground around towers
  for (const team of [DAWN, DUSK]) for (const slot of ['inner', 'outer']) {
    const s = structureLayout(team)[slot];
    if (s.x < a - 120 || s.x > b + 120) continue;
    hazardRing(g, s.x, s.y, 74, 96, TEAM[team].main); g.fillStyle = '#171b30'; polyOn(g, s.x, s.y, 74, 8, Math.PI / 8); g.fill();
  }
  for (const m of decor.manholes) {
    if (m.x < a || m.x > b) continue;
    g.fillStyle = '#1a1e33'; g.beginPath(); g.arc(m.x, m.y, 21, 0, TAU); g.fill(); g.strokeStyle = '#4b557f'; g.lineWidth = 3; g.stroke();
    g.lineWidth = 2; for (let k = -12; k <= 12; k += 6) { g.beginPath(); g.moveTo(m.x - 13, m.y + k); g.lineTo(m.x + 13, m.y + k); g.stroke(); }
  }
  for (const v of decor.vents) { if (v.x < a || v.x > b) continue; g.fillStyle = '#0b0e1c'; g.fillRect(v.x - 26, v.y - 16, 52, 32); g.fillStyle = '#4b557f'; for (let k = -20; k <= 20; k += 8) g.fillRect(v.x + k - 1.5, v.y - 14, 3, 28); }
  // the Warden's places and the camps
  for (const p of BOSS_PITS) if (Math.abs(p.x - x0 - CHUNK / 2) < 900) {
    hazardRing(g, p.x, p.y, 212, 240, TEAM[ROGUE].main);
    g.strokeStyle = 'rgba(166,255,61,.35)'; g.lineWidth = 3; g.setLineDash([26, 18]); g.beginPath(); g.arc(p.x, p.y, 172, 0, TAU); g.stroke(); g.setLineDash([]);
    mark(p.x, p.y + 118, 0, '危険 WARDEN', `800 30px ${FONT_JP}`, 'rgba(166,255,61,.6)');
  }
  for (const k of CAMPS) { if (k.x < a - 150 || k.x > b + 150) continue; g.strokeStyle = 'rgba(166,255,61,.4)'; g.lineWidth = 4; g.setLineDash([14, 12]); g.beginPath(); g.arc(k.x, k.y, 118, 0, TAU); g.stroke(); g.setLineDash([]); g.fillStyle = 'rgba(4,5,12,.35)'; g.beginPath(); g.arc(k.x, k.y, 104, 0, TAU); g.fill(); }
  // the canal and the bridge
  if (Math.abs(MID_X - x0 - CHUNK / 2) < 700) {
    const bank = pad => { g.beginPath(); for (let y = -60; y <= WORLD_H + 60; y += 30) g.lineTo(canalL(y) - pad, y); for (let y = WORLD_H + 60; y >= -60; y -= 30) g.lineTo(canalR(y) + pad, y); g.closePath(); };
    bank(20); g.fillStyle = '#3a4268'; g.fill(); bank(8); g.fillStyle = '#0c1024'; g.fill(); bank(0);
    const k = g.createLinearGradient(MID_X - 110, 0, MID_X + 110, 0); k.addColorStop(0, '#0a5a6e'); k.addColorStop(0.5, '#17a7a4'); k.addColorStop(1, '#0a4a7a'); g.fillStyle = k; g.fill();
    bank(12); g.strokeStyle = 'rgba(80,255,230,.8)'; g.lineWidth = 3; g.stroke();
    g.save(); g.translate(MID_X, LANE_MID_Y); g.rotate(Math.atan(150 * Math.PI / MID_X));
    g.fillStyle = '#39415f'; g.fillRect(-140, -128, 280, 256);
    for (let x = -140; x < 140; x += 40) for (let y = -120; y < 120; y += 40) { g.fillStyle = (x + y) % 80 ? 'rgba(10,12,28,.35)' : 'rgba(140,155,215,.14)'; g.fillRect(x + 1, y + 1, 38, 38); }
    g.fillStyle = '#141830'; g.fillRect(-146, -134, 292, 14); g.fillRect(-146, 120, 292, 14);
    g.fillStyle = ACID; for (let x = -140; x < 140; x += 28) { g.fillRect(x, -131, 15, 7); g.fillRect(x, 123, 15, 7); }
    g.restore();
    // the track of the Night Express
    const rail = (off, w, color) => { g.beginPath(); for (let y = -60; y <= WORLD_H + 60; y += 20) g.lineTo(trackX(y) + off, y); g.lineWidth = w; g.strokeStyle = color; g.lineCap = 'butt'; g.stroke(); };
    rail(0, 100, 'rgba(8,10,24,.45)');
    for (let y = -40; y < WORLD_H + 40; y += 26) { g.fillStyle = '#2c3558'; g.fillRect(trackX(y) - 46, y, 92, 9); g.fillStyle = 'rgba(160,180,255,.18)'; g.fillRect(trackX(y) - 46, y, 92, 2); }
    for (const q of [-32, 32]) { rail(q, 12, '#05060f'); rail(q, 6, '#5f6a9c'); rail(q, 1.8, '#aab6ea'); }
    for (let y = LANE_MID_Y - 122; y < LANE_MID_Y + 122; y += 24) for (const q of [-1, 1]) { g.fillStyle = '#ff5b3d'; g.fillRect(trackX(y) + q * 58 - 4, y, 8, 13); }
  }
  // wet places that reflect the neon
  for (const p of decor.puddles) {
    if (p.x < a - 100 || p.x > b + 100) continue;
    const Q = seeded(p.seed);
    g.save(); g.beginPath();
    for (let i = 0; i <= 14; i++) { const an = i * TAU / 14, r = p.r * (0.72 + (i === 14 ? seeded(p.seed)() : Q()) * 0.5); g.lineTo(p.x + Math.cos(an) * r, p.y + Math.sin(an) * r * p.sq); }
    g.closePath(); g.fillStyle = 'rgba(10,14,38,.24)'; g.fill(); g.clip();
    // long soft reflections of the signs
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) { const x = p.x + (Q() - 0.5) * p.r * 1.2, w = 9 + Q() * 15, h = p.r * p.sq * 1.5; g.globalAlpha = 0.34 + Q() * 0.24; g.drawImage(glowSprite(p.color), x - w, p.y - h, w * 2, h * 2); }
    g.globalAlpha = 0.5; g.drawImage(glowSprite('#cfe0ff'), p.x - p.r * 0.5, p.y - p.r * p.sq * 0.75, p.r * 0.7, 7);
    g.restore();
  }
  // soft shadow around the walls
  for (const k of [...BLOCKS, ...decor.towersBg]) {
    if (k.x > b + 60 || k.x + k.w < a - 60) continue;
    for (const [e, al] of [[34, 0.12], [22, 0.16], [11, 0.22]]) { g.fillStyle = `rgba(3,4,12,${al})`; g.beginPath(); g.rect(k.x - e, k.y - e, k.w + e * 2, k.h + e * 2); g.fill(); }
    g.fillStyle = '#070912'; g.fillRect(k.x, k.y, k.w, k.h);
  }
  return c;
}
function hazardRing(g, x, y, r0, r1, color) {
  g.save(); g.beginPath(); g.arc(x, y, r1, 0, TAU); g.arc(x, y, r0, 0, TAU, true); g.clip();
  g.fillStyle = '#0c0f1e'; g.fillRect(x - r1, y - r1, r1 * 2, r1 * 2);
  const n = Math.round(r1 / 7); g.fillStyle = rgba(color, 0.75);
  for (let i = 0; i < n; i++) { const a = i * TAU / n, w = TAU / n * 0.5; g.beginPath(); g.moveTo(x + Math.cos(a) * r0 * 0.95, y + Math.sin(a) * r0 * 0.95); g.lineTo(x + Math.cos(a + 0.09) * r1 * 1.05, y + Math.sin(a + 0.09) * r1 * 1.05); g.lineTo(x + Math.cos(a + 0.09 + w) * r1 * 1.05, y + Math.sin(a + 0.09 + w) * r1 * 1.05); g.lineTo(x + Math.cos(a + w) * r0 * 0.95, y + Math.sin(a + w) * r0 * 0.95); g.fill(); }
  g.restore();
}

/* ---------- the light of everything that does not move, small and soft ---------- */
const LS = 1 / 8;
function bakeLight() {
  const c = makeCanvas(WORLD_W * LS, WORLD_H * LS), g = c.getContext('2d');
  g.setTransform(LS, 0, 0, LS, 0, 0); g.globalCompositeOperation = 'lighter'; g.lineJoin = 'round';
  const spot = (x, y, r, color, a, sq) => { g.globalAlpha = a; g.drawImage(glowSprite(color), x - r, y - r * (sq || 1), r * 2, r * 2 * (sq || 1)); g.globalAlpha = 1; };
  const side = al => sideGradient(g, rgba(TEAM[DAWN].main, al), `rgba(190,160,255,${al})`, rgba(TEAM[DUSK].main, al));
  strokeLane(g, 0, WORLD_W, 0, 250, 'rgba(130,140,190,.24)');
  for (const off of [-117, 117]) for (const [w, al] of [[10, 0.5], [34, 0.22], [80, 0.13], [160, 0.07]]) strokeLane(g, 0, WORLD_W, off, w, side(al));
  for (let y = -40; y < WORLD_H + 40; y += 60) spot((canalL(y) + canalR(y)) / 2, y, 190, '#1fd8c8', 0.3);
  for (const l of decor.lamps) spot(l.x, l.y - l.side * 40, 250, l.color, 0.75);
  for (const s of decor.signs) { spot(s.x, s.y + (s.south ? 70 : -70), 210, s.color, 0.85, 0.8); }
  for (const team of [DAWN, DUSK]) { spot(FOUNTAIN[team].x, FOUNTAIN[team].y, 520, TEAM[team].main, 0.7); spot(FOUNTAIN[team].x, FOUNTAIN[team].y, 300, '#cfd8ff', 0.4); }
  for (const p of BOSS_PITS) spot(p.x, p.y, 360, TEAM[ROGUE].main, 0.42);
  for (const p of CAMPS) spot(p.x, p.y, 230, TEAM[ROGUE].main, 0.36);
  spot(MID_X, LANE_MID_Y, 330, '#ffffff', 0.35);
  return c;
}

/* ---------- roofs ---------- */
function bakeRoof(b) {
  const S = ground.scale, c = makeCanvas(b.w * S, b.h * S), g = c.getContext('2d'), R = seeded(b.i * 97 + 5), w = b.w, h = b.h;
  g.scale(S, S);
  const trim = NEON[(b.i * 5 + 1) % NEON.length];
  g.fillStyle = '#12162a'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '4,5,14' : '90,105,170'},${0.05 + R() * 0.08})`; g.fillRect(R() * w, R() * h, 20 + R() * 90, 14 + R() * 60); }
  g.strokeStyle = '#2c3556'; g.lineWidth = 14; g.strokeRect(5, 5, w - 10, h - 10);
  g.strokeStyle = '#080a16'; g.lineWidth = 3; g.strokeRect(13, 13, w - 26, h - 26);
  g.strokeStyle = trim; g.lineWidth = 2.5; g.strokeRect(2, 2, w - 4, h - 4);
  const box = (x, y, bw, bh, col) => { g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(x + 6, y + 8, bw, bh); g.fillStyle = col; g.fillRect(x, y, bw, bh); g.fillStyle = 'rgba(160,180,255,.14)'; g.fillRect(x, y, bw, 3); g.fillRect(x, y, 3, bh); };
  const spots = Math.max(2, Math.round(w * h / 11000));
  for (let i = 0; i < spots; i++) {
    const x = 26 + R() * (w - 110), y = 24 + R() * (h - 84), k = R();
    if (k < 0.4) {               // air conditioner
      box(x, y, 56, 44, '#2f385b'); g.fillStyle = '#0a0d1a'; g.beginPath(); g.arc(x + 28, y + 22, 17, 0, TAU); g.fill();
      g.strokeStyle = '#56628f'; g.lineWidth = 3; for (let q = 0; q < 4; q++) { const a = q * TAU / 4 + R(); g.beginPath(); g.moveTo(x + 28, y + 22); g.lineTo(x + 28 + Math.cos(a) * 15, y + 22 + Math.sin(a) * 15); g.stroke(); }
    } else if (k < 0.6) {        // glass roof
      box(x, y, 66, 42, '#1a2140'); g.fillStyle = rgba(trim, 0.55); for (let q = 0; q < 3; q++) g.fillRect(x + 5 + q * 20, y + 5, 16, 32);
      g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x + 7, y + 7, 4, 28);
    } else if (k < 0.78) {       // water tank
      g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.arc(x + 30, y + 30, 22, 0, TAU); g.fill(); g.fillStyle = '#3a4468'; g.beginPath(); g.arc(x + 24, y + 22, 22, 0, TAU); g.fill();
      g.strokeStyle = '#59659a'; g.lineWidth = 2; g.stroke(); g.beginPath(); g.arc(x + 24, y + 22, 12, 0, TAU); g.stroke();
    } else {                     // pipes
      g.strokeStyle = '#080a16'; g.lineWidth = 9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 60, y); g.lineTo(x + 60, y + 46); g.stroke(); g.strokeStyle = '#46517e'; g.lineWidth = 5; g.stroke();
    }
  }
  if (w > 300 && h > 160) {      // landing pad
    const x = w * (0.35 + R() * 0.3), y = h / 2; g.fillStyle = '#0d1020'; g.beginPath(); g.arc(x, y, 54, 0, TAU); g.fill(); g.strokeStyle = ACID; g.lineWidth = 4; g.stroke();
    g.font = `800 52px ${FONT_BIG}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ACID; g.fillText('H', x, y + 3);
  }
  return c;
}

const signSprites = {};
function signSprite(s) {
  const key = s.text + s.color;
  if (signSprites[key]) return signSprites[key];
  const jp = /[^\x00-\x7F]/.test(s.text), font = `800 44px ${jp ? FONT_JP : FONT_BIG}`;
  const m = makeCanvas(4, 4).getContext('2d'); m.font = font;
  const w = Math.ceil(m.measureText(s.text).width) + 70, c = makeCanvas(w * 1.5, 110 * 1.5), g = c.getContext('2d');
  g.scale(1.5, 1.5);
  g.fillStyle = 'rgba(5,6,16,.82)'; g.fillRect(16, 18, w - 32, 74);
  g.shadowColor = s.color; g.shadowBlur = 22; g.strokeStyle = s.color; g.lineWidth = 3; g.strokeRect(20, 22, w - 40, 66);
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = s.color; g.fillText(s.text, w / 2, 58); g.shadowBlur = 8; g.fillStyle = mix(s.color, '#ffffff', 0.72); g.fillText(s.text, w / 2, 58);
  return (signSprites[key] = { c, w, h: 110 });
}

// Prepare the big pictures. One per frame, so the menu does not stop.
let bakeQueue = [];
function startBake() {
  const want = Math.min(quality.bake, Math.max(0.7, Math.round(view.scale * dpr * 10) / 10));
  if (ground.scale && Math.abs(want - ground.scale) < 0.16) return;
  ground.scale = want;
  bakeQueue = [];
  const near = Math.floor(cam.x / CHUNK);
  const order = [...Array(CHUNKS).keys()].sort((a, b) => Math.abs(a - near) - Math.abs(b - near));
  for (const i of order) bakeQueue.push(() => { ground.tiles[i] = bakeGround(i); });
  for (const b of [...BLOCKS, ...decor.towersBg]) bakeQueue.push(() => { ground.roofs[b.i] = bakeRoof(b); });
}
function bakeStep(n) { while (n-- > 0 && bakeQueue.length) bakeQueue.shift()(); }

function resize() {
  const r = { width: window.innerWidth, height: window.innerHeight };
  dpr = Math.min(quality.dpr, window.devicePixelRatio || 1);
  view.cw = Math.max(1, r.width); view.ch = Math.max(1, r.height);
  canvas.width = Math.round(view.cw * dpr); canvas.height = Math.round(view.ch * dpr);
  zoomView();
  const mr = mm.getBoundingClientRect(), md = Math.min(2, window.devicePixelRatio || 1);
  if (mr.width) { mm.width = Math.round(mr.width * md); mm.height = Math.round(mr.height * md); }
  startBake();
}
function zoomView() {
  view.scale = Math.min(view.ch / VIEW_H, view.cw / 1150) * cam.zoom * (1 + (reducedMotion ? 0 : cam.punch));
  view.w = view.cw / view.scale; view.h = view.ch / view.scale;
}

/* =====================================================================
   Every frame
   ===================================================================== */
let power = 1;        // electricity of the city: 1 is normal, 0 is a blackout
function updatePower(dt) {
  const want = isBlackout() && !state.over ? 0 : 1;
  power += clamp(want - power, -dt * 1.6, dt * 0.9);
}
const flick = () => (power >= 1 ? 1 : power <= 0 ? 0 : Math.max(0, power + (Math.random() - 0.5) * 0.7 * (reducedMotion ? 0 : 1)));

function drawGround(x0, x1) {
  const S = ground.scale;
  ctx.fillStyle = '#1a1e33'; ctx.fillRect(x0, -200, x1 - x0, WORLD_H + 400);
  for (let i = Math.max(0, Math.floor(x0 / CHUNK)); i <= Math.min(CHUNKS - 1, Math.floor(x1 / CHUNK)); i++) {
    const t = ground.tiles[i];
    if (t) ctx.drawImage(t, i * CHUNK, -GROUND_PAD, t.width / S + 0.6, t.height / S);
  }
  // moving water
  if (x0 < MID_X + 140 && x1 > MID_X - 140) {
    const t = clock();
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const y = ((i * 171 + t * (46 + (i % 5) * 16)) % (WORLD_H + 160)) - 80;
      if (y > LANE_MID_Y - 165 && y < LANE_MID_Y + 135) continue;
      const k = ((i * 37) % 100) / 100, x = lerp(canalL(y) + 14, canalR(y) - 14, k), l = 26 + (i * 13) % 50;
      ctx.strokeStyle = `rgba(90,255,235,${0.1 + (i % 4) * 0.06})`; ctx.lineWidth = 2 + (i % 3) * 1.6;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 7 * Math.sin(y / 60 + i), y + l / 2, lerp(canalL(y + l) + 14, canalR(y + l) - 14, k), y + l); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

let lightCanvas = null, lctx = null;
function drawLight() {
  if (!quality.light) return;
  const D = 6, w = Math.ceil(view.cw / D), h = Math.ceil(view.ch / D);
  if (!lightCanvas || lightCanvas.width !== w || lightCanvas.height !== h) { lightCanvas = makeCanvas(w, h); lctx = lightCanvas.getContext('2d', { alpha: false }); }
  if (!ground.light) ground.light = bakeLight();
  const g = lctx, k = view.scale / D, ox = w / 2 - cam.x * k, oy = h / 2 - cam.y * k, p = flick();
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  const sky = storm.flash * storm.flash * 110;
  g.fillStyle = `rgb(${Math.round(lerp(34, 104, p) + sky)},${Math.round(lerp(38, 106, p) + sky)},${Math.round(lerp(72, 158, p) + sky)})`; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.12 + 0.88 * p;
  g.drawImage(ground.light, ox, oy, WORLD_W * k, WORLD_H * k);
  const spot = (x, y, r, color, a) => {
    const X = ox + x * k, Y = oy + y * k, r2 = r * k;
    if (X < -r2 || X > w + r2 || Y < -r2 || Y > h + r2) return;
    g.globalAlpha = clamp(a, 0, 1); g.drawImage(glowSprite(color), X - r2, Y - r2, r2 * 2, r2 * 2);
  };
  for (const u of state.units) {
    if (!u.alive || (u.hidden && u.team === DUSK && state.player)) continue;
    const t = TEAM[u.team];
    if (u.kind === 'hero') { spot(u.x, u.y, 210, '#ffffff', 0.75); spot(u.x, u.y, 300, u.look.accent, 0.4); }
    else if (u.kind === 'tower') spot(u.x, u.y, 340, t.main, (0.25 + 0.6 * p) * (u.swing > 0 ? 1.2 : 1));
    else if (u.kind === 'beacon') { spot(u.x, u.y, 560, t.main, 0.8); spot(u.x, u.y, 240, '#ffffff', 0.35); }
    else if (u.kind === 'twin') spot(u.x, u.y, 200, t.main, 0.5);
    else if (u.r > 40) { spot(u.x, u.y, 330, t.main, 0.8); spot(u.x, u.y, 170, '#ffffff', 0.7); }
    else { spot(u.x, u.y, 92, '#ffffff', 0.62); spot(u.x, u.y, 130, t.main, 0.42); }
  }
  for (const q of state.projectiles) spot(q.x, q.y, q.big ? 220 : q.radius > 60 ? 330 : 150, q.color, 0.8);
  for (const a of state.aoes) spot(a.x, a.y, a.r * 1.5, `rgb(${a.color})`, 0.3 + 0.5 * a.t / a.delay);
  extraLights(spot);
  for (const l of state.lasers) spot(l.x, l.y, 520, '#ffd23d', l.t > 0 ? 1 : 0.4);
  for (const s of state.powers) if (s.type) spot(s.x, s.y, 180, POWERS[s.type].color, 0.8);
  for (const f of state.fx) if (f.type === 'flash') spot(f.x, f.y, f.r * 1.7, f.color, 1 - f.t / f.life);
  g.globalAlpha = 1;
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.imageSmoothingEnabled = true;
  ctx.drawImage(lightCanvas, cam.x - view.w / 2, cam.y - view.h / 2, view.w * (w * D / view.cw), view.h * (h * D / view.ch));
  ctx.restore();
}

let laneGradient = null;
const laneGlow = () => laneGradient || (laneGradient = sideGradient(ctx, TEAM[DAWN].main, '#c9a6ff', TEAM[DUSK].main));
// Lights that run along the road edges toward the enemy.
function drawLanePulse(x0, x1) {
  const t = clock(), b = beat() * (0.4 + 0.6 * cityHeat);
  // the road edges breathe with the music
  if (b > 0.05 && power > 0.1) { ctx.globalCompositeOperation = 'lighter'; for (const off of [-117, 117]) { ctx.beginPath(); for (let x = Math.max(0, x0); x <= x1; x += 40) ctx.lineTo(x, laneY(x) + off); ctx.lineWidth = 10 + 12 * b; ctx.lineCap = 'butt'; ctx.strokeStyle = laneGlow(); ctx.globalAlpha = 0.34 * b * power; ctx.stroke(); } ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  for (const off of [-117, 117]) for (let i = 0; i < 14; i++) {
    const team = i % 2, x = team === DAWN ? (t * 340 + i * 457) % MID_X : WORLD_W - (t * 340 + i * 457) % MID_X;
    if (x < x0 || x > x1) continue;
    glow(x, laneY(x) + off, 60, TEAM[team].main, 0.55 * power, 0.35); glow(x, laneY(x) + off, 16, '#ffffff', 0.9 * power);
  }
}

/* ---------- buildings with height ---------- */
const LIT = ['#ffd99a', '#8fe6ff', '#ff9ccc', '#fff3c9'];
function drawBuilding(b, dim) {
  const k = up(b.z), rx = px(b.x, b.z), ry = py(b.y, b.z), rw = b.w * k, rh = b.h * k, p = flick();
  const wall = (ax, ay, bx, by, shade, seed) => {       // one side, from the ground edge to the roof edge
    const X0 = px(ax, b.z), Y0 = py(ay, b.z), X1 = px(bx, b.z), Y1 = py(by, b.z);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(X1, Y1); ctx.lineTo(X0, Y0); ctx.closePath();
    ctx.fillStyle = shade; ctx.fill();
    const len = Math.hypot(bx - ax, by - ay), cols = Math.max(2, Math.round(len / 34)), floors = Math.max(2, Math.round(b.z / 30)), depth = Math.hypot(X0 - ax, Y0 - ay) + Math.hypot(X1 - bx, Y1 - by);
    if (depth < 16) return;
    ctx.lineCap = 'butt'; ctx.lineWidth = Math.max(1.4, depth / 2 / floors * 0.42);
    for (let c = 0; c < LIT.length; c++) {
      ctx.strokeStyle = LIT[c]; ctx.globalAlpha = (0.12 + 0.72 * p) * (dim || 1); ctx.beginPath();
      for (let f = 0; f < floors; f++) {
        const z = (f + 0.6) / floors * b.z, x0 = px(ax, z), y0 = py(ay, z), x1 = px(bx, z), y1 = py(by, z);
        for (let i = 0; i < cols; i++) {
          const n = (Math.imul(seed + f * 131 + i * 977, 2654435761) >>> 24);
          if (n > 104 || (n & 3) !== c) continue;
          const q0 = (i + 0.2) / cols, q1 = (i + 0.8) / cols;
          ctx.moveTo(lerp(x0, x1, q0), lerp(y0, y1, q0)); ctx.lineTo(lerp(x0, x1, q1), lerp(y0, y1, q1));
        }
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  const x1 = b.x + b.w, y1 = b.y + b.h, s = b.i * 7919;
  if (cam.y < b.y) wall(b.x, b.y, x1, b.y, '#1a2040', s + 1);
  if (cam.y > y1) wall(b.x, y1, x1, y1, '#1d2347', s + 2);
  if (cam.x < b.x) wall(b.x, b.y, b.x, y1, '#141935', s + 3);
  if (cam.x > x1) wall(x1, b.y, x1, y1, '#141935', s + 4);
  const roof = ground.roofs[b.i];
  if (roof) ctx.drawImage(roof, rx, ry, rw, rh); else { ctx.fillStyle = '#12162a'; ctx.fillRect(rx, ry, rw, rh); }
  if (p < 0.9) { ctx.fillStyle = `rgba(4,5,14,${0.55 * (1 - p)})`; ctx.fillRect(rx, ry, rw, rh); }
  // blinking light on a mast
  if (b.i % 2) {
    const mx = b.x + b.w * 0.8, my = b.y + b.h * 0.25, z = b.z + 70, on = Math.sin(clock() * 3 + b.i) > 0.3;
    ctx.strokeStyle = '#46517e'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(px(mx, b.z), py(my, b.z)); ctx.lineTo(px(mx, z), py(my, z)); ctx.stroke();
    if (on) glow(px(mx, z), py(my, z), 26, '#ff2438', 1);
  }
}
function drawBuildings(x0, x1) {
  const near = b => (b.x + b.w) > x0 - 200 && b.x < x1 + 200;
  const far = b => Math.max(Math.abs(b.x + b.w / 2 - cam.x) - b.w / 2, 0) + Math.max(Math.abs(b.y + b.h / 2 - cam.y) - b.h / 2, 0);
  const list = BLOCKS.filter(near);
  if (cam.y - view.h / 2 < BAND_TOP + 10) list.push(...decor.towersBg.filter(b => b.y < 850 && near(b)));
  if (cam.y + view.h / 2 > BAND_BOTTOM - 10) list.push(...decor.towersBg.filter(b => b.y > 850 && near(b)));
  list.sort((a, b) => far(b) - far(a));
  for (const b of list) drawBuilding(b);
  const t = clock(), pulse = beat();
  for (const s of decor.signs) {
    const X = px(s.x, s.z), Y = py(s.y, s.z);
    if (X < x0 - 200 || X > x1 + 200 || Y < cam.y - view.h / 2 - 80 || Y > cam.y + view.h / 2 + 80) continue;
    let a = flick();
    if (s.flicker && !reducedMotion) { const n = Math.sin(t * 1.7 + s.seed) + Math.sin(t * 13 + s.seed * 3); if (n > 1.2) a *= 0.25; }
    const q = signSprite(s), k = Math.min(s.size / 44, (s.max || 1e9) / q.w) * up(s.z), w = q.w * k, h = q.h * k;
    ctx.globalAlpha = 0.25 + 0.75 * a; ctx.drawImage(q.c, X - w / 2, Y - h / 2, w, h); ctx.globalAlpha = 1;
    glow(X, Y, w * 0.7, s.color, (0.2 + 0.2 * pulse) * a, 0.6);
  }
}
function drawLamps(x0, x1) {
  const p = flick();
  for (const l of decor.lamps) {
    if (l.x < x0 || l.x > x1) continue;
    const z = 120, hx = l.x, hy = l.y - l.side * 34;
    ctx.fillStyle = '#0a0d1a'; circle(l.x, l.y, 9); ctx.fill(); ctx.strokeStyle = '#4b557f'; ctx.lineWidth = 2; ctx.stroke();
    ctx.lineCap = 'round'; ctx.strokeStyle = '#2b3355'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(px(l.x, z), py(l.y, z)); ctx.lineTo(px(hx, z + 8), py(hy, z + 8)); ctx.stroke();
    ctx.fillStyle = p > 0.4 ? '#f4fbff' : '#2b3355'; ctx.beginPath(); ctx.ellipse(px(hx, z), py(hy, z), 10, 7, 0, 0, TAU); ctx.fill();
    glow(px(hx, z), py(hy, z), 60, l.color, 0.75 * p);
  }
}

/* ---------- weather and traffic ---------- */
function puff(x, y, r, a, light) {
  ctx.globalAlpha = a; ctx.drawImage(glowSprite(light ? '#b9c8f2' : '#5b668f'), x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1;
}
function drawSteam(x0, x1) {
  const t = clock();
  for (const z of STEAM) {
    if (z.x < x0 - 160 || z.x > x1 + 160) continue;
    const mine = state.player && state.player.zone && state.player.zone.x === z.x;
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4 + Math.sin(t * 0.22 + i) * 0.5, d = z.r * (0.12 + 0.62 * ((i * 0.37) % 1)), r = z.r * (0.62 + 0.14 * Math.sin(t * 0.7 + i * 1.7));
      puff(z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.85, r, mine ? 0.13 : 0.27, i % 2);
    }
    ctx.strokeStyle = `rgba(190,205,255,${mine ? 0.35 : 0.16})`; ctx.lineWidth = 2; ctx.setLineDash([6, 14]); circle(z.x, z.y, z.r); ctx.stroke(); ctx.setLineDash([]);
  }
  for (const v of decor.vents) {
    if (v.x < x0 - 60 || v.x > x1 + 60) continue;
    for (let i = 0; i < 4; i++) { const k = (t * 0.34 + v.phase + i / 4) % 1; puff(v.x + Math.sin(k * 5 + v.phase) * 14, v.y - k * 90, 18 + 46 * k, 0.26 * (1 - k), true); }
  }
}
function drawTraffic(x0, x1) {
  const t = clock(), span = WORLD_W + 1200;
  for (const c of decor.cars) {
    const L = c.across ? span : WORLD_H + 1400, q = (((c.phase + t * c.speed) % L) + L) % L - 600, gx = c.across ? q : c.lane, gy = c.across ? c.lane : q;
    const X = px(gx, c.z), Y = py(gy, c.z);
    if (X < x0 - 100 || X > x1 + 100 || Y < cam.y - view.h / 2 - 120 || Y > cam.y + view.h / 2 + 120) continue;
    ctx.save(); ctx.globalAlpha = c.across ? 1 : 0.55; ctx.translate(X, Y); ctx.rotate((c.across ? 0 : Math.PI / 2) + (c.speed < 0 ? Math.PI : 0));
    const l = c.len, w = 34;
    ctx.fillStyle = '#0b0e1c'; ctx.beginPath(); ctx.moveTo(l / 2, -w * 0.24); ctx.lineTo(l * 0.26, -w / 2); ctx.lineTo(-l * 0.42, -w / 2); ctx.lineTo(-l / 2, -w * 0.3); ctx.lineTo(-l / 2, w * 0.3); ctx.lineTo(-l * 0.42, w / 2); ctx.lineTo(l * 0.26, w / 2); ctx.lineTo(l / 2, w * 0.24); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3d4875'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = rgba(c.color, 0.55); ctx.fillRect(-l * 0.2, -w * 0.3, l * 0.34, w * 0.6); ctx.fillStyle = '#070912'; ctx.fillRect(-l * 0.12, -w * 0.22, l * 0.2, w * 0.44);
    glow(l * 0.62, 0, 70, '#dff2ff', 0.6, 0.45); glow(l / 2, -9, 14, '#ffffff', 1); glow(l / 2, 9, 14, '#ffffff', 1);
    glow(-l / 2, -9, 22, '#ff2438', 1); glow(-l / 2, 9, 22, '#ff2438', 1); glow(0, 0, l * 0.9, c.color, 0.25, 0.6);
    ctx.restore();
  }
}
// A big hologram fish swims above the canal.
function drawKoi(x0, x1) {
  if (x0 > MID_X + 420 || x1 < MID_X - 420 || !quality.light) return;
  const t = clock() * 0.16, z = 150, n = 16, pts = [], p = flick();
  const at = u => ({ x: MID_X + Math.sin(u * 2.1) * 200, y: LANE_MID_Y + Math.sin(u) * 620 });
  for (let i = 0; i < n; i++) { const a = at(t - i * 0.024), w = Math.sin(clock() * 2.4 - i * 0.5) * i * 1.3, b = at(t - i * 0.024 - 0.01), an = Math.atan2(a.y - b.y, a.x - b.x) + Math.PI / 2; pts.push({ x: px(a.x + Math.cos(an) * w, z), y: py(a.y + Math.sin(an) * w, z), an }); }
  const width = i => [16, 27, 34, 37, 38, 36, 33, 29, 25, 20, 16, 12, 9, 12, 22, 34][i];
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.3 * p;
  const body = (k, color) => { ctx.beginPath(); for (let i = 0; i < n; i++) ctx.lineTo(pts[i].x + Math.cos(pts[i].an) * width(i) * k, pts[i].y + Math.sin(pts[i].an) * width(i) * k); for (let i = n - 1; i >= 0; i--) ctx.lineTo(pts[i].x - Math.cos(pts[i].an) * width(i) * k, pts[i].y - Math.sin(pts[i].an) * width(i) * k); ctx.closePath(); ctx.fillStyle = color; ctx.fill(); };
  body(1, '#ff6a2e'); body(0.55, '#ffd23d');
  ctx.strokeStyle = '#ffb06a'; ctx.lineWidth = 2; for (let i = 1; i < n - 3; i += 1) { ctx.beginPath(); ctx.arc(pts[i].x, pts[i].y, width(i) * 0.8, pts[i].an + 0.4, pts[i].an + Math.PI - 0.4); ctx.stroke(); }
  for (const [i, s] of [[3, 1], [3, -1], [8, 1], [8, -1]]) { const q = pts[i], f = Math.sin(clock() * 2 + i) * 0.25; ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.quadraticCurveTo(q.x + Math.cos(q.an + (0.5 + f) * s) * 70 * s, q.y + Math.sin(q.an + (0.5 + f) * s) * 70 * s, q.x + Math.cos(q.an + (1.1 + f) * s) * 58 * s, q.y + Math.sin(q.an + (1.1 + f) * s) * 58 * s); ctx.fillStyle = '#ff8a4a'; ctx.fill(); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
const drops = Array.from({ length: 170 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 0.7 + Math.random() * 0.6, p: Math.random() }));
function drawRain() {
  if (!quality.rain || reducedMotion) return;
  const t = clock(), n = Math.floor(drops.length * quality.rain), left = cam.x - view.w / 2 - 60, topY = cam.y - view.h / 2 - 60, w = view.w + 120, h = view.h + 120;
  ctx.strokeStyle = 'rgba(170,205,255,.32)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.beginPath();
  const rings = [];
  for (let i = 0; i < n; i++) {
    const d = drops[i], run = t * d.s * 1.5 + d.p, k = run % 1, cyc = Math.floor(run);
    // each drop has its own place on the ground, and falls to it from above
    const gx = left + (((d.x + cyc * 0.377) * w - left) % w + w) % w, gy = topY + (((d.y + cyc * 0.619) * h - topY) % h + h) % h;
    if (k < 0.72) { const z = (1 - k / 0.72) * 620, z2 = z + 90; ctx.moveTo(px(gx, z) + z * 0.12, py(gy, z)); ctx.lineTo(px(gx, z2) + z2 * 0.12, py(gy, z2)); }
    else rings.push(gx, gy, (k - 0.72) / 0.28);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(190,220,255,.4)'; ctx.lineWidth = 1.2;
  for (let i = 0; i < rings.length; i += 3) { ctx.globalAlpha = 1 - rings[i + 2]; ctx.beginPath(); ctx.ellipse(rings[i], rings[i + 1], 3 + 11 * rings[i + 2], (3 + 11 * rings[i + 2]) * 0.7, 0, 0, TAU); ctx.stroke(); }
  ctx.globalAlpha = 1;
}

/* =====================================================================
   Minimap and camera
   ===================================================================== */
function drawMinimap() {
  const w = mm.width, h = mm.height, m = mctx, D = Math.min(2, window.devicePixelRatio || 1);
  if (!w) return;
  const kx = w / WORLD_W, y0 = BAND_TOP - 40, ky = h / (BAND_BOTTOM + 40 - y0), Y = y => (y - y0) * ky, t = clock();
  m.setTransform(1, 0, 0, 1, 0, 0); m.globalAlpha = 1;
  m.fillStyle = '#0a0d1c'; m.fillRect(0, 0, w, h);
  m.fillStyle = '#0f5f6b'; m.fillRect((MID_X - 90) * kx, 0, 180 * kx, h);
  m.strokeStyle = '#3a4470'; m.lineWidth = 200 * ky; m.lineCap = 'butt'; m.beginPath();
  for (let x = 0; x <= WORLD_W; x += 200) m.lineTo(x * kx, Y(laneY(x)));
  m.stroke();
  m.fillStyle = '#2a3154'; for (const b of BLOCKS) m.fillRect(b.x * kx, Y(b.y), b.w * kx, b.h * ky);
  m.fillStyle = 'rgba(190,205,255,.28)'; for (const s of STEAM) { m.beginPath(); m.arc(s.x * kx, Y(s.y), 100 * kx, 0, TAU); m.fill(); }
  const dot = (x, y, r, color) => { m.fillStyle = color; m.beginPath(); m.arc(x * kx, Y(y), r * D, 0, TAU); m.fill(); };
  for (const c of state.camps) if (c.units.some(u => u.alive)) { m.strokeStyle = TEAM[ROGUE].main; m.lineWidth = 1.5 * D; const s = 3 * D; m.strokeRect(c.x * kx - s, Y(c.y) - s, s * 2, s * 2); }
  for (const s of state.powers) if (s.type) { const r = (3 + Math.sin(t * 5) * 0.8) * D; m.fillStyle = POWERS[s.type].color; m.beginPath(); m.moveTo(s.x * kx, Y(s.y) - r); m.lineTo(s.x * kx + r, Y(s.y)); m.lineTo(s.x * kx, Y(s.y) + r); m.lineTo(s.x * kx - r, Y(s.y)); m.fill(); }
  if (trainSoon() && Math.sin(t * 12) > 0) { m.fillStyle = 'rgba(255,70,60,.9)'; m.fillRect((MID_X - 60) * kx, 0, 120 * kx, h); }
  if (state.boss) { dot(state.boss.x, state.boss.y, 5.5, TEAM[ROGUE].main); dot(state.boss.x, state.boss.y, 2.5, '#0a0d1c'); }
  for (const u of state.units) {
    if (u.kind === 'hero' || u.team === ROGUE || (!u.alive && isSoft(u))) continue;
    const c = u.alive ? TEAM[u.team].main : '#4a5470';
    if (u.kind === 'beacon') { dot(u.x, u.y, 6, c); if (u.alive) dot(u.x, u.y, 2.6, '#fff'); }
    else if (u.kind === 'tower') { m.fillStyle = c; m.fillRect(u.x * kx - 3 * D, Y(u.y) - 3 * D, 6 * D, 6 * D); }
    else dot(u.x, u.y, u.type === 'warden' ? 4.5 : u.kind === 'twin' ? 3 : 1.5, u.kind === 'twin' ? '#ffffff' : c);
  }
  for (const u of state.heroes.slice().sort((a, b) => (a === state.player) - (b === state.player))) {   // draw the player last, on top of the others
    if (!u.alive || (u.hidden && u.team === DUSK && state.player)) continue;
    const me = u === state.player;
    dot(u.x, u.y, me ? 6 : 5, me ? '#fff' : '#05060d'); dot(u.x, u.y, me ? 4 : 3.8, TEAM[u.team].main);
  }
  m.strokeStyle = 'rgba(255,255,255,.6)'; m.lineWidth = D;
  m.strokeRect((cam.x - view.w / 2) * kx, Math.max(0.5, Y(cam.y - view.h / 2)), view.w * kx, Math.min(h - 1, view.h * ky));
}

function updateCamera(dt, snap) {
  const p = state.player;
  let tx, ty, k;
  zoomView();
  if (ui.cine) { tx = ui.cine.x; ty = ui.cine.y; k = 1 - Math.exp(-dt * 3.2); }
  else if (p) {
    // look a little toward the pointer, so you see more of the place you aim at
    const lead = p.alive && !ui.paused ? 0.1 : 0, m = mouseWorld();
    tx = p.x + clamp(m.x - p.x, -700, 700) * lead; ty = p.y + clamp(m.y - p.y, -450, 450) * lead; k = 1 - Math.exp(-dt * 7);
  } else {
    const a = frontCreep(DAWN), b = a && nearestEnemy(a, 1500);
    tx = a ? (b ? (a.x + b.x) / 2 : a.x) : MID_X;
    ty = laneY(tx) + 40;
    k = snap ? 1 : 1 - Math.exp(-dt * 1.1);
  }
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * k;
  cam.x = view.w >= WORLD_W ? MID_X : clamp(cam.x, view.w / 2, WORLD_W - view.w / 2);
  cam.y = view.h >= WORLD_H ? WORLD_H / 2 : clamp(cam.y, view.h / 2, WORLD_H - view.h / 2);
}
