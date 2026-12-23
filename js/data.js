'use strict';
/* =====================================================================
   Helpers, world layout and all game numbers.
   Files load in this order: data, game, twin, street, bots, audio, post, world, units, juice, portraits, ui, main.
   They share one global scope, so there is nothing to build.
   ===================================================================== */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const rand = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pick = list => list[Math.floor(Math.random() * list.length)];
const $ = id => document.getElementById(id);
const reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
function seeded(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const store = {
  get(key, fallback) { try { const v = localStorage.getItem('twinBeacons.' + key); return v === null ? fallback : JSON.parse(v); } catch (e) { return fallback; } },
  set(key, value) { try { localStorage.setItem('twinBeacons.' + key, JSON.stringify(value)); } catch (e) { /* storage can be blocked */ } },
};

/* =====================================================================
   World layout
   ===================================================================== */
const WORLD_W = 6400, WORLD_H = 1700, MID_X = WORLD_W / 2, LANE_MID_Y = 850;
const BAND_TOP = 240, BAND_BOTTOM = 1460;   // everybody stays between these lines
const VIEW_H = 960;                          // how many world units fit on screen from top to bottom
const DAWN = 0, DUSK = 1, ROGUE = 2;         // the player is always on the Dawn team; Rogue machines belong to nobody
const MAX_LEVEL = 18;
const FOUNTAIN_R = 330;
const WAVE_EVERY = 22;
const PASSIVE_GOLD = 1.9;
const START_GOLD = 500;
const TEAM = [
  { name: 'Dawn', main: '#1fe5ff', dark: '#0b5a78', light: '#c4faff', rgb: '31,229,255' },
  { name: 'Dusk', main: '#ff2e7e', dark: '#7a0f45', light: '#ffc2da', rgb: '255,46,126' },
  { name: 'Rogue', main: '#a6ff3d', dark: '#3d6b10', light: '#e6ffc4', rgb: '166,255,61' },
];
const ACID = '#f6ff4a';

// The road is a soft S-curve. The map is the same for both teams if you turn it by 180 degrees.
const laneY = x => LANE_MID_Y + 150 * Math.sin((x - MID_X) / MID_X * Math.PI);
const FOUNTAIN = [
  { x: 250, y: laneY(250) },
  { x: WORLD_W - 250, y: laneY(WORLD_W - 250) },
];
function structureLayout(team) {
  const m = x => (team === DAWN ? x : WORLD_W - x);
  const s = team === DAWN ? 1 : -1;
  return {
    beacon: { x: m(660), y: laneY(m(660)) },
    inner: { x: m(1500), y: laneY(m(1500)) + s * 150 },
    outer: { x: m(2320), y: laneY(m(2320)) - s * 150 },
  };
}

// City blocks are walls: [x, y, width, depth, height]. Written for the Dawn half, then turned for the Dusk half.
const HALF_BLOCKS = [
  [1130, 985, 400, 175, 120], [1730, 960, 400, 190, 150], [2330, 1000, 360, 180, 110],
  [1840, 1330, 130, 130, 170], [760, 1190, 230, 270, 200], [2810, 1350, 130, 110, 130],
  [900, 240, 330, 170, 190], [1450, 240, 420, 190, 150], [2010, 240, 230, 150, 210], [2480, 240, 330, 200, 160], [2810, 240, 130, 110, 120],
];
const turned = b => [WORLD_W - b[0] - b[2], WORLD_H - b[1] - b[3], b[2], b[3], b[4]];
const BLOCKS = [...HALF_BLOCKS, ...HALF_BLOCKS.map(turned)].map(([x, y, w, d, h], i) => ({ x, y, w, h: d, z: h, i, half: i < HALF_BLOCKS.length ? DAWN : DUSK }));

// Steam hides a hero from enemies who are outside of it.
const HALF_STEAM = [[1630, 1070, 118], [2230, 1075, 118], [2360, 330, 112]];
const STEAM = [...HALF_STEAM, ...HALF_STEAM.map(([x, y, r]) => [WORLD_W - x, WORLD_H - y, r])].map(([x, y, r]) => ({ x, y, r }));

// Camps of rogue machines in the alleys. Each team has two on its own side.
const HALF_CAMPS = [
  { x: 1490, y: 1320, type: 'scrap', respawn: 70 },
  { x: 2230, y: 1330, type: 'enforcer', respawn: 100, chip: 'rage' },
];
const CAMPS = [...HALF_CAMPS.map(c => ({ ...c, team: DAWN })), ...HALF_CAMPS.map(c => ({ ...c, team: DUSK, x: WORLD_W - c.x, y: WORLD_H - c.y }))];
const CAMP_FIRST = 35;
const BOSS_PITS = [{ x: MID_X, y: 1290 }, { x: MID_X, y: 410 }];
const POWER_SPOTS = [{ x: MID_X + 28 * Math.sin(1130 / 150 + 0.6), y: 1130 }, { x: MID_X + 28 * Math.sin(570 / 150 + 0.6), y: 570 }];

/* =====================================================================
   Timers of the map events (seconds)
   ===================================================================== */
const BOSS_FIRST = 210, BOSS_AGAIN = 210;
const POWER_FIRST = 60, POWER_AGAIN = 70;
const BLACKOUT_FIRST = 330, BLACKOUT_AGAIN = 210, BLACKOUT_WARN = 10, BLACKOUT_TIME = 14;

/* =====================================================================
   Items. Parts are cheap. An upgrade is made from two parts and has a special effect.
   ===================================================================== */
const ITEMS = {
  blade:  { name: 'Mono Blade',   cost: 350, text: '+16 attack damage',                stats: { dmg: 16 } },
  servo:  { name: 'Servo Arms',   cost: 400, text: '+20% attack speed',                stats: { as: 0.2 } },
  lens:   { name: 'Target Lens',  cost: 400, text: '+15% chance for a critical hit (175% damage)', stats: { crit: 0.15 } },
  leech:  { name: 'Blood Filter', cost: 450, text: 'Attacks heal you for 10% of the damage', stats: { leech: 0.1 } },
  chip:   { name: 'Neural Chip',  cost: 400, text: '+20% ability damage',              stats: { sp: 0.2 } },
  cell:   { name: 'Power Cell',   cost: 300, text: '+200 energy, +3 energy per second', stats: { mana: 200, manaRegen: 3 } },
  heart:  { name: 'Synth Heart',  cost: 350, text: '+220 health, heals 3 per second',  stats: { hp: 220, hpRegen: 3 } },
  plate:  { name: 'Kevlar Weave', cost: 400, text: 'Take 10% less damage',             stats: { armor: 0.1 } },
  boots:  { name: 'Grav Boots',   cost: 300, text: '+40 move speed',                   stats: { speed: 40 }, boots: true },

  katana:   { name: 'Thermal Katana', cost: 1650, from: ['blade', 'leech'], text: '+42 attack damage, attacks heal you for 16%',
    effect: 'Overheat: below 40% health, attacks heal you twice as much.', stats: { dmg: 42, leech: 0.16 } },
  gauntlet: { name: 'Arc Gauntlets', cost: 1650, from: ['servo', 'blade'], text: '+26 attack damage, +35% attack speed',
    effect: 'Arc: every 4th attack sends lightning to 3 more enemies.', stats: { dmg: 26, as: 0.35 } },
  railcore: { name: 'Railgun Core', cost: 1800, from: ['lens', 'blade'], text: '+38 attack damage, +25% critical chance',
    effect: 'Overcharge: critical hits deal 220% damage.', stats: { dmg: 38, crit: 0.25, critMul: 0.45 } },
  overmind: { name: 'Overmind', cost: 1850, from: ['chip', 'chip'], text: '+65% ability damage',
    effect: 'Focus: your R ability is ready 25% sooner.', stats: { sp: 0.65, ultCdr: 0.25 } },
  cascade:  { name: 'Cascade Deck', cost: 1500, from: ['chip', 'cell'], text: '+35% ability damage, +250 energy, +4 energy per second',
    effect: 'Fast Boot: all abilities are ready 18% sooner.', stats: { sp: 0.35, mana: 250, manaRegen: 4, cdr: 0.18 } },
  virus:    { name: 'Burnout Virus', cost: 1600, from: ['chip', 'heart'], text: '+35% ability damage, +250 health',
    effect: 'Infect: your abilities burn enemies for 4% of their health over 3 seconds.', stats: { sp: 0.35, hp: 250 } },
  cloak:    { name: 'Static Cloak', cost: 1550, from: ['plate', 'chip'], text: 'Take 14% less damage, +25% ability damage',
    effect: 'Static: enemies close to you take damage every second.', stats: { armor: 0.14, sp: 0.25 } },
  titan:    { name: 'Titan Frame', cost: 1600, from: ['heart', 'plate'], text: '+500 health, take 14% less damage',
    effect: 'Self Repair: heal fast after 5 seconds without damage.', stats: { hp: 500, armor: 0.14 } },
  mirror:   { name: 'Mirror Shell', cost: 1500, from: ['plate', 'plate'], text: 'Take 26% less damage',
    effect: 'Reflect: attackers take 20% of their attack damage.', stats: { armor: 0.26 } },
  second:   { name: 'Second Heart', cost: 1700, from: ['heart', 'heart'], text: '+600 health, heals 6 per second',
    effect: 'Restart: when you would fall, you get 30% health instead. Works again after 120 seconds.', stats: { hp: 600, hpRegen: 6 } },
  phase:    { name: 'Phase Boots', cost: 1150, from: ['boots', 'servo'], text: '+65 move speed, +25% attack speed', boots: true,
    effect: 'Afterimage: run 20% faster for 1.5 seconds after each ability.', stats: { speed: 65, as: 0.25 } },
  sprint:   { name: 'Grav Sprinters', cost: 1100, from: ['boots', 'heart'], text: '+60 move speed, +280 health', boots: true,
    effect: 'Stabilizer: slow effects are half as strong on you.', stats: { speed: 60, hp: 280 } },
};
const PART_ORDER = ['blade', 'servo', 'lens', 'leech', 'chip', 'cell', 'heart', 'plate', 'boots'];
const UPGRADE_ORDER = ['katana', 'gauntlet', 'railcore', 'overmind', 'cascade', 'virus', 'cloak', 'titan', 'mirror', 'second', 'phase', 'sprint'];
const SELL_PART = 0.6;

const CREEPS = {
  melee:  { hp: 330, dmg: 13, atkCd: 1.0,  range: 62,  speed: 205, r: 17, gold: 23, xp: 42 },
  ranged: { hp: 220, dmg: 21, atkCd: 1.25, range: 360, speed: 205, r: 15, gold: 18, xp: 32, projSpeed: 800 },
  siege:  { hp: 650, dmg: 30, atkCd: 1.8,  range: 400, speed: 190, r: 25, gold: 45, xp: 65, projSpeed: 700, siegeMul: 2.2 },
  warden: { hp: 2600, dmg: 85, atkCd: 1.5, range: 130, speed: 165, r: 56, gold: 160, xp: 220, siegeMul: 2.6 },
  // only in the Night Shift
  scrap:  { hp: 170, dmg: 14, atkCd: 1.0,  range: 230, speed: 275, r: 15, gold: 14, xp: 24, projSpeed: 750 },
  enforcer: { hp: 1000, dmg: 46, atkCd: 1.4, range: 90, speed: 180, r: 32, gold: 60, xp: 95, siegeMul: 1.4 },
};
const NEUTRALS = {
  scrap:    { name: 'Scrap Drone', hp: 300, dmg: 17, atkCd: 1.1, range: 260, speed: 220, r: 17, gold: 24, xp: 38, projSpeed: 750 },
  enforcer: { name: 'Enforcer', hp: 900, dmg: 44, atkCd: 1.4, range: 90, speed: 225, r: 32, gold: 70, xp: 110 },
  boss:     { name: 'The Warden', hp: 4300, dmg: 88, atkCd: 1.5, range: 170, speed: 200, r: 66, gold: 0, xp: 0 },
};

// dodge: chance to walk out of a marked area. think: seconds between bot decisions. aimErr: aim mistake in radians. cast: chance to use an ability when it could.
const DIFFS = {
  easy:   { label: 'Easy',   note: 'Slow enemies who often miss. Good for a first match.', dodge: 0.1, think: 0.42, aimErr: 0.30, cast: 0.4, lastHit: 0.3,  retreatAt: 0.20, aggro: -0.06, goldMul: 0.85, rep: 0.7 },
  normal: { label: 'Normal', note: 'A fair fight.', dodge: 0.4, think: 0.25, aimErr: 0.12, cast: 0.8, lastHit: 0.7,  retreatAt: 0.27, aggro: 0,     goldMul: 1, rep: 1 },
  hard:   { label: 'Hard',   note: 'Good aim, fast decisions and a little more money.', dodge: 0.75, think: 0.14, aimErr: 0.04, cast: 1,   lastHit: 0.95, retreatAt: 0.30, aggro: 0.07,  goldMul: 1.15, rep: 1.5 },
  chrome: { label: 'Full Chrome', note: 'Almost perfect enemies with 35% more money. Good luck.', dodge: 0.95, think: 0.1, aimErr: 0.015, cast: 1, lastHit: 1, retreatAt: 0.32, aggro: 0.1, goldMul: 1.35, rep: 2.2 },
};

// Match types. size: heroes on each team. crew: the size with friends, if it is different. crewNote: the text for the host.
// xpShare: how much XP each hero gets when 1, 2, 3 or more teammates stand near a dying drone.
// goldShare: part of the drone money that teammates near the last hit also get.
// gold, xp: everybody gets this many times more. cd: abilities need this part of their normal time.
const MODES = {
  duel:  { label: '1v1', size: 1, note: 'You against one enemy hero.', buildingHp: 1.45, bossHp: 0.8, xpShare: [1], goldShare: 0 },
  team:  { label: '3v3', size: 3, note: 'You and two bot teammates against three enemy heroes.', crewNote: 'You and your friends against three enemy heroes.', buildingHp: 3.8, bossHp: 1.5, xpShare: [1, 0.75, 0.6], goldShare: 0.4 },
  five:  { label: '5v5', size: 5, note: 'You and four bot teammates against five enemy heroes.', crewNote: 'You and up to four friends against five enemy heroes.', buildingHp: 9, bossHp: 2.4, xpShare: [1, 0.75, 0.6, 0.52, 0.46], goldShare: 0.3 },
  rush:  { label: 'Rush', size: 3, note: 'A fast 3v3. Start at level 3, abilities are ready much sooner, and you get twice as many mods.', buildingHp: 2.3, bossHp: 1.2, xpShare: [1, 0.8, 0.7], goldShare: 0.5,
    level: 3, startGold: 1000, gold: 1.6, xp: 1.5, cd: 0.62, modLevels: [3, 5, 7, 9, 11, 13, 15, 17], bossFirst: 120, darkFirst: 180 },
  night: { label: 'Night Shift', size: 1, night: true, crew: 3, note: 'Wave after wave of machines, alone or with friends. Protect your Beacon as long as you can.', buildingHp: 2.4, bossHp: 1, xpShare: [1, 0.75, 0.6], goldShare: 0.4,
    level: 2, startGold: 800, gold: 1, xp: 1, cd: 0.8, modLevels: [], darkFirst: 240 },
};
const MOD_LEVELS = [3, 7, 11, 15];
const SHARE_RANGE = 1100;   // teammates this close to a dying drone share its rewards
const HELP_TIME = 8;        // seconds: damage newer than this counts as help with a kill
const KILL_GOLD = 220, ASSIST_GOLD = 110, BOUNTY = 60, FIRST_KILL_GOLD = 80;

/* =====================================================================
   Gadgets (key D). You choose one before the match. The stim (key F) is the same for everybody.
   ===================================================================== */
const GADGETS = {
  blink:   { name: 'Phase Jump', icon: 'blink', cd: 80, range: 380, desc: () => 'Jump at once toward the pointer. It also goes through walls.',
    cast(h, ax, ay) {
      dodgeCheck(h);
      const a = clampAim(h, ax, ay, 380), p = freeSpot(a.x, a.y, 26);
      fxGhost(h); fxRing(h.x, h.y, 60, 10, 0.3, TEAM[h.team].light, 5);
      h.x = p.x; h.y = p.y; h.px = p.x; h.py = p.y; h.nav = null;
      fxRing(h.x, h.y, 10, 90, 0.35, TEAM[h.team].light, 5); fxSparks(h.x, h.y, TEAM[h.team].main, 14, 300, 5);
    } },
  repair:  { name: 'Nano Repair', icon: 'heal', cd: 70, desc: h => `Heal yourself for ${Math.round(h.maxHp * 0.24)} health, and teammates near you for a half of that.`,
    cast(h) {
      for (const o of state.heroes) if (o.alive && o.team === h.team && dist(o, h) < 600) {
        heal(o, (o === h ? 0.24 : 0.12) * h.maxHp, false, h); fxRing(o.x, o.y, 20, 90, 0.5, '#6dffb0', 6);
      }
    } },
  overdrive: { name: 'Overdrive', icon: 'buff', cd: 60, desc: () => 'For 5 seconds you run 35% faster and attack 30% faster.',
    cast(h) { addBuff(h, { id: 'overdrive', dur: 5, haste: 0.35, atkSpeed: 0.3 }); fxRing(h.x, h.y, 20, 90, 0.4, ACID, 6); } },
  emp:     { name: 'EMP Blast', icon: 'aoeSelf', cd: 75, radius: 280, desc: () => 'Stun enemies around you for 1 second and break their shields.',
    cast(h) {
      for (const u of state.units) if (u.alive && u.team !== h.team && isSoft(u) && dist(u, h) < 280 + u.r) {
        for (const b of u.buffs) if (b.shield) b.t = 0;
        addBuff(u, { id: 'stun', dur: 1, stun: true });
        if (u.kind === 'hero') { u.lastHeroDamageAt = state.time; u.hitBy.set(actorOf(h), state.time); }
      }
      fxRing(h.x, h.y, 20, 280, 0.45, '#8fb8ff', 9); shockwave(h.x, h.y, 0.7);
    } },
  barrier: { name: 'Hard Light', icon: 'shield', cd: 60, desc: h => `Get a shield for 3 seconds. It blocks ${150 + 32 * h.level} damage.`,
    cast(h) { addBuff(h, { id: 'barrier', dur: 3, shield: 150 + 32 * h.level }); fxRing(h.x, h.y, 80, 40, 0.3, '#d8f7ff', 6); } },
};
const GADGET_IDS = Object.keys(GADGETS);
const STIM = { name: 'Stim', icon: 'stim', cd: 14, charges: 2, dur: 4, heal: h => 130 + 20 * h.level, desc: h => `Heal ${STIM.heal(h)} health over 4 seconds and get 25% of your energy back. You carry 2. They refill at home.` };

/* =====================================================================
   Power-ups on the canal
   ===================================================================== */
const POWERS = {
  haste:  { name: 'Turbo', color: '#f6ff4a', text: 'You run 40% faster for 10 seconds.', take(h) { addBuff(h, { id: 'p-haste', dur: 10, haste: 0.4 }); } },
  power:  { name: 'Overclock', color: '#ff5b3d', text: 'You deal 30% more damage for 12 seconds.', take(h) { addBuff(h, { id: 'p-power', dur: 12, power: 0.3 }); } },
  repair: { name: 'Med Kit', color: '#6dffb0', text: 'You get 40% of your health and energy.', take(h) { heal(h, h.maxHp * 0.4); h.mana = Math.min(h.maxMana, h.mana + h.maxMana * 0.4); } },
  shield: { name: 'Aegis', color: '#8fd8ff', text: 'A strong shield protects you for 12 seconds.', take(h) { addBuff(h, { id: 'p-shield', dur: 12, shield: 160 + 35 * h.level }); } },
};

/* =====================================================================
   Your Twin (key Space). Every hero has one.
   The first press: a copy of you does again what you did in the last seconds.
   The second press: you change places with the copy, and it explodes where you stood.
   ===================================================================== */
const TWIN = {
  name: 'Twin', icon: 'twin', memory: 5, cd: 26, power: 0.5, hp: 0.4, radius: 190, delay: 0.32,
  blast: h => spellDmg(h, 60, 15),
  desc: h => `A copy of you does again everything you did in the last ${memoryOf(h)} seconds: walks, attacks, abilities. It deals ${Math.round(twinPower(h) * 100)}% of your damage. Press again to change places with it. It explodes where you stood and deals ${TWIN.blast(h)} damage.`,
};

/* =====================================================================
   Flow: a combo meter for the player. Last hits, hits on heroes, kills and close calls fill it.
   Each step gives more credits from drones, and the Twin comes back sooner.
   ===================================================================== */
const FLOW = [
  { name: '', at: 0, color: '#a9b3dc' },
  { name: 'Warm', at: 20, color: '#1fe5ff' },
  { name: 'Hot', at: 45, color: '#f6ff4a' },
  { name: 'On fire', at: 70, color: '#ff8a2e' },
  { name: 'Unreal', at: 95, color: '#ff2e7e' },
];
const FLOW_GOLD = 0.1, FLOW_TWIN = 0.25;       // for each step

/* =====================================================================
   The Night Express: a train that runs along the canal and crosses the road
   ===================================================================== */
const TRAIN = { first: 75, again: 55, warn: 3.6, speed: 2500, length: 1500, half: 52, hero: 0.42, big: 0.2 };
const trackX = y => MID_X + 23 * Math.sin(y / 150 + 0.6);

/* =====================================================================
   Mods: at some levels you choose 1 of 3. They change how you play until the end of the match.
   tier: 1 often, 2 sometimes, 3 rare
   ===================================================================== */
const MODS = {
  hot:      { name: 'Hot Ammo', icon: 'flame', tier: 1, text: 'Your attacks set enemies on fire for 3 seconds.' },
  double:   { name: 'Double Tap', icon: 'double', tier: 1, text: 'Your attacks have a 25% chance to hit a second time.' },
  quick:    { name: 'Quick Hands', icon: 'dash', tier: 1, text: 'Your first three abilities are ready 20% sooner.' },
  big:      { name: 'Big Boom', icon: 'aoeSelf', tier: 1, text: 'Your explosions are 25% larger and deal 10% more damage.' },
  zapper:   { name: 'Static Step', icon: 'bolt', tier: 1, text: 'After each ability, lightning hits up to 3 enemies near you.' },
  giant:    { name: 'Giant', icon: 'titan', tier: 1, text: 'You grow! +20% health and more reach.' },
  spender:  { name: 'Side Job', icon: 'coin', tier: 1, text: 'You get 20% more credits from everything.' },
  shell:    { name: 'Trophy Shield', icon: 'shield', tier: 1, text: 'Each kill or assist gives you a strong shield for 6 seconds.' },
  ricochet: { name: 'Ricochet', icon: 'ricochet', tier: 2, text: 'Your attacks jump to one more enemy for 60% damage.' },
  boom:     { name: 'Boom Rounds', icon: 'burst', tier: 2, text: 'Every 4th attack explodes.' },
  chain:    { name: 'Chain Reaction', icon: 'chain', tier: 2, text: 'Drones you finish explode and hurt other enemies near them.' },
  trail:    { name: 'Light Trail', icon: 'trail', tier: 2, text: 'You leave a line of light behind you. It burns enemies.' },
  loot:     { name: 'Lucky Loot', icon: 'gift', tier: 2, text: 'Drones you finish sometimes drop a power-up.' },
  execute:  { name: 'Delete Key', icon: 'skull', tier: 2, text: 'Enemy heroes below 12% health fall at once when you hit them.' },
  glass:    { name: 'Glass Cannon', icon: 'shard', tier: 2, text: 'You deal 22% more damage, but you have 12% less health.' },
  reload:   { name: 'Free Reload', icon: 'reload', tier: 2, text: 'Each ability has a 25% chance to be ready again at once.' },
  vampire:  { name: 'Vampire Chip', icon: 'leech', tier: 2, text: 'All your damage to heroes heals you for 12%.' },
  adrenaline: { name: 'Adrenaline', icon: 'buff', tier: 2, text: 'Below 35% health you run 25% faster and take 25% less damage.' },
  perfect:  { name: 'Perfect Copy', icon: 'twin', tier: 2, twin: true, text: 'Your Twin deals 90% of your damage, not 50%.' },
  memory:   { name: 'Long Memory', icon: 'tape', tier: 2, twin: true, text: 'Your Twin remembers 8 seconds, and it is ready 20% sooner.' },
  bomb:     { name: 'Bomb Twin', icon: 'bomb', tier: 2, twin: true, text: 'The Twin explosion is much bigger. Your Twin also explodes when its time is over.' },
  crowd:    { name: 'Crowd', icon: 'team', tier: 3, twin: true, text: 'Two Twins come out, one after the other.' },
  backup:   { name: 'Backup File', icon: 'second', tier: 3, twin: true, text: 'When you would fall, you jump 5 seconds back in time with 35% health. Works again after 90 seconds.' },
};
const TIERS = [null, { name: 'Common', color: '#8fb8ff', weight: 1 }, { name: 'Rare', color: '#c98bff', weight: 0.8 }, { name: 'Legendary', color: '#ffd23d', weight: 0.35 }];

/* =====================================================================
   Night Shift: one hero, or a team of three, against waves of machines
   ===================================================================== */
const NIGHT = {
  pause: 9, limit: 48, spawnX: MID_X + 620,
  grow: n => 0.85 + 0.07 * (n - 1) + 0.008 * (n - 1) * (n - 1),
  crowd: 2.2, tough: 1.7,                      // a team of three meets more machines, and they are stronger
  // what comes in wave n
  list(n, team) {
    const k = team ? NIGHT.crowd : 1, out = [], add = (type, count) => { for (let i = 0; i < Math.floor(Math.floor(count) * k); i++) out.push(type); };
    add('melee', 4 + n * 0.6); add('ranged', 1 + n * 0.45);
    if (n % 2 === 0) add('scrap', 2 + n * 0.7);
    if (n >= 3) add('siege', (n - 1) / 3);
    if (n >= 4) add('enforcer', (n - 1) / 3);
    if (n % 5 === 0) add('warden', 1 + Math.floor(n / 15));
    return out;
  },
  hunters: (n, team) => (n % 3 === 0 ? Math.min(3, (team ? 2 : 1) + Math.floor(n / 9)) : 0),    // enemy heroes who come with the wave
};

const xpNeed = level => 90 + 55 * (level - 1);
const spellDmg = (h, base, perLevel) => Math.round((base + perLevel * h.level) * (1 + h.spellPower));

/* =====================================================================
   Heroes
   Each ability has:
     cast(hero, aimX, aimY) - what it does
     ai                     - tells the bot how to use it, and the screen how to show the aim
   look: colors of the drawing. role: used to build teams that make sense.
   ===================================================================== */
const HEROES = {
  archer: {
    id: 'archer', name: 'Kaya', title: 'Ember Archer', role: 'ranged', color: '#ff7a2e', skin: '#e8b48c',
    look: { armor: '#3a2430', cloth: '#c23a1e', accent: '#ff8a2e', hair: '#ff5a2a', visor: '#ffd23d' },
    blurb: 'Shoots plasma arrows from far away. Weak when enemies get close.', tag: 'Long range', bars: [5, 1, 3, 2],
    base: { hp: 620, hpL: 80, mana: 300, manaL: 32, dmg: 55, dmgL: 4.2, atkCd: 0.85, range: 525, speed: 335, r: 28, projSpeed: 1300 },
    build: ['phase', 'railcore', 'gauntlet', 'katana', 'second', 'titan'], gadget: 'blink',
    passive: { name: 'Marked Target', icon: 'aoeTarget', desc: h => `Every 3rd attack on the same enemy deals ${25 + 7 * h.level} extra damage.` },
    abilities: [
      { name: 'Piercing Arrow', icon: 'line', cd: 6, mana: 40, unlock: 1,
        ai: { kind: 'line', range: 900, speed: 1500, radius: 22, pierce: true },
        desc: h => `Shoot an arrow in a line. It flies through enemies and deals ${spellDmg(h, 70, 16)} damage to each one.`,
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay);
          spawnLine({ src: h, x: h.x, y: h.y, dx: d.x, dy: d.y, speed: 1500, range: 900, radius: 22, dmg: spellDmg(h, 70, 16), pierce: true, style: 'arrow', color: '#ffb04a' });
          sfxAt('rail', h);
        } },
      { name: 'Quick Step', icon: 'dash', cd: 9, mana: 30, unlock: 2,
        ai: { kind: 'dash', range: 330 },
        desc: () => 'Jump a short way toward the pointer, also over walls. Good for escaping or chasing.',
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay);
          startDash(h, d.x, d.y, clamp(d.len, 170, 330), 0.17, null);
          sfxAt('dash', h);
        } },
      { name: "Hunter's Focus", icon: 'buff', cd: 14, mana: 45, unlock: 3,
        ai: { kind: 'buff' },
        desc: () => 'For 4 seconds you attack 60% faster and move 15% faster.',
        cast(h) {
          addBuff(h, { id: 'focus', dur: 4, atkSpeed: 0.6, haste: 0.15 });
          fxRing(h.x, h.y, 20, 80, 0.4, '#ff9d4d', 5);
          sfxAt('buff', h);
        } },
      { name: 'Fire Rain', icon: 'aoeTarget', cd: 55, mana: 100, unlock: 6, ult: true,
        ai: { kind: 'aoeTarget', range: 800, radius: 260, delay: 0.9, cc: true },
        desc: h => `After a short wait, rockets fall on a big area. They deal ${spellDmg(h, 190, 35)} damage and slow enemies.`,
        cast(h, ax, ay) {
          const p = clampAim(h, ax, ay, 800);
          spawnAoe({ src: h, x: p.x, y: p.y, r: 260, delay: 0.9, dmg: spellDmg(h, 190, 35), slow: 0.4, slowDur: 2, color: '255,122,61', big: true, style: 'rockets' });
          sfxAt('charge', h);
        } },
    ],
  },
  guard: {
    id: 'guard', name: 'Bram', title: 'Riot Guard', role: 'melee', color: '#5f8dff', skin: '#c98f68',
    look: { armor: '#2b3550', cloth: '#1c2338', accent: '#5fa8ff', hair: '#20242e', visor: '#7fd4ff' },
    blurb: 'Fights up close with a riot shield. Hard to kill, and can stun enemies.', tag: 'Close range', bars: [3, 5, 3, 1],
    base: { hp: 820, hpL: 106, mana: 260, manaL: 28, dmg: 70, dmgL: 4.8, atkCd: 1.0, range: 118, speed: 345, r: 31, projSpeed: 0 },
    build: ['sprint', 'titan', 'katana', 'mirror', 'gauntlet', 'second'], gadget: 'emp',
    passive: { name: 'Reactive Plates', icon: 'shield', desc: h => `If you take no damage for 7 seconds, you get a shield that blocks ${Math.round(h.maxHp * 0.1)} damage.` },
    abilities: [
      { name: 'Ground Slam', icon: 'aoeSelf', cd: 6, mana: 35, unlock: 1,
        ai: { kind: 'aoeSelf', radius: 230, cc: true },
        desc: h => `Hit the ground. Enemies around you take ${spellDmg(h, 68, 16)} damage and are slowed.`,
        cast(h) {
          blast({ src: h, x: h.x, y: h.y, r: 230, dmg: spellDmg(h, 68, 16), slow: 0.35, slowDur: 1.5 });
          fxRing(h.x, h.y, 30, 230, 0.35, '#9fc4ff', 9); fxCrack(h.x, h.y, 190); shockwave(h.x, h.y, 0.45);
          sfxAt('boom', h);
        } },
      { name: 'Charge', icon: 'dash', cd: 11, mana: 40, unlock: 2,
        ai: { kind: 'dash', range: 430, cc: true },
        desc: h => `Run fast toward the pointer. Enemies where you stop take ${spellDmg(h, 40, 10)} damage and are stunned for 0.9 seconds.`,
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay), len = clamp(d.len, 170, 430), dmg = spellDmg(h, 40, 10);
          startDash(h, d.x, d.y, len, len / 1700, () => {
            blast({ src: h, x: h.x, y: h.y, r: 165, dmg, stun: 0.9 });
            fxRing(h.x, h.y, 30, 165, 0.3, '#cfe2ff', 8); fxCrack(h.x, h.y, 130);
            sfxAt('boom', h);
          });
          sfxAt('dash', h);
        } },
      { name: 'Iron Skin', icon: 'shield', cd: 15, mana: 50, unlock: 3,
        ai: { kind: 'shield' },
        desc: h => `Get a shield for 4 seconds. It blocks the next ${spellDmg(h, 100, 35)} damage.`,
        cast(h) {
          addBuff(h, { id: 'iron', dur: 4, shield: spellDmg(h, 100, 35) });
          fxRing(h.x, h.y, 60, 30, 0.3, '#dff3ff', 5);
          sfxAt('buff', h);
        } },
      { name: 'Earthquake', icon: 'aoeSelf', cd: 60, mana: 100, unlock: 6, ult: true,
        ai: { kind: 'aoeSelf', radius: 380, cc: true },
        desc: h => `After a short wait, the street breaks around you. Enemies take ${spellDmg(h, 180, 32)} damage and are stunned for 1.3 seconds.`,
        cast(h) {
          spawnAoe({ src: h, x: h.x, y: h.y, r: 380, delay: 0.5, dmg: spellDmg(h, 180, 32), stun: 1.3, color: '120,170,255', big: true, follow: true, style: 'quake' });
          sfxAt('charge', h);
        } },
    ],
  },
  mage: {
    id: 'mage', name: 'Sola', title: 'Cryo Hacker', role: 'ranged', color: '#4fd2ff', skin: '#f1c6a8',
    look: { armor: '#1b3550', cloth: '#1d6fa0', accent: '#6fe6ff', hair: '#dff6ff', visor: '#8ff0ff' },
    blurb: 'Controls cold liquid from broken city pipes. Slows, freezes and can heal herself.', tag: 'Abilities', bars: [5, 1, 4, 2],
    base: { hp: 550, hpL: 74, mana: 400, manaL: 50, dmg: 48, dmgL: 3.2, atkCd: 1.0, range: 500, speed: 328, r: 28, projSpeed: 1100 },
    build: ['cascade', 'sprint', 'overmind', 'virus', 'cloak', 'second'], gadget: 'barrier',
    passive: { name: 'Cold Current', icon: 'shard', desc: h => `After each ability, your next attack deals ${20 + 6 * h.level} extra damage and slows.` },
    abilities: [
      { name: 'Cryo Bolt', icon: 'line', cd: 5, mana: 35, unlock: 1,
        ai: { kind: 'line', range: 850, speed: 1300, radius: 24, cc: true },
        desc: h => `Throw a ball of ice. The first enemy it hits takes ${spellDmg(h, 70, 14)} damage and is slowed.`,
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay);
          spawnLine({ src: h, x: h.x, y: h.y, dx: d.x, dy: d.y, speed: 1300, range: 850, radius: 24, dmg: spellDmg(h, 70, 14), slow: 0.3, slowDur: 1.5, style: 'bolt', color: '#8fe0ff' });
          sfxAt('cast', h);
        } },
      { name: 'Mending Mist', icon: 'heal', cd: 16, mana: 70, unlock: 2,
        ai: { kind: 'heal' },
        desc: h => `Heal yourself for ${spellDmg(h, 82, 20)} health over 3 seconds.`,
        cast(h) {
          addBuff(h, { id: 'mist', dur: 3, hot: spellDmg(h, 82, 20) / 3 });
          fxRing(h.x, h.y, 20, 90, 0.5, '#8bea9f', 5);
          sfxAt('buff', h);
        } },
      { name: 'Frost Ring', icon: 'aoeTarget', cd: 11, mana: 60, unlock: 3,
        ai: { kind: 'aoeTarget', range: 700, radius: 170, delay: 0.6, cc: true },
        desc: h => `After a short wait, ice hits an area. Enemies take ${spellDmg(h, 70, 15)} damage and cannot move or act for 0.9 seconds.`,
        cast(h, ax, ay) {
          const p = clampAim(h, ax, ay, 700);
          spawnAoe({ src: h, x: p.x, y: p.y, r: 170, delay: 0.6, dmg: spellDmg(h, 70, 15), stun: 0.9, color: '150,220,255', style: 'ice' });
          sfxAt('cast', h);
        } },
      { name: 'Tidal Wave', icon: 'wave', cd: 55, mana: 110, unlock: 6, ult: true,
        ai: { kind: 'line', range: 1100, speed: 900, radius: 110, pierce: true, cc: true },
        desc: h => `Send a wide wave in a line. It flies through enemies, deals ${spellDmg(h, 190, 34)} damage, and slows them a lot.`,
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay);
          spawnLine({ src: h, x: h.x, y: h.y, dx: d.x, dy: d.y, speed: 900, range: 1100, radius: 110, dmg: spellDmg(h, 190, 34), pierce: true, slow: 0.5, slowDur: 2, style: 'wave', color: '#6ecbff' });
          sfxAt('wave', h);
        } },
    ],
  },
  blade: {
    id: 'blade', name: 'Nix', title: 'Ghost Blade', role: 'melee', color: '#b06bff', skin: '#d9a98c',
    look: { armor: '#1c1630', cloth: '#33205c', accent: '#b36bff', hair: '#1a1424', visor: '#ff4dd8' },
    blurb: 'Becomes invisible, strikes, and is gone. Finishes weak enemies.', tag: 'Surprise attacks', bars: [5, 2, 1, 5],
    base: { hp: 790, hpL: 109, mana: 280, manaL: 28, dmg: 64, dmgL: 4.8, atkCd: 0.85, range: 112, speed: 356, r: 27, projSpeed: 0 },
    build: ['phase', 'katana', 'railcore', 'gauntlet', 'second', 'titan'], gadget: 'overdrive',
    passive: { name: 'Cold Read', icon: 'blade', desc: () => 'You deal 20% more damage to heroes below 40% health. Your damage to heroes heals you for 15%.' },
    abilities: [
      { name: 'Razor Dash', icon: 'dash', cd: 7, mana: 35, unlock: 1,
        ai: { kind: 'dash', range: 340, hits: true },
        desc: h => `Dash and cut everything on your way for ${spellDmg(h, 82, 16)} damage. If you defeat something, it is ready again almost at once.`,
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay), len = clamp(d.len, 180, 340);
          startDash(h, d.x, d.y, len, len / 1900, null);
          Object.assign(h.dash, { cut: spellDmg(h, 82, 16), hit: new Set(), slot: 0 });
          sfxAt('slice', h);
        } },
      { name: 'Ghost Cloak', icon: 'ghost', cd: 16, mana: 50, unlock: 2,
        ai: { kind: 'stealth' },
        desc: h => `You are invisible for 2.5 seconds and run 25% faster. Your next attack deals ${50 + 13 * h.level} extra damage.`,
        cast(h) {
          fxGhost(h);
          addBuff(h, { id: 'cloak', dur: 2.5, stealth: true, haste: 0.25 });
          addBuff(h, { id: 'ambush', dur: 5, empower: 50 + 13 * h.level });
          h.lastLoudAt = -99;
          sfxAt('cloak', h);
        } },
      { name: 'Blade Fan', icon: 'fan', cd: 9, mana: 45, unlock: 3,
        ai: { kind: 'line', range: 480, speed: 1400, radius: 18, cc: true, cone: 0.42 },
        desc: h => `Throw 5 blades. Each one deals ${spellDmg(h, 58, 12)} damage and slows. One enemy can be hit only once.`,
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay), a = Math.atan2(d.y, d.x), hit = new Set();
          for (let i = -2; i <= 2; i++) {
            const b = a + i * 0.21;
            spawnLine({ src: h, x: h.x, y: h.y, dx: Math.cos(b), dy: Math.sin(b), speed: 1400, range: 480, radius: 18, dmg: spellDmg(h, 58, 12), slow: 0.3, slowDur: 1.5, style: 'knife', color: '#d09bff', hit });
          }
          sfxAt('slice', h);
        } },
      { name: 'Zero Hour', icon: 'skull', cd: 58, mana: 90, unlock: 6, ult: true,
        ai: { kind: 'strike', range: 600 },
        desc: h => `Jump behind an enemy hero near the pointer. Deal ${spellDmg(h, 125, 27)} damage plus 25% of the health they have lost.`,
        ready: (h, ax, ay) => (strikeTarget(h, ax, ay) ? '' : 'No enemy hero close enough.'),
        cast(h, ax, ay) {
          const t = strikeTarget(h, ax, ay);
          if (!t) return;
          fxGhost(h);
          const p = freeSpot(t.x - Math.cos(t.facing) * (t.r + h.r + 8), t.y - Math.sin(t.facing) * (t.r + h.r + 8), 26);
          fxBeam(h.x, h.y, p.x, p.y, '#c98bff', 10, 0.35);
          h.x = p.x; h.y = p.y; h.px = p.x; h.py = p.y; h.nav = null;
          h.attackTarget = t; h.autoTarget = false; h.facing = Math.atan2(t.y - h.y, t.x - h.x);
          const dmg = spellDmg(h, 125, 27) + (t.maxHp - t.hp) * 0.25;
          fxSlash(h, t, true); shockwave(t.x, t.y, 0.5);
          sfxAt('execute', h);
          applyHit({ src: h, dmg }, t);
        } },
    ],
  },
  medic: {
    id: 'medic', name: 'Juno', title: 'Street Medic', role: 'support', color: '#6dffb0', skin: '#8d5a3e',
    look: { armor: '#e6efe9', cloth: '#1f8a63', accent: '#6dffb0', hair: '#2a1a33', visor: '#aaffd2' },
    blurb: 'Keeps the team alive with drones and quick repairs. Best with friends.', tag: 'Helps teammates', bars: [2, 3, 5, 3],
    base: { hp: 600, hpL: 80, mana: 400, manaL: 46, dmg: 52, dmgL: 3.7, atkCd: 0.95, range: 490, speed: 334, r: 28, projSpeed: 1150 },
    build: ['cascade', 'sprint', 'virus', 'cloak', 'titan', 'overmind'], gadget: 'repair',
    passive: { name: 'House Call', icon: 'heal', desc: h => `You and teammates near you heal ${(2 + 0.5 * h.level).toFixed(1)} more health per second.` },
    abilities: [
      { name: 'Split Beam', icon: 'line', cd: 5.5, mana: 45, unlock: 1,
        ai: { kind: 'line', range: 820, speed: 1400, radius: 24, heals: true },
        desc: h => `Hit the first enemy for ${spellDmg(h, 89, 18)} damage. The most hurt teammate near you (or you) heals ${spellDmg(h, 35, 9)}.`,
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay);
          spawnLine({ src: h, x: h.x, y: h.y, dx: d.x, dy: d.y, speed: 1400, range: 820, radius: 24, dmg: spellDmg(h, 89, 18), style: 'beam', color: '#7dffc0' });
          const t = hurtFriend(h, 650, true), amount = spellDmg(h, 35, 9);
          if (t) { heal(t, amount, false, h); fxBeam(h.x, h.y, t.x, t.y, '#7dffc0', 6, 0.3); fxRing(t.x, t.y, 16, 60, 0.35, '#7dffc0', 5); }
          sfxAt('cast', h);
        } },
      { name: 'Shield Drone', icon: 'shield', cd: 11, mana: 55, unlock: 2,
        ai: { kind: 'allyShield', range: 650 },
        desc: h => `Give a shield to the teammate closest to the pointer, or to yourself. It blocks ${spellDmg(h, 70, 20)} damage for 4 seconds and gives 20% speed.`,
        cast(h, ax, ay) {
          const t = friendAt(h, ax, ay, 650);
          addBuff(t, { id: 'drone', dur: 4, shield: spellDmg(h, 70, 20), haste: 0.2 });
          if (t !== h) fxBeam(h.x, h.y, t.x, t.y, '#d8fff0', 5, 0.3);
          fxRing(t.x, t.y, 70, 38, 0.3, '#d8fff0', 6);
          sfxAt('buff', h);
        } },
      { name: 'Flash Bang', icon: 'aoeTarget', cd: 12, mana: 60, unlock: 3,
        ai: { kind: 'aoeTarget', range: 680, radius: 165, delay: 0.55, cc: true },
        desc: h => `Throw a grenade. Enemies take ${spellDmg(h, 65, 13)} damage and are stunned for 0.9 seconds.`,
        cast(h, ax, ay) {
          const p = clampAim(h, ax, ay, 680);
          spawnAoe({ src: h, x: p.x, y: p.y, r: 165, delay: 0.55, dmg: spellDmg(h, 65, 13), stun: 0.9, color: '200,255,230', style: 'flash' });
          sfxAt('throw', h);
        } },
      { name: 'Second Wind', icon: 'team', cd: 62, mana: 110, unlock: 6, ult: true,
        ai: { kind: 'teamHeal', radius: 800 },
        desc: h => `You and all teammates near you heal ${spellDmg(h, 170, 34)} health over 2 seconds and run 25% faster. Stuns and slows end.`,
        cast(h) {
          for (const o of state.heroes) {
            if (!o.alive || o.team !== h.team || dist(o, h) > 800) continue;
            for (const b of o.buffs) if (b.stun || b.slow) b.t = 0;
            addBuff(o, { id: 'wind', dur: 2, hot: spellDmg(h, 170, 34) / 2, haste: 0.25, src: h });
            fxRing(o.x, o.y, 20, 130, 0.6, '#7dffc0', 8);
            if (o !== h) fxBeam(h.x, h.y, o.x, o.y, '#7dffc0', 8, 0.5);
          }
          fxRing(h.x, h.y, 60, 800, 0.8, 'rgba(125,255,192,.6)', 6);
          sfxAt('bigheal', h);
        } },
    ],
  },
  tech: {
    id: 'tech', name: 'Otto', title: 'Drone Engineer', role: 'ranged', color: '#ffd23d', skin: '#f0c49c',
    look: { armor: '#4a4030', cloth: '#7a5a14', accent: '#ffd23d', hair: '#8a4b22', visor: '#fff07a' },
    blurb: 'Builds turrets, pulls enemies together, and calls a laser from the sky.', tag: 'Controls the area', bars: [4, 2, 4, 1],
    base: { hp: 590, hpL: 78, mana: 370, manaL: 44, dmg: 50, dmgL: 3.4, atkCd: 0.95, range: 480, speed: 326, r: 29, projSpeed: 1200 },
    build: ['cascade', 'sprint', 'overmind', 'virus', 'second', 'cloak'], gadget: 'barrier',
    passive: { name: 'Recycler', icon: 'cell', desc: () => 'When an enemy drone falls near you, you get 10 energy and 3 credits.' },
    abilities: [
      { name: 'Chain Shock', icon: 'bolt', cd: 7.5, mana: 45, unlock: 1,
        ai: { kind: 'chain', range: 620 },
        desc: h => `Lightning hits the enemy closest to the pointer for ${spellDmg(h, 60, 13)} damage, then jumps to 3 more enemies.`,
        ready: (h, ax, ay) => (chainTarget(h, ax, ay, 620) ? '' : 'No enemy close enough.'),
        cast(h, ax, ay) {
          const t = chainTarget(h, ax, ay, 620);
          if (t) { h.facing = Math.atan2(t.y - h.y, t.x - h.x); chainLightning(h, h, t, spellDmg(h, 60, 13), 4, 0.85, 'spell'); }
          sfxAt('zap', h);
        } },
      { name: 'Sentry', icon: 'turret', cd: 15, mana: 60, unlock: 2,
        ai: { kind: 'turret', range: 380 },
        desc: h => `Build a turret for 18 seconds. It shoots for ${spellDmg(h, 9, 2.3)} damage. You can have 2.`,
        cast(h, ax, ay) {
          const a = clampAim(h, ax, ay, 380), p = freeSpot(a.x, a.y, 30);
          makeTurret(h, p.x, p.y);
          sfxAt('build', h);
        } },
      { name: 'Magnet Mine', icon: 'magnet', cd: 12, mana: 60, unlock: 3,
        ai: { kind: 'aoeTarget', range: 680, radius: 220, delay: 0.65, cc: true },
        desc: h => `After a short wait, pull enemies to the middle of an area. They take ${spellDmg(h, 60, 12)} damage and are slowed.`,
        cast(h, ax, ay) {
          const p = clampAim(h, ax, ay, 680);
          spawnAoe({ src: h, x: p.x, y: p.y, r: 220, delay: 0.65, dmg: spellDmg(h, 60, 12), slow: 0.45, slowDur: 1.2, pull: 0.75, color: '255,210,61', style: 'magnet' });
          sfxAt('throw', h);
        } },
      { name: 'Orbital Laser', icon: 'laser', cd: 60, mana: 110, unlock: 6, ult: true,
        ai: { kind: 'laser', range: 750, radius: 125 },
        desc: h => `A laser from the sky follows your pointer for 3.5 seconds. It deals ${spellDmg(h, 82, 20)} damage per second.`,
        cast(h, ax, ay) {
          const p = clampAim(h, ax, ay, 750);
          state.lasers.push({ src: h, team: h.team, x: p.x, y: p.y, r: 125, t: -0.5, dur: 3.5, tick: 0, dps: spellDmg(h, 82, 20), speed: 330 });
          sfxAt('laser', h);
        } },
    ],
  },
  dev: {
    id: 'dev', name: 'Ed', title: 'Rockstar Dev', role: 'ranged', color: '#ff8fa8', skin: '#f0c8b0',
    look: { armor: '#20222e', cloth: '#8c2438', accent: '#ff8fa8', hair: '#33221b', visor: '#45f0d0' },
    blurb: 'A rockstar game developer from Edinburgh. He must never talk about game VI. He talks about it all day.', tag: 'Fun and chaos', bars: [4, 2, 3, 4],
    base: { hp: 650, hpL: 88, mana: 330, manaL: 36, dmg: 57, dmgL: 4.2, atkCd: 0.9, range: 475, speed: 338, r: 28, projSpeed: 1100 },
    build: ['phase', 'cascade', 'gauntlet', 'overmind', 'virus', 'second'], gadget: 'overdrive',
    passive: { name: 'Wanted Level', icon: 'star', desc: () => 'You get a star for each kill, assist or Enforcer, up to 5. Each star: +3% damage and +2% speed, until you fall.' },
    // What he says. See quip() in game.js.
    quips: {
      0: ['Haggis!', 'Lunch is here!', 'It is a family recipe.', 'Do not ask what is inside.'],
      1: ['One more bug…', 'I will sleep after the release.', 'This is not coffee.'],
      2: ['I only borrowed it!', 'I park like this at work too.', 'Sorry! Wrong side of the road!'],
      3: ['It comes out soon!', 'Watch the trailer first!', 'It is not late. It is polished.'],
      kill: ['Bug fixed.', 'That was not in the trailer.', 'Closed. Cannot repeat it.', 'You are in the credits now.'],
      fall: ['It worked on my computer…', 'I need a hotfix…', 'Please do not tell my boss…'],
      back: ['Rain? I feel at home.', 'Version 2 of me. Fewer bugs.', 'You did not see the number on my hoodie.', 'Old cheat codes? Just type the number.'],
    },
    abilities: [
      { name: 'Flying Haggis', icon: 'haggis', cd: 6, mana: 45, unlock: 1,
        ai: { kind: 'aoeTarget', range: 720, radius: 150, delay: 0.55, cc: true },
        desc: h => `Throw a hot haggis, a famous Scottish dish. It deals ${spellDmg(h, 80, 16)} damage in an area and slows enemies.`,
        cast(h, ax, ay) {
          const p = clampAim(h, ax, ay, 720);
          spawnAoe({ src: h, x: p.x, y: p.y, r: 150, delay: 0.55, dmg: spellDmg(h, 80, 16), slow: 0.35, slowDur: 1.5, color: '232,150,84', style: 'haggis' });
          sfxAt('throw', h);
        } },
      { name: 'Crunch Time', icon: 'can', cd: 14, mana: 45, unlock: 2,
        ai: { kind: 'buff' },
        desc: h => `Drink a very orange soda. For 4 seconds you attack 50% faster, run 15% faster, and heal ${spellDmg(h, 55, 12)} health.`,
        cast(h) {
          addBuff(h, { id: 'crunch', dur: 4, atkSpeed: 0.5, haste: 0.15, hot: spellDmg(h, 55, 12) / 4 });
          fxRing(h.x, h.y, 20, 85, 0.4, '#ff9a2e', 6); fxSparks(h.x, h.y, '#ffb35c', 14, 240, 5);
          sfxAt('soda', h);
        } },
      { name: 'Borrowed Car', icon: 'car', cd: 12, mana: 45, unlock: 3,
        ai: { kind: 'dash', range: 480, cc: true },
        desc: h => `Drive toward the pointer, also through walls. Enemies on your way take ${spellDmg(h, 62, 13)} damage and are slowed.`,
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay), len = clamp(d.len, 200, 480);
          startDash(h, d.x, d.y, len, len / 1250, null);
          Object.assign(h.dash, { cut: spellDmg(h, 62, 13), hit: new Set(), car: true, slow: 0.35 });
          sfxAt('honk', h);
        } },
      { name: 'The Big Release', icon: 'release', cd: 58, mana: 100, unlock: 6, ult: true,
        ai: { kind: 'aoeTarget', range: 800, radius: 280, delay: 1.5, cc: true },
        desc: h => `The trailer slows enemies in an area. Then the game comes out, a little late: ${spellDmg(h, 200, 36)} damage and a 1 second stun.`,
        cast(h, ax, ay) {
          const p = clampAim(h, ax, ay, 800);
          for (const u of state.units) if (u.alive && u.team !== h.team && isSoft(u) && dist(u, p) < 280 + u.r) addBuff(u, { id: 'slow', dur: 1.5, slow: 0.5 });
          spawnAoe({ src: h, x: p.x, y: p.y, r: 280, delay: 1.5, dmg: spellDmg(h, 200, 36), stun: 1, color: '255,143,168', big: true, style: 'release' });
          sfxAt('charge', h);
        } },
    ],
  },
  pilot: {
    id: 'pilot', name: 'Efim', title: 'Sky Pilot', role: 'ranged', color: '#ff8fc8', skin: '#ecb795',
    look: { armor: '#ff94cb', cloth: '#fffaf4', accent: '#ff7cc0', hair: '#3a261f', visor: '#cfeaff' },
    blurb: 'A pilot who brought the airport with him. Flies over walls, drops lost luggage, and calls a real plane.', tag: 'Flies over walls', bars: [4, 3, 3, 4],
    base: { hp: 620, hpL: 83, mana: 340, manaL: 38, dmg: 54, dmgL: 3.9, atkCd: 0.92, range: 455, speed: 338, r: 30, projSpeed: 1250 },
    build: ['phase', 'cascade', 'overmind', 'titan', 'virus', 'second'], gadget: 'overdrive',
    passive: { name: 'Runway', icon: 'runway', desc: h => `After a long walk you run 12% faster, and your next attack deals ${16 + 6 * h.level} extra damage.` },
    abilities: [
      { name: 'Paper Plane', icon: 'paper', cd: 6.5, mana: 40, unlock: 1,
        ai: { kind: 'line', range: 800, speed: 1050, radius: 24, boom: true },
        desc: h => `Throw a paper plane. It explodes at the first enemy or at the end of its way, and deals ${spellDmg(h, 64, 13)} damage.`,
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay);
          spawnLine({ src: h, x: h.x, y: h.y, dx: d.x, dy: d.y, speed: 1050, range: 800, radius: 24, dmg: spellDmg(h, 64, 13), boom: 125, style: 'paper', color: '#ff9fd2' });
          sfxAt('paper', h);
        } },
      { name: 'Takeoff', icon: 'takeoff', cd: 16, mana: 60, unlock: 2,
        ai: { kind: 'dash', range: 520, cc: true },
        desc: h => `Fly over walls. Nothing can hit you in the air. Where you land, enemies take ${spellDmg(h, 50, 11)} damage and are slowed.`,
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay), len = clamp(d.len, 220, 520), dur = len / 950, dmg = spellDmg(h, 50, 11);
          startDash(h, d.x, d.y, len, dur, () => {
            blast({ src: h, x: h.x, y: h.y, r: 160, dmg, slow: 0.35, slowDur: 1.5 });
            fxRing(h.x, h.y, 30, 160, 0.35, '#ffd0e8', 8); fxSmoke(h.x, h.y, 5, 90);
            sfxAt('stomp', h);
          });
          addBuff(h, { id: 'flight', dur, immune: true });
          fxRing(h.x, h.y, 20, 110, 0.35, '#ffd0e8', 6); fxSmoke(h.x, h.y, 4, 70);
          sfxAt('takeoff', h);
        } },
      { name: 'Lost Luggage', icon: 'luggage', cd: 12, mana: 60, unlock: 3,
        ai: { kind: 'aoeTarget', range: 690, radius: 170, delay: 0.7, cc: true },
        desc: h => `After a short wait, suitcases fall on an area. Enemies take ${spellDmg(h, 68, 14)} damage and are stunned for 0.8 seconds.`,
        cast(h, ax, ay) {
          const p = clampAim(h, ax, ay, 690);
          spawnAoe({ src: h, x: p.x, y: p.y, r: 170, delay: 0.7, dmg: spellDmg(h, 68, 14), stun: 0.8, color: '255,143,200', style: 'luggage' });
          sfxAt('throw', h);
        } },
      { name: 'Low Pass', icon: 'plane', cd: 60, mana: 110, unlock: 6, ult: true,
        ai: { kind: 'line', range: 1200, speed: 800, radius: 125, pierce: true, cc: true },
        desc: h => `A big plane flies low over the street. It deals ${spellDmg(h, 175, 31)} damage and slows enemies. You and teammates under it get a shield (${spellDmg(h, 70, 16)}).`,
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay), back = 420;          // the plane comes from behind
          spawnLine({ src: h, x: h.x - d.x * back, y: h.y - d.y * back, dx: d.x, dy: d.y, speed: 1500, range: back + 1200, radius: 125, dmg: spellDmg(h, 175, 31), pierce: true, slow: 0.45, slowDur: 1.6, gift: spellDmg(h, 70, 16), style: 'jet', color: '#ff7cc0' });
          sfxAt('jet', h);
        } },
    ],
  },
  charmer: {
    id: 'charmer', name: 'Ilya', title: 'Certified Charmer', role: 'ranged', color: '#ff4d67', skin: '#efc3ab',
    look: { armor: '#d8cdbb', cloth: '#17171e', accent: '#ff4d67', hair: '#3d2b20', visor: '#a9cfe2' },
    blurb: 'Women love him. Enemies feel his hammer of love.', tag: 'Charm and chaos', bars: [3, 2, 5, 3],
    base: { hp: 640, hpL: 87, mana: 350, manaL: 40, dmg: 57, dmgL: 4.2, atkCd: 0.9, range: 475, speed: 336, r: 28, projSpeed: 1100 },
    build: ['phase', 'cascade', 'overmind', 'sprint', 'virus', 'second'], gadget: 'barrier',
    passive: { name: 'Full of Love', icon: 'heart', desc: () => 'Kills, assists and charmed heroes put hearts on your hammer (up to 5). Each: +3% damage, until you fall.' },
    quips: {
      0: ['Are you Wi-Fi? I feel a connection.', 'Are you a tower? I am falling for you.', 'Do you have a map? I am lost in your eyes.', 'Is it hot here, or is it me? It is me.'],
      1: ['Smooth.', 'I practiced this in my kitchen.', 'Look at the feet. And the hair.'],
      2: ['Do not look into my eyes. Too late.', 'It is a gift. And a problem.', 'One at a time, please!'],
      3: ['Love hurts. Look up!', 'Special delivery: one hammer of love!', 'I made it with love. And with a lot of steel.'],
      kill: ['It is not you. It is me.', 'I will call you. Maybe.', 'You will miss me.'],
      fall: ['Not the hair…', 'Tell my mirror… I love it…', 'At least I fell handsome…'],
      back: ['Did you miss me? Of course.', 'Sorry, I was fixing my hair.', 'I am back. You may clap now.'],
    },
    abilities: [
      { name: 'Pick-up Line', icon: 'pickup', cd: 5.5, mana: 40, unlock: 1,
        ai: { kind: 'line', range: 820, speed: 1150, radius: 26, cc: true },
        desc: h => `Say something terrible. The first enemy who hears it takes ${spellDmg(h, 86, 18)} damage and is slowed.`,
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay);
          spawnLine({ src: h, x: h.x, y: h.y, dx: d.x, dy: d.y, speed: 1150, range: 820, radius: 26, dmg: spellDmg(h, 86, 18), slow: 0.35, slowDur: 1.5, style: 'heart', color: '#ff4d67' });
          sfxAt('kiss', h);
        } },
      { name: 'Moonwalk', icon: 'moonwalk', cd: 11, mana: 35, unlock: 2,
        ai: { kind: 'dash', range: 380 },
        desc: () => 'Slide backwards toward the pointer, also through walls. Then you attack 45% faster for 4 seconds.',
        cast(h, ax, ay) {
          const d = aimDir(h, ax, ay), len = clamp(d.len, 180, 380);
          startDash(h, d.x, d.y, len, len / 1150, null);
          h.facing = Math.atan2(-d.y, -d.x);          // he looks the other way, of course
          addBuff(h, { id: 'smooth', dur: 4, atkSpeed: 0.45 });
          sfxAt('slide', h);
        } },
      { name: 'The Wink', icon: 'wink', cd: 12, mana: 60, unlock: 3,
        ai: { kind: 'aoeTarget', range: 640, radius: 160, delay: 0.55, cc: true },
        desc: h => `Wink at an area. Enemies take ${spellDmg(h, 70, 14)} damage, fall in love, and only walk to you for 1.2 seconds.`,
        cast(h, ax, ay) {
          const p = clampAim(h, ax, ay, 640);
          spawnAoe({ src: h, x: p.x, y: p.y, r: 160, delay: 0.55, dmg: spellDmg(h, 70, 14), charm: 1.2, color: '255,95,130', style: 'wink' });
          sfxAt('whistle', h);
        } },
      { name: 'Hammer of Love', icon: 'hammer', cd: 58, mana: 100, unlock: 6, ult: true,
        ai: { kind: 'aoeTarget', range: 780, radius: 270, delay: 1.05, cc: true },
        desc: h => `A giant hammer falls from the sky. It deals ${spellDmg(h, 200, 36)} damage and stuns for 1 second. Your fans love it.`,
        cast(h, ax, ay) {
          const p = clampAim(h, ax, ay, 780);
          spawnAoe({ src: h, x: p.x, y: p.y, r: 270, delay: 1.05, dmg: spellDmg(h, 200, 36), stun: 1, color: '255,95,130', big: true, style: 'hammer' });
          fanClub(p.x, p.y, 270);
          sfxAt('charge', h);
        } },
    ],
  },
};
const HERO_IDS = Object.keys(HEROES);
const KEYS = ['Q', 'W', 'E', 'R'];

