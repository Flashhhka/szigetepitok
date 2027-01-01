'use strict';
/* Szigetépítők frontend – vanilla JS, külső függőség nélkül. */

/* ================= konstansok ================= */
const RESOURCES = {
  wood:   { name: 'fa',      icon: '🌲' },
  clay:   { name: 'agyag',   icon: '🧱' },
  grain:  { name: 'gabona',  icon: '🌾' },
  wool:   { name: 'gyapjú',  icon: '🐑' },
  ore:    { name: 'érc',     icon: '⛏️' },
  desert: { name: 'sivatag', icon: '🏜️' },
};
const RES_ORDER = ['wood', 'clay', 'grain', 'wool', 'ore'];
const COSTS = {
  road:  { wood: 1, clay: 1 },
  house: { wood: 1, clay: 1, grain: 1, wool: 1 },
  city:  { grain: 2, ore: 3 },
  devCard: { wool: 1, grain: 1, ore: 1 },
};
const DEV_CARDS = {
  knight: { icon: '⚔️', name: 'Lovag', desc: 'Rabló áthelyezése és rablás, eldobás nélkül.' },
  victoryPoint: { icon: '🏆', name: 'Győzelmi pont', desc: 'Rejtett +1 pont. Csak te látod.' },
  roadBuilding: { icon: '🛣️', name: 'Útépítés', desc: '2 ingyen út lerakása.' },
  yearOfPlenty: { icon: '💡', name: 'Találmány', desc: '2 tetszőleges nyersanyag a bankból.' },
  monopoly: { icon: '👑', name: 'Monopólium', desc: 'Mindenki odaadja az összes megnevezett nyersanyagát.' },
};
const BUILD_LABEL = { road: 'Út', house: 'Ház', city: 'Város' };
const BUILD_ICON = { road: '🛤️', house: '🏠', city: '🏰' };
const PIECE_LIMITS = { road: 15, house: 5, city: 4 };
const PHASE_LABEL = {
  lobby: '🏝️ Várószoba',
  setup: '🏗️ Kezdő építkezés',
  roll: '🎲 Dobás',
  main: '🔨 Építés és kereskedelem',
  robber: '🦹 Rabló',
  discard: '🗑️ Kártyaeldobás',
  finished: '🏆 Játék vége',
};
const PALETTE = ['#e60023', '#0057ff', '#f96d00', '#8500e6', '#ff1493', '#00a6c8'];
const COLOR_NAMES = {
  red: '#ef4444', piros: '#ef4444', blue: '#3b82f6', 'kék': '#3b82f6', kek: '#3b82f6',
  orange: '#f97316', narancs: '#f97316', yellow: '#eab308', 'sárga': '#eab308', sarga: '#eab308',
  green: '#22c55e', 'zöld': '#22c55e', zold: '#22c55e', purple: '#a855f7', 'lila': '#a855f7',
  pink: '#ec4899', 'rózsaszín': '#ec4899', white: '#f8fafc', 'fehér': '#f8fafc',
  black: '#334155', fekete: '#334155', brown: '#b45309', barna: '#b45309',
  teal: '#14b8a6', 'türkiz': '#14b8a6', cyan: '#06b6d4',
};
const SESSION_KEY = 'szigetepitok.session';
const NAME_KEY = 'szigetepitok.name';

const RULES_HTML = `
  <h3>🎯 A cél</h3>
  <p>Építsd fel a sziget legerősebb településeit! Aki a saját körében először eléri a
  <strong>10 pontot</strong>, megnyeri a játékot. Ház = <strong>1 pont</strong>, város = <strong>2 pont</strong>,
  a leghosszabb út birtokosa pedig <strong>+2 pontot</strong> kap (legalább 5 összefüggő útszakasz kell hozzá,
  és hosszabbnak kell lennie mindenki másénál). A legalább 3 kijátszott lovaggal rendelkező legnagyobb lovagi
  hatalom szintén <strong>+2 pont</strong>, a rejtett győzelmi pont kártyák pedig egyenként +1 pontot adnak.</p>
  <h3>🏗️ Kezdés</h3>
  <p>Előbb mindenki dob: a legnagyobb dobás kezd. Óramutató irányban mindenki lerak egy házat és egy utat,
  majd visszafelé a másodikat is. A második ház mellől azonnal megkapod a szomszédos mezők nyersanyagait.
  Két épület között mindig legalább egy üres kereszteződésnek kell maradnia (távolságszabály).
  A számkorongok kívülről befelé, spirálban kerülnek a táblára, így 6-os és 8-as sosem szomszédos.</p>
  <h3>🎲 Kör menete</h3>
  <ul>
    <li><strong>Dobás:</strong> a köröd elején dobsz két kockával. Minden játékos kap nyersanyagot azokról a
    mezőkről, amelyek száma megegyezik a dobott összeggel, és amelyek mellett háza (1 db) vagy városa (2 db) áll.
    A számjelvény alatti pontok mutatják, milyen gyakran jön ki az adott szám – a 6 és a 8 a legértékesebb.</li>
    <li><strong>Építés és kereskedelem:</strong> ezután építhetsz és kereskedhetsz, akár többször is, amíg van nyersanyagod.</li>
    <li><strong>Kör vége:</strong> ha kész vagy, add tovább a kört.</li>
  </ul>
  <h3>🦹 A hetes és a rabló</h3>
  <p>Ha 7-est dobsz, nem termelődik nyersanyag. Akinek 7-nél több kártyája van, a felét (lefelé kerekítve)
  eldobja – te magad választhatod ki, mely lapokat. A dobó ezután áthelyezi a rablót egy másik mezőre – az a mező
  addig nem termel, amíg a rabló ott áll –, és ellop egy véletlen nyersanyagkártyát egy olyan játékostól,
  akinek épülete van a mező mellett.</p>
  <h3>🔨 Építési költségek</h3>
  <p class="cost-line">
    <span>🛤️ <strong>Út:</strong> 1 🌲 fa + 1 🧱 agyag</span>
    <span>🏠 <strong>Ház:</strong> 1 🌲 fa + 1 🧱 agyag + 1 🌾 gabona + 1 🐑 gyapjú</span>
    <span>🏰 <strong>Város:</strong> 2 🌾 gabona + 3 ⛏️ érc (saját ház helyére)</span>
    <span>🃏 <strong>Fejlesztési kártya:</strong> 1 🐑 gyapjú + 1 🌾 gabona + 1 ⛏️ érc</span>
  </p>
  <ul>
    <li>Út csak a saját utadhoz vagy épületedhez csatlakozva építhető, ellenfél épületén nem vezethet át.</li>
    <li>Ház csak a saját utad menti kereszteződésre építhető, betartva a távolságszabályt.</li>
    <li>Legfeljebb 15 utad, 5 házad és 4 városod lehet egyszerre.</li>
  </ul>
  <h3>🤝 Kereskedelem és kikötők</h3>
  <p>Csak az aktív játékos kereskedhet másokkal: a saját körödben ajánlatot küldhetsz a többieknek
  (pl. adsz 2 fát 1 ércért), amit bárki elfogadhat. A bankkal <strong>4 : 1</strong> arányban cserélhetsz.
  A part mentén 9 kikötő van: ha házad vagy városod áll a kikötő valamelyik csúcsán, az általános kikötő
  <strong>3 : 1</strong>, a nyersanyaghoz kötött <strong>2 : 1</strong> arányt ad. A játék automatikusan a
  legjobb arányodat használja.</p>
  <h3>🃏 Fejlesztési kártyák</h3>
  <p>A vásárlás titkos, mások nem látják, mit húztál. Saját körödben bármikor kijátszhatod (dobás előtt is),
  de a vásárlás körében még nem, és körönként legfeljebb egyet.</p>
  <ul>
    <li><strong>⚔️ Lovag (14):</strong> rabló áthelyezése és rablás, eldobás nélkül. 3 kijátszott lovagtól jár a legnagyobb lovagi hatalom (+2 pont), több lovag átveszi.</li>
    <li><strong>🛣️ Útépítés (2):</strong> 2 ingyen út.</li>
    <li><strong>💡 Találmány (2):</strong> 2 tetszőleges nyersanyag a bankból.</li>
    <li><strong>👑 Monopólium (2):</strong> megnevezel egy nyersanyagot, mindenki odaadja az összeset belőle.</li>
    <li><strong>🏆 Győzelmi pont (5):</strong> rejtett +1 pont, csak te látod; győzelemkor fedődik fel.</li>
  </ul>
  <h3>🏜️ A sivatag</h3>
  <p>A sivatag nem termel semmit – a rabló is innen indul. A mellette lévő kereszteződések ezért kevésbé értékesek.</p>`;

/* ================= állapot ================= */
let session = loadSession();       // {code, playerId, token, name, phase}
let state = null;                  // legutóbbi szerverállapot
let view = 'home';                 // home | lobby | game
let buildMode = null;              // road | house | city | null
let actionInFlight = false;
let busyHome = false;
let pollTimer = null;
let botTimer = null;
let botStepInFlight = false;
let botPlannedFor = null;          // {playerId, text} helyi gondolkodásjelzés
let lastBotKey = null;
let lastBotAt = 0;
let lastDiceKey = null;
let winnerShownKey = null;
let pendingRobberTileId = null;
let discardSelection = {};
let discardForVersion = null;
let devChoice = null; // { cardId, mode, picks }
let tradeSelection = { giveResource:'wood', giveCount:1, wantResource:'ore', wantCount:1, bankGive:'wood', bankWant:'ore' };
let sideTab = 'trade';             // dev | trade | log
let soundSeenLogIds = null;        // null = még nem inicializált (első állapot nem szól)
let soundPrevTurnId = null;
let soundPrevOfferKey = null;
let soundPrevPhase = null;

