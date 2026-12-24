'use strict';
/* =====================================================================
   Play with friends: up to 3 people (in 5v5 up to 5) in one team against bots.

   One browser is the host. It runs the real match. The other browsers are guests: they send
   orders ("go there", "use Q") and get back what they must draw, about 30 times per second.
   The browsers talk to each other directly. PeerJS and its free server only help them to meet.
   When a direct connection is not possible, the messages take the second way, see relay.js.

   host to guest:  room, start, snap, stop, old, full, beat, bye
   guest to host:  hello, pick, order, again, beat, bye
   ===================================================================== */
const NET_VERSION = 7;                // change it when the messages change, so different versions do not play together
const SNAP_EVERY = 1 / 30;            // seconds between two pictures of the match
const LOST_AFTER = 12000;             // ms without any message: the other side is gone
const RELAY_AT = 2500, DIRECT_FIRST = 5000;      // ms: when a guest prepares the second way, and when they start to use it
const GONE_AFTER = 12000;             // ms: the meeting server does not know the room. Maybe the host only lost the internet for a moment
const CONNECT_TIME = 60000, TRY_AGAIN = 2000, MAX_TRIES = 10, MEET_AGAIN = 2000, MAX_MEETS = 9;   // ms: when to give up, when to start one more try to reach the host, and one more try to reach the meeting server
// These servers only tell a browser its own internet address. The default list of PeerJS also has
// relay servers that do not exist any more, and waiting for them makes many tries fail.
const PEER_OPTIONS = { config: { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] } };
Object.assign(net, {
  peer: null, conn: null, room: '', link: '', seats: [], me: 0, sent: '', picks: 0,
  nick: '', note: '', problem: '', myDiff: null, myType: null, session: 0, worker: null, beatAt: 0, triedAt: 0, lastAt: 0, startedAt: 0, snapT: 0, sumT: 0, shotId: 0,
  relay: null, knocks: new Map(), knocking: '', goneAt: 0, reAt: 0, hole: false,
});
const cleanNick = v => String(v || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 12);
net.nick = cleanNick(store.get('nick', ''));
const known = (table, id, other) => (typeof id === 'string' && Object.hasOwn(table, id) ? id : other);
const round = (v, k = 10) => Math.round(v * k) / k;
const forFriends = id => placesIn(id) > 1;                 // 1v1 has no place for friends
const fitsRoom = id => forFriends(id) && placesIn(id) > net.guests.length;       // enough places for everybody who is here now?
const roomFull = () => net.guests.length + 1 >= placesIn(sel.type);
const MOST_PLACES = Math.max(...Object.keys(MODES).map(placesIn));

/* =====================================================================
   Connection
   ===================================================================== */
let peerScript = null;
function loadPeer() {                 // the library is loaded only when somebody wants to play online
  if (!peerScript) peerScript = new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'js/peerjs.min.js'; s.onload = ok; s.onerror = () => { peerScript = null; s.remove(); fail(new Error('peerjs')); };
    document.head.appendChild(s);
  });
  return peerScript;
}
function send(conn, msg) {
  if (!conn || !conn.open) return;
  try { conn.send(typeof msg === 'string' ? msg : JSON.stringify(msg)); } catch (e) { /* a closed connection is found by the timer */ }
}
const readable = fn => data => { let m = null; try { m = JSON.parse(data); } catch (e) { return; } if (m && typeof m === 'object') fn(m); };
const NO_SERVER = 'Could not reach the meeting server. Some networks block it. Try again, try another network, or turn your VPN on or off.';

async function connect(role, room, begin) {
  const session = ++net.session, mine = () => session === net.session;
  Object.assign(net, { role, room, link: '', problem: '', guests: [], seats: [], me: 0, sent: '', picks: 0, conn: null, peer: null, openPeer: null, met: false, copied: false, meets: 0, peerAt: 0, beatAt: 0, startedAt: performance.now(), relay: null, knocks: new Map(), knocking: '', goneAt: 0, reAt: 0, hole: false });
  startTimer();
  refreshMenu();
  try { await loadPeer(); } catch (e) { if (mine()) closeRoom(NO_SERVER); return; }
  if (!mine()) return;
  net.openPeer = () => {
    const id = newId(), peer = new Peer(id, PEER_OPTIONS);
    meetings.add(peer); net.peerAt = performance.now();
    peer.on('open', () => {
      if (net.peer === peer) return;                                                          // only connected again
      meetings.delete(peer);
      if (!mine() || net.met) { peer.destroy(); return; }
      net.met = true; net.peer = peer; if (role === 'host') net.room = id;
      dropMeetings(); begin(peer);
    });
    peer.on('error', e => {
      if (!mine() || (net.peer !== peer && !meetings.has(peer))) return;
      if (e.type === 'peer-unavailable') { if (!net.goneAt) net.goneAt = performance.now(); }      // the timer tries again and decides
      else if (e.type === 'browser-incompatible') closeRoom('This browser cannot play with friends. Try a new version of Chrome, Firefox or Safari.');
      else if (meetings.delete(peer)) { peer.destroy(); if (!meetings.size) net.peerAt = 0; }     // try again at the next tick of the timer
    });
  };
  net.openPeer();
}
// The first contact with the meeting server. One request can hang without an error, so the timer starts more of them. The first answer wins.
const meetings = new Set();
const meeting = () => !!net.openPeer && !net.met;
function dropMeetings() { for (const p of meetings) p.destroy(); meetings.clear(); }
const newId = () => 'twin-' + [...crypto.getRandomValues(new Uint8Array(12))].map(n => 'abcdefghijkmnpqrstuvwxyz23456789'[n % 32]).join('');

