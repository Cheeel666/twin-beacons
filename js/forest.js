'use strict';
/* =====================================================================
   Drawing the Old Park: the ground of the forest, trees with real height, the shops, altars, old things,
   new monsters, the Midnight Parade, the blood moon and all the small life between the trees.
   The rules are in park.js, the places in data.js.
   ===================================================================== */
let redMoon = 0;            // 0..1, how red the night is now
function updateRedMoon(dt) { redMoon += ((moonUp() && !state.over ? 1 : 0) - redMoon) * Math.min(1, dt * 1.2); }

// Small things that change nothing: lanterns beside the trails, mushrooms, bushes, stones.
const wood = { lanterns: [], shrooms: [], bushes: [] };
(function buildWood() {
  const R = seeded(505);
  for (const t of TRAILS) {
    let left = 120, side = 1;
    for (let i = 1; i < t.length; i++) {
      const [ax, ay] = t[i - 1], [bx, by] = t[i], len = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / len, uy = (by - ay) / len;
      for (let d = left; d < len; d += 235) {
        side = -side;
        const x = ax + ux * d - uy * side * (TRAIL_HALF + 6), y = ay + uy * d + ux * side * (TRAIL_HALF + 6);
        if (inPark(x, y) && !inWall(x, y, 10) && trailDist(x, y) > TRAIL_HALF - 12 && Math.abs(x - MID_X) > 190) wood.lanterns.push({ x, y, seed: R() * 50 });
      }
      left = 90 + R() * 90;
    }
  }
  for (const t of TREES) {
    const n = 5 + Math.floor(t.r / 12);
    for (let i = 0; i < n; i++) { const a = t.turn + i * TAU / n + (R() - 0.5) * 0.5, d = t.r * (0.86 + R() * 0.24); wood.bushes.push({ x: t.x + Math.cos(a) * d, y: t.y + Math.sin(a) * d, r: 13 + R() * 17, tone: R(), seed: Math.floor(R() * 1e6), dead: t.kind === 'dead' && R() < 0.7 }); }
    if (R() < 0.75) { const a = R() * TAU, d = t.r + 12 + R() * 22, x = t.x + Math.cos(a) * d, y = t.y + Math.sin(a) * d; if (inPark(x, y) && trailDist(x, y) > TRAIL_HALF) wood.shrooms.push({ x, y, n: 3 + Math.floor(R() * 5), color: pickR(R, ['#7fe8d0', '#7fe8d0', '#b99aff', '#ffb36a']), seed: Math.floor(R() * 1e6) }); }
  }
})();

/* =====================================================================
   The ground (one time, into the big tiles)
   ===================================================================== */
