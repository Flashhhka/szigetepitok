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
  finished: '🏆 Játék vége',
};
const PALETTE = ['#ef4444', '#3b82f6', '#f59e0b', '#a855f7', '#22c55e', '#ec4899'];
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
  és hosszabbnak kell lennie mindenki másénál).</p>
  <h3>🏗️ Kezdés</h3>
  <p>A játék elején mindenki két házat és két utat helyez el ingyen, a második kör fordított sorrendben zajlik.
  A második ház mellől azonnal megkapod a szomszédos mezők nyersanyagait. Két épület között mindig legalább
  egy üres kereszteződésnek kell maradnia (távolságszabály).</p>
  <h3>🎲 Kör menete</h3>
  <ul>
    <li><strong>Dobás:</strong> a köröd elején dobsz két kockával. Minden játékos kap nyersanyagot azokról a
    mezőkről, amelyek száma megegyezik a dobott összeggel, és amelyek mellett háza (1 db) vagy városa (2 db) áll.
    A számjelvény alatti pontok mutatják, milyen gyakran jön ki az adott szám – a 6 és a 8 a legértékesebb.</li>
    <li><strong>Építés és kereskedelem:</strong> ezután építhetsz és kereskedhetsz, akár többször is, amíg van nyersanyagod.</li>
    <li><strong>Kör vége:</strong> ha kész vagy, add tovább a kört.</li>
  </ul>
  <h3>🦹 A hetes és a rabló</h3>
  <p>Ha 7-est dobsz, nem termelődik nyersanyag. Akinek 7-nél több kártyája van, a felét (lefelé kerekítve) elveszíti.
  A dobó ezután áthelyezi a rablót egy másik mezőre – az a mező addig nem termel, amíg a rabló ott áll –,
  és ellop egy véletlen nyersanyagkártyát egy olyan játékostól, akinek épülete van a mező mellett.</p>
  <h3>🔨 Építési költségek</h3>
  <p class="cost-line">
    <span>🛤️ <strong>Út:</strong> 1 🌲 fa + 1 🧱 agyag</span>
    <span>🏠 <strong>Ház:</strong> 1 🌲 fa + 1 🧱 agyag + 1 🌾 gabona + 1 🐑 gyapjú</span>
    <span>🏰 <strong>Város:</strong> 2 🌾 gabona + 3 ⛏️ érc (saját ház helyére)</span>
  </p>
  <ul>
    <li>Út csak a saját utadhoz vagy épületedhez csatlakozva építhető, ellenfél épületén nem vezethet át.</li>
    <li>Ház csak a saját utad menti kereszteződésre építhető, betartva a távolságszabályt.</li>
    <li>Legfeljebb 15 utad, 5 házad és 4 városod lehet egyszerre.</li>
  </ul>
  <h3>🤝 Kereskedelem</h3>
  <p>A saját körödben ajánlatot küldhetsz a többieknek (pl. adsz 2 fát 1 ércért), amit bárki elfogadhat.
  A bankkal bármikor cserélhetsz <strong>4 : 1</strong> arányban: 4 egyforma nyersanyagért 1 tetszőlegeset kapsz.</p>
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
function playerColor(player) {
  if (!player) return '#94a3b8';
  const c = player.color;
  if (typeof c === 'string') {
    if (/^#[0-9a-f]{3,8}$/i.test(c.trim())) return c.trim();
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
  const r = Math.round(((n >> 16) & 255) * factor);
  const g = Math.round(((n >> 8) & 255) * factor);
  const b = Math.round((n & 255) * factor);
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
  if (!state || state.phase !== 'main') return { enabled: false, reason: 'Építeni a dobás után, a saját körödben lehet.' };
  if (!isMyTurn()) return { enabled: false, reason: 'Most ' + playerName(turnPlayerId()) + ' köre van.' };
  if (actionInFlight) return { enabled: false, reason: 'Egy pillanat…' };
  const counts = pieceCounts(viewerId());
  if (counts[mode] >= PIECE_LIMITS[mode]) {
    return { enabled: false, reason: 'Nincs több ' + BUILD_LABEL[mode].toLowerCase() + 'darabod (' + PIECE_LIMITS[mode] + ' a maximum).' };
  }
  if (!canAfford(COSTS[mode])) return { enabled: false, reason: 'Nincs elég nyersanyagod ' + BUILD_LABEL[mode].toLowerCase() + ' építéséhez.' };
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
  return verts.slice().sort((a, b) =>
    Math.atan2(a.y - tile.y, a.x - tile.x) - Math.atan2(b.y - tile.y, b.x - tile.x));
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

function tileDecor(tile, u) {
  const rnd = seededRandom(tile.id + ':' + tile.q + ':' + tile.r + ':' + tile.resource);
  const cx = tile.x; const cy = tile.y;
  const at = (dx, dy) => [cx + dx * u, cy + dy * u];
  let s = '';
  const tree = (dx, dy, scale, tone) => {
    const [x, y] = at(dx, dy);
    const w = 9 * scale * u; const h = 17 * scale * u;
    return '<g>' +
      '<rect x="' + f(x - 1.4 * u) + '" y="' + f(y + h * 0.32) + '" width="' + f(2.8 * u) + '" height="' + f(5 * u) + '" rx="' + f(u) + '" fill="#5b3a1e"/>' +
      '<polygon points="' + f(x) + ',' + f(y - h * 0.72) + ' ' + f(x - w) + ',' + f(y + h * 0.38) + ' ' + f(x + w) + ',' + f(y + h * 0.38) + '" fill="' + tone + '"/>' +
      '<polygon points="' + f(x) + ',' + f(y - h * 0.95) + ' ' + f(x - w * 0.68) + ',' + f(y - h * 0.05) + ' ' + f(x + w * 0.68) + ',' + f(y - h * 0.05) + '" fill="' + tone + '" opacity="0.88"/>' +
      '</g>';
  };
  const sheep = (dx, dy, flip) => {
    const [x, y] = at(dx, dy);
    const d = flip ? -1 : 1;
    return '<g>' +
      '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(8.5 * u) + '" ry="' + f(6 * u) + '" fill="#f8fafc"/>' +
      '<circle cx="' + f(x - 4 * u) + '" cy="' + f(y - 3.4 * u) + '" r="' + f(4.4 * u) + '" fill="#ffffff"/>' +
      '<circle cx="' + f(x + 3.4 * u) + '" cy="' + f(y - 3.8 * u) + '" r="' + f(4.8 * u) + '" fill="#ffffff"/>' +
      '<ellipse cx="' + f(x + d * 9.4 * u) + '" cy="' + f(y - 1.6 * u) + '" rx="' + f(3.6 * u) + '" ry="' + f(2.9 * u) + '" fill="#334155"/>' +
      '<circle cx="' + f(x + d * 10.2 * u) + '" cy="' + f(y - 2.2 * u) + '" r="' + f(0.85 * u) + '" fill="#fff"/>' +
      '<rect x="' + f(x - 5.4 * u) + '" y="' + f(y + 4.6 * u) + '" width="' + f(2 * u) + '" height="' + f(4.6 * u) + '" fill="#475569"/>' +
      '<rect x="' + f(x + 3.6 * u) + '" y="' + f(y + 4.6 * u) + '" width="' + f(2 * u) + '" height="' + f(4.6 * u) + '" fill="#475569"/>' +
      '</g>';
  };
  const wheat = (dx, dy, lean) => {
    const [x, y] = at(dx, dy);
    let g = '<path d="M' + f(x) + ' ' + f(y + 11 * u) + ' Q' + f(x + lean * u) + ' ' + f(y) + ' ' + f(x + lean * 1.7 * u) + ' ' + f(y - 13 * u) +
      '" fill="none" stroke="#b45309" style="stroke-width:' + f(1.7 * u) + '" stroke-linecap="round"/>';
    for (let i = 0; i < 4; i += 1) {
      const gy = y - (4 + i * 3.1) * u;
      const gx = x + lean * (0.7 + i * 0.32) * u;
      g += '<ellipse cx="' + f(gx - 3 * u) + '" cy="' + f(gy) + '" rx="' + f(3.4 * u) + '" ry="' + f(1.9 * u) + '" fill="#fbbf24" transform="rotate(-38 ' + f(gx - 3 * u) + ' ' + f(gy) + ')"/>' +
           '<ellipse cx="' + f(gx + 3 * u) + '" cy="' + f(gy) + '" rx="' + f(3.4 * u) + '" ry="' + f(1.9 * u) + '" fill="#f59e0b" transform="rotate(38 ' + f(gx + 3 * u) + ' ' + f(gy) + ')"/>';
    }
    return g;
  };

  if (tile.resource === 'wood') {
    const tones = ['#14532d', '#166534', '#15803d', '#1b6b3a'];
    const spots = [[-27, -18, 1.05], [24, -22, 0.95], [-31, 12, 0.9], [29, 10, 1.1], [-8, -30, 0.8], [6, 27, 0.85], [-22, 27, 0.75]];
    spots.forEach((sp, i) => { s += tree(sp[0] + (rnd() - 0.5) * 5, sp[1] + (rnd() - 0.5) * 5, sp[2], tones[i % tones.length]); });
  } else if (tile.resource === 'clay') {
    // teraszos agyagbánya
    const layers = [
      [-34, 22, 68, 13, '#9a3d1e'], [-29, 11, 58, 12, '#b34a24'],
      [-23, 0, 46, 12, '#c75b32'], [-16, -11, 32, 11, '#d97742'],
    ];
    layers.forEach((L) => {
      const [x, y] = at(L[0], L[1]);
      s += '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(L[2] * u) + '" height="' + f(L[3] * u) + '" rx="' + f(3 * u) + '" fill="' + L[4] + '"/>';
    });
    for (let i = 0; i < 7; i += 1) {
      const [x, y] = at(-28 + rnd() * 56, -24 + rnd() * 14);
      s += '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f((1.6 + rnd() * 2) * u) + '" fill="#7c2d12" opacity="0.75"/>';
    }
    const [bx, by] = at(20, -20);
    s += '<g stroke="#5b3a1e" style="stroke-width:' + f(2 * u) + '" stroke-linecap="round">' +
      '<line x1="' + f(bx - 7 * u) + '" y1="' + f(by + 6 * u) + '" x2="' + f(bx + 5 * u) + '" y2="' + f(by - 6 * u) + '"/>' +
      '<path d="M' + f(bx + 1 * u) + ' ' + f(by - 9 * u) + ' q' + f(7 * u) + ' ' + f(-2 * u) + ' ' + f(8 * u) + ' ' + f(4 * u) + '" fill="none"/></g>';
  } else if (tile.resource === 'grain') {
    for (let row = 0; row < 3; row += 1) {
      const [x1, y1] = at(-36, 16 + row * 10);
      const [x2] = at(36, 0);
      s += '<path d="M' + f(x1) + ' ' + f(y1) + ' Q' + f(cx) + ' ' + f(y1 - 7 * u) + ' ' + f(x2) + ' ' + f(y1) +
        '" fill="none" stroke="rgba(146,64,14,.5)" style="stroke-width:' + f(2 * u) + '"/>';
    }
    const spots = [[-28, -14], [-15, -24], [16, -24], [29, -13], [-30, 8], [31, 9], [0, -31]];
    spots.forEach((sp, i) => { s += wheat(sp[0] + (rnd() - 0.5) * 4, sp[1], i % 2 ? 3.4 : -3.4); });
  } else if (tile.resource === 'wool') {
    for (let i = 0; i < 9; i += 1) {
      const [x, y] = at(-34 + rnd() * 68, -30 + rnd() * 60);
      s += '<path d="M' + f(x) + ' ' + f(y) + ' q' + f(1.6 * u) + ' ' + f(-5 * u) + ' ' + f(3.4 * u) + ' ' + f(-5.4 * u) +
        ' M' + f(x + 3 * u) + ' ' + f(y) + ' q' + f(0.4 * u) + ' ' + f(-5.4 * u) + ' ' + f(-1.6 * u) + ' ' + f(-6.4 * u) +
        '" fill="none" stroke="rgba(21,101,52,.65)" style="stroke-width:' + f(1.5 * u) + '" stroke-linecap="round"/>';
    }
    s += sheep(-23, -17, false) + sheep(22, -8, true) + sheep(-6, 24, false);
  } else if (tile.resource === 'ore') {
    const peak = (dx, base, w, h, tone) => {
      const [x, y] = at(dx, base);
      return '<polygon points="' + f(x - w * u) + ',' + f(y) + ' ' + f(x) + ',' + f(y - h * u) + ' ' + f(x + w * u) + ',' + f(y) + '" fill="' + tone + '"/>' +
        '<polygon points="' + f(x - w * 0.34 * u) + ',' + f(y - h * 0.66 * u) + ' ' + f(x) + ',' + f(y - h * u) + ' ' + f(x + w * 0.34 * u) + ',' + f(y - h * 0.66 * u) +
        ' ' + f(x + w * 0.14 * u) + ',' + f(y - h * 0.56 * u) + ' ' + f(x) + ',' + f(y - h * 0.66 * u) + ' ' + f(x - w * 0.14 * u) + ',' + f(y - h * 0.56 * u) + '" fill="#f8fafc"/>';
    };
    s += peak(-19, 26, 24, 46, '#475569') + peak(17, 28, 27, 56, '#5b6b80') + peak(0, 30, 20, 34, '#64748b');
    for (let i = 0; i < 5; i += 1) {
      const [x, y] = at(-30 + rnd() * 60, 18 + rnd() * 14);
      s += '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f((1.4 + rnd() * 1.8) * u) + '" fill="#cbd5e1" opacity="0.8"/>';
    }
  } else { // desert
    for (let i = 0; i < 3; i += 1) {
      const [x1, y1] = at(-38, -6 + i * 15);
      const [x2] = at(38, 0);
      s += '<path d="M' + f(x1) + ' ' + f(y1) + ' Q' + f(cx - 14 * u) + ' ' + f(y1 - 13 * u) + ' ' + f(cx + 6 * u) + ' ' + f(y1) +
        ' T' + f(x2) + ' ' + f(y1) + '" fill="none" stroke="rgba(180,120,40,.55)" style="stroke-width:' + f(2.4 * u) + '" stroke-linecap="round"/>';
    }
    const [x, y] = at(24, 12);
    s += '<g fill="#15803d">' +
      '<rect x="' + f(x - 2.6 * u) + '" y="' + f(y - 17 * u) + '" width="' + f(5.2 * u) + '" height="' + f(24 * u) + '" rx="' + f(2.6 * u) + '"/>' +
      '<rect x="' + f(x - 10 * u) + '" y="' + f(y - 11 * u) + '" width="' + f(4.4 * u) + '" height="' + f(11 * u) + '" rx="' + f(2.2 * u) + '"/>' +
      '<rect x="' + f(x - 10 * u) + '" y="' + f(y - 4.5 * u) + '" width="' + f(8 * u) + '" height="' + f(4.2 * u) + '" rx="' + f(2.1 * u) + '"/>' +
      '<rect x="' + f(x + 5.6 * u) + '" y="' + f(y - 14 * u) + '" width="' + f(4.4 * u) + '" height="' + f(12 * u) + '" rx="' + f(2.2 * u) + '"/>' +
      '<rect x="' + f(x + 2 * u) + '" y="' + f(y - 6.5 * u) + '" width="' + f(8 * u) + '" height="' + f(4.2 * u) + '" rx="' + f(2.1 * u) + '"/>' +
      '</g>';
    const [sx, sy] = at(-25, -24);
    s += '<circle cx="' + f(sx) + '" cy="' + f(sy) + '" r="' + f(7 * u) + '" fill="#fde68a" opacity="0.95"/>' +
      '<circle cx="' + f(sx) + '" cy="' + f(sy) + '" r="' + f(10.5 * u) + '" fill="none" stroke="rgba(253,230,138,.55)" style="stroke-width:' + f(2 * u) + '"/>';
  }
  return s;
}

function buildingSvg(x, y, color, type, u, ghost) {
  const dark = darken(color, 0.62);
  const light = darken(color, 1.18);
  const op = ghost ? ' opacity="0.85"' : '';
  if (type === 'city') {
    return '<g class="building"' + op + '>' +
      '<rect x="' + f(x - 11 * u) + '" y="' + f(y - 8 * u) + '" width="' + f(22 * u) + '" height="' + f(18 * u) + '" rx="' + f(2 * u) + '" fill="' + color + '" stroke="#fff" style="stroke-width:' + f(1.7 * u) + '"/>' +
      '<rect x="' + f(x - 5.5 * u) + '" y="' + f(y - 22 * u) + '" width="' + f(11 * u) + '" height="' + f(16 * u) + '" rx="' + f(1.6 * u) + '" fill="' + light + '" stroke="#fff" style="stroke-width:' + f(1.7 * u) + '"/>' +
      '<rect x="' + f(x - 7.5 * u) + '" y="' + f(y - 26 * u) + '" width="' + f(4 * u) + '" height="' + f(5.5 * u) + '" fill="' + dark + '"/>' +
      '<rect x="' + f(x - 2 * u) + '" y="' + f(y - 26 * u) + '" width="' + f(4 * u) + '" height="' + f(5.5 * u) + '" fill="' + dark + '"/>' +
      '<rect x="' + f(x + 3.5 * u) + '" y="' + f(y - 26 * u) + '" width="' + f(4 * u) + '" height="' + f(5.5 * u) + '" fill="' + dark + '"/>' +
      '<line x1="' + f(x) + '" y1="' + f(y - 26 * u) + '" x2="' + f(x) + '" y2="' + f(y - 35 * u) + '" stroke="#e2e8f0" style="stroke-width:' + f(1.6 * u) + '"/>' +
      '<polygon points="' + f(x) + ',' + f(y - 35 * u) + ' ' + f(x + 10 * u) + ',' + f(y - 31.5 * u) + ' ' + f(x) + ',' + f(y - 28 * u) + '" fill="#fbbf24" stroke="#92400e" style="stroke-width:' + f(0.8 * u) + '"/>' +
      '<rect x="' + f(x - 3 * u) + '" y="' + f(y - 17 * u) + '" width="' + f(6 * u) + '" height="' + f(7 * u) + '" rx="' + f(2.6 * u) + '" fill="#fde68a"/>' +
      '<rect x="' + f(x - 8.4 * u) + '" y="' + f(y - 3 * u) + '" width="' + f(5 * u) + '" height="' + f(5 * u) + '" rx="' + f(u) + '" fill="#fde68a"/>' +
      '<rect x="' + f(x + 3.4 * u) + '" y="' + f(y - 3 * u) + '" width="' + f(5 * u) + '" height="' + f(5 * u) + '" rx="' + f(u) + '" fill="#fde68a"/>' +
      '<path d="M' + f(x - 3.4 * u) + ' ' + f(y + 10 * u) + ' v' + f(-6.5 * u) + ' a' + f(3.4 * u) + ' ' + f(3.4 * u) + ' 0 0 1 ' + f(6.8 * u) + ' 0 v' + f(6.5 * u) + ' z" fill="' + dark + '"/>' +
      '</g>';
  }
  return '<g class="building"' + op + '>' +
    '<rect x="' + f(x - 9 * u) + '" y="' + f(y - 4 * u) + '" width="' + f(18 * u) + '" height="' + f(14 * u) + '" rx="' + f(1.8 * u) + '" fill="' + color + '" stroke="#fff" style="stroke-width:' + f(1.7 * u) + '"/>' +
    '<polygon points="' + f(x - 12 * u) + ',' + f(y - 3 * u) + ' ' + f(x) + ',' + f(y - 16 * u) + ' ' + f(x + 12 * u) + ',' + f(y - 3 * u) + '" fill="' + dark + '" stroke="#fff" style="stroke-width:' + f(1.7 * u) + '" stroke-linejoin="round"/>' +
    '<rect x="' + f(x + 4.6 * u) + '" y="' + f(y - 14.5 * u) + '" width="' + f(3.6 * u) + '" height="' + f(6 * u) + '" fill="' + dark + '"/>' +
    '<rect x="' + f(x - 6.8 * u) + '" y="' + f(y + 0.5 * u) + '" width="' + f(5.2 * u) + '" height="' + f(5.2 * u) + '" rx="' + f(u) + '" fill="#fde68a"/>' +
    '<path d="M' + f(x + 1.2 * u) + ' ' + f(y + 10 * u) + ' v' + f(-6 * u) + ' a' + f(3 * u) + ' ' + f(3 * u) + ' 0 0 1 ' + f(6 * u) + ' 0 v' + f(6 * u) + ' z" fill="' + dark + '"/>' +
    '</g>';
}

function robberSvg(x, y, u) {
  return '<g class="robber-pawn">' +
    '<ellipse cx="' + f(x) + '" cy="' + f(y + 13 * u) + '" rx="' + f(10 * u) + '" ry="' + f(3.6 * u) + '" fill="rgba(0,0,0,.45)"/>' +
    '<path d="M' + f(x - 8.5 * u) + ' ' + f(y + 13 * u) + ' q' + f(1 * u) + ' ' + f(-15 * u) + ' ' + f(8.5 * u) + ' ' + f(-15 * u) +
      ' q' + f(7.5 * u) + ' 0 ' + f(8.5 * u) + ' ' + f(15 * u) + ' z" fill="#1e293b" stroke="#f8fafc" style="stroke-width:' + f(1.8 * u) + '"/>' +
    '<circle cx="' + f(x) + '" cy="' + f(y - 8.5 * u) + '" r="' + f(7.6 * u) + '" fill="#1e293b" stroke="#f8fafc" style="stroke-width:' + f(1.8 * u) + '"/>' +
    '<rect x="' + f(x - 7.6 * u) + '" y="' + f(y - 11.4 * u) + '" width="' + f(15.2 * u) + '" height="' + f(5 * u) + '" rx="' + f(2.4 * u) + '" fill="#0f172a"/>' +
    '<circle cx="' + f(x - 2.8 * u) + '" cy="' + f(y - 8.8 * u) + '" r="' + f(1.25 * u) + '" fill="#fbbf24"/>' +
    '<circle cx="' + f(x + 2.8 * u) + '" cy="' + f(y - 8.8 * u) + '" r="' + f(1.25 * u) + '" fill="#fbbf24"/>' +
    '<text x="' + f(x) + '" y="' + f(y + 8.6 * u) + '" text-anchor="middle" font-size="' + f(10.5 * u) + '">🦹</text>' +
    '</g>';
}

function renderBoard() {
  const svg = $('boardSvg');
  const b = board();
  if (!b.tiles.length || !b.vertices.length) {
    svg.setAttribute('viewBox', '0 0 100 60');
    svg.innerHTML = '<text x="50" y="32" text-anchor="middle" fill="#9fc3d4" font-size="7">A tábla betöltése…</text>';
    return;
  }
  const radii = b.tiles.map(tileRadius).sort((x, y) => x - y);
  const R = radii[Math.floor(radii.length / 2)] || 50;
  const u = R / 50;
  const xs = b.vertices.map((v) => v.x).concat(b.tiles.map((t) => t.x));
  const ys = b.vertices.map((v) => v.y).concat(b.tiles.map((t) => t.y));
  const pad = R * 0.62;
  const minX = Math.min.apply(null, xs) - pad;
  const minY = Math.min.apply(null, ys) - pad;
  const w = Math.max.apply(null, xs) - Math.min.apply(null, xs) + pad * 2;
  const h = Math.max.apply(null, ys) - Math.min.apply(null, ys) + pad * 2;
  svg.setAttribute('viewBox', f(minX) + ' ' + f(minY) + ' ' + f(w) + ' ' + f(h));

  const producing = new Set(((state.dice && state.dice.producingTileIds) || []).map(String));
  const robberPhaseMine = state.phase === 'robber' && isMyTurn() && !actionInFlight;
  let legalVertices = [];
  let legalEdges = [];
  let ghostType = 'house';
  if (!actionInFlight && isMyTurn()) {
    if (state.phase === 'setup') {
      if (setupStep() === 'house') legalVertices = legalHouseVertices();
      else legalEdges = legalRoadEdges();
    } else if (state.phase === 'main' && buildMode) {
      if (buildMode === 'road') legalEdges = legalRoadEdges();
      else { legalVertices = legalForMode(buildMode); ghostType = buildMode === 'city' ? 'city' : 'house'; }
    }
  }
  const myColor = playerColor(viewer());

  let s = '<defs>' +
    '<radialGradient id="seaGrad" cx="50%" cy="42%" r="75%">' +
    '<stop offset="0%" stop-color="#0a4266"/><stop offset="62%" stop-color="#06304e"/><stop offset="100%" stop-color="#041e33"/>' +
    '</radialGradient>' +
    '<linearGradient id="grad-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#2e7d46"/><stop offset="100%" stop-color="#17452a"/></linearGradient>' +
    '<linearGradient id="grad-clay" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#cf6a3e"/><stop offset="100%" stop-color="#8f3c1d"/></linearGradient>' +
    '<linearGradient id="grad-grain" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e9c84a"/><stop offset="100%" stop-color="#b8860f"/></linearGradient>' +
    '<linearGradient id="grad-wool" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7fb84e"/><stop offset="100%" stop-color="#4a7a2c"/></linearGradient>' +
    '<linearGradient id="grad-ore" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7d8ea3"/><stop offset="100%" stop-color="#46566b"/></linearGradient>' +
    '<linearGradient id="grad-desert" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ecd28c"/><stop offset="100%" stop-color="#cda856"/></linearGradient>';
  b.tiles.forEach((tile) => {
    const pts = tileVertices(tile).map((v) => f(v.x) + ',' + f(v.y)).join(' ');
    s += '<clipPath id="clip-' + escapeHtml(tile.id) + '"><polygon points="' + pts + '"/></clipPath>';
  });
  s += '</defs>';

  // tenger + hullámok
  s += '<rect x="' + f(minX) + '" y="' + f(minY) + '" width="' + f(w) + '" height="' + f(h) + '" rx="' + f(18 * u) + '" fill="url(#seaGrad)"/>';
  const seaRnd = seededRandom('sea:' + state.code);
  for (let i = 0; i < 26; i += 1) {
    const x = minX + seaRnd() * w;
    const y = minY + seaRnd() * h;
    const len = (9 + seaRnd() * 13) * u;
    s += '<path d="M' + f(x) + ' ' + f(y) + ' q' + f(len / 4) + ' ' + f(-3.4 * u) + ' ' + f(len / 2) + ' 0 t' + f(len / 2) + ' 0" fill="none" stroke="rgba(125,211,252,.28)" style="stroke-width:' + f(1.7 * u) + '" stroke-linecap="round"/>';
  }

  // homokos partvonal (halo minden mező alatt)
  b.tiles.forEach((tile) => {
    const pts = tileVertices(tile).map((v) => {
      const dx = v.x - tile.x; const dy = v.y - tile.y;
      return f(tile.x + dx * 1.1) + ',' + f(tile.y + dy * 1.1);
    }).join(' ');
    s += '<polygon points="' + pts + '" fill="#d9b878" opacity="0.30" stroke="rgba(217,184,120,.45)" style="stroke-width:' + f(2 * u) + '" stroke-linejoin="round"/>';
  });

  // mezők
  b.tiles.forEach((tile) => {
    const verts = tileVertices(tile);
    const pts = verts.map((v) => f(v.x) + ',' + f(v.y)).join(' ');
    const innerPts = verts.map((v) => f(tile.x + (v.x - tile.x) * 0.93) + ',' + f(tile.y + (v.y - tile.y) * 0.93)).join(' ');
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
      '<polygon class="tile-hex" points="' + pts + '" fill="url(#grad-' + resKey + ')" style="stroke-width:' + f(2.4 * u) + '"/>' +
      '<g clip-path="url(#clip-' + escapeHtml(tile.id) + ')">' + tileDecor(tile, u) + '</g>' +
      '<polygon class="tile-frame" points="' + innerPts + '" style="stroke-width:' + f(1.1 * u) + '"/>';
    if (tile.number) {
      const hot = tile.number === 6 || tile.number === 8;
      const pips = 6 - Math.abs(7 - tile.number);
      s += '<g class="number-badge' + (hot ? ' hot' : '') + '">' +
        '<circle cx="' + f(tile.x) + '" cy="' + f(tile.y) + '" r="' + f(14.5 * u) + '" style="stroke-width:' + f(1.7 * u) + '"/>' +
        '<text x="' + f(tile.x) + '" y="' + f(tile.y - 2.6 * u) + '" font-size="' + f(16 * u) + '">' + escapeHtml(tile.number) + '</text>';
      const spread = 4.6 * u;
      for (let i = 0; i < pips; i += 1) {
        const px = tile.x + (i - (pips - 1) / 2) * spread;
        s += '<circle class="pip" cx="' + f(px) + '" cy="' + f(tile.y + 8.2 * u) + '" r="' + f(1.65 * u) + '"/>';
      }
      s += '</g>';
    }
    s += '</g>';
  });

  // üres élek halványan
  b.edges.forEach((e) => {
    const a = vertexById(e.vertexIds[0]); const c = vertexById(e.vertexIds[1]);
    if (!a || !c) return;
    s += '<line x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" stroke="rgba(255,255,255,.15)" style="stroke-width:' + f(2.6 * u) + '" stroke-linecap="round" pointer-events="none"/>';
  });

  // legális út-helyek (glow)
  legalEdges.forEach((eid) => {
    const e = edgeById(eid);
    if (!e) return;
    const a = vertexById(e.vertexIds[0]); const c = vertexById(e.vertexIds[1]);
    if (!a || !c) return;
    s += '<g class="legal-road" data-kind="edge" data-id="' + escapeHtml(e.id) +
      '" tabindex="0" role="button" aria-label="Út építése ide">' +
      '<title>Ide építhetsz utat</title>' +
      '<line x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" stroke="transparent" style="stroke-width:' + f(26 * u) + '" stroke-linecap="round"/>' +
      '<line class="glow-line" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" style="stroke-width:' + f(6 * u) + ';stroke-dasharray:' + f(6 * u) + ' ' + f(5 * u) + '"/>' +
      '</g>';
  });

  // megépített utak
  (state.roads || []).forEach((r) => {
    const e = edgeById(r.edgeId);
    if (!e) return;
    const a = vertexById(e.vertexIds[0]); const c = vertexById(e.vertexIds[1]);
    if (!a || !c) return;
    const color = playerColor(playerById(r.playerId));
    s += '<line class="road-casing" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" style="stroke-width:' + f(11.5 * u) + '"/>' +
      '<line class="road-line" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" stroke="' + color + '" style="stroke-width:' + f(7.6 * u) + '"/>';
  });

  // épületek
  (state.buildings || []).forEach((bd) => {
    const v = vertexById(bd.vertexId);
    if (!v) return;
    const owner = playerById(bd.playerId);
    s += '<g><title>' + escapeHtml((bd.type === 'city' ? '🏰 Város' : '🏠 Ház') + ' – ' + (owner ? owner.name : '')) + '</title>' +
      buildingSvg(v.x, v.y, playerColor(owner), bd.type, u, false) + '</g>';
  });

  // legális ház/város helyek (szellemépület)
  legalVertices.forEach((vid) => {
    const v = vertexById(vid);
    if (!v) return;
    s += '<g class="legal-vertex" data-kind="vertex" data-id="' + escapeHtml(v.id) +
      '" tabindex="0" role="button" aria-label="' +
      (ghostType === 'city' ? 'Város fejlesztése itt' : 'Ház építése ide') + '">' +
      '<title>' + (ghostType === 'city' ? 'Ezt a házat fejlesztheted várossá' : 'Ide építhetsz házat') + '</title>' +
      '<circle cx="' + f(v.x) + '" cy="' + f(v.y) + '" r="' + f(22 * u) + '" fill="transparent"/>' +
      '<circle class="ghost-ring" cx="' + f(v.x) + '" cy="' + f(v.y) + '" r="' + f(9.5 * u) + '" style="stroke-width:' + f(1.5 * u) + ';stroke-dasharray:' + f(3.2 * u) + ' ' + f(2.6 * u) + '"/>' +
      '<g class="ghost" transform="translate(' + f(v.x) + ' ' + f(v.y) + ') scale(0.62) translate(' + f(-v.x) + ' ' + f(-v.y) + ')">' + buildingSvg(v.x, v.y, myColor, ghostType, u, true) + '</g>' +
      '</g>';
  });

  // rabló
  const robberTile = tileById(state.robberTileId);
  if (robberTile) {
    s += robberSvg(robberTile.x + 21 * u, robberTile.y - 19 * u, u);
  }

  svg.innerHTML = s;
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
        ? { cls: '', text: '🎲 Te jössz! Dobj a kockákkal.' }
        : { cls: 'waiting', text: '⏳ ' + who + ' dobásra készül…' };
    case 'main':
      return me
        ? { cls: '', text: '🔨 A te köröd: építs, kereskedj, majd zárd le a kört.' }
        : { cls: 'waiting', text: '⏳ ' + who + ' köre van – épít és kereskedik…' };
    case 'robber':
      return me
        ? { cls: 'robber', text: '🦹 Hetes! Koppints egy mezőre, ahová a rablót teszed.' }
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
    const roadInfo = p.hasLongestRoad
      ? ' · 🛤️ leghosszabb út (+2)'
      : (typeof p.longestRoad === 'number' && p.longestRoad > 0 ? ' · 🛤️ út: ' + p.longestRoad : '');
    return '<div class="player-card' + (isCurrent ? ' current' : '') + '">' +
      '<span class="player-dot" style="background:' + playerColor(p) + '"></span>' +
      '<div class="pinfo">' +
        '<div class="pname">' + (isCurrent ? '<span class="turn-arrow">▶</span>' : '') +
          '<span class="name-text">' + escapeHtml(p.name) + '</span>' + playerTags(p) + '</div>' +
        '<div class="psub">🃏 ' + resourceTotal(p) + ' kártya · 🏠 ' + counts.house +
          ' · 🏰 ' + counts.city + ' · 🛤️ ' + counts.road + roadInfo + '</div>' +
      '</div>' +
      '<div class="pscore"><b>' + (p.points != null ? p.points : 0) + '</b><span>PONT</span></div>' +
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
    '<div class="hand-res ' + k + (res[k] === 0 ? ' zero' : '') + '">' +
      '<div class="hicon">' + RESOURCES[k].icon + '</div>' +
      '<div class="hcount">' + res[k] + '</div>' +
      '<div class="hname">' + RESOURCES[k].name + '</div>' +
    '</div>').join('');
  $('costHelper').innerHTML = ['road', 'house', 'city'].map((mode) => {
    const cost = COSTS[mode];
    const ready = canAfford(cost, res);
    const parts = Object.keys(cost).map((k) => {
      const ok = res[k] >= cost[k];
      return '<span class="cost-part ' + (ok ? 'ok' : 'missing') + '">' +
        RESOURCES[k].icon + ' ' + res[k] + '/' + cost[k] + ' ' + RESOURCES[k].name + '</span>';
    }).join('');
    return '<div class="cost-row"><span class="cost-name">' + BUILD_ICON[mode] + ' ' + BUILD_LABEL[mode] + '</span>' +
      '<span class="cost-parts">' + parts + '</span>' +
      '<span class="cost-state ' + (ready ? 'ready' : 'notready') + '">' +
      (ready ? '✔ megvan' : 'hiányzik') + '</span></div>';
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
        ? '🏗️ Kezdő ház: koppints egy szellemházra a táblán (ingyen van).'
        : '🛤️ Kezdő út: koppints egy világító szakaszra a házad mellett (ingyen van).')
      : '⏳ Kezdő építkezés zajlik – ' + playerName(turnPlayerId()) + ' jön.';
  } else if (state.phase === 'robber') {
    hint = isMyTurn()
      ? '🦹 Előbb tedd át a rablót egy másik mezőre a táblán.'
      : '🦹 ' + playerName(turnPlayerId()) + ' helyezi át a rablót.';
  } else if (buildMode && modeAvailability(buildMode).enabled) {
    hint = buildMode === 'road'
      ? '🛤️ Út mód: koppints egy világító szakaszra a táblán. Újra koppintva kikapcsolod.'
      : buildMode === 'house'
        ? '🏠 Ház mód: koppints egy szellemházra a táblán. Újra koppintva kikapcsolod.'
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

function fillResourceSelect(select, includeCounts) {
  const res = myResources();
  const current = select.value;
  select.innerHTML = RES_ORDER.map((k) =>
    '<option value="' + k + '">' + RESOURCES[k].icon + ' ' + RESOURCES[k].name +
    (includeCounts ? ' (' + res[k] + ' db)' : '') + '</option>').join('');
  select.value = RES_ORDER.includes(current) ? current : RES_ORDER[0];
}
function renderTrade() {
  fillResourceSelect($('giveResource'), true);
  fillResourceSelect($('wantResource'), true);
  fillResourceSelect($('bankGive'), true);
  fillResourceSelect($('bankWant'), true);

  const offer = normalizeOffer();
  const box = $('tradeOfferBox');
  if (offer && offer.giveResource && offer.wantResource) {
    const mine = sameId(offer.fromId, viewerId());
    const give = RESOURCES[offer.giveResource] || { name: offer.giveResource, icon: '' };
    const want = RESOURCES[offer.wantResource] || { name: offer.wantResource, icon: '' };
    const res = myResources();
    const canAccept = !mine && (res[offer.wantResource] || 0) >= offer.wantCount;
    const myResponse = (offer.raw.responses && typeof offer.raw.responses === 'object')
      ? offer.raw.responses[viewerId()] : null;
    let actions = '';
    if (!mine && myResponse && myResponse !== 'pending') {
      actions = '<p class="note">Már válaszoltál erre az ajánlatra – várunk a többiekre.</p>';
    } else if (mine) {
      actions = '<div class="offer-actions"><button class="btn btn-outline" type="button" data-trade-action="cancel"' +
        (actionInFlight ? ' disabled' : '') + '>↩️ Ajánlat visszavonása</button></div>' +
        '<p class="note">Várunk, ki fogadja el… Ha meggondoltad magad, vond vissza.</p>';
    } else {
      actions = '<div class="offer-actions">' +
        '<button class="btn btn-amber" type="button" data-trade-action="accept"' +
          (actionInFlight || !canAccept ? ' disabled' : '') + '>✔ Elfogadom</button>' +
        '<button class="btn btn-outline" type="button" data-trade-action="decline"' +
          (actionInFlight ? ' disabled' : '') + '>✖ Elutasítom</button></div>' +
        (canAccept ? '' : '<p class="note">Nincs elég ' + escapeHtml(want.name) + ' kártyád az elfogadáshoz.</p>');
    }
    box.innerHTML = '<div class="trade-offer"><p>📣 <strong>' + escapeHtml(playerName(offer.fromId)) + '</strong> ajánlata: ' +
      'ad <strong>' + offer.giveCount + ' ' + give.icon + ' ' + escapeHtml(give.name) + '</strong> kártyát, ' +
      'kér érte <strong>' + offer.wantCount + ' ' + want.icon + ' ' + escapeHtml(want.name) + '</strong> kártyát.</p>' +
      actions + '</div>';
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

  const giveRes = RES_ORDER.includes($('giveResource').value) ? $('giveResource').value : 'wood';
  const wantRes = RES_ORDER.includes($('wantResource').value) ? $('wantResource').value : 'ore';
  const giveCount = clampInt($('giveCount').value, 1, 9, 1);
  const wantCount = clampInt($('wantCount').value, 1, 9, 1);
  const createBtn = $('createTradeBtn');
  let createReason = '';
  if (!myMain) createReason = state.phase === 'main' ? 'Csak a saját körödben kereskedhetsz.' : 'Kereskedni a dobás után lehet.';
  else if (offer) createReason = 'Előbb zárd le a folyamatban lévő ajánlatot.';
  else if (giveRes === wantRes) createReason = 'Ugyanazt adnád, amit kérsz – válassz másik nyersanyagot.';
  else if ((res[giveRes] || 0) < giveCount) createReason = 'Nincs ' + giveCount + ' db ' + RESOURCES[giveRes].name + ' kártyád.';
  createBtn.disabled = !!createReason;
  createBtn.textContent = createReason || ('📣 Ajánlat: adok ' + giveCount + ' ' + RESOURCES[giveRes].icon +
    ' → kérek ' + wantCount + ' ' + RESOURCES[wantRes].icon);

  const bankGive = RES_ORDER.includes($('bankGive').value) ? $('bankGive').value : 'wood';
  const bankWant = RES_ORDER.includes($('bankWant').value) ? $('bankWant').value : 'ore';
  const bankBtn = $('bankTradeBtn');
  let bankReason = '';
  if (!myMain) bankReason = state.phase === 'main' ? 'Csak a saját körödben cserélhetsz.' : 'A bankkal a dobás után cserélhetsz.';
  else if (bankGive === bankWant) bankReason = 'Válassz másik nyersanyagot, amit kapni szeretnél.';
  else if ((res[bankGive] || 0) < 4) bankReason = '4 db ' + RESOURCES[bankGive].name + ' kell hozzá (neked ' + (res[bankGive] || 0) + ' van).';
  bankBtn.disabled = !!bankReason;
  bankBtn.textContent = bankReason || ('🏦 4 ' + RESOURCES[bankGive].icon + ' → 1 ' + RESOURCES[bankWant].icon + ' csere');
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
    return null; // ember válaszára várunk, a soron lévő bot nem léphet tovább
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
        $('boardSvg').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  });

  $('boardSvg').addEventListener('click', (e) => {
    const node = e.target.closest('[data-kind]');
    if (!node || !state || actionInFlight) return;
    const kind = node.getAttribute('data-kind');
    const rawId = node.getAttribute('data-id');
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
      } else if (state.phase === 'main' && buildMode === 'road') {
        sendAction({ type: 'buildRoad', edgeId: edge.id });
      }
    }
  });

  $('boardSvg').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const node = e.target.closest ? e.target.closest('[data-kind]') : null;
    if (!node) return;
    e.preventDefault();
    node.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  // kereskedelem
  ['giveResource', 'wantResource', 'giveCount', 'wantCount', 'bankGive', 'bankWant']
    .forEach((id) => {
      $(id).addEventListener('change', updateTradeButtons);
      $(id).addEventListener('input', updateTradeButtons);
    });
  $('createTradeBtn').addEventListener('click', () => {
    sendAction({
      type: 'createTrade',
      giveResource: $('giveResource').value,
      giveCount: clampInt($('giveCount').value, 1, 9, 1),
      wantResource: $('wantResource').value,
      wantCount: clampInt($('wantCount').value, 1, 9, 1),
    }, { successMessage: '📣 Ajánlat elküldve mindenkinek!' });
  });
  $('bankTradeBtn').addEventListener('click', () => {
    sendAction({
      type: 'bankTrade',
      giveResource: $('bankGive').value,
      wantResource: $('bankWant').value,
    }, { successMessage: '🏦 Csere kész a bankkal!' });
  });
  $('tradeOfferBox').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-trade-action]');
    if (!btn || btn.disabled) return;
    const kind = btn.getAttribute('data-trade-action');
    if (kind === 'accept') sendAction({ type: 'respondTrade', accept: true });
    else if (kind === 'decline') sendAction({ type: 'respondTrade', accept: false });
    else if (kind === 'cancel') sendAction({ type: 'cancelTrade' });
  });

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
      if (e.target === backdrop) backdrop.hidden = true;
    });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop').forEach((m) => { m.hidden = true; });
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
  ['giveResource', 'wantResource', 'bankGive', 'bankWant'].forEach((id) =>
    fillResourceSelect($(id), false));
  $('wantResource').value = 'ore';
  $('bankWant').value = 'ore';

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

  bindEvents();
  view = 'home';
  render();
  if (roomParam && !$('nameInput').value) $('nameInput').focus();
}
init();