function openRoom() {
  if (!forFriends(sel.type)) { net.myType = sel.type; sel.type = 'team'; }
  net.note = 'Making your invite link. This can take up to 30 seconds.';
  connect('host', newId(), peer => {
    if (net.link) return;             // connected to the server again
    net.link = location.href.split('#')[0] + '#join=' + net.room;
    net.note = /^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol === 'file:'
      ? 'You run the game from your own computer, so this link works only here. Open the online version to play with friends.' : '';      // '': see refreshLobby
    peer.on('connection', welcome);
    net.relay = openRelay(net.room, 'host', welcome);
    refreshLobby();
  });
}
// Somebody opened the link. They are in the room after their "hello".
function welcome(conn) {
  conn.on('data', readable(m => fromGuest(conn, m)));
  conn.on('close', () => dropGuest(conn));
  conn.on('error', () => dropGuest(conn));
  if (conn.metadata && net.guests.some(g => g.conn.peer === conn.metadata)) net.knocks.set(conn.peer, 0);          // 0: this person is in the room already
  if (net.knocks.get(conn.peer) !== 0) net.knocks.set(conn.peer, performance.now());
  showKnocks();
}
// The host sees that somebody tries to come in, also when it does not work.
function showKnocks() {
  const now = performance.now(), ages = [...net.knocks.values()].filter(t => t).map(t => now - t), before = net.knocking;
  net.knocking = ages.some(t => t < 9000) ? 'A friend opened your link. Connecting…' : ages.some(t => t < 60000) ? 'A friend opened your link, but the connection did not work. Ask them to refresh the page.' : '';
  if (net.knocking !== before) refreshLobby();
}
function joinRoom(id) {
  net.note = 'Connecting to your friend…';
  window.addEventListener('pointerdown', initAudio, { once: true });       // sound can start only after a click
  connect('guest', id, () => { if (!net.conn || net.conn.relay) callHost(); });
}
// A try can fail without an error, so a new one starts every few seconds. The first one that works wins.
const tries = new Set();
function callHost() {
  net.triedAt = performance.now();
  tryConn(net.peer.connect(net.room, { reliable: true, metadata: net.relay ? net.relay.id : '' }));       // so the host knows a friend who is there over the second way
}
function callAgain(now) {
  const relayed = !!net.conn;           // connected over the second way: look for a direct connection for one more minute, but not so often
  if (net.triedAt <= net.startedAt || !net.peer || net.peer.disconnected || now - net.triedAt < (relayed ? 5000 : TRY_AGAIN) || (relayed && now - net.startedAt > 90000)) return;
  const direct = [...tries].filter(c => !c.relay);
  if (direct.length >= MAX_TRIES) { tries.delete(direct[0]); direct[0].close(); }          // the oldest one will not work any more
  callHost();
}
function tryConn(conn) {
  const session = net.session;
  tries.add(conn);
  conn.on('open', () => {
    tries.delete(conn);
    // In the lobby, a direct connection that comes late takes the place of the second way, because it is faster.
    const better = net.conn && net.conn.relay && !conn.relay && !net.on;
    if ((net.conn && !better) || session !== net.session) { conn.close(); return; }
    net.conn = conn; net.lastAt = performance.now();
    const ids = [net.peer && net.peer.id, net.relay && net.relay.id].filter(Boolean);
    if (!conn.relay) {                  // the other tries are not needed any more
      net.openPeer = null; dropMeetings();
      for (const c of tries) c.close();
      tries.clear();
      if (net.relay) net.relay.stop();
      net.relay = null;
    }
    send(conn, { k: 'hello', v: NET_VERSION, ids, n: net.picks, ...myPick() });
    net.note = 'Connected. Waiting for the room…'; refreshLobby();
  });
  conn.on('data', readable(m => { if (net.conn === conn) fromHost(m); }));
  conn.on('close', () => { tries.delete(conn); if (net.conn === conn) closeRoom('The connection to your friend was lost.'); });
  if (conn.relay) conn.on('gap', () => { net.hole = true; });              // a message is missing: ask for everything again
}
function joinFromLink() {
  const m = /^#join=([a-z0-9-]{6,40})$/.exec(location.hash);
  if (m && !net.role) joinRoom(m[1]);
}
window.addEventListener('hashchange', joinFromLink);

function closeRoom(problem) {
  const wasOn = net.on, everybody = net.role === 'host' ? net.guests.map(g => g.conn) : [net.conn], peer = net.peer, relay = net.relay;
  for (const c of everybody) send(c, { k: 'bye' });
  setTimeout(() => { if (peer) peer.destroy(); if (relay) relay.stop(); }, 250);      // time for the last message
  tries.clear(); dropMeetings();
  if (net.worker) net.worker.stop();
  if (net.myDiff) sel.diff = net.myDiff;
  if (net.myType) sel.type = net.myType;
  net.session++;
  Object.assign(net, { role: null, on: false, peer: null, conn: null, relay: null, openPeer: null, guests: [], seats: [], link: '', worker: null, myDiff: null, myType: null, problem: problem || '' });
  if (!problem) { net.room = ''; if (location.hash) history.replaceState(null, '', location.href.split('#')[0]); }
  if (wasOn && !state.over) toMenu(); else refreshMenu();      // after the match, stay on the result screen
}
window.addEventListener('pagehide', () => {
  for (const c of net.role === 'host' ? net.guests.map(g => g.conn) : [net.conn]) if (c && c.hangUp) c.hangUp(); else send(c, { k: 'bye' });
});

// A timer that also works in a hidden tab. The browser stops the normal picture loop there,
// but the match of the host must go on for the friends.
function startTimer() {
  if (net.worker) net.worker.stop();
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 33)'])), w = new Worker(url);
    w.onmessage = onTimer; net.worker = { stop: () => { w.terminate(); URL.revokeObjectURL(url); } };
  } catch (e) { const id = setInterval(onTimer, 33); net.worker = { stop: () => clearInterval(id) }; }
}
// The meeting server forgets a host who is silent, and a browser slows down the clock of PeerJS in a hidden tab. This timer is never slow.
function keepMeeting(now) {
  const peer = net.peer;
  if (!peer || peer.destroyed || now - net.reAt < (peer.disconnected ? 3000 : 20000)) return;
  net.reAt = now;
  try { if (peer.disconnected) peer.reconnect(); else if (net.role === 'host') peer.socket.send({ type: 'HEARTBEAT' }); } catch (e) { /* the next tick tries again */ }
}
function onTimer() {
  const now = performance.now();
  if (now - net.beatAt > 1000) {
    net.beatAt = now;
    if (meeting() && now - net.peerAt > MEET_AGAIN) { if (net.meets++ < MAX_MEETS) net.openPeer(); else if (net.role === 'host') { closeRoom(NO_SERVER); return; } }      // a guest has the second way
    if (net.relay) net.relay.tick(now);
    keepMeeting(now);
    if (net.role === 'host') for (const g of net.guests.slice()) { send(g.conn, { k: 'beat' }); if (now - g.lastAt > LOST_AFTER) dropGuest(g.conn); }
    else if (net.conn) {
      send(net.conn, net.hole ? { k: 'again' } : { k: 'beat' }); net.hole = false;
      if (now - net.lastAt > LOST_AFTER) { closeRoom('The connection to your friend was lost.'); return; }
      if (net.conn.relay && !net.on) callAgain(now);
    } else if (net.goneAt && now - net.goneAt > GONE_AFTER) { closeRoom('This room is closed. Ask your friend for a new link.'); return; }
    else if (now - net.startedAt > CONNECT_TIME) { closeRoom('Could not connect to your friend. Ask them if their page is still open, and try again. If you use a VPN, turn it on or off.'); return; }
    else {
      const age = now - net.startedAt;
      callAgain(now);
      if (!net.relay && age > RELAY_AT) net.relay = openRelay(net.room, 'guest', tryConn);
      if (age > DIRECT_FIRST) net.relay.knock();
      const note = net.goneAt ? 'Your friend does not answer yet. Trying again…' : age > DIRECT_FIRST ? 'A direct connection does not work here. Trying another way…' : net.note;
      if (note !== net.note) { net.note = note; refreshLobby(); }
    }
    if (net.role === 'host') showKnocks();
  }
  if (!net.on || ui.intro || now - lastFrame < 150) return;
  let left = Math.min(1, (now - lastFrame) / 1000);
  lastFrame = now;
  while (left > 0 && net.on) { const dt = Math.min(0.05, left); left -= dt; netStep(dt); if (finale) updateFinale(dt); }
}

