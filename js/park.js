'use strict';
/* =====================================================================
   The Old Park: artifacts, the black market, altars, and everything that happens there
   (money coffins, the bank truck, the Headless Horseman, the Midnight Parade, the blood moon, falling stars).
   Places and numbers are in data.js (PARK, STORES, ALTARS, ARTIFACTS, WARES). The pictures are in forest.js.
   ===================================================================== */
const art = (h, id) => !!h.arts && h.arts.includes(id);
// pace: 0.5 means that everything comes two times sooner. night: the Night Shift has no fight for altars, and nobody drives on the roads.
function newPark(pace, night) {
  const first = k => PARK[k].first * pace;
  return {
    pace, night: !!night, told: {},
    altars: ALTARS.map(a => ({ x: a.x, y: a.y, r: a.r, owner: -1, by: -1, k: 0 })), altarAt: night ? Infinity : first('altar'), altarTick: 0,
    chest: { on: false, x: 0, y: 0, k: 0, at: first('chest') },
    truck: { at: night ? Infinity : first('truck') }, rider: { at: night ? Infinity : first('rider') },
    parade: { on: false, at: night ? Infinity : first('parade'), lane: 1, dir: 1, tick: 0 },
    peddler: { until: -1, x: 0, y: 0, goods: [], at: first('peddler') },
    moon: { at: first('moon'), until: -1 }, stars: { at: first('stars'), until: -1, next: 0 },
  };
}
const moonUp = () => state.time < state.park.moon.until;
const parkOpen = kind => state.time >= PARK[kind].first * state.park.pace;
// The first time something comes, everybody gets a big title. Later only a short message.
function parkNews(key, title, sub, kind, again) {
  const p = state.park;
  if (!p.told[key]) { p.told[key] = true; announce(title, sub, (kind || '') + ' small'); } else if (again) toast(again, kind === 'bad' ? 'bad' : undefined);
}
const awayFrom = (spot, r) => state.heroes.every(h => !h.alive || dist(h, spot) > r);
const drop = (x, y, type, sec) => { const q = freeSpot(x, y, 20); state.powers.push({ x: q.x, y: q.y, type, once: true, born: state.time, until: state.time + sec, at: Infinity }); };
const parkSide = p => `${p.y < LANE_MID_Y ? 'north' : 'south'} park`;

/* =====================================================================
   Shops in the park
   ===================================================================== */
const shopPlaces = () => (state.time < state.park.peddler.until ? [...STORES, { kind: 'peddler', x: state.park.peddler.x, y: state.park.peddler.y, r: 170 }] : STORES);
const storeOpen = s => s.kind === 'peddler' || parkOpen(s.kind);
// The shop where this hero stands now.
const storeAt = h => (h.alive && shopPlaces().find(s => dist(h, s) < s.r + 20 && storeOpen(s))) || null;
const artPrice = (id, s) => Math.round(ARTIFACTS[id].cost * (s && s.kind === 'peddler' ? PARK.peddler.cut : 1) / 10) * 10;
function artProblem(h, id) {
  const s = storeAt(h);
  if (h.arts.includes(id)) return 'You already have this artifact.';
  if (!s || s.kind === 'tiger') return 'Artifacts are sold only at the wagon of Madame Zora in the park.';
  if (s.kind === 'peddler' && !state.park.peddler.goods.includes(id)) return 'The Night Peddler does not have this one today.';
  if (h.arts.length >= ART_SLOTS) return `You can carry only ${ART_SLOTS} artifacts. Sell one first.`;
  const price = artPrice(id, s);
  return h.gold < price ? `You need ${Math.ceil(price - h.gold)} more dollars.` : '';
}
function buyArt(h, id) {
  if (artProblem(h, id)) return false;
  h.gold -= artPrice(id, storeAt(h)); h.arts = [...h.arts, id]; recomputeStats(h);
  fxRing(h.x, h.y, 20, 170, 0.7, STORE.zora.color, 9); fxPillar(h.x, h.y, STORE.zora.color); fxSparks(h.x, h.y, STORE.zora.color, 20, 300, 5);
  return true;
}
const artSell = id => Math.round(ARTIFACTS[id].cost * 0.5);
function sellArt(h, slot) {
  const id = h.arts[slot], s = storeAt(h);
  if (!id || !s || s.kind === 'tiger') return false;
  h.arts = h.arts.filter(a => a !== id); if (id === 'skull') h.souls = 0;
  h.gold += artSell(id); recomputeStats(h);
  return true;
}
const wareWait = (h, id) => Math.max(0, (h.wares[id] || 0) - state.time);
function wareProblem(h, id) {
  const w = WARES[id], s = storeAt(h);
  if (!s || s.kind !== 'tiger') return 'You can buy this only at The Blind Tiger in the park.';
  if (wareWait(h, id) > 0) return `Sold out. Come back in ${Math.ceil(wareWait(h, id))} seconds.`;
  if (h.gold < w.cost) return `You need ${Math.ceil(w.cost - h.gold)} more dollars.`;
  return (w.problem && w.problem(h)) || '';
}
function buyWare(h, id) {
  if (wareProblem(h, id)) return false;
  h.gold -= WARES[id].cost; h.wares[id] = state.time + WARES[id].cd;
  WARES[id].use(h);
  return true;
}

