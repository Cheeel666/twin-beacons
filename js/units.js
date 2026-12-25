'use strict';
/* =====================================================================
   Drawing units, attacks and effects
   ===================================================================== */
const METAL = '#38302a', METAL_LIGHT = '#73665b', INK = '#0f0c0a';
function shadow(x, y, rx, ry, a) { ctx.fillStyle = `rgba(7,5,4,${a || 0.45})`; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill(); }
function shape(points, fill, stroke, width) {
  ctx.beginPath(); for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]); ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width || 2; ctx.stroke(); }
}
function line(x0, y0, x1, y1, color, width) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
function disc(x, y, r, color) { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
function oval(x, y, rx, ry, color, rot) { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU); ctx.fill(); }

/* ---------- buildings ---------- */
// A stone tower in Art Deco steps, with a watching eye on the top.
function drawTower(s) {
  const t = TEAM[s.team], time = clock(), off = isBlackout() || !s.alive, r = s.r;
  shadow(s.x + 14, s.y + 20, r * 1.3, r * 1.1, 0.5);
  if (!s.alive) {
    const R = seeded(s.id);
    for (let i = 0; i < 13; i++) { const a = R() * TAU, d = R() * r * 0.95, x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d, q = 9 + R() * 18; ctx.save(); ctx.translate(x, y); ctx.rotate(R() * 6); ctx.fillStyle = INK; ctx.fillRect(-q - 2, -q * 0.6 - 2, q * 2 + 4, q * 1.2 + 4); ctx.fillStyle = i % 3 ? '#5a5042' : '#776a55'; ctx.fillRect(-q, -q * 0.6, q * 2, q * 1.2); ctx.fillStyle = 'rgba(255,236,200,.14)'; ctx.fillRect(-q, -q * 0.6, q * 2, 3); ctx.restore(); }
    if (Math.sin(time * 5 + s.id) > 0.6) glow(s.x + R() * 40 - 20, s.y + R() * 30 - 15, 60, t.main, 0.35);
    for (let i = 0; i < 3; i++) puff(s.x + i * 14 - 14, s.y - 20 - (time * 22 + s.id * 9 + i * 34) % 100, 44, 0.2, false);
    return;
  }
  const slab = (z, q, turn, fill, edge, w) => { const k = up(z), x = px(s.x, z), y = py(s.y, z); ctx.save(); ctx.translate(x, y); ctx.rotate(turn); ctx.scale(k, k); const e = q * 0.26; shape([-q + e, -q, q - e, -q, q - e, -q + e, q, -q + e, q, q - e, q - e, q - e, q - e, q, -q + e, q, -q + e, q - e, -q, q - e, -q, -q + e, -q + e, -q + e], fill, edge, w); ctx.restore(); };
  const n = 14;
  for (let i = 0; i <= n; i++) {              // walls: many thin plates look like a solid tower
    const z = i * 9.5, step = i < 5 ? 0 : i < 9 ? 1 : 2, q = r * [0.94, 0.76, 0.58][step], last = i === 4 || i === 8 || i === n;
    slab(z, q, 0, mix('#2f2820', last ? '#a08d6c' : '#75674f', last ? 0.85 : i / n), last ? '#c9a55c' : i % 2 ? '#1c1712' : null, last ? 2.2 : 1.4);
  }
  // long narrow windows on the steps
  if (!off) for (const [z, q] of [[24, 0.95], [62, 0.77], [102, 0.59]]) for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (const o of [-0.3, 0, 0.3]) glow(px(s.x + (dx * q + dy * o * q) * r, z), py(s.y + (dy * q + dx * o * q) * r, z), 6, '#ffdc96', 0.5);
  const top = n * 9.5 + 8, X = px(s.x, top), Y = py(s.y, top), k = up(top);
  ctx.save(); ctx.translate(X, Y); ctx.scale(k, k);
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + Math.PI / 4; ctx.save(); ctx.rotate(a); shape([18, -7, 41, -3, 46, 0, 41, 3, 18, 7], '#8f7a56', INK, 2.5); ctx.restore(); }      // four stone wings
  disc(0, 0, 27, INK); disc(0, 0, 24, '#b08d4e'); disc(0, 0, 20, '#1a120c');
  const lid = off ? 0.12 : s.swing > 0 ? 1 : 0.72 + 0.1 * Math.sin(time * 1.3 + s.id);
  ctx.rotate(s.aim || 0); ctx.beginPath(); ctx.ellipse(0, 0, 18, 18 * lid, 0, 0, TAU); ctx.fillStyle = off ? '#4a3f33' : t.light; ctx.fill();
  if (!off) { disc(6, 0, Math.min(10, 16 * lid), t.main); oval(7.5, 0, 3, Math.min(8, 13 * lid), INK); disc(4, -4, 2.2, '#fff'); }
  ctx.restore();
  if (!off) {
    glow(X, Y, 70, t.main, 0.22 + 0.08 * Math.sin(time * 3 + s.id)); if (s.swing > 0) glow(X, Y, 100, '#fff2d6', s.swing * 3);
    drawSigil(s.x, s.y, r * 1.62, t.main, 0.3, time * 0.12, 6);
  }
  if (s.flash > 0) glow(X, Y, 90, '#ffffff', 0.6);
  if (s.invulnerable) drawBarrier(s, r + 30);
}
// A protected building stands in a slow ritual circle.
function drawBarrier(s, r) { const t = clock(); drawSigil(s.x, s.y, r + 12, '#e8d9b0', 0.2, t * 0.1, 9); }
// The Beacon: a big brass fire bowl. Its light goes up to the clouds.
function drawBeacon(s) {
  const t = TEAM[s.team], time = clock(), r = s.r;
  shadow(s.x + 14, s.y + 20, r * 1.2, r * 1.05, 0.5);
  for (const [z, q, c, e] of [[0, 1, '#3a3228', '#8c7444'], [10, 0.92, '#5b4f3d', '#1c1712'], [20, 0.8, '#76674e', '#c9a55c'], [32, 0.68, '#4a3f30', '#1c1712']]) { poly(px(s.x, z), py(s.y, z), r * q * up(z), 12, Math.PI / 12); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = e; ctx.lineWidth = 3.5; ctx.stroke(); }
  for (let i = 0; i < 12; i++) { const a = i * TAU / 12, z = 34; line(px(s.x + Math.cos(a) * r * 0.5, z), py(s.y + Math.sin(a) * r * 0.5, z), px(s.x + Math.cos(a) * r * 0.64, z), py(s.y + Math.sin(a) * r * 0.64, z), s.alive ? t.main : '#2a231b', 5); }
  const z0 = 58, bx = px(s.x, z0), by = py(s.y, z0), b = r * 0.5 * up(z0); disc(bx, by, b + 7, INK); disc(bx, by, b + 3, '#c9a04e'); disc(bx, by, b - 3, '#6b4d1f'); disc(bx, by, b - 8, '#120b07');
  if (!s.alive) { for (let i = 0; i < 5; i++) puff(s.x + Math.sin(i * 9) * 40, s.y - ((time * 30 + i * 50) % 180), 90, 0.24, false); if (Math.sin(time * 4) > 0) glow(bx, by, 80, '#ff8a2e', 0.35); return; }
  drawSigil(s.x, s.y, r * 1.7, t.main, 0.36, time * 0.09, s.team === DAWN ? 8 : 7);
  // the light goes up to the sky
  const pulse = 0.85 + 0.15 * Math.sin(time * 2.4), zt = 1500, x1 = px(s.x, zt), y1 = py(s.y, zt);
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  for (const [w, a, c] of [[60, 0.07, t.main], [32, 0.11, t.main], [12, 0.2, t.light]]) {
    const dx = x1 - bx, dy = y1 - by, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, g = ctx.createLinearGradient(bx, by, x1, y1);
    g.addColorStop(0, rgba(c, a * pulse)); g.addColorStop(1, rgba(c, 0)); ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(bx + nx * w, by + ny * w); ctx.lineTo(x1 + nx * w * 2, y1 + ny * w * 2); ctx.lineTo(x1 - nx * w * 2, y1 - ny * w * 2); ctx.lineTo(bx - nx * w, by - ny * w); ctx.fill();
  }
  // flames, one above another
  for (let i = 0; i < 14; i++) { const k = (time * 0.75 + i * 0.137) % 1, a = i * 2.4 + time * 0.4, d = b * 0.62 * (1 - k * 0.8), z = z0 + k * 190, q = (1 - k) * 25 + 4; ctx.globalAlpha = Math.min(1, (1 - k) * 1.3) * 0.5; const X = px(s.x + Math.cos(a) * d, z), Y = py(s.y + Math.sin(a) * d, z) - k * 26; ctx.fillStyle = i % 3 ? t.main : t.light; ctx.beginPath(); ctx.moveTo(X, Y - q * 1.7); ctx.quadraticCurveTo(X + q, Y, X, Y + q * 0.7); ctx.quadraticCurveTo(X - q, Y, X, Y - q * 1.7); ctx.fill(); }
  ctx.restore();
  glow(bx, by, 190 * pulse, t.main, 0.2); glow(bx, by, 46 * pulse, '#fff6e0', 0.45);
  if (s.flash > 0) glow(s.x, s.y, 200, '#ffffff', 0.5);
  if (s.invulnerable) drawBarrier(s, r + 34);
}