function playSound(name, delayMs) {
  if (!window.GameSound) return;
  if (delayMs) setTimeout(() => window.GameSound.play(name), delayMs);
  else window.GameSound.play(name);
}
function setSideTab(tab) {
  sideTab = tab;
  document.querySelectorAll('[data-side-tab]').forEach((btn) => {
    const active = btn.getAttribute('data-side-tab') === tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  document.querySelectorAll('[data-side-panel]').forEach((panel) => {
    panel.hidden = panel.getAttribute('data-side-panel') !== tab;
  });
}
/* Eseményhangok az állapotváltozásból: új naplóbejegyzések + kör-/ajánlatváltás.
   Így a botok lépései is hallhatók, minden esemény pontosan egyszer szól. */
function soundForLogText(text) {
  const t = String(text || '');
  if (/megnyerte a játékot/.test(t)) return 'victory';
  if (/Legnagyobb lovagi hatalom|Leghosszabb út kártyát/.test(t)) return 'award';
  if (/várossá fejlesztette/.test(t)) return 'city';
  if (/házat (rakott le|épített)/.test(t)) return 'house';
  if (/utat (rakott le|épített)/.test(t)) return 'road';
  if (/dobott:/.test(t)) return 'dice';
  if (/^Termelés:/.test(t)) return 'production';
  if (/Senki nem kapott/.test(t)) return 'noProduction';
  if (/Hetes!/.test(t)) return 'robber';
  if (/áthelyezte a rablót|ellopott/.test(t)) return 'robber';
  if (/eldobott \d+ nyersanyagkártyát/.test(t)) return 'discard';
  if (/elfogadta .* ajánlatát/.test(t)) return 'accept';
  if (/elutasította az ajánlatot/.test(t)) return 'decline';
  if (/bankkal cserélt/.test(t)) return 'bank';
  if (/fejlesztési kártyát vásárolt/.test(t)) return 'devBuy';
  if (/kijátszotta a .* kártyát/.test(t)) return 'devPlay';
  if (/kezdő nyersanyagot kapott/.test(t)) return 'production';
  return null;
}
/* Killfeed: termelés és fontos események a tábla bal felső sarkában. */
function pushKillfeed(html, color) {
  const feed = document.getElementById('killfeed');
  if (!feed) return;
  const node = document.createElement('div');
  node.className = 'killfeed-item';
  if (color) node.style.borderLeftColor = color;
  node.innerHTML = html;
  feed.appendChild(node);
  while (feed.children.length > 5) feed.removeChild(feed.firstChild);
  requestAnimationFrame(() => node.classList.add('show'));
  setTimeout(() => {
    node.classList.add('leaving');
    setTimeout(() => node.remove(), 450);
  }, 4200);
}
function killfeedForEntry(entry, newState) {
  const meta = entry.meta;
  if (meta && meta.kind === 'production' && Array.isArray(meta.gains)) {
    meta.gains.forEach((g, i) => {
      const player = (newState.players || []).find((p) => sameId(p.id, g.playerId));
      const color = player ? playerColor(player) : '#f2c35c';
      const parts = RES_ORDER.filter((r) => g.resources && g.resources[r])
        .map((r) => '+' + g.resources[r] + ' ' + RESOURCES[r].icon).join(' ');
      if (!parts) return;
      setTimeout(() => pushKillfeed(
        '<strong style="color:' + color + '">' + escapeHtml(g.name) + '</strong> ' + parts, color), i * 140);
    });
    return;
  }
  const t = String(entry.text || '');
  let m = t.match(/^(.+?) várossá fejlesztette/);
  if (m) { pushKillfeed('🏰 <strong>' + escapeHtml(m[1]) + '</strong> várost épített'); return; }
  m = t.match(/^(.+?) ellopott egy nyersanyagot (.+?) játékostól/);
  if (m) pushKillfeed('🦹 <strong>' + escapeHtml(m[1]) + '</strong> lopott tőle: ' + escapeHtml(m[2]));
}
function handleStateSounds(prevState, newState) {
  const log = Array.isArray(newState.log) ? newState.log : [];
  if (soundSeenLogIds === null || !prevState || prevState.code !== newState.code) {
    soundSeenLogIds = new Set(log.map((e) => String(e.id)));
    soundPrevTurnId = null;
    soundPrevOfferKey = null;
    soundPrevPhase = newState.phase;
    return;
  }
  const sounds = [];
  log.forEach((entry) => {
    const id = String(entry.id);
    if (soundSeenLogIds.has(id)) return;
    soundSeenLogIds.add(id);
    killfeedForEntry(entry, newState);
    const name = soundForLogText(entry.text);
    if (name && !sounds.includes(name)) sounds.push(name);
  });
  // Körváltás (saját kör jellegzetesebb)
  const turnId = (() => {
    const keep = state;
    state = newState;
    const id = turnPlayerId();
    state = keep;
    return id;
  })();
  const inPlay = ['setup', 'roll', 'main', 'robber', 'discard'].includes(newState.phase);
  if (inPlay && soundPrevTurnId != null && !sameId(turnId, soundPrevTurnId)
      && !sounds.includes('victory')) {
    sounds.push(sameId(turnId, newState.viewerPlayerId) ? 'turnMine' : 'turnOther');
  }
  soundPrevTurnId = turnId;
  // Új ajánlat érkezése más játékostól
  const offer = newState.tradeOffer;
  const offerKey = offer ? [offer.fromPlayerId, offer.give && offer.give.resource,
    offer.give && offer.give.count, offer.want && offer.want.resource,
    offer.want && offer.want.count].join('|') : null;
  if (offerKey && offerKey !== soundPrevOfferKey
      && !sameId(offer.fromPlayerId, newState.viewerPlayerId)) {
    if (!sounds.includes('offer')) sounds.push('offer');
    setSideTab('trade');
  }
  soundPrevOfferKey = offerKey;
  soundPrevPhase = newState.phase;
  sounds.slice(0, 3).forEach((name, i) => playSound(name, i * 160));
}

const $ = (id) => document.getElementById(id);

/* ================= segédek ================= */
function escapeHtml(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function sameId(a, b) { return a != null && b != null && String(a) === String(b); }
function clampInt(v, min, max, fallback) {
  const n = parseInt(v, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
function toast(message, type) {
  if (type === 'error') playSound('error');
  const wrap = $('toastWrap');
  const node = document.createElement('div');
  node.className = 'toast' + (type ? ' ' + type : '');
  node.textContent = message;
  wrap.appendChild(node);
  while (wrap.children.length > 3) wrap.removeChild(wrap.firstChild);
  setTimeout(() => {
    node.classList.add('leaving');
    setTimeout(() => node.remove(), 320);
  }, 3800);
}
async function copyText(text, successMessage) {
  try {
    await navigator.clipboard.writeText(text);
    toast(successMessage, 'success');
    return true;
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    ta.remove();
    toast(ok ? successMessage : 'Nem sikerült másolni – írd le kézzel: ' + text, ok ? 'success' : 'error');
    return ok;
  }
}
function inviteText() {
  const code = state ? state.code : (session && session.code) || '';
  const base = window.location.href.split(/[?#]/)[0];
  return '🏝️ Szigetépítők játékra hívlak!\n' +
    'Nyisd meg ezt az oldalt: ' + base + '?room=' + encodeURIComponent(code) + '\n' +
    'Írd be a neved és ezt a szobakódot: ' + code + '\n' +
    'Aztán koppints a „Csatlakozás a szobához” gombra. Jó játékot! 🎲';
}

/* ================= session / localStorage ================= */
function loadSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (s && s.code && s.token && s.playerId) return s;
  } catch (e) { /* sérült mentés – figyelmen kívül hagyjuk */ }
  return null;
}
function saveSession() {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch (e) { /* privát mód stb. */ }
}
function clearSession() {
  session = null;
  state = null;
  buildMode = null;
  lastDiceKey = null;
  winnerShownKey = null;
  soundSeenLogIds = null;
  soundPrevTurnId = null;
  soundPrevOfferKey = null;
  if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
  if (botTimer) { clearTimeout(botTimer); botTimer = null; }
  botPlannedFor = null;
  saveSession();
}

/* ================= API ================= */
async function api(path, options) {
  const opts = options || {};
  const headers = { 'Content-Type': 'application/json' };
  if (opts.auth && session && session.token) headers.Authorization = 'Bearer ' + session.token;
  let res;
  try {
    res = await fetch(path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch (e) {
    return { status: 0, data: null, networkError: true };
  }
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  return { status: res.status, data };
}
function errorMessage(result, fallback) {
  if (result.networkError) return 'Nincs kapcsolat a szerverrel. Ellenőrizd az internetet, és próbáld újra.';
  if (result.data && result.data.error) return String(result.data.error);
  return fallback || ('Hiba történt (' + result.status + '). Próbáld újra.');
}

/* ================= állapot-lekérdezők ================= */
function players() { return (state && state.players) || []; }
function playerById(id) { return players().find((p) => sameId(p.id, id)) || null; }
function viewerId() {
  if (state && state.viewerPlayerId != null) return state.viewerPlayerId;
  return session ? session.playerId : null;
}
function viewer() { return playerById(viewerId()); }
function isHost() { return !!(state && sameId(state.hostId, viewerId())); }
function playerName(id) {
  const p = playerById(id);
  return p ? p.name : 'Valaki';
}
const LEGACY_PLAYER_COLORS = {
  '#e11d2e': '#e60023', '#2563eb': '#0057ff',
  '#f97316': '#f96d00', '#9333ea': '#8500e6',
};
function playerColor(player) {
  if (!player) return '#94a3b8';
  const c = player.color;
  if (typeof c === 'string') {
    if (/^#[0-9a-f]{3,8}$/i.test(c.trim())) {
      const hex = c.trim().toLowerCase();
      return LEGACY_PLAYER_COLORS[hex] || c.trim();
    }
    const named = COLOR_NAMES[c.trim().toLowerCase()];
    if (named) return named;
  }
  const idx = players().findIndex((p) => sameId(p.id, player.id));
  return PALETTE[Math.max(0, idx) % PALETTE.length];
}
function darken(hex, factor) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return '#334155';
  const n = parseInt(m[1], 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
  const b = Math.min(255, Math.round((n & 255) * factor));
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function normalizeResources(player) {
  const out = { wood: 0, clay: 0, grain: 0, wool: 0, ore: 0 };
  if (!player) return out;
  const r = player.resources;
  if (Array.isArray(r)) {
    r.forEach((item) => {
      if (typeof item === 'string' && out[item] != null) out[item] += 1;
      else if (item && typeof item === 'object') {
        const key = item.resource || item.type || item.name;
        if (out[key] != null) out[key] += clampInt(item.count != null ? item.count : 1, 0, 99, 1);
      }
    });
  } else if (r && typeof r === 'object') {
    RES_ORDER.forEach((key) => { out[key] = clampInt(r[key], 0, 99, 0); });
  }
  return out;
}
function myResources() { return normalizeResources(viewer()); }
function resourceTotal(player) {
  if (!player) return 0;
  if (typeof player.resourceCount === 'number') return player.resourceCount;
  const r = normalizeResources(player);
  return RES_ORDER.reduce((sum, k) => sum + r[k], 0);
}
function canAfford(cost, resources) {
  const r = resources || myResources();
  return Object.keys(cost).every((k) => (r[k] || 0) >= cost[k]);
}
function setupStep() {
  if (!state || !state.setup) return null;
  const step = String(state.setup.step || '');
  if (/road/i.test(step)) return 'road';
  if (/house|settlement|city|building/i.test(step)) return 'house';
  return state.setup.pendingHouseVertexId != null ? 'road' : 'house';
}
function turnPlayerId() {
  if (!state) return null;
  if (state.phase === 'setup' && state.setup && Array.isArray(state.setup.order)) {
    const idx = clampInt(state.setup.turnIndex, 0, state.setup.order.length - 1, 0);
    const entry = state.setup.order[idx];
    if (entry != null) {
      return (typeof entry === 'object') ? (entry.playerId != null ? entry.playerId : entry.id) : entry;
    }
  }
  return state.currentPlayerId;
}
function isMyTurn() { return sameId(turnPlayerId(), viewerId()); }
function normalizeOffer() {
  const o = state && state.tradeOffer;
  if (!o) return null;
  const give = (o.give && typeof o.give === 'object') ? o.give : {};
  const want = (o.want && typeof o.want === 'object') ? o.want : {};
  return {
    raw: o,
    fromId: (o.isMine || o.mine) ? viewerId()
      : o.fromPlayerId != null ? o.fromPlayerId
      : o.playerId != null ? o.playerId
      : o.offererId != null ? o.offererId
      : o.creatorId != null ? o.creatorId
      : o.fromId != null ? o.fromId : null,
    giveResource: o.giveResource || give.resource || give.type || null,
    giveCount: clampInt(o.giveCount != null ? o.giveCount : give.count, 1, 99, 1),
    wantResource: o.wantResource || want.resource || want.type || null,
    wantCount: clampInt(o.wantCount != null ? o.wantCount : want.count, 1, 99, 1),
  };
}
function offerRespondedIds(offer) {
  const o = offer && offer.raw;
  if (!o) return null;
  const ids = [];
  let known = false;
  const collect = (v) => {
    if (Array.isArray(v)) {
      known = true;
      v.forEach((item) => {
        if (item && typeof item === 'object') {
          const id = item.playerId != null ? item.playerId : item.id;
          if (id != null) ids.push(String(id));
        } else if (item != null) ids.push(String(item));
      });
    } else if (v && typeof v === 'object') {
      known = true;
      // {playerId: 'pending'|'rejected'|...} – csak a tényleges válasz számít
      Object.keys(v).forEach((k) => {
        if (v[k] !== 'pending') ids.push(String(k));
      });
    }
  };
  collect(o.responses);
  collect(o.respondedBy);
  collect(o.declinedBy);
  collect(o.acceptedBy);
  collect(o.rejectedBy);
  return known ? ids : null;
}
function board() { return (state && state.board) || { tiles: [], vertices: [], edges: [] }; }
function vertexById(id) { return board().vertices.find((v) => sameId(v.id, id)) || null; }
function edgeById(id) { return board().edges.find((e) => sameId(e.id, id)) || null; }
function tileById(id) { return board().tiles.find((t) => sameId(t.id, id)) || null; }
function buildingAt(vertexId) {
  return ((state && state.buildings) || []).find((b) => sameId(b.vertexId, vertexId)) || null;
}
function roadAt(edgeId) {
  return ((state && state.roads) || []).find((r) => sameId(r.edgeId, edgeId)) || null;
}
function pieceCounts(playerId) {
  const counts = { road: 0, house: 0, city: 0 };
  ((state && state.roads) || []).forEach((r) => { if (sameId(r.playerId, playerId)) counts.road += 1; });
  ((state && state.buildings) || []).forEach((b) => {
    if (!sameId(b.playerId, playerId)) return;
    if (b.type === 'city') counts.city += 1; else counts.house += 1;
  });
  return counts;
}

/* ================= legális helyek előszámítása ================= */
/* Ha a szerver küld `legal` listákat, azokat használjuk; különben kliensoldalon számolunk. */
function serverLegal(key) {
  if (state && state.legal && Array.isArray(state.legal[key])) return state.legal[key];
  return null;
}
function legalHouseVertices() {
  const fromServer = serverLegal(state.phase === 'setup' ? 'setupHouseVertexIds' : 'buildHouseVertexIds');
  if (fromServer) return fromServer;
  const me = viewerId();
  return board().vertices.filter((v) => {
    if (buildingAt(v.id)) return false;
    const neighbours = v.adjacentVertexIds || [];
    if (neighbours.some((nid) => buildingAt(nid))) return false;
    return true;
  }).map((v) => v.id).filter((id) => {
    if (state.phase === 'setup') return true;
    // fő fázis: saját úthoz kell csatlakoznia
    const v = vertexById(id);
    return (v.edgeIds || []).some((eid) => {
      const r = roadAt(eid);
      return r && sameId(r.playerId, me);
    });
  });
}
function legalRoadEdges() {
  const fromServer = serverLegal(state.phase === 'setup' ? 'setupRoadEdgeIds' : 'buildRoadEdgeIds');
  if (fromServer) return fromServer;
  const me = viewerId();
  if (state.phase === 'setup') {
    const pending = state.setup && state.setup.pendingHouseVertexId;
    if (pending == null) return [];
    const v = vertexById(pending);
    if (!v) return [];
    return (v.edgeIds || []).filter((eid) => !roadAt(eid));
  }
  return board().edges.filter((e) => {
    if (roadAt(e.id)) return false;
    return (e.vertexIds || []).some((vid) => {
      const b = buildingAt(vid);
      if (b && sameId(b.playerId, me)) return true;
      if (b && !sameId(b.playerId, me)) return false; // ellenfél épületén nem vezet át
      const v = vertexById(vid);
      if (!v) return false;
      return (v.edgeIds || []).some((eid) => {
        if (sameId(eid, e.id)) return false;
        const r = roadAt(eid);
        return r && sameId(r.playerId, me);
      });
    });
  }).map((e) => e.id);
}
function legalCityVertices() {
  const fromServer = serverLegal('upgradeCityVertexIds');
  if (fromServer) return fromServer;
  const me = viewerId();
  return ((state && state.buildings) || [])
    .filter((b) => sameId(b.playerId, me) && b.type !== 'city')
    .map((b) => b.vertexId);
}
function legalForMode(mode) {
  if (mode === 'road') return legalRoadEdges();
  if (mode === 'house') return legalHouseVertices();
  if (mode === 'city') return legalCityVertices();
  return [];
}
function modeAvailability(mode) {
  // {enabled, reason}
  const freeRoad = mode === 'road' && state && state.freeRoadsRemaining > 0
    && (state.phase === 'main' || state.phase === 'roll');
  if (!state || (state.phase !== 'main' && !freeRoad)) {
    return { enabled: false, reason: 'Építeni a dobás után, a saját körödben lehet.' };
  }
  if (!isMyTurn()) return { enabled: false, reason: 'Most ' + playerName(turnPlayerId()) + ' köre van.' };
  if (actionInFlight) return { enabled: false, reason: 'Egy pillanat…' };
  const counts = pieceCounts(viewerId());
  if (counts[mode] >= PIECE_LIMITS[mode]) {
    return { enabled: false, reason: 'Nincs több ' + BUILD_LABEL[mode].toLowerCase() + 'darabod (' + PIECE_LIMITS[mode] + ' a maximum).' };
  }
  if (!freeRoad && !canAfford(COSTS[mode])) return { enabled: false, reason: 'Nincs elég nyersanyagod ' + BUILD_LABEL[mode].toLowerCase() + ' építéséhez.' };
  if (legalForMode(mode).length === 0) {
    return { enabled: false, reason: mode === 'city'
      ? 'Nincs fejleszthető házad.'
      : 'Nincs legális hely ' + BUILD_LABEL[mode].toLowerCase() + ' építéséhez.' };
  }
  return { enabled: true, reason: '' };
}

/* ================= tábla rajzolása (SVG) ================= */
function tileVertices(tile) {
  let verts = board().vertices.filter((v) => (v.tileIds || []).some((id) => sameId(id, tile.id)));
  if (verts.length < 3) {
    // tartalék: a mezőhöz legközelebbi csúcsok
    verts = board().vertices.slice()
      .sort((a, b) => dist2(a, tile) - dist2(b, tile)).slice(0, 6);
  }
  return verts.map((v) => Object.assign({}, v, { x: v.x, y: v.y * BOARD_PROJ_Y })).sort((a, b) =>
    Math.atan2(a.y - tile.y * BOARD_PROJ_Y, a.x - tile.x) - Math.atan2(b.y - tile.y * BOARD_PROJ_Y, b.x - tile.x));
}
function dist2(a, b) { const dx = a.x - b.x; const dy = a.y - b.y; return dx * dx + dy * dy; }
function tileRadius(tile) {
  const verts = tileVertices(tile);
  if (!verts.length) return 50;
  const ds = verts.map((v) => Math.sqrt(dist2(v, tile))).sort((a, b) => a - b);
  return ds[Math.floor(ds.length / 2)] || 50;
}
function seededRandom(seedText) {
  let h = 2166136261;
  const s = String(seedText);
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return function next() {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h ^= h >>> 13;
    return ((h >>> 0) % 10000) / 10000;
  };
}
function f(n) { return Math.round(n * 100) / 100; }

const BOARD_PROJ_Y = 0.86;
let boardCamera = { scale: 1, x: 0, y: 0 };
let boardViewBox = { minX: -5, minY: -5, w: 10, h: 10 };
let suppressBoardClickUntil = 0;

function projectPoint(p) {
  return { x: p.x, y: p.y * BOARD_PROJ_Y };
}
function projectedVertexById(id) {
  const v = vertexById(id);
  return v ? Object.assign({}, v, projectPoint(v)) : null;
}
function applyBoardCamera() {
  const world = $('boardWorld');
  if (world) {
    world.setAttribute('transform',
      'translate(' + f(boardCamera.x) + ' ' + f(boardCamera.y) + ') scale(' + f(boardCamera.scale) + ')');
  }
  const label = $('zoomLevel');
  if (label) label.textContent = Math.round(boardCamera.scale * 100) + '%';
}
function clampBoardCamera() {
  boardCamera.scale = Math.min(3.4, Math.max(0.72, boardCamera.scale));
  const maxX = boardViewBox.w * 0.72;
  const maxY = boardViewBox.h * 0.72;
  boardCamera.x = Math.min(maxX, Math.max(-maxX, boardCamera.x));
  boardCamera.y = Math.min(maxY, Math.max(-maxY, boardCamera.y));
}
function zoomBoardAt(point, factor) {
  const oldScale = boardCamera.scale;
  const nextScale = Math.min(3.4, Math.max(0.72, oldScale * factor));
  if (Math.abs(nextScale - oldScale) < 0.0001) return;
  const worldX = (point.x - boardCamera.x) / oldScale;
  const worldY = (point.y - boardCamera.y) / oldScale;
  boardCamera.scale = nextScale;
  boardCamera.x = point.x - worldX * nextScale;
  boardCamera.y = point.y - worldY * nextScale;
  clampBoardCamera();
  applyBoardCamera();
}
function resetBoardCamera() {
  boardCamera = { scale: 1, x: 0, y: 0 };
  applyBoardCamera();
}
function clientToBoardPoint(svg, clientX, clientY) {
  const ctm = svg.getScreenCTM && svg.getScreenCTM();
  if (ctm && svg.createSVGPoint) {
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const mapped = pt.matrixTransform(ctm.inverse());
    return { x: mapped.x, y: mapped.y };
  }
  const rect = svg.getBoundingClientRect();
  return {
    x: boardViewBox.minX + ((clientX - rect.left) / Math.max(1, rect.width)) * boardViewBox.w,
    y: boardViewBox.minY + ((clientY - rect.top) / Math.max(1, rect.height)) * boardViewBox.h,
  };
}
function bindBoardCamera() {
  const svg = $('boardSvg');
  if (!svg || svg.dataset.cameraBound) return;
  svg.dataset.cameraBound = '1';
  const pointers = new Map();
  let dragStart = null;
  let pinchStart = null;
  let moved = false;

  const centerPoint = () => ({
    x: boardViewBox.minX + boardViewBox.w / 2,
    y: boardViewBox.minY + boardViewBox.h / 2,
  });
  const zoomIn = $('zoomInBtn');
  const zoomOut = $('zoomOutBtn');
  const zoomReset = $('zoomResetBtn');
  if (zoomIn) zoomIn.addEventListener('click', () => zoomBoardAt(centerPoint(), 1.28));
  if (zoomOut) zoomOut.addEventListener('click', () => zoomBoardAt(centerPoint(), 1 / 1.28));
  if (zoomReset) zoomReset.addEventListener('click', resetBoardCamera);

  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const point = clientToBoardPoint(svg, e.clientX, e.clientY);
    zoomBoardAt(point, Math.exp(-e.deltaY * 0.0016));
  }, { passive: false });

  svg.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;
    if (pointers.size === 1) {
      dragStart = {
        clientX: e.clientX,
        clientY: e.clientY,
        point: clientToBoardPoint(svg, e.clientX, e.clientY),
        camera: Object.assign({}, boardCamera),
      };
      pinchStart = null;
    } else if (pointers.size === 2) {
      const pts = Array.from(pointers.values());
      const centerClient = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      pinchStart = {
        distance: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        center: clientToBoardPoint(svg, centerClient.x, centerClient.y),
        camera: Object.assign({}, boardCamera),
      };
      dragStart = null;
      moved = true;
      pointers.forEach((_, id) => { try { svg.setPointerCapture(id); } catch (err) { /* ignore */ } });
    }
  });

  svg.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinchStart) {
      const pts = Array.from(pointers.values());
      const distance = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const centerClient = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const center = clientToBoardPoint(svg, centerClient.x, centerClient.y);
      const nextScale = Math.min(3.4, Math.max(0.72,
        pinchStart.camera.scale * (distance / Math.max(1, pinchStart.distance))));
      const worldX = (pinchStart.center.x - pinchStart.camera.x) / pinchStart.camera.scale;
      const worldY = (pinchStart.center.y - pinchStart.camera.y) / pinchStart.camera.scale;
      boardCamera.scale = nextScale;
      boardCamera.x = center.x - worldX * nextScale;
      boardCamera.y = center.y - worldY * nextScale;
      clampBoardCamera();
      applyBoardCamera();
      moved = true;
      return;
    }
    if (pointers.size === 1 && dragStart) {
      const dxClient = e.clientX - dragStart.clientX;
      const dyClient = e.clientY - dragStart.clientY;
      if (Math.hypot(dxClient, dyClient) > 7) {
        if (!moved) { try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
        moved = true;
      }
      if (!moved) return;
      const point = clientToBoardPoint(svg, e.clientX, e.clientY);
      boardCamera.x = dragStart.camera.x + (point.x - dragStart.point.x);
      boardCamera.y = dragStart.camera.y + (point.y - dragStart.point.y);
      clampBoardCamera();
      applyBoardCamera();
      svg.classList.add('is-panning');
    }
  });

  const finishPointer = (e) => {
    if (!pointers.has(e.pointerId)) return;
    const wasTap = !moved && pointers.size === 1 && e.type === 'pointerup';
    pointers.delete(e.pointerId);
    if (wasTap) {
      // A koppintást itt kezeljük, nem várunk a click eseményre: így a pointer
      // capture / böngészős retargeting sem tudja elnyelni a házválasztást.
      suppressBoardClickUntil = Date.now() + 650;
      let node = e.target && e.target.closest ? e.target.closest('[data-kind]') : null;
      if (!node && document.elementFromPoint) {
        const hit = document.elementFromPoint(e.clientX, e.clientY);
        node = hit && hit.closest ? hit.closest('[data-kind]') : null;
      }
      if (node) handleBoardNode(node);
    } else if (moved) suppressBoardClickUntil = Date.now() + 420;
    if (pointers.size === 0) {
      dragStart = null;
      pinchStart = null;
      moved = false;
      svg.classList.remove('is-panning');
    } else if (pointers.size === 1) {
      const remaining = Array.from(pointers.values())[0];
      dragStart = {
        clientX: remaining.x,
        clientY: remaining.y,
        point: clientToBoardPoint(svg, remaining.x, remaining.y),
        camera: Object.assign({}, boardCamera),
      };
      pinchStart = null;
    }
  };
  svg.addEventListener('pointerup', finishPointer);
  svg.addEventListener('pointercancel', finishPointer);
  svg.addEventListener('keydown', (e) => {
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBoardAt(centerPoint(), 1.25); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBoardAt(centerPoint(), 0.8); }
    else if (e.key === '0') { e.preventDefault(); resetBoardCamera(); }
  });
}

function tileDecor(tile, u) {
  // Sűrű, prezentációs terep. A hívó belső hatszögre clipel, így semmi nem lóg ki.
  const cx = tile.x;
  const cy = tile.y * BOARD_PROJ_Y;
  const X = (dx) => f(cx + dx * u);
  const Y = (dy) => f(cy + dy * u);
  const rnd = seededRandom('decor:' + tile.id + ':' + tile.resource);
  let s = '';
  const shadow = (dx, dy, rx, ry, a) => '<ellipse cx="' + X(dx) + '" cy="' + Y(dy) + '" rx="' + f(rx * u) +
    '" ry="' + f(ry * u) + '" fill="rgba(20,45,25,' + (a || .22) + ')"/>';
  if (tile.resource === 'wood') {
    const pine = (dx, base, h, w, tone) => shadow(dx + 2, base + 1, w * .8, 2.4, .25) +
      '<rect x="' + X(dx - 1.8) + '" y="' + Y(base - 6) + '" width="' + f(3.6 * u) + '" height="' + f(7 * u) + '" fill="#5b3a1e"/>' +
      '<polygon points="' + X(dx) + ',' + Y(base - h) + ' ' + X(dx - w) + ',' + Y(base - h * .38) + ' ' + X(dx - w * .42) + ',' + Y(base - h * .38) + ' ' + X(dx - w * .8) + ',' + Y(base - 5) + ' ' + X(dx + w * .8) + ',' + Y(base - 5) + ' ' + X(dx + w * .42) + ',' + Y(base - h * .38) + ' ' + X(dx + w) + ',' + Y(base - h * .38) + '" fill="' + tone + '" stroke="rgba(220,255,225,.5)" style="stroke-width:' + f(1.1 * u) + '" stroke-linejoin="round"/>' +
      '<polygon points="' + X(dx) + ',' + Y(base - h) + ' ' + X(dx + w * .55) + ',' + Y(base - h * .45) + ' ' + X(dx) + ',' + Y(base - h * .5) + '" fill="rgba(255,255,255,.16)"/>';
    const tones = ['#14532d', '#1b6b3a', '#22804a', '#0f4426'];
    [[-30,-14,25,9],[-18,-20,30,10],[-5,-24,27,9],[9,-23,31,10],[22,-19,28,9],[32,-12,23,8],
     [-34,8,24,8],[-23,14,28,9],[24,14,28,9],[34,7,23,8],[-14,28,25,8],[15,28,25,8],[0,32,22,7]
    ].forEach((t, i) => { s += pine(t[0], t[1] + t[2] * .55, t[2], t[3], tones[i % 4]); });
  } else if (tile.resource === 'grain') {
    // búzatenger: sorokba rendezett kalászok az egész mezőn
    for (let row = 0; row < 5; row += 1) {
      const base = -22 + row * 13;
      for (let i = 0; i < 9; i += 1) {
        const dx = -34 + i * 8.5 + (row % 2) * 4 + (rnd() - .5) * 2;
        const h = 20 + rnd() * 7;
        const lean = (rnd() - .5) * 5;
        s += '<path d="M' + X(dx) + ' ' + Y(base + 8) + ' Q' + X(dx + lean * .4) + ' ' + Y(base + 8 - h * .55) + ' ' + X(dx + lean) + ' ' + Y(base + 8 - h) + '" fill="none" stroke="#9a6a14" style="stroke-width:' + f(1.7 * u) + '" stroke-linecap="round"/>';
        for (let g = 0; g < 3; g += 1) {
          const gy = base + 10 - h + g * 5.2;
          const gx = dx + lean * (1 - g * .16);
          s += '<ellipse cx="' + X(gx - 3.4) + '" cy="' + Y(gy) + '" rx="' + f(4.4 * u) + '" ry="' + f(2.5 * u) + '" fill="#f8cf4d" transform="rotate(-40 ' + X(gx - 3.4) + ' ' + Y(gy) + ')"/>' +
               '<ellipse cx="' + X(gx + 3.4) + '" cy="' + Y(gy) + '" rx="' + f(4.4 * u) + '" ry="' + f(2.5 * u) + '" fill="#eda92c" transform="rotate(40 ' + X(gx + 3.4) + ' ' + Y(gy) + ')"/>';
        }
      }
    }
  } else if (tile.resource === 'wool') {
    for (let i = 0; i < 26; i += 1) {
      const dx = -36 + rnd() * 72; const dy = -30 + rnd() * 62;
      s += '<path d="M' + X(dx) + ' ' + Y(dy) + ' q' + f(1.5 * u) + ' ' + f(-6 * u) + ' ' + f(4 * u) + ' ' + f(-7 * u) + ' M' + X(dx + 3) + ' ' + Y(dy) + ' q' + f(-.5 * u) + ' ' + f(-6 * u) + ' ' + f(-3 * u) + ' ' + f(-8 * u) + '" fill="none" stroke="rgba(46,110,45,.55)" style="stroke-width:' + f(1.5 * u) + '" stroke-linecap="round"/>';
      if (i % 6 === 0) s += '<circle cx="' + X(dx + 5) + '" cy="' + Y(dy - 4) + '" r="' + f(1.7 * u) + '" fill="#fff7ae"/>';
    }
    const sheep = (dx, dy, k, flip) => {
      const d = flip ? -1 : 1;
      let g = shadow(dx, dy + 9 * k, 13 * k, 3, .25) +
        '<rect x="' + X(dx - 7 * k) + '" y="' + Y(dy + 3 * k) + '" width="' + f(3 * k * u) + '" height="' + f(8 * k * u) + '" fill="#2e3d4a"/>' +
        '<rect x="' + X(dx + 4 * k) + '" y="' + Y(dy + 3 * k) + '" width="' + f(3 * k * u) + '" height="' + f(8 * k * u) + '" fill="#22313d"/>';
      [[-8,-2,7],[-3,-7,8.5],[4,-7,8.5],[9,-2,7],[0,1,9]].forEach((q) => {
        g += '<circle cx="' + X(dx + q[0] * k) + '" cy="' + Y(dy + q[1] * k) + '" r="' + f(q[2] * k * u) + '" fill="#fdfcf6" stroke="rgba(90,110,90,.3)" style="stroke-width:' + f(1 * u) + '"/>';
      });
      g += '<ellipse cx="' + X(dx + d * 13.5 * k) + '" cy="' + Y(dy - 3 * k) + '" rx="' + f(5.4 * k * u) + '" ry="' + f(4.6 * k * u) + '" fill="#2e3d4a"/>' +
        '<circle cx="' + X(dx + d * 15 * k) + '" cy="' + Y(dy - 4.4 * k) + '" r="' + f(1.3 * k * u) + '" fill="#fff"/>';
      return g;
    };
    s += sheep(-24, -18, .82, false) + sheep(25, -22, .72, true) + sheep(-27, 20, .76, true) + sheep(27, 18, .86, false);
  } else if (tile.resource === 'clay') {
    // agyaggödör koncentrikus teraszokkal
    [[40,27,'#a34a24'],[34,22,'#b8552a'],[28,17.5,'#c96434'],[21,13,'#d97a42'],[14,8.5,'#8f3d1e']].forEach((e) => {
      s += '<ellipse cx="' + X(0) + '" cy="' + Y(2) + '" rx="' + f(e[0] * u) + '" ry="' + f(e[1] * u) + '" fill="' + e[2] + '" stroke="rgba(255,220,190,.45)" style="stroke-width:' + f(1.4 * u) + '"/>';
    });
    for (let i = 0; i < 10; i += 1) {
      const a = i / 10 * Math.PI * 2;
      const dx = Math.cos(a) * 35; const dy = 2 + Math.sin(a) * 23;
      s += '<rect x="' + X(dx - 5) + '" y="' + Y(dy - 3) + '" width="' + f(10 * u) + '" height="' + f(6 * u) + '" rx="' + f(1.6 * u) + '" fill="' + (i % 2 ? '#cf5c30' : '#b84a26') + '" stroke="rgba(255,240,220,.7)" style="stroke-width:' + f(1.1 * u) + '" transform="rotate(' + f(a * 28) + ' ' + X(dx) + ' ' + Y(dy) + ')"/>';
    }
    s += '<g stroke="#5b3a1e" style="stroke-width:' + f(2.6 * u) + '" stroke-linecap="round"><line x1="' + X(-30) + '" y1="' + Y(-24) + '" x2="' + X(-18) + '" y2="' + Y(-12) + '"/></g>' +
      '<path d="M' + X(-36) + ' ' + Y(-27) + ' Q' + X(-27) + ' ' + Y(-33) + ' ' + X(-19) + ' ' + Y(-28) + '" fill="none" stroke="#3d4a56" style="stroke-width:' + f(3.2 * u) + '" stroke-linecap="round"/>';
  } else if (tile.resource === 'ore') {
    const peak = (dx, base, w, h, left, right) => shadow(dx + 3, base + 1, w * .85, 3, .3) +
      '<polygon points="' + X(dx - w) + ',' + Y(base) + ' ' + X(dx) + ',' + Y(base - h) + ' ' + X(dx) + ',' + Y(base) + '" fill="' + left + '" stroke="rgba(255,255,255,.45)" style="stroke-width:' + f(1.2 * u) + '" stroke-linejoin="round"/>' +
      '<polygon points="' + X(dx) + ',' + Y(base - h) + ' ' + X(dx + w) + ',' + Y(base) + ' ' + X(dx) + ',' + Y(base) + '" fill="' + right + '" stroke="rgba(255,255,255,.45)" style="stroke-width:' + f(1.2 * u) + '" stroke-linejoin="round"/>' +
      '<polygon points="' + X(dx - w * .34) + ',' + Y(base - h * .68) + ' ' + X(dx) + ',' + Y(base - h) + ' ' + X(dx + w * .34) + ',' + Y(base - h * .68) + ' ' + X(dx + w * .13) + ',' + Y(base - h * .55) + ' ' + X(dx) + ',' + Y(base - h * .67) + ' ' + X(dx - w * .13) + ',' + Y(base - h * .55) + '" fill="#ffffff"/>';
    s += peak(-24, -6, 20, 34, '#46586b', '#64788e') + peak(2, -10, 25, 46, '#3d5066', '#71869c') + peak(27, -4, 18, 30, '#52687e', '#8299ae');
    [[-30,22,9],[-14,29,7],[16,29,8],[31,20,7],[0,34,6]].forEach((r) => {
      s += '<polygon points="' + X(r[0] - r[2]) + ',' + Y(r[1]) + ' ' + X(r[0] - r[2] * .3) + ',' + Y(r[1] - r[2] * .8) + ' ' + X(r[0] + r[2] * .5) + ',' + Y(r[1] - r[2] * .55) + ' ' + X(r[0] + r[2]) + ',' + Y(r[1]) + '" fill="#5d7186" stroke="rgba(255,255,255,.4)" style="stroke-width:' + f(1 * u) + '" stroke-linejoin="round"/>';
    });
    s += '<polygon points="' + X(30) + ',' + Y(8) + ' ' + X(35) + ',' + Y(-4) + ' ' + X(39) + ',' + Y(8) + ' ' + X(34.5) + ',' + Y(13) + '" fill="#67e8f9" stroke="#ffffff" style="stroke-width:' + f(1.2 * u) + '" stroke-linejoin="round"/>';
  } else {
    s += '<circle cx="' + X(-26) + '" cy="' + Y(-27) + '" r="' + f(8 * u) + '" fill="#f7b733" stroke="rgba(255,255,255,.75)" style="stroke-width:' + f(1.5 * u) + '"/>' +
      '<path d="M' + X(-42) + ' ' + Y(14) + ' Q' + X(-18) + ' ' + Y(-2) + ' ' + X(6) + ' ' + Y(10) + ' T' + X(42) + ' ' + Y(16) + ' L' + X(42) + ' ' + Y(42) + ' L' + X(-42) + ' ' + Y(42) + ' Z" fill="rgba(214,164,84,.55)"/>' +
      '<path d="M' + X(-42) + ' ' + Y(-8) + ' Q' + X(-14) + ' ' + Y(-20) + ' ' + X(14) + ' ' + Y(-10) + ' T' + X(42) + ' ' + Y(-6) + '" fill="none" stroke="rgba(166,116,44,.6)" style="stroke-width:' + f(2.6 * u) + '" stroke-linecap="round"/>';
    const cactus = (dx, dy, k) => '<g fill="#1e8a4c" stroke="rgba(255,255,255,.6)" style="stroke-width:' + f(1.3 * u) + '">' +
      '<rect x="' + X(dx - 4 * k) + '" y="' + Y(dy - 30 * k) + '" width="' + f(8 * k * u) + '" height="' + f(32 * k * u) + '" rx="' + f(4 * k * u) + '"/>' +
      '<rect x="' + X(dx - 13 * k) + '" y="' + Y(dy - 21 * k) + '" width="' + f(6 * k * u) + '" height="' + f(14 * k * u) + '" rx="' + f(3 * k * u) + '"/>' +
      '<rect x="' + X(dx - 13 * k) + '" y="' + Y(dy - 11 * k) + '" width="' + f(10 * k * u) + '" height="' + f(6 * k * u) + '" rx="' + f(3 * k * u) + '"/>' +
      '<rect x="' + X(dx + 7 * k) + '" y="' + Y(dy - 25 * k) + '" width="' + f(6 * k * u) + '" height="' + f(16 * k * u) + '" rx="' + f(3 * k * u) + '"/>' +
      '<rect x="' + X(dx + 3 * k) + '" y="' + Y(dy - 13 * k) + '" width="' + f(10 * k * u) + '" height="' + f(6 * k * u) + '" rx="' + f(3 * k * u) + '"/></g>' +
      '<circle cx="' + X(dx) + '" cy="' + Y(dy - 32 * k) + '" r="' + f(2.8 * k * u) + '" fill="#fb7185"/>';
    s += cactus(26, 22, 1) + cactus(-30, 26, .72);
  }
  return s;
}

function buildingSvg(x, y, color, type, u, ghost) {
  // Nagy, lapos prémium ikon: krém fal, játékosszínű tető, fehér körvonal.
  const dark = darken(color, 0.62);
  const op = ghost ? ' opacity="0.9"' : '';
  const outline = ' stroke="#ffffff" style="stroke-width:' + f(2.4 * u) + '" stroke-linejoin="round"';
  if (type === 'city') {
    return '<g class="building"' + op + '>' +
      '<ellipse cx="' + f(x) + '" cy="' + f(y + 13 * u) + '" rx="' + f(24 * u) + '" ry="' + f(5.5 * u) +
      '" fill="rgba(10,25,35,.42)"/>' +
      // oldaltornyok
      '<rect x="' + f(x - 21 * u) + '" y="' + f(y - 16 * u) + '" width="' + f(13 * u) + '" height="' + f(28 * u) +
      '" rx="' + f(2 * u) + '" fill="#f3e7cf"' + outline + '/>' +
      '<rect x="' + f(x + 8 * u) + '" y="' + f(y - 16 * u) + '" width="' + f(13 * u) + '" height="' + f(28 * u) +
      '" rx="' + f(2 * u) + '" fill="#e9d9ba"' + outline + '/>' +
      '<polygon points="' + f(x - 23.5 * u) + ',' + f(y - 15 * u) + ' ' + f(x - 14.5 * u) + ',' + f(y - 27 * u) + ' ' +
      f(x - 5.5 * u) + ',' + f(y - 15 * u) + '" fill="' + dark + '"' + outline + '/>' +
      '<polygon points="' + f(x + 5.5 * u) + ',' + f(y - 15 * u) + ' ' + f(x + 14.5 * u) + ',' + f(y - 27 * u) + ' ' +
      f(x + 23.5 * u) + ',' + f(y - 15 * u) + '" fill="' + dark + '"' + outline + '/>' +
      // középső torony
      '<rect x="' + f(x - 10 * u) + '" y="' + f(y - 26 * u) + '" width="' + f(20 * u) + '" height="' + f(38 * u) +
      '" rx="' + f(2.5 * u) + '" fill="#fdf6e3"' + outline + '/>' +
      '<polygon points="' + f(x - 13 * u) + ',' + f(y - 25 * u) + ' ' + f(x) + ',' + f(y - 42 * u) + ' ' +
      f(x + 13 * u) + ',' + f(y - 25 * u) + '" fill="' + color + '"' + outline + '/>' +
      '<line x1="' + f(x) + '" y1="' + f(y - 42 * u) + '" x2="' + f(x) + '" y2="' + f(y - 53 * u) +
      '" stroke="#ffffff" style="stroke-width:' + f(2 * u) + '" stroke-linecap="round"/>' +
      '<polygon points="' + f(x) + ',' + f(y - 53 * u) + ' ' + f(x + 12 * u) + ',' + f(y - 49.5 * u) + ' ' +
      f(x) + ',' + f(y - 46 * u) + '" fill="' + color + '"' + outline + '/>' +
      // ablakok és kapu
      '<g fill="#f7b733" stroke="rgba(120,70,10,.55)" style="stroke-width:' + f(1 * u) + '">' +
      '<rect x="' + f(x - 3.4 * u) + '" y="' + f(y - 20 * u) + '" width="' + f(6.8 * u) + '" height="' + f(9 * u) +
      '" rx="' + f(3.2 * u) + '"/>' +
      '<rect x="' + f(x - 17.5 * u) + '" y="' + f(y - 9 * u) + '" width="' + f(6 * u) + '" height="' + f(7 * u) +
      '" rx="' + f(2.8 * u) + '"/>' +
      '<rect x="' + f(x + 11.5 * u) + '" y="' + f(y - 9 * u) + '" width="' + f(6 * u) + '" height="' + f(7 * u) +
      '" rx="' + f(2.8 * u) + '"/></g>' +
      '<path d="M' + f(x - 4.6 * u) + ' ' + f(y + 12 * u) + ' v' + f(-10 * u) + ' a' + f(4.6 * u) + ' ' + f(4.6 * u) +
      ' 0 0 1 ' + f(9.2 * u) + ' 0 v' + f(10 * u) + ' z" fill="' + dark + '"/>' +
      '</g>';
  }
  // kastélyszerű toronyház játékosszínű kúptetővel
  return '<g class="building"' + op + '>' +
    '<ellipse cx="' + f(x) + '" cy="' + f(y + 13 * u) + '" rx="' + f(18 * u) + '" ry="' + f(5 * u) + '" fill="rgba(10,25,35,.42)"/>' +
    '<polygon points="' + f(x - 14 * u) + ',' + f(y + 12 * u) + ' ' + f(x - 11 * u) + ',' + f(y - 12 * u) + ' ' + f(x + 11 * u) + ',' + f(y - 12 * u) + ' ' + f(x + 14 * u) + ',' + f(y + 12 * u) + '" fill="#f6ead2"' + outline + '/>' +
    '<polygon points="' + f(x + 2 * u) + ',' + f(y - 12 * u) + ' ' + f(x + 11 * u) + ',' + f(y - 12 * u) + ' ' + f(x + 14 * u) + ',' + f(y + 12 * u) + ' ' + f(x + 5 * u) + ',' + f(y + 12 * u) + '" fill="rgba(120,90,50,.18)"/>' +
    '<rect x="' + f(x - 13 * u) + '" y="' + f(y - 17 * u) + '" width="' + f(26 * u) + '" height="' + f(7 * u) + '" rx="' + f(2 * u) + '" fill="#e9d9ba"' + outline + '/>' +
    '<polygon points="' + f(x - 16 * u) + ',' + f(y - 16 * u) + ' ' + f(x) + ',' + f(y - 38 * u) + ' ' + f(x + 16 * u) + ',' + f(y - 16 * u) + '" fill="' + color + '"' + outline + '/>' +
    '<polygon points="' + f(x) + ',' + f(y - 38 * u) + ' ' + f(x + 16 * u) + ',' + f(y - 16 * u) + ' ' + f(x + 3 * u) + ',' + f(y - 16 * u) + '" fill="rgba(0,0,0,.18)"/>' +
    '<line x1="' + f(x) + '" y1="' + f(y - 38 * u) + '" x2="' + f(x) + '" y2="' + f(y - 47 * u) + '" stroke="#ffffff" style="stroke-width:' + f(1.8 * u) + '" stroke-linecap="round"/>' +
    '<polygon points="' + f(x) + ',' + f(y - 47 * u) + ' ' + f(x + 10 * u) + ',' + f(y - 44 * u) + ' ' + f(x) + ',' + f(y - 41 * u) + '" fill="' + color + '"' + outline + '/>' +
    '<rect x="' + f(x - 3.2 * u) + '" y="' + f(y - 8 * u) + '" width="' + f(6.4 * u) + '" height="' + f(8.5 * u) + '" rx="' + f(3 * u) + '" fill="#f7b733" stroke="rgba(120,70,10,.55)" style="stroke-width:' + f(1 * u) + '"/>' +
    '<path d="M' + f(x - 4.4 * u) + ' ' + f(y + 12 * u) + ' v' + f(-9 * u) + ' a' + f(4.4 * u) + ' ' + f(4.4 * u) + ' 0 0 1 ' + f(8.8 * u) + ' 0 v' + f(9 * u) + ' z" fill="' + dark + '"/>' +
    '</g>';
}

function robberSvg(x, y, u) {
  return '<g class="robber-pawn">' +
    '<ellipse cx="' + f(x + 2 * u) + '" cy="' + f(y + 15 * u) + '" rx="' + f(13 * u) + '" ry="' + f(4 * u) + '" fill="rgba(2,12,20,.45)"/>' +
    // köpeny
    '<path d="M' + f(x - 10 * u) + ' ' + f(y + 15 * u) + ' q' + f(1 * u) + ' ' + f(-19 * u) + ' ' + f(10 * u) + ' ' + f(-21 * u) +
    ' q' + f(9 * u) + ' ' + f(2 * u) + ' ' + f(10 * u) + ' ' + f(21 * u) + ' q' + f(-10 * u) + ' ' + f(3 * u) + ' ' + f(-20 * u) + ' 0 z" ' +
    'fill="#172033" stroke="#f8fafc" style="stroke-width:' + f(1.7 * u) + '" stroke-linejoin="round"/>' +
    '<path d="M' + f(x) + ' ' + f(y - 6 * u) + ' q' + f(6 * u) + ' ' + f(8 * u) + ' ' + f(7 * u) + ' ' + f(20 * u) +
    ' l' + f(-7 * u) + ' ' + f(1 * u) + ' z" fill="#26344d"/>' +
    // csuklya és maszk
    '<path d="M' + f(x - 9 * u) + ' ' + f(y - 7 * u) + ' q' + f(1 * u) + ' ' + f(-13 * u) + ' ' + f(9 * u) + ' ' + f(-14 * u) +
    ' q' + f(8 * u) + ' ' + f(1 * u) + ' ' + f(9 * u) + ' ' + f(14 * u) + ' q' + f(-9 * u) + ' ' + f(4 * u) + ' ' + f(-18 * u) + ' 0 z" ' +
    'fill="#101827" stroke="#f8fafc" style="stroke-width:' + f(1.6 * u) + '" stroke-linejoin="round"/>' +
    '<ellipse cx="' + f(x) + '" cy="' + f(y - 9 * u) + '" rx="' + f(6.4 * u) + '" ry="' + f(7 * u) + '" fill="#d8b48f"/>' +
    '<rect x="' + f(x - 6.6 * u) + '" y="' + f(y - 12.5 * u) + '" width="' + f(13.2 * u) + '" height="' + f(5.2 * u) +
    '" rx="' + f(2.6 * u) + '" fill="#0b1220"/>' +
    '<circle cx="' + f(x - 2.8 * u) + '" cy="' + f(y - 9.8 * u) + '" r="' + f(1.25 * u) + '" fill="#fbbf24"/>' +
    '<circle cx="' + f(x + 2.8 * u) + '" cy="' + f(y - 9.8 * u) + '" r="' + f(1.25 * u) + '" fill="#fbbf24"/>' +
    // zsák
    '<path d="M' + f(x + 8 * u) + ' ' + f(y + 1 * u) + ' q' + f(8 * u) + ' ' + f(2 * u) + ' ' + f(6 * u) + ' ' + f(10 * u) +
    ' q' + f(-7 * u) + ' ' + f(4 * u) + ' ' + f(-12 * u) + ' 0 q' + f(-2 * u) + ' ' + f(-8 * u) + ' ' + f(6 * u) + ' ' + f(-10 * u) + ' z" ' +
    'fill="#8a5a2b" stroke="#5b3418" style="stroke-width:' + f(1.2 * u) + '" stroke-linejoin="round"/>' +
    '<circle cx="' + f(x + 8 * u) + '" cy="' + f(y + 7 * u) + '" r="' + f(2.4 * u) + '" fill="#fbbf24"/>' +
    '</g>';
}

function renderBoard() {
  const svg = $('boardSvg');
  const b = board();
  if (window.Board3D && Board3D.ready && b.tiles.length && b.vertices.length) {
    const producing = ((state.dice && state.dice.producingTileIds) || []).map(String);
    let legalVertices = [];
    let legalEdges = [];
    let ghostType = 'house';
    if (!actionInFlight && isMyTurn()) {
      if (state.phase === 'setup') {
        if (setupStep() === 'house') legalVertices = legalHouseVertices();
        else legalEdges = legalRoadEdges();
      } else if ((state.phase === 'main' || state.phase === 'roll') && buildMode) {
        if (buildMode === 'road') legalEdges = legalRoadEdges();
        else if (state.phase === 'main') { legalVertices = legalForMode(buildMode); ghostType = buildMode === 'city' ? 'city' : 'house'; }
      }
    }
    const colors = {};
    players().forEach((pl) => { colors[pl.id] = playerColor(pl); });
    Board3D.update({
      tiles: b.tiles, vertices: b.vertices, edges: b.edges, ports: b.ports || [],
      buildings: state.buildings || [], roads: state.roads || [],
      robberTileId: state.robberTileId,
      legalVertices, legalEdges, ghostType,
      myColor: playerColor(viewer()), colors, producing,
      robberTargets: state.phase === 'robber' && isMyTurn() && !actionInFlight,
    });
    return;
  }
  if (!b.tiles.length || !b.vertices.length) {
    svg.setAttribute('viewBox', '0 0 100 60');
    svg.innerHTML = '<text x="50" y="32" text-anchor="middle" fill="#9fc3d4" font-size="7">A tábla betöltése…</text>';
    return;
  }
  const projectedVertices = b.vertices.map((v) => Object.assign({}, v, projectPoint(v)));
  const projectedTiles = b.tiles.map((t) => Object.assign({}, t, projectPoint(t)));
  const radii = b.tiles.map(tileRadius).sort((x, y) => x - y);
  const R = radii[Math.floor(radii.length / 2)] || 1;
  const u = R / 50;
  const xs = projectedVertices.map((v) => v.x).concat(projectedTiles.map((t) => t.x));
  const ys = projectedVertices.map((v) => v.y).concat(projectedTiles.map((t) => t.y));
  const padX = R * 0.78;
  const padTop = R * 0.88;
  const padBottom = R * 0.92;
  const minX = Math.min.apply(null, xs) - padX;
  const minY = Math.min.apply(null, ys) - padTop;
  const w = Math.max.apply(null, xs) - Math.min.apply(null, xs) + padX * 2;
  const h = Math.max.apply(null, ys) - Math.min.apply(null, ys) + padTop + padBottom;
  boardViewBox = { minX, minY, w, h };
  svg.setAttribute('viewBox', f(minX) + ' ' + f(minY) + ' ' + f(w) + ' ' + f(h));
  svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');

  const producing = new Set(((state.dice && state.dice.producingTileIds) || []).map(String));
  const robberPhaseMine = state.phase === 'robber' && isMyTurn() && !actionInFlight;
  let legalVertices = [];
  let legalEdges = [];
  let ghostType = 'house';
  if (!actionInFlight && isMyTurn()) {
    if (state.phase === 'setup') {
      if (setupStep() === 'house') legalVertices = legalHouseVertices();
      else legalEdges = legalRoadEdges();
    } else if ((state.phase === 'main' || state.phase === 'roll') && buildMode) {
      if (buildMode === 'road') legalEdges = legalRoadEdges();
      else if (state.phase === 'main') { legalVertices = legalForMode(buildMode); ghostType = buildMode === 'city' ? 'city' : 'house'; }
    }
  }
  const myColor = playerColor(viewer());
  const tileGeom = new Map();
  b.tiles.forEach((tile) => {
    const center = projectPoint(tile);
    const verts = tileVertices(tile);
    tileGeom.set(String(tile.id), { tile, center, verts });
  });
  const points = (verts, dx, dy, scale, center) => verts.map((v) => {
    const c = center || { x: 0, y: 0 };
    const x = c.x + (v.x - c.x) * (scale || 1) + (dx || 0);
    const y = c.y + (v.y - c.y) * (scale || 1) + (dy || 0);
    return f(x) + ',' + f(y);
  }).join(' ');

  let s = '<defs>' +
    '<radialGradient id="seaGrad" cx="50%" cy="38%" r="78%">' +
    '<stop offset="0%" stop-color="#2ec5dd"/><stop offset="42%" stop-color="#12a3c4"/>' +
    '<stop offset="74%" stop-color="#0878a8"/><stop offset="100%" stop-color="#04567f"/>' +
    '</radialGradient>' +
    '<radialGradient id="seaGlow" cx="50%" cy="50%" r="50%">' +
    '<stop offset="0%" stop-color="rgba(165,243,252,.22)"/><stop offset="62%" stop-color="rgba(94,234,212,.08)"/>' +
    '<stop offset="100%" stop-color="rgba(45,212,191,0)"/></radialGradient>' +
    '<linearGradient id="cliffGrad" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#a07a52"/><stop offset="42%" stop-color="#77563a"/><stop offset="100%" stop-color="#4a382a"/></linearGradient>' +
    '<linearGradient id="sandGrad" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#f4dc9f"/><stop offset="100%" stop-color="#d9b96f"/></linearGradient>' +
    '<radialGradient id="badgeGrad" cx="38%" cy="30%" r="78%">' +
    '<stop offset="0%" stop-color="#fffdf2"/><stop offset="62%" stop-color="#fff0c2"/><stop offset="100%" stop-color="#e8c47c"/></radialGradient>' +
    '<radialGradient id="grad-wood" cx="42%" cy="28%" r="82%"><stop offset="0%" stop-color="#4c9a5f"/><stop offset="58%" stop-color="#2e7d46"/><stop offset="100%" stop-color="#1c5c33"/></radialGradient>' +
    '<radialGradient id="grad-clay" cx="42%" cy="25%" r="84%"><stop offset="0%" stop-color="#e08a52"/><stop offset="58%" stop-color="#c65a2e"/><stop offset="100%" stop-color="#93401f"/></radialGradient>' +
    '<radialGradient id="grad-grain" cx="42%" cy="25%" r="84%"><stop offset="0%" stop-color="#f4d35e"/><stop offset="58%" stop-color="#e3b83a"/><stop offset="100%" stop-color="#b98a1e"/></radialGradient>' +
    '<radialGradient id="grad-wool" cx="42%" cy="25%" r="84%"><stop offset="0%" stop-color="#b5d97e"/><stop offset="58%" stop-color="#8fbf57"/><stop offset="100%" stop-color="#63963e"/></radialGradient>' +
    '<radialGradient id="grad-ore" cx="42%" cy="22%" r="86%"><stop offset="0%" stop-color="#a7b8c9"/><stop offset="58%" stop-color="#7d93ab"/><stop offset="100%" stop-color="#4e6379"/></radialGradient>' +
    '<radialGradient id="grad-desert" cx="42%" cy="25%" r="84%"><stop offset="0%" stop-color="#f7e3ac"/><stop offset="58%" stop-color="#ecd08a"/><stop offset="100%" stop-color="#c9a45c"/></radialGradient>';
  b.tiles.forEach((tile) => {
    const geom = tileGeom.get(String(tile.id));
    s += '<clipPath id="clip-' + escapeHtml(tile.id) + '"><polygon points="' + points(geom.verts, 0, 0, 0.955, geom.center) + '"/></clipPath>';
  });
  s += '</defs><g id="boardWorld">';

  // tenger, mélység és fény
  s += '<rect x="' + f(minX - w * 0.35) + '" y="' + f(minY - h * 0.35) + '" width="' + f(w * 1.7) +
    '" height="' + f(h * 1.7) + '" fill="url(#seaGrad)"/>' +
    '<ellipse cx="' + f(minX + w / 2) + '" cy="' + f(minY + h * 0.52) + '" rx="' + f(w * 0.48) + '" ry="' + f(h * 0.43) +
    '" fill="url(#seaGlow)"/>';
  const seaRnd = seededRandom('sea:' + state.code);
  for (let i = 0; i < 30; i += 1) {
    const x = minX - w * 0.18 + seaRnd() * w * 1.36;
    const y = minY - h * 0.14 + seaRnd() * h * 1.28;
    const len = (7 + seaRnd() * 15) * u;
    const alpha = 0.14 + seaRnd() * 0.20;
    s += '<path d="M' + f(x) + ' ' + f(y) + ' q' + f(len / 4) + ' ' + f(-3 * u) + ' ' + f(len / 2) + ' 0 t' + f(len / 2) +
      ' 0" fill="none" stroke="rgba(165,243,252,' + f(alpha) + ')" style="stroke-width:' + f(1.45 * u) +
      '" stroke-linecap="round"/>';
    if (i % 9 === 0) {
      s += '<circle cx="' + f(x + len * 0.72) + '" cy="' + f(y - 4 * u) + '" r="' + f(1.15 * u) + '" fill="rgba(224,242,254,.55)"/>';
    }
  }

  const sortedTiles = b.tiles.slice().sort((a, b2) => a.y - b2.y || a.x - b2.x);
  // sziget: egyetlen lágy árnyék + krém partvonal, semmi több
  sortedTiles.forEach((tile) => {
    const geom = tileGeom.get(String(tile.id));
    s += '<polygon points="' + points(geom.verts, 2 * u, 17 * u, 1.13, geom.center) +
      '" fill="rgba(3,32,44,.38)" stroke-linejoin="round"/>';
  });
  sortedTiles.forEach((tile) => {
    const geom = tileGeom.get(String(tile.id));
    s += '<polygon points="' + points(geom.verts, 0, 10 * u, 1.085, geom.center) +
      '" fill="url(#sandGrad)" stroke="rgba(255,255,255,.95)" style="stroke-width:' + f(2 * u) + '" stroke-linejoin="round"/>';
  });

  // mezők, északról délre a térhatásért
  sortedTiles.forEach((tile) => {
    const geom = tileGeom.get(String(tile.id));
    const center = geom.center;
    const verts = geom.verts;
    const pts = points(verts);
    const innerPts = points(verts, 0, 0, 0.925, center);
    const isProducing = producing.has(String(tile.id));
    const isRobberHere = sameId(state.robberTileId, tile.id);
    const clickable = robberPhaseMine && !isRobberHere;
    const resKey = RESOURCES[tile.resource] ? tile.resource : 'desert';
    const res = RESOURCES[resKey];
    s += '<g class="tile' + (isProducing ? ' tile-producing' : '') +
      (clickable ? ' tile-clickable tile-robber-target' : '') +
      '" data-kind="tile" data-id="' + escapeHtml(tile.id) + '"' +
      (clickable ? ' tabindex="0" role="button" aria-label="Rabló ide: ' + escapeHtml(res.name) + ' mező"' : '') + '>' +
      '<title>' + escapeHtml(res.icon + ' ' + res.name + (tile.number ? ' · ' + tile.number : '') +
        (isRobberHere ? ' · itt áll a rabló' : '') + (isProducing ? ' · most termelt' : '')) + '</title>' +
      '<polygon points="' + points(verts, 0, 8 * u, 1, center) + '" fill="' + ({wood:'#17452a',clay:'#7c3517',grain:'#8a6414',wool:'#4c742f',ore:'#3d5066',desert:'#a37f3e'})[resKey] + '" stroke-linejoin="round"/>' +
      '<polygon class="tile-hex" points="' + pts + '" fill="url(#grad-' + resKey + ')" style="stroke-width:' + f(3.4 * u) + '"/>' +
      '<g clip-path="url(#clip-' + escapeHtml(tile.id) + ')">' +
      '<ellipse cx="' + f(center.x) + '" cy="' + f(center.y - 26 * u) + '" rx="' + f(38 * u) + '" ry="' + f(16 * u) +
      '" fill="rgba(255,255,255,.14)"/>' + tileDecor(tile, u) +
      '</g>' +
      '<polygon class="tile-frame" points="' + innerPts + '" style="stroke-width:' + f(1.1 * u) + '"/>';
    if (tile.number) {
      const hot = tile.number === 6 || tile.number === 8;
      const pips = 6 - Math.abs(7 - tile.number);
      s += '<g class="number-badge' + (hot ? ' hot' : '') + '">' +
        '<ellipse cx="' + f(center.x + 1.5 * u) + '" cy="' + f(center.y + 15 * u) + '" rx="' + f(15 * u) + '" ry="' + f(4.4 * u) +
        '" fill="rgba(30,18,6,.34)"/>' +
        '<circle class="badge-face" cx="' + f(center.x) + '" cy="' + f(center.y) + '" r="' + f(16.5 * u) +
        '" fill="url(#badgeGrad)" stroke="#7a4a12" style="stroke-width:' + f(2.2 * u) + '"/>' +
        '<circle class="badge-inner" cx="' + f(center.x) + '" cy="' + f(center.y) + '" r="' + f(13.6 * u) +
        '" fill="none" stroke="rgba(146,64,14,.38)" style="stroke-width:' + f(1 * u) + '"/>' +
        '<text x="' + f(center.x) + '" y="' + f(center.y - 3.4 * u) + '" font-size="' + f(19 * u) + '">' + escapeHtml(tile.number) + '</text>';
      const spread = 4.55 * u;
      for (let i = 0; i < pips; i += 1) {
        const px = center.x + (i - (pips - 1) / 2) * spread;
        s += '<circle class="pip" cx="' + f(px) + '" cy="' + f(center.y + 8.6 * u) + '" r="' + f(1.8 * u) +
          '" stroke="none" style="stroke:none"/>';
      }
      s += '</g>';
    }
    s += '</g>';
  });

  // kikötők a parton
  (b.ports || []).forEach((port) => {
    const e = edgeById(port.edgeId);
    if (!e) return;
    const a = projectedVertexById(e.vertexIds[0]);
    const c = projectedVertexById(e.vertexIds[1]);
    if (!a || !c) return;
    const mx = (a.x + c.x) / 2;
    const my = (a.y + c.y) / 2;
    const len = Math.hypot(mx, my) || 1;
    const px = mx + (mx / len) * 30 * u;
    const py = my + (my / len) * 30 * u;
    const label = port.ratio + ':1' + (port.resource ? ' ' + RESOURCES[port.resource].icon : '');
    s += '<g class="port-marker"><title>' + escapeHtml(port.resource
      ? RESOURCES[port.resource].name + ' kikötő 2:1' : 'Általános kikötő 3:1') + '</title>' +
      '<line x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(px) + '" y2="' + f(py) +
      '" stroke="#8a5a2b" style="stroke-width:' + f(3 * u) + '" stroke-dasharray="' + f(4 * u) + ' ' + f(3 * u) + '"/>' +
      '<line x1="' + f(c.x) + '" y1="' + f(c.y) + '" x2="' + f(px) + '" y2="' + f(py) +
      '" stroke="#8a5a2b" style="stroke-width:' + f(3 * u) + '" stroke-dasharray="' + f(4 * u) + ' ' + f(3 * u) + '"/>' +
      '<circle cx="' + f(px) + '" cy="' + f(py) + '" r="' + f(17 * u) +
      '" fill="#fff8e6" stroke="#8a5a2b" style="stroke-width:' + f(2.4 * u) + '"/>' +
      '<text x="' + f(px) + '" y="' + f(py + 4.5 * u) + '" text-anchor="middle" font-size="' + f(12.5 * u) +
      '" font-weight="800" fill="#5b3a12">' + escapeHtml(label) + '</text></g>';
  });

  // legális út-helyek
  legalEdges.forEach((eid) => {
    const e = edgeById(eid);
    if (!e) return;
    const a = projectedVertexById(e.vertexIds[0]);
    const c = projectedVertexById(e.vertexIds[1]);
    if (!a || !c) return;
    s += '<g class="legal-road" data-kind="edge" data-id="' + escapeHtml(e.id) +
      '" tabindex="0" role="button" aria-label="Út építése ide">' +
      '<title>Ide építhetsz utat</title>' +
      '<line x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" stroke="transparent" style="stroke-width:' + f(27 * u) + '" stroke-linecap="round"/>' +
      '<line x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" stroke="#ffffff" style="stroke-width:' + f(14.5 * u) + '" stroke-linecap="round" pointer-events="none"/>' +
      '<line class="glow-line" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" style="stroke-width:' + f(9.5 * u) + '"/>' +
      '<circle cx="' + f(a.x) + '" cy="' + f(a.y) + '" r="' + f(5 * u) + '" fill="#fff7d6" stroke="#b97e10" style="stroke-width:' + f(1.8 * u) + '" pointer-events="none"/>' +
      '<circle cx="' + f(c.x) + '" cy="' + f(c.y) + '" r="' + f(5 * u) + '" fill="#fff7d6" stroke="#b97e10" style="stroke-width:' + f(1.8 * u) + '" pointer-events="none"/>' +
      '</g>';
  });

  // megépített, térhatású utak
  (state.roads || []).forEach((r) => {
    const e = edgeById(r.edgeId);
    if (!e) return;
    const a = projectedVertexById(e.vertexIds[0]);
    const c = projectedVertexById(e.vertexIds[1]);
    if (!a || !c) return;
    const color = playerColor(playerById(r.playerId));
    s += '<g class="road-piece">' +
      '<line x1="' + f(a.x + 1.5 * u) + '" y1="' + f(a.y + 3.2 * u) + '" x2="' + f(c.x + 1.5 * u) + '" y2="' + f(c.y + 3.2 * u) +
      '" stroke="rgba(15,30,40,.45)" style="stroke-width:' + f(16 * u) + '" stroke-linecap="round"/>' +
      '<line class="road-casing" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" style="stroke-width:' + f(13 * u) + '"/>' +
      '<line class="road-line" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" stroke="' + color + '" style="stroke-width:' + f(9.5 * u) + '"/>' +
      '<line class="road-highlight" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" style="stroke-width:' + f(2.2 * u) + ';stroke-dasharray:' + f(4.5 * u) + ' ' + f(5.5 * u) + '"/>' +
      '</g>';
  });

  // épületek déli sorrendben
  (state.buildings || []).slice().sort((a, b2) => {
    const va = vertexById(a.vertexId);
    const vb = vertexById(b2.vertexId);
    return ((va && va.y) || 0) - ((vb && vb.y) || 0);
  }).forEach((bd) => {
    const v = projectedVertexById(bd.vertexId);
    if (!v) return;
    const owner = playerById(bd.playerId);
    s += '<g><title>' + escapeHtml((bd.type === 'city' ? '🏰 Város' : '🏠 Ház') + ' – ' + (owner ? owner.name : '')) + '</title>' +
      buildingSvg(v.x, v.y, playerColor(owner), bd.type, u, false) + '</g>';
  });

  // legális ház/város helyek
  legalVertices.forEach((vid) => {
    const v = projectedVertexById(vid);
    if (!v) return;
    s += '<g class="legal-vertex" data-kind="vertex" data-id="' + escapeHtml(v.id) +
      '" tabindex="0" role="button" aria-label="' +
      (ghostType === 'city' ? 'Város fejlesztése itt' : 'Ház építése ide') + '">' +
      '<title>' + (ghostType === 'city' ? 'Ezt a házat fejlesztheted várossá' : 'Ide építhetsz házat') + '</title>' +
      '<circle cx="' + f(v.x) + '" cy="' + f(v.y) + '" r="' + f(23 * u) + '" fill="transparent"/>' +
      '<circle class="legal-dot-halo" cx="' + f(v.x) + '" cy="' + f(v.y) + '" r="' + f(7.5 * u) + '"/>' +
      '<circle class="ghost-ring" cx="' + f(v.x) + '" cy="' + f(v.y) + '" r="' + f(6.8 * u) +
      '" style="stroke-width:' + f(2 * u) + '"/>' +
      '<circle class="legal-dot" cx="' + f(v.x) + '" cy="' + f(v.y) + '" r="' + f(3 * u) + '"/>' +
      '<g class="ghost" transform="translate(' + f(v.x) + ' ' + f(v.y) + ') scale(0.92) translate(' + f(-v.x) + ' ' + f(-v.y) + ')">' +
      buildingSvg(v.x, v.y, myColor, ghostType, u, true) + '</g>' +
      '</g>';
  });

  const robberTile = tileById(state.robberTileId);
  if (robberTile) {
    const center = projectPoint(robberTile);
    s += robberSvg(center.x + 26 * u, center.y - 14 * u, u * 1.15);
  }

  s += '</g>';
  svg.innerHTML = s;
  applyBoardCamera();
}

/* ================= nézetek ================= */
function showView(next) {
  view = next;
  $('homeView').hidden = next !== 'home';
  $('lobbyView').hidden = next !== 'lobby';
  $('gameView').hidden = next !== 'game';
  $('homeTopBtn').hidden = next === 'home';
}
function render() {
  if (!state || state.phase !== 'finished') $('winnerModal').hidden = true;
  if (!state || state.phase !== 'robber') $('victimModal').hidden = true;
  if (view === 'home' || !state) { renderHome(); showView('home'); return; }
  if (state.phase === 'lobby') { renderLobby(); showView('lobby'); return; }
  renderGame();
  showView('game');
}
function renderHome() {
  const card = $('resumeCard');
  if (session && session.code) {
    card.hidden = false;
    const phaseText = session.phase && PHASE_LABEL[session.phase]
      ? ' · ' + PHASE_LABEL[session.phase].replace(/^\S+\s/, '') : '';
    $('resumeText').textContent =
      'Szobakód: ' + session.code + (session.name ? ' · ' + session.name + ' néven' : '') + phaseText +
      '. Folytathatod ugyanonnan, ahol abbahagytad.';
  } else {
    card.hidden = true;
  }
  const busy = busyHome;
  $('soloBtn').disabled = busy;
  $('createBtn').disabled = busy;
  $('joinBtn').disabled = busy;
  $('resumeBtn').disabled = busy;
}

function playerTags(p) {
  let tags = '';
  if (state && sameId(p.id, state.hostId)) tags += '<span class="tag host">👑 gazda</span>';
  if (p.isBot) tags += '<span class="tag bot">🤖 bot</span>';
  if (sameId(p.id, viewerId())) tags += '<span class="tag you">te</span>';
  return tags;
}
function renderLobby() {
  $('lobbyCode').textContent = state.code;
  const list = players();
  $('lobbyCount').textContent = list.length + ' / 4 fő';
  $('lobbyPlayers').innerHTML = list.map((p) => {
    const canRemove = isHost() && !sameId(p.id, viewerId()) && !actionInFlight;
    const btn = canRemove
      ? '<button class="mini-btn" type="button" data-lobby-action="' + (p.isBot ? 'removeBot' : 'kick') +
        '" data-player-id="' + escapeHtml(p.id) + '">' + (p.isBot ? 'Bot eltávolítása' : 'Kirúgás') + '</button>'
      : '';
    return '<li class="lobby-player">' +
      '<span class="player-dot" style="background:' + playerColor(p) + '"></span>' +
      '<span class="pname">' + escapeHtml(p.name) + '</span>' + playerTags(p) +
      '<span class="spacer"></span>' + btn + '</li>';
  }).join('') || '<li class="lobby-player">Még senki sincs a szobában.</li>';

  const host = isHost();
  const addBot = $('addBotBtn');
  const start = $('startBtn');
  addBot.hidden = !host;
  start.hidden = !host;
  addBot.disabled = actionInFlight || list.length >= 4;
  start.disabled = actionInFlight || list.length < 2 || list.length > 4;
  start.textContent = list.length < 2
    ? '🚀 Játék indítása (még kell ' + (2 - list.length) + ' játékos)'
    : '🚀 Játék indítása (' + list.length + ' fő)';
  $('lobbyHint').textContent = host
    ? (list.length >= 4
      ? 'Tele a szoba! Indíthatod a játékot.'
      : 'Te vagy a szoba gazdája: botokat adhatsz hozzá, kirúghatsz játékost, és 2–4 fővel indíthatod a játékot.')
    : 'Várunk a szoba gazdájára (' + playerName(state.hostId) + '), hogy elindítsa a játékot. Közben küldd tovább a kódot a többieknek!';
  $('lobbyLeaveBtn').disabled = actionInFlight;
}

/* ---------- játék nézet ---------- */
function bannerInfo() {
  const me = isMyTurn();
  const who = playerName(turnPlayerId());
  switch (state.phase) {
    case 'setup': {
      const step = setupStep();
      if (me) {
        return {
          cls: '',
          text: step === 'house'
            ? '🏗️ Te jössz! Koppints egy világító kereszteződésre a kezdő házadhoz.'
            : '🛤️ Most tegyél egy utat a házad mellé – koppints egy világító szakaszra.',
        };
      }
      return { cls: 'waiting', text: '⏳ ' + who + ' helyezi el a kezdő ' + (step === 'house' ? 'házát' : 'útját') + '…' };
    }
    case 'roll':
      return me
        ? {
          cls: '',
          text: state.freeRoadsRemaining > 0
            ? '🛣️ Még ' + state.freeRoadsRemaining + ' ingyen utat építhetsz, utána dobj.'
            : '🎲 Te jössz! Dobj a kockákkal (fejlesztési kártyát is kijátszhatsz előtte).',
        }
        : { cls: 'waiting', text: '⏳ ' + who + ' dobásra készül…' };
    case 'discard': {
      const required = (state.legal && state.legal.discardRequired) || 0;
      return required > 0
        ? { cls: 'robber', text: '🗑️ Hetes! ' + required + ' kártyát kell eldobnod.' }
        : { cls: 'robber waiting', text: '🗑️ Hetes! Eldobásra várunk a játékosoktól…' };
    }
    case 'main':
      return me
        ? {
          cls: '',
          text: state.freeRoadsRemaining > 0
            ? '🛣️ Még ' + state.freeRoadsRemaining + ' ingyen utat építhetsz a táblán.'
            : '🔨 A te köröd: építs, kereskedj, majd zárd le a kört.',
        }
        : { cls: 'waiting', text: '⏳ ' + who + ' köre van – épít és kereskedik…' };
    case 'robber':
      return me
        ? { cls: 'robber', text: '🦹 Koppints egy mezőre, ahová a rablót teszed, majd válaszd ki, kitől lopsz.' }
        : { cls: 'robber waiting', text: '🦹 ' + who + ' helyezi át a rablót…' };
    case 'finished': {
      const winner = playerById(state.winnerId);
      return { cls: '', text: '🏆 A játék véget ért' + (winner ? ' – győztes: ' + winner.name : '') + '!' };
    }
    default:
      return { cls: 'waiting', text: PHASE_LABEL[state.phase] || '' };
  }
}
function updateThinking() {
  const banner = $('thinkingBanner');
  if (!state || view !== 'game') { banner.hidden = true; return; }
  let text = null;
  if (state.botThinking && state.botThinking.text) {
    text = state.botThinking.text;
  } else if (state.botThinking && state.botThinking.playerId != null) {
    text = '🤖 ' + playerName(state.botThinking.playerId) + ' gondolkodik…';
  } else if (botPlannedFor) {
    text = botPlannedFor.text || ('🤖 ' + playerName(botPlannedFor.playerId) + ' gondolkodik…');
  }
  banner.hidden = !text;
  if (text) $('thinkingText').textContent = text;
}

const PIP_POS = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[26, 26], [50, 50], [74, 74]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
  6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
};
function renderDie(node, value) {
  const pips = PIP_POS[value] || [];
  node.className = 'die' + (pips.length ? '' : ' empty');
  node.innerHTML = pips.map((p) =>
    '<span class="pip" style="left:' + p[0] + '%;top:' + p[1] + '%"></span>').join('');
  node.setAttribute('aria-label', value ? 'Kocka: ' + value : 'Még nincs dobás');
}
function renderDice() {
  const dice = state.dice;
  renderDie($('dieA'), dice ? dice.a : null);
  renderDie($('dieB'), dice ? dice.b : null);
  const total = $('diceTotal');
  if (dice) {
    total.textContent = dice.total != null ? dice.total : (dice.a + dice.b);
    total.classList.toggle('seven', Number(total.textContent) === 7);
    $('diceWho').textContent = '🎲 ' + playerName(dice.playerId) + ' dobása' +
      (Number(total.textContent) === 7 ? ' – hetes, jön a rabló!' : '');
    const key = [dice.playerId, dice.a, dice.b, (dice.producingTileIds || []).join(',')].join('|');
    if (key !== lastDiceKey) {
      lastDiceKey = key;
      [$('dieA'), $('dieB')].forEach((d) => {
        d.classList.remove('rolling');
        void d.offsetWidth; // animáció újraindítása
        d.classList.add('rolling');
      });
    }
  } else {
    total.textContent = '–';
    total.classList.remove('seven');
    $('diceWho').textContent = 'Még nem volt dobás';
    lastDiceKey = null;
  }
  const rollBtn = $('rollBtn');
  const canRoll = state.phase === 'roll' && isMyTurn() && !actionInFlight;
  rollBtn.disabled = !canRoll;
  rollBtn.textContent = state.phase === 'roll'
    ? (isMyTurn() ? '🎲 Dobás!' : '⏳ ' + playerName(turnPlayerId()) + ' dob…')
    : '🎲 Dobás';
}