/* =====================================================================
   What the artifacts do
   ===================================================================== */
const foesAround = (h, r) => state.units.filter(u => u.alive && u.team !== h.team && isSoft(u) && sees(h.team, u) && (u.team !== ROGUE || u.angry) && dist(u, h) < r + u.r);
// Every artifact with a clock: true if it works now. sec: the time until the next one
function artReady(h, id, sec) { if (state.time < (h.artAt[id] || 0)) return false; h.artAt[id] = state.time + sec; return true; }
const WISPS = 3, WISP_R = 118;
const wispSpot = (h, i, t) => ({ x: h.x + Math.cos(t * 2.3 + i * TAU / WISPS) * WISP_R, y: h.y + Math.sin(t * 2.3 + i * TAU / WISPS) * WISP_R });
function artTick(h, dt) {
  const L = h.level;
  if (art(h, 'dime')) earn(h, 1.5 * dt);
  if (art(h, 'fern') && inPark(h.x, h.y)) heal(h, h.maxHp * 0.02 * dt, true);
  if (art(h, 'lantern') && !h.hidden && state.time >= (h.artAt.lantern || 0)) {
    h.artAt.lantern = state.time + 0.4;
    for (const u of foesAround(h, WISP_R + 26)) if (dist(u, h) > WISP_R - 60 - u.r) { dealDamage(h, u, 9 + 2.6 * L, 'proc'); fxSparks(u.x, u.y, '#8fd6ff', 3, 170, 4); }
  }
  if (art(h, 'raven') && !h.hidden && state.time >= (h.artAt.raven || 0)) {
    const t = foesAround(h, 470).sort((a, b) => dist(a, h) - (a.kind === 'hero' ? 200 : 0) - dist(b, h) + (b.kind === 'hero' ? 200 : 0))[0];
    if (t) {
      h.artAt.raven = state.time + 1.5;
      state.projectiles.push({ type: 'homing', src: h, tgt: t, dmg: 20 + 6 * L, extra: 0, bounce: true, team: h.team, speed: 820, look: 'raven', color: '#c9d4e8', x: h.x, y: h.y - 50, a: 0 });
    }
  }
  if (art(h, 'bell') && state.time >= (h.artAt.bell || 0) && foesAround(h, 270).length) {
    h.artAt.bell = state.time + 6;
    blast({ src: h, x: h.x, y: h.y, r: 290, dmg: 34 + 9 * L, slow: 0.3, slowDur: 1.4 });
    fxRing(h.x, h.y, 20, 290, 0.6, '#7fe0c0', 12); fxRing(h.x, h.y, 10, 200, 0.45, '#d8fff0', 6); sfxAt('toll', h);
  }
  if (art(h, 'comet') && state.time >= (h.artAt.comet || 0)) {
    const t = nearestFoe(h, h.team);
    if (t && dist(t, h) < 700) {
      h.artAt.comet = state.time + 9;
      const q = predict(t, 0.5); spawnAoe({ src: h, x: q.x, y: q.y, r: 120, delay: 0.85, dmg: 70 + 17 * L, color: '150,205,255', style: 'star' });
    }
  }
  if (art(h, 'flute') && artReady(h, 'flute', 0.5)) for (const u of state.units) if (u.alive && u.kind === 'creep' && u.team === h.team && dist(u, h) < 430) addBuff(u, { id: 'flute', dur: 1.2, power: 0.4, haste: 0.2 });
}
function artLastHit(h) {
  if (art(h, 'skull') && h.souls < 60) { h.souls++; recomputeStats(h); }
  if (art(h, 'chalice')) heal(h, h.maxHp * 0.03, true);
}
function hollowMask(h) {
  if (!art(h, 'mask') || h.hp > h.maxHp * 0.35 || !artReady(h, 'mask', 45)) return;
  addBuff(h, { id: 'mask', dur: 2.5, stealth: true, haste: 0.3 }); h.lastLoudAt = -99;
  fxSmoke(h.x, h.y, 8, 70, false); fxRing(h.x, h.y, 90, 20, 0.4, '#e8e2f4', 6); sfxAt('cloak', h);
}
function phoenix(h) {
  h.respawn *= 0.5;
  blast({ src: h, x: h.x, y: h.y, r: 260, dmg: 90 + 22 * h.level });
  fxExplode(h.x, h.y, 170, '#ff8a2e'); fxRing(h.x, h.y, 30, 260, 0.6, '#ffd27a', 12); fxPillar(h.x, h.y, '#ffb050'); sfxAt('boom2', h);
}

