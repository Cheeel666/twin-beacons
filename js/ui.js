'use strict';
/* =====================================================================
   Screen: messages, HUD, shop, score table, menu, settings, controls
   ===================================================================== */
const el = {};
for (const n of document.querySelectorAll('[id]')) el[n.id] = n;
let cache = {}, abilityEls = [], slotEls = [], chipEls = [], tiles = {};
function set(key, value, apply) { if (cache[key] !== value) { cache[key] = value; apply(value); } }
function make(tag, cls, html, parent) { const n = document.createElement(tag); if (cls) n.className = cls; if (html !== undefined) n.innerHTML = html; if (parent) parent.appendChild(n); return n; }
function button(cls, html, parent, onClick) { const b = make('button', cls, html, parent); b.type = 'button'; b.addEventListener('click', onClick); return b; }
const fmtTime = t => { const s = Math.max(0, Math.floor(t)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const num = v => Math.round(v).toLocaleString('en-US');

/* ---------- saved progress ---------- */
const career = Object.assign({ level: 1, xp: 0, wins: 0, matches: 0, kills: 0, time: 0, ach: {}, heroWins: {} }, store.get('career', {}));
const sel = Object.assign({ hero: 'archer', diff: 'normal', size: 1, gadgets: {}, paints: {} }, store.get('choice', {}));
if (!HEROES[sel.hero]) sel.hero = 'archer';
if (!DIFFS[sel.diff]) sel.diff = 'normal';
if (!SIZES[sel.size]) sel.size = 1;
const myGadget = () => (GADGETS[sel.gadgets[sel.hero]] ? sel.gadgets[sel.hero] : HEROES[sel.hero].gadget);
const myPaint = () => (PAINTS[sel.paints[sel.hero]] && PAINTS[sel.paints[sel.hero]].level <= career.level ? sel.paints[sel.hero] : 'factory');
const repName = level => REP_NAMES[Math.min(REP_NAMES.length - 1, Math.floor((level - 1) / 2))];

/* =====================================================================
   Messages
   ===================================================================== */
let toastTimer = 0;
function toast(msg, kind) {
  if (state.mode !== 'play') return;
  el.toast.textContent = msg; el.toast.className = 'show' + (kind ? ' ' + kind : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.toast.className = ''; }, 3400);
}
// Big messages wait for each other, so you can read all of them.
const news = { list: [], until: 0 };
function announce(title, sub, kind) {
  if (state.mode !== 'play') return;
  if (news.list.length > 2) news.list.shift();
  news.list.push({ title, sub, kind });
}
function updateNews(now) {
  if (now < news.until) return;
  const n = news.list.shift();
  if (!n) { if (el.announce.className) el.announce.className = ''; return; }
  el.announce.className = '';
  void el.announce.offsetWidth;            // start the animation again
  el.announce.firstElementChild.textContent = n.title; el.announce.lastElementChild.textContent = n.sub || '';
  el.announce.className = 'show ' + (n.kind || '');
  news.until = now + (news.list.length ? 1700 : 2900);
  if (n.kind === 'good' || n.kind === 'bad') sfx('announce');
}
function addFeed(winner, loser) {
  if (state.mode !== 'play') return;
  const face = (h, lost) => `<span class="who ${h.team === DAWN ? 'dawn' : 'dusk'}${lost ? ' lost' : ''}"><i>${faceOf(h.def.id, h.look)}</i>${h === state.player ? 'You' : h.def.name}</span>`;
  const row = make('p', '', (winner ? face(winner) : '<span class="who">City</span>') + `<b>${svg('skull')}</b>` + face(loser, true), el.feed);
  while (el.feed.children.length > 4) el.feed.firstChild.remove();
  setTimeout(() => row.remove(), 7000);
}

/* =====================================================================
   HUD
   ===================================================================== */
const BUFFS = {
  focus: ['Focus', 'buff'], iron: ['Shield', 'shield'], mist: ['Healing', 'heal'], wind: ['Healing', 'heal'], stim: ['Stim', 'stim'], cloak: ['Hidden', 'ghost'], ambush: ['Next hit +', 'blade'], surge: ['Next hit +', 'shard'], drone: ['Shield', 'shield'],
  overdrive: ['Overdrive', 'buff'], barrier: ['Shield', 'shield'], plates: ['Plates', 'shield'], 'p-haste': ['Turbo', 'boots'], 'p-power': ['Overclock', 'bolt'], 'p-shield': ['Aegis', 'shield'], rage: ['Damage chip', 'chip'], afterimage: ['Fast', 'boots'], restart: ['Restart', 'second'],
  stun: ['Stunned', 'bolt', 1], slow: ['Slow', 'dash', 1], virus: ['Burning', 'virus', 1],
};
function showTip(node, html) {
  el.tooltip.innerHTML = html; el.tooltip.hidden = false;
  const r = node.getBoundingClientRect(), w = el.tooltip.offsetWidth, h = el.tooltip.offsetHeight;
  el.tooltip.style.left = clamp(r.left + r.width / 2 - w / 2, 8, window.innerWidth - w - 8) + 'px';
  el.tooltip.style.top = (r.top - h - 12 < 8 ? r.bottom + 12 : r.top - h - 12) + 'px';
}
function hideTip() { el.tooltip.hidden = true; ui.previewRange = 0; }
function tipOn(node, html, range) {
  node.addEventListener('mouseenter', () => { const t = html(); if (t) { showTip(node, t); ui.previewRange = range || 0; } });
  node.addEventListener('mouseleave', hideTip);
}
const itemTip = (id, extra) => `<b>${ITEMS[id].name}</b><p>${ITEMS[id].text}</p>${ITEMS[id].effect ? `<p class="fx">${ITEMS[id].effect}</p>` : ''}${extra ? `<small>${extra}</small>` : ''}`;

function buildHud() {
  const p = state.player;
  cache = {}; abilityEls = []; slotEls = []; tiles = {}; news.list = []; news.until = 0; el.announce.className = ''; el.toast.className = '';
  for (const id of ['abilities', 'items', 'shopUpgrades', 'shopParts', 'feed', 'shopInfo']) el[id].innerHTML = '';
  el.portrait.innerHTML = faceOf(p.def.id, p.look); el.heroName.textContent = p.def.name;
  const key = (cls, icon, k, cost, name, tip, range, use) => {
    const b = button('ability ' + cls, `<span class="ic">${svg(icon)}</span><i class="mask"></i><span class="key">${k}</span><span class="cost">${cost}</span><span class="num"></span>`, el.abilities, () => { use(); canvas.focus(); });
    b.setAttribute('aria-label', `${name}, key ${k}`); tipOn(b, tip, range);
    abilityEls.push({ root: b, mask: b.querySelector('.mask'), num: b.querySelector('.num'), cost: b.querySelector('.cost') });
  };
  const pv = p.def.passive, pb = make('div', 'ability passive', `<span class="ic">${svg(pv.icon)}</span>`, el.abilities);
  tipOn(pb, () => `<b>${pv.name}</b> <i>always on</i><p>${pv.desc(p)}</p>`);
  p.def.abilities.forEach((ab, i) => key(ab.ult ? 'ult' : '', ab.icon, KEYS[i], ab.mana, ab.name,
    () => `<b>${ab.name}</b> <kbd>${KEYS[i]}</kbd><p>${ab.desc(p)}</p><small>Energy ${ab.mana} · ready again after ${cooldownOf(p, ab).toFixed(1).replace('.0', '')} s${p.level < ab.unlock ? ' · unlocks at level ' + ab.unlock : ''}</small>`,
    ab.ai.range || ab.ai.radius, () => { const a = smartAim(p, ab.ai); castAbility(p, i, a.x, a.y); }));
  const g = GADGETS[p.gadget];
  key('gadget', g.icon, 'D', '', g.name, () => `<b>${g.name}</b> <kbd>D</kbd><p>${g.desc(p)}</p><small>Your gadget · ready again after ${g.cd} s</small>`, g.range || g.radius, () => { const a = smartAim(p, { range: 500 }); useGadget(p, a.x, a.y); });
  key('gadget stim', STIM.icon, 'F', '2', STIM.name, () => `<b>${STIM.name}</b> <kbd>F</kbd><p>${STIM.desc(p)}</p>`, 0, () => useStim(p));
  for (let i = 0; i < 6; i++) {
    const s = button('slot', '', el.items, () => { if (p.items[i]) { toggleShop(true); showItem(p.items[i], i); } else toggleShop(); canvas.focus(); });
    s.setAttribute('aria-label', `Item slot ${i + 1}`);
    tipOn(s, () => (p.items[i] ? itemTip(p.items[i], canShop(p) ? `Right-click to sell for ${sellPrice(p.items[i])}` : 'You can sell it at home') : ''));
    s.addEventListener('contextmenu', e => { e.preventDefault(); sell(i); });
    slotEls.push(s);
  }
  const tile = (id, box) => {
    const b = button('tile', `<span class="ic">${svg(id)}</span><span class="nm">${ITEMS[id].name}</span><span class="pr"></span>`, box, () => { showItem(id); buy(id); canvas.focus(); });
    b.addEventListener('mouseenter', () => showItem(id)); b.addEventListener('focus', () => showItem(id));
    tiles[id] = { root: b, price: b.querySelector('.pr') };
  };
  UPGRADE_ORDER.forEach(id => tile(id, el.shopUpgrades)); PART_ORDER.forEach(id => tile(id, el.shopParts));
  showItem(p.def.build[0]);
  for (const [node, team] of [[el.pipsDawn, DAWN], [el.pipsDusk, DUSK]]) node.innerHTML = team === DAWN ? '<i class="big"></i><i></i><i></i>' : '<i></i><i></i><i class="big"></i>';
  // hero pictures at the top (3v3)
  const team = state.size > 1;
  el.roster.hidden = !team; el.roster.innerHTML = ''; chipEls = [];
  if (team) {
    const sides = [DAWN, DUSK].map(t => make('div', t === DAWN ? 'dawn' : 'dusk', '', el.roster));
    for (const h of state.heroes) {
      const c = make('span', 'chip' + (h === p ? ' me' : ''), `${faceOf(h.def.id, h.look)}<b></b><i></i>`, sides[h.team]);
      c.title = h === p ? `You (${h.def.name})` : heroLabel(h, true); chipEls.push({ h, root: c, num: c.querySelector('b') });
    }
  }
}

function smartAim(h, a) {
  const range = (a.range || a.radius || 400) + 100, foe = nearestFoe(h, h.team);
  if (foe && dist(h, foe) < range) return foe;
  return nearestEnemy(h, range) || { x: h.x + Math.cos(h.facing) * 300, y: h.y + Math.sin(h.facing) * 300 };
}

function updateHud() {
  const p = state.player;
  if (!p) return;
  const kills = team => state.heroes.reduce((n, h) => n + (h.team === team ? h.kills : 0), 0);
  set('gold', Math.floor(p.gold), v => { el.gold.textContent = num(v); });
  set('clock', fmtTime(state.time), v => { el.clock.textContent = v; });
  set('kd', kills(DAWN), v => { el.killsDawn.textContent = v; }); set('ke', kills(DUSK), v => { el.killsDusk.textContent = v; });
  set('lvl', p.level, v => { el.level.textContent = v; });
  const hp = clamp(p.hp / p.maxHp, 0, 1), shield = p.buffs.reduce((n, b) => n + (b.shield > 0 ? b.shield : 0), 0);
  set('hpw', Math.round(hp * 300), v => { el.hpFill.style.transform = el.hpLag.style.transform = `scaleX(${v / 300})`; });
  set('hps', Math.round(Math.min(1, shield / p.maxHp) * 200), v => { el.shFill.style.transform = `scaleX(${v / 200})`; });
  set('hpl', p.alive && hp < 0.3, v => el.hud.classList.toggle('low', v));
  set('hpt', `${Math.ceil(p.hp)} / ${Math.round(p.maxHp)}`, v => { el.hpText.textContent = v; });
  set('mw', Math.round(p.mana / p.maxMana * 200), v => { el.manaFill.style.transform = `scaleX(${v / 200})`; });
  set('mt', `${Math.floor(p.mana)} / ${Math.round(p.maxMana)}`, v => { el.manaText.textContent = v; });
  set('xw', p.level >= MAX_LEVEL ? 100 : Math.round(p.xp / xpNeed(p.level) * 100), v => { el.xpFill.style.strokeDasharray = `${v} 100`; });
  set('stats', `${Math.round(p.dmg)} damage · ${p.kills}/${p.deaths}/${p.assists} · ${p.lastHits} last hits`, v => { el.heroStats.textContent = v; });
  const slot = (i, cd, max, locked, noMana) => {
    const a = abilityEls[i];
    set('al' + i, !!locked, v => a.root.classList.toggle('locked', v)); set('am' + i, !!noMana, v => a.root.classList.toggle('nomana', v)); set('aw' + i, cd > 0, v => { a.root.classList.toggle('wait', v); if (!v && cache.built) { a.root.classList.remove('ready'); void a.root.offsetWidth; a.root.classList.add('ready'); } });
    set('ah' + i, Math.round(clamp(cd / max, 0, 1) * 60), v => a.mask.style.setProperty('--k', v / 60)); set('aa' + i, ui.aim === i, v => a.root.classList.toggle('aim', v));
    set('an' + i, locked ? 'Lv ' + locked : cd > 0 ? (cd < 1 ? cd.toFixed(1) : String(Math.ceil(cd))) : '', v => { a.num.textContent = v; });
  };
  p.def.abilities.forEach((ab, i) => slot(i, p.cds[i], cooldownOf(p, ab), p.level < ab.unlock ? ab.unlock : 0, p.mana < ab.mana));
  slot(4, p.gadgetCd, GADGETS[p.gadget].cd); slot(5, p.stims > 0 ? p.stimCd : 0, STIM.cd, 0, p.stims <= 0);
  set('stims', p.stims, v => { abilityEls[5].cost.textContent = v; });
  cache.built = true;
  for (let i = 0; i < 6; i++) set('it' + i, p.items[i] || '', v => { slotEls[i].innerHTML = v ? svg(v) : ''; slotEls[i].classList.toggle('up', !!(v && ITEMS[v].from)); });
  set('buffs', p.buffs.filter(b => BUFFS[b.id] && !(b.id === 'plates' && b.shield <= 0)).map(b => b.id + (b.dur < 100 ? Math.ceil(b.t) : '')).join(), () => {
    el.buffs.innerHTML = p.buffs.filter(b => BUFFS[b.id]).map(b => { const [name, icon, bad] = BUFFS[b.id]; return `<span class="${bad ? 'bad' : ''}">${svg(icon)}${name}${b.dur < 100 ? ` <b>${Math.max(1, Math.ceil(b.t))}</b>` : ''}</span>`; }).join('');
  });
  [state.struct[DAWN], state.struct[DUSK]].forEach((s, team) => {
    const pips = (team === DAWN ? el.pipsDawn : el.pipsDusk).children, list = team === DAWN ? [s.beacon, s.inner, s.outer] : [s.outer, s.inner, s.beacon];
    list.forEach((b, j) => { set('pip' + team + j, b.alive, v => pips[j].classList.toggle('on', v)); set('pih' + team + j, state.time - b.lastDamagedAt < 1.5 && b.alive, v => pips[j].classList.toggle('hit', v)); });
  });
  chipEls.forEach(({ h, root, num: n }, i) => {
    set('ca' + i, h.alive, v => root.classList.toggle('dead', !v)); set('ct' + i, h.alive ? String(h.level) : String(Math.ceil(h.respawn)), v => { n.textContent = v; }); set('cl' + i, Math.round(h.hp / h.maxHp * 30), v => root.style.setProperty('--life', v / 30));
  });
  const wardenOn = state.units.find(u => u.type === 'warden' && u.alive);
  set('evb', state.boss ? 'on' : wardenOn ? 'w' + wardenOn.team : fmtTime(state.bossAt - state.time), v => {
    el.evBoss.className = 'event warden' + (v === 'on' ? ' live' : v === 'w0' ? ' dawn' : v === 'w1' ? ' dusk' : '');
    el.evBoss.innerHTML = svg('skull') + (v === 'on' ? 'Warden is awake' : v === 'w0' ? 'Your Warden' : v === 'w1' ? 'Enemy Warden' : 'Warden ' + v);
  });
  const dark = isBlackout();
  set('evd', dark ? 'on' + Math.ceil(state.blackout.until - state.time) : fmtTime(state.blackout.at - state.time), v => {
    el.evDark.className = 'event dark' + (dark ? ' live' : ''); el.evDark.innerHTML = svg('bolt') + (dark ? `Blackout ${v.slice(2)}` : 'Blackout ' + v);
  });
  set('dead', !p.alive && !state.over, v => { el.deathBanner.hidden = !v; });
  if (!p.alive) set('deadT', Math.ceil(p.respawn), v => { el.deathText.textContent = `You return in ${v} s. You can shop while you wait (P).`; });
  const at = canShop(p), next = nextBuy(p, p.def.build);
  set('canBuy', at && !!next, v => el.shopBtn.classList.toggle('hot', v));
  if (!el.shop.hidden) updateShop(at, next);
  if (!el.board.hidden) set('board', Math.floor(state.time * 2), () => { el.board.innerHTML = scoreTable(); });
}

/* ---------- shop ---------- */
let shownItem = null, shownSlot = -1;
function showItem(id, slot = -1) {
  const p = state.player, it = ITEMS[id]; shownItem = id; shownSlot = slot;
  const parts = it.from ? it.from.map(f => `<button type="button" class="part${p.items.includes(f) ? ' own' : ''}" data-id="${f}">${svg(f)}${ITEMS[f].name}</button>`).join('') : '';
  const into = it.from ? '' : UPGRADE_ORDER.filter(u => ITEMS[u].from.includes(id)).map(u => ITEMS[u].name).join(', ');
  el.shopInfo.innerHTML = `<div class="infoTop"><span class="ic">${svg(id)}</span><div><strong>${it.name}</strong><p>${it.text}</p></div></div>${it.effect ? `<p class="fx">${it.effect}</p>` : ''}${parts ? `<div class="from"><span>Made from</span>${parts}</div>` : `<p class="into">Used in: ${into}</p>`}${slot >= 0 ? `<button type="button" class="btn wide sell">Sell for ${sellPrice(id)}</button>` : ''}`;
  for (const b of el.shopInfo.querySelectorAll('.part')) b.addEventListener('click', () => { buy(b.dataset.id); showItem(id); });
  const s = el.shopInfo.querySelector('.sell'); if (s) s.addEventListener('click', () => { sell(slot); canvas.focus(); });
}
function buy(id) {
  const p = state.player, problem = buyProblem(p, id);
  if (problem) { toast(problem); sfx('deny'); return; }
  buyItem(p, id); sfx('buy'); toast(`You bought ${ITEMS[id].name}.`, 'good');
}
function sell(i) {
  const p = state.player, id = p.items[i];
  if (!id) return;
  if (!canShop(p)) { toast('You can sell only at home.'); sfx('deny'); return; }
  const got = sellPrice(id); sellItem(p, i); hideTip(); sfx('coin'); toast(`You sold ${ITEMS[id].name} for ${got} credits.`); if (!el.shop.hidden) showItem(id);
}
function updateShop(at, next) {
  const p = state.player;
  set('shopOk', at, v => { el.shopNote.textContent = v ? 'You can buy now. Two parts make one upgrade.' : 'You can buy only at home. Press B to go home.'; el.shopNote.classList.toggle('ok', v); });
  const goal = p.def.build.find(b => !has(p, b));
  set('quick', next ? next + priceOf(p, next).price : goal ? 'wait' + goal + Math.ceil(p.gold / 10) : 'done', () => {
    el.quickBuy.disabled = !next || !at;
    el.quickBuy.innerHTML = next ? `<span>Suggested${next !== goal && goal ? ` · part of ${ITEMS[goal].name}` : ''}</span><b>${svg(next)}${ITEMS[next].name}</b><em>${priceOf(p, next).price}</em>` : goal ? `<span>Save credits for</span><b>${svg(goal)}${ITEMS[goal].name}</b><em>${priceOf(p, goal).price}</em>` : '<b>Your set is complete</b>';
  });
  el.quickBuy.dataset.id = next || '';
  for (const id in tiles) {
    const t = tiles[id];
    set('tp' + id, priceOf(p, id).price, v => { t.price.textContent = v; t.price.classList.toggle('cut', v < ITEMS[id].cost); });
    set('tb' + id, !buyProblem(p, id), v => t.root.classList.toggle('can', v)); set('to' + id, p.items.includes(id), v => t.root.classList.toggle('own', v));
  }
}
function toggleShop(force) {
  const open = force !== undefined ? force : el.shop.hidden;
  if (open === !el.shop.hidden) return;
  el.shop.hidden = !open; if (open) { el.help.hidden = true; cache.shopOk = undefined; cache.quick = undefined; } sfx('click');
}
function toggleHelp(open) { el.help.hidden = !open; if (open) el.shop.hidden = true; }

/* ---------- score table ---------- */
const gradeOf = h => {
  const won = state.winner === h.team, m = Math.max(4, state.time / 60), mates = state.heroes.filter(o => o.team === h.team), total = mates.reduce((n, o) => n + o.kills, 0) || 1;
  const s = (h.kills * 2 + h.assists * 1.4 - h.deaths * 1.6) / m * 3.2 + (h.kills + h.assists) / total * 1.6 + h.lastHits / m * 0.28 + h.sum.hero / m / 260 + h.sum.build / m / 380 + h.sum.heal / m / 300 + (won ? 1.6 : 0);
  return { s, g: s > 9.5 ? 'S' : s > 7 ? 'A' : s > 4.7 ? 'B' : s > 2.6 ? 'C' : 'D' };
};
function scoreTable(end) {
  const p = state.player, best = end ? state.heroes.reduce((a, b) => (gradeOf(b).s > gradeOf(a).s ? b : a)) : null;
  const row = h => `<tr class="${h.team === DAWN ? 'dawn' : 'dusk'}${h === p ? ' me' : ''}${h.alive || end ? '' : ' dead'}"><td class="hero"><i>${faceOf(h.def.id, h.look)}</i><span><b>${h === p ? 'You' : h.def.name}</b><small>${h === best ? 'Best player' : `Level ${h.level}`}</small></span></td><td>${h.kills} / ${h.deaths} / ${h.assists}</td><td>${h.lastHits}</td><td>${num(h.sum.hero)}</td><td>${num(h.sum.build)}</td><td>${num(h.sum.heal)}</td><td>${num(h.sum.earned)}</td><td class="its">${h.items.map(i => `<i title="${ITEMS[i].name}" class="${ITEMS[i].from ? 'up' : ''}">${svg(i)}</i>`).join('')}</td></tr>`;
  return `<table class="score2"><thead><tr><th>Hero</th><th>Kills / Deaths / Assists</th><th>Last hits</th><th>Hero damage</th><th>Building damage</th><th>Healing</th><th>Credits</th><th>Items</th></tr></thead>${[DAWN, DUSK].map(t => `<tbody>${state.heroes.filter(h => h.team === t).map(row).join('')}</tbody>`).join('')}</table>`;
}

/* =====================================================================
   Menu
   ===================================================================== */
function radio(box, ids, html, current, choose, cls) {
  box.innerHTML = '';
  for (const id of ids) {
    const b = button(cls || 'pill', html(id), box, () => { choose(id); sfx('click'); refreshMenu(); });
    b.dataset.id = id; b.setAttribute('role', 'radio'); b.addEventListener('mouseenter', () => sfx('hoverTick'));
  }
  box.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
    const all = [...box.children].filter(b => !b.disabled), n = all[(all.indexOf(document.activeElement) + d + all.length) % all.length]; if (n) { n.focus(); n.click(); } e.preventDefault();
  });
  box.current = current;
}
function buildMenu() {
  radio(el.sizePick, Object.keys(SIZES), id => SIZES[id].label, () => String(sel.size), id => { sel.size = Number(id); });
  radio(el.diffPick, Object.keys(DIFFS), id => DIFFS[id].label, () => sel.diff, id => { sel.diff = id; });
  radio(el.gadgetPick, GADGET_IDS, id => svg(GADGETS[id].icon) + `<span class="sr">${GADGETS[id].name}</span>`, myGadget, id => { sel.gadgets[sel.hero] = id; });
  radio(el.paintPick, Object.keys(PAINTS), id => `<span class="sr">${PAINTS[id].name}</span><i></i><i></i><i></i>`, myPaint, id => { if (PAINTS[id].level <= career.level) sel.paints[sel.hero] = id; else ui.lockedPaint = id; });
  radio(el.heroPick, HERO_IDS, id => `${faceOf(id)}<b>${HEROES[id].name}</b>`, () => sel.hero, id => { sel.hero = id; }, 'heroTab');
  refreshMenu();
}
const STAT_NAMES = ['Damage', 'Health', 'Control', 'Speed'];
function refreshMenu() {
  for (const box of [el.sizePick, el.diffPick, el.gadgetPick, el.paintPick, el.heroPick]) for (const b of box.children) { const on = b.dataset.id === box.current(); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }
  const d = HEROES[sel.hero], paint = PAINTS[myPaint()], look = Object.assign({}, d.look, paint.look), g = GADGETS[myGadget()], probe = menuHero();
  el.sizeNote.textContent = SIZES[sel.size].note; el.diffNote.textContent = DIFFS[sel.diff].note; el.gadgetNote.innerHTML = `<b>${g.name}.</b> ${g.desc(probe)}`;
  [...el.paintPick.children].forEach(b => { const q = PAINTS[b.dataset.id], l = Object.assign({}, d.look, q.look); b.classList.toggle('locked', q.level > career.level); [l.armor, l.cloth, l.accent].forEach((c, i) => { b.querySelectorAll('i')[i].style.background = c; }); });
  const locked = ui.lockedPaint && PAINTS[ui.lockedPaint]; ui.lockedPaint = null;
  el.paintNote.textContent = locked ? `${locked.name} unlocks at reputation level ${locked.level}. Play matches to get there.` : paint.name;
  const lookKey = sel.hero + myPaint();
  if (el.stage.dataset.key !== lookKey) {
    el.stage.dataset.key = lookKey; el.stage.style.setProperty('--hero', look.accent); el.startScreen.style.setProperty('--hero', look.accent);
    el.stage.innerHTML = `<div class="frame">${portrait(sel.hero, look)}<span class="scan"></span></div><div class="plateName"><b>${d.name}</b><span>${d.title}</span></div>`;
  }
  el.dossier.innerHTML = `<p class="tags"><span>${d.tag}</span><span>${career.heroWins[sel.hero] || 0} ${career.heroWins[sel.hero] === 1 ? 'win' : 'wins'}</span></p><p class="blurb">${d.blurb}</p>
    <dl class="bars">${d.bars.map((v, i) => `<dt>${STAT_NAMES[i]}</dt><dd aria-label="${v} of 5">${[1, 2, 3, 4, 5].map(n => `<i class="${n <= v ? 'on' : ''}"></i>`).join('')}</dd>`).join('')}</dl>
    <ul class="skills"><li><span class="ic">${svg(d.passive.icon)}</span><div><b>${d.passive.name}</b> <em>always on</em><p>${d.passive.desc(probe)}</p></div></li>${d.abilities.map((a, i) => `<li class="${a.ult ? 'ult' : ''}"><span class="ic">${svg(a.icon)}</span><div><b>${a.name}</b> <kbd>${KEYS[i]}</kbd><p>${a.desc(probe)}</p></div></li>`).join('')}</ul>`;
  const need = repNeed(career.level);
  el.careerBtn.innerHTML = `<span>Reputation ${career.level}</span><b>${repName(career.level)}</b><i style="--k:${clamp(career.xp / need, 0, 1)}"></i>`;
  store.set('choice', { hero: sel.hero, diff: sel.diff, size: sel.size, gadgets: sel.gadgets, paints: sel.paints });
}
const menuHero = () => { const b = HEROES[sel.hero].base; return { level: 1, spellPower: 0, maxHp: b.hp, maxMana: b.mana, dmg: b.dmg, def: HEROES[sel.hero] }; };