/* ---------- ghouls, gargoyles and golems ---------- */
// A hat with a brim, seen from above.
function hat(x, y, r, color, band, lean) {
  oval(x, y, r * 1.28, r * 1.18, INK); oval(x, y, r * 1.18, r * 1.08, color); ctx.strokeStyle = 'rgba(255,236,200,.18)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.ellipse(x, y, r * 1.12, r * 1.02, 0, 2.4, 4.4); ctx.stroke();
  oval(x - r * 0.08, y, r * 0.78, r * 0.68, band); oval(x - r * 0.08, y, r * 0.68, r * 0.58, mix(color, '#ffffff', 0.07)); ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = r * 0.12; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - r * 0.5, y); ctx.quadraticCurveTo(x, y + (lean || 0), x + r * 0.4, y); ctx.stroke();
}
function drawMachine(c) {
  const t = TEAM[c.team], r = c.r, time = clock(), white = c.flash > 0, type = c.type;
  const lunge = c.swing > 0 && !c.projSpeed ? Math.sin(c.swing / 0.18 * Math.PI) * r * 0.4 : 0;
  const fly = type === 'ranged' || type === 'scrap', z = fly ? 24 + Math.sin(time * 3 + c.id) * 4 : 0;
  shadow(c.x + (fly ? 9 : 3), c.y + (fly ? 16 : 5), r * 0.95, r * 0.8, fly ? 0.3 : 0.46);
  if (c.team !== ROGUE) glow(c.x, c.y, r * 2.2, t.main, 0.3);
  ctx.save(); ctx.translate(px(c.x, z), py(c.y, z)); ctx.rotate(c.facing); ctx.translate(lunge, 0); ctx.lineJoin = 'round';
  const step = Math.sin(c.walk * 0.09), flesh = white ? '#fff' : mix('#8f9a80', t.main, 0.12), eye = c.angry ? '#ff4a2e' : t.main, eyes = (x, y, q) => { for (const s of [-1, 1]) { disc(x, s * y, q + 1, INK); disc(x, s * y, q, eye); } };
  if (type === 'melee') {                    // a dead gangster in a coat, with long claws
    const coat = white ? '#fff' : mix('#2b241e', t.dark, 0.5);
    for (const s of [-1, 1]) oval(step * s * r * 0.4, s * r * 0.32, r * 0.36, r * 0.2, INK);
    shape([r * 0.2, -r * 0.62, -r * 0.7, -r * 0.6, -r * 1.12, -r * 0.34 + step * 3, -r * 0.94, 0, -r * 1.12, r * 0.34 + step * 3, -r * 0.7, r * 0.6, r * 0.2, r * 0.62], coat, INK, 2.5); line(-r * 0.7, 0, r * 0.1, 0, 'rgba(0,0,0,.4)', 2);
    for (const s of [-1, 1]) { const q = r * (1.02 + step * s * 0.14); line(0, s * r * 0.62, q * 0.7, s * r * 0.8, INK, 9); line(0, s * r * 0.62, q * 0.7, s * r * 0.8, coat, 5.5); line(q * 0.7, s * r * 0.8, q, s * r * 0.6, INK, 7); line(q * 0.7, s * r * 0.8, q, s * r * 0.6, flesh, 4); for (const k of [-0.16, 0, 0.16]) line(q, s * r * 0.6, q + r * 0.36, s * r * (0.5 + k), '#efe6cc', 1.8); }
    disc(r * 0.2, 0, r * 0.42, INK); disc(r * 0.22, 0, r * 0.36, flesh); hat(r * 0.06, 0, r * 0.6, white ? '#fff' : '#2a231d', t.main, 2); for (const s of [-1, 1]) disc(r * 0.66, s * r * 0.15, 2.3, eye);
  } else if (type === 'ranged') {            // a lost soul that carries a lantern
    const veil = white ? '#fff' : mix('#c8ccb8', t.light, 0.5), w = i => Math.sin(time * 5 + i * 1.7 + c.id) * r * 0.16;
    ctx.globalAlpha = 0.86; ctx.beginPath(); ctx.moveTo(r * 0.5, 0); ctx.quadraticCurveTo(r * 0.4, -r * 0.7, -r * 0.3, -r * 0.62); ctx.quadraticCurveTo(-r, -r * 0.5, -r * 1.7, -r * 0.52 + w(0)); ctx.quadraticCurveTo(-r * 1.1, -r * 0.2, -r * 2.0, w(1)); ctx.quadraticCurveTo(-r * 1.1, r * 0.2, -r * 1.6, r * 0.5 + w(2)); ctx.quadraticCurveTo(-r, r * 0.5, -r * 0.3, r * 0.62); ctx.quadraticCurveTo(r * 0.4, r * 0.7, r * 0.5, 0); ctx.closePath(); ctx.fillStyle = veil; ctx.fill(); ctx.strokeStyle = mix(t.dark, '#0b0806', 0.4); ctx.lineWidth = 2; ctx.stroke(); ctx.globalAlpha = 1;
    disc(0, 0, r * 0.46, mix(t.dark, '#0b0806', 0.65)); eyes(r * 0.16, r * 0.16, 2.4);
    line(r * 0.2, r * 0.5, r * 0.95, r * 0.34, INK, 4); line(r * 0.2, r * 0.5, r * 0.95, r * 0.34, veil, 2); shape([r * 0.8, r * 0.06, r * 1.32, r * 0.06, r * 1.4, r * 0.34, r * 1.32, r * 0.62, r * 0.8, r * 0.62, r * 0.72, r * 0.34], '#a5864a', INK, 2); disc(r * 1.06, r * 0.34, r * 0.17, '#fff6dc');
  } else if (type === 'siege') {             // a small iron hearse with a cannon
    for (const x of [-0.62, 0.58]) for (const s of [-1, 1]) { ctx.fillStyle = INK; ctx.fillRect(r * x - r * 0.3, s * r * 0.72 - r * 0.17, r * 0.6, r * 0.34); ctx.fillStyle = '#a5864a'; ctx.fillRect(r * x - r * 0.26 + ((c.walk * 0.5) % (r * 0.3)), s * r * 0.72 - r * 0.13, 2.5, r * 0.26); }
    shape([r * 1.15, -r * 0.34, r * 1.15, r * 0.34, r * 0.5, r * 0.6, -r * 1.12, r * 0.58, -r * 1.2, 0, -r * 1.12, -r * 0.58, r * 0.5, -r * 0.6], white ? '#fff' : mix('#1f1a16', t.dark, 0.4), INK, 3); shape([r * 0.3, -r * 0.46, -r * 1.0, -r * 0.46, -r * 1.0, r * 0.46, r * 0.3, r * 0.46], '#14100d', '#a5864a', 1.8);
    shape([-r * 0.9, -r * 0.18, -r * 0.2, -r * 0.26, r * 0.1, -r * 0.14, r * 0.1, r * 0.14, -r * 0.2, r * 0.26, -r * 0.9, r * 0.18], '#6b4a2c', '#2a1a0e', 1.8); line(-r * 0.62, 0, -r * 0.08, 0, '#d8b468', 2); line(-r * 0.24, -r * 0.12, -r * 0.24, r * 0.12, '#d8b468', 2);      // a coffin
    const kick = c.swing > 0 ? -c.swing * 40 : 0; ctx.fillStyle = INK; ctx.fillRect(r * 0.4 + kick, -7, r * 1.25, 14); ctx.fillStyle = '#7d6c50'; ctx.fillRect(r * 0.4 + kick, -4.5, r * 1.2, 9); ctx.fillStyle = t.main; ctx.fillRect(r * 1.42 + kick, -6, 5, 12); for (const s of [-1, 1]) disc(r * 1.08, s * r * 0.4, 3.4, '#ffe9b0');
  } else if (type === 'scrap') {             // a gargoyle: stone wings and bad manners
    const f = Math.sin(time * 13 + c.id) * 0.24, wing = white ? '#fff' : '#57544a';
    for (const s of [-1, 1]) shape([r * 0.2, s * r * 0.2, r * 0.32, s * r * (1.2 + f), -r * 0.1, s * r * (1.95 + f), -r * 0.36, s * r * (1.4 + f), -r * 0.72, s * r * (1.5 + f), -r * 0.62, s * r * 0.8, -r * 0.95, s * r * 0.7, -r * 0.5, s * r * 0.15], wing, INK, 2.4);
    line(-r * 0.6, 0, -r * 1.5, Math.sin(time * 6 + c.id) * 6, INK, 5); line(-r * 0.6, 0, -r * 1.5, Math.sin(time * 6 + c.id) * 6, '#6e6a5c', 2.4); oval(-r * 0.1, 0, r * 0.7, r * 0.4, INK); oval(-r * 0.1, 0, r * 0.6, r * 0.32, white ? '#fff' : '#747062');
    disc(r * 0.56, 0, r * 0.38, INK); disc(r * 0.56, 0, r * 0.31, white ? '#fff' : '#86816f'); for (const s of [-1, 1]) shape([r * 0.42, s * r * 0.24, r * 0.3, s * r * 0.72, r * 0.62, s * r * 0.32], '#cfc4a4', INK, 1.5); eyes(r * 0.72, r * 0.14, 2.2);
  } else if (type === 'enforcer') {          // a clay golem with a word on its back
    const clay = white ? '#fff' : '#7d6248', dark = white ? '#fff' : '#5d4632';
    for (const s of [-1, 1]) oval(Math.sin(c.walk * 0.063) * s * r * 0.3, s * r * 0.4, r * 0.36, r * 0.26, INK);
    for (const s of [-1, 1]) { const q = r * (0.72 + 0.1 * Math.sin(c.walk * 0.063 + s)); line(0, s * r * 0.8, q, s * r * 0.98, INK, r * 0.62); line(0, s * r * 0.8, q, s * r * 0.98, dark, r * 0.48); disc(q, s * r * 0.98, r * 0.4, INK); disc(q, s * r * 0.98, r * 0.33, clay); }
    shape([r * 0.46, -r * 0.5, r * 0.2, -r * 0.98, -r * 0.4, -r, -r * 0.72, -r * 0.55, -r * 0.78, 0, -r * 0.72, r * 0.55, -r * 0.4, r, r * 0.2, r * 0.98, r * 0.46, r * 0.5], clay, INK, 3.5); ctx.strokeStyle = 'rgba(40,22,10,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-r * 0.6, -r * 0.6); ctx.lineTo(-r * 0.2, -r * 0.36); ctx.lineTo(-r * 0.34, -r * 0.1); ctx.moveTo(-r * 0.5, r * 0.7); ctx.lineTo(-r * 0.12, r * 0.44); ctx.stroke();
    ctx.strokeStyle = eye; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; for (const [i, q] of [-0.42, 0, 0.42].entries()) rune(ctx, -r * 0.36, q * r, r * 0.17, c.id + i, Math.PI / 2);
    disc(r * 0.24, 0, r * 0.42, INK); disc(r * 0.24, 0, r * 0.35, dark); eyes(r * 0.42, r * 0.14, 3);
  } else drawBeast(c, type, r, time, white, eye, eyes, step);          // see forest.js
  ctx.restore();
  glow(px(c.x + Math.cos(c.facing) * r * 0.5, z), py(c.y + Math.sin(c.facing) * r * 0.5, z), r * (type === 'ranged' ? 1.5 : 0.95), eye, type === 'ranged' ? 0.6 : 0.4);
  if (stunned(c)) drawStun(c);
}
// The Warden: an iron and bone beast with fire in its chest. Neutral boss, or a giant that fights for one team.
function drawWarden(b) {
  const t = TEAM[b.team], r = b.r, time = clock(), k0 = b.type === 'warden' ? clamp((state.time - b.born) / 1.4, 0.2, 1) : clamp((state.time - b.born) / 0.8, 0.2, 1);
  const awake = b.team !== ROGUE || b.angry, white = b.flash > 0.05, eye = awake && b.team === ROGUE ? '#ff4a2e' : t.main, bone = white ? '#fff' : '#cfc2a0', iron = white ? '#fff' : '#3a322a';
  shadow(b.x + 14, b.y + 20, r * 1.6 * k0, r * 1.3 * k0, 0.5);
  glow(b.x, b.y, r * 2.8, t.main, 0.32);
  ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.facing); ctx.scale(k0, k0); ctx.lineJoin = 'round';
  // a broken chain behind it
  ctx.strokeStyle = '#8f7a56'; ctx.lineWidth = 3; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(-r * 1.12 - i * 13, Math.sin(time * 1.6 + i * 0.7) * i * 3, 8, i % 2 ? 3 : 5.5, 0, 0, TAU); ctx.stroke(); }
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) {          // six legs of bone
    const a = (i - 1) * 0.75, step = Math.sin(b.walk * 0.05 + i * 2.1 + (s > 0 ? 0 : 1.6)) * 14, bx = -Math.sin(a) * r * 0.5 + 4, by = s * r * 0.5, kx = bx - a * r * 0.55 + step * 0.4, ky = s * r * 1.2, fx = bx - a * r * 1.05 + step, fy = s * r * 1.62;
    for (const [c, w] of [[INK, 19], [iron, 12]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(kx, ky); ctx.stroke(); }
    shape([kx - 8, ky - 4 * s, kx + 8, ky - 4 * s, fx + 3, fy + s * 20, fx - 3, fy + s * 20], bone, INK, 2.5); disc(kx, ky, 9, INK); disc(kx, ky, 6, '#c9a04e');
  }
  const hit = b.swing > 0 ? Math.sin(b.swing / 0.18 * Math.PI) * 34 : 0;
  for (const s of [-1, 1]) {                                      // two arms with long claws
    line(r * 0.3, s * r * 0.6, r * 0.95 + hit, s * r * 0.86, INK, 21); line(r * 0.3, s * r * 0.6, r * 0.95 + hit, s * r * 0.86, iron, 13); disc(r * 0.95 + hit, s * r * 0.86, 15, INK); disc(r * 0.95 + hit, s * r * 0.86, 11, '#c9a04e');
    for (const k of [-0.5, 0, 0.5]) shape([r * 0.98 + hit, s * r * 0.86 + k * 16 - 5, r * 1.6 + hit, s * r * (0.62 + k * 0.2), r * 1.02 + hit, s * r * 0.86 + k * 16 + 5], bone, INK, 2);
  }
  shape([r * 0.66, -r * 0.36, r * 0.36, -r * 0.8, -r * 0.5, -r * 0.82, -r * 1.0, -r * 0.32, -r * 1.0, r * 0.32, -r * 0.5, r * 0.82, r * 0.36, r * 0.8, r * 0.66, r * 0.36], iron, INK, 5); oval(-r * 0.14, 0, r * 0.62, r * 0.56, '#100a07');
  const heat = 0.75 + 0.25 * Math.sin(time * 5); disc(-r * 0.14, 0, r * 0.36, mix(t.dark, '#0b0806', 0.2)); disc(-r * 0.14, 0, r * 0.25 * heat + 3, t.main); disc(-r * 0.14, 0, r * 0.12, '#fffbe6');
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const x = -r * 0.66 + i * r * 0.26; ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, 0); ctx.quadraticCurveTo(x + r * 0.16, s * r * 0.4, x - r * 0.04, s * r * 0.68); ctx.stroke(); ctx.strokeStyle = bone; ctx.lineWidth = 5; ctx.stroke(); }      // ribs
  line(-r * 0.9, 0, r * 0.5, 0, INK, 10); line(-r * 0.9, 0, r * 0.5, 0, bone, 5.5);
  // the skull and its horns
  for (const s of [-1, 1]) { ctx.lineCap = 'round'; for (const [c, w] of [[INK, 14], [white ? '#fff' : '#8a7552', 9]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(r * 0.72, s * r * 0.24); ctx.quadraticCurveTo(r * 0.56, s * r * 0.72, r * 1.12, s * r * 0.66); ctx.stroke(); } }
  shape([r * 0.52, -r * 0.2, r * 0.72, -r * 0.33, r * 0.98, -r * 0.24, r * 1.34, -r * 0.1, r * 1.34, r * 0.1, r * 0.98, r * 0.24, r * 0.72, r * 0.33, r * 0.52, r * 0.2], bone, INK, 4); line(r * 1.0, 0, r * 1.3, 0, 'rgba(40,24,12,.6)', 2);
  for (const s of [-1, 1]) { oval(r * 0.88, s * r * 0.14, r * 0.12, r * 0.08, INK, s * 0.4); disc(r * 0.9, s * r * 0.14, r * 0.045, eye); }
  ctx.restore();
  glow(b.x - Math.cos(b.facing) * r * 0.14, b.y - Math.sin(b.facing) * r * 0.14, r * 1.05, t.main, 0.6 + 0.2 * Math.sin(time * 4)); glow(b.x + Math.cos(b.facing) * r * 0.9 * k0, b.y + Math.sin(b.facing) * r * 0.9 * k0, r * 0.6, eye, 0.7);
}
// Otto's electric coil.
function drawTurret(u) {
  const t = TEAM[u.team], age = state.time - u.born, k = clamp(age / 0.35, 0.2, 1), c = u.owner.look.accent, time = clock();
  shadow(u.x + 4, u.y + 6, 25, 20);
  glow(u.x, u.y, 56, t.main, 0.3);
  ctx.save(); ctx.translate(u.x, u.y); ctx.scale(k, k);
  for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5; line(0, 0, Math.cos(a) * 25, Math.sin(a) * 25, INK, 9); line(0, 0, Math.cos(a) * 25, Math.sin(a) * 25, '#7a5a36', 5); }
  disc(0, 0, 18, INK); disc(0, 0, 15.5, u.flash > 0 ? '#fff' : '#6b4a2c'); ctx.strokeStyle = '#d8894a'; ctx.lineWidth = 2; for (const q of [13.5, 10.5, 7.5]) { ctx.beginPath(); ctx.arc(0, 0, q, 0, TAU); ctx.stroke(); }
  ctx.restore();
  const z = 34 * k, X = px(u.x, z), Y = py(u.y, z) - 10; line(u.x, u.y, X, Y, INK, 9); line(u.x, u.y, X, Y, '#b8743e', 5); disc(X, Y, 10, INK); disc(X, Y, 8, '#d9cba6'); disc(X - 2, Y - 2, 3, '#fff'); glow(X, Y, 34, c, 0.6 + (u.swing > 0 ? 0.4 : 0));
  if (!reducedMotion && Math.sin(time * 9 + u.id) > 0.3) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = c; ctx.lineWidth = 1.8; const a = Math.floor(time * 12) * 2.4 + u.id; jag(X, Y, X + Math.cos(a) * 30, Y + Math.sin(a) * 30, Math.floor(time * 20) + u.id, 16); ctx.globalCompositeOperation = 'source-over'; }
  ctx.strokeStyle = rgba(c, 0.8); ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(u.x, u.y, 30, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(u.life / 18, 0, 1)); ctx.stroke();
}
function drawStun(u) {
  if (inLove(u)) { drawLove(u); return; }
  const t = clock();
  ctx.lineCap = 'round'; ctx.strokeStyle = '#ffe2a0'; ctx.lineWidth = 2.4;
  for (let i = 0; i < 4; i++) { const a = t * 4 + i * TAU / 4; rune(ctx, u.x + Math.cos(a) * u.r * 0.95, u.y - u.r * 0.9 + Math.sin(a) * 9, 6, i + 3, 0); }
  glow(u.x, u.y - u.r * 0.9, 34, '#ffe2a0', 0.45);
}
/* ---------- things of Ed ---------- */
// His car from above. It looks to the right.
function drawCar(r, L) {
  const S = v => v.map(n => n * r);
  for (const x of [-1.3, 1.15]) for (const s of [-1, 1]) { ctx.fillStyle = INK; ctx.fillRect(r * x - r * 0.32, s * r * 0.98 - r * 0.2, r * 0.64, r * 0.4); }
  shape(S([-1.95, -0.92, 1.5, -0.95, 2.0, -0.72, 2.12, 0, 2.0, 0.72, 1.5, 0.95, -1.95, 0.92, -2.08, 0.5, -2.08, -0.5]), L.accent, INK, 3.5);
  shape(S([-1.85, -0.78, 1.4, -0.82, 1.5, -0.7, -1.85, -0.66]), 'rgba(255,255,255,.4)');
  shape(S([-1.0, -0.7, 0.66, -0.74, 0.84, 0, 0.66, 0.74, -1.0, 0.7]), '#1f1c19', INK, 2); shape(S([-0.95, -0.62, -0.5, -0.62, -0.5, 0.62, -0.95, 0.62]), L.cloth);
  shape(S([0.62, -0.76, 0.88, -0.7, 1.02, 0, 0.88, 0.7, 0.62, 0.76, 0.76, 0]), 'rgba(226,232,214,.75)', INK, 1.5);
  // the flag of Scotland on the front
  ctx.fillStyle = '#2a63d8'; ctx.fillRect(r * 1.16, -r * 0.5, r * 0.66, r); line(r * 1.18, -r * 0.47, r * 1.8, r * 0.47, '#fff', 3.5); line(r * 1.18, r * 0.47, r * 1.8, -r * 0.47, '#fff', 3.5);
  for (const s of [-1, 1]) { disc(r * 1.96, s * r * 0.6, r * 0.13, '#fff7d0'); ctx.fillStyle = '#ff3b4d'; ctx.fillRect(-r * 2.06, s * r * 0.62 - r * 0.15, r * 0.12, r * 0.3); }
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; for (const s of [-1, 1]) { const g = ctx.createLinearGradient(r * 2, 0, r * 5, 0); g.addColorStop(0, 'rgba(255,240,190,.4)'); g.addColorStop(1, 'rgba(255,240,190,0)'); shape(S([2.0, s * 0.6 - 0.1, 5, s * 0.8 - 0.8, 5, s * 0.8 + 0.8, 2.0, s * 0.6 + 0.1]), g); } ctx.restore();
}
function drawHaggis(x, y, r, a) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  for (const s of [-1, 1]) shape([s * r * 1.05, 0, s * r * 1.6, -r * 0.34, s * r * 1.45, 0, s * r * 1.6, r * 0.34], '#e9c79a', INK, 2);
  oval(0, 0, r * 1.2, r * 0.86, INK); oval(0, 0, r * 1.08, r * 0.74, '#8a5230'); oval(-r * 0.2, -r * 0.22, r * 0.62, r * 0.3, '#b5764a');
  for (const [i, j] of [[-0.5, 0.2], [0.1, 0.38], [0.5, 0.05], [0.25, -0.35], [-0.1, 0.05]]) disc(r * i, r * j, r * 0.08, '#4b2a18');
  ctx.restore();
}
// The cheat code: a Highland cow with cool glasses, seen from above. The last one is a flamingo that is late.
function drawCow(f) {
  const t = f.t * 11 + f.seed, k = Math.min(1, f.t * 3, (f.life - f.t) * 3);
  ctx.save(); ctx.globalAlpha = clamp(k, 0, 1); shadow(f.x + 8, f.y + 12, f.bird ? 24 : 58, f.bird ? 16 : 32, 0.45); ctx.translate(f.x, f.y + Math.sin(t) * 3); ctx.rotate(Math.sin(t * 0.5) * 0.06); ctx.lineJoin = 'round';
  if (f.bird) {
    for (const s of [-1, 1]) line(-4, s * 6, -10 + Math.sin(t * 1.4 + s) * 16, s * 9, '#ff7fa6', 3.5);
    oval(-4, 0, 25, 16, INK); oval(-4, 0, 22, 13, '#ff8fb4'); shape([-22, -6, -42, 0, -22, 6], '#ff6b98', INK, 2); oval(-6, -6, 14, 5, '#ffc0d3', 0.2);
    ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(14, 0); ctx.quadraticCurveTo(26, -14, 38, -2); ctx.stroke(); ctx.strokeStyle = '#ff8fb4'; ctx.lineWidth = 6; ctx.stroke();
    disc(40, 0, 8, INK); disc(40, 0, 6, '#ff8fb4'); shape([45, -4, 58, 1, 45, 4], '#fff4e0', INK, 1.5); shape([54, -1, 60, 2, 53, 3], INK);
  } else {
    for (const [x, s, p] of [[30, -1, 0], [30, 1, 2.2], [-32, -1, 2.8], [-32, 1, 0.6]]) { const q = Math.sin(t + p) * 13; line(x, s * 20, x + q, s * 28, INK, 15); line(x, s * 20, x + q, s * 28, '#8f4518', 9); }
    line(-52, 0, -74, Math.sin(t) * 9, INK, 8); line(-52, 0, -74, Math.sin(t) * 9, '#b8601f', 4);
    const R = seeded(Math.floor(f.seed * 999)), hair = []; for (let i = 0; i < 30; i++) { const a = i * TAU / 30, d = i % 2 ? 1.13 : 0.95 + R() * 0.08; hair.push(Math.cos(a) * 55 * d, Math.sin(a) * 29 * d); }
    shape(hair, '#c4691f', INK, 3.5);
    for (let i = 0; i < 16; i++) { const x = -42 + R() * 78, y = -19 + R() * 38; line(x, y, x - 13, y + (R() - 0.5) * 8, i % 3 ? '#e79a45' : '#94491a', 3); }
    // horns, head, hair over the eyes, and the glasses
    for (const s of [-1, 1]) { ctx.lineCap = 'round'; for (const [c, w] of [[INK, 11], ['#f3e3c2', 6.5]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(56, s * 12); ctx.quadraticCurveTo(54, s * 40, 76, s * 45); ctx.stroke(); } }
    oval(66, 0, 25, 18, INK); oval(66, 0, 22, 15, '#d27a2a'); oval(84, 0, 9, 11, INK); oval(84, 0, 7, 9, '#f0b9a0'); for (const s of [-1, 1]) disc(87, s * 4, 1.8, '#5a2a20');
    ctx.fillStyle = INK; ctx.fillRect(69, -17, 9, 34); for (const s of [-1, 1]) { ctx.fillStyle = '#1d1a18'; ctx.fillRect(70.5, s * 8.5 - 6, 6, 12); ctx.fillStyle = '#c9a55c'; ctx.fillRect(71.5, s * 8.5 - 5, 2, 5); }
    for (let i = -3; i <= 3; i++) line(50, i * 3.4, 67 + (i % 2) * 3, i * 4.6, i % 2 ? '#f0a552' : '#e08a35', 4.5);
  }
  ctx.restore();
}
// A pink evening sun on the street, and two palm trees. Edinburgh does not have many of them.
function drawSunset(f) {
  const a = Math.min(1, f.t * 2, (f.life - f.t) * 1.2), R = 215;
  glow(f.x, f.y, 520, '#ff8a5a', 0.45 * a); ctx.save(); ctx.globalAlpha = 0.62 * a; circle(f.x, f.y, R); ctx.clip();
  const g = ctx.createLinearGradient(0, f.y - R, 0, f.y + R); g.addColorStop(0, '#ffd75e'); g.addColorStop(0.5, '#ff8a6b'); g.addColorStop(1, '#b8324a'); ctx.fillStyle = g;
  ctx.beginPath(); ctx.rect(f.x - R, f.y - R, R * 2, R); for (let i = 0; i < 7; i++) ctx.rect(f.x - R, f.y + i * R / 7 + 4 + i * 2.2 + (f.t * 12) % 4, R * 2, R / 7 - 4 - i * 2.2); ctx.fill(); ctx.restore();
}
function drawPalms(f) {
  const a = Math.min(1, f.t * 2, (f.life - f.t) * 1.2), t = clock();
  ctx.save(); ctx.globalAlpha = clamp(a, 0, 1); ctx.lineJoin = 'round';
  for (const s of [-1, 1]) {
    const x = f.x + s * 235, y = f.y + 40, z = 190 * clamp(f.t * 2.2, 0.05, 1), X = px(x, z) + s * 14, Y = py(y, z) - 74 * clamp(f.t * 2.2, 0, 1);
    shadow(x + 14, y + 10, 60, 34, 0.35); for (const [c, w] of [[INK, 19], ['#8a5a3a', 13]]) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + s * 16, (y + Y) / 2, X, Y); ctx.stroke(); }
    for (let i = 0; i < 8; i++) { const q = i * TAU / 8 + Math.sin(t * 1.6 + i) * 0.07, l = 78, ex = X + Math.cos(q) * l, ey = Y + Math.sin(q) * l * 0.72 + 10, nx = -Math.sin(q) * 13, ny = Math.cos(q) * 13, mx = lerp(X, ex, 0.5), my = lerp(Y, ey, 0.5) - 8; shape([X, Y, mx + nx, my + ny, ex, ey, mx - nx, my - ny], i % 2 ? '#3a6b4a' : '#5b9468', INK, 2.5); }
    disc(X - 5, Y + 4, 6, '#6b3d22'); disc(X + 6, Y + 5, 6, '#6b3d22');
  }
  // music notes fly out of nowhere
  ctx.font = `700 30px ${FONT}`; ctx.textAlign = 'center'; for (let i = 0; i < 6; i++) { const q = (t * 0.45 + i / 6) % 1; ctx.globalAlpha = clamp(a, 0, 1) * Math.sin(q * Math.PI); ctx.fillStyle = i % 2 ? '#fff0d2' : '#e9c46a'; ctx.fillText(i % 2 ? '♪' : '♫', f.x + Math.sin(i * 2.4 + q * 3) * 105, f.y - 30 - q * 130); }
  ctx.restore();
}
// Speech bubbles, like in a comic book.
function drawSpeech() {
  for (const f of state.fx) {
    const moo = f.type === 'cow' && f.moo && f.t > 2 + f.seed * 0.1 && f.t < 3.3 + f.seed * 0.1;
    if ((f.type !== 'say' || f.t < 0) && !moo) continue;
    if (!moo && f.h && f.h.hidden && f.h.team === DUSK && state.player) continue;
    if (!moo && state.fx.some(o => o.type === 'say' && o.h === f.h && o.t >= 0 && o.t < f.t)) continue;          // only the newest words of a hero
    const age = moo ? f.t - 2 - f.seed * 0.1 : f.t, left = moo ? 1.3 - age : f.life - f.t, k = clamp(Math.min(age * 9, left * 6), 0, 1), text = moo ? 'Moo!' : f.text, y = f.y - (moo ? 52 : (f.h ? f.h.r : 28) + (f.h && f.h.buffs && starsOf(f.h) ? 106 : 86));
    ctx.save(); ctx.translate(f.x, y); ctx.scale(k, k); ctx.font = `600 19px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width / 2 + 15, h = 18;
    ctx.beginPath(); ctx.moveTo(-w + 8, -h); ctx.lineTo(w - 8, -h); ctx.quadraticCurveTo(w, -h, w, -h + 8); ctx.lineTo(w, h - 8); ctx.quadraticCurveTo(w, h, w - 8, h); ctx.lineTo(13, h); ctx.lineTo(0, h + 13); ctx.lineTo(-5, h); ctx.lineTo(-w + 8, h); ctx.quadraticCurveTo(-w, h, -w, h - 8); ctx.lineTo(-w, -h + 8); ctx.quadraticCurveTo(-w, -h, -w + 8, -h); ctx.closePath();
    ctx.fillStyle = '#f1e6cc'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = '#1d1611'; ctx.fillText(text, 0, 1); ctx.restore();
  }
}

// His new book. It is very thick.
function drawBook(x, y, R, a, cover) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.lineJoin = 'round'; shape([-R * 1.05, -R * 0.8, R * 1.05, -R * 0.8, R * 1.05, R * 0.8, -R * 1.05, R * 0.8], cover, INK, 2); shape([-R * 0.8, -R * 0.62, R * 0.98, -R * 0.62, R * 0.98, -R * 0.44, -R * 0.8, -R * 0.44], '#efe6d0');
  line(-R * 0.78, -R * 0.7, -R * 0.78, R * 0.7, '#e9c46a', Math.max(1.2, R * 0.12)); line(-R * 0.35, R * 0.02, R * 0.65, R * 0.02, '#e9c46a', Math.max(1, R * 0.13)); line(-R * 0.2, R * 0.34, R * 0.5, R * 0.34, '#e9c46a', Math.max(1, R * 0.08)); ctx.restore();
}

/* ---------- things of Ilya ---------- */
function drawHeart(x, y, s, color, edge) {
  ctx.beginPath(); ctx.moveTo(x, y + s); ctx.bezierCurveTo(x - s * 1.5, y - s * 0.05, x - s * 1.05, y - s * 1.1, x - s * 0.5, y - s * 0.95); ctx.quadraticCurveTo(x - s * 0.08, y - s * 0.85, x, y - s * 0.4); ctx.quadraticCurveTo(x + s * 0.08, y - s * 0.85, x + s * 0.5, y - s * 0.95); ctx.bezierCurveTo(x + s * 1.05, y - s * 1.1, x + s * 1.5, y - s * 0.05, x, y + s); ctx.closePath();
  ctx.fillStyle = color; ctx.fill(); if (edge) { ctx.strokeStyle = INK; ctx.lineWidth = edge; ctx.stroke(); }
}
function drawRose(x, y, a, r) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); line(-r * 3, 0, 0, 0, INK, 6); line(-r * 3, 0, 0, 0, '#2f9a5a', 3); shape([-r * 1.8, 0, -r * 2.1, -r * 0.8, -r * 1.2, -r * 0.35], '#3fbf72', INK, 1.5); shape([-r * 2.2, 0, -r * 2.5, r * 0.8, -r * 1.6, r * 0.35], '#3fbf72', INK, 1.5);
  disc(0, 0, r + 2, INK); disc(0, 0, r, '#c41f3f'); disc(r * 0.12, -r * 0.1, r * 0.72, '#ff4d67'); ctx.strokeStyle = '#8f1230'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0.4, 4.6); ctx.stroke(); ctx.restore();
}
// In love: hearts fly up where other stunned units have yellow flashes.
function drawLove(u) {
  const t = clock();
  glow(u.x, u.y, u.r * 2.4, '#ff5f82', 0.5);
  for (let i = 0; i < 4; i++) { const q = (t * 0.9 + i / 4) % 1; ctx.globalAlpha = Math.sin(q * Math.PI); drawHeart(u.x + Math.sin(i * 2.3 + q * 4) * u.r * 0.9, u.y - u.r * 0.5 - q * 48, 8 + (i % 2) * 3, i % 2 ? '#ff8fa4' : '#ff4d67', 2); }
  ctx.globalAlpha = 1;
}
// The Hammer of Love: a big party hammer with a heart. The middle of its head is at 0, 0, the handle goes down. R: half of the head's length
function drawHammer(R) {
  const lw = Math.max(1.6, R * 0.05), box = (x, y, w, h, c, q) => { ctx.beginPath(); ctx.roundRect(x * R, y * R, w * R, h * R, q * R); ctx.fillStyle = c; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke(); };
  ctx.lineJoin = 'round';
  box(-0.13, 0.4, 0.26, 1.75, '#a8703f', 0.06); box(-0.17, 1.62, 0.34, 0.56, '#7a2740', 0.08); ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(-R * 0.07, R * 0.6, R * 0.05, R * 0.95);
  box(-0.86, -0.52, 1.72, 1.04, '#ff4d67', 0.1); ctx.fillStyle = 'rgba(90,0,40,.28)'; ctx.fillRect(-R * 0.84, R * 0.16, R * 1.68, R * 0.33); ctx.fillStyle = 'rgba(255,255,255,.4)'; ctx.fillRect(-R * 0.7, -R * 0.42, R * 1.4, R * 0.1);
  for (const s of [-1, 1]) box(s < 0 ? -1.04 : 0.78, -0.62, 0.26, 1.24, '#ffc94a', 0.07);
  drawHeart(0, R * 0.03, R * 0.36, '#fff4f6', lw);
}
// A woman from his fan club. She runs to the place, jumps, and takes photos.
function drawFan(f) {
  if (f.t < 0) return;
  const come = clamp(f.t / 0.5, 0, 1), k = Math.min(1, f.t * 5, (f.life - f.t) * 3), far = (1 - come) * 240, jump = come < 1 ? 0 : Math.abs(Math.sin(f.t * 7 + f.seed)) * 13, x = f.x + Math.cos(f.a) * far, y = f.y + Math.sin(f.a) * far;
  const hair = ['#e8cc86', '#2a1a16', '#a8482a', '#6b3f24', '#c98a5a', '#dcd8cf', '#26211e', '#8a5a34', '#4a2a1c'][f.look % 9], dress = ['#7a3040', '#c9813d', '#3a7a6a', '#d8b24a', '#4a5f80', '#7a5a78', '#b04a5a', '#5d8a56', '#cfc3aa'][f.look % 9], skin = ['#f3cdb4', '#8d5a3e', '#f0c0a0', '#c98f68', '#f6d8c4'][f.look % 5];
  ctx.save(); ctx.globalAlpha = clamp(k, 0, 1); shadow(x + 4, y + 7, 17, 13, 0.4); ctx.translate(x, y - jump); ctx.rotate(f.a + Math.PI); ctx.scale(1 + jump / 90, 1 + jump / 90);
  const wave = Math.sin(f.t * 15 + f.seed) * 5;
  for (const s of [-1, 1]) { line(0, s * 13, 19, s * 13 + wave * s, INK, 9); line(0, s * 13, 19, s * 13 + wave * s, skin, 5); }
  oval(-2, 0, 11, 17, INK); oval(-2, 0, 9, 14.5, dress); oval(-9, 0, 14, 11, INK); oval(-9, 0, 12, 9, hair); disc(2, 0, 11, INK); disc(3, 0, 8.5, skin); ctx.fillStyle = hair; ctx.beginPath(); ctx.arc(1, 0, 9.5, 0.8, TAU - 0.8); ctx.fill();
  if (f.look % 2 === 0) { ctx.fillStyle = INK; ctx.fillRect(18, 7 + wave, 8, 13); ctx.fillStyle = '#f1ebdd'; ctx.fillRect(19.5, 8.5 + wave, 3, 10); } else drawHeart(26, 0, 7, '#ff4d67', 2);
  ctx.restore();
  if (come >= 1 && f.look % 2 === 0 && settings.flashes && !reducedMotion && Math.sin(f.t * 5 + f.seed * 3) > 0.94) glow(x - Math.cos(f.a) * 22, y - Math.sin(f.a) * 22 - jump, 46, '#ffffff', 0.9);
}
// After the landing the hammer jumps a little, stays for a moment, and goes back to the sky.
function drawHammerFx(f) {
  const q = clamp((f.t - 0.8) / (f.life - 0.8), 0, 1), z = q * q * 620, squash = f.t < 0.28 ? 1 - Math.sin(f.t / 0.28 * Math.PI) * 0.2 : 1;
  shadow(f.x + 8, f.y + f.r * 0.5, f.r * (1.05 - q * 0.5), f.r * (0.5 - q * 0.25), 0.45 * (1 - q));
  ctx.save(); ctx.globalAlpha = clamp((1 - q) * 3, 0, 1); ctx.translate(px(f.x, z), py(f.y, z)); ctx.rotate(-0.42 - q * 0.8); ctx.scale(2 - squash, squash); drawHammer(f.r); ctx.restore();
}

// A passenger plane from above. It looks to the right. s: half of its length. flat: only one color, for the shadow.
function planeShape(s, body, trim, flat) {
  const wing = k => [s * 0.34, k * s * 0.08, -s * 0.16, k * s * 0.86, -s * 0.33, k * s * 0.86, -s * 0.12, k * s * 0.08], tail = k => [-s * 0.7, k * s * 0.05, -s * 0.92, k * s * 0.33, -s * 1.03, k * s * 0.33, -s * 0.94, k * s * 0.03];
  for (const k of [-1, 1]) {
    if (!flat) for (const [x, y] of [[0.16, 0.32], [0, 0.58]]) { ctx.fillStyle = INK; ctx.fillRect(s * (x - 0.03), k * s * y - s * 0.055, s * 0.26, s * 0.11); ctx.fillStyle = '#b9ad95'; ctx.fillRect(s * x, k * s * y - s * 0.035, s * 0.2, s * 0.07); oval(s * (x + 0.25), k * s * y, s * 0.022, s * 0.13, 'rgba(240,232,212,.45)'); line(s * (x + 0.25), k * s * y - s * 0.12 * Math.sin(clock() * 40), s * (x + 0.25), k * s * y + s * 0.12 * Math.sin(clock() * 40), INK, s * 0.02); }
    shape(wing(k), flat || mix(body, '#7b7067', k > 0 ? 0.34 : 0.16), flat ? null : INK, 3); shape(tail(k), flat || trim, flat ? null : INK, 2.5);
    if (!flat) shape([-s * 0.05, k * s * 0.7, -s * 0.16, k * s * 0.86, -s * 0.33, k * s * 0.86, -s * 0.27, k * s * 0.7], trim);
  }
  ctx.beginPath(); ctx.moveTo(s, 0); ctx.quadraticCurveTo(s * 0.95, -s * 0.105, s * 0.68, -s * 0.11); ctx.lineTo(-s * 0.55, -s * 0.11); ctx.quadraticCurveTo(-s * 0.9, -s * 0.07, -s * 1.04, 0); ctx.quadraticCurveTo(-s * 0.9, s * 0.07, -s * 0.55, s * 0.11); ctx.lineTo(s * 0.68, s * 0.11); ctx.quadraticCurveTo(s * 0.95, s * 0.105, s, 0); ctx.closePath();
  ctx.fillStyle = flat || body; ctx.fill();
  if (flat) return;
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();
  shape([-s * 0.5, -s * 0.022, -s * 0.98, -s * 0.03, -s * 0.98, s * 0.03, -s * 0.5, s * 0.022], trim, INK, 1.5);
  shape([s * 0.86, -s * 0.05, s * 0.76, -s * 0.08, s * 0.74, 0, s * 0.76, s * 0.08, s * 0.86, s * 0.05, s * 0.89, 0], '#1e1813');
}
// How high Efim is over the street.
function flightHeight(u) { const b = u.buffs.find(o => o.id === 'flight'); return b ? Math.sin(clamp(1 - b.t / b.dur, 0, 1) * Math.PI) * 130 : 0; }
// The big plane is higher than the houses, so it is drawn after them. Its shadow is drawn with the other shots.
const JET_Z = 270;
function drawJets() {
  for (const p of state.projectiles) {
    if (p.style !== 'jet') continue;
    const s = p.radius * 1.35, x = px(p.x, JET_Z), y = py(p.y, JET_Z), k = up(JET_Z), at = (f, w) => [x + (p.dx * f - p.dy * w) * s * k, y + (p.dy * f + p.dx * w) * s * k];
    ctx.globalCompositeOperation = 'lighter';
    for (const w of [-0.58, -0.32, 0.32, 0.58]) { const a = at(0, w), b = at(-2.6, w), g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, rgba(p.color, 0.6)); g.addColorStop(1, rgba(p.color, 0)); ctx.lineCap = 'round'; ctx.strokeStyle = g; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.atan2(p.dy, p.dx)); ctx.scale(k, k); ctx.lineJoin = 'round';
    planeShape(s, '#cfc6b2', mix(p.color, '#4a1a14', 0.3));
    ctx.font = `800 ${Math.round(s * 0.13)}px ${FONT_BIG}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#1d1611'; ctx.fillText('EFIM AIR', s * 0.13, s * 0.008);
    ctx.restore();
    for (const w of [-0.58, -0.32, 0.32, 0.58]) { const [X, Y] = at(-0.02, w); glow(X, Y, 34, p.color, 0.9); }
    if (Math.sin(clock() * 18) > 0) for (const w of [-0.86, 0.86]) { const [X, Y] = at(-0.24, w); glow(X, Y, 46, w < 0 ? '#ff3b3b' : '#8cf0b4', 1); }
  }
}