/* =====================================================================
   Camps and monsters that walk over the map
   ===================================================================== */
function teamNear(killer, u, fn) { for (const h of state.heroes) if (h.alive && h.team === killer.team && dist(h, u) < SHARE_RANGE) fn(h); }
// The last monster of a camp gives something to everybody near it. The Golem is in killUnit.
function campPrize(u, killer) {
  if (u.type === 'widow') teamNear(killer, u, h => { addBuff(h, { id: 'silk', dur: 40, shield: h.maxHp * 0.2 }); forPlayer(h, () => toast('Coat of silk: a shield for 20% of your health.', 'good')); });
  if (u.type === 'hound' && u.camp && !u.camp.units.some(o => o !== u && o.alive)) teamNear(killer, u, h => { addBuff(h, { id: 'howl', dur: 60, haste: 0.08 }); forPlayer(h, () => toast('The howl: you run 8% faster for 60 seconds.', 'good')); });
}
// The Horseman rides around both parks. The long trails of the four quarters make one ring.
const RIDE = (() => { const a = HALF_TRAILS[0], b = HALF_TRAILS[5], back = t => t.map(([x, y]) => [WORLD_W - x, WORLD_H - y]); return [...a, ...back(b).reverse().slice(1), ...back(a), ...b.slice().reverse().slice(1)].map(([x, y]) => ({ x, y })); })();
function sendRider() {
  const i = RIDE.findIndex(q => q.x === MID_X), j = RIDE.findLastIndex(q => q.x === MID_X), at = Math.random() < 0.5 ? i : j, s = RIDE[at];
  const u = makeNeutral('rider', s.x, s.y, { x: s.x, y: s.y });
  Object.assign(u, { roam: 'rider', leg: at + 1, turn: Math.random() < 0.5 ? 1 : -1, leaveAt: state.time + PARK.rider.stay, huntAt: 0 });
  fxExplode(s.x, s.y, 90, '#7dff9a'); sfxAt('gallop', s);
  parkNews('rider', 'The Headless Horseman', 'He rides around the park. Break him for a big prize', 'rogue', `The Headless Horseman rides again. He starts at the canal, in the ${parkSide(s)}.`);
}
function sendTruck() {
  const lane = pick([0, 2]), dir = pick([1, -1]), x = dir > 0 ? 1750 : WORLD_W - 1750;
  const u = makeNeutral('truck', x, laneY(x, lane), { x, y: laneY(x, lane) });
  Object.assign(u, { roam: 'truck', lane, dir, facing: dir > 0 ? 0 : Math.PI });
  sfxAt('honk', u); fxSmoke(x, u.y, 5, 60, true);
  parkNews('truck', 'A bank truck is on the road', `It drives down the ${LANE_NAMES[lane]} road. Break it open and take the money`, '', `A bank truck drives down the ${LANE_NAMES[lane]} road.`);
}
function updateRoamer(u, dt) {
  const t = state.time;
  if (u.roam === 'truck') {
    u.speed = PARK.truck.speed * (u.angry ? 1.35 : 1);
    const tx = u.x + u.dir * 120; stepToward(u, tx, laneY(tx, u.lane), dt);
    if (u.dir > 0 ? u.x > WORLD_W - 1700 : u.x < 1700) { u.alive = false; u.gone = true; toast('The bank truck got away.'); fxSmoke(u.x, u.y, 5, 60, true); }
    return;
  }
  // The Horseman: first the hero who hurt him, then any hero close to his way.
  if (t > u.leaveAt && !u.hunt) { u.alive = false; fxExplode(u.x, u.y, 80, '#7dff9a'); toast('The Headless Horseman is gone.'); return; }
  if (u.hunt && (!u.hunt.alive || u.hunt.hidden || t > u.huntEnd || dist(u, u.hunt) > 760)) { u.hunt = null; u.huntAt = t + 3; }
  if (!u.hunt && t > u.huntAt) {
    const h = state.heroes.filter(o => o.alive && !o.hidden && dist(o, u) < (o === u.angry ? 620 : 360)).sort((a, b) => dist(a, u) - dist(b, u))[0];
    if (h) { u.hunt = h; u.huntEnd = t + 7; sfxAt('gallop', u); }
  }
  if (u.hunt) { if (inRange(u, u.hunt)) tryAttack(u, u.hunt); else walkTo(u, u.hunt.x, u.hunt.y, dt, u.range + u.hunt.r - 6); return; }
  const q = RIDE[(u.leg + RIDE.length) % RIDE.length];
  if (walkTo(u, q.x, q.y, dt, 30)) u.leg = (u.leg + u.turn + RIDE.length) % RIDE.length;
}
function roamerDown(u, killer) {
  if (u.roam === 'truck') {
    for (let i = 0; i < 7; i++) { const a = i * TAU / 7; drop(u.x + Math.cos(a) * rand(60, 150), u.y + Math.sin(a) * rand(50, 100), 'cash', 24); }
    fxExplode(u.x, u.y, 130, '#ffb35a'); shockwave(u.x, u.y, 0.8); sfxAt('boom2', u); forPlayer(killer, () => setFlag('truck'));
    toast('The bank truck is open. The money lies on the road!', 'good');
  } else {
    fxExplode(u.x, u.y, 150, '#7dff9a'); fxPillar(u.x, u.y, '#7dff9a'); sfxAt('boom2', u); state.shake = Math.max(state.shake, Math.abs(u.x - cam.x) < 900 ? 0.4 : 0);
    if (!killer) return;
    for (const h of state.heroes) if (h.team === killer.team) { earn(h, 90); addBuff(h, { id: 'ride', dur: 60, power: 0.1, haste: 0.08 }); }
    forPlayer(killer, () => setFlag('rider'));
    announce(killer.team === DAWN ? 'The Horseman is down' : 'The enemy broke the Horseman', killer.team === DAWN ? 'Your team is faster and stronger for 60 seconds. +90 dollars' : 'They are faster and stronger for 60 seconds', killer.team === DAWN ? 'good' : 'bad');
  }
}