/* =====================================================================
   Host: the lobby and the people in it
   ===================================================================== */
const myPick = () => ({ hero: sel.hero, gadget: myGadget(), paint: myPaint(), nick: net.nick });
function takePick(g, m) {
  const taken = [sel.hero, ...net.guests.filter(o => o !== g).map(o => o.hero)], want = known(HEROES, m.hero, null);
  g.hero = want && !taken.includes(want) ? want : g.hero && !taken.includes(g.hero) ? g.hero : HERO_IDS.find(id => !taken.includes(id));
  g.gadget = known(GADGETS, m.gadget, HEROES[g.hero].gadget); g.paint = known(PAINTS, m.paint, 'factory'); g.nick = cleanNick(m.nick); g.n = m.n;
}
// An order from the network must have the right number of values, and the right kind of values.
const TEXT_AT = { buy: 0, sell: 1, mod: 0 };
function goodOrder(o) {
  if (!Array.isArray(o) || !Object.hasOwn(ORDERS, o[0]) || o.length !== ORDERS[o[0]].length) return false;
  return o.slice(1).every((v, i) => (i === TEXT_AT[o[0]] ? typeof v === 'string' : Number.isFinite(v)));
}
function fromGuest(conn, m) {
  const g = net.guests.find(o => o.conn === conn), playing = net.on && !state.over;
  if (g) g.lastAt = performance.now();
  if (m.k === 'hello') {
    for (const [id, t] of net.knocks) if (performance.now() - t > 9000) net.knocks.set(id, 0);          // an old try that did not work: most likely the same friend
    const ids = [conn.peer, ...(Array.isArray(m.ids) ? m.ids.slice(0, 2) : [])], same = net.guests.find(o => o.conn !== conn && o.conn.relay && ids.includes(o.conn.peer));
    for (const id of ids) net.knocks.set(id, 0);
    showKnocks();
    if (same && !g && m.v === NET_VERSION) {          // the same friend, now with a direct connection
      const old = same.conn;
      same.conn = conn; same.lastAt = performance.now(); old.close(); takePick(same, m);
      if (playing) sendStart(same, same.h);
      net.sent = ''; refreshLobby();
      return;
    }
  }
  if (m.k === 'hello' && !g) {
    if (m.v !== NET_VERSION) return send(conn, { k: 'old' });
    if (roomFull()) return send(conn, { k: 'full', more: placesIn(sel.type) < MOST_PLACES });
    const guest = { conn, h: null, lastAt: performance.now() };
    takePick(guest, m); net.guests.push(guest); sfx('click');
    if (playing) joinRunning(guest);
    net.sent = ''; refreshLobby();
  } else if (!g) return;
  else if (m.k === 'pick') { takePick(g, m); net.sent = ''; refreshLobby(); }
  else if (m.k === 'order') { if (playing && goodOrder(m.o)) runOrder(g.h, m.o[0], m.o.slice(1)); }
  else if (m.k === 'again') {          // some messages did not reach this friend: send everything new
    if (playing) sendStart(g, g.h); else if (!net.on) send(conn, { k: 'stop' });
    net.sent = ''; refreshLobby();
  } else if (m.k === 'bye') dropGuest(conn);
}
function dropGuest(conn) {
  const g = net.guests.find(o => o.conn === conn), h = g && g.h;
  if (!g) return;
  net.guests.splice(net.guests.indexOf(g), 1);
  conn.close();
  if (net.on && !state.over && h) {   // a bot plays this hero now
    const name = g.nick || 'Your friend';
    h.guest = null; h.left = true; h.ai = makeAi(state.mateCfg, h.slot); h.flow = newFlow(); h.steer = null; h.fire = false; h.offer = null;
    while (h.modPicks > 0) { h.modPicks--; addMod(h, rollMods(h, 1)[0]); }
    tellAll(() => { setNick(h.slot, ''); toast(`${name} left. A bot plays ${h.def.name} now.`); });
  }
  net.sent = ''; refreshLobby();
}
// Somebody comes during the match: they get a hero that a bot plays now, first the one that lost its player.
function joinRunning(g) {
  const free = state.heroes.filter(h => h.team === DAWN && h.ai), h = free.find(o => o.left) || free[0];
  h.ai = null; h.guest = g; h.left = false; h.look = Object.assign({}, h.def.look, PAINTS[g.paint].look); h.paint = g.paint;
  clearOrders(h);
  h.nick = g.nick; sendStart(g, h);
  tellAll(() => { setNick(h.slot, g.nick); toast(`${g.nick || 'Your friend'} plays ${h.def.name} now.`, 'good'); });
}
function tellAll(fn) { const before = net.live; net.live = true; fn(); net.live = before; }
function setNick(slot, nick) { state.heroes[slot].nick = cleanNick(nick); }

/* =====================================================================
   Host: start and end
   ===================================================================== */
function startOnline() {
  if (net.role !== 'host') return;
  const crew = [myPick(), ...net.guests.map(g => ({ hero: g.hero, gadget: g.gadget, paint: g.paint, nick: g.nick, guest: g }))];
  net.on = true; net.snapT = 0; net.sumT = 0;
  el.pauseNote.textContent = 'The match goes on while this menu is open. If you leave, it ends for everybody.';
  startPlay({ type: forFriends(sel.type) ? sel.type : 'team', diff: sel.diff, crew });
  crew.forEach((q, i) => { state.heroes[i].paint = q.paint; if (q.guest) sendStart(q.guest, state.heroes[i]); });
  // Most effects are added to this list directly, so the list itself tells the friends about them.
  const list = state.fx;
  list.push = f => { if (sharing() && !net.to) shareFx(f); return Array.prototype.push.call(list, f); };
}
function sendStart(g, h) {
  const crowd = state.heroes.filter(o => !o.oneLife);          // hunters of the Night Shift come later, with the snapshots
  Object.assign(g, { h, known: crowd.length, events: [], units: new Map(), shots: new Set(), aoes: new Set(), rows: {} });
  send(g.conn, {
    k: 'start', type: state.type, diff: state.diff, me: h.slot, t: round(state.time, 1000), teams: [0, 1].map(t => crowd.filter(o => o.team === t).map(o => o.def.id)),
    crew: state.heroes.filter(o => o.team === DAWN).map(o => ({ gadget: o.gadget, paint: o.paint || 'factory', nick: o.nick })),
    ids: [...crowd, ...structuresOf(DAWN), ...structuresOf(DUSK)].map(u => u.id),
  });
}
// Called when somebody goes back to the menu.
function stopOnline() {
  if (!net.on) return;
  if (net.role === 'host') for (const g of net.guests) { if (!state.over) send(g.conn, { k: 'stop' }); g.h = null; }
  net.on = false;
}
function leaveMatch() { if (net.on && net.role === 'guest') closeRoom(); else toMenu(); }
function sendEnd(winner, beacon) {
  if (!net.on || net.role !== 'host') return;
  for (const g of net.guests) if (g.h) g.events.push(['endMatch', winner, { u: beacon.id }]);
  sendSnaps(true);
}