/* ---------- heroes ---------- */
// Draws a hero that looks to the right, with the middle at 0, 0. o: walk, moving, swing, cast, flash, time, air (Efim flies)
function heroFigure(id, L, r, o) {
  const time = o.time, step = o.moving ? Math.sin(o.walk * 0.085) : 0, breath = Math.sin(time * 2.2) * 0.02, cloth = o.flash ? '#fff' : L.cloth, armor = o.flash ? '#fff' : L.armor;
  const hit = o.swing > 0 ? Math.sin(o.swing / 0.18 * Math.PI) : 0, sway = step * 0.08;
  const skin = o.skin, acc = L.accent;
  if (o.car) drawCar(r, L);
  else for (const s of [-1, 1]) { oval(step * s * r * 0.42, s * r * 0.36, r * 0.34, r * 0.19, INK); oval(step * s * r * 0.42 + r * 0.04, s * r * 0.36, r * 0.24, r * 0.12, '#413a33'); }
  // coat or cape behind the body
  const w1 = Math.sin(time * 5 + (o.moving ? o.walk * 0.05 : 0)) * r * (o.moving ? 0.16 : 0.05), long = id === 'guard' ? 0.75 : id === 'tech' ? 0.8 : id === 'archer' ? 0.95 : id === 'pilot' || id === 'charmer' ? 0.6 : id === 'dev' ? 0.78 : 1.25, tail = o.moving ? 1.15 : 1;
  ctx.beginPath(); ctx.moveTo(r * 0.1, -r * 0.72); ctx.quadraticCurveTo(-r * 0.6, -r * 0.8, -r * long * tail, -r * 0.5 + w1); ctx.lineTo(-r * long * tail * 0.9, w1 * 0.4); ctx.lineTo(-r * long * tail, r * 0.5 + w1); ctx.quadraticCurveTo(-r * 0.6, r * 0.8, r * 0.1, r * 0.72); ctx.closePath();
  ctx.fillStyle = id === 'charmer' && !o.flash ? mix(L.armor, '#4a4038', 0.3) : cloth; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.stroke();
  if (id === 'dev') { ctx.save(); ctx.clip(); for (let i = -4; i <= 4; i++) line(-r * 1.1, i * r * 0.2, 0, i * r * 0.2, i % 2 ? 'rgba(20,60,50,.75)' : 'rgba(255,225,150,.6)', i % 2 ? 4 : 1.4); for (let i = 1; i < 6; i++) line(-r * i * 0.17, -r, -r * i * 0.17, r, i % 2 ? 'rgba(20,60,50,.6)' : 'rgba(255,225,150,.6)', i % 2 ? 4 : 1.4); ctx.restore(); }          // a kilt, of course
  ctx.strokeStyle = rgba(acc, 0.9); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.moveTo(-r * long * tail, -r * 0.5 + w1); ctx.lineTo(-r * long * tail * 0.9, w1 * 0.4); ctx.lineTo(-r * long * tail, r * 0.5 + w1); ctx.stroke();
  ctx.save(); ctx.rotate(sway);
  const big = id === 'guard' ? 1.16 : id === 'tech' ? 1.06 : id === 'pilot' ? 1.12 : 0.96;
  if (id === 'pilot' && o.air) {              // canvas wings and a rocket on the back
    for (const s of [-1, 1]) { shape([r * 0.42, s * r * 0.5, -r * 0.3, s * r * 2.35, -r * 0.72, s * r * 2.35, -r * 0.42, s * r * 0.5], '#d8c49a', INK, 5); for (const q of [0.35, 0.65, 0.95]) line(lerp(r * 0.42, -r * 0.3, q) , s * r * lerp(0.5, 2.35, q), lerp(-r * 0.42, -r * 0.72, q), s * r * lerp(0.5, 2.35, q), '#7a5a36', 2.6); const f = r * (1.5 + 0.35 * Math.sin(time * 50 + s)); shape([-r * 0.5, s * r * 0.36, -f, s * r * 0.24, -r * 0.5, s * r * 0.1], '#ffd27a', acc, 2); }
  }
  const arm = (s, hx, hy, w) => { line(r * 0.02, s * r * 0.72 * big, r * hx * 0.55, s * r * (hy + 0.72) * 0.55, INK, w + 4); line(r * hx * 0.55, s * r * (hy + 0.72) * 0.55, r * hx, s * r * hy, INK, w + 4); line(r * 0.02, s * r * 0.72 * big, r * hx * 0.55, s * r * (hy + 0.72) * 0.55, armor, w); line(r * hx * 0.55, s * r * (hy + 0.72) * 0.55, r * hx, s * r * hy, id === 'medic' ? '#f3f7f5' : mix(L.armor, '#ffffff', 0.12), w * 0.85); disc(r * hx, s * r * hy, w * 0.52, id === 'guard' || id === 'tech' ? '#564c43' : skin); };

  // things behind the body and weapons in the hands
  if (id === 'archer') {
    const pull = clamp(1 - hit, 0, 1) * 0.18; arm(-1, 0.98, 0.1, 7); arm(1, 0.5 - pull * 0.4, 0.34, 7);
    ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(r * 0.32, 0, r * 0.98, -1.12, 1.12); ctx.stroke(); ctx.strokeStyle = '#7c7067'; ctx.lineWidth = 4; ctx.stroke(); ctx.strokeStyle = acc; ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(r * 0.32, 0, r * 1.02, -0.9, 0.9); ctx.stroke();
    const sx = r * 0.32 + r * 0.98 * Math.cos(1.12), sy = r * 0.98 * Math.sin(1.12), mx = r * (0.55 - pull); ctx.strokeStyle = L.visor; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx, -sy); ctx.lineTo(mx, 0); ctx.lineTo(sx, sy); ctx.stroke();
    if (hit < 0.4) line(mx, 0, r * 1.45, 0, L.visor, 2.2);
  } else if (id === 'guard') {
    arm(-1, 0.86, 0.42, 9); arm(1, 0.95 + hit * 0.45, 0.62 - hit * 0.3, 9);
    line(r * (0.95 + hit * 0.45), r * (0.62 - hit * 0.3), r * (1.6 + hit * 0.4), r * (0.5 - hit * 0.6), INK, 7); line(r * (1.05 + hit * 0.45), r * (0.6 - hit * 0.3), r * (1.58 + hit * 0.4), r * (0.5 - hit * 0.6), acc, 3.5);
  } else if (id === 'mage') { const up1 = o.cast ? 0.25 : 0; arm(-1, 0.7 + up1, 0.48 + up1, 7); arm(1, 0.7 + up1, 0.48 + up1, 7); }
  else if (id === 'blade') {
    const cut = hit * 1.5, side = o.flip || 1; arm(-1, 0.6 + (side < 0 ? hit * 0.35 : 0), 0.62, 6.5); arm(1, 0.6 + (side > 0 ? hit * 0.35 : 0), 0.62, 6.5);
    for (const s of [-1, 1]) { ctx.save(); ctx.translate(r * (0.6 + (side === s ? hit * 0.35 : 0)), s * r * 0.62); ctx.rotate(s * (0.42 - (side === s ? cut : 0))); shape([0, -2.5, r * 1.35, -1.5, r * 1.52, 0, r * 1.35, 2.5, 0, 2.5], '#f5f1e7', INK, 1.5); line(r * 0.2, 0, r * 1.4, 0, acc, 1.8); ctx.fillStyle = INK; ctx.fillRect(-r * 0.24, -3, r * 0.3, 6); ctx.restore(); }
  } else if (id === 'medic') { arm(1, 0.92 - hit * 0.12, 0.26, 7); arm(-1, 0.72, 0.2, 7); shape([r * 0.8, r * 0.08, r * 1.42 - hit * 4, r * 0.1, r * 1.42 - hit * 4, r * 0.3, r * 1.05, r * 0.34, r * 0.98, r * 0.5, r * 0.84, r * 0.46], '#eef5f1', INK, 2); ctx.fillStyle = acc; ctx.fillRect(r * 1.0, r * 0.15, r * 0.36, 3.5); }
  else if (id === 'tech') {
    arm(-1, 0.8, 0.12, 8); arm(1, 0.7 - hit * 0.1, 0.44, 8); shape([r * 0.4, r * 0.14, r * 1.32 - hit * 5, r * 0.14, r * 1.32 - hit * 5, r * 0.42, r * 0.4, r * 0.46], '#8a5a34', INK, 2.5); for (let i = 0; i < 3; i++) { ctx.fillStyle = i % 2 ? '#5e3a1e' : '#d8894a'; ctx.fillRect(r * (0.62 + i * 0.2), r * 0.18, r * 0.11, r * 0.2); }
    shape([-r * 0.95, -r * 0.42, -r * 0.35, -r * 0.5, -r * 0.35, r * 0.5, -r * 0.95, r * 0.42], '#39332a', INK, 2.5); disc(-r * 0.66, -r * 0.2, r * 0.15, acc); disc(-r * 0.66, r * 0.2, r * 0.15, '#d8894a'); line(-r * 0.8, r * 0.36, -r * 1.25, r * 0.62 + w1, '#aba497', 1.8); disc(-r * 1.25, r * 0.62 + w1, 2.8, '#d9cba6');
  } else if (id === 'charmer') {           // the hammer on his back shows his hearts. He fights with a rose
    ctx.save(); ctx.translate(-r * 0.74, -r * 0.62); ctx.rotate(-0.62); ctx.scale(0.5, 0.5); drawHammer(r); ctx.restore();
    if (o.love >= 5) glow(-r * 0.74, -r * 0.62, r * 1.5, '#ff4d67', 0.7);
    for (let i = 0; i < (o.love || 0); i++) { const q = Math.PI + (i - (o.love - 1) / 2) * 0.36; drawHeart(Math.cos(q) * r * 1.5, Math.sin(q) * r * 1.5, r * 0.15 * (1 + Math.sin(time * 6 + i) * 0.12), '#ff4d67', 1.6); }
    arm(-1, 0.6, 0.62, 7.5); arm(1, 0.8 + hit * 0.45, 0.4 - hit * 0.22, 7.5);
    drawRose(r * (1.28 + hit * 0.5), r * (0.32 - hit * 0.22), -0.25 - hit * 0.5, r * 0.2);
  }
  else if (id === 'dev') {
    arm(-1, 0.68, 0.46, 7); arm(1, 0.66 + hit * 0.55, 0.42 - hit * 0.2, 7);
    ctx.fillStyle = INK; ctx.fillRect(r * 0.6, -r * 0.66, r * 0.42, r * 0.32); ctx.fillStyle = '#efe6d0'; ctx.fillRect(r * 0.65, -r * 0.61, r * 0.32, r * 0.22); oval(r * 0.81, -r * 0.5, r * 0.11, r * 0.085, '#3a2114');       // a cup of coffee
    const dx = r * (0.86 + hit * 0.55), dy = r * (0.42 - hit * 0.2); drawBook(dx, dy, r * 0.27, 0.5 + hit, L.cloth);        // his new book
  }
  else if (id === 'pilot') {                  // a flare gun in the right hand
    arm(-1, 0.72, 0.5, 9); arm(1, 0.95 - hit * 0.14, 0.34, 9);
    shape([r * 0.84 - hit * 4, r * 0.22, r * 1.46 - hit * 5, r * 0.2, r * 1.46 - hit * 5, r * 0.46, r * 0.84 - hit * 4, r * 0.46], '#413a33', INK, 2.5); ctx.fillStyle = '#ffb14a'; ctx.fillRect(r * 1.26 - hit * 5, r * 0.2, r * 0.14, r * 0.26);
  }
  // body and shoulders
  oval(-r * 0.04, 0, r * (0.46 + breath), r * 0.82 * big, INK); oval(-r * 0.04, 0, r * (0.4 + breath), r * 0.76 * big, armor);
  ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.beginPath(); ctx.ellipse(r * 0.08, -r * 0.12, r * 0.2, r * 0.6 * big, 0, 0, TAU); ctx.fill();
  for (const s of [-1, 1]) { const q = id === 'guard' ? 0.34 : id === 'tech' ? 0.29 : 0.25; disc(0, s * r * 0.74 * big, r * (q + 0.07), INK); disc(0, s * r * 0.74 * big, r * q, id === 'medic' ? '#ffffff' : mix(L.armor, '#bdb29f', 0.24)); ctx.strokeStyle = acc; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, s * r * 0.74 * big, r * (q - 0.05), s > 0 ? 0.3 : -2.4, s > 0 ? 2.4 : -0.3); ctx.stroke(); }
  if (id === 'pilot') {                       // the light stripe of the jacket
    shape([-r * 0.34, -r * 0.5, -r * 0.1, -r * 0.72, r * 0.14, -r * 0.72, r * 0.14, r * 0.72, -r * 0.1, r * 0.72, -r * 0.34, r * 0.5], cloth, INK, 2.4);
    for (const s of [-1, 1]) line(-r * 0.02, s * r * 0.42, -r * 0.02, s * r * 0.62, '#c9a55c', 3.4);
  } else line(-r * 0.36, -r * 0.34, -r * 0.36, r * 0.34, acc, 2.4);
  if (id === 'medic') { ctx.fillStyle = '#1f8a63'; ctx.fillRect(-r * 0.66, -r * 0.07, r * 0.36, r * 0.14); ctx.fillRect(-r * 0.55, -r * 0.18, r * 0.14, r * 0.36); }
  if (id === 'archer') { ctx.save(); ctx.translate(-r * 0.32, r * 0.16); ctx.rotate(0.5); ctx.fillStyle = INK; ctx.fillRect(-r * 0.5, -r * 0.17, r * 0.72, r * 0.34); ctx.fillStyle = '#4a2f3c'; ctx.fillRect(-r * 0.45, -r * 0.12, r * 0.62, r * 0.24); for (const k of [-0.08, 0, 0.08]) line(-r * 0.5, r * k, -r * 0.72, r * k * 1.6, acc, 2.4); ctx.restore(); }
  if (id === 'dev') { oval(-r * 0.3, 0, r * 0.3, r * 0.46, INK); oval(-r * 0.3, 0, r * 0.24, r * 0.4, mix(L.armor, '#bdb29f', 0.2)); oval(-r * 0.22, 0, r * 0.15, r * 0.3, cloth); for (const s of [-1, 1]) line(r * 0.12, s * r * 0.1, r * 0.4, s * r * 0.24, '#efe6d0', 3); }          // the scarf and the collar
  if (id === 'charmer') {                     // the black shirt, the wide collar, the bow tie and the strap
    oval(r * 0.2, 0, r * 0.17, r * 0.3, cloth); line(-r * 0.36, -r * 0.6, r * 0.16, r * 0.62, INK, 7); line(-r * 0.36, -r * 0.6, r * 0.16, r * 0.62, '#34302d', 3.6);
    oval(-r * 0.3, 0, r * 0.3, r * 0.48, INK); oval(-r * 0.3, 0, r * 0.25, r * 0.42, o.flash ? '#fff' : mix(L.armor, '#ffffff', 0.2)); oval(-r * 0.24, 0, r * 0.15, r * 0.3, mix(L.armor, '#2a2430', 0.45)); for (const s of [-1, 1]) shape([r * 0.4, 0, r * 0.52, s * r * 0.17, r * 0.34, s * r * 0.17], acc, INK, 1.4);
  }
  // head
  const hx = r * 0.1, hr = r * 0.36;
  disc(hx, 0, hr + 2.5, INK);
  if (id === 'blade') {
    disc(hx, 0, hr, o.flash ? '#fff' : L.armor); shape([hx + hr * 0.5, -hr * 0.9, hx + hr * 1.05, 0, hx + hr * 0.5, hr * 0.9, hx - hr * 1.3, 0], o.flash ? '#fff' : mix(L.armor, '#b8aa92', 0.18)); disc(hx + hr * 0.3, 0, hr * 0.62, '#100d0b');
    ctx.strokeStyle = cloth; ctx.lineWidth = 6; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-r * 0.25, 0); ctx.quadraticCurveTo(-r * 0.8, w1 * 2, -r * 1.4, w1 * 3.4 + 3); ctx.stroke(); ctx.strokeStyle = acc; ctx.lineWidth = 1.6; ctx.stroke(); hat(hx - hr * 0.1, 0, hr * 1.34, o.flash ? '#fff' : '#1b1816', cloth, 2);
  } else {
    disc(hx, 0, hr, skin);
    ctx.fillStyle = o.flash ? '#fff' : L.hair; ctx.beginPath(); ctx.arc(hx, 0, hr * 1.05, 0.85, TAU - 0.85); ctx.quadraticCurveTo(hx + hr * 0.25, 0, hx + hr * 0.7, hr * 0.8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hx - hr * 0.1, 0, hr * 0.7, 2.2, 3.9); ctx.stroke();
    if (id === 'archer') { ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(hx - hr, 0); ctx.quadraticCurveTo(-r * 0.65, w1, -r * 1.05, w1 * 2.4); ctx.stroke(); ctx.strokeStyle = L.hair; ctx.lineWidth = 5.5; ctx.stroke(); }
    if (id === 'pilot') { ctx.strokeStyle = o.flash ? '#fff' : mix(L.hair, '#ffffff', 0.2); ctx.lineWidth = 2.6; ctx.lineCap = 'round'; for (const k of [-0.42, -0.1, 0.22]) { ctx.beginPath(); ctx.moveTo(hx - hr * 0.62, hr * (k + 0.16)); ctx.quadraticCurveTo(hx - hr * 0.1, hr * k, hx + hr * 0.34, hr * (k + 0.1)); ctx.stroke(); } }
    if (id === 'guard') { const c = o.flash ? '#fff' : mix(L.armor, '#bdb29f', 0.12); shape([hx + hr * 0.55, -hr * 0.85, hx + hr * 1.32, -hr * 0.5, hx + hr * 1.42, 0, hx + hr * 1.32, hr * 0.5, hx + hr * 0.55, hr * 0.85], '#15110e', INK, 2); disc(hx - hr * 0.1, 0, hr * 1.16, INK); disc(hx - hr * 0.1, 0, hr * 1.06, c); ctx.strokeStyle = acc; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(hx - hr * 0.1, 0, hr * 0.92, -1.1, 1.1); ctx.stroke(); disc(hx + hr * 0.6, 0, hr * 0.2, acc); }          // the cap of a doorman
    if (id === 'tech') { ctx.strokeStyle = '#5a4a24'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(hx, 0, hr * 0.96, -1.5, 1.5); ctx.stroke(); }
    if (id === 'medic') { disc(hx - hr * 0.95, 0, hr * 0.46, INK); disc(hx - hr * 0.95, 0, hr * 0.36, L.hair); shape([hx - hr * 0.1, -hr * 0.8, hx + hr * 0.5, -hr * 0.62, hx + hr * 0.5, hr * 0.62, hx - hr * 0.1, hr * 0.8], '#fbf6ea', INK, 2); ctx.fillStyle = '#2c7a56'; ctx.fillRect(hx + hr * 0.12, -hr * 0.3, hr * 0.16, hr * 0.6); ctx.fillRect(hx - hr * 0.02, -hr * 0.09, hr * 0.44, hr * 0.18); }      // the cap of a nurse
    if (id === 'mage') { ctx.strokeStyle = INK; ctx.lineWidth = hr * 0.62; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.arc(hx - hr * 0.05, 0, hr * 0.8, -1.25, 1.25); ctx.stroke(); ctx.strokeStyle = o.flash ? '#fff' : cloth; ctx.lineWidth = hr * 0.42; ctx.stroke(); disc(hx + hr * 0.72, 0, hr * 0.24, INK); disc(hx + hr * 0.72, 0, hr * 0.17, acc); }      // a band with a stone
    if (id === 'pilot') for (const s of [-1, 1]) { disc(hx + hr * 0.42, s * hr * 0.4, hr * 0.36, INK); disc(hx + hr * 0.42, s * hr * 0.4, hr * 0.26, L.visor); }      // flying glasses
    if (id === 'archer') hat(hx - hr * 0.1, 0, hr * 1.3, o.flash ? '#fff' : L.armor, acc, 2);
  }
  if (id === 'charmer') {      // messy hair
    ctx.fillStyle = o.flash ? '#fff' : L.hair; for (let i = 0; i < 9; i++) { const a = 1.0 + i * (TAU - 2) / 8, q = i % 2 ? 1.17 : 1.1; ctx.beginPath(); ctx.moveTo(hx + Math.cos(a - 0.3) * hr, Math.sin(a - 0.3) * hr); ctx.lineTo(hx + Math.cos(a + 0.12) * hr * q, Math.sin(a + 0.12) * hr * q); ctx.lineTo(hx + Math.cos(a + 0.34) * hr, Math.sin(a + 0.34) * hr); ctx.fill(); }
    ctx.strokeStyle = o.flash ? '#fff' : mix(L.hair, '#ffffff', 0.25); ctx.lineWidth = hr * 0.14; ctx.lineCap = 'round'; for (const k of [-0.46, -0.08, 0.3]) { ctx.beginPath(); ctx.moveTo(hx - hr * 0.66, hr * (k + 0.2)); ctx.quadraticCurveTo(hx - hr * 0.1, hr * (k - 0.06), hx + hr * 0.4, hr * (k + 0.14)); ctx.stroke(); }
    ctx.restore(); return;
  }
  if (id === 'dev') {          // wild hair and black glasses
    ctx.fillStyle = o.flash ? '#fff' : L.hair; for (let i = 0; i < 6; i++) { const a = -1.15 + i * 0.46, q = i % 2 ? 0.86 : 1.02; ctx.beginPath(); ctx.moveTo(hx - hr * 0.3, -hr * 0.5 + i * hr * 0.2); ctx.lineTo(hx + Math.cos(a) * hr * q * 0.72, Math.sin(a) * hr * q); ctx.lineTo(hx - hr * 0.2, -hr * 0.3 + i * hr * 0.24); ctx.fill(); }
    for (const s of [-1, 1]) { ctx.fillStyle = '#12100e'; ctx.fillRect(hx + hr * 0.52, s * hr * 0.46 - hr * 0.4, hr * 0.56, hr * 0.8); ctx.fillStyle = L.visor; ctx.fillRect(hx + hr * 0.66, s * hr * 0.46 - hr * 0.24, hr * 0.3, hr * 0.48); }
    ctx.restore(); return;
  }
  if (id === 'tech') for (const s of [-1, 1]) { disc(hx + hr * 0.62, s * hr * 0.42, hr * 0.38, INK); disc(hx + hr * 0.62, s * hr * 0.42, hr * 0.3, '#b08d4e'); disc(hx + hr * 0.66, s * hr * 0.42, hr * 0.2, L.visor); }
  ctx.restore();
  // things in front
  if (id === 'guard') {
    ctx.strokeStyle = INK; ctx.lineWidth = 11; ctx.lineCap = 'butt'; ctx.beginPath(); ctx.arc(-r * 0.05, -r * 0.1, r * 1.22, -0.92, 0.6); ctx.stroke(); ctx.strokeStyle = '#6d5f4a'; ctx.lineWidth = 7; ctx.stroke();
    ctx.strokeStyle = '#f9f6f0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(-r * 0.05, -r * 0.1, r * 1.28, -0.9, 0.58); ctx.stroke(); ctx.strokeStyle = acc; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(-r * 0.05, -r * 0.1, r * 1.22, -0.26, -0.06); ctx.stroke();
  }
}
function drawHero(h) {
  if (!h.alive) return;
  const t = TEAM[h.team], r = h.r, time = clock(), me = h === state.player, enemyView = h.team === DUSK && state.player;
  if (h.hidden && enemyView) return;
  const cloak = h.buffs.some(b => b.stealth), see = h.hidden || cloak ? 0.4 : 1;
  // colored ring on the ground: who is who
  ctx.save(); ctx.globalAlpha = see;
  ctx.fillStyle = rgba(t.main, 0.13); circle(h.x, h.y, r + 15); ctx.fill();
  ctx.strokeStyle = me ? '#ffffff' : t.main; ctx.lineWidth = me ? 3 : 2.5; ctx.setLineDash(me ? [20, 9] : []); ctx.lineDashOffset = -time * 26; circle(h.x, h.y, r + 15); ctx.stroke(); ctx.setLineDash([]);
  shape([h.x + Math.cos(h.facing) * (r + 27), h.y + Math.sin(h.facing) * (r + 27), h.x + Math.cos(h.facing + 0.2) * (r + 17), h.y + Math.sin(h.facing + 0.2) * (r + 17), h.x + Math.cos(h.facing - 0.2) * (r + 17), h.y + Math.sin(h.facing - 0.2) * (r + 17)], me ? '#fff' : t.main);
  if (h.recall) {
    const k = h.recall.t / h.recall.dur;
    glow(h.x, h.y, r * 3.6, t.main, 0.3 + 0.5 * k); ctx.strokeStyle = t.light; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(h.x, h.y, r * 2.1, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke();
    ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { const q = (time * 0.8 + i / 3) % 1; ctx.globalAlpha = see * (1 - q); circle(px(h.x, q * 160), py(h.y, q * 160), r * 1.8); ctx.stroke(); } ctx.globalAlpha = see;
  }
  const aura = (color, a) => glow(h.x, h.y, r * 2.4, color, a);
  for (const b of h.buffs) {
    if (b.slow) { ctx.strokeStyle = 'rgba(176,220,226,.85)'; ctx.lineWidth = 3; ctx.setLineDash([5, 7]); circle(h.x, h.y, r * 1.15); ctx.stroke(); ctx.setLineDash([]); }
    if (b.atkSpeed) aura('#ff9d3d', 0.45); if (b.hot) aura('#8ce8a8', 0.4); if (b.id === 'p-power' || b.id === 'rage') aura('#ff3b2e', b.id === 'rage' ? 0.25 : 0.5); if (b.haste && !b.atkSpeed && !b.id.startsWith('star')) aura(BRASS, 0.25); if (b.dot) aura('#ff5b1e', 0.35);
  }
  const fly = flightHeight(h);
  shadow(h.x + 5 + fly * 0.12, h.y + 7 + fly * 0.2, r * 0.98, r * 0.86, fly ? 0.3 : 0.42);
  const lunge = h.swing > 0 && !h.projSpeed ? Math.sin(h.swing / 0.18 * Math.PI) * 9 : 0;
  ctx.translate(px(h.x, fly) + Math.cos(h.facing) * lunge, py(h.y, fly) - fly * 0.25 + Math.sin(h.facing) * lunge); ctx.rotate(h.facing); const s = 1.14 * (h.dash ? 1.05 : 1) * h.scale * (1 + fly / 420); ctx.scale(s, s);
  heroFigure(h.def.id, h.look, h.def.base.r, { time, walk: h.walk, moving: h.moving || !!h.dash, car: h.def.id === 'dev' && !!h.dash, swing: h.swing, cast: state.time - (h.castAt || -9) < 0.25, flash: h.flash > 0.04, skin: h.def.skin, flip: h.id % 2 ? 1 : -1, air: fly > 0, love: h.def.id === 'charmer' ? loveOf(h) : 0 });
  ctx.restore();
  if (see === 1) {
    glow(h.x + Math.cos(h.facing) * r * 0.45, h.y + Math.sin(h.facing) * r * 0.45, r * 0.75, h.look.visor, 0.3);
    if (h.def.id === 'mage') for (let i = 0; i < 3; i++) { const a = time * 1.8 + i * TAU / 3, x = h.x + Math.cos(a) * r * 1.35, y = h.y + Math.sin(a) * r * 1.35; disc(x, y, 5, '#eef8f4'); glow(x, y, 24, h.look.accent, 0.7); }
    if (h.def.id === 'pilot' && !fly) {       // a small plane flies around him. It is faster when Runway is ready
      const ready = h.buffs.some(b => b.id === 'runway'), a = time * 1.9, x = h.x + Math.cos(a) * r * 1.65, y = h.y + Math.sin(a) * r * 1.65 - 10;
      shadow(x + 5, y + 16, 9, 6, 0.3); ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2 + 0.12); ctx.scale(0.16, 0.16); planeShape(92, '#ffffff', h.look.accent); ctx.restore(); glow(x, y, ready ? 40 : 24, h.look.accent, ready ? 1 : 0.5);
    }
    if (h.def.id === 'medic') { const a = time * 1.1, x = h.x + Math.cos(a) * r * 1.6, y = h.y + Math.sin(a) * r * 1.6 - 8; shadow(x + 5, y + 14, 8, 6, 0.3); oval(x, y, 7, 8, '#f3fbf0'); oval(x - 1, y + 7, 5, 6, 'rgba(243,251,240,.7)'); disc(x - 2, y - 1, 1.6, INK); disc(x + 3, y - 1, 1.6, INK); glow(x, y, 26, h.look.accent, 0.7); }      // a small kind ghost
  }
  const shield = h.buffs.reduce((n, b) => n + (b.shield > 0 ? b.shield : 0), 0);
  if (shield > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = 'rgba(232,232,206,.8)'; ctx.lineWidth = 2.5; circle(h.x, h.y, r + 12); ctx.stroke(); ctx.fillStyle = 'rgba(200,214,196,.12)'; ctx.fill(); ctx.lineWidth = 2; for (let i = 0; i < 6; i++) { const a = time * 0.7 + i * TAU / 6; rune(ctx, h.x + Math.cos(a) * (r + 21), h.y + Math.sin(a) * (r + 21), 5, i * 3 + 1, a + Math.PI / 2); } ctx.globalCompositeOperation = 'source-over'; }
  if (h.buffs.some(b => b.immune && b.id !== 'flight')) glow(h.x, h.y, r * 3, '#ff5b7d', 0.8);
  if (stunned(h)) drawStun(h);
}

