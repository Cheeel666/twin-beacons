'use strict';
/* =====================================================================
   Bots (computer heroes)
   ===================================================================== */
function creepsNear(team, pos, r) {
  let n = 0;
  for (const u of state.units) if (u.alive && u.kind === 'creep' && u.team === team && Math.hypot(u.x - pos.x, u.y - pos.y) < r) n += u.type === 'warden' ? 4 : 1;
  return n;
}
function frontCreep(team, lane) {
  const dir = team === DAWN ? 1 : -1;
  let best = null;
  for (const u of state.units) if (u.alive && u.kind === 'creep' && u.team === team && (lane === undefined || u.lane === lane) && (!best || u.x * dir > best.x * dir)) best = u;
  return best;
}
function enemyTowerThreat(h, pos, margin) {
  if (state.time < state.blackout.until - 1.5) return null;    // towers sleep during a blackout
  for (const s of structuresOf(1 - h.team)) if (s.alive && Math.hypot(pos.x - s.x, pos.y - s.y) < s.range + margin && guards(s, pos)) return s;
  return null;
}
// A spot is safe if no enemy tower can shoot it, or if the tower is busy with at least two of our drones.
function safeSpot(h, pos) {
  if (Math.hypot(pos.x - FOUNTAIN[1 - h.team].x, pos.y - FOUNTAIN[1 - h.team].y) < FOUNTAIN_R + 60) return false;
  const s = enemyTowerThreat(h, pos, 50);
  if (!s) return true;
  return s.target !== h && creepsNear(h.team, s, s.range) >= 2;
}
function standPoint(h, t) {
  const d = dist(h, t), reach = h.range + t.r - 6;
  if (d <= reach) return h;
  const k = (d - reach) / d;
  return { x: h.x + (t.x - h.x) * k, y: h.y + (t.y - h.y) * k };
}
const safeToAttack = (h, t) => safeSpot(h, standPoint(h, t));
const predict = (u, t) => ({ x: u.x + u.vx * t, y: u.y + u.vy * t });
function aimed(h, p, err) {
  const a = Math.atan2(p.y - h.y, p.x - h.x) + rand(-err, err), d = Math.max(60, Math.hypot(p.x - h.x, p.y - h.y));
  return { x: h.x + Math.cos(a) * d, y: h.y + Math.sin(a) * d };
}
function goTo(h, x, y) { h.attackTarget = null; h.moveTarget = freeSpot(x, y, WALK_PAD); }
function attack(h, t) { h.attackTarget = t; h.autoTarget = false; h.moveTarget = null; }

/* ---------- three roads ---------- */
// The next enemy building on a road, and our own first building there.
const nextBuilding = (team, lane) => { const s = state.struct[team], t = s['t' + lane]; return t.alive ? t : s.inner.alive ? s.inner : s.beacon; };
const roadOf = h => (h.ai ? h.ai.lane : laneOf(h));
// How much a road needs help: enemy ghouls close to our side, enemy heroes, and a chance to break something.
function laneNeed(team, lane) {
  const dir = team === DAWN ? 1 : -1, home = nextBuilding(team, lane);
  let n = 0;
  for (const u of state.units) {
    if (!u.alive || u.team === team || u.team === ROGUE) continue;
    if (u.kind === 'creep' && u.lane === lane) n += (u.type === 'warden' ? 3 : 0.35) * ((u.x - home.x) * dir < 700 ? 1.5 : 0.8);
    else if (u.kind === 'hero' && !u.hidden && laneOf(u) === lane) n += 0.9;
  }
  return n + (home.lane === null ? 0.8 : 0);
}
// Every bot takes a road. Teammates share the three roads, and the roads are close, so changing is cheap.
function pickLane(h) {
  const ai = h.ai;
  if (state.time < ai.laneAt) return;
  ai.laneAt = state.time + rand(5, 9);
  let best = ai.lane, bs = -Infinity;
  for (const lane of LANES) {
    let s = laneNeed(h.team, lane);
    for (const o of state.heroes) if (o !== h && o.team === h.team && o.alive && !(o.ai && o.ai.retreat) && roadOf(o) === lane) s -= state.size > 3 ? 1.2 : 2;
    s -= Math.abs(laneOf(h) - lane) * 0.3;
    if (lane === ai.lane) s += 0.9;
    // In 1v1 the enemy likes to meet you.
    if (state.size === 1) { const foe = state.heroes.find(o => o.team !== h.team && o.alive); if (foe && laneOf(foe) === lane) s += 1.4; }
    if (s > bs) { bs = s; best = lane; }
  }
  ai.lane = best;
}

