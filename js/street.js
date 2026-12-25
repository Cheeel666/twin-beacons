'use strict';
/* =====================================================================
   Street rules: pacts (mods), Swing (flow), the Night Express, the Night Shift
   ===================================================================== */
const mod = (h, id) => !!h && !!h.mods && h.mods.includes(id);

/* ---------- mods: choosing ---------- */
function rollMods(h, n) {
  const out = [], noTwin = !h.mods.some(id => MODS[id].twin);
  while (out.length < n) {
    // from the second choice on, one card is always about the Twin, until you have one
    const list = Object.keys(MODS).filter(id => !h.mods.includes(id) && !out.includes(id) && !(noTwin && h.mods.length && !out.length && !MODS[id].twin));
    if (!list.length) break;
    let r = Math.random() * list.reduce((s, id) => s + TIERS[MODS[id].tier].weight, 0), got = list[list.length - 1];
    for (const id of list) { r -= TIERS[MODS[id].tier].weight; if (r <= 0) { got = id; break; } }
    out.push(got);
  }
  return shuffled(out);
}
function addMod(h, id) {
  if (!id || h.mods.includes(id)) return;
  h.mods.push(id); recomputeStats(h);
  fxRing(h.x, h.y, 20, 150, 0.6, TIERS[MODS[id].tier].color, 8);
}
// A bot takes a mod at once. A real player gets three to choose from (h.offer).
function giveModPick(h) {
  if (h.ai) { addMod(h, rollMods(h, 1)[0]); return; }
  h.modPicks++; if (!h.offer) nextOffer(h);
}
function nextOffer(h) {
  h.offer = h.modPicks ? rollMods(h, 3) : null;
  if (h.offer && !h.offer.length) { h.offer = null; h.modPicks = 0; }          // this hero has all mods
}
function pickMod(h, id) {
  if (!h.modPicks || !h.offer || !h.offer.includes(id)) return false;
  h.modPicks--; addMod(h, id); nextOffer(h);
  return true;
}