function renderPlayers() {
  const turnId = turnPlayerId();
  $('playerCards').innerHTML = players().map((p) => {
    const counts = pieceCounts(p.id);
    const isCurrent = sameId(p.id, turnId) && state.phase !== 'finished';
    const isYou = sameId(p.id, viewerId());
    const color = playerColor(p);
    const initial = escapeHtml((p.name || '?').trim().charAt(0).toUpperCase() || '?');
    const roadBadge = p.hasLongestRoad
      ? '<span class="player-badge">🛤️ leghosszabb út +2</span>'
      : (typeof p.longestRoad === 'number' && p.longestRoad > 0
        ? '<span class="player-badge soft">🛤️ ' + p.longestRoad + '</span>' : '');
    const armyBadge = p.hasLargestArmy
      ? '<span class="player-badge badge-army">⚔️ lovagi hatalom +2</span>' : '';
    return '<div class="player-card' + (isCurrent ? ' current' : '') + (isYou ? ' you' : '') +
      '" style="--player-color:' + color + '">' +
      '<span class="player-avatar" aria-hidden="true">' + initial + '</span>' +
      '<div class="pinfo">' +
        '<div class="pname"><span class="name-text">' + escapeHtml(p.name) + '</span>' + playerTags(p) +
          (isCurrent ? '<span class="turn-chip">▶ következik</span>' : '') + '</div>' +
        '<div class="psub"><span title="Nyersanyagkártyák">🎴 ' + resourceTotal(p) + '</span>' +
          '<span title="Fejlesztési kártyák">🃏 ' + (p.devCardCount || 0) + '</span>' +
          '<span title="Kijátszott lovagok">⚔️ ' + (p.playedKnights || 0) + '</span>' +
          '<span title="Házak">🏠 ' + counts.house + '</span>' +
          '<span title="Városok">🏰 ' + counts.city + '</span>' +
          '<span title="Utak">🛤️ ' + counts.road + '</span>' + roadBadge + armyBadge + '</div>' +
      '</div>' +
      '<div class="pscore"><b>' + (p.points != null ? p.points : 0) + '</b><span>pont</span></div>' +
      '</div>';
  }).join('');
}