/* =====================================================================
   Host: messages, sounds and effects for the friends
   ===================================================================== */
const CALLS = {};                     // what a guest can be asked to run
const sharing = () => net.on && net.live && net.role === 'host' && !net.depth && !state.over;
const packArg = a => (typeof a === 'number' ? round(a, 100) : a && typeof a === 'object' ? (a.kind === 'hero' ? { u: a.id } : { x: Math.round(a.x), y: Math.round(a.y) }) : a);
function shareFx(f) {
  const o = {};
  for (const k in f) o[k] = k === 'h' ? { u: f.h.id } : typeof f[k] === 'number' ? round(f[k], 100) : f[k];
  for (const g of net.guests) if (g.h) g.events.push(['fx', o]);
}
// The same function, but at the host it also runs at the computers of the friends who should see or hear it.
function shared(name, fn) {
  CALLS[name] = fn;
  return (...args) => {
    const to = net.to;
    if (to && to !== 'me') { to.events.push([name, ...args.map(packArg)]); return undefined; }
    if (!sharing()) return fn(...args);
    if (!to) { const e = [name, ...args.map(packArg)]; for (const g of net.guests) if (g.h) g.events.push(e); }
    net.depth++;
    try { return fn(...args); } finally { net.depth--; }
  };
}
/* eslint-disable no-func-assign */
toast = shared('toast', toast); announce = shared('announce', announce); addFeed = shared('addFeed', addFeed);
sfx = shared('sfx', sfx); sfxAt = shared('sfxAt', sfxAt); addText = shared('addText', addText);
fxSparks = shared('fxSparks', fxSparks); fxDebris = shared('fxDebris', fxDebris); fxSmoke = shared('fxSmoke', fxSmoke); fxExplode = shared('fxExplode', fxExplode);
fxCoins = shared('fxCoins', fxCoins); shockwave = shared('shockwave', shockwave); bigMoment = shared('bigMoment', bigMoment); hurtFlash = shared('hurtFlash', hurtFlash);
fxVoxels = shared('fxVoxels', fxVoxels); scorch = shared('scorch', scorch); damageText = shared('damageText', damageText); jolt = shared('jolt', jolt); kick = shared('kick', kick); recoil = shared('recoil', recoil);
levelNews = shared('levelNews', levelNews); rankUp = shared('rankUp', rankUp); tapeMark = shared('tapeMark', tapeMark);
setFlag = shared('setFlag', setFlag); setNick = shared('setNick', setNick);

/* =====================================================================
   Host: the state of the match. Only things that changed are sent.
   ===================================================================== */
const at = (t, k = 20) => Math.round((state.time + t) * k);                // "ready in 3 seconds" becomes a moment, so it does not change all the time
function unitRow(u) {
  const flags = (u.alive ? 1 : 0) | (u.hidden ? 2 : 0) | (u.moving ? 4 : 0) | (u.angry ? 8 : 0) | (u.flash > 0 ? 16 : 0) | (u.dash ? 32 : 0) | (u.kind === 'twin' && state.time - (u.castAt || -9) < 0.25 ? 64 : 0);
  const row = [u.id, round(u.x), round(u.y), round(isSoft(u) ? u.facing : u.aim || 0, 50), Math.ceil(u.hp), flags, u.swing > 0 ? round(u.swing, 100) : 0];
  const buffs = u.buffs.filter(b => b.t > 0).map(b => [b.id, at(b.t), b.dur, (b.stealth ? 1 : 0) | (b.slow ? 2 : 0) | (b.atkSpeed ? 4 : 0) | (b.hot ? 8 : 0) | (b.haste ? 16 : 0) | (b.dot ? 32 : 0) | (b.immune ? 64 : 0) | (b.stun ? 128 : 0), Math.round(b.shield || 0)]);
  const target = u.kind === 'tower' && u.target ? u.target.id : 0;
  if (buffs.length || target) row.push(buffs, target);
  return row;
}
const heroRow = h => [h.level, Math.round(h.mana), Math.round(h.maxHp), Math.round(h.maxMana), h.alive ? 0 : at(h.respawn, 10), h.recall ? at(-h.recall.t) : 0, round(h.castAt || -9, 100),
  h.items.join(), h.kills, h.deaths, h.assists, h.lastHits, h.zone ? STEAM.indexOf(h.zone) + 1 : 0, round(h.lastHeroDamageAt, 1), h.mods.join()];
const ready = t => (t > 0 ? at(t) : 0);
const ownRow = h => [Math.floor(h.gold), Math.round(h.xp), h.cds.map(ready), ready(h.gadgetCd), h.stims, ready(h.stimCd), h.attackTarget ? h.attackTarget.id : 0, h.autoTarget ? 1 : 0,
  h.twinCd > 0 ? Math.ceil((state.time + h.twinCd) * 4) * 5 : 0, Math.round(h.flow.v), h.flow.rank, h.flow.chain, at(h.flow.chainAt - state.time), h.modPicks, h.offer ? h.offer.join() : ''];
const worldRow = () => [round(state.bossAt), round(state.blackout.at), round(state.blackout.until), state.powers.map(s => (s.once ? [s.type || 0, Math.round(s.x), Math.round(s.y)] : s.type || 0)), state.camps.map(c => (c.units.some(u => u.alive) ? 1 : 0)),
  [round(state.train.at, 100), state.train.dir, state.train.on ? 1 : 0, state.train.warned ? 1 : 0], nightRow(state.night)];
const nightRow = n => (n ? [n.wave, n.on ? 1 : 0, n.on ? 0 : at(n.next), n.left, n.kills] : 0);