/* ---------- power-ups ---------- */
function drawPowers() {
  const time = clock();
  for (const s of state.powers) {
    if (s.type && drawSmallThing(s, time)) continue;
    ctx.strokeStyle = 'rgba(236,228,209,.35)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8]); circle(s.x, s.y, 34); ctx.stroke(); ctx.setLineDash([]);
    if (!s.type) continue;
    const p = POWERS[s.type], z = 34 + Math.sin(time * 2.6) * 7, x = px(s.x, z), y = py(s.y, z);
    glow(s.x, s.y, 90, p.color, 0.5); shadow(s.x, s.y + 5, 15, 9, 0.4);
    drawSigil(s.x, s.y, 46, p.color, 0.5, time * 0.3, 5);
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(time * 1.7) * 0.22); ctx.lineJoin = 'round'; shape([-6, -24, 6, -24, 6, -11, 16, 2, 16, 19, 11, 24, -11, 24, -16, 19, -16, 2, -6, -11], 'rgba(28,23,19,.85)', '#efe3c6', 3); shape([-13, 5, 13, 5, 13, 18, 9, 21, -9, 21, -13, 18], p.color); ctx.fillStyle = '#8a5a34'; ctx.fillRect(-5, -30, 10, 8); line(-9, 1, -9, 15, 'rgba(255,255,255,.7)', 2.5); ctx.restore();      // a bottle
    glow(x, y, 46, p.color, 0.55);
  }
}