function costText(cost) {
  return Object.keys(cost).map((k) => cost[k] + ' ' + RESOURCES[k].icon).join(' + ');
}
function renderHand() {
  const res = myResources();
  const total = RES_ORDER.reduce((s, k) => s + res[k], 0);
  $('handCount').textContent = total + ' db';
  $('hand').innerHTML = RES_ORDER.map((k) =>
    '<div class="hand-res ' + k + (res[k] === 0 ? ' zero' : '') + '" title="' +
      escapeHtml(RESOURCES[k].name) + ': ' + res[k] + ' db" aria-label="' +
      escapeHtml(RESOURCES[k].name) + ': ' + res[k] + ' darab">' +
      '<span class="hicon" aria-hidden="true">' + RESOURCES[k].icon + '</span>' +
      '<span class="hcount">' + res[k] + '</span>' +
    '</div>').join('');
  $('costHelper').innerHTML = ['road', 'house', 'city', 'devCard'].map((mode) => {
    const cost = COSTS[mode];
    const ready = canAfford(cost, res);
    const label = mode === 'devCard' ? 'Fejlesztési kártya' : BUILD_LABEL[mode];
    const icon = mode === 'devCard' ? '🃏' : BUILD_ICON[mode];
    const parts = Object.keys(cost).map((k) => {
      const ok = res[k] >= cost[k];
      return '<span class="cost-part ' + (ok ? 'ok' : 'missing') + '" title="' +
        escapeHtml(RESOURCES[k].name) + ': ' + res[k] + '/' + cost[k] + '">' +
        RESOURCES[k].icon + '<b>' + res[k] + '/' + cost[k] + '</b></span>';
    }).join('');
    return '<div class="cost-row' + (ready ? ' ready' : '') + '" title="' + escapeHtml(label) +
      (ready ? ' – megvan hozzá minden' : ' – még hiányzik hozzá') + '">' +
      '<span class="cost-name" aria-hidden="true">' + icon + '</span>' +
      '<span class="cost-parts">' + parts + '</span>' +
      '<span class="cost-state ' + (ready ? 'ready' : 'notready') + '" aria-hidden="true">' +
      (ready ? '✔' : '·') + '</span></div>';
  }).join('');
}

