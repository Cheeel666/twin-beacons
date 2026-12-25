'use strict';
/* =====================================================================
   The Twin: a copy of a hero that repeats the hero's last seconds
   Each hero has a "tape". It remembers places (f, about 20 per second) and events (e: attacks, abilities, gadgets).
   ===================================================================== */
const memoryOf = h => (mod(h, 'memory') ? 8 : TWIN.memory);
const twinPower = h => (mod(h, 'perfect') ? 0.9 : TWIN.power);
const twinCdOf = h => TWIN.cd * (mod(h, 'memory') ? 0.8 : 1) * (art(h, 'watch') ? 0.85 : 1);
const liveTwin = h => h.twins.find(t => t.alive);

function recordTape(h) {
  const f = h.tape.f, e = h.tape.e, t = state.time, old = t - memoryOf(h);
  if (!f.length || t - f[f.length - 1].t >= 0.045) f.push({ t, x: h.x, y: h.y, a: h.facing, m: h.moving || !!h.dash });
  while (f.length > 2 && f[1].t < old) f.shift();
  while (e.length && e[0].t < old) e.shift();
}
function noteEvent(h, kind, data) {
  if (!h.tape) return;
  h.tape.e.push(Object.assign({ t: state.time, kind }, data));
  if (h.guest) forPlayer(h, () => tapeMark(kind, data.i || 0, kind === 'attack' && !data.tgt));
}
// The tape of a friend is at the host. The friend's computer gets only these small notes, to draw the tape on the screen.
// aimed: a free shot, not one at a ghoul.
function tapeMark(kind, i, aimed) {
  const p = state.player;
  if (net.role !== 'guest' || !p) return;
  if (kind === 'swap') { p.swaps++; return; }
  if (kind === 'cast') p.casts++;
  p.tape.e.push({ t: state.time, kind, i, tgt: aimed ? null : {} });
}
// For an ability the tape also remembers which enemy hero was the target, so the Twin can aim at the same one.
function noteCast(h, i, ax, ay) {
  let foe = null, bd = 260;
  for (const o of state.heroes) if (o.alive && o.team !== h.team && !o.hidden) { const d = Math.hypot(o.x - ax, o.y - ay); if (d < bd) { bd = d; foe = o; } }
  noteEvent(h, 'cast', { i, ax, ay, foe });
}