/* =====================================================================
   Things that happen. Many of them run at the same time.
   ===================================================================== */
// The sky has no team and no friends. It is the source of the falling stars.
const SKY = { kind: 'sky', team: ROGUE, buffs: [], x: 0, y: 0, alive: true };
const AFTER = (key, p) => state.time + PARK[key].again * (p.pace + 1) / 2;          // Rush: a little sooner
const paradeX = q => (q.dir > 0 ? 900 : WORLD_W - 900) + q.dir * PARK.parade.speed * (state.time - q.at);
function updatePark(dt) {
  const p = state.park, t = state.time;
  for (const kind of ['zora', 'tiger']) if (!p.told[kind] && parkOpen(kind)) {
    p.told[kind] = true;
    announce(kind === 'zora' ? 'Madame Zora is in the park' : 'The Blind Tiger is open', kind === 'zora' ? 'She sells artifacts. Find her blue wagon between the roads' : 'A secret bar in the park. It sells drinks, dynamite and gangs', 'small'); sfx('bell');
  }
  updateAltars(p, dt);
  updateChest(p, dt);
  // roaming units
  for (const [key, send] of [['truck', sendTruck], ['rider', sendRider]]) {
    if (t < p[key].at) continue;
    p[key].at = Infinity; send();
  }
  for (const key of ['truck', 'rider']) if (p[key].at === Infinity && !p.night && !state.units.some(u => u.alive && u.roam === key)) p[key].at = AFTER(key, p);
  // the Midnight Parade walks along one road from side to side
  const q = p.parade;
  if (!q.on && t >= q.at) {
    Object.assign(q, { on: true, at: t, lane: pick(LANES), dir: pick([1, -1]) }); sfx('parade');
    parkNews('parade', 'The Midnight Parade', `Dead musicians walk down the ${LANE_NAMES[q.lane]} road. Stay near them: they heal you and make you fast`, 'rogue', `The Midnight Parade walks down the ${LANE_NAMES[q.lane]} road.`);
  }
  if (q.on) {
    const x = paradeX(q);
    if (q.dir > 0 ? x > WORLD_W - 900 : x < 900) { q.on = false; q.at = AFTER('parade', p); }
    else if (t >= q.tick) {
      q.tick = t + 0.5;
      for (const h of state.heroes) if (h.alive && Math.abs(h.x - x) < PARK.parade.half && Math.abs(h.y - laneY(h.x, q.lane)) < 190) { heal(h, h.maxHp * 0.02, true); addBuff(h, { id: 'parade', dur: 1.2, haste: 0.2 }); }
    }
  }
  // the Night Peddler
  const d = p.peddler;
  if (d.until < 0 && t >= d.at) {
    const s = pick(CLEARINGS.filter(o => STORES.every(k => dist(k, o) > 330)));
    Object.assign(d, { x: s.x, y: s.y, until: t + PARK.peddler.stay, goods: shuffled(ART_IDS).slice(0, 3) });
    fxSmoke(s.x, s.y, 8, 90, false); fxRing(s.x, s.y, 20, 170, 0.7, STORE.peddler.color, 8); sfx('bell');
    parkNews('peddler', 'The Night Peddler', `He sells three artifacts very cheap in the ${parkSide(s)}. He leaves soon`, '', `The Night Peddler is in the ${parkSide(s)}, with cheap artifacts.`);
  }
  if (d.until > 0 && t > d.until) { fxSmoke(d.x, d.y, 8, 90, false); d.until = -1; d.at = AFTER('peddler', p); }
  // the blood moon
  const m = p.moon;
  if (m.until < 0 && t >= m.at) {
    m.until = t + PARK.moon.time; sfx('howl');
    parkNews('moon', 'Blood moon', 'All ghouls are faster and stronger, but their dollars count double', 'bad', 'Blood moon: strong ghouls, double dollars.');
  }
  if (m.until > 0 && t > m.until) { m.until = -1; m.at = AFTER('moon', p); }
  // stars fall from the sky. Everybody can see where
  const s = p.stars;
  if (s.until < 0 && t >= s.at) { s.until = t + PARK.stars.time; s.next = t + 1.5; sfx('offer'); parkNews('stars', 'The stars are falling', 'Run out of the circles, then collect the star dust', 'dark', 'The stars are falling. Look at the ground!'); }
  if (s.until > 0) {
    if (t > s.until) { s.until = -1; s.at = AFTER('stars', p); }
    else if (t >= s.next) {
      s.next = t + 0.3;
      const h = Math.random() < 0.6 && pick(state.heroes), q2 = h && h.alive && dist(h, FOUNTAIN[h.team]) > 800 ? { x: h.x + rand(-520, 520), y: h.y + rand(-420, 420) } : { x: rand(1300, WORLD_W - 1300), y: rand(BAND_TOP + 40, BAND_BOTTOM - 40) };
      spawnAoe({ src: SKY, x: clamp(q2.x, 1100, WORLD_W - 1100), y: clamp(q2.y, BAND_TOP, BAND_BOTTOM), r: 105, delay: 1.35, dmg: 90 + 9 * t / 60, color: '150,205,255', style: 'star', dust: Math.random() < 0.4 });
    }
  }
}
function updateAltars(p, dt) {
  const t = state.time;
  if (t < p.altarAt) return;
  if (!p.told.altar) { p.told.altar = true; announce('The old altars wake up', 'Stand on one in the park to light it. Your team gets more damage and dollars', 'dark small'); }
  for (const a of p.altars) {
    const on = [0, 0]; for (const h of state.heroes) if (h.alive && !h.gone && dist(h, a) < a.r) on[h.team]++;
    const team = on[DAWN] && on[DUSK] ? -1 : on[DAWN] ? DAWN : on[DUSK] ? DUSK : -2;
    if (team === -1) continue;                                // both teams are here: nobody gets it
    if (team === -2 || team === a.owner) { a.k = Math.max(0, a.k - dt * 0.5); continue; }
    if (a.by !== team) { a.by = team; a.k = 0; }
    a.k += dt / PARK.altar.time * (1 + 0.3 * (on[team] - 1));
    if (a.k < 1) continue;
    a.owner = team; a.k = 0; p.altarTick = 0;
    fxPillar(a.x, a.y, TEAM[team].main); fxRing(a.x, a.y, 20, 320, 0.9, TEAM[team].main, 12); shockwave(a.x, a.y, 0.6); sfxAt('toll', a);
    for (const h of state.heroes) if (h.team === team && h.alive && dist(h, a) < a.r) { earn(h, 40); forPlayer(h, () => setFlag('altar')); }
    toast(team === DAWN ? `Your team lit the altar in the ${parkSide(a)}.` : `The enemy lit the altar in the ${parkSide(a)}.`, team === DAWN ? 'good' : 'bad');
  }
  const has2 = [0, 1].map(team => p.altars.filter(a => a.owner === team).length);
  for (const h of state.heroes) if (h.alive && has2[h.team]) earn(h, PARK.altar.gold * has2[h.team] * dt);
  if (t < p.altarTick) return;
  p.altarTick = t + 0.5;
  for (const h of state.heroes) {
    const n = has2[h.team], id = 'altar' + n;
    for (const b of h.buffs) if (b.id.startsWith('altar') && b.id !== id) b.t = 0;
    if (h.alive && n && !h.buffs.some(b => b.id === id)) addBuff(h, { id, dur: 9999, power: PARK.altar.power * n });
  }
}
function updateChest(p, dt) {
  const c = p.chest, t = state.time;
  if (!c.on) {
    if (t < c.at) return;
    const s = pick(CLEARINGS.filter(o => awayFrom(o, 420) && !(t < p.peddler.until && dist(o, p.peddler) < 250))); if (!s) { c.at = t + 5; return; }
    Object.assign(c, { on: true, x: s.x, y: s.y, k: 0 });
    fxRing(c.x, c.y, 10, 160, 0.6, BRASS, 8); fxDebris(c.x, c.y, 10, BRASS); sfxAt('stomp', c);
    parkNews('chest', 'A coffin full of money', `It came out of the ground in the ${parkSide(s)}. Stand there to open it`, '', `A coffin full of money is in the ${parkSide(s)}.`);
    return;
  }
  const near = state.heroes.filter(h => h.alive && !h.gone && dist(h, c) < PARK.chest.r + h.r);
  if (!near.length || near.some(h => h.team !== near[0].team)) { if (!near.length) c.k = Math.max(0, c.k - dt * 0.3); return; }
  c.k += dt / PARK.chest.time;
  if (c.k < 1) return;
  c.on = false; c.at = AFTER('chest', p);
  const h = near.sort((a, b) => dist(a, c) - dist(b, c))[0], g = 60 + 4 * h.level;
  earn(h, g); for (const o of near) grantXp(o, 50 + 6 * o.level);
  forPlayer(h, () => { addText(h.x, h.y - 70, `+${Math.round(g)}`, '#f0c860', 30, true); setFlag('coffin'); });
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + 0.4; drop(c.x + Math.cos(a) * rand(70, 120), c.y + Math.sin(a) * rand(60, 100), 'cash', 22); }
  fxExplode(c.x, c.y, 80, BRASS); fxPillar(c.x, c.y, BRASS); sfxAt('coffin', c);
  if (Math.random() < 0.3) {          // somebody was still inside
    for (const s of [-1, 1]) { const q = freeSpot(c.x + s * 90, c.y - 50, 20), u = makeNeutral('hound', q.x, q.y, q); u.angry = h; u.stray = true; }
    forPlayer(h, () => toast('The coffin was not empty!', 'bad')); sfxAt('howl', c);
  }
}

