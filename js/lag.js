'use strict';
/* =====================================================================
   Hiding the delay in a match with friends.

   A message to the host and back needs time, over a public message server about 260 ms. This file does not make it
   shorter. It makes sure that the players do not feel it:

   - The guest does not wait. Their own shots, abilities, relic and flask start on their screen at once. This is only
     a guess: it shows things, but nobody gets hurt by it. Damage, money and everything else comes from the host.
   - The host looks back. Every order says which moment the guest saw. For this order the host puts all others back to
     that moment, and then the shot flies through the missed time at once. So a shot that hits on the screen of the
     guest really hits. The real shot is now at the same place as the guess, and quietly takes its place.
   - A guest gets the time to dodge. The host learns late where the guest walked. So a shot or a blast on their hero
     counts only when the host knows where the hero was at that moment on the screen of the guest.

   "lag" is the time between the two: how old the picture was that the guest saw when they gave an order.
   ===================================================================== */
const MAX_LAG = 0.5;                // seconds. An older picture does not count
const SMALL_LAG = 0.03;             // not worth the work
const lagOf = u => (net.on && net.role === 'host' && u.guest && u.guest.lag > SMALL_LAG ? u.guest.lag : 0);

/* =====================================================================
   Which part of an action is only a picture, and which part changes the match
   ===================================================================== */
// The guest sees these at once with the guess, so the host does not send them again to the same guest.
const PICTURES = new Set(['fx', 'sfxAt', 'fxSparks', 'fxDebris', 'fxSmoke', 'fxExplode', 'shockwave', 'kick', 'recoil']);
const knows = (g, name) => net.skip === g && PICTURES.has(name);
// These change the match, or need luck. A guess leaves them out, and the host always sends what they show.
function onlyReal(fn) {
  return (...args) => {
    if (net.guess) return undefined;
    if (!net.skip) return fn(...args);
    const before = net.skip;
    net.skip = null;
    try { return fn(...args); } finally { net.skip = before; }
  };
}
/* eslint-disable no-func-assign */
dealDamage = onlyReal(dealDamage); attackLanded = onlyReal(attackLanded); addBuff = onlyReal(addBuff); heal = onlyReal(heal); charm = onlyReal(charm);
modCast = onlyReal(modCast); makeTurret = onlyReal(makeTurret); fanClub = onlyReal(fanClub); quip = onlyReal(quip);
dodgeCheck = onlyReal(dodgeCheck); noteEvent = onlyReal(noteEvent); noteCast = onlyReal(noteCast);

/* =====================================================================
   Host: look back
   ===================================================================== */
const track = { places: [], shots: new Set(), late: [] };          // where everybody was, shots that can still hit a guest, and hits that wait
function clearTrack() { track.places.length = track.late.length = 0; track.shots.clear(); }