function twinProblem(h) {
  if (h.twinCd > 0) return `Your Twin is ready in ${Math.ceil(h.twinCd * (state.rules.cd || 1))} seconds.`;
  const f = h.tape.f;
  return f.length < 2 || state.time - f[0].t < 1.5 ? 'Your Twin has nothing to repeat yet.' : '';
}
// First press: the Twin comes out. Second press: change places with it.
function useTwin(h) {
  if (!h.alive || h.gone || stunned(h) || closed(h, 'twin', 'Your Twin')) return false;
  const live = liveTwin(h);
  if (live) return swapTwin(h, live);
  const problem = twinProblem(h);
  if (problem) { forPlayer(h, () => { toast(problem); sfx('deny'); }); return false; }
  if (h.recall) cancelRecall(h);
  h.twins = [makeTwin(h, 0)];
  if (mod(h, 'crowd')) h.twins.push(makeTwin(h, 1.2));
  h.twinCd = twinCdOf(h); h.twinUsed++;
  sfxAt('twin', h);
  return true;
}
function makeTwin(h, wait) {
  const from = state.time - memoryOf(h), frames = h.tape.f.slice(), events = h.tape.e.filter(e => e.t >= from), f = frames[0], u = baseUnit('twin', h.team, f.x, f.y, h.r);
  Object.assign(u, {
    type: 'twin', owner: h, def: h.def, look: h.look, level: h.level, items: [], cds: [0, 0, 0, 0], gadget: h.gadget, armorMul: h.armorMul, scale: h.scale,
    maxHp: Math.round(h.maxHp * TWIN.hp), dmg: h.dmg * twinPower(h), spellPower: twinPower(h) * (1 + h.spellPower) - 1, mana: 0, maxMana: 1,
    range: h.range, projSpeed: h.projSpeed, atkCd: h.atkCd, asBonus: 0, speed: h.speed, facing: f.a,
    frames, events, start: f.t, clock: -wait, len: state.time - f.t, fi: 0, ei: 0, dash: null, recall: null,
  });
  u.hp = u.maxHp;
  state.units.push(u);
  fxRing(f.x, f.y, 110, 16, 0.4, TEAM[h.team].light, 6); fxPillar(f.x, f.y, TEAM[h.team].main);
  return u;
}
function updateTwin(u, dt) {
  u.swing = Math.max(0, u.swing - dt);
  if (stunned(u)) return;                    // a stun also stops the replay
  u.clock += dt;
  if (u.clock < 0) return;
  const t = u.start + u.clock, f = u.frames;
  while (u.fi < f.length - 2 && f[u.fi + 1].t <= t) u.fi++;
  const a = f[u.fi], b = f[u.fi + 1] || a, k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 1, far = Math.hypot(b.x - a.x, b.y - a.y) > 150;
  const x = far ? b.x : lerp(a.x, b.x, k), y = far ? b.y : lerp(a.y, b.y, k);
  if (far && Math.hypot(u.x - x, u.y - y) > 150) fxGhost(u);
  u.walk += Math.min(30, Math.hypot(x - u.x, y - u.y)); u.x = x; u.y = y; u.moving = b.m; u.facing = b.a;
  if (u.dash) {
    const d = u.dash;
    if (d.cut) for (const o of state.units.slice()) if (o.alive && o.team !== u.team && isSoft(o) && !d.hit.has(o) && dist(o, u) <= o.r + u.r + 22) { d.hit.add(o); cutHit(u, o, d); }
    d.t -= dt;
    if (d.t <= 0) { u.dash = null; if (d.onEnd) d.onEnd(); }
  }
  while (u.ei < u.events.length && u.events[u.ei].t <= t) twinPlay(u, u.events[u.ei++]);
  if (u.alive && u.clock >= u.len) { u.alive = false; twinGone(u, true); }
}
function twinPlay(u, e) {
  if (e.kind === 'attack') {
    let t = e.tgt;
    u.atkTimer = 0;
    if (t && (!t.alive || t.invulnerable || !sees(u.team, t) || !canHit(u, t))) t = nearestEnemy(u, u.range, false, true);
    if (t) tryAttack(u, t); else heroAttack(u, e.a, null);          // an aimed shot flies in the same direction again
    return;
  }
  if (e.kind === 'gadget') { if (u.gadget !== 'blink') GADGETS[u.gadget].cast(u, e.ax, e.ay); return; }
  const ab = u.def.abilities[e.i], a = ab.ai;
  let x = e.ax, y = e.ay;
  if (e.foe && e.foe.alive && !e.foe.hidden && dist(u, e.foe) < (a.range || a.radius || 400) + 120) { const p = predict(e.foe, a.speed ? dist(u, e.foe) / a.speed : (a.delay || 0) * 0.6); x = p.x; y = p.y; }
  if (ab.ready && ab.ready(u, x, y)) return;
  u.castAt = state.time;
  ab.cast(u, x, y);
}
// The Twin disappears. ended: its time was over (nobody destroyed it).
function twinGone(u, ended) {
  const h = u.owner;
  fxGhost(u, true); fxSparks(u.x, u.y, TEAM[u.team].light, 10, 240, 4);
  state.fx.push({ type: 'glitch', x: u.x, y: u.y, r: u.r * 1.3, life: 0.35, t: 0, color: TEAM[u.team].main });
  if (ended && h.alive && mod(h, 'bomb')) twinBlast(h, u.x, u.y);
}
function twinBlast(h, x, y) {
  spawnAoe({ src: h, x, y, r: TWIN.radius * (mod(h, 'bomb') ? 1.55 : 1), delay: TWIN.delay, dmg: TWIN.blast(h), slow: 0.35, slowDur: 1.2, color: TEAM[h.team].rgb, style: 'twin', big: mod(h, 'bomb') });
}
function swapTwin(h, u) {
  if (state.time - u.born < 0.25 || u.clock < 0) return false;
  dodgeCheck(h);
  const x = h.x, y = h.y, p = freeSpot(u.x, u.y, 26);
  fxGhost(h); fxGhost(u); fxBeam(x, y, p.x, p.y, TEAM[h.team].light, 9, 0.35);
  h.x = h.px = p.x; h.y = h.py = p.y; h.nav = null; h.dash = null; h.moveTarget = null; h.amove = null;
  if (h.recall) cancelRecall(h);
  u.x = x; u.y = y; u.alive = false;
  fxRing(p.x, p.y, 90, 20, 0.3, '#ffffff', 6); shockwave(p.x, p.y, 0.4);
  twinBlast(h, x, y); getLoud(h); h.swaps++;
  addFlow(h, 6); forPlayer(h, () => { kick(0.05, 0); tapeMark('swap', 0, false); });
  sfxAt('swap', h);
  return true;
}
// Mod "Borrowed Time": jump back to the place of 5 seconds ago.
function restoreBackup(h) {
  const f = h.tape.f[0] || h, p = freeSpot(f.x, f.y, 26);
  h.backupAt = state.time; h.hp = h.maxHp * 0.35;
  fxGhost(h, true); fxBeam(h.x, h.y, p.x, p.y, '#b9e6da', 12, 0.5);
  h.x = h.px = p.x; h.y = h.py = p.y; h.nav = null; h.dash = null; h.moveTarget = null; h.attackTarget = null;
  for (const b of h.buffs) if (b.stun || b.slow || b.dot) b.t = 0;
  addBuff(h, { id: 'restart', dur: 0.8, immune: true });
  fxRing(p.x, p.y, 10, 200, 0.6, '#b9e6da', 10); shockwave(p.x, p.y, 0.8); sfxAt('revive', h);
  forPlayer(h, () => { toast('Borrowed Time: you jumped back in time.', 'good'); slowTime(0.4); });
}