/* =====================================================================
   Paint jobs, reputation and achievements (saved in this browser)
   ===================================================================== */
const PAINTS = {
  factory: { name: 'Factory', level: 1 },
  toxic:   { name: 'Toxic', level: 2, look: { armor: '#16210f', cloth: '#2f5c12', accent: '#a6ff3d', visor: '#d9ff7a' } },
  ghost:   { name: 'Ghost', level: 4, look: { armor: '#d9dfe8', cloth: '#8b95a8', accent: '#ffffff', visor: '#ff3b5c' } },
  gold:    { name: 'Gold Rush', level: 6, look: { armor: '#5c430d', cloth: '#b8860b', accent: '#ffd75e', visor: '#fff6c9' } },
  void:    { name: 'Red Alert', level: 9, look: { armor: '#0c0c10', cloth: '#1a0a10', accent: '#ff2438', visor: '#ff5b6b' } },
};
const REP_NAMES = ['Nobody', 'Runner', 'Fixer', 'Street Known', 'Operator', 'Night Shift', 'Headliner', 'City Famous', 'Untouchable', 'Legend'];
const repNeed = level => 300 + 200 * (level - 1);
const ACHIEVEMENTS = {
  first:    { name: 'First Light', text: 'Win a match.' },
  clean:    { name: 'Clean Shift', text: 'Win without being defeated.' },
  hard:     { name: 'Chrome Breaker', text: 'Win on Hard or Full Chrome.' },
  team:     { name: 'Good Crew', text: 'Win a 3v3, 5v5 or Rush match.' },
  triple:   { name: 'Three in a Row', text: 'Defeat 3 enemy heroes within 30 seconds.' },
  warden:   { name: 'New Pet', text: 'Take down the Warden yourself or with your team.' },
  dark:     { name: 'Lights Out', text: 'Destroy a tower during a blackout.' },
  farm:     { name: 'Scrap Dealer', text: 'Make 80 last hits in one match.' },
  fast:     { name: 'Express Delivery', text: 'Win in less than 8 minutes.' },
  everyone: { name: 'Full Roster', text: 'Win with every hero.' },
  twin:     { name: 'Two of Me', text: 'Your Twin defeats an enemy hero.' },
  gap:      { name: 'Mind the Gap', text: 'An enemy hero you hit is caught by the Night Express.' },
  unreal:   { name: 'Unreal', text: 'Reach the highest Flow.' },
  dodge:    { name: 'Close Call', text: 'Make 5 close calls in one match.' },
  night10:  { name: 'Night Owl', text: 'Reach wave 10 in the Night Shift.' },
  night20:  { name: 'Until Sunrise', text: 'Reach wave 20 in the Night Shift.' },
};