// Every message of a guest says what they saw last. The lag follows it slowly, so one late message does not change much.
function noteLag(g, seen) {
  if (!Number.isFinite(seen)) return 0;
  const now = clamp(state.time - seen, 0, MAX_LAG);
  g.lag = g.lag === undefined ? now : lerp(g.lag, now, now > g.lag ? 0.25 : 0.1);
  return now;
}
function rememberPlaces() {
  const at = new Map(), list = track.places;
  for (const u of state.units) if (u.alive && isSoft(u)) at.set(u.id, { x: u.x, y: u.y });
  list.push({ t: state.time, at });
  while (list.length > 2 && list[1].t < state.time - MAX_LAG - 0.1) list.shift();
}
// Runs fn while everybody except h stands where they were some seconds ago.
function asSeen(h, ago, fn) {
  const t = state.time - ago, list = track.places, i = Math.max(0, list.findLastIndex(q => q.t <= t)), a = list[i], b = list[i + 1] || a, moved = [];
  if (a && ago > 0) {
    const k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
    for (const u of state.units) {
      const p = a.at.get(u.id), q = b.at.get(u.id) || p;
      if (!p || u === h || !u.alive) continue;
      const jump = Math.hypot(q.x - p.x, q.y - p.y) > 150, x = jump ? q.x : lerp(p.x, q.x, k), y = jump ? q.y : lerp(p.y, q.y, k);
      moved.push([u, u.x, u.y, x, y]); u.x = x; u.y = y;
    }
  }
  try { return fn(); } finally {
    for (const [u, x, y, wasX, wasY] of moved) { u.x = u.x === wasX ? x : x + u.x - wasX; u.y = u.y === wasY ? y : y + u.y - wasY; }          // something pulled it meanwhile: keep that
  }
}
// An action of a guest. lag: how old their picture was. no: the number of the order.
function lookBack(g, { lag, no }, act) {
  const h = g.h, shots = state.projectiles.length, aoes = state.aoes.length, lasers = state.lasers.length, skip = net.skip, live = net.live;
  net.skip = g; net.live = true;
  try {
    asSeen(h, lag, act);
    for (const a of state.aoes.slice(aoes)) { a.t = Math.min(a.delay, a.t + lag); a.no = no; }
    for (const l of state.lasers.slice(lasers)) l.t = Math.min(0, l.t + lag);
    const all = state.projectiles.slice(shots), start = all.map(p => ({ x: p.x, y: p.y })); let fresh = all;
    for (const p of fresh) p.no = no;
    for (let ago = lag; ago > 0 && fresh.length; ago -= 1 / 60) {
      const dt = Math.min(1 / 60, ago), over = asSeen(h, ago - dt, () => fresh.filter(p => stepShot(p, dt)));
      if (over.length) { fresh = fresh.filter(p => !over.includes(p)); state.projectiles = state.projectiles.filter(p => !over.includes(p)); }
    }
    // For the others the shot starts far from the hero, or it is over already. A short trace shows them where it came from.
    if (lag > SMALL_LAG) all.forEach((p, i) => { if (!(p.radius > 30)) fxBeam(start[i].x, start[i].y, p.x, p.y, p.color, 5, 0.2); });
  } finally { net.skip = skip; net.live = live; }
}
// An order of a guest. Every order comes with its number (n), what the guest saw last (t), and if they show it already (g).
function guestOrder(g, m) {
  const h = g.h, [kind, ...args] = m.o, lag = noteLag(g, m.t), no = Number.isInteger(m.n) ? m.n : 0;
  if (m.g && kind !== 'fire') lookBack(g, { lag, no }, () => runOrder(h, kind, args));
  else runOrder(h, kind, args);
  if (kind === 'fire' && m.g && h.wish) Object.assign(h.wish, { lag: Math.max(lag, 0.001), no });          // the shot itself comes a little later, see shootWish
  if (no) g.order = [no, round(state.time, 1000)];
}