/* =====================================================================
   Bots in the park
   ===================================================================== */
// Short trips away from the road. Only when it is calm, and only one bot of a team at a time (two in 5v5). True: the bot is busy.
function aiPark(h, calm, hpPct) {
  const ai = h.ai, p = state.park, t = state.time;
  if (!calm || hpPct < 0.5 || h.oneLife) { ai.trip = null; return false; }
  // money on the ground close to the hero
  const bag = state.powers.find(q => q.once && q.type && dist(h, q) < 420 && safeSpot(h, q));
  if (bag) { h.attackTarget = null; goTo(h, bag.x, bag.y); return true; }
  const s = storeAt(h);
  if (s) aiMarket(h, s);
  if (ai.trip) {
    const done = ai.trip.done() || t > ai.trip.until;
    if (!done) {
      const q = ai.trip.spot;
      if (ai.trip.foe) { attack(h, ai.trip.foe); if (dist(h, ai.trip.foe) < h.range + 220) aiCastAtMachine(h, ai.trip.foe); }
      else { h.attackTarget = null; if (dist(h, q) > ai.trip.near) goTo(h, q.x, q.y); else h.moveTarget = null; }
      return true;
    }
    ai.trip = null; ai.tripAt = t + rand(8, 20);
  }
  if (t < (ai.tripAt || 0) || h.level < 3) return false;
  ai.tripAt = t + rand(2, 5);
  const mates = state.heroes.filter(o => o !== h && o.team === h.team), away = mates.filter(o => o.ai && o.alive && (o.ai.trip || o.ai.camp)).length;
  if (away >= (state.size > 3 ? 2 : 1)) return false;
  const taken = q => mates.some(o => o.alive && (o.ai ? o.ai.trip && o.ai.trip.spot === q : dist(o, q) < 300)), ok = (q, r) => dist(h, q) < r && !taken(q) && safeSpot(h, q) && foesNear(h, q, 500).length === 0;
  const go = (spot, near, done, sec, foe) => { ai.trip = { spot, near, done, until: t + sec, foe }; return true; };
  // an artifact for the money in the pocket
  const want = aiArt(h), late = oldWalls() > 1 ? 0.5 : 1;          // late in the match the towers are more important
  if (want && h.items.length >= 2) {
    const shops = shopPlaces().filter(q => q.kind !== 'tiger' && storeOpen(q) && (q.kind !== 'peddler' || p.peddler.goods.some(id => !h.arts.includes(id))) && ok(q, 1500)).sort((a, b) => dist(h, a) - dist(h, b));
    if (shops.length) return go(shops[0], 90, () => h.arts.length >= ART_SLOTS || !aiArt(h), 16);
  }
  if (p.chest.on && ok(p.chest, 1050 * late)) return go(p.chest, 30, () => !p.chest.on, 14);
  const truck = state.units.find(u => u.alive && u.roam === 'truck');
  if (truck && h.level >= 5 && ok(truck, 800 * late)) return go(truck, 0, () => !truck.alive, 14, truck);
  const rider = state.units.find(u => u.alive && u.roam === 'rider');
  if (rider && h.level >= 7 && hpPct > 0.75 && heroesNear(h.team, h, 600).length >= 2 && ok(rider, 650)) return go(rider, 0, () => !rider.alive || h.hp < h.maxHp * 0.45, 14, rider);
  if (t > p.altarAt) for (const a of p.altars) if (a.owner !== h.team && ok(a, 1150 * late)) return go(a, 60, () => a.owner === h.team, 15);
  if (h.level >= 6 && h.gold > 750 && Math.random() < 0.3) for (const q of STORES) if (q.kind === 'tiger' && storeOpen(q) && ok(q, 700)) return go(q, 90, () => h.gold < 400 || dist(h, q) < 100, 10);
  return false;
}
// Which artifact does this bot want? Everybody has an own list, made one time.
function aiArt(h) {
  if (h.arts.length >= ART_SLOTS) return null;
  if (!h.ai.arts) h.ai.arts = shuffled(ART_IDS).sort((a, b) => fits(h, b) - fits(h, a));
  const id = h.ai.arts.find(a => !h.arts.includes(a));
  return id && h.gold >= ARTIFACTS[id].cost * (state.time < state.park.peddler.until ? PARK.peddler.cut : 1) ? id : null;
}
const fits = (h, id) => (ARTIFACTS[id].role === h.def.role ? 2 : ARTIFACTS[id].role ? 0 : 1);
function aiMarket(h, s) {
  if (s.kind === 'tiger') {
    const w = ['gang', 'boom', 'gin', 'bribe'].filter(id => h.gold >= WARES[id].cost + 150 && !wareProblem(h, id));
    if (h.hp < h.maxHp * 0.6 && !wareProblem(h, 'soup')) buyWare(h, 'soup'); else if (w.length && h.level >= 6) buyWare(h, pick(w));
    return;
  }
  const list = (s.kind === 'peddler' ? state.park.peddler.goods : (aiArt(h), h.ai.arts || [])).filter(id => !artProblem(h, id));
  if (list.length && h.items.length >= 2) buyArt(h, list[0]);
}