function sendSnaps(last) {
  const units = state.units.map(u => ({ u, id: u.id, row: JSON.stringify(unitRow(u)) })), ids = new Set(units.map(o => o.id));
  const shots = state.projectiles.map(p => { if (!p.nid) p.nid = ++net.shotId; return p; }), shotIds = new Set(shots.map(p => p.nid)), aoeIds = new Set(state.aoes.map(a => a.id));
  const heroes = state.heroes.map(h => JSON.stringify(heroRow(h))), world = JSON.stringify(worldRow()), sums = last || state.time > net.sumT;
  if (sums) net.sumT = state.time + 1;
  for (const g of net.guests) {
    if (!g.h || !g.conn.open) continue;
    if (g.conn.relay && !last) { const now = performance.now(); if (now - (g.snapAt || 0) < RELAY_EVERY * 1000 - 10) continue; g.snapAt = now; }
    const channel = g.conn.dataChannel;
    if (!last && ((channel && channel.bufferedAmount > 8000) || g.conn.bufferSize > 0)) { if (g.events.length > 500) g.events.splice(0, g.events.length - 500); continue; }     // slow internet: do not make a queue of old pictures
    const parts = [`"k":"snap","t":${round(state.time, 1000)}`], add = (key, list) => { if (list.length) parts.push(`"${key}":[${list.join()}]`); };
    const fresh = [], rows = [], gone = [];
    for (const { u, id, row } of units) {
      const was = g.units.get(id);
      if (was === row) continue;
      if (was === undefined && isSoft(u) && u.kind !== 'hero') fresh.push(JSON.stringify([id, u.kind, u.type || '', u.team, u.r, u.maxHp, round(u.born, 100), u.owner ? u.owner.id : 0, ...(u.kind === 'twin' ? [round(u.clock, 100), round(u.len, 100)] : [])]));
      g.units.set(id, row); rows.push(row);
    }
    for (const id of g.units.keys()) if (!ids.has(id)) { gone.push(id); g.units.delete(id); }
    add('new', fresh); add('u', rows); add('gone', gone);
    const shotNew = [], shotRows = [], shotGone = [];
    for (const p of shots) {
      const homing = p.type === 'homing';
      if (!g.shots.has(p.nid)) {
        g.shots.add(p.nid);
        shotNew.push(JSON.stringify([p.nid, homing ? 1 : 0, round(p.x), round(p.y), round(p.a || 0, 50), p.big ? 1 : 0, p.crit ? 1 : 0, p.look || 0, p.color, p.style || 0, p.radius || 0, round(p.dx || 0, 1000), round(p.dy || 0, 1000), p.speed, Math.round(p.traveled || 0)]));
      } else if (homing) shotRows.push(`[${p.nid},${round(p.x)},${round(p.y)},${round(p.a || 0, 50)}]`);
    }
    for (const id of g.shots) if (!shotIds.has(id)) { shotGone.push(id); g.shots.delete(id); }
    add('sn', shotNew); add('s', shotRows); add('sg', shotGone);
    const aoeNew = [], aoeGone = [];
    for (const a of state.aoes) if (!g.aoes.has(a.id)) { g.aoes.add(a.id); aoeNew.push(JSON.stringify([a.id, Math.round(a.x), Math.round(a.y), a.r, a.delay, round(a.t, 100), a.team, a.color, a.big ? 1 : 0, a.style || 0, a.follow ? a.src.id : 0])); }
    for (const id of g.aoes) if (!aoeIds.has(id)) { aoeGone.push(id); g.aoes.delete(id); }
    add('an', aoeNew); add('ag', aoeGone);
    if (state.lasers.length || g.lasers) add('l', state.lasers.length ? state.lasers.map(l => `[${round(l.x)},${round(l.y)},${l.r},${round(l.t, 100)},${l.team},${l.src.id}]`) : ['0']);
    g.lasers = state.lasers.length > 0;
    add('nh', state.heroes.slice(g.known).map(h => JSON.stringify([h.id, h.def.id, h.slot, h.level]))); g.known = state.heroes.length;
    const changed = [];
    heroes.forEach((row, i) => { if (g.rows[i] !== row) { g.rows[i] = row; changed.push(`[${i},${row}]`); } });
    add('h', changed);
    const own = JSON.stringify(ownRow(g.h)); if (g.rows.own !== own) { g.rows.own = own; parts.push(`"me":${own}`); }
    if (g.rows.world !== world) { g.rows.world = world; parts.push(`"w":${world}`); }
    if (sums) parts.push(`"sum":${JSON.stringify(state.heroes.map(h => [h.sum.hero, h.sum.build, h.sum.heal, h.sum.taken, h.sum.earned, h.sum.twin].map(Math.round)))}`);
    if (g.events.length) { parts.push(`"e":${JSON.stringify(g.events)}`); g.events = []; }
    send(g.conn, `{${parts.join()}}`);
  }
}

/* =====================================================================
   Guest: messages from the host
   ===================================================================== */
const sight = { units: new Map(), shots: new Map(), queue: [], t: 0, snap: null, lastT: 0, base: null, late: 0, ways: [], waits: 0, aimAt: 0 };     // what the guest knows about the match
// Messages do not come evenly. base: the fastest way of a message (seconds between the two clocks). late: how late the slow ones come.
// The guest shows the match with this delay, so the next picture is almost always there in time. Only the last 3 seconds count,
// so one bad moment does not make the game slow for long.
function measure(t) {
  const w = sight.ways;
  w.push(performance.now() / 1000 - t); if (w.length > 90) w.shift();
  const sorted = w.slice().sort((a, b) => a - b);
  sight.base = sorted[0]; sight.late = Math.min(0.25, sorted[Math.floor((sorted.length - 1) * 0.95)] - sorted[0]);
}
function fromHost(m) {
  net.lastAt = performance.now();
  if (m.k === 'snap') { if (net.on) { sight.queue.push(m); sight.lastT = m.t; measure(m.t); } }
  else if (m.k === 'room') {
    net.seats = (Array.isArray(m.seats) ? m.seats : []).slice(0, MOST_PLACES).map(s => ({ nick: cleanNick(s.nick), hero: known(HEROES, s.hero, 'archer'), paint: known(PAINTS, s.paint, 'factory') }));
    net.me = Number.isInteger(m.me) ? clamp(m.me, 1, MOST_PLACES - 1) : 1;
    if (!net.myDiff) { net.myDiff = sel.diff; net.myType = sel.type; }
    sel.diff = known(DIFFS, m.diff, 'normal'); sel.type = known(MODES, m.type, 'team');
    // The host has the last word about heroes, but do not undo a choice that is still on its way.
    const mine = net.seats[net.me];
    if (mine && m.n === net.picks && mine.hero !== sel.hero) { sel.hero = mine.hero; net.sent = JSON.stringify(myPick()); }
    net.note = m.playing ? 'The match is running. You will join it now.' : `The match: ${MODES[sel.type].label}. Choose your hero. The host starts it.`;
    if (net.conn.relay) net.note += ' A direct connection does not work here, so you play over a helper server. The game may answer a little later.';
    refreshMenu();
  } else if (m.k === 'start') {
    try { startAsGuest(m); } catch (e) { console.error(e); closeRoom('The match could not start. Refresh the page and join again.'); }
  } else if (m.k === 'stop') { if (net.on) { net.note = 'The host stopped the match. Wait for a new one.'; toMenu(); } }
  else if (m.k === 'old') closeRoom('You and your friend have different versions of the game. Both of you: refresh the page and try again.');
  else if (m.k === 'full') closeRoom(m.more ? 'This room is full. The host can choose 5v5 to get more places.' : 'This room is full.');
  else if (m.k === 'bye') closeRoom('Your friend closed the room.');
}
function sendOrder(kind, args) { send(net.conn, { k: 'order', o: [kind, ...args.map(a => (typeof a === 'number' ? round(a) : a))] }); }