/* ---------- mods: what they do ---------- */
function modAttack(h, tgt) {
  if (mod(h, 'hot') && isSoft(tgt)) addBuff(tgt, { id: 'hot', dur: 3.05, dot: Math.min(tgt.maxHp * 0.035, 24 + 6 * h.level) / 3, src: h });
  if (mod(h, 'ricochet') && isSoft(tgt)) {
    let best = null, bd = 380;
    for (const u of state.units) if (u !== tgt && u.alive && u.team !== h.team && isSoft(u) && sees(h.team, u) && (u.team !== ROGUE || u.angry)) { const d = dist(u, tgt); if (d < bd) { bd = d; best = u; } }
    if (best) state.projectiles.push({ type: 'homing', src: h, tgt: best, dmg: h.dmg * 0.6, extra: 0, bounce: true, team: h.team, speed: 1250, look: h.def.id, color: h.look.accent, x: tgt.x, y: tgt.y, a: 0 });
  }
  if (mod(h, 'boom') && ++h.boomN >= 4) {
    h.boomN = 0;
    blast({ src: h, x: tgt.x, y: tgt.y, r: 150, dmg: h.dmg * 0.55 + 14 });
    fxExplode(tgt.x, tgt.y, 74, '#ff8a2e'); sfxAt('boom', tgt);
  }
  if (mod(h, 'double') && tgt.alive && Math.random() < 0.25) { dealDamage(h, tgt, h.dmg * 0.7, 'attack'); fxSlash(h, tgt, true); }
}
function modCast(h, i) {
  if (mod(h, 'zapper')) chainLightning(h, h, null, 24 + 7 * h.level, 3, 1, 'proc');
  if (mod(h, 'reload') && Math.random() < 0.25) { h.cds[i] = Math.min(h.cds[i], 0.5); forPlayer(h, () => addText(h.x, h.y - h.r - 50, 'Free!', '#b9e6da', 28, true)); }
}
function modLastHit(h, u) {
  if (mod(h, 'chain')) spawnAoe({ src: h, x: u.x, y: u.y, r: 135, delay: 0.13, dmg: 32 + 10 * h.level, color: '255,138,46', style: 'pop' });
  if (mod(h, 'loot') && Math.random() < 0.13) state.powers.push({ x: u.x, y: u.y, type: pick(POWER_TYPES), once: true, born: state.time, until: state.time + 14, at: Infinity });
}
// Pact "Ghost Trail": a list of short lines. Enemies who stand on one get hurt.
function layTrails() {
  const t = state.time, list = state.trails;
  for (const h of state.heroes) {
    if (!h.alive || !mod(h, 'trail')) { h.trailAt = null; continue; }
    const p = h.trailAt, d = p ? Math.hypot(h.x - p.x, h.y - p.y) : Infinity;
    if (d < 34) continue;
    if (d < 420) list.push({ h, x: p.x, y: p.y, x2: h.x, y2: h.y, until: t + 3 });
    h.trailAt = { x: h.x, y: h.y };
  }
  while (list.length && list[0].until < t) list.shift();
}
function updateTrails() {
  layTrails();
  const t = state.time, list = state.trails;
  if (!list.length || t < (state.trailTick || 0)) return;
  state.trailTick = t + 0.35;
  for (const u of state.units.slice()) {
    if (!u.alive || !isSoft(u) || (u.team === ROGUE && !u.angry)) continue;
    const s = list.find(q => {
      if (q.h.team === u.team) return false;
      const dx = q.x2 - q.x, dy = q.y2 - q.y, k = clamp(((u.x - q.x) * dx + (u.y - q.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      return Math.hypot(u.x - q.x - dx * k, u.y - q.y - dy * k) < u.r + 12;
    });
    if (s) { dealDamage(s.h, u, 9 + 3.2 * s.h.level, 'proc'); fxSparks(u.x, u.y, s.h.look.accent, 3, 160, 4); }
  }
}

/* =====================================================================
   Flow (only for real players, everybody has their own)
   ===================================================================== */
function addFlow(h, v) {
  const f = h.flow;
  if (!isPerson(h) || !h.alive || h.level < UNLOCK.swing) return;
  f.v = Math.min(112, f.v + v); f.last = state.time;
  const rank = FLOW.reduce((n, r, i) => (f.v >= r.at ? i : n), 0);
  if (rank > f.rank) { f.rank = rank; forPlayer(h, () => rankUp(rank)); }
}
function rankUp(rank) { sfx('rank' + rank); if (rank === 4) { setFlag('unreal'); say('Possessed'); } }
function flowHit(h, type) {
  const f = h.flow;
  if (type === 'dot' || type === 'proc' || state.time - f.hitAt < 0.18) return;
  f.hitAt = state.time; addFlow(h, type === 'spell' ? 5 : 2.6);
}
function flowLastHit(h) {
  const f = h.flow;
  f.chain = state.time - f.chainAt < 6 ? f.chain + 1 : 1; f.chainAt = state.time;
  h.twinCd = Math.max(0, h.twinCd - 0.6);
  addFlow(h, 5 + Math.min(5, f.chain)); forPlayer(h, () => sfx('note', f.chain));
}
function updateFlow(dt) {
  for (const h of state.heroes) {
    const f = h.flow;
    if (!h.alive) { f.v = 0; f.rank = 0; f.chain = 0; continue; }
    if (state.time - f.last > 4.5) f.v = Math.max(0, f.v - 11 * dt);
    if (f.rank && f.v < FLOW[f.rank].at - 8) f.rank--;
  }
}

/* =====================================================================
   The Night Express
   ===================================================================== */
// Is the train here, or does it come in the next seconds?
const trainSoon = () => state.train.on || state.train.warned;
const trainStart = r => (r.dir > 0 ? -200 : WORLD_H + 200);
function trainNear(u, sec) {
  const r = state.train;
  if (r.on) { const d = (u.y - r.y) * r.dir; return d < TRAIN.speed * sec && d > -TRAIN.length; }
  return r.at - state.time + ((r.dir > 0 ? u.y : WORLD_H - u.y) + 200) / TRAIN.speed < sec;
}
function updateTrain(dt) {
  const r = state.train, t = state.time;
  if (!r.on) {
    if (!r.warned && t > r.at - TRAIN.warn) {
      r.warned = true; sfxAt('bell', { x: MID_X, y: LANE_MID_Y });
      for (const h of state.heroes) if (h.alive && Math.abs(h.x - MID_X) < 520) forPlayer(h, () => toast('The Night Express is coming. Stay off the track!', 'bad'));
    }
    if (t < r.at) return;
    r.on = true; r.hit.clear(); r.y = trainStart(r);
    sfxAt('train', { x: MID_X, y: LANE_MID_Y });
  }
  r.y += r.dir * TRAIN.speed * dt;
  const tail = r.y - r.dir * TRAIN.length, lo = Math.min(r.y, tail), hi = Math.max(r.y, tail);
  for (const u of state.units.slice()) {
    if (!u.alive || !isSoft(u) || u.kind === 'boss' || u.dash || r.hit.has(u) || u.y < lo - u.r || u.y > hi + u.r) continue;
    const dx = u.x - trackX(u.y);
    if (Math.abs(dx) > TRAIN.half + u.r * 0.55) continue;
    r.hit.add(u); u.trainAt = t;
    const side = Math.sign(dx) || 1, big = u.type === 'warden' || u.type === 'rider';
    fxSparks(u.x, u.y, '#ffe9a8', 18, 620, 7); fxRing(u.x, u.y, 10, 120, 0.3, '#ffffff', 8); sfxAt('trainHit', u);
    dealDamage(null, u, u.kind === 'hero' ? u.maxHp * TRAIN.hero : big ? u.maxHp * TRAIN.big : 99999, 'true');
    if (!u.alive || big) continue;
    const q = freeSpot(trackX(u.y) + side * (TRAIN.half + u.r + 110), u.y + r.dir * 70, 26);
    u.x = u.px = q.x; u.y = u.py = q.y; u.nav = null;
    addBuff(u, { id: 'stun', dur: 0.6, stun: true });
    forPlayer(u, () => { kick(0, 0.7); hitStop(0.08); toast('The Night Express hit you!', 'bad'); });
  }
  if ((tail - (r.dir > 0 ? WORLD_H : 0)) * r.dir > 200) { r.on = false; r.warned = false; r.at = t + TRAIN.again; r.dir = -r.dir; }
}
// Bots stay off the track when the bells ring. Better bots notice it more often.
function aiTrainCare(h) {
  const r = state.train, ai = h.ai;
  if (!trainSoon()) return;
  if (ai.trainAt !== r.at) { ai.trainAt = r.at; ai.trainOk = Math.random() < 0.45 + ai.cfg.dodge * 0.55; }
  const dx = h.x - trackX(h.y);
  if (!ai.trainOk || Math.abs(dx) > 330) return;
  const side = Math.sign(dx) || (h.team === DAWN ? -1 : 1), edge = trackX(h.y) + side * 190, goal = h.moveTarget || (h.attackTarget && !inRange(h, h.attackTarget) ? h.attackTarget : null);
  if (Math.abs(dx) < 130) goTo(h, edge, h.y);
  else if (goal && (goal.x - trackX(goal.y)) * side < 120) { h.attackTarget = null; h.moveTarget = null; }
}

/* =====================================================================
   The Night Shift
   ===================================================================== */
const newNight = () => ({ wave: 0, on: false, next: 14, time: 0, left: 0, queue: [], spawnT: 0, kills: 0 });
const NIGHT_SKILL = { easy: 0.75, normal: 1, hard: 1.25, chrome: 1.5 };
function updateNight(dt) {
  const n = state.night;
  if (!n.on) {
    const was = Math.ceil(n.next);
    n.next -= dt;
    if (n.next < 4 && Math.ceil(n.next) !== was && n.next > 0) sfx('tick');
    if (n.next > 0) return;
    const team = state.size > 1;
    n.wave++; n.on = true; n.time = 0; n.queue.push(...NIGHT.list(n.wave, team));
    const hunters = NIGHT.hunters(n.wave, team);
    for (let i = 0; i < hunters; i++) addHunter(n.wave, i);
    announce(`Wave ${n.wave}`, hunters ? (hunters > 1 ? `${hunters} enemy heroes come with it` : 'An enemy hero comes with it') : n.wave % 5 === 0 ? 'A Warden leads them' : n.wave === 3 ? 'Now they use the north and the south road' : n.wave === 6 ? 'Now they come on all three roads' : 'Protect the Beacon', n.wave % 5 === 0 || hunters ? 'bad' : 'dark');
  }
  n.time += dt; n.spawnT -= dt;
  if (n.queue.length && n.spawnT <= 0) { n.spawnT = Math.max(0.12, 0.4 - n.wave * 0.012); nightSpawn(n.queue.shift(), n.wave); }
  n.left = n.queue.length;
  for (const u of state.units) if (u.alive && u.team === DUSK && (u.kind === 'creep' || u.kind === 'hero')) n.left++;
  if (n.left && n.time < NIGHT.limit) return;
  n.on = false;
  if (n.left) { n.next = 0.5; return; }          // too slow: the next wave comes at once
  n.next = NIGHT.pause;
  const b = state.struct[DAWN].beacon, prize = 70 + 22 * n.wave;
  b.hp = Math.min(b.maxHp, b.hp + b.maxHp * 0.06);
  for (const h of state.heroes) if (h.team === DAWN) { earn(h, prize); if (h.level > UNLOCK.pact && n.wave % 2) giveModPick(h); }
  announce(`Wave ${n.wave} cleared`, `+${prize} dollars. Your Beacon repairs itself a little`, 'good');
}
function nightSpawn(type, wave) {
  const x = NIGHT.spawnX + rand(0, 160), off = rand(-80, 80), lane = pick(NIGHT.lanes(wave)), k = NIGHT.grow(wave) * (NIGHT_SKILL[state.diff] || 1) * (state.size > 1 ? NIGHT.tough : 1), c = makeCreep(type, DUSK, x, laneY(x, lane) + off, off, lane);
  c.maxHp = c.hp = Math.round(c.maxHp * k * (type === 'warden' ? 0.8 : 1)); c.dmg *= Math.pow(k, 0.8); c.gold = Math.round(c.gold * 0.8);
  if (type === 'melee' || type === 'scrap') c.speed *= 1 + Math.min(0.3, wave * 0.012);
  fxRing(c.x, c.y, 50, 10, 0.3, TEAM[DUSK].main, 4);
}
function addHunter(wave, i) {
  const used = state.heroes.filter(h => h.alive).map(h => h.def.id), free = HERO_IDS.filter(o => !used.includes(o) && o !== 'medic'), id = pick(free.length ? free : HERO_IDS.filter(o => o !== 'medic'));
  const h = makeHero(id, DUSK, DIFFS[state.diff] || DIFFS.normal, i, { level: Math.min(MAX_LEVEL, 2 + Math.round(wave * 0.9)) });
  h.oneLife = true; h.gold = 400 * wave;
  for (let k = 0; k < 6; k++) { const it = nextBuy(h, h.def.build); if (!it) break; const { price, bag } = priceOf(h, it); h.gold -= price; h.items = [...bag, it]; recomputeStats(h); }
  h.hp = h.maxHp; h.mana = h.maxMana; h.x = h.px = NIGHT.spawnX + 260 + i * 60; h.y = h.py = laneY(h.x) + (i - 1) * 80;
  state.heroes.push(h); state.units.push(h);
}