/* ---------- attacks ---------- */
const bullet = p => p.type === 'homing' || p.style === 'shot';         // basic attacks: at a ghoul, or straight
function drawProjectiles() {
  ctx.lineCap = 'round';
  for (const p of state.projectiles) {
    if (bullet(p) && p.look === 'charmer') {      // a flying rose
      const a = p.a || 0; ctx.globalCompositeOperation = 'lighter'; line(p.x - Math.cos(a) * 46, p.y - Math.sin(a) * 46, p.x, p.y, rgba(p.color, 0.35), 9); ctx.globalCompositeOperation = 'source-over';
      drawRose(p.x, p.y, a, p.crit ? 11 : 8); glow(p.x, p.y, 32, p.color, 0.5);
      continue;
    }
    if (bullet(p) && p.look === 'dev') {          // a flying book
      const q = clock() * 12 + p.x * 0.02, R = p.crit ? 15 : 11, a = p.a || 0;
      ctx.globalCompositeOperation = 'lighter'; line(p.x - Math.cos(a) * 44, p.y - Math.sin(a) * 44, p.x, p.y, rgba(p.color, 0.4), 9); ctx.globalCompositeOperation = 'source-over';
      drawBook(p.x, p.y, R, q, '#7c2a2c');
      glow(p.x, p.y, 32, p.color, 0.6);
      continue;
    }
    if (p.look === 'raven') { drawRaven(p.x, p.y, p.a || 0, clock() * 20); glow(p.x, p.y, 26, p.color, 0.35); continue; }
    if (bullet(p)) {
      const a = p.a || 0, l = p.big ? 60 : p.look === 'archer' ? 46 : p.look === 'hero' ? 30 : 26, w = p.big ? 9 : p.crit ? 7 : 4, x1 = p.x - Math.cos(a) * l, y1 = p.y - Math.sin(a) * l;
      ctx.globalCompositeOperation = 'lighter'; line(x1, y1, p.x, p.y, rgba(p.color, 0.35), w * 2.6); line(lerp(x1, p.x, 0.3), lerp(y1, p.y, 0.3), p.x, p.y, p.color, w); line(lerp(x1, p.x, 0.6), lerp(y1, p.y, 0.6), p.x, p.y, '#ffffff', w * 0.5); ctx.globalCompositeOperation = 'source-over';
      glow(p.x, p.y, p.big ? 60 : 30, p.color, 0.7);
      continue;
    }
    const s = p.style, a = Math.atan2(p.dy, p.dx);
    if (s === 'arrow' || s === 'beam') {
      const l = s === 'arrow' ? 150 : 90; ctx.globalCompositeOperation = 'lighter';
      line(p.x - p.dx * l, p.y - p.dy * l, p.x, p.y, rgba(p.color, 0.28), 20); line(p.x - p.dx * l * 0.7, p.y - p.dy * l * 0.7, p.x, p.y, rgba(p.color, 0.8), 8); line(p.x - p.dx * l * 0.45, p.y - p.dy * l * 0.45, p.x, p.y, '#ffffff', 3.5); ctx.globalCompositeOperation = 'source-over';
      glow(p.x, p.y, 70, p.color, 0.9); if (Math.random() < 0.5) state.fx.push({ type: 'spark', x: p.x, y: p.y, vx: rand(-60, 60), vy: rand(-60, 60), life: 0.35, t: 0, color: p.color, size: 4 });
    } else if (s === 'bolt') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.traveled * 0.03); for (let i = 0; i < 3; i++) { ctx.rotate(TAU / 6); shape([0, -26, 7, 0, 0, 26, -7, 0], i ? '#cfe8ea' : '#ffffff', '#6fa9b4', 1.5); } ctx.restore();
      glow(p.x, p.y, 80, p.color, 0.9); glow(p.x - p.dx * 34, p.y - p.dy * 34, 50, p.color, 0.5); glow(p.x - p.dx * 62, p.y - p.dy * 62, 34, p.color, 0.3);
    } else if (s === 'heart') {               // a speech bubble with a heart: it hurts to hear it
      for (let i = 1; i < 4; i++) { ctx.globalAlpha = 0.7 - i * 0.18; drawHeart(p.x - p.dx * i * 34 + Math.sin(clock() * 12 + i * 2) * 8 * -p.dy, p.y - p.dy * i * 34 + Math.sin(clock() * 12 + i * 2) * 8 * p.dx, 10 - i * 2, '#ff8fa4'); } ctx.globalAlpha = 1;
      glow(p.x, p.y, 74, p.color, 0.8); const q = 1 + Math.sin(clock() * 18) * 0.08; ctx.save(); ctx.translate(p.x, p.y); ctx.scale(q, q); ctx.lineJoin = 'round'; shape([-28, -22, 28, -22, 28, 15, 2, 15, -12, 29, -9, 15, -28, 15], '#ffffff', INK, 3); drawHeart(0, -3, 12, p.color); ctx.restore();
    } else if (s === 'knife') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a); shape([20, 0, -8, -6, -14, 0, -8, 6], '#f8f5ed', '#a78e64', 2); ctx.restore(); ctx.globalCompositeOperation = 'lighter'; line(p.x - p.dx * 56, p.y - p.dy * 56, p.x, p.y, rgba(p.color, 0.5), 6); ctx.globalCompositeOperation = 'source-over'; glow(p.x, p.y, 34, p.color, 0.7);
    } else if (s === 'paper') {
      ctx.globalCompositeOperation = 'lighter'; line(p.x - p.dx * 120, p.y - p.dy * 120, p.x, p.y, rgba(p.color, 0.3), 14); line(p.x - p.dx * 70, p.y - p.dy * 70, p.x, p.y, rgba(p.color, 0.75), 4); ctx.globalCompositeOperation = 'source-over';
      glow(p.x, p.y, 62, p.color, 0.8); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a + Math.sin(clock() * 9) * 0.06); ctx.lineJoin = 'round';
      shape([30, 0, -20, -20, -9, -3], '#ffffff', INK, 2); shape([30, 0, -20, 20, -9, 3], '#f0ede5', INK, 2); shape([30, 0, -9, -3, -18, 0, -9, 3], p.color, INK, 1.5); ctx.restore();
    } else if (s === 'jet') {                 // here only the shadow and the lights on the street, see drawJets
      ctx.save(); ctx.translate(p.x + 16, p.y + 26); ctx.rotate(a); planeShape(p.radius * 1.35, null, null, 'rgba(7,5,4,.5)'); ctx.restore();
      for (let i = -2; i <= 6; i++) for (const w of [-1, 1]) { const f = i * 95 - (p.traveled % 95), k = i > 4 ? 0.35 : 0.9; glow(p.x + p.dx * f - p.dy * w * p.radius, p.y + p.dy * f + p.dx * w * p.radius, 30, i % 2 ? '#ffffff' : p.color, k); }
    } else {                                 // the big wave
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 4; i++) { ctx.strokeStyle = ['rgba(222,240,234,.9)', 'rgba(120,176,176,.55)', 'rgba(60,112,120,.42)', 'rgba(30,70,84,.3)'][i]; ctx.lineWidth = 9 + i * 12; ctx.beginPath(); ctx.arc(-70 - i * 24, 0, p.radius + 18, -1.05 + i * 0.08, 1.05 - i * 0.08); ctx.stroke(); }
      for (let i = -4; i <= 4; i++) { const y = i * p.radius / 4.4, x = Math.sqrt(Math.max(0, (p.radius + 18) ** 2 - y * y)) - 70 + Math.sin(clock() * 14 + i * 2) * 6; shape([x, y - 9, x + 28, y, x, y + 9], 'rgba(230,244,238,.9)'); }
      ctx.restore(); glow(p.x, p.y, p.radius * 1.6, p.color, 0.6);
    }
  }
}
function drawAoes() {
  for (const a of state.aoes) {
    const k = clamp(a.t / a.delay, 0, 1), bad = a.team !== DAWN && state.player, c = bad ? '255,60,70' : a.color, time = clock();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(${c},.10)`; circle(a.x, a.y, a.r); ctx.fill(); ctx.fillStyle = `rgba(${c},.22)`; circle(a.x, a.y, a.r * k); ctx.fill();
    ctx.strokeStyle = `rgba(${c},.95)`; ctx.lineWidth = 4; circle(a.x, a.y, a.r); ctx.stroke(); ctx.lineWidth = 1.6; circle(a.x, a.y, a.r * 0.82); ctx.stroke();
    // a ritual circle draws itself while the time runs
    ctx.lineWidth = 2.4; ctx.lineCap = 'round'; const n = 10; for (let i = 0; i < n * k; i++) { const q = i * TAU / n + time * 0.25; rune(ctx, a.x + Math.cos(q) * a.r * 0.91, a.y + Math.sin(q) * a.r * 0.91, a.r * 0.055 + 2, a.id * 3 + i, q + Math.PI / 2); }
    ctx.beginPath(); for (let i = 0; i <= 5; i++) { const q = i * 2 * TAU / 5 - time * 0.2; ctx[i ? 'lineTo' : 'moveTo'](a.x + Math.cos(q) * a.r * 0.82, a.y + Math.sin(q) * a.r * 0.82); } ctx.strokeStyle = `rgba(${c},.4)`; ctx.stroke();
    if (a.style === 'rockets') { const R = seeded(a.id), n = a.big ? 6 : 1; for (let i = 0; i < n; i++) { const q = R() * TAU, d = n === 1 ? 0 : R() * a.r * 0.75, x = a.x + Math.cos(q) * d, y = a.y + Math.sin(q) * d, z = (1 - k) * 900; ctx.globalCompositeOperation = 'lighter'; line(px(x, z + 130), py(y, z + 130), px(x, z), py(y, z), '#ffb070', 6); glow(px(x, z), py(y, z), 40, '#ff8a3d', 1); } }
    if (a.style === 'star') drawFallingStar(a, k);
    if (a.style === 'wink') { ctx.globalCompositeOperation = 'source-over'; for (let i = 0; i < 9; i++) { const q = i * TAU / 9 + time * 0.9, d = a.r * (0.95 - 0.5 * k); ctx.globalAlpha = 0.35 + 0.6 * k; drawHeart(a.x + Math.cos(q) * d, a.y + Math.sin(q) * d, 8 + 6 * k, i % 2 ? '#ff8fa4' : '#ff4d67', 2); } ctx.globalAlpha = 1; drawHeart(a.x, a.y, a.r * 0.32 * k * (1 + Math.sin(time * 16) * 0.07), 'rgba(255,77,103,.6)'); }
    if (a.style === 'hammer') {           // the hammer turns in the air and hits with its head
      const z = (1 - k) * (1 - k) * 640, R = a.r * 0.4; ctx.globalCompositeOperation = 'source-over'; shadow(a.x + 8, a.y + R * 0.5, R * (0.35 + 0.7 * k), R * (0.2 + 0.3 * k), 0.2 + 0.3 * k);
      ctx.save(); ctx.globalAlpha = clamp(k * 5, 0, 1); ctx.translate(px(a.x, z), py(a.y, z) - (1 - k) * 90); ctx.rotate(-0.42 + (1 - k) * (reducedMotion ? 0.5 : 5.4)); ctx.scale(1 + z / 1400, 1 + z / 1400); drawHammer(R); ctx.restore();
    }
    if (a.style === 'haggis') { const z = (1 - k) * 420; ctx.globalCompositeOperation = 'source-over'; shadow(a.x, a.y, 12 + 24 * k, 8 + 17 * k, 0.5); drawHaggis(px(a.x, z), py(a.y, z) - (1 - k) * 60, 25, time * 8); }
    if (a.style === 'release') {          // the book is printed... and it stops at 99%
      const n = Math.min(99, Math.round(k / 0.62 * 99)), late = k > 0.68, w = 230; ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = 'rgba(16,13,11,.88)'; ctx.fillRect(a.x - w / 2 - 14, a.y - 48, w + 28, 92); ctx.strokeStyle = `rgba(${c},1)`; ctx.lineWidth = 3; ctx.strokeRect(a.x - w / 2, a.y + 2, w, 24); ctx.fillStyle = late ? '#ffd23d' : `rgba(${c},1)`; ctx.fillRect(a.x - w / 2 + 4, a.y + 6, (w - 8) * n / 100, 16);
      ctx.font = `800 27px ${FONT_BIG}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = late ? '#ffd23d' : '#fff'; ctx.fillText(late ? 'Delayed…' : `Printing ${n}%`, a.x, a.y - 21);
    }
    if (a.style === 'luggage') { const R = seeded(a.id); ctx.globalCompositeOperation = 'source-over'; for (let i = 0; i < 6; i++) { const q = i * TAU / 6 + R(), d = i ? (0.35 + R() * 0.4) * a.r : 0, z = Math.max(0, 1 - k * (1 + R() * 0.12)) * 800, x = a.x + Math.cos(q) * d, y = a.y + Math.sin(q) * d, w = i ? 15 : 22, c = ['#a8482f', '#6a594c', '#c9853a', '#d8ccb0', '#4a6b58', '#7a3540'][i]; shadow(x, y, w * (0.5 + k * 0.6), w * (0.35 + k * 0.4), 0.15 + 0.3 * k); ctx.save(); ctx.translate(px(x, z), py(y, z)); ctx.scale(up(z), up(z)); ctx.rotate(R() * 6 + time * (i % 2 ? 4 : -4)); ctx.fillStyle = INK; ctx.fillRect(-w * 0.35, -w * 1.02, w * 0.7, w * 0.4); shape([-w, -w * 0.7, w, -w * 0.7, w, w * 0.7, -w, w * 0.7], c, INK, 3); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(-w * 0.62, -w * 0.7, 3, w * 1.4); ctx.fillRect(w * 0.5, -w * 0.7, 3, w * 1.4); ctx.restore(); } }
    if (a.style === 'magnet') for (let i = 0; i < 10; i++) { const q = i * TAU / 10 + time, d = a.r * (1 - ((time * 1.6 + i * 0.1) % 1)); ctx.globalCompositeOperation = 'lighter'; line(a.x + Math.cos(q) * d, a.y + Math.sin(q) * d, a.x + Math.cos(q) * (d + 24), a.y + Math.sin(q) * (d + 24), 'rgba(255,220,90,.8)', 3); }
    if (a.style === 'ice') for (let i = 0; i < 8; i++) { const q = i * TAU / 8, d = a.r * 0.7; ctx.globalCompositeOperation = 'lighter'; ctx.save(); ctx.translate(a.x + Math.cos(q) * d, a.y + Math.sin(q) * d); ctx.rotate(q); shape([22 * k, 0, 0, -7 * k, -14 * k, 0, 0, 7 * k], 'rgba(216,238,236,.8)'); ctx.restore(); }
    ctx.globalCompositeOperation = 'source-over';
  }
}
function drawLasers() {
  const time = clock();
  for (const l of state.lasers) {
    const bad = l.team === DUSK && state.player, c = bad ? '#ff5b3d' : '#ffd76a';
    ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.setLineDash([16, 10]); ctx.lineDashOffset = -time * 80; circle(l.x, l.y, l.r); ctx.stroke(); ctx.setLineDash([]);
    if (l.t < 0) { line(px(l.x, 1400), py(l.y, 1400), l.x, l.y, rgba(c, 0.6), 2); ctx.globalCompositeOperation = 'source-over'; continue; }
    const w = l.r * (0.62 + 0.08 * Math.sin(time * 40)), z = 1600, X = px(l.x, z), Y = py(l.y, z);
    for (const [q, al, col] of [[1, 0.22, c], [0.62, 0.4, c], [0.3, 0.95, '#ffffff']]) { const g = ctx.createLinearGradient(l.x, l.y, X, Y); g.addColorStop(0, rgba(col, al)); g.addColorStop(1, rgba(col, al * 0.35)); ctx.strokeStyle = g; ctx.lineCap = 'round'; ctx.lineWidth = w * q * 1.5; ctx.beginPath(); ctx.moveTo(l.x, l.y); ctx.lineTo(X, Y); ctx.stroke(); }
    ctx.globalCompositeOperation = 'source-over'; glow(l.x, l.y, l.r * 2.4, c, 0.9); glow(l.x, l.y, l.r, '#ffffff', 1);
  }
}
function jag(x, y, x2, y2, seed, amp) {
  const R = seeded(Math.floor(seed)), n = Math.max(3, Math.round(Math.hypot(x2 - x, y2 - y) / 34)), nx = -(y2 - y), ny = x2 - x, len = Math.hypot(nx, ny) || 1;
  ctx.beginPath(); ctx.moveTo(x, y); for (let i = 1; i < n; i++) { const o = (R() - 0.5) * amp; ctx.lineTo(lerp(x, x2, i / n) + nx / len * o, lerp(y, y2, i / n) + ny / len * o); } ctx.lineTo(x2, y2); ctx.stroke();
}
function drawFx(under) {
  for (const f of state.fx) {
    const k = f.t / f.life, ground = f.type === 'crack' || f.type === 'ghost' || f.type === 'ripple' || f.type === 'sunset';
    if (ground !== under) continue;
    switch (f.type) {
      case 'crack': {
        const R = seeded(f.seed); ctx.globalAlpha = Math.min(1, (1 - k) * 1.6);
        for (let i = 0; i < 9; i++) { let a = i * TAU / 9 + R() * 0.5, x = f.x, y = f.y; const n = 4, L = f.r * (0.45 + 0.35 * R()); ctx.beginPath(); ctx.moveTo(x, y); for (let j = 0; j < n; j++) { a += (R() - 0.5) * 0.9; x += Math.cos(a) * L / n; y += Math.sin(a) * L / n; ctx.lineTo(x, y); } ctx.strokeStyle = 'rgba(10,8,7,.8)'; ctx.lineWidth = 3.5 - i % 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke(); ctx.strokeStyle = rgba('#ffb868', 0.7 * (1 - k)); ctx.lineWidth = 1.2; ctx.stroke(); }
        break;
      }
      case 'ghost': {
        ctx.save(); ctx.globalAlpha = (1 - k) * (f.dead ? 0.75 : 0.42); const z = f.dead ? k * 90 : 0; ctx.translate(px(f.x, z), py(f.y, z)); ctx.rotate(f.facing); ctx.scale(1.14 + (f.dead ? k * 0.3 : 0), 1.14 + (f.dead ? k * 0.3 : 0)); const c = f.h.look.accent;
        oval(-f.h.r * 0.1, 0, f.h.r * 0.75, f.h.r * 0.92, rgba(c, 0.6)); disc(f.h.r * 0.1, 0, f.h.r * 0.38, '#ffffff'); ctx.restore(); break;
      }
      case 'ring': ctx.globalAlpha = 1 - k; ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = f.color; ctx.lineWidth = f.width * (1 - k * 0.6); circle(f.x, f.y, Math.max(1, f.r0 + (f.r1 - f.r0) * (1 - (1 - k) * (1 - k)))); ctx.stroke(); break;
      case 'spark': { ctx.globalAlpha = 1 - k; ctx.globalCompositeOperation = 'lighter'; const v = Math.hypot(f.vx, f.vy) || 1, l = Math.min(26, v * 0.045) + f.size * 0.5; line(f.x - f.vx / v * l, f.y - f.vy / v * l, f.x, f.y, f.color, f.size * 0.75 * (1 - k * 0.5)); break; }
      case 'debris': { ctx.globalAlpha = Math.min(1, (1 - k) * 2); const x = px(f.x, f.z), y = py(f.y, f.z); ctx.save(); ctx.translate(x, y); ctx.rotate(f.rot); ctx.fillStyle = '#463c34'; ctx.fillRect(-f.size / 2, -f.size / 2, f.size, f.size * 0.7); ctx.fillStyle = f.color; ctx.fillRect(-f.size / 2, -f.size / 2, f.size, 1.8); ctx.restore(); break; }
      case 'smoke': puff(f.x, f.y, f.r * (0.7 + k * 1.2), (1 - k) * 0.42, !f.dark); break;
      case 'flash': glow(f.x, f.y, f.r * (0.7 + k * 0.5), f.color.startsWith('rgba') ? '#ffffff' : f.color, (1 - k) * 0.9); glow(f.x, f.y, f.r * 0.4, '#ffffff', (1 - k) * (1 - k) * 0.7 * exposure); break;
      case 'slash': {
        ctx.globalAlpha = 1 - k; ctx.globalCompositeOperation = 'lighter'; ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a); const sw = (k * 1.9 - 1.2) * f.flip;
        ctx.strokeStyle = f.color; ctx.lineWidth = f.big ? 13 : 8; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(-f.r * 0.5, 0, f.r * 1.1, Math.min(-1.2 * f.flip, sw), Math.max(-1.2 * f.flip, sw)); ctx.stroke(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = f.big ? 5 : 3; ctx.stroke(); ctx.restore(); break;
      }
      case 'bolt': ctx.globalAlpha = 1 - k; ctx.globalCompositeOperation = 'lighter'; ctx.lineJoin = 'round'; ctx.strokeStyle = f.color; ctx.lineWidth = 9; jag(f.x, f.y, f.x2, f.y2, f.seed + Math.floor(f.t * 30) * 7, 38); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; jag(f.x, f.y, f.x2, f.y2, f.seed + Math.floor(f.t * 30) * 7, 38); break;
      case 'beam': ctx.globalAlpha = 1 - k; ctx.globalCompositeOperation = 'lighter'; line(f.x, f.y, f.x2, f.y2, f.color, f.width * 2); line(f.x, f.y, f.x2, f.y2, '#ffffff', f.width * 0.6); break;
      case 'pillar': { ctx.globalCompositeOperation = 'lighter'; const X = px(f.x, 900), Y = py(f.y, 900), g = ctx.createLinearGradient(f.x, f.y, X, Y); g.addColorStop(0, rgba(f.color, 0.75 * (1 - k))); g.addColorStop(1, rgba(f.color, 0)); ctx.strokeStyle = g; ctx.lineWidth = 54 * (1 - k * 0.7); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(X, Y); ctx.stroke(); ctx.globalCompositeOperation = 'source-over'; glow(f.x, f.y, 100, f.color, 1 - k); break; }
      case 'voxel': case 'muzzle': case 'glitch': case 'ripple': drawExtraFx(f, k); break;
      case 'cow': drawCow(f); break;
      case 'sunset': drawSunset(f); break;
      case 'palms': drawPalms(f); break;
      case 'fan': drawFan(f); break;
      case 'hammer': drawHammerFx(f); break;
      case 'hearts': { const R = seeded(f.seed); for (let i = 0; i < 16; i++) { const q = R() * TAU, d = R() * f.r, s = 7 + R() * 8, h = (60 + R() * 70) * k; ctx.globalAlpha = 1 - k; drawHeart(f.x + Math.cos(q) * d, f.y + Math.sin(q) * d - h, s, i % 2 ? '#ff8fa4' : '#ff4d67', 2); } break; }
      case 'coin': { const p = state.player; if (!p) break; const x = lerp(f.x, p.x, k * k), y = lerp(f.y, p.y, k * k) - Math.sin(k * Math.PI) * 26; oval(x, y, 5 * Math.abs(Math.cos(f.t * 14)) + 1, 6, INK); oval(x, y, 4 * Math.abs(Math.cos(f.t * 14)) + 0.6, 5, '#f0c860'); glow(x, y, 14, '#f0c860', 0.6); break; }
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
}

/* ---------- help for the player: ranges, aim, marks ---------- */
// The way of a basic attack: a line that ends at a wall, or the half circle of a close fighter.
function drawShotAim(p) {
  const m = aimPoint(), a = Math.atan2(m.y - p.y, m.x - p.x), dx = Math.cos(a), dy = Math.sin(a), ready = p.atkTimer <= 0 ? 1 : 0.6;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.translate(p.x, p.y); ctx.rotate(a); ctx.strokeStyle = `rgba(255,248,232,${0.75 * ready})`; ctx.fillStyle = `rgba(255,248,232,${0.2 * ready})`; ctx.lineWidth = 2;
  if (p.projSpeed) {
    let L = p.range + 20; for (let d = 20; d < L; d += 12) if (inWall(p.x + dx * d, p.y + dy * d, 0)) { L = d; break; }
    ctx.fillRect(p.r, -SHOT_R, L - p.r, SHOT_R * 2); ctx.strokeRect(p.r, -SHOT_R, L - p.r, SHOT_R * 2);
  } else { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, p.range + 14, -SWING, SWING); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  ctx.restore();
}
function drawAim(p, i) {
  if (i === ATTACK) { if (performance.now() - ui.aimSince > 130) drawShotAim(p); return; }
  const slot = i < 4 ? p.def.abilities[i] : null, a = slot ? slot.ai : { kind: p.gadget === 'blink' ? 'dash' : 'aoeSelf', range: GADGETS[p.gadget].range, radius: GADGETS[p.gadget].radius };
  const ok = slot ? canCast(p, i) : p.gadgetCd <= 0, c = ok ? '240,214,150' : '232,84,70', m = aimPoint(), an = Math.atan2(m.y - p.y, m.x - p.x), d = Math.hypot(m.x - p.x, m.y - p.y);
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = `rgba(${c},.9)`; ctx.fillStyle = `rgba(${c},.18)`; ctx.lineWidth = 3;
  const reach = r => { ctx.strokeStyle = `rgba(${c},.4)`; ctx.setLineDash([12, 12]); circle(p.x, p.y, r); ctx.stroke(); ctx.setLineDash([]); ctx.strokeStyle = `rgba(${c},.9)`; };
  if (a.kind === 'line' || a.kind === 'dash') {
    ctx.translate(p.x, p.y); ctx.rotate(an); const L = a.kind === 'dash' ? clamp(d, 170, a.range || 330) : a.range;
    if (a.cone) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, L, -a.cone - 0.04, a.cone + 0.04); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else { const w = a.radius || 28, g = ctx.createLinearGradient(0, 0, L, 0); g.addColorStop(0, `rgba(${c},.04)`); g.addColorStop(1, `rgba(${c},.34)`); ctx.fillStyle = g; ctx.fillRect(20, -w, L - 20, w * 2); shape([L, -w - 12, L + 26, 0, L, w + 12], `rgba(${c},.6)`); ctx.lineWidth = 2; ctx.strokeRect(20, -w, L - 20, w * 2); }
  } else if (a.kind === 'aoeTarget' || a.kind === 'laser' || a.kind === 'turret') {
    reach(a.range); const L = Math.min(d, a.range); circle(p.x + Math.cos(an) * L, p.y + Math.sin(an) * L, a.radius || 26); ctx.fill(); ctx.stroke();
  } else if (a.kind === 'chain' || a.kind === 'strike' || a.kind === 'allyShield') {
    reach(a.range); const t = a.kind === 'chain' ? chainTarget(p, m.x, m.y, a.range) : a.kind === 'strike' ? strikeTarget(p, m.x, m.y) : friendAt(p, m.x, m.y, a.range);
    if (t) { circle(t.x, t.y, t.r + 16); ctx.fill(); ctx.stroke(); line(p.x, p.y, t.x, t.y, `rgba(${c},.5)`, 2); }
  } else { circle(p.x, p.y, a.radius || 90); ctx.fill(); ctx.stroke(); }
  ctx.restore();
}
function drawOverlays() {
  const p = state.player, time = clock();
  if (p && p.alive && !state.over) {
    // warn about enemy towers that can reach the player soon
    if (!isBlackout()) for (const s of structuresOf(DUSK)) {
      if (!s.alive || dist(s, p) > s.range + 200 || !guards(s, p)) continue;
      const hot = s.target === p;
      ctx.save(); if (s.lane !== null) { ctx.beginPath(); ctx.rect(s.x - s.range - 10, s.y - LANE_GAP / 2, s.range * 2 + 20, LANE_GAP); ctx.clip(); }          // it guards only its own road
      ctx.strokeStyle = hot ? 'rgba(255,60,80,.9)' : 'rgba(255,90,70,.3)'; ctx.lineWidth = hot ? 5 : 3; ctx.setLineDash([20, 14]); ctx.lineDashOffset = -time * (hot ? 90 : 18); circle(s.x, s.y, s.range); ctx.stroke(); ctx.setLineDash([]); ctx.restore();
      if (hot) line(px(s.x, 133), py(s.y, 133), p.x, p.y, 'rgba(255,60,80,.55)', 3);
    }
    if (ui.previewRange) { ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 3; ctx.setLineDash([8, 8]); circle(p.x, p.y, ui.previewRange); ctx.stroke(); ctx.setLineDash([]); }
    if (ui.amove) { ctx.strokeStyle = 'rgba(255,90,110,.6)'; ctx.lineWidth = 2.5; circle(p.x, p.y, p.range + 20); ctx.stroke(); }
    if (ui.aim >= 0) drawAim(p, ui.aim);
    const t = p.attackTarget;
    if (t && t.alive && !p.autoTarget) brackets(t, '#ff5a48', 12);
    const f = state.units.filter(u => u.kind === 'hero' && u.hidden && u === p)[0];
    if (f) { ctx.font = `600 16px ${FONT}`; ctx.textAlign = 'center'; ctx.fillStyle = '#f3eee2'; ctx.fillText('Hidden', p.x, p.y + p.r + 34); }
  }
  if (ui.hover && ui.hover.alive) brackets(ui.hover, 'rgba(255,255,255,.85)', 8);
  const m = ui.marker;          // the place of the last click
  if (m) {
    const k = (performance.now() - m.at) / 420;
    if (k >= 1) ui.marker = null;
    else { ctx.globalAlpha = 1 - k; const c = m.attack ? '#ff5a48' : '#e9d9a6'; for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + Math.PI / 4, d = 34 * (1 - k) + 8; ctx.save(); ctx.translate(m.x + Math.cos(a) * d, m.y + Math.sin(a) * d); ctx.rotate(a + Math.PI); shape([9, 0, -7, -8, -7, 8], c); ctx.restore(); } ctx.globalAlpha = 1; }
  }
}
function brackets(u, color, pad) {
  const r = u.r + pad; ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineCap = 'butt';
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + clock() * 0.8; ctx.beginPath(); ctx.arc(u.x, u.y, r, a - 0.36, a + 0.36); ctx.stroke(); }
}