function startAsGuest(m) {
  const teams = m.teams.map(t => t.map(id => known(HEROES, id, 'archer')));
  const crew = m.crew.map((q, i) => ({ hero: teams[0][i], gadget: known(GADGETS, q.gadget, 'blink'), paint: known(PAINTS, q.paint, 'factory'), nick: cleanNick(q.nick) }));
  net.on = true;
  el.pauseNote.textContent = 'The match goes on while this menu is open. If you leave, a bot plays your hero.';
  startPlay({ type: known(MODES, m.type, 'team'), diff: known(DIFFS, m.diff, 'normal'), teams, crew, me: m.me });
  for (const h of state.heroes) { h.mods = []; h.modPicks = 0; h.offer = null; recomputeStats(h); }          // the host knows the real ones
  Object.assign(sight, { units: new Map(), shots: new Map(), queue: [], t: m.t, snap: null, lastT: m.t, base: null, late: 0.03, ways: [] });
  state.time = m.t;
  [...state.heroes, ...structuresOf(DAWN), ...structuresOf(DUSK)].forEach((u, i) => { u.id = m.ids[i]; u.sx = u.x; u.sy = u.y; u.sf = u.facing; sight.units.set(u.id, u); });
}

const OLD_NEWS = ['toast', 'announce', 'addFeed', 'setFlag', 'setNick', 'endMatch'];     // still important when the guest was away for a moment
function runEvent([name, ...args], quiet) {
  if (quiet && !OLD_NEWS.includes(name)) return;
  const real = args.map(a => (a && typeof a === 'object' && 'u' in a ? sight.units.get(a.u) : a));
  if (name === 'fx') {
    const f = real[0];
    if (f.h) { f.h = sight.units.get(f.h.u); if (!f.h) return; }
    state.fx.push(f);
  } else if (name === 'endMatch') endMatch(real[0], real[1]);
  else if (name === 'addFeed') { if (real[1]) CALLS.addFeed(real[0], real[1]); }
  else if (Object.hasOwn(CALLS, name) && !real.includes(undefined)) {
    CALLS[name](...real);
    if (name === 'shockwave' && Math.abs(real[0] - cam.x) < 1000) state.shake = Math.max(state.shake, real[2] * 0.45);
  }
}

// One picture of the match from the host.
function takeSnap(s, quiet) {
  const T = s.t, left = v => (v ? Math.max(0, v / 20 - T) : 0);
  state.time = T; sight.snap = s;
  for (const [id, hero, slot, level] of s.nh || []) {          // an enemy hero who comes with a wave. First, because turrets and Twins need their owner
    const h = makeHero(known(HEROES, hero, 'archer'), DUSK, null, slot, { level });
    Object.assign(h, { id, isNew: true, oneLife: true, mods: [], modPicks: 0, offer: null });
    state.heroes.push(h); state.units.push(h); sight.units.set(id, h);
  }
  for (const [id, kind, type, team, r, maxHp, born, owner, clock, len] of s.new || []) {
    const u = baseUnit(kind, team, 0, 0, r);
    Object.assign(u, { id, type, maxHp, born, isNew: true });
    if (owner) u.owner = sight.units.get(owner);
    if (kind === 'boss') state.boss = u;
    if (kind === 'twin') {
      const o = u.owner, start = born - len;
      if (!o) continue;
      Object.assign(u, { def: o.def, look: o.look, level: o.level, scale: o.scale, clock, len, start, frames: o.tape.f.slice(), events: o.tape.e.filter(e => e.t >= start) });
      o.twins = o.twins.filter(t => t.alive); o.twins.push(u); o.twinUsed++;
    }
    state.units.push(u); sight.units.set(id, u);
  }
  for (const [i, h] of s.h || []) {
    const o = state.heroes[i], hp = o.hp, items = h[7] ? h[7].split(',').filter(id => Object.hasOwn(ITEMS, id)) : [], mods = h[14] ? h[14].split(',').filter(id => Object.hasOwn(MODS, id)) : [];
    if (o.level !== h[0] || o.items.join() !== items.join() || o.mods.join() !== mods.join()) { o.level = h[0]; o.items = items; o.mods = mods; recomputeStats(o); o.hp = hp; }
    Object.assign(o, { mana: h[1], maxHp: h[2], maxMana: h[3], respawnAt: h[4] / 10, recall: h[5] ? { t: T - h[5] / 20, dur: 4 } : null, castAt: h[6], kills: h[8], deaths: h[9], assists: h[10], lastHits: h[11], zone: STEAM[h[12] - 1] || null, lastHeroDamageAt: h[13] });
  }
  for (const [id, x, y, facing, hp, flags, swing, buffs, target] of s.u || []) {
    const u = sight.units.get(id);
    if (!u) continue;
    u.x = u.sx = x; u.y = u.sy = y; u.sf = facing;
    if (isSoft(u)) u.facing = facing; else u.aim = facing;
    if (hp < u.hp && !u.isNew) u.lastDamagedAt = T;
    u.isNew = false; u.hp = hp;
    u.alive = !!(flags & 1); u.hidden = !!(flags & 2); u.moving = !!(flags & 4); u.angry = !!(flags & 8); u.dash = !!(flags & 32);
    if (flags & 16) u.flash = 0.08;
    if (flags & 64) u.castAt = T;
    u.swing = swing;
    u.buffs = (buffs || []).map(([bid, end, dur, f, shield]) => ({ id: bid, end: end / 20, t: end / 20 - T, dur, stealth: f & 1, slow: f & 2, atkSpeed: f & 4, hot: f & 8, haste: f & 16, dot: f & 32, immune: f & 64, stun: f & 128, shield }));
    u.target = target ? sight.units.get(target) : null;
  }
  if (s.gone) {
    const gone = new Set(s.gone);
    for (const id of gone) { const u = sight.units.get(id); if (u) { u.alive = false; if (u === state.boss) state.boss = null; } sight.units.delete(id); }
    state.units = state.units.filter(u => !gone.has(u.id));
  }
  for (const [id, homing, x, y, a, big, crit, look, color, style, radius, dx, dy, speed, traveled] of s.sn || []) {
    const p = { id, type: homing ? 'homing' : 'line', x, y, sx: x, sy: y, a, big: !!big, crit: !!crit, look, color, style, radius, dx, dy, speed, traveled };
    state.projectiles.push(p); sight.shots.set(id, p);
  }
  for (const [id, x, y, a] of s.s || []) { const p = sight.shots.get(id); if (p) { p.x = p.sx = x; p.y = p.sy = y; p.a = a; } }
  if (s.sg) { const gone = new Set(s.sg); state.projectiles = state.projectiles.filter(p => !gone.has(p.id)); for (const id of gone) sight.shots.delete(id); }
  for (const [id, x, y, r, delay, t, team, color, big, style, follow] of s.an || []) state.aoes.push({ id, x, y, r, delay, t, team, color, big: !!big, style, src: follow ? sight.units.get(follow) : null });
  if (s.ag) state.aoes = state.aoes.filter(a => !s.ag.includes(a.id));
  if (s.l) state.lasers = s.l[0] ? s.l.map(([x, y, r, t, team, src]) => ({ x, y, r, t, team, src })) : [];
  if (s.me) {
    const p = state.player, [gold, xp, cds, gadget, stims, stim, target, auto, twin, flow, rank, chain, chainAt, picks, offer] = s.me;
    Object.assign(p, { gold, xp, cds: cds.map(left), gadgetCd: left(gadget), stims, stimCd: left(stim), attackTarget: sight.units.get(target) || null, autoTarget: !!auto, twinCd: left(twin), modPicks: picks, offer: offer ? offer.split(',').filter(id => Object.hasOwn(MODS, id)) : null });
    Object.assign(p.flow, { v: flow, rank: known(FLOW, String(rank), 0) * 1, chain, chainAt: chainAt / 20 });
  }
  if (s.w) {
    [state.bossAt, state.blackout.at, state.blackout.until] = s.w;
    state.powers = state.powers.filter(q => !q.once);
    s.w[3].forEach((v, i) => { if (Array.isArray(v)) state.powers.push({ type: known(POWERS, v[0], null), x: v[1], y: v[2], once: true }); else state.powers[i].type = known(POWERS, v, null); });      // a list: a power-up that somebody dropped
    s.w[4].forEach((on, i) => { state.camps[i].units = on ? [{ alive: true }] : []; });
    const [trainAt, dir, on, warned] = s.w[5]; Object.assign(state.train, { at: trainAt, dir, on: !!on, warned: !!warned });
    if (state.bossAt === null) state.bossAt = Infinity;          // JSON has no Infinity
    if (state.night && s.w[6]) { const [wave, now, next, rest, broken] = s.w[6]; Object.assign(state.night, { wave, on: !!now, nextAt: next / 20, left: rest, kills: broken }); }
  }
  if (s.sum) s.sum.forEach(([hero, build, healed, taken, earned, twin], i) => { state.heroes[i].sum = { hero, build, heal: healed, taken, earned, twin }; });
  refreshInvulnerable();
  for (const e of s.e || []) runEvent(e, quiet);
}