/* ---------- teamwork (3v3 and 5v5) ---------- */
const heroesNear = (team, pos, r) => state.heroes.filter(o => o.team === team && o.alive && dist(o, pos) < r);
const foesNear = (h, pos, r) => state.heroes.filter(o => o.team !== h.team && o.alive && !o.hidden && dist(o, pos) < r);
// The closest enemy hero that this team can see.
function nearestFoe(pos, team) {
  let best = null;
  for (const o of state.heroes) if (o.alive && o.team !== team && !o.hidden && (!best || dist(pos, o) < dist(pos, best))) best = o;
  return best;
}
// Which enemy hero to fight: close, hurt, and already under attack by a teammate is best.
function pickFoe(h) {
  let best = null, bs = Infinity;
  for (const o of state.heroes) {
    if (!o.alive || o.team === h.team || o.hidden) continue;
    let s = dist(h, o);
    if (laneOf(o) !== laneOf(h) && s > 330) s += 350;          // on another road
    if (s < 750) {
      s -= (1 - o.hp / o.maxHp) * 450;
      if (state.time - o.lastHeroDamageAt < 2) s -= 150;
      if (o === h.attackTarget) s -= 120;
      if (!safeToAttack(h, o)) s += 500;
    }
    if (s < bs) { bs = s; best = o; }
  }
  return best;
}
// How much the other heroes near a fight help (plus) or hurt (minus). It is 0 in 1v1.
function teamEdge(h, foe) {
  let e = 0;
  for (const o of state.heroes) {
    if (o === h || o === foe || !o.alive || dist(o, foe) > 560) continue;
    if (o.team === h.team && o.ai && o.ai.retreat) continue;
    e += (o.team === h.team ? 1 : -1) * (0.1 + 0.2 * o.hp / o.maxHp);
  }
  return e;
}
// Real players get the first chance to make the last hit.
function playerWants(h, c) {
  return state.heroes.some(p => isPerson(p) && p !== h && p.alive && p.team === h.team && inRange(p, c, 40));
}

function aiShop(h) {
  for (let i = 0; i < 6; i++) { const id = nextBuy(h, h.def.build); if (!id || !buyItem(h, id)) break; }
}
// Enough money for something big?
function aiWantsShop(h, mateAway) {
  const id = h.def.build.find(b => !has(h, b));
  if (!id || h.level < UNLOCK.shop) return false;
  const need = Math.min(priceOf(h, id).price, 1250);
  return h.gold >= need + (mateAway ? 500 : 0);
}