function trailLine(g, t) {
  g.beginPath(); g.moveTo(t[0][0], t[0][1]);
  for (let i = 1; i < t.length - 1; i++) g.quadraticCurveTo(t[i][0], t[i][1], (t[i][0] + t[i + 1][0]) / 2, (t[i][1] + t[i + 1][1]) / 2);
  g.lineTo(t[t.length - 1][0], t[t.length - 1][1]);
}
function bakePark(g, a, b) {
  if (b < PARK_X - 60 || a > WORLD_W - PARK_X + 60) return;
  const S = 32, x0 = Math.floor(a / S) - 1, x1 = Math.ceil(b / S) + 1, y1 = Math.ceil(BAND_BOTTOM / S);
  const EARTH = ['#3c4a2e', '#46522f', '#4c4a2e', '#374531', '#534a30', '#33412c'];
  for (let ty = Math.floor(BAND_TOP / S); ty < y1; ty++) for (let tx = x0; tx < x1; tx++) {
    const Q = seeded(tx * 6151 + ty * 92821 + 5), x = (tx + Q()) * S, y = (ty + Q()) * S, d = parkDepth(x, y);
    if (d < -4 - Q() * 26) continue;
    g.globalAlpha = d > 30 ? 0.95 : 0.7; g.fillStyle = EARTH[Math.floor(Q() * EARTH.length)]; g.beginPath(); g.ellipse(x, y, 27 + Q() * 20, 21 + Q() * 16, Q() * 3, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  // big soft dark and light places
  for (let i = 0; i < 40; i++) { const Q = seeded(i * 911 + x0 * 37), x = lerp(a, b, Q()), y = lerp(BAND_TOP, BAND_BOTTOM, Q()), r = 80 + Q() * 150; if (parkDepth(x, y) < r * 0.7) continue; g.globalAlpha = 0.16 + Q() * 0.14; g.drawImage(glowSprite(Q() < 0.6 ? '#10160c' : '#8f9a5a'), x - r, y - r * 0.8, r * 2, r * 1.6); }
  g.globalAlpha = 1; g.save(); g.beginPath(); g.rect(a, BAND_TOP - 40, b - a, BAND_BOTTOM - BAND_TOP + 80); g.clip();
  // trails: old earth, two wheel tracks, flat stones
  const near = TRAILS.filter(t => t.some(q => q[0] > a - 700 && q[0] < b + 700));
  for (const [w, c] of [[TRAIL_HALF * 2 + 34, 'rgba(24,22,12,.35)'], [TRAIL_HALF * 2 + 10, '#4a3f2b'], [TRAIL_HALF * 2 - 12, '#64543a'], [TRAIL_HALF * 1.25, '#6f5e42']]) for (const t of near) { trailLine(g, t); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }
  // rough borders: grass grows into the trail, and earth goes into the grass
  for (const t of near) { const Q = seeded(t[0][0] * 3 + t[1][1]); for (let i = 1; i < t.length; i++) { const [ax, ay] = t[i - 1], [bx, by] = t[i], len = Math.hypot(bx - ax, by - ay), rot = Math.atan2(by - ay, bx - ax);
    for (let d = 0; d < len; d += 9) for (const s of [-1, 1]) { const off = s * (TRAIL_HALF + 5 + (Q() - 0.5) * 34), x = ax + (bx - ax) * d / len - Math.sin(rot) * off, y = ay + (by - ay) * d / len + Math.cos(rot) * off, r = 9 + Q() * 16, k = Q(); if (x < a - 40 || x > b + 40 || trailDist(x, y) < TRAIL_HALF - 16 || !inPark(x, y)) continue; g.globalAlpha = 0.85; g.fillStyle = k < 0.62 ? EARTH[Math.floor(Q() * EARTH.length)] : k < 0.84 ? '#4a3f2b' : '#5c4d34'; g.beginPath(); g.ellipse(x, y, r, r * 0.7, Q() * 3, 0, TAU); g.fill(); }
  } } g.globalAlpha = 1;
  // places without trees
  const open = [...STORES.map(o => [o.x, o.y, 150]), ...ALTARS.map(o => [o.x, o.y, 150]), ...CAMPS.map(o => [o.x, o.y, 124]), ...SIGHTS.map(o => [o.x, o.y, o.r + 60]), ...BOSS_PITS.map(o => [o.x, o.y, 230])];
  for (const [x, y, r] of open) if (x > a - r && x < b + r && inPark(x, y)) for (const [k, c] of [[1.06, 'rgba(24,22,12,.4)'], [1, '#54472f'], [0.82, '#65553b']]) { const Q = seeded(Math.floor(x * 3 + y)); g.fillStyle = c; g.beginPath(); for (let i = 0; i < 22; i++) { const q = i * TAU / 22, d = r * k * (0.93 + Q() * 0.13); g.lineTo(x + Math.cos(q) * d, y + Math.sin(q) * d); } g.closePath(); g.fill(); }
  g.lineCap = 'butt'; for (const t of near) { const Q = seeded(t[0][0] + t[1][1]); for (let i = 1; i < t.length; i++) { const [ax, ay] = t[i - 1], [bx, by] = t[i], len = Math.hypot(bx - ax, by - ay), rot = Math.atan2(by - ay, bx - ax);
    for (let d = 10; d < len; d += 30 + Q() * 20) { const off = (Q() - 0.5) * TRAIL_HALF * 1.35, x = ax + (bx - ax) * d / len - Math.sin(rot) * off, y = ay + (by - ay) * d / len + Math.cos(rot) * off, w = 9 + Q() * 15, v = Q(); if (x < a - 30 || x > b + 30) continue;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x + 2, y + 3, w, w * 0.68, rot + Q(), 0, TAU); g.fill(); g.fillStyle = mix('#6f6656', v < 0.5 ? '#57503f' : '#8d826a', Math.abs(v - 0.5) * 1.8); g.beginPath(); g.ellipse(x, y, w, w * 0.66, rot + Q(), 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,240,205,.16)'; g.lineWidth = 1.4; g.beginPath(); g.ellipse(x, y - 1, w * 0.8, w * 0.5, rot, 3.4, 5.6); g.stroke(); }
  } }
  // grass and fallen leaves
  g.lineCap = 'round'; const G = seeded(x0 * 77 + 3), LEAF = ['#c98a35', '#a8502a', '#d8b04a', '#7c3a20', '#8a7a3a'];
  for (const c of ['#5f7340', '#75834a', '#2a3620']) { g.strokeStyle = c; g.lineWidth = 1.7; g.beginPath(); for (let i = 0; i < 1500; i++) { const x = lerp(a, b, G()), y = lerp(BAND_TOP, BAND_BOTTOM, G()), h = 5 + G() * 10; if (parkDepth(x, y) < 2 || trailDist(x, y) < TRAIL_HALF - 8 + G() * 14) continue; g.moveTo(x, y); g.quadraticCurveTo(x + 1, y - h * 0.6, x + (G() - 0.5) * 9, y - h); } g.stroke(); }
  for (let i = 0; i < 1500; i++) { const x = lerp(a, b, G()), y = lerp(BAND_TOP, BAND_BOTTOM, G()), s = 2.4 + G() * 3.4, d = parkDepth(x, y); if (d < -80 || d < 0 && G() < 0.75) continue; g.globalAlpha = 0.4 + G() * 0.5; g.fillStyle = LEAF[Math.floor(G() * 5)]; g.beginPath(); g.ellipse(x, y, s, s * 0.5, G() * 3, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
  // an old low stone border between the street and the park, broken in many places
  for (const l of LANES) for (const s of l === 0 ? [1] : l === 2 ? [-1] : [-1, 1]) for (let x = Math.max(PARK_X + 60, Math.floor(a / 34) * 34); x < Math.min(b, WORLD_W - PARK_X - 60); x += 34) {
    const q = laneSpot(x, l, s * (LANE_HALF + 40)), Q = seeded(x * 13 + l * 7 + s); if (Q() < 0.3 || trailDist(q.x, q.y) < TRAIL_HALF + 12 || Math.abs(x - MID_X) < 170) continue;
    g.save(); g.translate(q.x, q.y); g.rotate(q.a + (Q() - 0.5) * 0.2); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(-15, -5, 33, 15); g.fillStyle = mix('#77705f', '#5b5546', Q()); g.fillRect(-16, -7, 32, 13); g.fillStyle = 'rgba(255,240,210,.18)'; g.fillRect(-16, -7, 32, 3); if (Q() < 0.4) { g.fillStyle = 'rgba(90,120,60,.6)'; g.fillRect(-12, -6, 14, 9); } g.restore();
  }
  // under the trees: shadow, roots, bushes
  for (const t of TREES) {
    if (t.x < a - 200 || t.x > b + 200) continue;
    const Q = seeded(t.seed); g.globalAlpha = 0.75; g.drawImage(glowSprite('#070a05'), t.x - t.r * 2.1 + 10, t.y - t.r * 1.8 + 14, t.r * 4.2, t.r * 3.6); g.globalAlpha = 1;
    const n = 7; for (let i = 0; i < n; i++) { const q = t.turn + i * TAU / n + Q() * 0.5, L = t.r * (0.8 + Q() * 0.35), bend = (Q() - 0.5) * t.r * 0.5; for (const [w, c] of [[t.r * 0.24, '#1b130c'], [t.r * 0.15, t.kind === 'dead' ? '#6b6050' : '#55402a']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(t.x + Math.cos(q) * t.r * 0.2, t.y + Math.sin(q) * t.r * 0.2); g.quadraticCurveTo(t.x + Math.cos(q) * L * 0.6 - Math.sin(q) * bend, t.y + Math.sin(q) * L * 0.6 + Math.cos(q) * bend, t.x + Math.cos(q) * L, t.y + Math.sin(q) * L); g.stroke(); } }
  }
  for (const k of wood.bushes) {
    if (k.x < a - 40 || k.x > b + 40) continue;
    const Q = seeded(k.seed), base = k.dead ? '#4a4030' : k.tone < 0.7 ? '#33492c' : k.tone < 0.86 ? '#2c4a44' : '#6a4522', hi = k.dead ? '#7d6f52' : k.tone < 0.7 ? '#6d8a48' : k.tone < 0.86 ? '#5d9a88' : '#c08038';
    g.fillStyle = 'rgba(5,8,4,.5)'; g.beginPath(); g.ellipse(k.x + 4, k.y + 6, k.r * 1.1, k.r * 0.9, 0, 0, TAU); g.fill();
    for (let i = 0; i < 16; i++) { const q = Q() * TAU, d = Math.sqrt(Q()) * k.r * 0.8, up2 = 1 - i / 16; g.fillStyle = mix(base, hi, clamp(0.55 - up2 * 0.5 + (Q() - 0.5) * 0.3, 0, 1)); g.beginPath(); g.ellipse(k.x + Math.cos(q) * d - (1 - up2) * 3, k.y + Math.sin(q) * d - (1 - up2) * 4, k.r * 0.3, k.r * 0.19, Q() * 3, 0, TAU); g.fill(); }
  }
  for (const k of wood.shrooms) {
    if (k.x < a - 40 || k.x > b + 40) continue;
    const Q = seeded(k.seed); for (let i = 0; i < k.n; i++) { const x = k.x + (Q() - 0.5) * 40, y = k.y + (Q() - 0.5) * 28, r = 3 + Q() * 5; g.strokeStyle = '#d9ceb0'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x, y + r + 3); g.lineTo(x, y); g.stroke(); g.fillStyle = mix(k.color, '#2a2018', 0.25); g.beginPath(); g.ellipse(x, y, r, r * 0.7, 0, 0, TAU); g.fill(); g.fillStyle = '#fff8e0'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.2, r * 0.2, 0, TAU); g.fill(); }
  }
  // small signs of old stories: bones, a lost hat, playing cards, graves
  for (let i = 0; i < 26; i++) {
    const Q = seeded(i * 503 + x0 * 19), x = lerp(a, b, Q()), y = lerp(BAND_TOP, BAND_BOTTOM, Q()), k = Q(); if (parkDepth(x, y) < 40 || inWall(x, y, 24) || trailDist(x, y) < TRAIL_HALF + 8) continue;
    g.save(); g.translate(x, y); g.rotate((Q() - 0.5) * 0.9);
    if (k < 0.45) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(-10, -4, 26, 20); g.fillStyle = '#7d7767'; g.beginPath(); g.moveTo(-12, 13); g.lineTo(-12, -8); g.arc(0, -8, 12, Math.PI, 0); g.lineTo(12, 13); g.fill(); g.strokeStyle = '#a69d85'; g.lineWidth = 1.6; g.stroke(); g.beginPath(); g.moveTo(0, -13); g.lineTo(0, 4); g.moveTo(-5, -7); g.lineTo(5, -7); g.stroke(); }
    else if (k < 0.75) { g.strokeStyle = '#cfc4a4'; g.lineWidth = 3; for (let j = 0; j < 4; j++) { const q = Q() * 3; g.beginPath(); g.moveTo(-9 * Math.cos(q) + j * 5, -9 * Math.sin(q)); g.lineTo(9 * Math.cos(q) + j * 5, 9 * Math.sin(q)); g.stroke(); } g.fillStyle = '#ddd3b6'; g.beginPath(); g.arc(-10, 4, 6, 0, TAU); g.fill(); g.fillStyle = '#1b140d'; g.fillRect(-13, 3, 2.5, 2.5); g.fillRect(-9, 3, 2.5, 2.5); }
    else for (let j = 0; j < 4; j++) { g.save(); g.translate(j * 13 - 20, (Q() - 0.5) * 16); g.rotate(Q() * 3); g.fillStyle = '#e6dcc2'; g.fillRect(-5, -7, 10, 14); g.fillStyle = Q() < 0.5 ? '#a32a1e' : '#1c1712'; g.fillRect(-2, -3, 4, 6); g.restore(); }
    g.restore();
  }
  g.restore();
  for (const o of ALTARS) if (o.x > a - 200 && o.x < b + 200) { ritualGround(g, o.x, o.y, o.r - 8, '#a9d4ff', 8, 51); for (let i = 0; i < 8; i++) { const q = i * TAU / 8 + 0.2, x = o.x + Math.cos(q) * o.r, y = o.y + Math.sin(q) * o.r; g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x - 9, y - 6, 26, 24); g.fillStyle = '#77705f'; g.fillRect(x - 12, y - 12, 24, 24); g.fillStyle = '#9a917b'; g.fillRect(x - 12, y - 12, 24, 6); } }
  for (const o of STORES) if (o.x > a - 220 && o.x < b + 220) { g.strokeStyle = 'rgba(233,196,106,.5)'; ritual(g, o.x, o.y, 92, o.kind === 'zora' ? 7 : 6, o.kind === 'zora' ? 71 : 88, 2.4); }
}
// Light that does not move: goes into the small light map.
function parkLights(spot) {
  for (const l of wood.lanterns) { spot(l.x, l.y, 170, '#ffc878', 0.5); spot(l.x, l.y, 70, '#fff0d0', 0.45); }
  for (const s of wood.shrooms) spot(s.x, s.y, 95, s.color, 0.42);
  for (const s of STORES) { const c = STORE[s.kind].color; spot(s.x, s.y, 330, c, 0.62); spot(s.x, s.y, 170, '#fff0d0', 0.5); }
  for (const o of ALTARS) spot(o.x, o.y, 260, '#a9c4ff', 0.5);
  for (const o of SIGHTS) spot(o.x, o.y, o.kind === 'carousel' ? 340 : 180, o.kind === 'carousel' ? '#ffb86a' : o.kind === 'greenhouse' ? '#8df0a8' : '#c8d4ff', o.kind === 'carousel' ? 0.75 : 0.5);
  for (const o of CLEARINGS) spot(o.x, o.y, 260, '#b8c8ff', 0.3);          // the moon finds the places without trees
}

/* =====================================================================
   Trees
   ===================================================================== */
const PALETTES = [['#0e1912', '#1f3a26', '#5d8450'], ['#0c181b', '#1b3f40', '#5b9c8c'], ['#22150b', '#573416', '#bd7a30'], ['#200c0c', '#561d18', '#b0482e'], ['#141a10', '#33401f', '#8a9448']];
const crowns = {};
const CROWN = 260;
// A crown of leaves from above. dark: the lower part of the crown.
function crownSprite(pal, n, dark) {
  const key = pal + '/' + n + (dark ? 'd' : '');
  if (crowns[key]) return crowns[key];
  const c = crowns[key] = makeCanvas(CROWN, CROWN), g = c.getContext('2d'), R = seeded(pal * 100 + n * 7 + 3), M = CROWN / 2, [d, m, l] = PALETTES[pal], bumps = Array.from({ length: 11 }, (_, i) => { const a = i * TAU / 11 + R() * 0.4, k = 62 + R() * 18; return [M + Math.cos(a) * k, M + Math.sin(a) * k, 34 + R() * 14]; });
  bumps.push([M, M, 70]);
  g.fillStyle = d; for (const [x, y, r] of bumps) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  for (let i = 0; i < 620; i++) {
    const [bx, by, br] = bumps[Math.floor(R() * bumps.length)], a = R() * TAU, q = Math.sqrt(R()) * br * 1.04, x = bx + Math.cos(a) * q, y = by + Math.sin(a) * q, own = -(Math.cos(a) + Math.sin(a)) * q / br, all = -((x - M) + (y - M)) / 170, v = clamp(0.36 + own * 0.3 + all * 0.34 + (R() - 0.5) * 0.3 + i / 620 * 0.12, 0, 1);
    g.fillStyle = v < 0.5 ? mix(d, m, v * 2) : mix(m, l, v * 2 - 1); g.beginPath(); g.ellipse(x, y, 5 + R() * 6, 3 + R() * 3, R() * 3, 0, TAU); g.fill();
  }
  if (dark) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(4,7,8,.55)'; g.fillRect(0, 0, CROWN, CROWN); }
  return c;
}
function pineSprite(n) {
  const key = 'pine' + n; if (crowns[key]) return crowns[key];
  const c = crowns[key] = makeCanvas(CROWN, CROWN), g = c.getContext('2d'), R = seeded(n + 900), M = CROWN / 2;
  for (const [q, col] of [[1, '#0a1512'], [0.94, '#17352b']]) { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 32; i++) { const a = i * TAU / 32, d = (i % 2 ? 122 : 84) * q; g.lineTo(M + Math.cos(a) * d, M + Math.sin(a) * d); } g.closePath(); g.fill(); }
  g.lineCap = 'round'; for (let i = 0; i < 230; i++) { const a = R() * TAU, r0 = 14 + R() * 70, v = clamp(0.4 - (Math.cos(a) + Math.sin(a)) * 0.33 + (R() - 0.5) * 0.3, 0, 1); g.strokeStyle = mix('#12291f', '#5c927a', v); g.lineWidth = 2.6; g.beginPath(); g.moveTo(M + Math.cos(a) * r0, M + Math.sin(a) * r0); g.lineTo(M + Math.cos(a + 0.05) * (r0 + 20), M + Math.sin(a + 0.05) * (r0 + 20)); g.stroke(); }
  return c;
}
function deadSprite(n) {
  const key = 'dead' + n; if (crowns[key]) return crowns[key];
  const c = crowns[key] = makeCanvas(CROWN, CROWN), g = c.getContext('2d'), R = seeded(n * 31 + 400), M = CROWN / 2; g.lineCap = 'round';
  const list = [], grow = (x, y, a, len, w) => { if (w < 1.4) return; const bend = (R() - 0.5) * 0.7, x2 = x + Math.cos(a + bend) * len, y2 = y + Math.sin(a + bend) * len; list.push([x, y, x2, y2, w]); grow(x2, y2, a + bend + 0.35 + R() * 0.4, len * 0.74, w * 0.62); grow(x2, y2, a + bend - 0.3 - R() * 0.4, len * 0.7, w * 0.6); };
  for (let i = 0; i < 6; i++) grow(M, M, i * TAU / 6 + R() * 0.6, 40, 13);
  for (const [e, col, o] of [[4, '#0d0a08', 0], [0, '#4d443a', 0], [-0.6, 'rgba(190,196,206,.5)', -1.6]]) { g.strokeStyle = col; for (const [x, y, x2, y2, w] of list) { g.lineWidth = Math.max(1, o ? w * 0.28 : w + e); g.beginPath(); g.moveTo(x + o, y + o); g.lineTo(x2 + o, y2 + o); g.stroke(); } }
  return c;
}
const treeFade = new Map();
function drawTree(t, alpha, wind) {
  const h = 66 + t.r * 1.25, n = t.seed % 4, at = (z, size, img, rot, a) => { const k = up(z), X = px(t.x, z), Y = py(t.y, z), s = size * k; ctx.globalAlpha = a; ctx.save(); ctx.translate(X, Y); ctx.rotate(rot); ctx.drawImage(img, -s, -s, s * 2, s * 2); ctx.restore(); };
  const top = px(t.x, h * 0.75), topY = py(t.y, h * 0.75); ctx.globalAlpha = Math.max(0.55, alpha);
  line(t.x, t.y, top, topY, INK, t.r * 0.5); line(t.x, t.y, top, topY, t.kind === 'dead' ? '#4d443a' : '#3a2a1c', t.r * 0.36); line(t.x - t.r * 0.08, t.y - t.r * 0.06, top - t.r * 0.08, topY - t.r * 0.06, t.kind === 'dead' ? '#7d766a' : '#5d4730', t.r * 0.09);
  if (t.kind === 'dead') { at(h * 0.62, t.r * 1.55, deadSprite(n), t.turn + 0.8, alpha); at(h, t.r * 1.3, deadSprite((n + 1) % 4), t.turn + wind, alpha); }
  else if (t.kind === 'pine') for (let i = 0; i < 5; i++) at(24 + i * h * 0.3, t.r * (1.6 - i * 0.29), pineSprite(n % 2), t.turn + i * 0.5 + wind * (i * 0.4), alpha);
  else {
    const pal = t.tone < 0.42 ? 0 : t.tone < 0.6 ? 4 : t.tone < 0.76 ? 1 : t.tone < 0.91 ? 2 : 3;
    at(h * 0.6, t.r * 1.72, crownSprite(pal, n, true), t.turn + 1.4, alpha); at(h, t.r * 1.5, crownSprite(pal, n), wind, alpha); at(h * 1.32, t.r * 0.86, crownSprite(pal, (n + 2) % 4), wind * 1.7 + 0.2, alpha);
  }
  ctx.globalAlpha = 1;
}
function drawForest(x0, x1, top, bottom) {
  const time = clock(), list = TREES.filter(t => t.x > x0 - 170 && t.x < x1 + 170 && t.y > top - 60 && t.y < bottom + 60), far = o => Math.hypot(o.x - cam.x, o.y - cam.y);
  const heroes = state.units.filter(u => u.alive && !(u.hidden && u.team === DUSK && state.player) && (u.kind === 'hero' || u.kind === 'twin' || u.kind === 'neutral' || u.kind === 'boss') && u.x > x0 - 200 && u.x < x1 + 200);
  const things = [...list.map(t => ({ t, d: far(t) })), ...SIGHTS.filter(o => o.x > x0 - 260 && o.x < x1 + 260).map(o => ({ o, d: far(o) })), ...STORES.filter(s => s.x > x0 - 300 && s.x < x1 + 300).map(s => ({ s, d: far(storeHouse(s)) }))].sort((a, b) => b.d - a.d);
  for (const { t, o, s } of things) {
    if (o) { SIGHT_ART[o.kind](o, time); continue; }
    if (s) { (s.kind === 'zora' ? drawWagon : drawBar)(s, time); continue; }
    // leaves over a hero get glassy, so you always see who is there
    const z = 66 + t.r * 1.25, X = px(t.x, z), Y = py(t.y, z), R = t.r * 1.55; let want = 1;
    for (const u of heroes) { const dx = u.x - X, dy = u.y - Y; if (dx * dx + dy * dy < R * R) { want = u === state.player ? 0.24 : Math.min(want, 0.36); } }
    if (want > 0.3 && state.mode === 'play' && mouse.seen) { const m = mouseWorld(); if (Math.hypot(m.x - X, m.y - Y) < R * 0.8) want = Math.min(want, 0.55); }
    const a = lerp(treeFade.has(t) ? treeFade.get(t) : 1, want, 0.14); treeFade.set(t, a);
    drawTree(t, a, reducedMotion ? 0 : Math.sin(time * 0.8 + t.seed) * 0.03 + Math.sin(time * 0.31 + t.x * 0.002) * 0.035);
  }
  for (const l of wood.lanterns) {
    if (l.x < x0 || l.x > x1 || l.y < top || l.y > bottom) continue;
    const z = 46, X = px(l.x, z), Y = py(l.y, z), p = 0.75 + 0.25 * Math.sin(time * 7 + l.seed) * Math.sin(time * 3.1 + l.seed);
    line(l.x, l.y, X, Y, INK, 7); line(l.x, l.y, X, Y, '#5a452e', 4); shape([X - 7, Y - 9, X + 7, Y - 9, X + 9, Y + 7, X - 9, Y + 7], '#241b12', '#a5864a', 1.6); disc(X, Y, 5, '#ffe2a0'); glow(X, Y, 58, '#ffc878', 0.5 * p); glow(X, Y, 18, '#fff4d8', 0.5 * p);
  }
}