function renderBuild() {
  ['road', 'house', 'city'].forEach((mode) => {
    const btn = $('mode' + mode.charAt(0).toUpperCase() + mode.slice(1));
    const avail = modeAvailability(mode);
    btn.disabled = !avail.enabled;
    btn.classList.toggle('active', buildMode === mode && avail.enabled);
    btn.setAttribute('aria-pressed', buildMode === mode ? 'true' : 'false');
  });
  $('costRoad').textContent = costText(COSTS.road);
  $('costHouse').textContent = costText(COSTS.house);
  $('costCity').textContent = costText(COSTS.city);

  let hint;
  if (state.phase === 'setup') {
    hint = isMyTurn()
      ? (setupStep() === 'house'
        ? '🏗️ Kezdő ház: koppints egy fénypontra a táblán (ingyen van).'
        : '🛤️ Kezdő út: koppints egy világító szakaszra a házad mellett (ingyen van).')
      : '⏳ Kezdő építkezés zajlik – ' + playerName(turnPlayerId()) + ' jön.';
  } else if (state.phase === 'discard') {
    hint = (state.legal.discardRequired || 0) > 0
      ? '🗑️ Válaszd ki az eldobandó kártyákat a felugró ablakban.'
      : '🗑️ Eldobásra várunk a játékosoktól…';
  } else if (state.phase === 'robber') {
    hint = isMyTurn()
      ? '🦹 Előbb tedd át a rablót egy másik mezőre a táblán.'
      : '🦹 ' + playerName(turnPlayerId()) + ' helyezi át a rablót.';
  } else if (buildMode && modeAvailability(buildMode).enabled) {
    hint = buildMode === 'road'
      ? (state.freeRoadsRemaining > 0
        ? '🛣️ Ingyen út (' + state.freeRoadsRemaining + ' maradt): koppints egy világító szakaszra.'
        : '🛤️ Út mód: koppints egy világító szakaszra a táblán. Újra koppintva kikapcsolod.')
      : buildMode === 'house'
        ? '🏠 Ház mód: koppints egy fénypontra a táblán. Újra koppintva kikapcsolod.'
        : '🏰 Város mód: koppints a világító házadra a táblán. Újra koppintva kikapcsolod.';
  } else {
    const reasons = ['road', 'house', 'city']
      .map((m) => modeAvailability(m))
      .filter((a) => a.enabled).length;
    hint = reasons > 0
      ? 'Válassz építési módot, és a táblán világítani fognak a legális helyek.'
      : modeAvailability('road').reason;
  }
  $('buildHint').textContent = hint;

  const endBtn = $('endTurnBtn');
  const canEnd = state.phase === 'main' && isMyTurn() && !actionInFlight;
  endBtn.disabled = !canEnd;
  endBtn.textContent = state.phase === 'main' && !isMyTurn()
    ? '⏳ ' + playerName(turnPlayerId()) + ' köre…'
    : '⏭️ Kör vége';
}