// Between two pictures everything moves smoothly. The guest sees the match a very short time later than the host.
function guestStep(dt) {
  const q = sight.queue, want = sight.base === null ? sight.t : performance.now() / 1000 - sight.base - sight.late - (net.conn && net.conn.relay ? RELAY_EVERY : SNAP_EVERY) - 0.01, from = sight.t;
  if (Math.abs(want - sight.t) > 0.6) sight.t = want; else sight.t += dt * clamp(1 + (want - sight.t) * 3, 0.7, 1.4);
  while (q.length && q[0].t <= sight.t && !state.over) { const s = q.shift(); takeSnap(s, sight.lastT - s.t > 1.5); }
  if (state.over) return;
  if (!q.length && sight.snap && sight.t > sight.snap.t) { sight.t = Math.max(from, sight.snap.t); sight.waits++; }          // no new picture yet: wait for it
  state.time = sight.t;
  const next = q[0], base = sight.snap ? sight.snap.t : sight.t, k = next ? clamp((sight.t - base) / Math.max(0.001, next.t - base), 0, 1) : 0;
  if (next && k > 0) {
    for (const [id, x, y, facing] of next.u || []) {
      const u = sight.units.get(id);
      if (!u || !isSoft(u) || u.isNew || Math.hypot(x - u.sx, y - u.sy) > 260) continue;                // a jump: do not slide
      const nx = lerp(u.sx, x, k), ny = lerp(u.sy, y, k), turn = Math.atan2(Math.sin(facing - u.sf), Math.cos(facing - u.sf));
      if (u.moving) u.walk += Math.hypot(nx - u.x, ny - u.y);
      u.x = nx; u.y = ny; u.facing = u.sf + turn * k;
    }
    for (const [id, x, y] of next.s || []) { const p = sight.shots.get(id); if (p) { p.x = lerp(p.sx, x, k); p.y = lerp(p.sy, y, k); } }
  }
  const T = state.time;
  for (const u of state.units) {
    if (u.flash > 0) u.flash = Math.max(0, u.flash - dt);
    if (u.swing > 0) u.swing = Math.max(0, u.swing - dt);
    if (u.kind === 'turret') u.life = 18 - (T - u.born);
    if (u.kind === 'twin' && !stunned(u)) u.clock += dt;
    settleJolt(u, dt);
    for (const b of u.buffs) b.t = b.end - T;
    if (u.buffs.length) u.buffs = u.buffs.filter(b => b.t > 0);
  }
  for (const h of state.heroes) { if (!h.alive) h.respawn = Math.max(0, h.respawnAt - T); if (h.recall) h.recall.t += dt; }
  const p = state.player;
  for (let i = 0; i < 4; i++) p.cds[i] = Math.max(0, p.cds[i] - dt);
  p.gadgetCd = Math.max(0, p.gadgetCd - dt); p.stimCd = Math.max(0, p.stimCd - dt);
  p.twinCd = Math.max(0, p.twinCd - dt * (1 + FLOW_TWIN * p.flow.rank) / (state.rules.cd || 1));
  if (p.alive) recordTape(p); else p.tape.f.length = p.tape.e.length = 0;          // only for the picture: what the Twin would do
  if (state.night) state.night.next = Math.max(0, (state.night.nextAt || 0) - T);
  const tr = state.train;
  if (tr.on) tr.y = trainStart(tr) + tr.dir * TRAIN.speed * (T - tr.at);
  layTrails();
  for (const s of state.projectiles) if (s.type === 'line') { s.x += s.dx * s.speed * dt; s.y += s.dy * s.speed * dt; s.traveled += s.speed * dt; }
  for (const a of state.aoes) { a.t += dt; if (a.src && a.src.alive) { a.x = a.src.x; a.y = a.src.y; } }
  if (state.lasers.some(l => l.src === p.id) && performance.now() - sight.aimAt > 60) { sight.aimAt = performance.now(); const m = mouseWorld(); sendOrder('aim', [m.x, m.y]); }
}

