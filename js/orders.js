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
  h.attackTarget = null; h.autoTarget = false; h.moveTarget = null; h.amove = null; h.hold = false; h.steer = null; h.fire = false;
  if (h.recall) cancelRecall(h);
}
const ORDERS = {
  go(h, x, y) { clearOrders(h); h.moveTarget = groundPoint({ x, y }); },
  sweep(h, x, y) { clearOrders(h); h.amove = groundPoint({ x, y }); },           // walk and attack everything on the way
  attack(h, id) {
    const t = state.units.find(u => u.id === id);
    if (!t || !t.alive || t.team === h.team || t.invulnerable || !sees(h.team, t)) return;
    clearOrders(h); h.attackTarget = t;
  },
  stop(h) { clearOrders(h); h.hold = true; },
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
  // Walking with W A S D. x, y: the direction. fire: 1 while the mouse button is down. px, py: the pointer.
  steer(h, x, y, fire, px, py) {
    const len = Math.hypot(x, y);
    h.steer = len > 0.01 ? { x: x / len, y: y / len } : null; h.fire = !!fire; h.pointer = { x: px, y: py };
    if ((h.steer || h.fire) && h.recall) cancelRecall(h);
    // standing still: walk to the enemy near the pointer and attack it
    if (h.fire && !h.steer) { const t = fireTarget(h, 260); if (t) { h.attackTarget = t; h.autoTarget = false; } }
  },
  aim(h, x, y) { h.pointer = { x, y }; },                                        // for the laser, which follows the pointer
  cheat(h) { cheatCode(h); },                                                    // a secret of one hero
  buy(h, id) {
    if (Object.hasOwn(ITEMS, id) && buyItem(h, id)) forPlayer(h, () => { sfx('buy'); toast(`You bought ${ITEMS[id].name}.`, 'good'); });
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