const relicReady = h => h.level >= UNLOCK.relic && h.gadgetCd <= 0;
function aiSelfCare(h, hpPct) {
  const hit = state.time - h.lastDamagedAt < 0.8, cfg = h.ai.cfg;
  h.def.abilities.forEach((ab, i) => {
    if (!canCast(h, i)) return;
    const k = ab.ai.kind;
    if (k === 'heal' && hpPct < 0.6) castAbility(h, i, h.x, h.y);
    else if (k === 'shield' && hpPct < 0.8 && hit) castAbility(h, i, h.x, h.y);
    else if (k === 'allyShield') {
      const t = state.heroes.filter(o => o.alive && o.team === h.team && dist(o, h) < ab.ai.range && o.hp < o.maxHp * 0.8 && state.time - o.lastDamagedAt < 1).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (t) castAbility(h, i, t.x, t.y);
    } else if (k === 'teamHeal') {
      const hurt = state.heroes.filter(o => o.alive && o.team === h.team && dist(o, h) < ab.ai.radius && state.time - o.lastDamagedAt < 2);
      if (hurt.some(o => o.hp < o.maxHp * 0.35) || hurt.filter(o => o.hp < o.maxHp * 0.55).length >= 2) castAbility(h, i, h.x, h.y);
    }
  });
  if (hpPct < 0.5 && h.level >= UNLOCK.flask && h.stims > 0 && h.stimCd <= 0 && Math.random() < cfg.cast) useStim(h);
  if (relicReady(h) && hit && Math.random() < cfg.cast * 0.6) {
    if (h.gadget === 'repair' && hpPct < 0.45) useGadget(h, h.x, h.y);
    else if (h.gadget === 'barrier' && hpPct < 0.45) useGadget(h, h.x, h.y);
  }
}
function aiEscape(h, foe, dFoe, home) {
  if (!foe || !foe.alive || dFoe > 600) return;
  if (relicReady(h) && h.hp < h.maxHp * 0.3 && dFoe < 550 && Math.random() < h.ai.cfg.cast) {
    if (h.gadget === 'blink' || h.gadget === 'overdrive') { useGadget(h, home.x, laneY(h.x, h.ai.lane)); return; }
    if (h.gadget === 'emp' && dFoe < 240) { useGadget(h, h.x, h.y); return; }
  }
  for (let i = 0; i < 4; i++) {
    if (!canCast(h, i)) continue;
    const ab = h.def.abilities[i], a = ab.ai;
    if (a.kind === 'stealth') { castAbility(h, i, h.x, h.y); return; }
    if (a.kind === 'dash') { castAbility(h, i, home.x, home.y); return; }
    if (a.kind === 'aoeTarget' && a.cc && !ab.ult && dFoe < a.range) { const p = predict(foe, a.delay * 0.6); castAbility(h, i, p.x, p.y); return; }
    if (a.kind === 'line' && a.cc && !ab.ult && dFoe < a.range * 0.8) { castAbility(h, i, foe.x, foe.y); return; }
    if (a.kind === 'aoeSelf' && a.cc && !ab.ult && dFoe < a.radius * 0.8) { castAbility(h, i, h.x, h.y); return; }
  }
}
function aiCastAtHero(h, foe, dFoe, allIn) {
  const cfg = h.ai.cfg;
  if (!foe || !foe.alive || foe.hidden || Math.random() > cfg.cast) return;
  const manaPct = h.mana / h.maxMana, foePct = foe.hp / foe.maxHp;
  if (allIn && relicReady(h)) {
    if (h.gadget === 'emp' && dFoe < 230) { useGadget(h, h.x, h.y); return; }
    if (h.gadget === 'overdrive' && dFoe < 650 && foePct < 0.7) useGadget(h, h.x, h.y);
    if (h.gadget === 'blink' && dFoe > h.range + 120 && dFoe < h.range + 420 && foePct < 0.25 && safeSpot(h, foe)) { useGadget(h, foe.x, foe.y); return; }
  }
  // An invisible hero starts a fight best: come close first, then use everything else.
  const cloak = h.def.abilities.findIndex(ab => ab.ai.kind === 'stealth');
  if (allIn && cloak >= 0 && canCast(h, cloak) && dFoe > 190 && dFoe < 750) { castAbility(h, cloak, h.x, h.y); return; }
  if (cloak >= 0 && dFoe > 330 && h.buffs.some(b => b.stealth)) return;
  for (let i = 0; i < 4; i++) {
    if (!canCast(h, i)) continue;
    const ab = h.def.abilities[i], a = ab.ai;
    if (a.kind === 'teamHeal' || a.kind === 'allyShield') continue;       // see aiSelfCare
    if (ab.ult && !(allIn && (foePct < 0.7 || h.hp / h.maxHp < 0.5))) continue;
    if (!allIn && ((a.kind !== 'line' && a.kind !== 'aoeTarget' && a.kind !== 'chain') || manaPct < 0.45)) continue;
    if (a.kind === 'line' && dFoe < a.range * 0.85) {
      const p = aimed(h, predict(foe, dFoe / a.speed), cfg.aimErr);
      castAbility(h, i, p.x, p.y); return;
    }
    if (a.kind === 'chain' && dFoe < a.range) { castAbility(h, i, foe.x, foe.y); return; }
    if (a.kind === 'strike' && dFoe < a.range && foePct < 0.55 && safeSpot(h, foe)) { castAbility(h, i, foe.x, foe.y); return; }
    if (a.kind === 'laser' && dFoe < a.range) { castAbility(h, i, foe.x, foe.y); return; }
    if (a.kind === 'turret' && dFoe < 700) { castAbility(h, i, lerp(h.x, foe.x, 0.4), lerp(h.y, foe.y, 0.4)); return; }
    if (a.kind === 'stealth' && dFoe > 160 && dFoe < 750) { castAbility(h, i, h.x, h.y); return; }
    if (a.kind === 'aoeTarget' && dFoe < a.range + a.radius * 0.4) {
      const p = aimed(h, predict(foe, a.delay * 0.7), cfg.aimErr * 0.6);
      castAbility(h, i, p.x, p.y); return;
    }
    if (a.kind === 'aoeSelf' && dFoe < a.radius * 0.8) { castAbility(h, i, h.x, h.y); return; }
    if (a.kind === 'dash' && allIn && (a.hits || dFoe > h.range + 40) && dFoe < a.range + h.range) { castAbility(h, i, foe.x, foe.y); return; }
    if (a.kind === 'buff' && dFoe < h.range + 150) { castAbility(h, i, h.x, h.y); return; }
    if (a.kind === 'shield' && dFoe < 600) { castAbility(h, i, h.x, h.y); return; }
  }
}
function aiCastAtCreeps(h) {
  const creeps = state.units.filter(u => u.alive && u.kind === 'creep' && u.team !== h.team && u.lane === h.ai.lane && dist(h, u) < 750);
  if (creeps.length < 3) return;
  for (let i = 0; i < 4; i++) {
    const ab = h.def.abilities[i], a = ab.ai;
    if (ab.ult || !canCast(h, i)) continue;
    if (a.kind === 'aoeSelf') {
      if (creeps.filter(c => dist(h, c) < a.radius).length >= 3) { castAbility(h, i, h.x, h.y); return; }
    } else if (a.kind === 'chain') {
      const c = creeps.find(o => dist(h, o) < a.range);
      if (c) { castAbility(h, i, c.x, c.y); return; }
    } else if (a.kind === 'turret') {
      const c = creeps.find(o => dist(h, o) < 620);
      if (c) { castAbility(h, i, lerp(h.x, c.x, 0.4), lerp(h.y, c.y, 0.4)); return; }
    } else if (a.kind === 'aoeTarget') {
      let best = null, bn = 0;
      for (const c of creeps) {
        if (dist(h, c) > a.range) continue;
        const n = creeps.filter(o => dist(c, o) < a.radius).length;
        if (n > bn) { bn = n; best = c; }
      }
      if (best && bn >= 3) { castAbility(h, i, best.x, best.y); return; }
    } else if (a.kind === 'dash' && a.hits) {
      // cut through the group, but do not jump at an enemy hero
      const near = creeps.filter(c => dist(h, c) < a.range), c = near[near.length - 1];
      if (near.length >= 2 && safeSpot(h, c) && !foesNear(h, c, 380).length) { castAbility(h, i, c.x, c.y); return; }
    } else if (a.kind === 'line' && (a.pierce || a.cone || a.boom)) {
      const near = creeps.filter(c => dist(h, c) < a.range * 0.8);
      if (near.length >= 3) {
        const cx = near.reduce((s, c) => s + c.x, 0) / near.length, cy = near.reduce((s, c) => s + c.y, 0) / near.length;
        castAbility(h, i, cx, cy); return;
      }
    }
  }
}
// Neutral machines: use the cheap abilities on them.
function aiCastAtMachine(h, t) {
  if (Math.random() > h.ai.cfg.cast) return;
  const d = dist(h, t);
  for (let i = 0; i < 4; i++) {
    const ab = h.def.abilities[i], a = ab.ai;
    if (ab.ult || !canCast(h, i)) continue;
    if (((a.kind === 'line' || a.kind === 'aoeTarget' || a.kind === 'chain') && d < a.range * 0.85) || (a.kind === 'aoeSelf' && d < a.radius) || (a.kind === 'turret' && d < 600) || (a.kind === 'buff' && d < h.range + 100)) { castAbility(h, i, t.x, t.y); return; }
  }
}