function resourceChip(side, key, selected, count, disabledReason) {
  const r = RESOURCES[key];
  return '<button class="resource-chip resource-' + key + (selected ? ' selected' : '') +
    '" type="button" data-trade-side="' + side + '" data-resource="' + key + '"' +
    (disabledReason ? ' disabled title="' + escapeHtml(disabledReason) + '"' : '') +
    ' aria-pressed="' + (selected ? 'true' : 'false') + '" title="' +
    escapeHtml(r.name) + ' (neked: ' + count + ')" aria-label="' + escapeHtml(r.name) + '">' +
    '<span class="resource-chip-icon" aria-hidden="true">' + r.icon + '</span>' +
    '<span class="resource-chip-count">' + count + '</span></button>';
}
function stepper(side, value, min, max) {
  return '<div class="trade-stepper" aria-label="Mennyiség">' +
    '<button type="button" data-trade-step="' + side + ':-1"' + (value <= min ? ' disabled' : '') + ' aria-label="Kevesebb">−</button>' +
    '<strong>' + value + '</strong>' +
    '<button type="button" data-trade-step="' + side + ':1"' + (value >= max ? ' disabled' : '') + ' aria-label="Több">+</button></div>';
}
function tradeSideHtml(side, title, subtitle, selected, amount, res, maxAmount) {
  return '<section class="trade-side trade-side-' + side + '">' +
    '<div class="trade-side-head"><h3>' + title + '</h3><span>' + subtitle + '</span></div>' +
    '<div class="resource-chip-grid">' + RES_ORDER.map((k) =>
      resourceChip(side, k, k === selected, res[k] || 0, '')).join('') + '</div>' +
    stepper(side, amount, 1, Math.max(1, maxAmount)) + '</section>';
}
function bankChip(side, key, selected, count) {
  const r = RESOURCES[key];
  return '<button class="bank-chip resource-' + key + (selected ? ' selected' : '') +
    '" type="button" data-bank-side="' + side + '" data-resource="' + key +
    '" aria-pressed="' + (selected ? 'true' : 'false') + '" title="' + escapeHtml(r.name) + ' (neked: ' + count + ')">' +
    '<span aria-hidden="true">' + r.icon + '</span><small>' + escapeHtml(r.name) + '</small><b>' + count + '</b></button>';
}
function renderTrade() {
  const res = myResources();
  const offer = normalizeOffer();
  const badge = $('tradeTabBadge');
  if (badge) badge.hidden = !(offer && !sameId(offer.fromId, viewerId()));
  const box = $('tradeOfferBox');
  if (offer && offer.giveResource && offer.wantResource) {
    const mine = sameId(offer.fromId, viewerId());
    const give = RESOURCES[offer.giveResource] || { name: offer.giveResource, icon: '' };
    const want = RESOURCES[offer.wantResource] || { name: offer.wantResource, icon: '' };
    const canAccept = !mine && (res[offer.wantResource] || 0) >= offer.wantCount;
    const myResponse = (offer.raw.responses && typeof offer.raw.responses === 'object')
      ? offer.raw.responses[viewerId()] : null;
    let actions = '';
    if (!mine && myResponse && myResponse !== 'pending') {
      actions = '<p class="trade-note">Már válaszoltál erre az ajánlatra – várunk a többiekre.</p>';
    } else if (mine) {
      actions = '<div class="offer-actions"><button class="btn btn-outline" type="button" data-trade-action="cancel"' +
        (actionInFlight ? ' disabled' : '') + '>Ajánlat visszavonása</button></div>' +
        '<p class="trade-note">Várunk, ki fogadja el.</p>';
    } else {
      actions = '<div class="offer-actions">' +
        '<button class="btn btn-amber" type="button" data-trade-action="accept"' +
          (actionInFlight || !canAccept ? ' disabled' : '') + '>Elfogadom</button>' +
        '<button class="btn btn-outline" type="button" data-trade-action="decline"' +
          (actionInFlight ? ' disabled' : '') + '>Elutasítom</button></div>' +
        (canAccept ? '' : '<p class="trade-note warn">Nincs elég ' + escapeHtml(want.name) + ' kártyád az elfogadáshoz.</p>');
    }
    const leftLabel = mine ? 'Ezt adod' : 'Ezt kapod';
    const rightLabel = mine ? 'Ezt kapod' : 'Ezt adod';
    box.innerHTML = '<div class="trade-offer-card">' +
      '<div class="trade-offer-title">' + (mine ? 'A te ajánlatod' : escapeHtml(playerName(offer.fromId)) + ' ajánlata') + '</div>' +
      '<div class="trade-offer-flow">' +
        '<div class="trade-offer-part"><span>' + leftLabel + '</span><strong>' + offer.giveCount + ' ' + give.icon + ' ' + escapeHtml(give.name) + '</strong></div>' +
        '<div class="trade-flow-arrow" aria-hidden="true">→</div>' +
        '<div class="trade-offer-part"><span>' + rightLabel + '</span><strong>' + offer.wantCount + ' ' + want.icon + ' ' + escapeHtml(want.name) + '</strong></div>' +
      '</div>' + actions + '</div>';
  } else {
    box.innerHTML = '';
  }
  updateTradeButtons();
}
function updateTradeButtons() {
  if (!state) return;
  const res = myResources();
  const offer = normalizeOffer();
  const myMain = state.phase === 'main' && isMyTurn() && !actionInFlight;
  if (!RES_ORDER.includes(tradeSelection.giveResource)) tradeSelection.giveResource = 'wood';
  if (!RES_ORDER.includes(tradeSelection.wantResource)) tradeSelection.wantResource = 'ore';
  if (!RES_ORDER.includes(tradeSelection.bankGive)) tradeSelection.bankGive = 'wood';
  if (!RES_ORDER.includes(tradeSelection.bankWant)) tradeSelection.bankWant = 'ore';
  tradeSelection.giveCount = clampInt(tradeSelection.giveCount, 1, Math.max(1, res[tradeSelection.giveResource] || 0), 1);
  tradeSelection.wantCount = clampInt(tradeSelection.wantCount, 1, 9, 1);

  let createReason = '';
  if (!myMain) createReason = state.phase === 'main' ? 'Csak a saját körödben kereskedhetsz.' : 'Kereskedni a dobás után, a saját körödben lehet.';
  else if (offer) createReason = 'Előbb zárd le a folyamatban lévő ajánlatot.';
  else if (tradeSelection.giveResource === tradeSelection.wantResource) createReason = 'Ugyanazt adnád, amit kérsz – válassz másik nyersanyagot.';
  else if ((res[tradeSelection.giveResource] || 0) < tradeSelection.giveCount) createReason = 'Nincs ennyi ' + RESOURCES[tradeSelection.giveResource].name + ' kártyád.';

  $('tradeCreateBox').innerHTML =
    '<div class="trade-builder-title"><strong>Ajánlat a többieknek</strong></div>' +
    '<div class="trade-columns">' +
      tradeSideHtml('give', 'Ezt adom', 'a kezedből', tradeSelection.giveResource, tradeSelection.giveCount, res,
        Math.max(1, res[tradeSelection.giveResource] || 0)) +
      '<div class="trade-flow-arrow trade-main-arrow" aria-hidden="true">→</div>' +
      tradeSideHtml('want', 'Ezt kérem', 'cserébe', tradeSelection.wantResource, tradeSelection.wantCount, res, 9) +
    '</div>' +
    '<div class="trade-summary">Adsz: <strong>' + tradeSelection.giveCount + ' ' + RESOURCES[tradeSelection.giveResource].icon + ' ' +
      escapeHtml(RESOURCES[tradeSelection.giveResource].name) + '</strong><span aria-hidden="true">→</span>Kapsz: <strong>' +
      tradeSelection.wantCount + ' ' + RESOURCES[tradeSelection.wantResource].icon + ' ' +
      escapeHtml(RESOURCES[tradeSelection.wantResource].name) + '</strong></div>' +
    '<button class="btn btn-amber btn-block trade-send" id="createTradeBtn" type="button"' +
      (createReason ? ' disabled' : '') + '>Ajánlat küldése</button>' +
    (createReason ? '<p class="trade-note">' + escapeHtml(createReason) + '</p>' : '');

  const bankRates = (state.legal && state.legal.bankRates) || {};
  const bankRate = bankRates[tradeSelection.bankGive] || 4;
  let bankReason = '';
  if (!myMain) bankReason = state.phase === 'main' ? 'Csak a saját körödben cserélhetsz.' : 'A bankkal a dobás után cserélhetsz.';
  else if (tradeSelection.bankGive === tradeSelection.bankWant) bankReason = 'Válassz másik nyersanyagot, amit kapni szeretnél.';
  else if ((res[tradeSelection.bankGive] || 0) < bankRate) bankReason = bankRate + ' db ' + RESOURCES[tradeSelection.bankGive].name + ' kell hozzá (neked ' + (res[tradeSelection.bankGive] || 0) + ' van).';

  $('bankBox').innerHTML =
    '<div class="bank-head"><div><strong>Bank</strong><span>' + bankRate + ' egyforma → 1 választott' +
      (bankRate < 4 ? ' (kikötővel)' : '') + '</span></div><span class="bank-rate">' + bankRate + ' : 1</span></div>' +
    '<div class="bank-columns">' +
      '<section class="bank-side"><h3>Ebből adok ' + bankRate + '-et</h3><div class="bank-chip-row">' +
        RES_ORDER.map((k) => bankChip('give', k, k === tradeSelection.bankGive, res[k] || 0)).join('') + '</div></section>' +
      '<div class="trade-flow-arrow" aria-hidden="true">→</div>' +
      '<section class="bank-side"><h3>Ezt kapom</h3><div class="bank-chip-row">' +
        RES_ORDER.map((k) => bankChip('want', k, k === tradeSelection.bankWant, res[k] || 0)).join('') + '</div></section>' +
    '</div>' +
    '<div class="trade-summary bank-summary">Adsz: <strong>' + bankRate + ' ' + RESOURCES[tradeSelection.bankGive].icon + ' ' +
      escapeHtml(RESOURCES[tradeSelection.bankGive].name) + '</strong><span aria-hidden="true">→</span>Kapsz: <strong>1 ' +
      RESOURCES[tradeSelection.bankWant].icon + ' ' + escapeHtml(RESOURCES[tradeSelection.bankWant].name) + '</strong></div>' +
    '<button class="btn btn-outline btn-block trade-send" id="bankTradeBtn" type="button"' +
      (bankReason ? ' disabled' : '') + '>Csere a bankkal</button>' +
    (bankReason ? '<p class="trade-note">' + escapeHtml(bankReason) + '</p>' : '');
}