/* ---------- settings and career ---------- */
function openCover(node, html) { node.innerHTML = `<div class="box">${html}<button type="button" class="primary done">Done</button></div>`; node.hidden = false; const d = node.querySelector('.done'); d.addEventListener('click', () => { closeCover(node); sfx('click'); }); d.focus(); }
function closeCover(node) { node.hidden = true; if (!el.pause.hidden) el.resumeBtn.focus(); }
function openSettings() {
  const q = [['auto', 'Auto'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']];
  const check = (key, name, note) => `<label class="check"><input type="checkbox" data-key="${key}"${settings[key] ? ' checked' : ''}><span><b>${name}</b><small>${note}</small></span></label>`;
  openCover(el.settings, `<h2>Settings</h2><h3>Graphics</h3><div class="pills" id="qPick">${q.map(([id, n]) => `<button type="button" class="pill" data-id="${id}" aria-pressed="${settings.quality === id}">${n}</button>`).join('')}</div><p class="small">Auto lowers the quality if the game runs slowly.</p>
    <h3>Sound</h3><label class="range">Music<input type="range" min="0" max="1" step="0.05" data-key="music" value="${settings.music}"></label><label class="range">Effects<input type="range" min="0" max="1" step="0.05" data-key="sfx" value="${settings.sfx}"></label><label class="check"><input type="checkbox" id="muteBox"${audio.muted ? ' checked' : ''}><span><b>Mute everything</b><small>Key M</small></span></label>
    <h3>Game</h3>${check('instant', 'Instant abilities', 'Use an ability at once when you press the key, without holding to aim.')}${check('shake', 'Screen shake', 'The camera shakes when something explodes.')}${check('flashes', 'Glitch effects', 'Color flashes and screen glitches when you are hit.')}`);
  const save = () => store.set('settings', settings);
  for (const b of el.settings.querySelectorAll('#qPick button')) b.addEventListener('click', () => { settings.quality = b.dataset.id; save(); applyQuality(); for (const o of b.parentNode.children) o.setAttribute('aria-pressed', String(o === b)); sfx('click'); });
  for (const i of el.settings.querySelectorAll('[data-key]')) i.addEventListener('input', () => { settings[i.dataset.key] = i.type === 'range' ? Number(i.value) : i.checked; save(); initAudio(); applyVolume(); });
  el.settings.querySelector('#muteBox').addEventListener('change', e => setMuted(e.target.checked));
}
function openCareer() {
  const need = repNeed(career.level);
  openCover(el.career, `<h2>${repName(career.level)}</h2><p class="small">Reputation level ${career.level}. ${num(career.xp)} of ${num(need)} points to the next level.</p><div class="meter"><i style="--k:${clamp(career.xp / need, 0, 1)}"></i></div>
    <p class="totals"><span><b>${career.matches}</b> ${career.matches === 1 ? 'match' : 'matches'}</span><span><b>${career.wins}</b> ${career.wins === 1 ? 'win' : 'wins'}</span><span><b>${career.kills}</b> ${career.kills === 1 ? 'kill' : 'kills'}</span><span><b>${Math.round(career.time / 60)}</b> minutes</span></p>
    <h3>Paint jobs</h3><p class="paintList">${Object.values(PAINTS).map(q => `<span class="${q.level <= career.level ? 'on' : ''}">${q.name}<small>${q.level <= career.level ? 'Unlocked' : 'Level ' + q.level}</small></span>`).join('')}</p>
    <h3>Achievements</h3><ul class="ach">${Object.entries(ACHIEVEMENTS).map(([id, a]) => `<li class="${career.ach[id] ? 'on' : ''}">${svg('star')}<span><b>${a.name}</b><small>${a.text}${id === 'everyone' && !career.ach[id] ? ` ${Object.keys(career.heroWins).length} of ${HERO_IDS.length} done.` : ''}</small></span></li>`).join('')}</ul>`);
}

/* =====================================================================
   Mouse and keys
   ===================================================================== */
const mouse = { sx: 0, sy: 0, down: false, drag: false, seen: false, lastCmd: 0 };
function mouseWorld() {
  const p = state.player;
  if (!mouse.seen) return p ? { x: p.x + Math.cos(p.facing) * 400, y: p.y + Math.sin(p.facing) * 400 } : { x: cam.x, y: cam.y };
  return { x: (mouse.sx - view.cw / 2) / view.scale + cam.x, y: (mouse.sy - view.ch / 2) / view.scale + cam.y };
}
const laserAim = () => mouseWorld();
function trackPointer(e) { mouse.sx = e.clientX; mouse.sy = e.clientY; mouse.seen = true; }
function enemyAt(x, y) {
  let best = null, bd = Infinity;
  for (const u of state.units) {
    if (!u.alive || u.team === DAWN || u.hidden) continue;
    // Towers are drawn higher than the ground, so the top of a tower can be clicked too.
    const lift = u.kind === 'tower' ? 130 : 0, d = Math.min(Math.hypot(u.x - x, u.y - y), lift ? Math.hypot(px(u.x, lift) - x, py(u.y, lift) - y) : Infinity) - u.r - (u.kind === 'hero' ? 10 : 0);
    if (d < 14 && d < bd) { best = u; bd = d; }
  }
  return best;
}
const groundPoint = w => freeSpot(clamp(w.x, 40, WORLD_W - 40), clamp(w.y, BAND_TOP, BAND_BOTTOM), WALK_PAD);
function issueClick() {
  const p = state.player;
  if (!p || !p.alive || ui.paused) return;
  const w = mouseWorld(), t = enemyAt(w.x, w.y);
  p.hold = false; p.amove = null; if (p.recall) cancelRecall(p);
  if (t) {
    mouse.drag = false;
    if (t.invulnerable) { toast('This building is protected. Destroy the one in front of it first.'); sfx('deny'); return; }
    p.attackTarget = t; p.autoTarget = false; p.moveTarget = null; ui.marker = { x: t.x, y: t.y, attack: true, at: performance.now() };
  } else if (ui.amove) {
    p.attackTarget = null; p.moveTarget = null; p.amove = groundPoint(w); ui.marker = { x: p.amove.x, y: p.amove.y, attack: true, at: performance.now() };
  } else {
    mouse.drag = true; p.attackTarget = null; p.moveTarget = groundPoint(w); ui.marker = { x: p.moveTarget.x, y: p.moveTarget.y, attack: false, at: performance.now() };
  }
  ui.amove = false;
}
// Hold the button to keep walking toward the pointer.
function handleHeldMouse(now) {
  const p = state.player;
  if (!mouse.down || !mouse.drag || !p || !p.alive || now - mouse.lastCmd < 90) return;
  mouse.lastCmd = now; p.attackTarget = null; p.amove = null; p.moveTarget = groundPoint(mouseWorld());
}
const releaseMouse = () => { mouse.down = false; mouse.drag = false; };
canvas.addEventListener('pointerdown', e => {
  if (state.mode !== 'play' || state.over || ui.intro) return;
  e.preventDefault(); canvas.focus(); trackPointer(e);
  if (ui.aim >= 0) { if (e.button === 0) fireAim(); else ui.aim = -1; return; }     // the left button uses the ability, the right button cancels it
  mouse.down = true;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* not important */ }
  issueClick();
});
window.addEventListener('pointermove', trackPointer);
canvas.addEventListener('pointerup', releaseMouse); canvas.addEventListener('pointercancel', releaseMouse);
window.addEventListener('blur', () => { releaseMouse(); ui.aim = -1; el.board.hidden = true; });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { if (state.mode !== 'play') return; e.preventDefault(); cam.zoom = clamp(cam.zoom * Math.exp(-e.deltaY * 0.0012), 0.78, 1.5); }, { passive: false });