/* =====================================================================
   What friends must know (see worldRow in net.js), and the list on the screen
   ===================================================================== */
const parkRow = () => {
  const p = state.park, t = state.time, up = v => (v > t ? round(v) : 0);
  return [p.altars.map(a => [a.owner, a.by, Math.round(a.k * 20)]), p.chest.on ? [p.chest.x, p.chest.y, Math.round(p.chest.k * 20)] : 0, up(p.peddler.until) && [p.peddler.x, p.peddler.y, round(p.peddler.until), p.peddler.goods.join()],
    up(p.moon.until), up(p.stars.until), p.parade.on ? [p.parade.lane, p.parade.dir, round(p.parade.at, 100)] : 0];
};
function takePark([altars, chest, peddler, moon, stars, parade]) {
  const p = state.park;
  altars.forEach(([owner, by, k], i) => { if (p.altars[i]) Object.assign(p.altars[i], { owner, by, k: k / 20 }); });
  p.chest.on = !!chest; if (chest) Object.assign(p.chest, { x: chest[0], y: chest[1], k: chest[2] / 20 });
  p.peddler.until = peddler ? peddler[2] : -1; if (peddler) Object.assign(p.peddler, { x: peddler[0], y: peddler[1], goods: String(peddler[3]).split(',').filter(id => Object.hasOwn(ARTIFACTS, id)) });
  p.moon.until = moon || -1; p.stars.until = stars || -1;
  p.parade.on = !!parade; if (parade) Object.assign(p.parade, { lane: LANES.includes(parade[0]) ? parade[0] : 1, dir: parade[1] < 0 ? -1 : 1, at: parade[2] });
}
// Everything that happens now: [icon, text, seconds left or null, class, place]
function happenings() {
  const p = state.park, t = state.time, out = [], add = (icon, text, left, cls, spot) => out.push({ icon, text, left: left == null ? '' : fmtTime(left), cls: cls || '', spot });
  const truck = state.units.find(u => u.alive && u.type === 'truck'), rider = state.units.find(u => u.alive && u.type === 'rider');
  if (p.moon.until > t) add('moon', 'Blood moon: double dollars', p.moon.until - t, 'red');
  if (p.stars.until > t) add('star', 'The stars are falling', p.stars.until - t, 'blue');
  if (truck) add('truck', `Bank truck, ${LANE_NAMES[laneOf(truck)]} road`, null, 'brass', truck);
  if (rider) add('horse', `Horseman, ${parkSide(rider)}`, null, 'green', rider);
  if (p.chest.on) add('coffin', `Money coffin, ${parkSide(p.chest)}`, null, 'brass', p.chest);
  if (p.peddler.until > t) add('bagman', `Night Peddler, ${parkSide(p.peddler)}`, p.peddler.until - t, 'green', p.peddler);
  if (p.parade.on) add('horn', `Parade, ${LANE_NAMES[p.parade.lane]} road`, null, 'green', { x: paradeX(p.parade), y: laneY(paradeX(p.parade), p.parade.lane) });
  return out;
}
