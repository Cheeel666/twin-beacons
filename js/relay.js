'use strict';
/* =====================================================================
   The second way to a friend.

   Two browsers first try to talk to each other directly (see net.js). A VPN or a strict network can
   block that. Then the messages go through a free public message server, over the same kind of
   traffic as normal web pages (a WebSocket with the MQTT protocol).

   Everybody can listen to such a server. So every message is encrypted, with a key made from the name
   of the room. Only people with the invite link know that name.

   openRelay() gives connections that work like the ones of PeerJS: open, send(), on(), close().
   ===================================================================== */
const RELAYS = [{ url: 'wss://broker.hivemq.com:8884/mqtt' }, { url: 'wss://public.cloud.shiftr.io:443/mqtt', login: 'public' }];
const RELAY_EVERY = 1 / 15;           // seconds between two pictures of the match: be polite to a free server
const RELAY_AHEAD = 8;                // so many messages can be on their way. After that, wait for the friend

const openRelay = (() => {
  const enc = new TextEncoder(), dec = new TextDecoder(), LAST = 9e15;       // LAST: the number of the message that ends a connection
  const text = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const hash = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode('twin-beacons ' + s)));
  const hex = b => [...b].map(n => n.toString(16).padStart(2, '0')).join('');
  function packet(type, head, body = []) {
    const size = []; let n = head.length + body.length;
    do { size.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n);
    const out = new Uint8Array(1 + size.length + head.length + body.length);
    out.set([type, ...size, ...head]); out.set(body, 1 + size.length + head.length);
    return out;
  }

  // One message server. It connects again after a problem. tick() runs once per second.
  function openLine(server, inbox, onReady, onBody) {
    let ws = null, buf = new Uint8Array(0), heard = 0, pinged = 0, nextTry = 0, fails = 0;
    const line = {
      ready: false,
      send(topic, body) { if (line.ready && ws.readyState === 1) ws.send(packet(0x30, text(topic), body)); },
      tick(now) {
        if (!ws) { if (now >= nextTry) start(now); return; }
        if (now - heard > (line.ready ? 45000 : 12000)) { drop(now); return; }                      // no answer: start again
        if (line.ready && now - pinged > 20000) { pinged = now; ws.send(packet(0xC0, [])); }
      },
      stop() { nextTry = Infinity; if (ws) drop(0); nextTry = Infinity; },
    };
    function drop(now) {
      const old = ws;
      ws = null; line.ready = false; nextTry = now + Math.min(60000, 2000 * 2 ** fails++);
      old.onopen = old.onmessage = old.onclose = old.onerror = null;
      try { old.close(); } catch (e) { /* it is closed already */ }
    }
    function start(now) {
      heard = pinged = now; buf = new Uint8Array(0);
      try { ws = new WebSocket(server.url, 'mqtt'); } catch (e) { nextTry = Infinity; return; }
      ws.binaryType = 'arraybuffer';
      const name = server.login ? [...text(server.login), ...text(server.login)] : [];
      ws.onopen = () => ws.send(packet(0x10, [...text('MQTT'), 4, server.login ? 0xC2 : 2, 0, 60, ...text('tb' + hex(crypto.getRandomValues(new Uint8Array(9)))), ...name]));
      ws.onclose = ws.onerror = () => { if (ws) drop(performance.now()); };
      ws.onmessage = e => { heard = performance.now(); read(new Uint8Array(e.data)); };
    }
    function read(more) {
      const all = new Uint8Array(buf.length + more.length);
      all.set(buf); all.set(more, buf.length); buf = all;
      while (ws && buf.length > 1) {
        let i = 1, len = 0, m = 1, b;
        do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * m; m *= 128; } while (b & 128 && i < 5);
        if (buf.length < i + len) return;
        const type = buf[0] >> 4, p = buf.slice(i, i + len);
        buf = buf.slice(i + len);
        if (type === 2) { if (p[1]) drop(performance.now()); else ws.send(packet(0x82, [0, 1, ...text(inbox), 0])); }
        else if (type === 9) { line.ready = true; fails = 0; onReady(line); }
        else if (type === 3) onBody(line, p.subarray(2 + (p[0] << 8 | p[1])));
      }
    }
    return line;
  }

  /* room: the name of the room. role: 'host' or 'guest'. onConn gets every new connection, for a guest only one, at once.
     A message inside: kind | who | number | the last number that came from the other side | text
     kinds: h: "hi, are you there?" and its answer. d: data. a: only says which messages came. */
  return function (room, role, onConn) {
    const host = role === 'host', id = hex(crypto.getRandomValues(new Uint8Array(8))), conns = new Map();
    let lines = [], keys = null, topic = '', stopped = false, out = Promise.resolve(), knock = false;
    const inboxOf = who => `twinbeacons/${topic}/${who}`;
    async function seal(to, plain) {
      const iv = crypto.getRandomValues(new Uint8Array(12)), box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(to) }, keys, enc.encode(plain))), all = new Uint8Array(12 + box.length);
      all.set(iv); all.set(box, 12);
      return all;
    }
    // Encryption takes a moment. The queue keeps the right order.
    const post = (line, to, plain) => { out = out.then(async () => { const body = await seal(to, plain); line.send(to, body); }).catch(() => {}); };

    function makeConn(who) {
      const on = { open: [], data: [], close: [], error: [], gap: [] }, to = () => inboxOf(host ? who : 'host');
      let sent = 0, came = 0, reached = 0, told = 0, bye = null;
      const conn = {
        relay: true, open: false, peer: who, line: null,
        on(name, fn) { on[name].push(fn); },
        fire(name, v) { for (const fn of on[name]) fn(v); },
        get bufferSize() { return Math.max(0, sent - reached - RELAY_AHEAD); },
        send(plain) { if (conn.open) { told = came; post(conn.line, to(), ['d', who, ++sent, came, plain].join('|')); } },
        hi(line) { post(line, to(), ['h', who, 0, 0, ''].join('|')); },
        close() { conn.open = false; },
        // The page closes now, so there is no time to encrypt: this message was made before.
        hangUp() { if (conn.open && bye) conn.line.send(to(), bye); conn.open = false; },
        start(line) {
          conn.line = line; conn.open = true;
          seal(to(), ['d', who, LAST, 0, '{"k":"bye"}'].join('|')).then(b => { bye = b; });
        },
        take(kind, n, ack, plain) {
          if (!conn.open || n <= came) return;               // an old message that somebody sends again
          const hole = n !== LAST && n !== came + 1;
          came = n; reached = Math.max(reached, Math.min(ack, sent));
          if (hole) conn.fire('gap');
          if (kind === 'd') conn.fire('data', plain);
          if (conn.open && came !== LAST && kind === 'd' && came - told >= 3) { told = came; post(conn.line, to(), ['a', who, ++sent, came, ''].join('|')); }
        },
      };
      conns.set(who, conn);
      return conn;
    }

    let inn = Promise.resolve();
    function onBody(line, body) {
      inn = inn.then(async () => {
        if (stopped || body.length < 29) return;
        const inbox = inboxOf(host ? 'host' : id);
        let plain; try { plain = dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: body.slice(0, 12), additionalData: enc.encode(inbox) }, keys, body.slice(12))); } catch (e) { return; }      // not from this room
        const [kind, who, n, ack] = plain.split('|', 4), rest = plain.slice(kind.length + who.length + n.length + ack.length + 4);
        let conn = conns.get(who);
        if (kind !== 'h') { if (conn && conn.line === line) conn.take(kind, +n, +ack, rest); return; }
        if (host) {
          if (!conn) { if (conns.size > 200) return; conn = makeConn(who); conn.start(line); onConn(conn); }
          if (conn.open && conn.line === line) conn.hi(line);
        } else if (conn && !conn.line) {
          conn.start(line);
          for (const l of lines) if (l !== line) l.stop();
          conn.fire('open');
        }
      }).catch(e => console.error(e));
    }
    const mine = host ? null : makeConn(id), greet = line => { if (mine && knock && !mine.line) mine.hi(line); };
    if (mine) onConn(mine);
    if (window.WebSocket && window.crypto && crypto.subtle) Promise.all([hash('topic ' + room), hash('key ' + room)]).then(async ([t, k]) => {
      topic = hex(t.subarray(0, 16)); keys = await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt', 'decrypt']);
      if (!stopped) lines = RELAYS.map(s => openLine(s, inboxOf(host ? 'host' : id), greet, onBody));
      for (const l of lines) l.tick(performance.now());
    }).catch(() => {});
    return {
      id,
      get ready() { return lines.some(l => l.ready); },
      knock() { knock = true; },                             // a guest says hi only when the direct way needs too long
      tick(now) { for (const l of lines) { l.tick(now); if (l.ready) greet(l); } },
      stop() { stopped = true; for (const c of conns.values()) c.open = false; for (const l of lines) l.stop(); },
    };
  };
})();