/* =====================================================================
   Old things and shops
   ===================================================================== */
// A box with height. roof(w, d) draws its top, with 0, 0 in the middle.
function box3(x, y, w, d, z, wall, roof) {
  const X0 = x - w / 2, X1 = x + w / 2, Y0 = y - d / 2, Y1 = y + d / 2, k = up(z), side = (ax, ay, bx, by, shade) => { ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(px(bx, z), py(by, z)); ctx.lineTo(px(ax, z), py(ay, z)); ctx.closePath(); ctx.fillStyle = mix(wall, '#000000', shade); ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke(); };
  shadow(x + 12, y + 16, w * 0.62, d * 0.66, 0.5);
  if (cam.y < Y0) side(X0, Y0, X1, Y0, 0.35); if (cam.y > Y1) side(X0, Y1, X1, Y1, 0.05); if (cam.x < X0) side(X0, Y0, X0, Y1, 0.45); if (cam.x > X1) side(X1, Y0, X1, Y1, 0.45);
  ctx.save(); ctx.translate(px(x, z), py(y, z)); ctx.scale(k, k); roof(w, d); ctx.restore();
}
function hangSign(text, x, y, z, size, color, style, a) {
  const q = signSprite({ text, color, style }), k = size / 46 * up(z), w = q.w * k, h = q.h * k, X = px(x, z), Y = py(y, z), me = state.mode === 'play' && state.player, over = me && Math.abs(me.x - X) < w / 2 + 30 && Math.abs(me.y - Y) < h / 2 + 30;
  ctx.globalAlpha = a * (over ? 0.3 : 1); ctx.drawImage(q.c, X - w / 2, Y - h / 2, w, h); ctx.globalAlpha = 1; if (!over) glow(X, Y, w * 0.6, color, 0.16 * a, 0.6);
}
// A string of small lamps between two places.
function lampString(ax, ay, bx, by, z, n, time) {
  const X0 = px(ax, z), Y0 = py(ay, z), X1 = px(bx, z), Y1 = py(by, z), my = (Y0 + Y1) / 2 + 26; ctx.strokeStyle = '#1b130c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X0, Y0); ctx.quadraticCurveTo((X0 + X1) / 2, my, X1, Y1); ctx.stroke();
  for (let i = 1; i < n; i++) { const k = i / n, q = 1 - k, x = q * q * X0 + 2 * q * k * (X0 + X1) / 2 + k * k * X1, y = q * q * Y0 + 2 * q * k * my + k * k * Y1, c = ['#ffcf7a', '#8fd6ff', '#ff9a6a', '#b9f0a0'][i % 4]; disc(x, y, 3.4, c); glow(x, y, 20, c, 0.4 + 0.25 * Math.sin(time * 3 + i * 2)); }
}
function drawWagon(s, time) {
  const h = storeHouse(s), open = parkOpen('zora'), f = Math.sign(s.y - h.y);
  for (const [i, j] of [[-42, -1], [42, -1], [-42, 1], [42, 1]]) { const x = h.x + i, y = h.y + j * 38; ctx.save(); ctx.translate(x, y); oval(0, 0, 19, 8, INK); oval(0, 0, 16, 6, '#a5864a'); oval(0, 0, 10, 3.4, '#2a1c10'); ctx.restore(); }
  box3(h.x, h.y, 138, 72, 62, '#274a78', (w, d) => {
    ctx.beginPath(); ctx.roundRect(-w / 2 - 8, -d / 2 - 8, w + 16, d + 16, 16); ctx.fillStyle = INK; ctx.fill(); const g = ctx.createLinearGradient(0, -d / 2, 0, d / 2); g.addColorStop(0, '#16304f'); g.addColorStop(0.5, '#3c71a6'); g.addColorStop(1, '#142a45'); ctx.beginPath(); ctx.roundRect(-w / 2 - 5, -d / 2 - 5, w + 10, d + 10, 14); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = '#f2dc9a'; for (let i = 0; i < 11; i++) { polyOn(ctx, -w / 2 + 10 + (i * 37) % (w - 16), -d / 2 + 10 + (i * 23) % (d - 16), i % 3 ? 2.6 : 5, 4, time * 0.2 + i); ctx.fill(); }
    ctx.beginPath(); ctx.arc(34, 0, 15, 0.8, TAU - 0.8); ctx.quadraticCurveTo(26, 0, 34 + Math.cos(0.8) * 15, Math.sin(0.8) * 15); ctx.fill(); disc(-46, -d * 0.18, 8, INK); disc(-46, -d * 0.18, 5.5, '#5b5143');
  });
  puff(px(h.x - 46, 100), py(h.y - 14, 100) - (time * 20 % 50), 26, 0.26 * (1 - (time * 20 % 50) / 50), true);
  if (!open) return;
  // Zora's table with the crystal ball
  const tx = s.x + 58, ty = h.y + f * 62, pulse = 0.7 + 0.3 * Math.sin(time * 2.2); shadow(tx + 3, ty + 5, 24, 16, 0.5); oval(tx, ty, 24, 17, INK); oval(tx, ty, 21, 14, '#5b2350'); ctx.strokeStyle = '#e9c46a'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.ellipse(tx, ty, 17, 10.5, 0, 0, TAU); ctx.stroke(); disc(tx, ty - 8, 11, '#cfe9ff'); disc(tx - 3, ty - 11, 3.4, '#ffffff'); glow(tx, ty - 8, 64, '#8fd6ff', 0.75 * pulse);
  const zx = s.x + 58, zy = ty - f * 26; oval(zx, zy, 17, 14, INK); oval(zx, zy, 14, 11.5, '#6a2a5c'); disc(zx, zy, 8, '#d8a27c'); oval(zx, zy - 2, 9, 7, '#8a2438'); disc(zx - 3, zy + f * 5, 1.4, '#8ff0ff'); disc(zx + 3, zy + f * 5, 1.4, '#8ff0ff');
  lampString(h.x - 74, h.y + f * 40, s.x - 74, s.y + f * 40, 74, 7, time); lampString(h.x + 74, h.y + f * 40, s.x + 92, s.y + f * 40, 74, 7, time);
  hangSign('MADAME ZORA', h.x, h.y - f * 58, 90, 27, '#8fd6ff', 0, 1);
}
function drawBar(s, time) {
  const h = storeHouse(s), open = parkOpen('tiger'), f = Math.sign(s.y - h.y);
  box3(h.x, h.y, 158, 92, 84, '#5a2f22', (w, d) => {
    ctx.fillStyle = '#6e6250'; ctx.fillRect(-w / 2 - 4, -d / 2 - 4, w + 8, d + 8); ctx.fillStyle = '#29201a'; ctx.fillRect(-w / 2 + 6, -d / 2 + 6, w - 12, d - 12); ctx.strokeStyle = 'rgba(10,7,5,.6)'; ctx.lineWidth = 1.5; for (let x = -w / 2 + 24; x < w / 2 - 8; x += 22) { ctx.beginPath(); ctx.moveTo(x, -d / 2 + 8); ctx.lineTo(x, d / 2 - 8); ctx.stroke(); }
    ctx.fillStyle = open ? `rgba(255,190,96,${0.65 + 0.15 * Math.sin(time * 2)})` : '#3a3027'; ctx.fillRect(18, -22, 40, 26); ctx.strokeStyle = '#120d0a'; ctx.lineWidth = 3; ctx.strokeRect(18, -22, 40, 26); ctx.beginPath(); ctx.moveTo(38, -22); ctx.lineTo(38, 4); ctx.stroke(); disc(-44, -14, 14, INK); disc(-44, -14, 11, '#6d4a2c'); disc(-44, -14, 3, '#b48a5a');
  });
  // the door with a red light, barrels, and a big doorman
  const dy = h.y + f * 47; ctx.fillStyle = INK; ctx.fillRect(h.x - 17, dy - 3, 34, 8); ctx.fillStyle = open ? '#ffb45e' : '#3a3027'; ctx.fillRect(h.x - 13, dy - 1, 26, 4); if (open) { glow(h.x, dy + f * 14, 90, '#ff7a3a', 0.6); }
  for (const [i, j] of [[-58, 14], [-78, 4], [-68, 30], [64, 12]]) { const x = h.x + i, y = dy + f * j; shadow(x + 3, y + 4, 13, 11, 0.4); disc(x, y, 12, INK); disc(x, y, 10, '#7a5230'); ctx.strokeStyle = '#2b1c10'; ctx.lineWidth = 2; circle(x, y, 7); ctx.stroke(); disc(x, y, 2.4, '#d8b468'); }
  if (!open) return;
  const gx = h.x + 36, gy = dy + f * 16; oval(gx, gy, 20, 14, INK); oval(gx, gy, 17, 11.5, '#1d1a18'); hat(gx, gy, 10, '#26201b', '#a32a1e');
  hangSign('THE BLIND TIGER', h.x, h.y - f * 52, 110, 27, '#ff9a4a', 1, 0.75 + 0.25 * flick());
}
const SIGHT_ART = {
  carousel(o, time) {
    const spin = reducedMotion ? 0 : time * 0.45, z = 78, k = up(z), X = px(o.x, z), Y = py(o.y, z), r = o.r;
    shadow(o.x + 12, o.y + 16, r * 1.15, r, 0.5); disc(o.x, o.y, r + 4, INK); disc(o.x, o.y, r, '#6b4a30'); ctx.strokeStyle = '#d8ae5c'; ctx.lineWidth = 3; circle(o.x, o.y, r - 5); ctx.stroke();
    for (let i = 0; i < 24; i++) { ctx.fillStyle = i % 2 ? 'rgba(20,12,8,.32)' : 'rgba(255,220,160,.08)'; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.arc(o.x, o.y, r - 8, spin + i * TAU / 24, spin + (i + 1) * TAU / 24); ctx.fill(); }
    // white ghost horses
    for (let i = 0; i < 8; i++) { const a = spin + i * TAU / 8, hz = 18 + Math.sin(time * 2.6 + i * 1.9) * 9, x = px(o.x + Math.cos(a) * r * 0.72, hz), y = py(o.y + Math.sin(a) * r * 0.72, hz); ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2); oval(0, 0, 19, 8, INK); oval(0, 0, 17, 6.4, i % 2 ? '#e9e2d0' : '#c9d8d2'); shape([12, -4, 25, -3, 29, 0, 25, 3, 12, 4], i % 2 ? '#e9e2d0' : '#c9d8d2', INK, 1.5); oval(-2, 0, 6, 7, ['#8c2f1c', '#274a78', '#6a2a5c', '#2f5a3a'][i % 4]); line(-17, 0, -26, Math.sin(time * 5 + i) * 4, '#e9e2d0', 3); disc(23, -2.4, 1.5, '#8cf0b4'); disc(23, 2.4, 1.5, '#8cf0b4'); ctx.restore(); }
    line(o.x, o.y, X, Y, '#b08d4e', 13);
    // the roof: red and cream stripes. It is glassy when you are close
    const me = state.player, near = me && me.alive && Math.hypot(me.x - o.x, me.y - o.y) < r + 170; ctx.globalAlpha = near ? 0.35 : 0.9;
    for (let i = 0; i < 16; i++) { const a = -spin * 0.4 + i * TAU / 16; ctx.fillStyle = i % 2 ? '#7a241b' : '#d9c79a'; ctx.beginPath(); ctx.moveTo(px(o.x, z + 34), py(o.y, z + 34)); ctx.arc(X, Y, r * 1.02 * k, a, a + TAU / 16); ctx.fill(); }
    ctx.fillStyle = 'rgba(8,10,20,.34)'; ctx.beginPath(); ctx.arc(X, Y, r * 1.02 * k, 0, TAU); ctx.fill(); ctx.strokeStyle = '#d8ae5c'; ctx.lineWidth = 4; ctx.stroke(); ctx.globalAlpha = 1;
    for (let i = 0; i < 24; i++) { const a = i * TAU / 24, on = (Math.floor(time * 5) + i) % 3 === 0, x = X + Math.cos(a) * r * 1.02 * k, y = Y + Math.sin(a) * r * 1.02 * k; disc(x, y, 3.2, on ? '#fff3cf' : '#a87a3a'); if (on) glow(x, y, 20, '#ffcf7a', 0.6); }
    const tx = px(o.x, z + 38), ty = py(o.y, z + 38); disc(tx, ty, 9, '#d8ae5c'); disc(tx, ty, 5, '#fff3cf'); glow(o.x, o.y, r * 1.9, '#ffb86a', 0.2);
  },
  angel(o, time) {
    const z = 88, X = px(o.x, z), Y = py(o.y, z), r = o.r; shadow(o.x + 10, o.y + 14, r * 1.2, r, 0.5);
    for (const [q, zz, c] of [[1, 0, '#565046'], [0.8, 14, '#6e6758'], [0.6, 28, '#857d6b']]) { poly(px(o.x, zz), py(o.y, zz), r * q * up(zz), 8, Math.PI / 8); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke(); }
    line(px(o.x, 28), py(o.y, 28), X, Y, '#6e6a62', r * 0.5);
    ctx.save(); ctx.translate(X, Y); ctx.rotate(o.x < MID_X ? 0.2 : Math.PI + 0.2); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) shape([-4, s * 5, -20 - i * 5, s * (24 + i * 11), -8 - i * 2, s * (34 + i * 13), 4, s * 14], mix('#9a968a', '#5c5a55', i / 6), INK, 1.6); oval(0, 0, 13, 17, INK); oval(0, 0, 11, 15, '#a7a294'); disc(6, 0, 9, INK); disc(6, 0, 7.4, '#bdb8a8'); for (const s of [-1, 1]) line(11, s * 3, 15, s * 4, 'rgba(120,200,255,.8)', 1.8); ctx.restore(); glow(X, Y, 74, '#bcd0ff', 0.26 + 0.06 * Math.sin(time + o.x));
  },
  tomb(o, time) {
    box3(o.x, o.y, 98, 78, 58, '#5d584c', (w, d) => { ctx.fillStyle = '#3e3a32'; ctx.fillRect(-w / 2 - 5, -d / 2 - 5, w + 10, d + 10); shape([-w / 2, -d / 2, w / 2, -d / 2, w / 2, 0, -w / 2, 0], '#6d675a'); shape([-w / 2, 0, w / 2, 0, w / 2, d / 2, -w / 2, d / 2], '#534e43'); line(-w / 2, 0, w / 2, 0, '#8d8572', 4); ctx.strokeStyle = 'rgba(140,240,180,.5)'; ctx.lineWidth = 2; for (let i = -1; i < 2; i++) rune(ctx, i * 26, 18, 7, 9 + i, 0); });
    glow(o.x, o.y + 50, 70, '#8cf0b4', 0.32 + 0.14 * Math.sin(time * 1.7));
  },
  greenhouse(o, time) {
    const z = 66, r = o.r; shadow(o.x + 10, o.y + 14, r * 1.15, r, 0.45); poly(o.x, o.y, r, 8, Math.PI / 8); ctx.fillStyle = '#16301f'; ctx.fill(); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = r * 0.62 * Math.sqrt(i / 9), c = ['#ff7a9a', '#b99aff', '#8df0a8'][i % 3]; for (let j = 0; j < 5; j++) oval(o.x + Math.cos(a) * d + Math.cos(j * 1.26 + time * 0.3) * 8, o.y + Math.sin(a) * d + Math.sin(j * 1.26 + time * 0.3) * 8, 6, 4, c, j); }
    for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * TAU / 8, b = a + TAU / 8, X = q => px(o.x + Math.cos(q) * r, z * 0.6), Y = q => py(o.y + Math.sin(q) * r, z * 0.6); shape([o.x + Math.cos(a) * r, o.y + Math.sin(a) * r, o.x + Math.cos(b) * r, o.y + Math.sin(b) * r, X(b), Y(b), X(a), Y(a)], 'rgba(150,240,190,.10)', '#7c8a6a', 2); shape([X(a), Y(a), X(b), Y(b), px(o.x, z * 1.5), py(o.y, z * 1.5)], `rgba(170,250,205,${0.1 + 0.05 * (i % 2)})`, '#8f9c78', 2); }
    glow(o.x, o.y, r * 1.9, '#8df0a8', 0.34 + 0.06 * Math.sin(time * 1.3));
  },
};