const NO_AIM = ['buff', 'heal', 'shield', 'stealth'];
const slotKind = i => (i < 4 ? state.player.def.abilities[i].ai.kind : { blink: 'dash', emp: 'aoeSelf' }[state.player.gadget] || 'buff');
function useSlot(i) {
  const p = state.player, w = mouseWorld();
  // A key pressed during a dash or a stun is remembered for a moment and used as soon as the hero is free.
  if (p.alive && (p.dash || stunned(p))) { ui.queued = { i, at: state.time }; return; }
  ui.queued = null;
  if (i < 4) castAbility(p, i, w.x, w.y); else useGadget(p, w.x, w.y);
}
function useQueued() {
  const q = ui.queued, p = state.player;
  if (!q) return;
  if (!p || !p.alive || state.over || state.time < q.at || state.time > q.at + 0.6) { ui.queued = null; return; }
  if (!p.dash && !stunned(p)) useSlot(q.i);
}
function fireAim() { const i = ui.aim; ui.aim = -1; if (i >= 0) useSlot(i); }
const SLOT_KEYS = { KeyQ: 0, KeyW: 1, KeyE: 2, KeyR: 3, KeyD: 4 };

function setPaused(on) { ui.paused = on; el.pause.hidden = !on; ui.aim = -1; releaseMouse(); if (on) { el.board.hidden = true; el.resumeBtn.focus(); } else canvas.focus(); }
window.addEventListener('keydown', e => {
  if (e.code === 'Escape' && !el.settings.hidden) { closeCover(el.settings); return; }
  if (e.code === 'Escape' && !el.career.hidden) { closeCover(el.career); return; }
  if (state.mode !== 'play' || e.metaKey || e.ctrlKey || e.altKey) return;
  const p = state.player, slot = SLOT_KEYS[e.code];
  if (e.code === 'Tab' && !ui.paused && !state.over) { e.preventDefault(); if (!e.repeat) { cache.board = undefined; el.board.hidden = false; } return; }
  if (e.code === 'Escape') {
    if (ui.aim >= 0 || ui.amove) { ui.aim = -1; ui.amove = false; } else if (!el.shop.hidden || !el.help.hidden) { toggleShop(false); toggleHelp(false); } else if (!state.over && !ui.intro) setPaused(!ui.paused);
    return;
  }
  if (e.repeat || state.over || ui.intro) return;
  if (e.code === 'KeyM') { setMuted(!audio.muted); toast(audio.muted ? 'Sound is off.' : 'Sound is on.'); return; }
  if (ui.paused || !p) return;
  if (e.code === 'KeyP') { toggleShop(); e.preventDefault(); return; }
  if (slot !== undefined) {
    e.preventDefault(); ui.amove = false;
    if (!p.alive) return;
    const ready = slot < 4 ? canCast(p, slot) : p.gadgetCd <= 0;
    if (!ready || settings.instant || NO_AIM.includes(slotKind(slot))) { ui.aim = -1; useSlot(slot); } else ui.aim = slot;
  } else if (e.code === 'KeyF') useStim(p);
  else if (e.code === 'KeyA') { if (p.alive) ui.amove = true; }
  else if (e.code === 'KeyB') { if (p.alive && !p.recall) { startRecall(p); if (p.recall) toast('Going home. Stand still for 4 seconds.'); } }
  else if (e.code === 'KeyS') { p.moveTarget = null; p.attackTarget = null; p.amove = null; p.hold = true; if (p.recall) cancelRecall(p); }
  else if (e.code === 'Space') e.preventDefault();
});
window.addEventListener('keyup', e => {
  if (e.code === 'Tab') el.board.hidden = true;
  if (ui.aim >= 0 && SLOT_KEYS[e.code] === ui.aim && !ui.paused) fireAim();
});
const press = (id, fn, stay) => el[id].addEventListener('click', () => { sfx('click'); fn(); if (!stay) canvas.focus(); });
press('shopBtn', () => toggleShop()); press('shopClose', () => toggleShop(false)); press('helpBtn', () => toggleHelp(el.help.hidden)); press('helpClose', () => toggleHelp(false));
press('menuBtn', () => setPaused(true), true); press('resumeBtn', () => setPaused(false)); press('pauseSettings', openSettings, true); press('settingsBtn', () => { initAudio(); openSettings(); }, true); press('careerBtn', openCareer, true);
el.quickBuy.addEventListener('click', () => { if (el.quickBuy.dataset.id) buy(el.quickBuy.dataset.id); canvas.focus(); });