// The match with friends moves one step. Called from the main loop, or from the timer in a hidden tab.
function netStep(dt) {
  if (net.role === 'guest') { guestStep(dt); updateFx(dt); return; }
  net.live = true; update(dt); net.live = false;
  net.snapT += dt;
  if (net.snapT >= SNAP_EVERY && !state.over) { net.snapT = Math.min(SNAP_EVERY, net.snapT - SNAP_EVERY); sendSnaps(); }
}

/* =====================================================================
   Lobby on the menu screen
   ===================================================================== */
function refreshLobby() {
  const host = net.role === 'host', guest = net.role === 'guest', pick = myPick();
  if (host) {
    const now = JSON.stringify([pick, sel.diff, sel.type, net.guests.length]);
    if (now !== net.sent) {
      net.sent = now;
      net.seats = [pick, ...net.guests].map(q => ({ nick: q.nick, hero: q.hero, paint: q.paint }));
      net.guests.forEach((g, i) => send(g.conn, { k: 'room', seats: net.seats, me: i + 1, n: g.n || 0, diff: sel.diff, type: sel.type, playing: net.on && !state.over }));
    }
  } else if (guest && net.seats.length) {
    const now = JSON.stringify(pick);
    if (now !== net.sent) { net.sent = now; send(net.conn, { k: 'pick', n: ++net.picks, ...pick }); }
    Object.assign(net.seats[net.me] || {}, { nick: pick.nick, hero: pick.hero, paint: pick.paint });
  }
  el.startScreen.classList.toggle('inRoom', !!net.role); el.matchPick.hidden = guest; el.lobby.hidden = !net.role && !net.problem;
  el.lobbyNote.textContent = net.problem || net.knocking || net.note || `Copy the link and send it to your friends. ${MODES[sel.type].label} has places for up to ${placesIn(sel.type) - 1} of them. Bots take the free places.`; el.invite.hidden = !host; el.inviteLink.value = net.link || 'Making your link…'; el.copyBtn.disabled = !net.link; el.seats.hidden = host && !net.link;
  el.nickInput.hidden = !net.role; el.leaveRoomBtn.textContent = net.role ? 'Leave room' : 'Close';
  // For the host, the same button that made the room now copies the link.
  el.friendsBtn.hidden = guest; el.friendsBtn.disabled = host && !net.link; el.friendsBtn.classList.toggle('hot', host && !!net.link && !net.copied);
  el.friendsBtn.textContent = host ? (net.link ? 'Copy invite link' : 'Making your invite link…') : net.problem && location.hash ? 'Try to join again' : 'Play with friends';
  el.pauseCopy.hidden = !host || !net.link || roomFull();                 // friends can also join a running match
  el.startBtn.disabled = el.againBtn.disabled = guest;
  const wait = net.conn ? 'Waiting for the host' : 'Connecting…';         // do not say "waiting" before the friend can see you
  el.startBtn.textContent = guest ? wait : 'Start the night'; el.againBtn.textContent = guest ? wait : 'Play again';
  const taken = net.role ? net.seats.filter((s, i) => i !== net.me).map(s => s.hero) : [];
  for (const b of el.heroPick.children) b.disabled = taken.includes(b.dataset.id);
  for (const b of el.diffPick.children) b.disabled = guest;
  for (const b of el.sizePick.children) { b.disabled = host && !fitsRoom(b.dataset.id); b.title = !b.disabled ? '' : forFriends(b.dataset.id) ? 'There are too many people in the room for this one' : 'You cannot play this one with friends'; }
  if (host) el.sizeNote.textContent = (MODES[sel.type].crewNote || MODES[sel.type].note) + (MODES[sel.type].night && career.nightTeam ? ` Your best with friends: wave ${career.nightTeam}.` : '');
  const places = Math.max(placesIn(sel.type), net.seats.length);
  el.seats.innerHTML = ''; el.seats.classList.toggle('many', places > 3);          // five places: small, all in one row
  if (net.seats.length) for (let i = 0; i < places; i++) {
    const s = net.seats[i];
    if (!s) { make('li', '', '<i></i><b>Free</b><span>Bot</span>', el.seats); continue; }
    make('li', i === net.me ? 'on me' : 'on', `<i>${faceOf(s.hero, Object.assign({}, HEROES[s.hero].look, PAINTS[s.paint].look))}</i><b>${s.nick || HEROES[s.hero].name}</b><span>${i === net.me ? 'You' : i === 0 ? 'Host' : 'Friend'}</span>`, el.seats);
  }
}
el.nickInput.value = net.nick;
el.nickInput.addEventListener('input', () => { net.nick = cleanNick(el.nickInput.value); store.set('nick', net.nick); refreshLobby(); });
el.nickInput.addEventListener('change', () => { el.nickInput.value = net.nick; });
el.inviteLink.addEventListener('focus', () => el.inviteLink.select());
press('friendsBtn', () => { if (net.role === 'host') copyLink(el.friendsBtn); else if (net.problem && location.hash) { net.problem = ''; joinFromLink(); } else { if (location.hash) history.replaceState(null, '', location.href.split('#')[0]); openRoom(); } }, true);
press('leaveRoomBtn', () => closeRoom(), true);
async function copyLink(btn) {
  let ok = true;
  try { await navigator.clipboard.writeText(net.link); } catch (e) {          // the browser can forbid it: try the old way
    const t = document.createElement('textarea'); t.value = net.link; document.body.appendChild(t); t.select(); ok = document.execCommand('copy'); t.remove();
  }
  if (ok) net.copied = true; else if (!el.startScreen.hidden) el.inviteLink.select();
  refreshLobby();
  btn.textContent = ok ? (btn === el.copyBtn ? 'Copied' : 'Copied. Now send it to a friend') : 'Press Ctrl+C or Cmd+C';
  setTimeout(() => { el.copyBtn.textContent = 'Copy link'; el.pauseCopy.textContent = 'Copy invite link'; refreshLobby(); }, 2200);
}
press('copyBtn', () => copyLink(el.copyBtn), true); press('pauseCopy', () => copyLink(el.pauseCopy), true);
