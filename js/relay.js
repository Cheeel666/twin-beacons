'use strict';
/* =====================================================================
   The connection to a friend.

   No single way between two browsers always works. A VPN can block one, a filter can freeze another,
   and a free server can lose messages. So we use all ways at the same time:

   - direct: the browsers talk to each other (WebRTC). The fastest way.
   - own server: many networks do not let two browsers talk directly. Then our own server passes the messages on.
     Near the players this is almost as fast as the direct way. The browser chooses between these two by itself.
   - lines: free public message servers. They help the browsers to find each other, and they carry
     the match while there is no direct way.

   A "link" is the connection to one friend. It gives every message a number, asks for lost messages again,
   and always uses the fastest way that works now. It can change the way in the middle of a match.

   Everybody can listen to a public server. So every message there is encrypted, with a key made from
   the name of the room. Only people with the invite link know that name.
   ===================================================================== */
const LINES = [
  { name: 'HiveMQ', url: 'wss://broker.hivemq.com:8884/mqtt' },
  { name: 'shiftr', url: 'wss://public.cloud.shiftr.io:443/mqtt', login: 'public' },
  { name: 'EMQX', url: 'wss://broker.emqx.io:8084/mqtt', cost: 20 },         // it loses many messages: only when nothing else works
];
// These servers only tell a browser its own internet address.
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478', 'stun:stun.nextcloud.com:443'] }] };
// Our own server. server/README.md tells how to make one, and server/setup.sh prints this line. null: there is none.
// Everybody can read the password here. This is fine: it only lets a browser use the server, and the server has limits.
const OWN_SERVER = { host: '153.51.163.122', user: 'twin', password: '99f56607c3ce8e780d4fcd48', ports: [3478] };
if (OWN_SERVER) ICE.iceServers.push({ urls: [`turn:${OWN_SERVER.host}:3478?transport=udp`, ...OWN_SERVER.ports.map(p => `turn:${OWN_SERVER.host}:${p}?transport=tcp`)], username: OWN_SERVER.user, credential: OWN_SERVER.password });
const RELAY_EVERY = 1 / 15;           // seconds between two pictures of the match over a line: be polite to a free server
const SIGNAL = '\u0001';              // a message that starts with this helps to make the direct way. The game does not see it
const PACK = '\u0002';                // and this: a list of messages in one