/* ---------- health bars and numbers ---------- */
function bar(x, y, w, h, u, color, parts) {
  const pct = clamp(u.hp / u.maxHp, 0, 1);
  u.lag = u.lag === undefined || u.lag < pct ? pct : Math.max(pct, u.lag - 0.012);
  ctx.fillStyle = 'rgba(10,8,6,.85)'; ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(x, y, w * u.lag, h);
  ctx.fillStyle = color; ctx.fillRect(x, y, w * pct, h);
  ctx.fillStyle = 'rgba(255,255,255,.28)'; ctx.fillRect(x, y, w * pct, h * 0.35);
  const shield = u.buffs.reduce((n, b) => n + (b.shield > 0 ? b.shield : 0), 0);
  if (shield > 0) { ctx.fillStyle = 'rgba(214,240,255,.9)'; const s = Math.min(w, w * shield / u.maxHp); ctx.fillRect(Math.min(x + w * pct, x + w - s), y, s, h); }
  if (parts) { ctx.fillStyle = 'rgba(10,8,6,.7)'; for (let v = parts; v < u.maxHp; v += parts) ctx.fillRect(x + w * v / u.maxHp - 0.75, y, 1.5, h * 0.6); }
}
const HP = { me: '#7fc45a', ally: '#f0a83a', enemy: '#a765ff', rogue: '#5fae8a', oneHit: '#fff0b0' };
function drawBars(u) {
  if (!u.alive || (u.hidden && u.team === DUSK && state.player)) return;
  const p = state.player, col = u === p ? HP.me : u.team === DAWN ? HP.ally : u.team === DUSK ? HP.enemy : HP.rogue;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  if (u.kind === 'hero') {
    const y = u.y - u.r - 40, w = 104, x = u.x - w / 2 + 11;
    bar(x, y, w, 10, u, col, 250);
    ctx.fillStyle = 'rgba(10,8,6,.85)'; ctx.fillRect(x - 2, y + 12, w + 4, 6); ctx.fillStyle = '#86b8d6'; ctx.fillRect(x, y + 13, w * clamp(u.mana / u.maxMana, 0, 1), 3.5);
    disc(x - 14, y + 7.5, 13, TEAM[u.team].main); disc(x - 14, y + 7.5, 11, '#0f0c0a');
    ctx.fillStyle = '#fff'; ctx.font = `700 15px ${FONT}`; ctx.fillText(String(u.level), x - 14, y + 13);
    ctx.font = `600 15px ${FONT}`; const name = u === p ? 'You' : nameOf(u); ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillText(name, u.x + 1, y - 7); ctx.fillStyle = u === p ? '#fff' : TEAM[u.team].light; ctx.fillText(name, u.x, y - 8);
    if (u.def.id === 'dev') { const n = starsOf(u); for (let i = 0; i < n; i++) { const q = u.x + (i - (n - 1) / 2) * 19, pts = []; for (let j = 0; j < 10; j++) { const a = j * TAU / 10 - Math.PI / 2, d = j % 2 ? 4 : 9; pts.push(q + Math.cos(a) * d, y - 30 + Math.sin(a) * d); } shape(pts, '#ffd23d', INK, 2); } }
  } else if (u.kind === 'twin') {
    const mine = u.owner === p, y = u.y - u.r - 30;
    if (u.hp < u.maxHp) bar(u.x - 32, y + 4, 64, 5, u, col);
    ctx.font = `600 14px ${FONT}`; const text = mine ? 'Twin' : `${nameOf(u.owner)}'s Twin`; ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillText(text, u.x + 1, y - 1); ctx.fillStyle = TEAM[u.team].light; ctx.fillText(text, u.x, y - 2);
  } else if (u.kind === 'creep' || u.kind === 'neutral' || u.kind === 'turret') {
    const known = u.type === 'warden' || u.type === 'rider' || u.type === 'truck';          // the big ones have a name
    if (u.kind === 'neutral' && !known && !u.angry && u.hp >= u.maxHp) return;
    // Pale yellow bar: the player can finish this ghoul with one attack.
    const oneHit = p && p.alive && u.team !== p.team && u.hp <= p.dmg, w = known ? 130 : u.type === 'enforcer' || u.type === 'widow' ? 64 : 40;
    bar(u.x - w / 2, u.y - u.r - (u.type === 'warden' ? 60 : known ? 34 : 16), w, known ? 9 : 5, u, oneHit ? HP.oneHit : col);
    if (known) { ctx.font = `700 16px ${FONT}`; ctx.fillStyle = TEAM[u.team].light; ctx.fillText(u.type === 'warden' ? 'Warden' : NEUTRALS[u.type].name, u.x, u.y - u.r - (u.type === 'warden' ? 68 : 42)); }
  } else if (u.kind === 'boss') {
    bar(u.x - 95, u.y - u.r - 74, 190, 12, u, u.angry ? '#ff5b3d' : HP.rogue, 500);
    ctx.font = `700 18px ${FONT_BIG}`; ctx.fillStyle = '#d2f2d0'; ctx.fillText('The Warden', u.x, u.y - u.r - 84);
  } else {
    const z = u.kind === 'beacon' ? 40 : 150, w = u.kind === 'beacon' ? 170 : 116, X = px(u.x, z), y = py(u.y, z) - (u.kind === 'beacon' ? u.r + 34 : 58);
    bar(X - w / 2, y, w, 9, u, u.invulnerable ? '#a39a8c' : col, u.invulnerable ? 0 : 1000);
    if (u.invulnerable || (isBlackout() && u.kind === 'tower')) { ctx.font = `600 14px ${FONT}`; ctx.fillStyle = 'rgba(246,243,234,.85)'; ctx.fillText(u.invulnerable ? 'Protected' : 'Asleep', X, y - 7); }
  }
}
function drawTexts() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const t of state.texts) {
    const k = t.t / t.life, s = t.size * (t.pop ? 1 + 0.9 * Math.max(0, 1 - t.t * 7) : 1 + 0.35 * Math.max(0, 1 - t.t * 9));
    ctx.globalAlpha = clamp(2 - k * 2, 0, 1); ctx.font = `700 ${s.toFixed(1)}px ${t.pop ? FONT_BIG : FONT}`;
    ctx.strokeStyle = 'rgba(10,8,6,.85)'; ctx.lineWidth = s * 0.2; ctx.strokeText(t.text, t.x, t.y); ctx.fillStyle = t.color; ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

/* =====================================================================
   One picture
   ===================================================================== */
let grayLevel = 0;
function render(dt) {
  const s = view.scale * dpr;
  bakeStep(ground.tiles[Math.floor(cam.x / CHUNK)] ? 1 : 3);
  updatePower(dt);
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  let sx = 0, sy = 0;
  if (state.shake > 0 && !reducedMotion && settings.shake) { const q = state.shake * state.shake * 26 * dpr, t = clock() * 34; sx = Math.sin(t) * q; sy = Math.sin(t * 1.31 + 2) * q; }
  ctx.fillStyle = '#0a0807'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!reducedMotion && settings.shake) { sx -= cam.kx * s; sy -= cam.ky * s; }
  ctx.setTransform(s, 0, 0, s, canvas.width / 2 - cam.x * s + sx, canvas.height / 2 - cam.y * s + sy);
  const x0 = cam.x - view.w / 2 - 60, x1 = cam.x + view.w / 2 + 60, top = cam.y - view.h / 2 - 170, bottom = cam.y + view.h / 2 + 170;

  drawGround(x0, x1);
  drawWet();
  drawParkFloor(x0, x1);
  drawDecals(x0, x1);
  drawFx(true);
  const seen = state.units.filter(u => u.x > x0 - 140 && u.x < x1 + 140 && (u.kind === 'beacon' || (u.y > top && u.y < bottom))).sort((a, b) => a.y - b.y);
  const pushed = (u, draw) => { if (!u.jx && !u.jy) { draw(u); return; } ctx.save(); ctx.translate(u.jx, u.jy); draw(u); ctx.restore(); };
  for (const u of seen) if (u.kind === 'creep' || u.kind === 'neutral') pushed(u, u.type === 'warden' ? drawWarden : drawMachine); else if (u.kind === 'turret') pushed(u, drawTurret); else if (u.kind === 'boss') drawWarden(u);
  for (const u of seen) if (u.kind === 'hero') pushed(u, drawHero);
  drawLight();
  drawCandles(x0, x1);
  drawTrack(x0, x1);
  drawTrails();
  drawMemory();
  for (const u of seen) if (u.kind === 'twin') pushed(u, drawTwin);
  drawAoes();
  drawPowers();
  drawParkThings(x0, x1);
  for (const u of seen) if (u.kind === 'tower') drawTower(u); else if (u.kind === 'beacon') drawBeacon(u);
  drawProjectiles();
  drawFx(false);
  drawLasers();
  drawTrain();
  drawFog(x0, x1);
  drawSteam(x0, x1);
  drawForest(x0, x1, top, bottom);
  drawLamps(x0, x1);
  drawBuildings(x0, x1);
  drawBoards(x0, x1);
  drawSerpent(x0, x1);
  drawParade(x0, x1);
  drawTraffic(x0, x1);
  drawParkAir(x0, x1);
  drawJets();
  drawRain();
  drawOverlays();
  for (const u of seen) drawBars(u);
  drawSpeech();
  drawTexts();
  if (post.on) {
    const p = state.player, dead = p && !p.alive && !state.over, low = p && p.alive && !state.over ? clamp(1 - p.hp / p.maxHp / 0.3, 0, 1) : 0;
    grayLevel += ((dead ? 0.8 : 0) - grayLevel) * Math.min(1, dt * 4);
    const flashes = settings.flashes && !reducedMotion ? 1 : 0;
    renderPost(canvas, {
      time: clock() % 1000, hurt: state.hurt * flashes, low, gray: grayLevel, split: flashes, glow: exposure * (1 + cityHeat * (0.1 + 0.14 * beat())), rush: rushLevel, heat: cityHeat,
      glitch: flashes * Math.max(clamp((state.hurt - 0.45) * 1.6, 0, 1), power < 1 && power > 0 ? 0.5 : 0, ui.glitch || 0),
      shocks: state.shocks.map(q => { const k = q.t / q.life; return [0.5 + (q.x - cam.x) / view.w, 0.5 - (q.y - cam.y) / view.h, k * 0.75, q.power * (1 - k)]; }),
    });
  }
}
