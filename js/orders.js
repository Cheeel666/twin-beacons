'use strict';
/* =====================================================================
   Orders: everything that a real player can tell their hero to do.
   The mouse and the keys only make orders. In a match with friends, the orders of a friend come from the network.
   ===================================================================== */
// The connection with friends. Without friends, role is null and on is false. See net.js.
const net = {
  role: null,         // 'host' runs the match, 'guest' plays in the match of a friend
  on: false,          // a match with friends is running
  live: false,        // the match is moving now, so its messages and effects are for everybody
  to: null,           // who gets the messages now: 'me', one guest, or null for everybody
  depth: 0,           // more than 0: inside an effect that was already sent
  guests: [],
  guess: false,       // a guest shows their own action before the host answers, so nothing may change the match now. See lag.js
  skip: null,         // the guest who sees the effects of this action already
};

// Messages, sounds and numbers for only one person: the one who plays this hero. For bots nothing happens.
function forPlayer(h, fn) {
  if (!h) return;
  const to = h === state.player ? 'me' : h.guest;
  if (!to) return;
  const before = net.to;
  net.to = to; fn(); net.to = before;
}

function clearOrders(h) {
  h.attackTarget = null; h.autoTarget = false; h.moveTarget = null; h.amove = null; h.hold = false; h.steer = null; h.wish = null;
  if (h.recall) cancelRecall(h);
}
// A click order. clicks: this player plays with the right mouse button now, so the hero walks and attacks by itself (see updateHero).
function clickOrder(h) { clearOrders(h); h.clicks = true; }
const ORDERS = {
  go(h, x, y) { clickOrder(h); h.moveTarget = groundPoint({ x, y }); },
  sweep(h, x, y) { clickOrder(h); h.amove = groundPoint({ x, y }); },            // walk and attack everything on the way
  attack(h, id) {
    const t = state.units.find(u => u.id === id);
    if (!t || !t.alive || t.team === h.team || t.invulnerable || !sees(h.team, t)) return;
    clickOrder(h); h.attackTarget = t;
  },
  stop(h) { clickOrder(h); h.hold = true; },
  // The left stick. x, y: the direction, from 0 (stand still) to 1 (full speed).
  steer(h, x, y) {
    const len = Math.hypot(x, y), k = len > 1 ? 1 / len : 1;
    h.clicks = false;
    h.steer = len > 0.05 ? { x: x * k, y: y * k } : null;
    if (h.steer && h.recall) cancelRecall(h);
  },
  // The attack stick was released. x, y: the direction of the shot. id: a ghoul, a monster or a building, or 0 for a free shot.
  fire(h, x, y, id) {
    h.clicks = false;
    h.wish = { a: Math.atan2(y, x), id, at: state.time };
    if (h.recall) cancelRecall(h);
  },
  home(h) {
    if (h.recall) return;
    startRecall(h);
    if (h.recall) forPlayer(h, () => toast('Going home. Stand still for 4 seconds.'));
  },
  cast(h, i, x, y) { if (h.def.abilities[i]) castAbility(h, i, x, y); },
  gadget(h, x, y) { useGadget(h, x, y); },
  stim(h) { useStim(h); },
  twin(h) { useTwin(h); },
  mod(h, id) {
    if (pickMod(h, id)) forPlayer(h, () => { sfx('mod'); toast(`${MODS[id].name}: ${MODS[id].text}`, 'good'); shockwave(h.x, h.y, 0.5); });
  },
  aim(h, x, y) { h.pointer = { x, y }; },                                        // for the laser, which follows the pointer
  cheat(h) { cheatCode(h); },                                                    // a secret of one hero
  buy(h, id) {
    if (Object.hasOwn(ITEMS, id) && buyItem(h, id)) forPlayer(h, () => { sfx('buy'); toast(`You bought ${ITEMS[id].name}.`, 'good'); });
  },
  // things from the shops in the park (see park.js)
  art(h, id) {
    if (Object.hasOwn(ARTIFACTS, id) && buyArt(h, id)) forPlayer(h, () => { sfx('buy'); toast(`${ARTIFACTS[id].name}: ${ARTIFACTS[id].text}`, 'good'); if (h.arts.length >= ART_SLOTS) setFlag('artifact'); });
  },
  unart(h, slot, id) {
    if (h.arts[slot] === id && sellArt(h, slot)) forPlayer(h, () => { sfx('coin'); toast(`You sold ${ARTIFACTS[id].name} for ${artSell(id)} dollars.`); });
  },
  ware(h, id) {
    if (Object.hasOwn(WARES, id) && buyWare(h, id)) forPlayer(h, () => { sfx('buy'); toast(`${WARES[id].name}: ${WARES[id].text}`, 'good'); });
  },
  sell(h, slot, id) {
    if (h.items[slot] === id && sellItem(h, slot)) forPlayer(h, () => { sfx('coin'); toast(`You sold ${ITEMS[id].name} for ${sellPrice(id)} dollars.`); });
  },
};
const WHEN_DEAD = ['buy', 'sell', 'mod'];

function runOrder(h, kind, args) {
  if (!h || state.over || !Object.hasOwn(ORDERS, kind) || (!h.alive && !WHEN_DEAD.includes(kind))) return;
  const before = net.live;
  net.live = true; ORDERS[kind](h, ...args); net.live = before;
}
// An order of the person at this computer.
function order(kind, ...args) {
  if (net.on && net.role === 'guest') sendOrder(kind, args); else runOrder(state.player, kind, args);
}