/* =====================================================================
   Things on the ground: altars, coffins, the peddler, star dust, artifacts of the heroes
   ===================================================================== */
function drawParkFloor(x0, x1) {          // under the units
  const time = clock(), p = state.park;
  for (const a of p.altars) {
    if (a.x < x0 - 200 || a.x > x1 + 200) continue;
    const on = a.owner >= 0, awake = state.time >= p.altarAt, c = on ? TEAM[a.owner].main : '#a9c4ff';
    if (awake || on) drawSigil(a.x, a.y, a.r * 0.96, c, on ? 0.75 : 0.32, time * 0.14, 8);
    if (a.k > 0.01 && a.by >= 0) { ctx.strokeStyle = TEAM[a.by].main; ctx.lineWidth = 11; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.arc(a.x, a.y, a.r * 0.78, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, a.k)); ctx.stroke(); }
  }
  if (state.player) for (const s of shopPlaces()) if (storeOpen(s) && s.x > x0 - 200 && s.x < x1 + 200) { const here = dist(state.player, s) < s.r + 20; ctx.strokeStyle = rgba(STORE[s.kind].color, here ? 0.85 : 0.35); ctx.lineWidth = here ? 4 : 2.5; ctx.setLineDash([16, 12]); ctx.lineDashOffset = -time * 14; circle(s.x, s.y, s.r); ctx.stroke(); ctx.setLineDash([]); }
}
function drawParkThings(x0, x1) {          // above the light, so they glow
  const time = clock(), p = state.park;
  for (const a of p.altars) {
    if (a.x < x0 - 200 || a.x > x1 + 200) continue;
    const on = a.owner >= 0, awake = state.time >= p.altarAt || on, c = on ? TEAM[a.owner].main : '#a9c4ff', z = 58 + Math.sin(time * 1.6 + a.x) * 7, X = px(a.x, z), Y = py(a.y, z);
    poly(a.x, a.y, 26, 6, 0); ctx.fillStyle = '#4b463c'; ctx.fill(); ctx.strokeStyle = '#a69d85'; ctx.lineWidth = 3; ctx.stroke();
    if (!awake) continue;
    shape([X, Y - 32, X + 14, Y, X, Y + 26, X - 14, Y], mix(c, '#ffffff', 0.2), INK, 3); shape([X, Y - 32, X + 14, Y, X, Y + 4], mix(c, '#ffffff', 0.65)); glow(X, Y, on ? 100 : 54, c, on ? 0.8 : 0.45);
    if (on) { const g = ctx.createLinearGradient(X, Y, px(a.x, 800), py(a.y, 800)); g.addColorStop(0, rgba(c, 0.34)); g.addColorStop(1, rgba(c, 0)); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = g; ctx.lineWidth = 22; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(px(a.x, 800), py(a.y, 800)); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; for (let i = 0; i < 6; i++) { const q = (time * 0.4 + i / 6) % 1, an = i * 1.05 + time * 0.5; disc(a.x + Math.cos(an) * 70 * (1 - q * 0.6), a.y + Math.sin(an) * 60 * (1 - q * 0.6) - q * 90, 2.6 * (1 - q) + 0.8, c); } }
  }
  if (p.chest.on && p.chest.x > x0 - 150 && p.chest.x < x1 + 150) drawCoffin(p.chest, time);
  if (state.time < p.peddler.until && p.peddler.x > x0 - 250 && p.peddler.x < x1 + 250) drawPeddler(p.peddler, time);
  for (const h of state.heroes) {
    if (!h.alive || !h.arts.length || h.x < x0 - 200 || h.x > x1 + 200 || (h.hidden && h.team === DUSK && state.player)) continue;
    if (art(h, 'lantern')) for (let i = 0; i < WISPS; i++) { const q = wispSpot(h, i, time), z = 24; for (let j = 0; j < 4; j++) { const t = wispSpot(h, i, time - j * 0.07); disc(px(t.x, z), py(t.y, z), 8 - j * 1.7, ['#eafaff', '#a9e4ff', '#6fc4f4', '#3f8fd0'][j]); } glow(px(q.x, z), py(q.y, z), 52, '#8fd6ff', 0.75); }
    if (art(h, 'raven')) { const a = time * 1.1 + h.id, z = 74, X = px(h.x + Math.cos(a) * 48, z), Y = py(h.y + Math.sin(a) * 40, z); drawRaven(X, Y, a + Math.PI / 2, time * 11 + h.id); }
    if (art(h, 'comet')) { const X = px(h.x - 26, 96), Y = py(h.y - 20, 96) + Math.sin(time * 2) * 4; ctx.save(); ctx.translate(X, Y); ctx.rotate(time * 0.6); const pts = []; for (let i = 0; i < 10; i++) { const a = i * TAU / 10, d = i % 2 ? 5 : 12; pts.push(Math.cos(a) * d, Math.sin(a) * d); } shape(pts, '#e4f2ff', '#4a7fae', 2); ctx.restore(); glow(X, Y, 44, '#a9d4ff', 0.7); }
  }
}
function drawRaven(X, Y, a, beat2) {
  const w = 17 + Math.sin(beat2) * 7; ctx.save(); ctx.translate(X, Y); ctx.rotate(a); ctx.fillStyle = 'rgba(150,170,200,.45)'; for (const k of [1.14, 1]) { ctx.beginPath(); ctx.moveTo(16 * k, 0); ctx.quadraticCurveTo(5, -5, 3, -w * k); ctx.lineTo(-5, -w * 0.9 * k); ctx.quadraticCurveTo(-4, -5, -18 * k, -5); ctx.lineTo(-18 * k, 5); ctx.quadraticCurveTo(-4, 5, -5, w * 0.9 * k); ctx.lineTo(3, w * k); ctx.quadraticCurveTo(5, 5, 16 * k, 0); ctx.fill(); ctx.fillStyle = '#0d0b10'; } disc(9, -2.4, 1.5, '#ff5a4a'); disc(9, 2.4, 1.5, '#ff5a4a'); ctx.restore();
}
function drawCoffin(c, time) {
  const shake = c.k > 0 && !reducedMotion ? Math.sin(time * 46) * 3 * c.k : 0, b = Math.sin(time * 3) * 0.5 + 0.5;
  oval(c.x + 4, c.y + 10, 62, 42, 'rgba(10,8,5,.6)'); for (let i = 0; i < 9; i++) { const a = i * TAU / 9; disc(c.x + Math.cos(a) * 52, c.y + Math.sin(a) * 34, 9 + i % 3 * 3, i % 2 ? '#3a2f20' : '#4d3f2a'); }
  ctx.save(); ctx.translate(c.x + shake, c.y - 6); ctx.rotate(-0.35); ctx.lineJoin = 'round'; shape([-44, -14, -22, -24, 46, -14, 46, 14, -22, 24, -44, 14], '#5b3a20', INK, 5); shape([-38, -10, -20, -18, 40, -10, 40, 10, -20, 18, -38, 10], '#7d5230', '#d8b468', 2); line(-26, 0, 22, 0, '#e9c46a', 4); line(-10, -9, -10, 9, '#e9c46a', 4);
  ctx.fillStyle = `rgba(255,214,110,${0.5 + 0.4 * b})`; ctx.fillRect(-20, -21, 60, 2.5); for (const [x, y] of [[-34, 20], [28, 20], [46, -4], [-6, -28]]) { oval(x, y, 5.5, 4, '#8a6420'); oval(x, y - 1, 4.6, 3.2, '#f0c860'); } ctx.restore();
  glow(c.x, c.y, 110, '#e9c46a', 0.4 + 0.16 * b); const X = px(c.x, 300), Y = py(c.y, 300), g = ctx.createLinearGradient(c.x, c.y, X, Y); g.addColorStop(0, 'rgba(233,196,106,.34)'); g.addColorStop(1, 'rgba(233,196,106,0)'); ctx.globalCompositeOperation = 'lighter'; shape([c.x - 34, c.y, c.x + 34, c.y, X + 60, Y, X - 60, Y], g); ctx.globalCompositeOperation = 'source-over';
  ctx.strokeStyle = 'rgba(233,196,106,.45)'; ctx.lineWidth = 2.5; ctx.setLineDash([9, 9]); circle(c.x, c.y, PARK.chest.r + 20); ctx.stroke(); ctx.setLineDash([]); if (c.k > 0.01) { ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 8; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.arc(c.x, c.y, PARK.chest.r + 20, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, c.k)); ctx.stroke(); }
}
function drawPeddler(d, time) {
  const x = d.x, y = d.y, bob = Math.sin(time * 2) * 2; shadow(x + 6, y + 8, 60, 34, 0.45);
  ctx.save(); ctx.translate(x + 26, y); for (const s of [-1, 1]) { oval(0, s * 27, 15, 5, INK); oval(0, s * 27, 12, 3.2, '#a5864a'); } shape([-34, -24, 34, -24, 34, 24, -34, 24], '#4a3320', INK, 4); shape([-28, -18, 28, -18, 28, 18, -28, 18], '#6b4a2c', '#b9f0a0', 1.6); for (const [i, id] of d.goods.entries()) { const c = ['#8fd6ff', '#ff9a6a', '#b99aff'][i % 3]; disc(-17 + i * 17, 0, 7, INK); disc(-17 + i * 17, 0, 5.4, c); glow(-17 + i * 17, 0, 24, c, 0.6); } ctx.restore();
  ctx.save(); ctx.translate(x - 32, y + bob); oval(0, 0, 21, 19, INK); oval(0, 0, 18, 16, '#26332a'); oval(4, 0, 11, 10, '#0b0f0c'); disc(9, -3.4, 2.2, '#b9f0a0'); disc(9, 3.4, 2.2, '#b9f0a0'); ctx.restore();
  const X = px(x - 46, 60), Y = py(y - 12, 60); line(x - 40, y - 8, X, Y, '#5a452e', 4); disc(X, Y, 6, '#e6ffd2'); glow(X, Y, 72, '#b9f0a0', 0.7); glow(x, y, 150, '#b9f0a0', 0.18);
  ctx.font = `600 17px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillText('The Night Peddler', x + 1, y - 57); ctx.fillStyle = '#d6f8c4'; ctx.fillText('The Night Peddler', x, y - 58);
}
// Money bags and star dust: small things on the ground. True: it was one of them.
function drawSmallThing(s, time) {
  const b = Math.sin(time * 3.4 + s.x) * 3;
  if (s.type === 'cash') { shadow(s.x + 2, s.y + 5, 13, 8, 0.4); shape([s.x - 5, s.y - 13 + b, s.x + 5, s.y - 13 + b, s.x + 13, s.y + 2 + b, s.x + 9, s.y + 9 + b, s.x - 9, s.y + 9 + b, s.x - 13, s.y + 2 + b], '#a88a52', INK, 2.5); line(s.x - 6, s.y - 10 + b, s.x + 6, s.y - 10 + b, '#5b3a20', 3); ctx.font = `700 13px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#2b1c10'; ctx.fillText('$', s.x, s.y + 1 + b); glow(s.x, s.y, 44, '#e9c46a', 0.45); return true; }
  if (s.type === 'star') { ctx.save(); ctx.translate(s.x, s.y + b); ctx.rotate(time * 0.8 + s.x); shape([0, -14, 4, -4, 14, 0, 4, 4, 0, 14, -4, 4, -14, 0, -4, -4], '#eaf5ff', '#5f9ad0', 2); ctx.restore(); glow(s.x, s.y + b, 50, '#a9d4ff', 0.65); return true; }
  return false;
}
// A falling star. k: 0 high in the sky, 1 on the ground.
function drawFallingStar(a, k) {
  const z = (1 - k) * 1100, X = px(a.x, z) + (1 - k) * 260, Y = py(a.y, z) - (1 - k) * 320, X2 = X + 90 + 50 * (1 - k), Y2 = Y - 150 - 60 * (1 - k), g = ctx.createLinearGradient(X, Y, X2, Y2); g.addColorStop(0, 'rgba(214,236,255,.95)'); g.addColorStop(0.3, 'rgba(130,190,255,.5)'); g.addColorStop(1, 'rgba(110,160,255,0)');
  ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = g; ctx.lineCap = 'round'; ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X2, Y2); ctx.stroke(); ctx.lineWidth = 6; ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; disc(X, Y, 9, '#ffffff'); glow(X, Y, 80, '#a9d4ff', 0.9);
}