function renderDevCards() {
  const me = viewer();
  const cards = (me && me.devCards) || [];
  const badge = $('devTabBadge');
  if (badge) {
    badge.hidden = cards.length === 0;
    badge.textContent = cards.length;
  }
  const playable = new Set(((state.legal && state.legal.playableDevCardIds) || []).map(String));
  $('devDeckNote').textContent = 'Pakli: ' + (state.devDeckCount ?? 0) + ' lap';
  const canBuy = !!(state.legal && state.legal.canBuyDevCard) && !actionInFlight;
  let buyReason = '';
  if (!canBuy) {
    if (state.devDeckCount === 0) buyReason = 'Elfogyott a pakli.';
    else if (!(state.phase === 'main' && isMyTurn())) buyReason = 'Csak a saját köröd fő fázisában vehetsz.';
    else buyReason = 'Ára: 1 gyapjú + 1 gabona + 1 érc.';
  }
  let html = '<button class="btn btn-amber btn-block" id="buyDevCardBtn" type="button"' +
    (canBuy ? '' : ' disabled') + '>🃏 Kártya vásárlása (' + costText(COSTS.devCard) + ')</button>' +
    (buyReason ? '<p class="trade-note">' + escapeHtml(buyReason) + '</p>' : '');
  if (!cards.length) {
    html += '<p class="trade-note">Még nincs fejlesztési kártyád. A vásárlás titkos, mások nem látják, mit húztál.</p>';
  } else {
    html += '<div class="dev-card-list">' + cards.map((card) => {
      const meta = DEV_CARDS[card.type] || { icon: '🃏', name: card.type, desc: '' };
      const isPlayable = playable.has(String(card.id)) && !actionInFlight;
      let note = '';
      if (card.type === 'victoryPoint') note = 'Rejtett pont, nem kell kijátszani.';
      else if (card.boughtTurn === state.turnNumber) note = 'A vásárlás körében még nem játszható ki.';
      else if (!isPlayable) note = 'Saját körödben játszhatod ki (körönként egyet).';
      let choice = '';
      if (devChoice && devChoice.cardId === card.id) {
        const picks = devChoice.picks;
        const need = devChoice.mode === 'yearOfPlenty' ? 2 : 1;
        choice = '<div class="dev-choice"><p>' + (need === 2
          ? 'Válassz 2 nyersanyagot (ugyanaz kétszer is lehet):'
          : 'Melyik nyersanyagból veszed el mindenkinek az összeset?') + '</p>' +
          '<div class="bank-chip-row">' + RES_ORDER.map((k) => {
            const count = picks.filter((x) => x === k).length;
            return '<button class="bank-chip' + (count ? ' selected' : '') + '" type="button" data-dev-pick="' + k + '">' +
              '<span>' + RESOURCES[k].icon + '</span><strong>' + escapeHtml(RESOURCES[k].name) + '</strong>' +
              (count ? '<small>×' + count + '</small>' : '') + '</button>';
          }).join('') + '</div>' +
          '<div class="offer-actions"><button class="btn btn-amber" type="button" data-dev-confirm="' + card.id + '"' +
            (picks.length === need ? '' : ' disabled') + '>Kijátszom (' + picks.length + '/' + need + ')</button>' +
          '<button class="btn btn-outline" type="button" data-dev-cancel="1">Mégse</button></div></div>';
      }
      return '<div class="dev-card-item">' +
        '<div class="dev-card-icon">' + meta.icon + '</div>' +
        '<div class="dev-card-body"><strong>' + escapeHtml(meta.name) + '</strong>' +
        '<span>' + escapeHtml(meta.desc) + '</span>' +
        (note ? '<small>' + escapeHtml(note) + '</small>' : '') + '</div>' +
        (card.type !== 'victoryPoint'
          ? '<button class="btn btn-outline dev-play-btn" type="button" data-dev-play="' + card.id + '"' +
            (isPlayable ? '' : ' disabled') + '>Kijátszom</button>'
          : '') +
        choice + '</div>';
    }).join('') + '</div>';
  }
  $('devCardsBox').innerHTML = html;
}

function renderDiscard() {
  const required = (state.legal && state.legal.discardRequired) || 0;
  const modal = $('discardModal');
  if (!required) {
    modal.hidden = true;
    discardForVersion = null;
    return;
  }
  if (discardForVersion !== state.version) {
    discardSelection = {};
    discardForVersion = state.version;
  }
  const res = myResources();
  const selected = RES_ORDER.reduce((sum, k) => sum + (discardSelection[k] || 0), 0);
  $('discardText').textContent = 'Hetes dobás! ' + required +
    ' kártyát kell eldobnod a kezedből. Kiválasztva: ' + selected + ' / ' + required + '.';
  $('discardList').innerHTML = RES_ORDER.map((k) => {
    const sel = discardSelection[k] || 0;
    return '<div class="discard-row"><span>' + RESOURCES[k].icon + ' ' + escapeHtml(RESOURCES[k].name) +
      ' <small>(neked: ' + res[k] + ')</small></span>' +
      '<div class="trade-stepper">' +
      '<button type="button" data-discard-step="' + k + ':-1"' + (sel <= 0 ? ' disabled' : '') + ' aria-label="Kevesebb">−</button>' +
      '<strong>' + sel + '</strong>' +
      '<button type="button" data-discard-step="' + k + ':1"' +
        (sel >= res[k] || selected >= required ? ' disabled' : '') + ' aria-label="Több">+</button>' +
      '</div></div>';
  }).join('');
  const btn = $('discardBtn');
  btn.disabled = selected !== required || actionInFlight;
  btn.textContent = '🗑️ ' + required + ' kártya eldobása';
  modal.hidden = false;
}

let lastLogSignature = null;
function renderLog() {
  const entries = (state.log || []).slice().reverse(); // legújabb elöl
  const signature = entries.map((e) => e.id).join(',');
  if (signature === lastLogSignature) return;
  lastLogSignature = signature;
  if (!entries.length) {
    $('logList').innerHTML = '<li class="log-empty">Még nem történt semmi. Jó játékot! 🏝️</li>';
    return;
  }
  $('logList').innerHTML = entries.map((e) => {
    let time = '';
    if (e.at) {
      const rawAt = typeof e.at === 'number' && e.at < 1e12 ? e.at * 1000 : e.at;
      const d = new Date(rawAt);
      if (!Number.isNaN(d.getTime())) {
        time = '<span class="log-time">' +
          d.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' }) + '</span>';
      }
    }
    return '<li>' + time + escapeHtml(e.text) + '</li>';
  }).join('');
}

function renderWinner() {
  const modal = $('winnerModal');
  if (state.phase !== 'finished') {
    modal.hidden = true;
    return;
  }
  const winner = playerById(state.winnerId);
  const iWon = winner && sameId(winner.id, viewerId());
  $('winnerTitle').textContent = iWon ? '🎉 Győztél!' : '🏆 ' + (winner ? winner.name : 'Valaki') + ' győzött!';
  $('winnerText').textContent = iWon
    ? 'Gratulálunk, te építetted fel a sziget legerősebb településeit!'
    : 'Szép játék volt! Jöhet a visszavágó?';
  $('winnerScores').innerHTML = players().slice()
    .sort((a, b) => (b.points || 0) - (a.points || 0))
    .map((p) => '<div class="winner-score"><span class="player-dot" style="background:' + playerColor(p) + '"></span>' +
      escapeHtml(p.name) + (p.isBot ? ' 🤖' : '') + '<b>' + (p.points || 0) + ' pont</b></div>').join('');
  const rematch = $('rematchBtn');
  rematch.disabled = actionInFlight || !isHost();
  $('rematchHint').textContent = isHost()
    ? 'Ugyanazokkal a játékosokkal, új táblával indul a következő játék.'
    : 'A visszavágót a szoba gazdája (' + playerName(state.hostId) + ') indíthatja.';
  const key = state.code + '|' + state.winnerId + '|' + state.version;
  if (winnerShownKey !== key) {
    winnerShownKey = key;
    modal.hidden = false;
  }
}

function renderGame() {
  $('phasePill').textContent = PHASE_LABEL[state.phase] || state.phase;
  $('gameCode').textContent = state.code;
  const banner = bannerInfo();
  const bannerNode = $('turnBanner');
  bannerNode.textContent = banner.text;
  bannerNode.className = 'turn-banner' + (banner.cls ? ' ' + banner.cls : '');

  if (buildMode && !modeAvailability(buildMode).enabled) buildMode = null;

  renderBoard();
  renderDice();
  renderPlayers();
  renderHand();
  renderBuild();
  renderTrade();
  renderDevCards();
  renderDiscard();
  renderLog();
  renderWinner();
  updateThinking();
  $('gameLeaveBtn').disabled = actionInFlight;
}

/* ================= állapot alkalmazása ================= */
function setConn(text, bad) {
  const pill = $('connPill');
  if (!text) { pill.hidden = true; return; }
  pill.hidden = false;
  pill.textContent = text;
  pill.classList.toggle('bad', !!bad);
}
function applyState(newState, opts) {
  if (!newState) return;
  const options = opts || {};
  const prevState = state;
  handleStateSounds(prevState, newState);
  state = newState;
  if (session) {
    session.code = newState.code || session.code;
    if (newState.viewerPlayerId != null) session.playerId = newState.viewerPlayerId;
    session.phase = newState.phase;
    saveSession();
  }
  if (options.goTo) view = options.goTo;
  else if (view === 'lobby' && state.phase !== 'lobby') view = 'game';
  else if (view === 'game' && state.phase === 'lobby') view = 'lobby';
  setConn(null);
  render();
  scheduleBotStep();
  schedulePoll();
}

/* ================= akciók küldése ================= */
async function sendAction(action, opts) {
  const options = opts || {};
  if (!session || !state || actionInFlight) return false;
  actionInFlight = true;
  if (!options.silent) render();
  const result = await api('/api/rooms/' + encodeURIComponent(session.code) + '/action', {
    method: 'POST',
    auth: true,
    body: { expectedVersion: state.version, action },
  });
  actionInFlight = false;

  if (action.type === 'leave' && result.status >= 200 && result.status < 300) {
    clearSession();
    view = 'home';
    render();
    toast('Kiléptél a szobából. 👋', 'success');
    return true;
  }
  if (result.status >= 200 && result.status < 300 && result.data && result.data.state) {
    applyState(result.data.state);
    if (options.successMessage) toast(options.successMessage, 'success');
    return true;
  }
  if (result.status === 409) {
    if (result.data && result.data.state) applyState(result.data.state);
    else { render(); pollNow(); }
    if (!options.silent) {
      toast((result.data && result.data.error) ||
        'Az állapot közben megváltozott – frissítettem, próbáld újra.', 'error');
    }
    return false;
  }
  if (result.data && result.data.state) applyState(result.data.state);
  else render();
  if (!options.silent) toast(errorMessage(result, 'Az akció nem sikerült.'), 'error');
  return false;
}

/* ================= botlépések (host kliens hajtja) ================= */
function botStepNeeded() {
  if (!state || !isHost()) return null;
  if (state.phase === 'lobby' || state.phase === 'finished') return null;

  if (state.phase === 'discard') {
    const pendingBot = players().find((p) => p.isBot
      && state.pendingDiscards && state.pendingDiscards[p.id]);
    if (pendingBot) {
      return { playerId: pendingBot.id, reason: 'discard', text: '🤖 ' + pendingBot.name + ' eldob…' };
    }
    return null; // emberi játékos eldobására várunk
  }

  const offer = normalizeOffer();
  if (offer) {
    const responses = (offer.raw && offer.raw.responses &&
      typeof offer.raw.responses === 'object' && !Array.isArray(offer.raw.responses))
      ? offer.raw.responses : null;
    const responded = offerRespondedIds(offer);
    const pendingBots = players().filter((p) => {
      if (!p.isBot || sameId(p.id, offer.fromId)) return false;
      if (responses) return responses[p.id] === 'pending';
      return !(responded && responded.includes(String(p.id)));
    });
    if (pendingBots.length) {
      // Ha mi is válaszolhatunk az ajánlatra, adunk magunknak egy kis időt,
      // hogy a bot ne csapjon le előbb; utána a botok is válaszolnak.
      const viewerPending = !!(responses && responses[viewerId()] === 'pending');
      return {
        playerId: pendingBots[0].id,
        reason: 'trade',
        delayMs: viewerPending ? 7000 : null,
        text: '🤖 ' + pendingBots[0].name + ' mérlegeli az ajánlatot…',
      };
    }
    // Ember válaszára várunk: a bot ajánlata 20 mp után lejár a szerveren,
    // ezért időzítve újra hívjuk a botStep-et, hogy a kör ne akadjon el.
    const offerer = playerById(offer.fromId);
    const current = playerById(turnPlayerId());
    if (offerer && offerer.isBot && current && current.isBot && state.phase === 'main') {
      const createdMs = Date.parse((offer.raw && offer.raw.createdAt) || '');
      const remaining = Number.isFinite(createdMs)
        ? Math.max(800, createdMs + 20000 - Date.now()) : 20000;
      return {
        playerId: offerer.id,
        reason: 'tradeExpire',
        delayMs: remaining,
        text: '🤖 ' + offerer.name + ' ajánlatára várunk… (20 mp után lejár)',
      };
    }
    return null;
  }

  const current = playerById(turnPlayerId());
  if (current && current.isBot && ['setup', 'roll', 'main', 'robber'].includes(state.phase)) {
    return {
      playerId: current.id,
      reason: 'turn',
      text: '🤖 ' + current.name + ' gondolkodik…',
    };
  }
  return null;
}
function scheduleBotStep() {
  if (botTimer || botStepInFlight) { updateThinking(); return; }
  const needed = botStepNeeded();
  if (!needed) {
    botPlannedFor = null;
    updateThinking();
    return;
  }
  const offer = normalizeOffer();
  const key = [state.version, state.phase, turnPlayerId(), needed.reason,
    offer ? JSON.stringify(offer.raw) : ''].join('|');
  const now = Date.now();
  if (key === lastBotKey) {
    // Ugyanarra az állapotra nem hívunk újra botStep-et (kereskedelemnél soha,
    // bot körénél csak hosszú idő után, hátha elakadt valami).
    if (needed.reason === 'trade' || now - lastBotAt < 12000) {
      botPlannedFor = null;
      updateThinking();
      return;
    }
  }
  botPlannedFor = needed;
  updateThinking();
  const delay = needed.delayMs != null
    ? needed.delayMs
    : 950 + (Math.abs(state.version || 0) % 5) * 160;
  botTimer = setTimeout(async () => {
    botTimer = null;
    if (actionInFlight) { scheduleBotStep(); return; }
    const still = botStepNeeded();
    if (!still) { botPlannedFor = null; updateThinking(); return; }
    lastBotKey = key;
    lastBotAt = Date.now();
    botStepInFlight = true;
    botPlannedFor = still;
    updateThinking();
    await sendAction({ type: 'botStep' }, { silent: true });
    botStepInFlight = false;
    botPlannedFor = null;
    updateThinking();
    scheduleBotStep();
  }, delay);
}

/* ================= polling ================= */
function pollDelay() {
  if (!session || !state) return null;
  if (document.hidden) return 8000;
  if (view === 'home') return 5000;
  if (state.phase === 'lobby') return 4000;
  if (state.phase === 'finished') return 6000;
  return 2500;
}
function schedulePoll(overrideDelay) {
  if (pollTimer) { clearTimeout(pollTimer); pollTimer = null; }
  const delay = overrideDelay != null ? overrideDelay : pollDelay();
  if (delay == null) return;
  pollTimer = setTimeout(pollNow, delay);
}
async function pollNow() {
  pollTimer = null;
  if (!session || !state) return;
  if (actionInFlight) { schedulePoll(700); return; }
  const since = state.version != null ? state.version : 0;
  const result = await api(
    '/api/rooms/' + encodeURIComponent(session.code) + '/state?since=' + encodeURIComponent(since),
    { auth: true });
  if (result.status >= 200 && result.status < 300 && result.data) {
    setConn(null);
    if (result.data.unchanged) {
      scheduleBotStep(); // esetleges elakadt bot újrapróbálása
      schedulePoll();
    } else if (result.data.state) {
      applyState(result.data.state);
    } else {
      schedulePoll();
    }
    return;
  }
  if (result.status === 401 || result.status === 403 || result.status === 404) {
    const code = session.code;
    clearSession();
    view = 'home';
    render();
    toast('A(z) ' + code + ' szoba már nem elérhető, vagy lejárt a csatlakozásod.', 'error');
    return;
  }
  setConn('⚠️ Kapcsolódási hiba – újrapróbálom…', true);
  schedulePoll(document.hidden ? 10000 : 5000);
}

/* ================= főoldali műveletek ================= */
function readName() {
  const name = $('nameInput').value.trim().replace(/\s+/g, ' ');
  if (!name) {
    toast('Írd be a neved a játékhoz! ✏️', 'error');
    $('nameInput').focus();
    return null;
  }
  try { localStorage.setItem(NAME_KEY, name); } catch (e) { /* ignore */ }
  return name;
}
async function enterRoom(requestFn, successMessage) {
  if (busyHome) return;
  busyHome = true;
  renderHome();
  const result = await requestFn();
  busyHome = false;
  if (result.status >= 200 && result.status < 300 && result.data && result.data.state) {
    session = {
      code: result.data.code || result.data.state.code,
      playerId: result.data.playerId,
      token: result.data.token,
      name: $('nameInput').value.trim(),
      phase: result.data.state.phase,
    };
    saveSession();
    lastLogSignature = null;
    buildMode = null;
    applyState(result.data.state, {
      goTo: result.data.state.phase === 'lobby' ? 'lobby' : 'game',
    });
    if (successMessage) toast(successMessage, 'success');
  } else {
    renderHome();
    toast(errorMessage(result, 'Nem sikerült belépni a szobába.'), 'error');
  }
}
async function createRoom(solo) {
  const name = readName();
  if (!name) return;
  await enterRoom(
    () => api('/api/rooms', { method: 'POST', body: solo ? { name, solo: true } : { name } }),
    solo ? '🤖 Indul a játék a botok ellen – jó szórakozást!' : '🏝️ Szoba létrehozva! Küldd el a kódot a barátaidnak.');
}
async function joinRoom() {
  const name = readName();
  if (!name) return;
  const code = $('codeInput').value.trim().toUpperCase();
  if (!code) {
    toast('Írd be a szobakódot! 🔑', 'error');
    $('codeInput').focus();
    return;
  }
  await enterRoom(
    () => api('/api/rooms/' + encodeURIComponent(code) + '/join', { method: 'POST', body: { name } }),
    '🚪 Csatlakoztál a szobához!');
}
async function resumeGame() {
  if (!session || busyHome) return;
  busyHome = true;
  renderHome();
  const result = await api(
    '/api/rooms/' + encodeURIComponent(session.code) + '/state?since=0', { auth: true });
  busyHome = false;
  if (result.status >= 200 && result.status < 300 && result.data && result.data.state) {
    lastLogSignature = null;
    applyState(result.data.state, {
      goTo: result.data.state.phase === 'lobby' ? 'lobby' : 'game',
    });
    toast('🧭 Visszatértél a játékba!', 'success');
  } else if (result.status === 401 || result.status === 403 || result.status === 404) {
    clearSession();
    renderHome();
    toast('Ez a játék már nem elérhető – lehet, hogy a szoba megszűnt.', 'error');
  } else {
    renderHome();
    toast(errorMessage(result, 'Nem sikerült folytatni a játékot.'), 'error');
  }
}
function goHome() {
  // A játék nem vész el: a session megmarad, a Főoldalon folytatható.
  view = 'home';
  $('winnerModal').hidden = true;
  render();
  schedulePoll();
}
async function leaveRoom() {
  if (!state) { goHome(); return; }
  const inGame = state.phase !== 'lobby' && state.phase !== 'finished';
  const question = inGame
    ? 'Biztosan kilépsz a játékból? A helyedet egy bot veszi át, és nem tudsz visszatérni ebbe a játékba.'
    : 'Biztosan kilépsz a szobából?';
  if (!window.confirm(question)) return;
  await sendAction({ type: 'leave' });
}