function aiUpdate(h, dt) {
  h.ai.timer -= dt;
  if (h.ai.timer > 0) return;
  h.ai.timer = h.ai.cfg.think * rand(0.8, 1.2);
  aiThink(h);
  if (h.alive) aiTrainCare(h);
}

// Walk out of marked areas. Better bots notice more of them.
function aiDodge(h) {
  const ai = h.ai;
  for (const a of state.aoes) {
    if (a.team === h.team || a.follow || a.delay - a.t < 0.12) continue;
    const d = Math.hypot(h.x - a.x, h.y - a.y);
    if (d > a.r + h.r) continue;
    if (!ai.dodge || ai.dodge.id !== a.id) ai.dodge = { id: a.id, yes: Math.random() < ai.cfg.dodge };
    if (!ai.dodge.yes) continue;
    const home = FOUNTAIN[h.team], k = d > 8 ? 1 / d : 0, ux = k ? (h.x - a.x) * k : Math.sign(home.x - h.x), uy = k ? (h.y - a.y) * k : 0.2;
    goTo(h, a.x + ux * (a.r + h.r + 60), a.y + uy * (a.r + h.r + 60));
    if (d < a.r * 0.6 && a.stun && a.delay - a.t > 0.2) for (let i = 0; i < 4; i++) if (h.def.abilities[i].ai.kind === 'dash' && canCast(h, i)) { castAbility(h, i, h.moveTarget.x, h.moveTarget.y); break; }
    return true;
  }
  for (const l of state.lasers) {
    if (l.team === h.team || Math.hypot(h.x - l.x, h.y - l.y) > l.r + 120 || Math.random() > ai.cfg.dodge + 0.3) continue;
    const a = Math.atan2(h.y - l.y, h.x - l.x);
    goTo(h, h.x + Math.cos(a) * 320, h.y + Math.sin(a) * 320);
    return true;
  }
  return false;
}
// Is it a good moment for the team to attack the Warden?
function wantsBoss(h) {
  const b = state.boss;
  if (!b || h.hp < h.maxHp * 0.55) return false;
  const people = state.heroes.filter(o => isPerson(o) && o.team === h.team), mates = state.heroes.filter(o => o.team === h.team && o.alive), foes = state.heroes.filter(o => o.team !== h.team && o.alive);
  const ready = mates.filter(o => o.hp > o.maxHp * 0.5 && !(o.ai && o.ai.retreat));
  if (people.length) {                                // help the player, but do not start it alone
    const started = b.angry && b.angry.team === h.team && people.some(p => p.alive && dist(p, b) < 800);
    const few = state.size > 3 ? 1 : 0;                // in 5v5 the whole enemy team is almost never down
    return started || (foes.length <= few && ready.length >= 2 + few && h.level >= 7);
  }
  const level = state.size === 1 ? 9 : 7;
  if (h.level < level || ready.length < Math.ceil(state.size / 2)) return false;
  if (b.angry && b.angry.team === h.team && b.hp < b.maxHp * 0.6) return true;
  return foes.length < mates.length || (ready.length === state.size && state.time - b.born > 25 && foesNear(h, b, 900).length < ready.length && state.size > 1);
}