/* ---------- the guest gets the time to dodge ---------- */
function whenSeen(u, hit) {
  const wait = lagOf(u);
  if (!wait) hit(); else track.late.push({ at: state.time + wait, hit });
}
// Shots on guests. Every shot remembers its way, and we look where it was at the moment that the guest sees now.
function lateShots() {
  const people = state.heroes.filter(h => h.guest && h.alive && lagOf(h)), t = state.time;
  for (const p of state.projectiles) if (p.type === 'line' && people.some(h => h.team !== p.team)) { if (!p.way) { p.way = []; track.shots.add(p); } p.way.push({ t, x: p.x, y: p.y }); }
  for (const p of track.shots) {
    while (p.way.length && p.way[0].t < t - MAX_LAG - 0.1) p.way.shift();
    if (!p.way.length) track.shots.delete(p);
  }
  for (const h of people) {
    const g = h.guest, from = Math.max(g.sawTo || 0, t - MAX_LAG), to = Math.max(from, t - g.lag);
    g.sawTo = to;
    for (const p of [...track.shots]) {
      if (p.team === h.team || p.hit.has(h.id)) continue;
      const old = p.way.findLast(q => q.t <= from), way = p.way.filter(q => q.t > from && q.t <= to); let last = old;
      for (const q of way) {
        const a = last || q, d = Math.hypot(q.x - a.x, q.y - a.y), n = Math.max(1, Math.ceil(d / 15));          // fast shots: look between two places too
        let there = null;
        for (let i = 1; i <= n && !there; i++) { const s = { team: p.team, basic: p.basic, radius: p.radius, x: lerp(a.x, q.x, i / n), y: lerp(a.y, q.y, i / n) }; if (shotTouches(s, h)) there = s; }
        last = q;
        if (!there) continue;
        const x = p.x, y = p.y;
        p.x = there.x; p.y = there.y;
        const stops = shotLands(p, h);
        if (stops) { p.hit.add(h.id); shotEnds(p); track.shots.delete(p); state.projectiles = state.projectiles.filter(o => o !== p); }
        else { p.x = x; p.y = y; }
        break;
      }
    }
  }
}
// After every step of the match at the host.
function lateHits() {
  if (state.over || !net.guests.some(g => g.h)) { clearTrack(); return; }
  rememberPlaces(); lateShots();
  if (!track.late.length) return;
  const due = track.late.filter(q => q.at <= state.time);
  track.late = track.late.filter(q => q.at > state.time);
  for (const q of due) if (!state.over) q.hit();
}

/* =====================================================================
   Guest: do not wait for the host
   ===================================================================== */
// lag: how long an order needs until we see what it did. waits: actions that the host did not confirm yet.
// real: what the host said last about our abilities. dash, face: what our own hero does now.
const mine = { lag: 0.4, waits: [], real: null, done: 0, at: new Map(), dash: null, dashUntil: 0, swingUntil: 0, face: 0, faceUntil: 0, every: 0 };
function clearGuesses() { Object.assign(mine, { lag: 0.4, waits: [], real: null, done: 0, at: new Map(), dash: null, dashUntil: 0, swingUntil: 0, faceUntil: 0, every: 0 }); }

const realInterval = attackInterval;
attackInterval = u => (net.on && net.role === 'guest' && u === state.player && mine.every ? mine.every : realInterval(u));          // the guest does not know all bonuses

function guessNow(no, act) {
  const p = state.player, shots = state.projectiles.length, aoes = state.aoes.length, lasers = state.lasers.length, { x, y, casts, attackTarget, swing } = p;
  net.guess = true;
  try { act(); } finally { net.guess = false; }
  const until = state.time + mine.lag + 0.4;          // if the host did not do it, the guess goes away
  for (const s of state.projectiles.slice(shots)) Object.assign(s, { guess: no, until });
  for (const a of state.aoes.slice(aoes)) Object.assign(a, { guess: no, until, id: -a.id, src: a.follow ? p : null });
  state.lasers.length = lasers; Object.assign(p, { attackTarget, casts });
  if (p.swing > swing) mine.swingUntil = until;
  if (p.dash && typeof p.dash === 'object') { mine.dash = Object.assign(p.dash, { onEnd: null, cut: 0 }); mine.dashUntil = until + p.dash.t; }
  if (p.x !== x || p.y !== y) { ahead.x = p.x; ahead.y = p.y; ahead.past.push({ at: ahead.sent[ahead.sent.length - 1], x: p.x, y: p.y, cx: ahead.cx, cy: ahead.cy }); }          // a jump
  mine.face = p.facing; mine.faceUntil = state.time + (ahead.steer || ahead.goal ? 0.3 : mine.lag + 0.15);
}
// Can we show this order now? Then the host gets a note that we do (g). An action that is not ready is only sent: the host says why it does not work.
function canGuess(kind, args) {
  const p = state.player;
  if (!p || !p.alive || state.over || stunned(p)) return false;
  if (kind === 'fire') return true;
  if (kind === 'cast') { const ab = p.def.abilities[args[0]]; return !!ab && canCast(p, args[0]) && !(ab.ready && ab.ready(p, args[1], args[2])); }
  if (kind === 'gadget') return p.level >= UNLOCK.relic && !p.dash && p.gadgetCd <= 0;
  return kind === 'stim' && p.level >= UNLOCK.flask && p.stims > 0 && p.stimCd <= 0;
}
function guessOrder(no, kind, args) {
  const p = state.player, T = state.time;
  if (kind === 'fire') { runOrder(p, kind, args); if (p.wish) p.wish.no = no; guessShot(); return; }
  const mana = p.mana;
  guessNow(no, () => runOrder(p, kind, args));
  const w = { no, until: T + 2 };
  if (kind === 'cast') Object.assign(w, { slot: args[0], ready: T + p.cds[args[0]], mana: mana - p.mana });
  else if (kind === 'gadget') w.gadget = T + p.gadgetCd; else w.stim = T + p.stimCd;
  mine.waits.push(w);
}
// Like the host: a shot that comes a little too early waits for the next moment.
function guessShot() {
  const p = state.player, w = p.wish;
  if (!w || p.dash || stunned(p)) return;
  if (state.time - w.at > WISH_TIME) p.wish = null; else if (p.atkTimer <= 0) guessNow(w.no, () => shootWish(p));
}