const openWire = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const text = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('twin-beacons ' + s)));
  const hex = b => [...b].map(n => n.toString(16).padStart(2, '0')).join('');
  const newName = () => hex(crypto.getRandomValues(new Uint8Array(8)));

  /* ---------- the language of the public servers (MQTT) ---------- */
  function packet(type, head, body = []) {
    const size = []; let n = head.length + body.length;
    do { size.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n);
    const out = new Uint8Array(1 + size.length + head.length + body.length);
    out.set([type, ...size, ...head]); out.set(body, 1 + size.length + head.length);
    return out;
  }
  function mqtt(server, inbox) {
    let buf = new Uint8Array(0);
    const name = server.login ? [...text(server.login), ...text(server.login)] : [], topic = who => text('twinbeacons/' + who);
    return {
      hello: packet(0x10, [...text('MQTT'), 4, server.login ? 0xC2 : 2, 0, 60, ...text('tb' + newName()), ...name]),
      ping: packet(0xC0, []),
      wrap: (to, body) => packet(0x30, topic(to), body),
      read(data, reply, ready, body, bad) {
        const more = new Uint8Array(data), all = new Uint8Array(buf.length + more.length);
        all.set(buf); all.set(more, buf.length); buf = all;
        while (buf.length > 1) {
          let i = 1, len = 0, m = 1, b;
          do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * m; m *= 128; } while (b & 128 && i < 5);
          if (buf.length < i + len) return;
          const type = buf[0] >> 4, p = buf.slice(i, i + len);
          buf = buf.slice(i + len);
          if (type === 2) { if (p[1]) { bad(); return; } reply(packet(0x82, [0, 1, ...topic(inbox), 0])); }
          else if (type === 9) { if (p[2] > 2) { bad(); return; } ready(); }
          else if (type === 3) body(p.slice(2 + (p[0] << 8 | p[1])));
        }
      },
    };
  }
  // One public server. It connects again after a problem. tick() runs once per second.
  function openLine(server, inbox, onBody, log) {
    let ws = null, talk = null, heard = 0, pinged = 0, nextTry = 0, fails = 0;
    const line = {
      name: server.name, cost: server.cost || 1, ready: false, drops: 0,
      send(to, body) { if (line.ready && ws.readyState === 1) ws.send(talk.wrap(to, body)); },
      tick(now) {
        if (!ws) { if (now >= nextTry) start(now); return; }
        if (now - heard > (line.ready ? 7500 : 8000)) { drop(now, 'no answer'); return; }          // some filters freeze a connection after a few kilobytes. A new one works again
        if (line.ready && now - heard > 1900 && now - pinged > 1900) { pinged = now; if (ws.readyState === 1) ws.send(talk.ping); }
      },
      stop() { nextTry = Infinity; if (ws) drop(0, ''); nextTry = Infinity; },
    };
    function drop(now, why) {
      const old = ws;
      if (why) { log(`${server.name}: ${why}`); line.drops++; }
      ws = null; line.ready = false; nextTry = now + Math.min(15000, 1000 * 2 ** fails++);
      old.onopen = old.onmessage = old.onclose = old.onerror = null;
      try { old.close(); } catch (e) { /* it is closed already */ }
    }
    function start(now) {
      heard = pinged = now;
      talk = mqtt(server, inbox);
      try { ws = new WebSocket(server.url, 'mqtt'); } catch (e) { nextTry = Infinity; return; }
      const mine = ws, gone = why => { if (ws === mine) drop(performance.now(), why); };
      ws.binaryType = 'arraybuffer';
      ws.onopen = () => { mine.send(talk.hello); };
      ws.onclose = ws.onerror = () => gone('closed');
      ws.onmessage = e => {
        heard = performance.now();
        talk.read(e.data, b => mine.send(b), () => { line.ready = true; fails = 0; log(`${server.name}: ready`); }, b => onBody(line, b), () => gone('refused'));
      };
    }
    return line;
  }

  /* room: the name of the room. role: 'host' or 'guest'. onLink gets every new link, for a guest only one, at once.
     A message: kind | who | number | the last number that came from the other side | text
     kinds: p, q: "are you there?" and its answer, with the time. d: data. a: which messages came ("!": one is missing). x: the end. */
  return function (room, role, onLink) {
    const host = role === 'host', id = newName(), links = new Map(), ended = new Set(), news = [], born = performance.now();
    let lines = [], keys = null, topic = '', stopped = false, out = Promise.resolve(), inn = Promise.resolve(), linesAt = -1e9;
    const log = s => { news.push(`${((performance.now() - born) / 1000).toFixed(1)}s ${s}`); if (news.length > 60) news.splice(5, 1); };
    const inboxOf = who => `${topic}/${who}`;
    async function seal(to, plain) {
      const iv = crypto.getRandomValues(new Uint8Array(12)), box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(to) }, keys, enc.encode(plain))), all = new Uint8Array(12 + box.length);
      all.set(iv); all.set(box, 12);
      return all;
    }
    const post = (line, to, plain) => { out = out.then(async () => { const body = await seal(to, plain); line.send(to, body); }).catch(() => {}); };       // the queue keeps the right order

    function makeLink(who) {
      const on = { open: [], data: [], close: [] }, to = inboxOf(host ? who : 'host'), ways = new Map(), queue = [], held = [], early = new Map(), pcs = new Map();
      let sent = 0, came = 0, owe = 0, askAt = 0, cur = null, spare = null, bye = null, closed = false, least = 1000, room = 6, heldAt = 0, heardAt = performance.now(), dialAt = 0, dials = 0, tryNo = 0;
      const fire = (name, v) => { for (const fn of on[name]) fn(v); };
      const write = (way, kind, n, body = '') => way.out([kind, who, n, came, body].join('|'));
      const direct = () => { for (const w of ways.values()) if (w.direct && fresh(w)) return w; return null; };
      const pause = w => (w.direct ? 600 : 1000);                   // ms between two pings
      const fresh = (w, now = performance.now()) => now - w.heard < (w.direct ? 2000 : pause(w) * 3 + 1500);
      const cost = w => (w.line ? w.line.cost : 0.7);          // a direct way is a little better than a line with the same delay
      // rtt: the time of an answer. dev: how uneven it is. bad: it answers, but it loses messages of the game
      const speed = w => (w.rtt === null ? 5000 : (w.rtt + 2 * w.dev) * cost(w)) + w.bad * 500;
      const full = w => w.rtt > 900 && w.rtt > 3 * w.best;          // much slower than before: too many messages wait there, so do not send more than needed
      function choose() {
        const good = [...ways.values()].filter(w => fresh(w) && (!w.direct || w.rtt !== null)).sort((a, b) => speed(a) - speed(b));
        let best = good[0] || null;
        if (best && cur && good.includes(cur) && speed(best) > speed(cur) * 0.7) best = cur;      // do not jump between two ways that are almost the same
        if (best && best !== cur) log(`${host ? 'friend ' + who.slice(0, 4) : 'host'}: now over ${best.name}`);
        if (best && best !== cur) { cur = best; if (cur.rtt) least = cur.rtt; for (const m of queue) again(m); }         // what was on its way over the old one is probably lost
        spare = cur && cur.rtt !== null && cur.rtt + 2 * cur.dev > 130 && !full(cur) ? good.find(w => w !== cur && w.rtt !== null && cost(w) <= 1 && !full(w)) || null : null;
        return best;
      }
      // An uneven way: send everything over a second one too. The first copy that arrives counts.
      const both = (kind, n, body) => { if (cur) write(cur, kind, n, body); if (spare) write(spare, kind, n, body); };
      const wayOf = line => { let w = ways.get(line); if (!w) ways.set(line, w = { name: line.name, line, out: plain => post(line, to, plain), rtt: null, best: 1e9, dev: 0, bad: 0, heard: -1e9, pinged: -1e9 }); return w; };
      // room: how many messages can be on their way over a line. A slow server gets fewer, so the pictures are not old when they arrive.
      function gotUpTo(n) {
        const now = performance.now(); let m = null;
        while (queue.length && queue[0].n <= n) m = queue.shift();
        if (m) room = now - m.born > Math.max(350, 1.8 * least) ? Math.max(1, room * 0.75) : Math.min(12, room + 0.25);
      }
      function answer(hole, way = cur) { if (!way) return; owe = 0; askAt = performance.now(); if (way === cur) both('a', 0, hole ? '!' : ''); else write(way, 'a', 0, hole ? '!' : ''); }
      function again(m, everywhere) {
        m.at = performance.now(); if (everywhere) m.tries++;
        for (const w of everywhere ? ways.values() : [cur]) if (w) write(w, 'd', m.n, m.body);
      }
      const link = {
        open: false, peer: who, on(name, fn) { on[name].push(fn); },
        get slow() { return !cur || !cur.direct; },
        get way() { return cur ? cur.name : ''; },
        get delay() { return cur && cur.rtt !== null ? Math.round(cur.rtt + cur.dev) : 0; },          // ms for an answer
        // Too many messages are on their way, or they need too long: wait, so there is no queue of old pictures.
        get busy() {
          if (!cur) return true;
          if (held.length) return true;
          if (cur.direct) return queue.length > 40 || cur.channel.bufferedAmount > 8000;
          return queue.length >= room || (queue.length > 0 && performance.now() - queue[0].born > Math.max(400, 1.5 * least));
        },
        send(body) {
          if (!link.open) return;
          // The server is full: pack the messages of a short time into one.
          if (cur && !cur.direct && full(cur) || held.length) { held.push(body); if (held.length < 40) return; }
          link.ship(body);
        },
        ship(body) {
          if (held.length) { body = held.length > 1 ? PACK + JSON.stringify(held) : held[0]; held.length = 0; }
          const way = choose(), now = performance.now(), m = { n: ++sent, body, at: now, born: now, tries: 0 };
          queue.push(m); owe = 0;
          if (way) both('d', m.n, body);
        },
        close(quiet) {
          if (closed) return;
          closed = true;
          if (!quiet) for (const w of ways.values()) write(w, 'x', 0);
          link.open = false; ended.add(who); links.delete(who);
          setTimeout(() => { for (const t of pcs.values()) t.pc.close(); }, 300);
        },
        // The page closes now, so there is no time to encrypt: this message was made before.
        hangUp() { for (const w of ways.values()) if (w.direct) write(w, 'x', 0); else if (bye) w.line.send(to, bye); link.open = false; },
        take(way, kind, n, ack, body) {
          if (closed) return;
          const now = performance.now();
          way.heard = heardAt = now;
          if (kind === 'p') write(way, 'q', n);
          else if (kind === 'q') { const t = Math.max(1, now - n); way.dev = way.rtt === null ? t / 4 : way.dev * 0.8 + Math.abs(t - way.rtt) * 0.2; way.rtt = way.rtt === null ? t : way.rtt * 0.8 + t * 0.2; way.best = Math.min(way.best * 1.01, t); if (way === cur) least = Math.min(least * 1.02, t); }          // least: the time of an answer when there is no queue
          else if (kind === 'x') { link.close(true); fire('close'); return; }
          if (!link.open && (kind === 'p' || kind === 'q')) { link.open = true; choose(); seal(to, ['x', who, 0, 0, ''].join('|')).then(b => { bye = b; }); fire('open'); }
          if (!cur || !fresh(cur, now)) choose();
          gotUpTo(ack);
          if (kind === 'a' && body === '!' && queue.length && now - queue[0].at > (cur && cur.rtt || 200) * 0.8) again(queue[0]);
          if (kind !== 'd') return;
          owe++;
          if (n <= came) { if (now - askAt > 250) answer(early.size > 0, way); return; }          // a copy. If it comes late, our answer was lost, so give it on the way that works
          if (n < came + 500) early.set(n, body);
          while (early.has(came + 1)) {
            const b = early.get(++came); early.delete(came);
            for (const one of b[0] === PACK ? JSON.parse(b.slice(1)) : [b]) {
              if (one[0] === SIGNAL) signal(one.slice(1)); else fire('data', one);
              if (closed) return;
            }
          }
          if (early.size && now - askAt > 80) answer(true); else if (owe >= 3) answer(false);
        },
        tick(now) {
          if (closed) return;
          for (const l of lines) if (l.ready) wayOf(l); else ways.delete(l);
          for (const w of ways.values()) if (now - w.pinged > pause(w)) { w.pinged = now; w.bad *= 0.96; write(w, 'p', Math.round(now)); }
          if (!link.open) return;
          choose();
          if (held.length && now - heldAt > 300) { heldAt = now; link.ship(); }
          if (owe && now - askAt > (cur && cur.direct ? 100 : cur && full(cur) ? 500 : 180)) answer(early.size > 0);
          // No answer for too long: send the oldest message again, over all ways. Only this one, because a slow server gets slower with every copy.
          const first = queue[0], wait = first && Math.max(cur && cur.direct ? 500 : 700, 3 * (cur && cur.rtt || 300)) * Math.min(4, 2 ** first.tries);
          // A line that does this is bad. A direct way never loses messages: it only waits when a page stands still for a moment, for example at the start of a match.
          if (first && now - first.at > wait) { if (cur && !cur.direct) cur.bad = Math.min(8, cur.bad + 1); again(first, true); }
          if (!host && !direct() && now > dialAt) dial(now);
        },
        get idle() { return performance.now() - heardAt; },
        about: () => `${link.open ? 'connected' : 'no answer yet'}, now: ${cur ? cur.name : 'nothing'}, waiting messages: ${queue.length}\n` + [...ways.values()].map(w => `    ${w.name}: ${w.heard < 0 ? 'no answer from the friend' : `${fresh(w) ? 'works' : 'silent'}, ${w.rtt === null ? '?' : Math.round(w.rtt)} ms, uneven by ${Math.round(w.dev)} ms`}`).join('\n')
          + [...pcs.values()].map(t => `\n    direct try ${t.n}: ${t.pc.iceConnectionState}, own addresses: ${[...t.own].join(' ') || 'none'}, friend: ${[...t.other].join(' ') || 'none'}`).join(''),
      };

      /* ---------- the direct way. The guest starts it, and starts it again when it breaks ---------- */
      const tell = m => link.send(SIGNAL + JSON.stringify(m));
      const kindOf = c => (/ typ (\w+)/.exec(c) || [])[1] + (/ tcp /i.test(c) ? '/tcp' : '');
      function makePc(n) {
        for (const [k, t] of pcs) if (k < n - 1 && !(t.way && (fresh(t.way) || performance.now() - t.openAt < 5000))) { t.over = true; t.pc.close(); pcs.delete(k); }        // keep the last one: it can still work
        const pc = new RTCPeerConnection(ICE), t = { n, pc, own: new Set(), other: new Set(), ice: [], found: [], way: null, openAt: 0, over: false };
        pcs.set(n, t);
        pc.onicecandidate = e => { if (e.candidate && e.candidate.candidate) { t.own.add(kindOf(e.candidate.candidate)); if (t.found.push(e.candidate.toJSON()) === 1) setTimeout(() => { if (!t.over) tell({ n, ice: t.found.splice(0) }); }, 150); } };          // many addresses in one message
        pc.oniceconnectionstatechange = () => { if (pc.iceConnectionState === 'failed') { log(`direct try ${n}: failed`); } };
        return t;
      }
      function useChannel(t, channel) {
        channel.onopen = () => {
          if (closed) return;
          log(`direct try ${t.n}: open`);
          const now = performance.now();
          t.way = { name: 'direct', direct: true, channel, out: plain => { if (channel.readyState === 'open') try { channel.send(plain); } catch (e) { /* the message is sent again later */ } }, rtt: null, best: 1e9, dev: 0, bad: 0, heard: -1e9, pinged: now }; t.openAt = now;
          ways.set(t, t.way); write(t.way, 'p', Math.round(now));          // it counts only after an answer
          setTimeout(() => nameWay(t).catch(() => {}), 1500);
        };
        channel.onmessage = e => { if (typeof e.data === 'string' && t.way) read(t.way, e.data, link); };
        // Only a way that worked before is worth a new try at once. Otherwise every closed try would start the next one, and their messages would fill the line.
        channel.onclose = () => { const worked = t.way && t.way.rtt !== null && !t.over; if (t.way) log(`direct try ${t.n}: closed`); ways.delete(t); t.way = null; if (worked && !closed) { dials = 0; dialAt = performance.now() + 500; } };
      }
      // Do the messages go over our own server?
      async function nameWay(t) {
        const all = new Map([...await t.pc.getStats()]), list = [...all.values()], pair = list.find(r => r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded');
        const ends = pair ? [all.get(pair.localCandidateId), all.get(pair.remoteCandidateId)] : [];
        if (t.way && ends.some(c => c && c.candidateType === 'relay')) { t.way.name = 'own server'; log(`direct try ${t.n}: over our own server`); }
      }
      async function dial(now) {
        if (!window.RTCPeerConnection) { dialAt = Infinity; return; }
        dialAt = now + (dials < 3 ? 5000 : dials < 6 ? 12000 : 60000); dials++; tryNo++;
        try {
          const t = makePc(tryNo); useChannel(t, t.pc.createDataChannel('game'));
          await t.pc.setLocalDescription(await t.pc.createOffer());
          tell({ n: t.n, sdp: t.pc.localDescription.toJSON() });
        } catch (e) { log('direct: ' + e.message); }
      }
      let steps = Promise.resolve();
      function signal(s) { steps = steps.then(() => onSignal(JSON.parse(s))).catch(e => log('direct: ' + e.message)); }
      async function onSignal(m) {
        if (closed || !window.RTCPeerConnection || !Number.isInteger(m.n)) return;
        let t = pcs.get(m.n);
        if (host && !t && m.sdp && m.sdp.type === 'offer') { t = makePc(m.n); const mine = t; t.pc.ondatachannel = e => useChannel(mine, e.channel); }
        if (!t) return;
        if (m.sdp) {
          await t.pc.setRemoteDescription(m.sdp);
          if (host) { await t.pc.setLocalDescription(await t.pc.createAnswer()); tell({ n: t.n, sdp: t.pc.localDescription.toJSON() }); }
          for (const c of t.ice.splice(0)) await t.pc.addIceCandidate(c).catch(() => {});
        } else if (Array.isArray(m.ice)) for (const c of m.ice.slice(0, 40)) { t.other.add(kindOf(c.candidate)); if (t.pc.remoteDescription) await t.pc.addIceCandidate(c).catch(() => {}); else t.ice.push(c); }
      }
      links.set(who, link); link.wayOf = wayOf;
      return link;
    }

    const cut = plain => { const [kind, who, n, ack] = plain.split('|', 4); return [kind, who, +n, +ack, plain.slice(kind.length + who.length + n.length + ack.length + 4)]; };
    function read(way, plain, link) { const [kind, who, n, ack, body] = cut(plain); if (who === link.peer) link.take(way, kind, n, ack, body); }
    function onBody(line, body) {
      inn = inn.then(async () => {
        if (stopped || body.length < 29) return;
        const inbox = inboxOf(host ? 'host' : id);
        let plain; try { plain = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: body.slice(0, 12), additionalData: enc.encode(inbox) }, keys, body.slice(12))); } catch (e) { return; }      // not from this room
        const [kind, who, n, ack, rest] = cut(plain);
        let link = links.get(who);
        if (!link) {
          if (!host || kind === 'x') return;
          if (ended.has(who)) { post(line, inboxOf(who), ['x', who, 0, 0, ''].join('|')); return; }         // this friend was gone for too long: they must come in again
          if (kind !== 'p' || links.size > 50) return;
          link = makeLink(who); onLink(link);
        }
        link.take(link.wayOf(line), kind, n, ack, rest);
      }).catch(e => console.error(e));
    }

    if (window.WebSocket && window.crypto && crypto.subtle) Promise.all([hash('topic ' + room), hash('key ' + room)]).then(async ([t, k]) => {
      topic = hex(t.subarray(0, 16)); keys = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt', 'decrypt']);
      if (stopped) return;
      lines = LINES.map(s => openLine(s, inboxOf(host ? 'host' : id), onBody, log));
      if (!host) onLink(makeLink(id));
    }).catch(e => log('start: ' + e.message)); else log('this browser cannot encrypt here');
    return {
      get ready() { return lines.some(l => l.ready); },
      tick(now) {
        if (now - linesAt > 1000) { linesAt = now; for (const l of lines) l.tick(now); }
        for (const l of [...links.values()]) { l.tick(now); if (host && l.idle > 40000) l.close(true); }
      },
      stop() { stopped = true; for (const l of [...links.values()]) l.close(true); for (const l of lines) l.stop(); },
      about: () => ['Servers:', ...lines.map(l => `  ${l.name}: ${l.ready ? 'connected' : 'NOT connected'}${l.drops ? `, problems: ${l.drops}` : ''}`), `Friends: ${links.size}`, ...[...links.values()].map(l => `  ${l.peer.slice(0, 4)}: ${l.about()}`), 'What happened:', ...news.map(s => '  ' + s)].join('\n'),
    };
  };
})();