/* =====================================================================
   New monsters. Called from drawMachine (units.js): 0, 0 is the middle, and the front looks to the right.
   ===================================================================== */
function drawBeast(c, type, r, time, white, eye, eyes, step) {
  if (type === 'hound') {                    // a black dog with burning eyes
    const run = Math.sin(c.walk * 0.13), fur = white ? '#fff' : '#1b181c';
    for (const s of [-1, 1]) for (const [x, q] of [[0.55, run], [-0.6, -run]]) line(r * x, s * r * 0.3, r * (x + 0.36 * q * s), s * r * 0.62, INK, 7);
    line(-r * 0.9, 0, -r * 1.7, Math.sin(time * 8 + c.id) * 8, INK, 6); shape([r * 0.8, -r * 0.4, r * 0.1, -r * 0.5, -r * 0.6, -r * 0.34, -r * 1.05, 0, -r * 0.6, r * 0.34, r * 0.1, r * 0.5, r * 0.8, r * 0.4], fur, INK, 3); ctx.strokeStyle = 'rgba(190,120,255,.35)'; ctx.lineWidth = 2; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-r * 0.6 + i * r * 0.32, -r * 0.18); ctx.lineTo(-r * 0.72 + i * r * 0.32, 0); ctx.lineTo(-r * 0.6 + i * r * 0.32, r * 0.18); ctx.stroke(); }
    disc(r * 0.95, 0, r * 0.42, INK); disc(r * 0.95, 0, r * 0.35, white ? '#fff' : '#26222a'); shape([r * 1.15, -r * 0.18, r * 1.66, -r * 0.1, r * 1.66, r * 0.1, r * 1.15, r * 0.18], white ? '#fff' : '#26222a', INK, 2); for (const s of [-1, 1]) shape([r * 0.8, s * r * 0.24, r * 0.55, s * r * 0.62, r * 1.02, s * r * 0.4], fur, INK, 1.8); eyes(r * 1.1, r * 0.17, 2.6);
  } else if (type === 'widow') {             // a big spider in a black veil
    ctx.lineJoin = 'round'; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.55, q = Math.sin(c.walk * 0.08 + i * 1.7 + (s > 0 ? 0 : 1.6)) * 0.12, kx = Math.cos(a + q) * r * 0.5 + Math.sin(-a) * -r * 0.7 * 0, x1 = Math.sin(-a - q) * -r * 0.95, y1 = s * r * 0.95, x2 = Math.sin(-a - q) * -r * 1.7 + kx * 0.1, y2 = s * r * 1.55; for (const [col, w] of [[INK, 8], [white ? '#fff' : '#3b2f36', 4.6]]) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(0, s * r * 0.2); ctx.lineTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); } }
    oval(-r * 0.62, 0, r * 0.82, r * 0.66, INK); oval(-r * 0.62, 0, r * 0.74, r * 0.58, white ? '#fff' : '#2a1f28'); shape([-r * 0.95, -r * 0.2, -r * 0.55, 0, -r * 0.95, r * 0.2], '#c8302a'); shape([-r * 0.2, -r * 0.2, -r * 0.55, 0, -r * 0.2, r * 0.2], '#c8302a'); disc(r * 0.3, 0, r * 0.44, INK); disc(r * 0.3, 0, r * 0.37, white ? '#fff' : '#40313a');
    for (const s of [-1, 1]) { shape([r * 0.6, s * r * 0.1, r * 1.0, s * r * 0.16, r * 0.62, s * r * 0.26], '#d9cba6', INK, 1.6); disc(r * 0.5, s * r * 0.24, 2, eye); } eyes(r * 0.56, r * 0.1, 2.8); ctx.globalAlpha = 0.35; ctx.strokeStyle = '#d8d0e0'; ctx.lineWidth = 1; for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(r * 0.24, 0, r * (0.2 + i * 0.08), 2, 4.3); ctx.stroke(); } ctx.globalAlpha = 1;
  } else if (type === 'rider') {             // a black horse, and a man who holds his own burning head
    const run = Math.sin(c.walk * 0.06), coat = white ? '#fff' : '#17151a';
    for (const s of [-1, 1]) for (const [x, q] of [[0.75, run], [-0.8, -run]]) { line(r * x, s * r * 0.3, r * (x + 0.42 * q * s), s * r * 0.5, INK, 11); disc(r * (x + 0.42 * q * s), s * r * 0.5, 6, '#7dff9a'); }
    ctx.lineCap = 'round'; for (let i = 0; i < 4; i++) line(-r * 1.15, (i - 1.5) * 5, -r * 1.9, (i - 1.5) * 9 + Math.sin(time * 6 + i) * 9, i % 2 ? '#2a3a30' : '#7dff9a', 4);
    shape([r * 0.95, -r * 0.3, r * 0.3, -r * 0.46, -r * 0.7, -r * 0.48, -r * 1.2, -r * 0.2, -r * 1.2, r * 0.2, -r * 0.7, r * 0.48, r * 0.3, r * 0.46, r * 0.95, r * 0.3], coat, INK, 4); shape([r * 0.8, -r * 0.2, r * 1.5, -r * 0.17, r * 1.95, -r * 0.13, r * 1.95, r * 0.13, r * 1.5, r * 0.17, r * 0.8, r * 0.2], coat, INK, 3); for (const s of [-1, 1]) disc(r * 1.55, s * r * 0.13, 2.8, '#7dff9a'); for (let i = 0; i < 6; i++) disc(r * (0.5 + i * 0.17), Math.sin(time * 9 + i) * 3, 5.5 - i * 0.4, i % 2 ? '#3f9a62' : '#7dff9a');
    shape([r * 0.1, -r * 0.55, -r * 0.5, -r * 0.62, -r * 1.3, -r * 0.8 + run * 6, -r * 1.05, 0, -r * 1.3, r * 0.8 + run * 6, -r * 0.5, r * 0.62, r * 0.1, r * 0.55], white ? '#fff' : '#2f1c22', INK, 3); oval(0, 0, r * 0.3, r * 0.5, INK); oval(0, 0, r * 0.24, r * 0.44, white ? '#fff' : '#3d262c'); disc(r * 0.04, 0, r * 0.15, '#0a0707'); disc(r * 0.04, 0, r * 0.08, '#8a1f1a');
    line(0, -r * 0.4, r * 0.5, -r * 0.72, INK, 9); line(0, -r * 0.4, r * 0.5, -r * 0.72, '#3d262c', 5.5); disc(r * 0.58, -r * 0.8, r * 0.3, INK); disc(r * 0.58, -r * 0.8, r * 0.25, '#e07a24'); ctx.strokeStyle = '#8a3f10'; ctx.lineWidth = 1.6; for (const k of [-0.1, 0, 0.1]) { ctx.beginPath(); ctx.moveTo(r * 0.36, -r * 0.8 + k * r); ctx.lineTo(r * 0.8, -r * 0.8 + k * r); ctx.stroke(); } disc(r * 0.66, -r * 0.88, 3, '#fff2a8'); disc(r * 0.66, -r * 0.72, 3, '#fff2a8');
    const cut = c.swing > 0 ? 1 - c.swing / 0.18 * 1.6 : 0.5; line(0, r * 0.4, r * 0.6, r * 0.78, INK, 9); line(r * 0.6, r * 0.78, r * (0.6 + Math.cos(cut) * 1.2), r * (0.78 - Math.sin(cut) * 1.2 + 0.6), INK, 6.5); line(r * 0.6, r * 0.78, r * (0.6 + Math.cos(cut) * 1.2), r * (0.78 - Math.sin(cut) * 1.2 + 0.6), '#dfe8e0', 3.4);
  } else if (type === 'truck') {             // the armored truck of the First Bank
    const wob = Math.sin(time * 17) * 0.8; for (const x of [-0.95, 0.85]) for (const s of [-1, 1]) { ctx.fillStyle = INK; ctx.fillRect(r * x - 13, s * r * 0.66 - 7, 26, 14); }
    ctx.translate(0, wob); shape([r * 1.75, -r * 0.42, r * 1.75, r * 0.42, r * 1.0, r * 0.6, r * 1.0, -r * 0.6], white ? '#fff' : '#33413a', INK, 4); for (const s of [-1, 1]) { disc(r * 1.7, s * r * 0.36, 6, INK); disc(r * 1.7, s * r * 0.36, 4.4, '#fff0c0'); } shape([-r * 1.6, -r * 0.66, r * 0.98, -r * 0.66, r * 0.98, r * 0.66, -r * 1.6, r * 0.66], white ? '#fff' : '#3f5147', INK, 5); shape([r * 0.62, -r * 0.5, r * 0.94, -r * 0.44, r * 0.94, r * 0.44, r * 0.62, r * 0.5], '#9ab8b4', INK, 2);
    ctx.strokeStyle = '#a5864a'; ctx.lineWidth = 2.5; ctx.strokeRect(-r * 1.48, -r * 0.54, r * 1.96, r * 1.08); ctx.fillStyle = '#c8b88a'; for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(-r * 1.4 + i * r * 0.23, s * r * 0.6, 1.8, 0, TAU); ctx.fill(); }
    ctx.save(); ctx.rotate(Math.cos(c.facing) < 0 ? Math.PI : 0); ctx.font = `600 ${r * 0.44}px ${FONT_BIG}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#f0c860'; ctx.fillText('$ BANK $', Math.cos(c.facing) < 0 ? r * 0.5 : -r * 0.5, 1); ctx.restore();
    if (c.hp < c.maxHp * 0.6) for (let i = 0; i < 3; i++) shape([-r * 1.3 + i * r * 0.7, -r * 0.4, -r * 1.05 + i * r * 0.7, 0, -r * 1.35 + i * r * 0.7, r * 0.3], 'rgba(10,8,6,.6)');
  } else {                                   // bruiser: a gangster with a tommy gun
    const t = TEAM[c.team], coat = white ? '#fff' : mix('#20242c', t.dark, 0.45); for (const s of [-1, 1]) oval(step * s * r * 0.4, s * r * 0.34, r * 0.36, r * 0.2, INK);
    shape([r * 0.34, -r * 0.8, -r * 0.6, -r * 0.78, -r * 0.8, 0, -r * 0.6, r * 0.78, r * 0.34, r * 0.8, r * 0.46, 0], coat, INK, 3); for (let i = -2; i < 3; i++) line(-r * 0.6, i * r * 0.24, r * 0.3, i * r * 0.24, 'rgba(255,255,255,.12)', 1); const kick = c.swing > 0 ? -5 : 0; ctx.fillStyle = INK; ctx.fillRect(r * 0.3 + kick, r * 0.16, r * 1.45, 8); ctx.fillStyle = '#6b5a45'; ctx.fillRect(r * 0.3 + kick, r * 0.2, r * 0.6, 5); disc(r * 0.95 + kick, r * 0.36, 7, INK); disc(r * 0.95 + kick, r * 0.36, 5, '#7d7668');
    line(0, -r * 0.7, r * 0.9 + kick, r * 0.1, coat, 7); disc(r * 0.9 + kick, r * 0.12, 4, '#d8a27c'); disc(r * 0.18, 0, r * 0.4, INK); disc(r * 0.2, 0, r * 0.34, '#d8a27c'); hat(r * 0.06, 0, r * 0.56, white ? '#fff' : '#1d1b1f', t.main);
    if (c.swing > 0.08) { shape([r * 1.75, r * 0.2, r * 2.4, r * 0.02, r * 2.2, r * 0.24, r * 2.5, r * 0.42], '#fff0b0'); }
  }
}

/* =====================================================================
   The Midnight Parade
   ===================================================================== */
function drawParade(x0, x1) {
  const q = state.park.parade; if (!q.on) return;
  const time = clock(), X = paradeX(q), d = q.dir; if (X < x0 - 700 || X > x1 + 700) return;
  const spot = (i, off) => { const x = X - d * i; return laneSpot(x, q.lane, off); };
  for (let i = 0; i < 16; i++) {
    const row = Math.floor(i / 2), s = i % 2 ? 1 : -1, p = spot(-300 + row * 84, s * 46), hop = Math.abs(Math.sin(time * 5 + row * 0.8)) * 9, x = px(p.x, hop), y = py(p.y, hop) - hop, k = row % 4; if (p.x < x0 - 60 || p.x > x1 + 60) continue;
    shadow(p.x + 3, p.y + 6, 17, 11, 0.3); ctx.save(); ctx.globalAlpha = 0.9; ctx.translate(x, y); ctx.rotate(d > 0 ? 0 : Math.PI); oval(-3, 0, 14, 17, INK); oval(-3, 0, 12, 15, ['#7a2436', '#24507a', '#6a4a1c', '#2f5a45'][k]); line(-12, 0, 6, 0, '#e9c46a', 2);
    if (k === 0) { line(4, 6, 20, 3, INK, 5); shape([18, -3, 30, -9, 30, 13, 18, 7], '#e2b64e', INK, 2); } else if (k === 1) { disc(16, 0, 14, INK); disc(16, 0, 12, '#e6dcc2'); ctx.strokeStyle = '#8c2f1c'; ctx.lineWidth = 2.6; circle(16, 0, 12); ctx.stroke(); const b = Math.sin(time * 10 + i); line(4, -13, 16, -5 + b * 5, '#caa06a', 3); line(4, 13, 16, 5 - b * 5, '#caa06a', 3); } else if (k === 2) { line(-2, 10, 14, -10, '#e2b64e', 6); oval(18, -12, 9, 7, '#e2b64e'); oval(18, -12, 5, 4, '#5b3a10'); } else { line(6, 0, 34, -2 + Math.sin(time * 4 + i) * 6, '#f0e6cc', 3.4); disc(35, -2 + Math.sin(time * 4 + i) * 6, 4.4, '#e9c46a'); }
    disc(3, 0, 9, INK); disc(3, 0, 7.6, '#ded4ba'); disc(6.4, -2.8, 1.9, '#17110c'); disc(6.4, 2.8, 1.9, '#17110c'); oval(-1, 0, 8.4, 8.8, '#15110f'); oval(-1, 0, 6, 6.2, '#26201c'); ctx.restore(); glow(x, y, 42, '#9cf0c8', 0.26);
  }
  // a very big balloon: the black cat Lucifer, who was lost for so long
  const c = spot(40, 0), z = 215, B = px(c.x, z), C = py(c.y, z) + Math.sin(time * 1.1) * 9; if (B < x0 - 300 || B > x1 + 300) return;
  const me = state.player, glass = me && me.alive && Math.abs(me.x - B) < 190 && Math.abs(me.y - C) < 120 ? 0.35 : 0.94;
  for (const i of [-120, -36, 48, 132]) for (const s of [-1, 1]) { const p = spot(i + 30, s * 46); line(p.x, p.y, B - d * i * 0.62, C + s * 18, 'rgba(230,220,190,.45)', 1.4); }
  ctx.save(); ctx.globalAlpha = glass; ctx.translate(B, C); ctx.scale(d * 1.12, 1.12); ctx.rotate(Math.sin(time * 0.9) * 0.04); ctx.lineJoin = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = 30; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-104, 0); ctx.quadraticCurveTo(-168, -20 + Math.sin(time * 1.4) * 20, -196, -72 + Math.sin(time * 1.4) * 16); ctx.stroke(); ctx.strokeStyle = '#2b2633'; ctx.lineWidth = 23; ctx.stroke();
  for (const [x, y] of [[-64, 58], [46, 60], [-64, -58], [46, -60]]) { oval(x, y, 28, 20, INK); oval(x, y, 24, 16, '#2b2633'); }
  oval(-14, 0, 118, 66, INK); const g = ctx.createRadialGradient(-34, -26, 8, -14, 0, 118); g.addColorStop(0, '#6a6078'); g.addColorStop(0.4, '#35303f'); g.addColorStop(1, '#18151d'); ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(-14, 0, 113, 61, 0, 0, TAU); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 2; for (const k of [0.35, 0.7]) { ctx.beginPath(); ctx.ellipse(-14, 0, 113, 61 * k, 0, 0, TAU); ctx.stroke(); }
  for (const s of [-1, 1]) shape([94, s * 32, 76, s * 78, 128, s * 48], '#2b2633', INK, 5); disc(112, 0, 55, INK); ctx.fillStyle = '#322d3b'; ctx.beginPath(); ctx.arc(112, 0, 50, 0, TAU); ctx.fill(); oval(100, -20, 22, 10, 'rgba(180,170,210,.22)', -0.4);
  shape([68, -46, 78, -52, 84, 0, 78, 52, 68, 46], '#a32a1e', INK, 3); disc(78, 56, 8, '#e9c46a'); for (const s of [-1, 1]) { oval(132, s * 20, 13, 10, '#d8f27a'); oval(135, s * 20, 4, 9, '#12100e'); for (const k of [-6, 2]) line(152, s * 9, 178, s * 20 + k * s, 'rgba(240,235,215,.7)', 1.6); } shape([154, -5, 163, 0, 154, 5], '#e08a8a', INK, 1.6); ctx.restore();
  glow(B + d * 148, C - 22, 44, '#d8f27a', 0.5 * glass); glow(B + d * 148, C + 22, 44, '#d8f27a', 0.5 * glass);
  // paper from all windows
  if (!reducedMotion) for (let i = 0; i < 60; i++) { const k = (time * 0.24 + i * 0.137) % 1, x = X + ((i * 97) % 900) - 450, y = laneY(x, q.lane) + ((i * 53) % 300) - 150, zz = (1 - k) * 380, sx = px(x, zz) + Math.sin(time * 2 + i) * 12, sy = py(y, zz); ctx.save(); ctx.translate(sx, sy); ctx.rotate(time * 3 + i); ctx.globalAlpha = Math.min(1, (1 - k) * 4, k * 6); ctx.fillStyle = ['#e9c46a', '#e6dcc2', '#c8402e', '#7fc8b0'][i % 4]; ctx.fillRect(-4, -2.4 * Math.abs(Math.cos(time * 5 + i)) - 0.6, 8, 5 * Math.abs(Math.cos(time * 5 + i)) + 1.2); ctx.restore(); }
  ctx.globalAlpha = 1;
}

/* =====================================================================
   Small life: fireflies, eyes in the dark, falling leaves, a white stag, bats, the red moon
   ===================================================================== */
function drawParkAir(x0, x1) {
  const time = clock(), top = cam.y - view.h / 2, bottom = cam.y + view.h / 2, thin = quality === QUALITY.low;
  // fireflies: every piece of the forest has its own
  const S = 170; for (let cy = Math.floor(top / S); cy <= bottom / S; cy++) for (let cx = Math.floor(x0 / S); cx <= x1 / S; cx++) {
    const Q = seeded(cx * 733 + cy * 9176 + 1); for (let i = 0; i < (thin ? 1 : 3); i++) { const a = Q() * TAU, w = 0.3 + Q() * 0.5, x = (cx + Q()) * S + Math.cos(time * w + a) * 46, y = (cy + Q()) * S + Math.sin(time * w * 1.3 + a * 2) * 34, on = Math.sin(time * (0.7 + Q()) + a * 3), teal = Q() < 0.3; if (on < 0 || !inPark(x, y)) continue; const z = 40 + 30 * Math.sin(time * 0.6 + a), X = px(x, z), Y = py(y, z), c = teal ? '#8ff0e0' : '#e8f08a'; disc(X, Y, 1.8, c); glow(X, Y, 17, c, 0.65 * on); }
  }
  // somebody looks at you from between the trees, until you come close
  for (const t of TREES) {
    if (t.seed % 4 || t.x < x0 || t.x > x1 || t.y < top || t.y > bottom) continue;
    const cyc = (time * 0.13 + t.seed * 0.01) % 1; if (cyc > 0.55 || Math.sin(time * 1.3 + t.seed) > 0.96 || state.heroes.some(h => h.alive && dist(h, t) < 230)) continue;
    const a = t.turn + Math.floor(time * 0.13 + t.seed * 0.01) * 2.1, x = t.x + Math.cos(a) * t.r * 1.05, y = t.y + Math.sin(a) * t.r * 1.05, k = Math.min(1, cyc * 8, (0.55 - cyc) * 8), c = t.seed % 3 ? '#ffd86a' : '#ff6a4a'; ctx.globalAlpha = k; for (const s of [-1, 1]) { oval(x + s * 6, y, 3.6, 2.6 * k, c); disc(x + s * 6, y, 1.1, '#120c08'); } ctx.globalAlpha = 1; glow(x, y, 24, c, 0.3 * k);
  }
  if (!reducedMotion && !thin) for (let i = 0; i < 34; i++) {          // leaves in the wind
    const run = time * (0.1 + (i % 5) * 0.02) + i * 0.29, k = run % 1, n = Math.floor(run), w = view.w + 200, h = view.h + 200, gx = x0 - 40 + ((((i * 0.618 + n * 0.37) % 1) * w - x0) % w + w) % w, gy = top - 100 + ((((i * 0.414 + n * 0.71) % 1) * h - top) % h + h) % h; if (!inPark(gx, gy)) continue;
    const z = (1 - k) * 230, X = px(gx, z) + Math.sin(time * 1.6 + i) * 26, Y = py(gy, z); ctx.save(); ctx.translate(X, Y); ctx.rotate(time * 1.4 + i); ctx.globalAlpha = Math.min(1, k * 6, (1 - k) * 5) * 0.85; oval(0, 0, 6, 1 + 2.6 * Math.abs(Math.sin(time * 2.6 + i)), ['#c98a35', '#a8502a', '#d8b04a', '#6f8a48'][i % 4]); ctx.restore();
  }
  // bats, and more of them when the moon is red
  for (let i = 0; i < 12 + 22 * redMoon; i++) {
    const L = 2600, x = MID_X + Math.sin(time * 0.19 + i * 1.9) * (900 + (i * 211) % L), y = LANE_MID_Y + Math.sin(time * 0.27 + i * 2.7) * 1050, z = 150 + (i % 4) * 30, X = px(x, z), Y = py(y, z) + Math.sin(time * 5 + i) * 10; if (X < x0 || X > x1 || Y < top || Y > bottom) continue;
    const f = Math.sin(time * 17 + i * 2) * 6; shape([X, Y - 2, X + 6, Y - 6 - f, X + 17, Y - 3 + f, X + 10, Y + 1, X, Y + 5, X - 10, Y + 1, X - 17, Y - 3 + f, X - 6, Y - 6 - f], '#0c090c', redMoon > 0.4 ? 'rgba(255,90,70,.5)' : 'rgba(150,150,170,.3)', 1);
  }
  drawStag(x0, x1, time);
  if (redMoon > 0.02) { ctx.globalAlpha = 0.13 * redMoon; ctx.fillStyle = '#ff2a1a'; ctx.fillRect(x0, top - 80, x1 - x0, view.h + 160); ctx.globalAlpha = 1; }
}
// The white stag walks around the park the whole night. It is only a picture: nobody can touch it.
const RIDE_LEN = RIDE.map((q, i) => dist(q, RIDE[(i + 1) % RIDE.length])), RIDE_ALL = RIDE_LEN.reduce((a, b) => a + b, 0);
function rideAt(d) { d = (d % RIDE_ALL + RIDE_ALL) % RIDE_ALL; let i = 0; while (d > RIDE_LEN[i]) d -= RIDE_LEN[i++]; const a = RIDE[i], b = RIDE[(i + 1) % RIDE.length], k = d / RIDE_LEN[i]; return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), a: Math.atan2(b.y - a.y, b.x - a.x) }; }
function drawStag(x0, x1, time) {
  for (const o of [0, RIDE_ALL / 2]) {
    const q = rideAt(-time * 46 + o), a = q.a + Math.PI; if (q.x < x0 - 80 || q.x > x1 + 80 || !inPark(q.x, q.y)) continue;
    const near = state.heroes.some(h => h.alive && dist(h, q) < 260) ? 0.25 : 0.8, st = Math.sin(time * 3.4); ctx.save(); ctx.globalAlpha = near; ctx.translate(q.x, q.y); ctx.rotate(a); ctx.lineCap = 'round';
    for (const s of [-1, 1]) for (const [x, k] of [[20, st], [-20, -st]]) line(x, s * 6, x + 7 * k * s, s * 12, '#c8dce8', 4); oval(0, 0, 32, 12, '#dcebf2'); oval(-4, -2, 20, 6, '#ffffff'); shape([24, -6, 42, -5, 52, 0, 42, 5, 24, 6], '#e8f3f8'); oval(-33, 0, 6, 4, '#ffffff');
    for (const s of [-1, 1]) { ctx.strokeStyle = '#bfe6ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(40, s * 4); ctx.quadraticCurveTo(34, s * 20, 16, s * 27); ctx.moveTo(36, s * 13); ctx.lineTo(48, s * 22); ctx.moveTo(29, s * 20); ctx.lineTo(36, s * 32); ctx.stroke(); } ctx.restore(); glow(q.x, q.y, 95, '#c8e8ff', 0.4 * near);
  }
}

/* =====================================================================
   Light of moving things, and the map in the corner
   ===================================================================== */
function parkSpots(spot) {
  const p = state.park, t = clock();
  if (p.chest.on) spot(p.chest.x, p.chest.y, 260, '#ffd27a', 0.8);
  if (state.time < p.peddler.until) spot(p.peddler.x, p.peddler.y, 300, '#c8f0a8', 0.8);
  for (const a of p.altars) if (a.owner >= 0) spot(a.x, a.y, 380, TEAM[a.owner].main, 0.85);
  for (const h of state.heroes) if (h.alive && art(h, 'lantern') && !h.hidden) for (let i = 0; i < WISPS; i++) { const q = wispSpot(h, i, t); spot(q.x, q.y, 150, '#8fd6ff', 0.6); }
  if (p.parade.on) { const x = paradeX(p.parade); for (const o of [-300, 0, 300]) spot(x + o, laneY(x + o, p.parade.lane), 380, '#ffd9a0', 0.6); }
  for (const u of state.units) if (u.alive && u.type === 'truck') { spot(u.x + Math.cos(u.facing) * 210, u.y + Math.sin(u.facing) * 210, 260, '#fff0c0', 0.8); } else if (u.alive && u.type === 'rider') spot(u.x, u.y, 320, '#7dff9a', 0.7);
}
function drawParkMap(m, kx, ky, Y) {
  m.fillStyle = '#26331f'; for (const [a, b] of [[0, 1], [1, 2]]) { m.beginPath(); for (let x = PARK_X; x <= WORLD_W - PARK_X; x += 120) m.lineTo(x * kx, Y(laneY(x, a))); for (let x = WORLD_W - PARK_X; x >= PARK_X; x -= 120) m.lineTo(x * kx, Y(laneY(x, b))); m.closePath(); m.fill(); }
  m.strokeStyle = 'rgba(150,126,86,.6)'; m.lineWidth = 100 * ky; for (const q of TRAILS) { m.beginPath(); for (const [x, y] of q) m.lineTo(x * kx, Y(y)); m.stroke(); }
  m.fillStyle = '#41592f'; for (const q of TREES) { m.beginPath(); m.arc(q.x * kx, Y(q.y), q.r * 1.15 * kx, 0, TAU); m.fill(); }
}
function drawParkIcons(m, kx, Y, D, t) {
  const p = state.park, ring = (o, c, r, w) => { m.strokeStyle = c; m.lineWidth = (w || 1.6) * D; m.beginPath(); m.arc(o.x * kx, Y(o.y), r * D, 0, TAU); m.stroke(); }, dot = (o, c, r) => { m.fillStyle = c; m.beginPath(); m.arc(o.x * kx, Y(o.y), r * D, 0, TAU); m.fill(); };
  for (const s of shopPlaces()) if (storeOpen(s)) { const q = 3.6 * D, x = s.x * kx, y = Y(s.y); m.fillStyle = '#15120e'; m.fillRect(x - q - D, y - q - D, (q + D) * 2, (q + D) * 2); m.fillStyle = STORE[s.kind].color; m.fillRect(x - q, y - q, q * 2, q * 2); m.fillStyle = '#15120e'; m.fillRect(x - D * 0.8, y - D * 0.4, D * 1.6, q + D * 0.4); }
  if (state.time >= p.altarAt || p.altars.some(a => a.owner >= 0)) for (const a of p.altars) { dot(a, a.owner >= 0 ? TEAM[a.owner].main : '#8fa4c8', 3.2); ring(a, '#15120e', 4.2, 1); }
  const pulse = 5 + 2.5 * Math.sin(t * 5), big = (o, c) => { dot(o, c, 3); ring(o, c, pulse); };
  if (p.chest.on) big(p.chest, '#f0c860');
  for (const u of state.units) if (u.alive && u.roam !== undefined || u.alive && (u.type === 'truck' || u.type === 'rider')) big(u, u.type === 'truck' ? '#ffd27a' : '#7dff9a');
  if (p.parade.on) { const x = paradeX(p.parade); big({ x, y: laneY(x, p.parade.lane) }, '#9cf0c8'); }
}