// The host does not know our last actions yet, so its picture says that an ability is still ready. We know it better.
function keepWaits(s) {
  const p = state.player, r = mine.real, T = state.time, left = v => (v ? Math.max(0, v - T) : 0);
  if (s.o) {
    mine.done = s.o[0];
    const sent = mine.at.get(s.o[0]);
    if (sent !== undefined) mine.lag = lerp(mine.lag, clamp(s.o[1] - sent, 0, MAX_LAG), 0.2);
    for (const n of mine.at.keys()) if (n <= s.o[0]) mine.at.delete(n);
  }
  mine.waits = mine.waits.filter(w => w.no > mine.done && w.until > T);
  if (!r) return;
  p.cds = r.cds.map(left); p.gadgetCd = left(r.gadget); p.stims = r.stims; p.stimCd = left(r.stim); p.mana = r.mana;
  for (const w of mine.waits) {
    if (w.slot !== undefined) { p.cds[w.slot] = Math.max(p.cds[w.slot], left(w.ready)); p.mana = Math.max(0, p.mana - w.mana); }
    else if (w.gadget) p.gadgetCd = Math.max(p.gadgetCd, left(w.gadget));
    else if (w.stim) { p.stims = Math.max(0, p.stims - 1); p.stimCd = Math.max(p.stimCd, left(w.stim)); }
  }
}
// The real shots and areas of this order are here: the guess is not needed any more.
function endGuess(no) {
  if (!no) return;
  state.projectiles = state.projectiles.filter(p => p.guess !== no); state.aoes = state.aoes.filter(a => a.guess !== no);
}
function stepGuesses(dt) {
  const p = state.player, T = state.time;
  if (p.alive) { p.atkTimer -= dt; guessShot(); }
  net.guess = true;
  try { state.projectiles = state.projectiles.filter(s => !s.guess || (s.until > T && !stepShot(s, dt))); } finally { net.guess = false; }
  state.aoes = state.aoes.filter(a => !a.guess || (a.until > T && a.t < a.delay));
}
// Our own dash, the same as in updateHero.
function stepDash(p, dt) {
  const d = mine.dash, s = d.speed * dt;
  p.x = clamp(p.x + d.dx * s, 40, WORLD_W - 40); p.y = clamp(p.y + d.dy * s, BAND_TOP, BAND_BOTTOM);
  if (Math.random() < 0.5) fxGhost(p);
  d.t -= dt;
  if (d.t <= 0) { mine.dash = p.dash = null; const q = freeSpot(p.x, p.y, 26); p.x = q.x; p.y = q.y; }
}