/* ================= rabló áldozatválasztás ================= */
function robberVictims(tileId) {
  if (state.legal && Array.isArray(state.legal.robberVictims)) {
    const entry = state.legal.robberVictims.find((o) => o && sameId(o.tileId, tileId));
    if (entry && Array.isArray(entry.victimIds)) {
      return entry.victimIds.map((id) => playerById(id)).filter(Boolean);
    }
  }
  const tile = tileById(tileId);
  if (!tile) return [];
  const vertexIds = tileVertices(tile).map((v) => v.id);
  const seen = new Set();
  const victims = [];
  (state.buildings || []).forEach((b) => {
    if (!vertexIds.some((vid) => sameId(vid, b.vertexId))) return;
    if (sameId(b.playerId, viewerId())) return;
    if (seen.has(String(b.playerId))) return;
    const p = playerById(b.playerId);
    if (!p || resourceTotal(p) <= 0) return;
    seen.add(String(b.playerId));
    victims.push(p);
  });
  return victims;
}
function onTileClicked(tileId) {
  if (state.phase !== 'robber' || !isMyTurn() || actionInFlight) return;
  if (sameId(state.robberTileId, tileId)) {
    toast('A rabló már ezen a mezőn áll – válassz másikat! 🦹', 'error');
    return;
  }
  const victims = robberVictims(tileId);
  if (victims.length > 1) {
    pendingRobberTileId = tileId;
    $('victimList').innerHTML = victims.map((p) =>
      '<button class="victim-btn" type="button" data-victim-id="' + escapeHtml(p.id) + '">' +
      '<span class="player-dot" style="background:' + playerColor(p) + '"></span>' +
      escapeHtml(p.name) + (p.isBot ? ' 🤖' : '') +
      '<span class="vsub">🃏 ' + resourceTotal(p) + ' kártya · ' + (p.points || 0) + ' pont</span>' +
      '</button>').join('');
    $('victimModal').hidden = false;
    return;
  }
  const action = { type: 'moveRobber', tileId };
  if (victims.length === 1) action.victimId = victims[0].id;
  sendAction(action);
}

/* ================= eseménykezelők ================= */
function handleBoardNode(node) {
  if (!node) return;
  handleBoardPick(node.getAttribute('data-kind'), node.getAttribute('data-id'));
}
function handleBoardPick(kind, rawId) {
  if (!state || actionInFlight) return;
  if (kind === 'tile') {
    const tile = board().tiles.find((t) => sameId(t.id, rawId));
    if (tile) onTileClicked(tile.id);
    return;
  }
  if (!isMyTurn()) return;
  if (kind === 'vertex') {
    const vertex = board().vertices.find((v) => sameId(v.id, rawId));
    if (!vertex) return;
    if (state.phase === 'setup' && setupStep() === 'house') {
      sendAction({ type: 'placeSetupHouse', vertexId: vertex.id });
    } else if (state.phase === 'main' && buildMode === 'house') {
      sendAction({ type: 'buildHouse', vertexId: vertex.id });
    } else if (state.phase === 'main' && buildMode === 'city') {
      sendAction({ type: 'upgradeCity', vertexId: vertex.id });
    }
  } else if (kind === 'edge') {
    const edge = board().edges.find((ed) => sameId(ed.id, rawId));
    if (!edge) return;
    if (state.phase === 'setup' && setupStep() === 'road') {
      sendAction({ type: 'placeSetupRoad', edgeId: edge.id });
    } else if ((state.phase === 'main' || state.phase === 'roll') && buildMode === 'road') {
      sendAction({ type: 'buildRoad', edgeId: edge.id });
    }
  }
}

function bindEvents() {
  $('brandBtn').addEventListener('click', goHome);
  $('homeTopBtn').addEventListener('click', goHome);
  $('lobbyHomeBtn').addEventListener('click', goHome);
  $('gameHomeBtn').addEventListener('click', goHome);
  $('winnerHomeBtn').addEventListener('click', goHome);

  $('soloBtn').addEventListener('click', () => createRoom(true));
  $('createBtn').addEventListener('click', () => createRoom(false));
  $('joinBtn').addEventListener('click', joinRoom);
  $('resumeBtn').addEventListener('click', resumeGame);
  $('forgetBtn').addEventListener('click', () => {
    clearSession();
    renderHome();
    toast('Elfelejtettem a folyamatban lévő játékot ezen az eszközön.');
  });
  $('nameInput').addEventListener('input', (e) => {
    try { localStorage.setItem(NAME_KEY, e.target.value.trim()); } catch (err) { /* ignore */ }
  });
  $('nameInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      if ($('codeInput').value.trim()) joinRoom();
      else $('codeInput').focus();
    }
  });
  $('codeInput').addEventListener('input', (e) => {
    e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '');
  });
  $('codeInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') joinRoom();
  });

  // lobby
  $('copyCodeBtn').addEventListener('click', () =>
    copyText(state ? state.code : '', '📋 Szobakód másolva!'));
  $('copyCodeBtn2').addEventListener('click', () =>
    copyText(state ? state.code : '', '📋 Szobakód másolva!'));
  $('copyInviteBtn').addEventListener('click', () =>
    copyText(inviteText(), '✉️ Meghívószöveg másolva – küldd el a barátaidnak!'));
  $('addBotBtn').addEventListener('click', () => sendAction({ type: 'addBot' }));
  $('startBtn').addEventListener('click', () => sendAction({ type: 'start' }));
  $('lobbyLeaveBtn').addEventListener('click', leaveRoom);
  $('lobbyPlayers').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lobby-action]');
    if (!btn || btn.disabled) return;
    const playerId = btn.getAttribute('data-player-id');
    const target = players().find((p) => sameId(p.id, playerId));
    const id = target ? target.id : playerId;
    if (btn.getAttribute('data-lobby-action') === 'removeBot') {
      sendAction({ type: 'removeBot', playerId: id });
    } else {
      if (window.confirm('Biztosan kirúgod ' + (target ? target.name : 'ezt a játékost') + ' a szobából?')) {
        sendAction({ type: 'kick', playerId: id });
      }
    }
  });

  // játék
  $('gameLeaveBtn').addEventListener('click', leaveRoom);
  $('rollBtn').addEventListener('click', () => sendAction({ type: 'roll' }));
  $('endTurnBtn').addEventListener('click', () => {
    buildMode = null;
    sendAction({ type: 'endTurn' });
  });
  $('rematchBtn').addEventListener('click', async () => {
    $('winnerModal').hidden = true;
    winnerShownKey = null;
    await sendAction({ type: 'rematch' }, { successMessage: '🔁 Új játék indul – sok sikert!' });
  });
  document.querySelectorAll('.build-mode').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-mode');
      buildMode = buildMode === mode ? null : mode;
      renderGame();
      if (buildMode) {
        document.querySelector('.board-frame').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  });

  if (window.Board3D && Board3D.ready) {
    $('zoomInBtn').addEventListener('click', () => Board3D.zoomIn());
    $('zoomOutBtn').addEventListener('click', () => Board3D.zoomOut());
    $('zoomResetBtn').addEventListener('click', () => Board3D.resetView());
    $('board3d').addEventListener('keydown', (e) => {
      if (e.key === '+' || e.key === '=') { e.preventDefault(); Board3D.zoomIn(); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); Board3D.zoomOut(); }
      else if (e.key === '0') { e.preventDefault(); Board3D.resetView(); }
    });
  } else {
    bindBoardCamera();
  }
  $('boardSvg').addEventListener('click', (e) => {
    if (Date.now() < suppressBoardClickUntil) return;
    let node = e.target && e.target.closest ? e.target.closest('[data-kind]') : null;
    if (!node && document.elementFromPoint) {
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      node = hit && hit.closest ? hit.closest('[data-kind]') : null;
    }
    if (node) handleBoardNode(node);
  });
  $('boardSvg').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const node = e.target.closest ? e.target.closest('[data-kind]') : null;
    if (!node) return;
    e.preventDefault();
    node.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  // kereskedelem: chipek + léptetők, select nélkül
  $('tradeCreateBox').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-trade-side]');
    if (chip && !chip.disabled) {
      const side = chip.getAttribute('data-trade-side');
      const resource = chip.getAttribute('data-resource');
      if (side === 'give') { tradeSelection.giveResource = resource; tradeSelection.giveCount = 1; }
      else { tradeSelection.wantResource = resource; }
      updateTradeButtons();
      return;
    }
    const step = e.target.closest('[data-trade-step]');
    if (step && !step.disabled) {
      const parts = step.getAttribute('data-trade-step').split(':');
      const delta = Number(parts[1]) || 0;
      if (parts[0] === 'give') tradeSelection.giveCount += delta;
      else tradeSelection.wantCount += delta;
      updateTradeButtons();
      return;
    }
    if (e.target.closest('#createTradeBtn')) {
      sendAction({
        type: 'createTrade',
        giveResource: tradeSelection.giveResource,
        giveCount: tradeSelection.giveCount,
        wantResource: tradeSelection.wantResource,
        wantCount: tradeSelection.wantCount,
      }, { successMessage: 'Ajánlat elküldve mindenkinek!' });
    }
  });
  $('bankBox').addEventListener('click', (e) => {
    const chip = e.target.closest('[data-bank-side]');
    if (chip && !chip.disabled) {
      const side = chip.getAttribute('data-bank-side');
      const resource = chip.getAttribute('data-resource');
      if (side === 'give') tradeSelection.bankGive = resource;
      else tradeSelection.bankWant = resource;
      updateTradeButtons();
      return;
    }
    if (e.target.closest('#bankTradeBtn')) {
      sendAction({
        type: 'bankTrade',
        giveResource: tradeSelection.bankGive,
        wantResource: tradeSelection.bankWant,
      }, { successMessage: 'Csere kész a bankkal!' });
    }
  });
  $('devCardsBox').addEventListener('click', (e) => {
    if (e.target.closest('#buyDevCardBtn')) {
      sendAction({ type: 'buyDevCard' }, { successMessage: '🃏 Fejlesztési kártyát vásároltál!' });
      return;
    }
    const pick = e.target.closest('[data-dev-pick]');
    if (pick && devChoice) {
      const need = devChoice.mode === 'yearOfPlenty' ? 2 : 1;
      if (devChoice.picks.length < need) devChoice.picks.push(pick.getAttribute('data-dev-pick'));
      else if (need === 1) devChoice.picks = [pick.getAttribute('data-dev-pick')];
      renderDevCards();
      return;
    }
    if (e.target.closest('[data-dev-cancel]')) {
      devChoice = null;
      renderDevCards();
      return;
    }
    const confirm = e.target.closest('[data-dev-confirm]');
    if (confirm && devChoice) {
      const action = devChoice.mode === 'yearOfPlenty'
        ? { type: 'playDevCard', cardId: devChoice.cardId, resources: devChoice.picks }
        : { type: 'playDevCard', cardId: devChoice.cardId, resource: devChoice.picks[0] };
      devChoice = null;
      sendAction(action);
      return;
    }
    const play = e.target.closest('[data-dev-play]');
    if (play && !play.disabled) {
      const cardId = play.getAttribute('data-dev-play');
      const card = ((viewer() && viewer().devCards) || []).find((c) => String(c.id) === cardId);
      if (!card) return;
      if (card.type === 'yearOfPlenty' || card.type === 'monopoly') {
        devChoice = { cardId: card.id, mode: card.type, picks: [] };
        renderDevCards();
      } else if (card.type === 'roadBuilding') {
        buildMode = 'road';
        sendAction({ type: 'playDevCard', cardId: card.id },
          { successMessage: '🛣️ Építs 2 ingyen utat a táblán!' });
      } else {
        sendAction({ type: 'playDevCard', cardId: card.id });
      }
    }
  });
  $('discardList').addEventListener('click', (e) => {
    const step = e.target.closest('[data-discard-step]');
    if (!step || step.disabled) return;
    const [resource, delta] = step.getAttribute('data-discard-step').split(':');
    discardSelection[resource] = Math.max(0, (discardSelection[resource] || 0) + Number(delta));
    renderDiscard();
  });
  $('discardBtn').addEventListener('click', () => {
    const resources = {};
    for (const k of RES_ORDER) if (discardSelection[k]) resources[k] = discardSelection[k];
    sendAction({ type: 'discard', resources });
  });
  $('tradeOfferBox').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-trade-action]');
    if (!btn || btn.disabled) return;
    const kind = btn.getAttribute('data-trade-action');
    if (kind === 'accept') sendAction({ type: 'respondTrade', accept: true });
    else if (kind === 'decline') sendAction({ type: 'respondTrade', accept: false });
    else if (kind === 'cancel') sendAction({ type: 'cancelTrade' });
  });

  // oldalsáv fülek
  document.querySelectorAll('[data-side-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setSideTab(btn.getAttribute('data-side-tab')));
  });
  setSideTab(sideTab);

  // hang: némítás + hangerő
  const muteBtn = $('soundMuteBtn');
  const volBtn = $('soundVolBtn');
  const popover = $('soundPopover');
  const syncSoundUi = () => {
    if (!window.GameSound) return;
    const s = window.GameSound.settings();
    muteBtn.textContent = s.muted ? '🔇' : '🔊';
    muteBtn.setAttribute('aria-label', s.muted ? 'Hang bekapcsolása' : 'Hang némítása');
    muteBtn.classList.toggle('muted', s.muted);
    $('musicVol').value = Math.round(s.music * 100);
    $('sfxVol').value = Math.round(s.sfx * 100);
  };
  muteBtn.addEventListener('click', () => {
    if (!window.GameSound) return;
    window.GameSound.setMuted(!window.GameSound.isMuted());
    syncSoundUi();
    if (!window.GameSound.isMuted()) playSound('accept');
  });
  volBtn.addEventListener('click', () => { popover.hidden = !popover.hidden; });
  document.addEventListener('pointerdown', (e) => {
    if (!popover.hidden && !e.target.closest('#soundPopover') && !e.target.closest('#soundVolBtn')) {
      popover.hidden = true;
    }
  });
  $('musicVol').addEventListener('input', (e) => {
    if (window.GameSound) window.GameSound.setMusicVolume(Number(e.target.value) / 100);
  });
  $('sfxVol').addEventListener('input', (e) => {
    if (window.GameSound) window.GameSound.setSfxVolume(Number(e.target.value) / 100);
  });
  $('sfxVol').addEventListener('change', () => playSound('offer'));
  syncSoundUi();

  // modalok
  const openRules = () => { $('rulesModal').hidden = false; };
  $('rulesTopBtn').addEventListener('click', openRules);
  $('gameRulesBtn').addEventListener('click', openRules);
  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $(btn.getAttribute('data-close-modal')).hidden = true;
    });
  });
  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop && backdrop.id !== 'discardModal') backdrop.hidden = true;
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop').forEach((m) => { if (m.id !== 'discardModal') m.hidden = true; });
    }
  });
  $('victimList').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-victim-id]');
    if (!btn || pendingRobberTileId == null) return;
    const rawId = btn.getAttribute('data-victim-id');
    const victim = players().find((p) => sameId(p.id, rawId));
    $('victimModal').hidden = true;
    sendAction({
      type: 'moveRobber',
      tileId: pendingRobberTileId,
      victimId: victim ? victim.id : rawId,
    });
    pendingRobberTileId = null;
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && session && state) schedulePoll(250);
    else schedulePoll();
  });
  window.addEventListener('online', () => {
    setConn(null);
    if (session && state) schedulePoll(250);
  });
  window.addEventListener('offline', () => setConn('⚠️ Nincs internetkapcsolat', true));
}

/* ================= inicializálás ================= */
function init() {
  $('homeRulesBody').innerHTML = RULES_HTML;
  $('rulesModalBody').innerHTML = RULES_HTML;

  let savedName = '';
  try { savedName = localStorage.getItem(NAME_KEY) || ''; } catch (e) { /* ignore */ }
  if (savedName) $('nameInput').value = savedName;
  else if (session && session.name) $('nameInput').value = session.name;

  const params = new URLSearchParams(window.location.search);
  const roomParam = params.get('room') || params.get('code');
  if (roomParam) {
    $('codeInput').value = roomParam.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 12);
    $('homeHint').textContent = '🔑 Meghívóval érkeztél: a szobakód már ki van töltve, csak a neved kell a csatlakozáshoz!';
  }

  if (window.Board3D) {
    const ok3d = Board3D.init($('board3d'),
      (kind, id) => handleBoardPick(kind, id),
      (pct) => { const el = $('zoomLevel'); if (el) el.textContent = pct + '%'; });
    if (ok3d) { $('boardSvg').hidden = true; }
    else { $('board3d').hidden = true; $('boardSvg').hidden = false; }
  } else {
    $('board3d').hidden = true; $('boardSvg').hidden = false;
  }
  bindEvents();
  view = 'home';
  render();
  if (roomParam && !$('nameInput').value) $('nameInput').focus();
}
init();