function aiThink(h) {
  const ai = h.ai, cfg = ai.cfg, dir = h.team === DAWN ? 1 : -1;
  const foe = pickFoe(h), close = nearestFoe(h, h.team);   // the enemy to fight, and the closest enemy
  const foeUp = !!foe;
  const dFoe = foeUp ? dist(h, foe) : Infinity;
  const hpPct = h.hp / h.maxHp, manaPct = h.mana / h.maxMana;
  const home = FOUNTAIN[h.team];
  const atHome = dist(h, home) < FOUNTAIN_R - 60;
  pickLane(h);
  const road = x => laneY(x, ai.lane);
  if (atHome) aiShop(h);
  aiSelfCare(h, hpPct);
  aiTwin(h, foe, dFoe, close);
  if (aiDodge(h)) { if (foeUp) aiCastAtHero(h, foe, dFoe, ai.fighting); return; }

  // 1. Go home when hurt (earlier if several enemies are near), or when there is a lot of money to spend.
  // Teammates do not go shopping at the same time, so somebody always holds the road.
  const mateAway = state.heroes.filter(o => o !== h && o.team === h.team && (!o.alive || (o.ai && o.ai.retreat))).length >= (state.size > 3 ? 2 : 1);
  const wantsShop = aiWantsShop(h, mateAway);
  if (ai.retreat) {
    if (hpPct > 0.9 && manaPct > 0.5 && !(wantsShop && !atHome)) ai.retreat = false;
  } else if (hpPct < cfg.retreatAt + 0.09 * clamp(foesNear(h, h, 560).length - 1, 0, 2) || (wantsShop && !ai.fighting && !atHome && !isBlackout())) {
    ai.retreat = true;
  }
  if (ai.retreat) {
    ai.fighting = false;
    h.attackTarget = null;
    if (atHome) { h.moveTarget = null; return; }
    const dClose = close ? dist(h, close) : Infinity;
    const threatened = dClose < 620 || state.time - h.lastDamagedAt < 2.5;
    if (!threatened) { h.moveTarget = null; if (!h.recall) startRecall(h); return; }
    if (h.recall) cancelRecall(h);
    h.moveTarget = { x: home.x, y: home.y };
    aiEscape(h, close, dClose, home);
    return;
  }

  // 2. Stay out of tower fire.
  const tw = enemyTowerThreat(h, h, 40);
  if (tw && (tw.target === h || creepsNear(h.team, tw, tw.range) < 2)) {
    ai.fighting = false;
    const bx = tw.x - dir * (tw.range + 200);
    goTo(h, bx, laneY(bx, tw.lane === null ? ai.lane : tw.lane) + ai.laneOffset);
    aiCastAtHero(h, foe, dFoe, false);
    return;
  }

  // Fewer friends than enemies here? Go back to our tower and wait for teammates.
  if (state.size > 1 && !h.oneLife && close && dist(h, close) < 560) {
    const tower = nextBuilding(h.team, ai.lane);
    if (foesNear(h, h, 560).length > heroesNear(h.team, h, 560).length + (h.level < 4 ? 1 : 0) && dist(h, tower) > 380 && (h.x - tower.x) * dir > 0) {
      ai.fighting = false;
      goTo(h, tower.x - dir * 60, road(tower.x) + ai.laneOffset);
      aiCastAtHero(h, close, dist(h, close), false);
      return;
    }
  }

  // 3. Fight the enemy hero?
  let fight = false;
  if (foeUp && dFoe < 720 && safeToAttack(h, foe)) {
    const team = teamEdge(h, foe);
    const edge = hpPct - foe.hp / foe.maxHp + (h.level - foe.level) * 0.07 + cfg.aggro + team - (h.level < 4 ? 0.22 : h.level < 6 ? 0.1 : 0)          // first the ghouls, later the heroes
      + (creepsNear(h.team, h, 330) - creepsNear(1 - h.team, h, 330)) * 0.03;
    let ready = 0;
    h.def.abilities.forEach((ab, i) => { if (canCast(h, i) && ['line', 'aoeTarget', 'aoeSelf', 'chain', 'strike', 'laser'].includes(ab.ai.kind) || (canCast(h, i) && ab.ai.hits)) ready++; });
    const killable = foe.hp < h.dmg * 3 + (40 + 18 * h.level) * ready;
    fight = edge > 0.08 || (killable && team > -0.4) || (ai.fighting && edge > -0.12);
    // Near our own tower the tower helps, so be braver.
    if (!isBlackout() && structuresOf(h.team).some(s => s.alive && dist(s, foe) < s.range) && edge > -0.3) fight = true;
  }
  ai.fighting = fight;
  if (fight) {
    attack(h, foe);
    aiCastAtHero(h, foe, dFoe, true);
    return;
  }

  // 4. The Warden, a power-up on the canal, or the player who needs help with a camp.
  const calm = foesNear(h, h, 560).length === 0;
  if (wantsBoss(h)) {
    const b = state.boss;
    attack(h, b);
    if (dist(h, b) < 800) aiCastAtMachine(h, b);
    return;
  }
  if (hpPct > 0.45) {
    const s = state.powers.find(q => q.type && dist(h, q) < (calm ? 500 : 250) && !state.heroes.some(o => o !== h && o.alive && o.team === h.team && dist(o, q) < dist(h, q)));
    if (s) { h.attackTarget = null; h.moveTarget = { x: s.x, y: s.y }; return; }
  }

  // Something in the park: money, an altar, a shop.
  if (aiPark(h, calm, hpPct)) { aiCastAtHero(h, foe, dFoe, false); return; }

  // 5. Farm drones and poke the enemy hero.
  aiCastAtHero(h, foe, dFoe, false);
  let best = null, bs = -Infinity;
  for (const c of state.units) {
    if (!c.alive || c.team === h.team || (c.kind !== 'creep' && c.kind !== 'turret')) continue;
    const d = dist(h, c);
    if (d > Math.max(h.range, 300) + 330 || !safeToAttack(h, c)) continue;
    let s = -d * 0.002 - c.hp / c.maxHp - ((c.lane === undefined ? laneOf(c) : c.lane) === ai.lane ? 0 : 1.2);
    if (playerWants(h, c)) s -= 1;
    else if (c.hp <= h.dmg * 1.05 && Math.random() < cfg.lastHit) s += 3;
    if (c === h.attackTarget) s += 0.25;
    if (s > bs) { bs = s; best = c; }
  }
  if (best) {
    ai.camp = null;
    attack(h, best);
    if (manaPct > 0.55 && Math.random() < cfg.cast) aiCastAtCreeps(h);
    return;
  }

  // 6. Attack the next building if our drones are there (or if the towers sleep).
  const st = nextBuilding(1 - h.team, ai.lane);
  if (st.alive && !st.invulnerable && dist(h, st) < (isBlackout() ? 1200 : 800) && safeToAttack(h, st)) {
    attack(h, st);
    h.def.abilities.forEach((ab, i) => { if (ab.ai.kind === 'buff' && canCast(h, i) && inRange(h, st)) castAbility(h, i, h.x, h.y); });
    return;
  }

  // 7. Nothing on the road: break a camp of rogue machines on our side.
  if (calm && hpPct > 0.6 && h.level >= 4) {
    const busy = o => o !== h && o.team === h.team && o.alive && o.ai && o.ai.camp;
    let c = ai.camp && ai.camp.units.some(u => u.alive) ? ai.camp : null;
    if (!c && !state.heroes.some(busy)) {
      c = state.camps.filter(k => k.team === h.team && k.units.some(u => u.alive) && dist(h, k) < (oldWalls() > 1 ? 550 : 1250) && !state.heroes.some(p => isPerson(p) && p.team === h.team && dist(p, k) < 700))
        .sort((a, b) => dist(h, a) - dist(h, b))[0] || null;
    }
    ai.camp = c;
    if (c) {
      const t = c.units.filter(u => u.alive).sort((a, b) => a.hp - b.hp)[0];
      attack(h, t);
      if (manaPct > 0.4 && dist(h, t) < h.range + 200) aiCastAtMachine(h, t);
      return;
    }
  } else ai.camp = null;

  // 8. Walk with our drones.
  const front = frontCreep(h.team, ai.lane);
  let tx = front ? front.x - dir * (h.range > 300 ? 170 : 50) : nextBuilding(h.team, ai.lane).x + dir * 130;
  for (let i = 0; i < 14 && !safeSpot(h, { x: tx, y: road(tx) }); i++) tx -= dir * 90;
  tx = clamp(tx, 200, WORLD_W - 200);
  goTo(h, tx, road(tx) + ai.laneOffset);
}