/* ---------- close calls: a dash, a jump or a swap in the last moment ---------- */
function dodgeCheck(h) {
  const f = h.flow;
  if (!isPerson(h) || !h.alive || state.time - f.closeAt < 1.2) return;
  const near = state.aoes.some(a => a.team !== h.team && a.delay - a.t < 0.5 && Math.hypot(h.x - a.x, h.y - a.y) < a.r + h.r * 0.6)
    || state.projectiles.some(p => {
      if (p.type !== 'line' || p.basic || p.team === h.team || p.hit.has(h.id)) return false;
      const dx = h.x - p.x, dy = h.y - p.y, along = dx * p.dx + dy * p.dy;
      return along > 0 && along < Math.min(p.speed * 0.42, p.range - p.traveled + 40) && Math.abs(dx * p.dy - dy * p.dx) < p.radius + h.r + 12;
    })
    || (trainNear(h, 0.45) && Math.abs(h.x - trackX(h.y)) < TRAIN.half + h.r);
  if (!near) return;
  f.closeAt = state.time; f.closeCalls++;
  h.twinCd = Math.max(0, h.twinCd - 6);
  addFlow(h, 20);
  forPlayer(h, () => { slowTime(0.45); kick(0.06, 0); addText(h.x, h.y - h.r - 64, 'Close call!', '#b9e6da', 32, true); sfx('close'); if (f.closeCalls >= 5) setFlag('dodge'); });
}

/* ---------- how bots use it ---------- */
function aiTwin(h, foe, dFoe, close) {
  const cfg = h.ai.cfg, live = liveTwin(h);
  if (live) {
    const d = close ? dist(h, close) : Infinity;
    if (h.hp < h.maxHp * 0.42 && d < 520 && dist(live, close) > d + 160 && !enemyTowerThreat(h, live, 30) && Math.random() < cfg.cast * 0.45) useTwin(h);
    return;
  }
  if (h.level < UNLOCK.twin || h.twinCd > 0 || !foe || dFoe > h.range + 330 || Math.random() > cfg.cast * 0.5) return;
  const worth = h.tape.e.reduce((n, e) => n + (e.kind === 'cast' ? 2 : e.kind === 'gadget' ? 1 : e.tgt ? 0.5 : 1), 0);
  if (worth >= (h.ai.fighting || h.ai.retreat ? 4 : 7)) useTwin(h);
}
