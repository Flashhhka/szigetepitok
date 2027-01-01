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
let tradeSelection = { giveResource:'wood', giveCount:1, wantResource:'ore', wantCount:1, bankGive:'wood', bankWant:'ore' };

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
  return verts.map((v) => Object.assign({}, v, { x: v.x, y: v.y * 0.84 })).sort((a, b) =>
    Math.atan2(a.y - tile.y * 0.84, a.x - tile.x) - Math.atan2(b.y - tile.y * 0.84, b.x - tile.x));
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

const BOARD_PROJ_Y = 0.9;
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
  const rnd = seededRandom(tile.id + ':' + tile.q + ':' + tile.r + ':' + tile.resource);
  const cx = tile.x;
  const cy = tile.y * BOARD_PROJ_Y;
  const at = (dx, dy) => [cx + dx * u, cy + dy * 0.88 * u];
  let s = '';

  const shadow = (dx, dy, rx, ry, opacity) => {
    const [x, y] = at(dx, dy);
    return '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(rx * u) + '" ry="' + f(ry * u) +
      '" fill="rgba(3,20,12,' + (opacity || 0.28) + ')"/>';
  };
  const rock = (dx, dy, scale, tone) => {
    const [x, y] = at(dx, dy);
    const w = 8 * scale * u; const h = 6 * scale * u;
    return shadow(dx + 1.5, dy + 2.5, 8 * scale, 2.4 * scale, 0.22) +
      '<polygon points="' + f(x - w) + ',' + f(y + h * 0.55) + ' ' + f(x - w * 0.45) + ',' + f(y - h * 0.55) +
      ' ' + f(x + w * 0.2) + ',' + f(y - h) + ' ' + f(x + w) + ',' + f(y + h * 0.45) +
      ' ' + f(x + w * 0.45) + ',' + f(y + h * 0.8) + ' ' + f(x - w * 0.35) + ',' + f(y + h * 0.8) +
      '" fill="' + (tone || '#64748b') + '"/>' +
      '<polygon points="' + f(x - w * 0.45) + ',' + f(y - h * 0.55) + ' ' + f(x + w * 0.2) + ',' + f(y - h) +
      ' ' + f(x + w * 0.35) + ',' + f(y + h * 0.25) + ' ' + f(x - w * 0.1) + ',' + f(y + h * 0.35) +
      '" fill="rgba(255,255,255,.28)"/>';
  };
  const bush = (dx, dy, scale, tone) => {
    const [x, y] = at(dx, dy);
    return shadow(dx + 1, dy + 3, 8 * scale, 2.2 * scale, 0.2) +
      '<circle cx="' + f(x - 4.5 * scale * u) + '" cy="' + f(y) + '" r="' + f(5 * scale * u) + '" fill="' + tone + '"/>' +
      '<circle cx="' + f(x + 4 * scale * u) + '" cy="' + f(y - 1 * u) + '" r="' + f(5.6 * scale * u) + '" fill="' + tone + '"/>' +
      '<circle cx="' + f(x) + '" cy="' + f(y - 4 * scale * u) + '" r="' + f(6 * scale * u) + '" fill="' + tone + '"/>' +
      '<circle cx="' + f(x - 2 * scale * u) + '" cy="' + f(y - 6 * scale * u) + '" r="' + f(1.1 * u) + '" fill="#bbf7d0" opacity=".8"/>' +
      '<circle cx="' + f(x + 3.5 * scale * u) + '" cy="' + f(y - 3 * scale * u) + '" r="' + f(0.9 * u) + '" fill="#fef08a" opacity=".9"/>';
  };
  const tree = (dx, dy, scale, tone) => {
    const [x, y] = at(dx, dy);
    const w = 10.5 * scale * u;
    const h = 25 * scale * u;
    const dark = darken(tone, 0.62);
    const light = darken(tone, 1.28);
    let g = shadow(dx + 2.5, dy + 8, 10 * scale, 3 * scale, 0.3);
    g += '<polygon points="' + f(x - 1.8 * u) + ',' + f(y + 8 * u) + ' ' + f(x - 0.8 * u) + ',' + f(y - 2 * u) +
      ' ' + f(x + 1.4 * u) + ',' + f(y - 2 * u) + ' ' + f(x + 2.4 * u) + ',' + f(y + 8 * u) + '" fill="#5b3418"/>';
    const layers = [[1, 0.34], [0.82, 0.02], [0.62, -0.3], [0.4, -0.58]];
    layers.forEach((layer, i) => {
      const lw = w * layer[0];
      const base = y + h * layer[1];
      const tip = base - h * 0.38;
      g += '<polygon points="' + f(x) + ',' + f(tip) + ' ' + f(x - lw) + ',' + f(base) + ' ' + f(x) + ',' + f(base - h * 0.08) +
        '" fill="' + dark + '"/>' +
        '<polygon points="' + f(x) + ',' + f(tip) + ' ' + f(x + lw) + ',' + f(base) + ' ' + f(x) + ',' + f(base - h * 0.08) +
        '" fill="' + (i % 2 ? tone : light) + '"/>';
    });
    g += '<circle cx="' + f(x - 2.5 * u) + '" cy="' + f(y - h * 0.48) + '" r="' + f(0.9 * u) + '" fill="#d9f99d" opacity=".75"/>';
    return g;
  };
  const sheep = (dx, dy, flip, scale) => {
    const [x, y] = at(dx, dy);
    const d = flip ? -1 : 1;
    const k = scale || 1;
    let g = shadow(dx + 1.5, dy + 6, 10 * k, 2.6 * k, 0.25);
    g += '<rect x="' + f(x - 6 * k * u) + '" y="' + f(y + 3.5 * k * u) + '" width="' + f(2.1 * k * u) + '" height="' + f(6 * k * u) + '" rx="' + f(u) + '" fill="#334155"/>' +
      '<rect x="' + f(x + 3.8 * k * u) + '" y="' + f(y + 3.5 * k * u) + '" width="' + f(2.1 * k * u) + '" height="' + f(6 * k * u) + '" rx="' + f(u) + '" fill="#1e293b"/>';
    const puffs = [[-6, 0, 5.2], [-2, -3.6, 6], [3, -3.2, 6.2], [6.5, 0.4, 5], [0, 1.8, 6.4]];
    puffs.forEach((p, i) => {
      g += '<circle cx="' + f(x + p[0] * k * u) + '" cy="' + f(y + p[1] * k * u) + '" r="' + f(p[2] * k * u) +
        '" fill="' + (i % 2 ? '#f8fafc' : '#e8eef4') + '"/>';
    });
    g += '<ellipse cx="' + f(x + d * 10.5 * k * u) + '" cy="' + f(y - 1.5 * k * u) + '" rx="' + f(4.2 * k * u) +
      '" ry="' + f(3.4 * k * u) + '" fill="#263746"/>' +
      '<ellipse cx="' + f(x + d * 8.2 * k * u) + '" cy="' + f(y - 4.6 * k * u) + '" rx="' + f(2.8 * k * u) +
      '" ry="' + f(1.5 * k * u) + '" fill="#263746" transform="rotate(' + (d * -24) + ' ' + f(x + d * 8.2 * k * u) + ' ' + f(y - 4.6 * k * u) + ')"/>' +
      '<circle cx="' + f(x + d * 11.7 * k * u) + '" cy="' + f(y - 2.2 * k * u) + '" r="' + f(0.85 * u) + '" fill="#fff"/>' +
      '<circle cx="' + f(x - 2 * k * u) + '" cy="' + f(y - 6.5 * k * u) + '" r="' + f(1 * u) + '" fill="#fff" opacity=".9"/>';
    return g;
  };
  const wheat = (dx, dy, lean, scale) => {
    const [x, y] = at(dx, dy);
    const k = scale || 1;
    let g = '<path d="M' + f(x) + ' ' + f(y + 12 * k * u) + ' Q' + f(x + lean * u) + ' ' + f(y) + ' ' +
      f(x + lean * 1.8 * u) + ' ' + f(y - 15 * k * u) + '" fill="none" stroke="#92400e" style="stroke-width:' +
      f(1.8 * u) + '" stroke-linecap="round"/>';
    for (let i = 0; i < 5; i += 1) {
      const gy = y - (3 + i * 3) * k * u;
      const gx = x + lean * (0.65 + i * 0.3) * u;
      g += '<ellipse cx="' + f(gx - 3.2 * k * u) + '" cy="' + f(gy) + '" rx="' + f(3.8 * k * u) + '" ry="' + f(2 * k * u) +
        '" fill="#fbbf24" transform="rotate(-40 ' + f(gx - 3.2 * k * u) + ' ' + f(gy) + ')"/>' +
        '<ellipse cx="' + f(gx + 3.2 * k * u) + '" cy="' + f(gy) + '" rx="' + f(3.8 * k * u) + '" ry="' + f(2 * k * u) +
        '" fill="#f59e0b" transform="rotate(40 ' + f(gx + 3.2 * k * u) + ' ' + f(gy) + ')"/>';
    }
    return g;
  };
  const fence = (x1, y1, x2, y2) => {
    const [ax, ay] = at(x1, y1);
    const [bx, by] = at(x2, y2);
    let g = '<line x1="' + f(ax) + '" y1="' + f(ay - 4 * u) + '" x2="' + f(bx) + '" y2="' + f(by - 4 * u) +
      '" stroke="#7c4a21" style="stroke-width:' + f(1.8 * u) + '" stroke-linecap="round"/>' +
      '<line x1="' + f(ax) + '" y1="' + f(ay - 8 * u) + '" x2="' + f(bx) + '" y2="' + f(by - 8 * u) +
      '" stroke="#96602c" style="stroke-width:' + f(1.6 * u) + '" stroke-linecap="round"/>';
    for (let i = 0; i <= 4; i += 1) {
      const x = ax + (bx - ax) * i / 4;
      const y = ay + (by - ay) * i / 4;
      g += '<rect x="' + f(x - 1.2 * u) + '" y="' + f(y - 11 * u) + '" width="' + f(2.4 * u) + '" height="' + f(12 * u) +
        '" rx="' + f(0.8 * u) + '" fill="#6b3f1d"/>';
    }
    return g;
  };
  const grassTufts = (count, tone) => {
    let g = '';
    for (let i = 0; i < count; i += 1) {
      const [x, y] = at(-36 + rnd() * 72, -31 + rnd() * 62);
      if (Math.hypot(x - cx, (y - cy) / 0.88) < 19 * u) continue;
      g += '<path d="M' + f(x) + ' ' + f(y) + ' q' + f(1.5 * u) + ' ' + f(-6 * u) + ' ' + f(3.8 * u) + ' ' + f(-6.5 * u) +
        ' M' + f(x + 3 * u) + ' ' + f(y) + ' q' + f(0.2 * u) + ' ' + f(-6.5 * u) + ' ' + f(-2 * u) + ' ' + f(-7.5 * u) +
        '" fill="none" stroke="' + tone + '" style="stroke-width:' + f(1.45 * u) + '" stroke-linecap="round" opacity=".75"/>';
    }
    return g;
  };

  if (tile.resource === 'wood') {
    s += '<ellipse cx="' + f(cx - 18 * u) + '" cy="' + f(cy + 20 * u) + '" rx="' + f(34 * u) + '" ry="' + f(13 * u) + '" fill="rgba(20,83,45,.45)"/>' +
      '<ellipse cx="' + f(cx + 22 * u) + '" cy="' + f(cy - 18 * u) + '" rx="' + f(28 * u) + '" ry="' + f(11 * u) + '" fill="rgba(74,222,128,.13)"/>';
    const tones = ['#166534', '#15803d', '#1b7a43', '#14532d'];
    const spots = [
      [-31, -22, 1.08], [-14, -31, 0.92], [18, -30, 1.02], [32, -17, 0.9],
      [-35, 5, 0.96], [35, 7, 1.05], [-25, 25, 0.88], [4, 31, 0.8], [27, 25, 0.94],
    ];
    spots.slice(0, 6).forEach((sp, i) => {
      s += tree(sp[0] + (rnd() - 0.5) * 4, sp[1] + (rnd() - 0.5) * 4, sp[2], tones[i % tones.length]);
    });
    s += bush(-34, 19, 0.72, '#2f7a45') + grassTufts(4, '#86efac');
  } else if (tile.resource === 'clay') {
    const terraces = [
      [-42, 28, 42, 18, '#7c2d12'], [-38, 15, 38, 27, '#9a3d1e'],
      [-32, 2, 32, 36, '#b34a24'], [-24, -11, 24, 43, '#c75b32'], [-15, -23, 15, 48, '#dd7a45'],
    ];
    terraces.forEach((t) => {
      const [lx, ly] = at(t[0], t[1]);
      const [rx, ry] = at(t[2], t[1]);
      const [mx, my] = at(0, t[3]);
      s += '<polygon points="' + f(lx) + ',' + f(ly) + ' ' + f(cx) + ',' + f(cy + (t[1] - 13) * 0.88 * u) +
        ' ' + f(rx) + ',' + f(ry) + ' ' + f(mx) + ',' + f(my) + '" fill="' + t[4] + '"/>' +
        '<path d="M' + f(lx + 4 * u) + ' ' + f(ly + 2 * u) + ' Q' + f(cx) + ' ' + f(my - 3 * u) + ' ' + f(rx - 4 * u) + ' ' + f(ry + 2 * u) +
        '" fill="none" stroke="rgba(255,220,190,.28)" style="stroke-width:' + f(1.5 * u) + '"/>';
    });
    for (let i = 0; i < 6; i += 1) {
      const [x, y] = at(-34 + rnd() * 68, -29 + rnd() * 54);
      if (Math.hypot(x - cx, y - cy) < 18 * u) continue;
      s += '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f((2 + rnd() * 2.6) * u) + '" ry="' + f((1.2 + rnd() * 1.4) * u) +
        '" fill="' + (i % 2 ? '#7c2d12' : '#f0a36f') + '" opacity=".72"/>';
    }
    // téglastócok és kis daru
    [[-29, 24], [27, 25]].forEach((base) => {
      for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 3 - (row === 2 ? 1 : 0); col += 1) {
          const [x, y] = at(base[0] + col * 7 + row * 2, base[1] - row * 4.5);
          s += '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(6.4 * u) + '" height="' + f(3.8 * u) +
            '" rx="' + f(0.7 * u) + '" fill="' + (row % 2 ? '#c75b32' : '#e07a45') + '" stroke="rgba(90,35,15,.55)" style="stroke-width:' + f(0.7 * u) + '"/>';
        }
      }
    });
    const [crx, cry] = at(25, -25);
    s += shadow(25, -9, 12, 2.6, 0.24) +
      '<g stroke="#5b3418" style="stroke-width:' + f(2.4 * u) + '" stroke-linecap="round">' +
      '<line x1="' + f(crx) + '" y1="' + f(cry + 16 * u) + '" x2="' + f(crx) + '" y2="' + f(cry - 13 * u) + '"/>' +
      '<line x1="' + f(crx - 13 * u) + '" y1="' + f(cry - 10 * u) + '" x2="' + f(crx + 12 * u) + '" y2="' + f(cry - 15 * u) + '"/>' +
      '<line x1="' + f(crx) + '" y1="' + f(cry + 16 * u) + '" x2="' + f(crx - 10 * u) + '" y2="' + f(cry - 8 * u) + '"/>' +
      '<line x1="' + f(crx + 9 * u) + '" y1="' + f(cry - 14.4 * u) + '" x2="' + f(crx + 9 * u) + '" y2="' + f(cry - 2 * u) + '"/>' +
      '</g><rect x="' + f(crx + 4.5 * u) + '" y="' + f(cry - 2 * u) + '" width="' + f(9 * u) + '" height="' + f(6 * u) +
      '" rx="' + f(u) + '" fill="#b45309" stroke="#5b3418" style="stroke-width:' + f(u) + '"/>';
  } else if (tile.resource === 'grain') {
    for (let row = 0; row < 4; row += 1) {
      const y1 = -30 + row * 12;
      const [lx, ly] = at(-43, y1);
      const [rx, ry] = at(43, y1);
      s += '<path d="M' + f(lx) + ' ' + f(ly) + ' Q' + f(cx) + ' ' + f(ly + 9 * u) + ' ' + f(rx) + ' ' + f(ry) +
        ' L' + f(rx) + ' ' + f(ry + 7 * u) + ' Q' + f(cx) + ' ' + f(ly + 16 * u) + ' ' + f(lx) + ' ' + f(ly + 7 * u) +
        ' Z" fill="' + (row % 2 ? 'rgba(180,115,10,.34)' : 'rgba(254,240,138,.22)') + '"/>' +
        '<path d="M' + f(lx) + ' ' + f(ly + 3 * u) + ' Q' + f(cx) + ' ' + f(ly + 12 * u) + ' ' + f(rx) + ' ' + f(ry + 3 * u) +
        '" fill="none" stroke="rgba(146,64,14,.48)" style="stroke-width:' + f(1.7 * u) + '"/>';
    }
    const spots = [
      [-32, -20, 1], [-18, -29, 0.9], [17, -29, 0.95], [32, -19, 1],
      [-36, 7, 0.92], [36, 8, 0.92], [-24, 27, 0.9], [0, 33, 0.82], [25, 27, 0.9],
    ];
    spots.slice(0, 6).forEach((sp, i) => {
      s += wheat(sp[0] + (rnd() - 0.5) * 3, sp[1], i % 2 ? 3.4 : -3.4, sp[2]);
    });
      } else if (tile.resource === 'wool') {
    s += '<ellipse cx="' + f(cx - 20 * u) + '" cy="' + f(cy + 18 * u) + '" rx="' + f(36 * u) + '" ry="' + f(15 * u) + '" fill="rgba(74,222,128,.18)"/>' +
      '<ellipse cx="' + f(cx + 23 * u) + '" cy="' + f(cy - 17 * u) + '" rx="' + f(29 * u) + '" ry="' + f(12 * u) + '" fill="rgba(220,252,231,.16)"/>' +
      grassTufts(8, '#2f7a45');
    for (let i = 0; i < 6; i += 1) {
      const [x, y] = at(-36 + rnd() * 72, -31 + rnd() * 62);
      if (Math.hypot(x - cx, y - cy) < 19 * u) continue;
      s += '<circle cx="' + f(x) + '" cy="' + f(y) + '" r="' + f(1.15 * u) + '" fill="' +
        ['#fda4af', '#fef08a', '#ffffff'][i % 3] + '"/>';
    }
    s += sheep(-27, -18, false, 0.92) + sheep(27, -12, true, 0.98) + sheep(0, 27, false, 0.88);
  } else if (tile.resource === 'ore') {
    const peak = (dx, base, w, h, left, right) => {
      const [x, y] = at(dx, base);
      return shadow(dx + 3, base + 2, w * 0.82, 3.2, 0.28) +
        '<polygon points="' + f(x - w * u) + ',' + f(y) + ' ' + f(x) + ',' + f(y - h * u) + ' ' + f(x - w * 0.08 * u) + ',' + f(y) +
        '" fill="' + left + '"/>' +
        '<polygon points="' + f(x) + ',' + f(y - h * u) + ' ' + f(x + w * u) + ',' + f(y) + ' ' + f(x - w * 0.08 * u) + ',' + f(y) +
        '" fill="' + right + '"/>' +
        '<polygon points="' + f(x - w * 0.34 * u) + ',' + f(y - h * 0.67 * u) + ' ' + f(x) + ',' + f(y - h * u) +
        ' ' + f(x + w * 0.34 * u) + ',' + f(y - h * 0.67 * u) + ' ' + f(x + w * 0.13 * u) + ',' + f(y - h * 0.55 * u) +
        ' ' + f(x) + ',' + f(y - h * 0.68 * u) + ' ' + f(x - w * 0.15 * u) + ',' + f(y - h * 0.55 * u) + '" fill="#f8fafc"/>' +
        '<path d="M' + f(x - w * 0.42 * u) + ' ' + f(y - h * 0.28 * u) + ' l' + f(w * 0.24 * u) + ' ' + f(h * 0.12 * u) +
        ' l' + f(-w * 0.1 * u) + ' ' + f(h * 0.16 * u) + '" fill="none" stroke="rgba(15,23,42,.35)" style="stroke-width:' + f(1.4 * u) + '"/>';
    };
    s += peak(-24, 27, 27, 52, '#3f4f63', '#64748b') +
      peak(24, 29, 30, 62, '#4b5d72', '#7d8ea3') +
      peak(0, 34, 22, 38, '#55677c', '#8496ab');
    // bánya bejárat, kristályok, csillék
    const [mx, my] = at(-27, 27);
    s += '<path d="M' + f(mx - 8 * u) + ' ' + f(my + 8 * u) + ' v' + f(-8 * u) + ' a' + f(8 * u) + ' ' + f(8 * u) +
      ' 0 0 1 ' + f(16 * u) + ' 0 v' + f(8 * u) + ' z" fill="#17202b" stroke="#8a5a2b" style="stroke-width:' + f(2.2 * u) + '"/>' +
      '<line x1="' + f(mx - 11 * u) + '" y1="' + f(my + 10 * u) + '" x2="' + f(mx + 18 * u) + '" y2="' + f(my + 13 * u) +
      '" stroke="#94a3b8" style="stroke-width:' + f(1.5 * u) + '"/>';
    [[32, 22]].forEach((p, i) => {
      const [x, y] = at(p[0], p[1]);
      s += '<polygon points="' + f(x) + ',' + f(y - 10 * u) + ' ' + f(x + 4.5 * u) + ',' + f(y) + ' ' + f(x) + ',' + f(y + 5 * u) +
        ' ' + f(x - 4.5 * u) + ',' + f(y) + '" fill="' + (i % 2 ? '#67e8f9' : '#a5f3fc') + '" opacity=".92"/>' +
        '<polygon points="' + f(x) + ',' + f(y - 10 * u) + ' ' + f(x + 4.5 * u) + ',' + f(y) + ' ' + f(x) + ',' + f(y + 5 * u) +
        '" fill="rgba(255,255,255,.45)"/>';
    });
    s += rock(36, 30, 0.58, '#64748b');
  } else { // desert
    for (let i = 0; i < 3; i += 1) {
      const y1 = -24 + i * 20;
      const [lx, ly] = at(-44, y1);
      const [rx, ry] = at(44, y1);
      s += '<path d="M' + f(lx) + ' ' + f(ly) + ' Q' + f(cx - 16 * u) + ' ' + f(ly - 13 * u) + ' ' + f(cx + 5 * u) + ' ' + f(ly) +
        ' T' + f(rx) + ' ' + f(ry) + ' L' + f(rx) + ' ' + f(ry + 8 * u) + ' Q' + f(cx) + ' ' + f(ly + 13 * u) + ' ' +
        f(lx) + ' ' + f(ly + 8 * u) + ' Z" fill="' + (i % 2 ? 'rgba(217,164,65,.34)' : 'rgba(255,241,190,.28)') + '"/>' +
        '<path d="M' + f(lx) + ' ' + f(ly + 2 * u) + ' Q' + f(cx - 16 * u) + ' ' + f(ly - 11 * u) + ' ' + f(cx + 5 * u) + ' ' + f(ly + 2 * u) +
        ' T' + f(rx) + ' ' + f(ry + 2 * u) + '" fill="none" stroke="rgba(180,120,40,.5)" style="stroke-width:' + f(1.8 * u) + '"/>';
    }
    const cactus = (dx, dy, scale) => {
      const [x, y] = at(dx, dy);
      const k = scale;
      return shadow(dx + 2, dy + 8, 9 * k, 2.4 * k, 0.22) +
        '<g fill="#178a4c" stroke="#0f6b39" style="stroke-width:' + f(1.1 * u) + '">' +
        '<rect x="' + f(x - 3 * k * u) + '" y="' + f(y - 20 * k * u) + '" width="' + f(6 * k * u) + '" height="' + f(29 * k * u) + '" rx="' + f(3 * k * u) + '"/>' +
        '<rect x="' + f(x - 11 * k * u) + '" y="' + f(y - 13 * k * u) + '" width="' + f(5 * k * u) + '" height="' + f(13 * k * u) + '" rx="' + f(2.5 * k * u) + '"/>' +
        '<rect x="' + f(x - 11 * k * u) + '" y="' + f(y - 5 * k * u) + '" width="' + f(9 * k * u) + '" height="' + f(5 * k * u) + '" rx="' + f(2.5 * k * u) + '"/>' +
        '<rect x="' + f(x + 6 * k * u) + '" y="' + f(y - 16 * k * u) + '" width="' + f(5 * k * u) + '" height="' + f(15 * k * u) + '" rx="' + f(2.5 * k * u) + '"/>' +
        '<rect x="' + f(x + 2 * k * u) + '" y="' + f(y - 7 * k * u) + '" width="' + f(9 * k * u) + '" height="' + f(5 * k * u) + '" rx="' + f(2.5 * k * u) + '"/>' +
        '</g><circle cx="' + f(x) + '" cy="' + f(y - 21 * k * u) + '" r="' + f(2.2 * k * u) + '" fill="#fb7185"/>';
    };
    s += cactus(29, 13, 0.95) + rock(-27, -24, 0.68, '#a98a5f');
    const [ox, oy] = at(-25, 2);
    s += '<ellipse cx="' + f(ox) + '" cy="' + f(oy + 5 * u) + '" rx="' + f(13 * u) + '" ry="' + f(5.5 * u) + '" fill="#38bdf8" opacity=".82"/>' +
      '<ellipse cx="' + f(ox - 3 * u) + '" cy="' + f(oy + 3.5 * u) + '" rx="' + f(7 * u) + '" ry="' + f(2.4 * u) + '" fill="#bae6fd" opacity=".75"/>';
  }
  return s;
}

function buildingSvg(x, y, color, type, u, ghost) {
  const dark = darken(color, 0.58);
  const mid = darken(color, 0.82);
  const light = darken(color, 1.18);
  const op = ghost ? ' opacity="0.88"' : '';
  const shadow = '<ellipse cx="' + f(x + 2 * u) + '" cy="' + f(y + 11 * u) + '" rx="' + f((type === 'city' ? 17 : 14) * u) +
    '" ry="' + f(4.2 * u) + '" fill="rgba(2,16,24,.38)"/>';
  if (type === 'city') {
    return '<g class="building"' + op + '>' + shadow +
      // alap és oldalfalak
      '<polygon points="' + f(x - 14 * u) + ',' + f(y + 3 * u) + ' ' + f(x) + ',' + f(y - 4 * u) + ' ' + f(x) + ',' + f(y + 11 * u) +
      ' ' + f(x - 14 * u) + ',' + f(y + 10 * u) + '" fill="' + mid + '" stroke="rgba(255,255,255,.85)" style="stroke-width:' + f(1.2 * u) + '" stroke-linejoin="round"/>' +
      '<polygon points="' + f(x) + ',' + f(y - 4 * u) + ' ' + f(x + 14 * u) + ',' + f(y + 3 * u) + ' ' + f(x + 14 * u) + ',' + f(y + 10 * u) +
      ' ' + f(x) + ',' + f(y + 11 * u) + '" fill="' + color + '" stroke="rgba(255,255,255,.85)" style="stroke-width:' + f(1.2 * u) + '" stroke-linejoin="round"/>' +
      // toronytest
      '<polygon points="' + f(x - 8 * u) + ',' + f(y - 15 * u) + ' ' + f(x) + ',' + f(y - 19 * u) + ' ' + f(x) + ',' + f(y + 3 * u) +
      ' ' + f(x - 8 * u) + ',' + f(y + 1 * u) + '" fill="' + light + '" stroke="rgba(255,255,255,.9)" style="stroke-width:' + f(1.2 * u) + '" stroke-linejoin="round"/>' +
      '<polygon points="' + f(x) + ',' + f(y - 19 * u) + ' ' + f(x + 8 * u) + ',' + f(y - 15 * u) + ' ' + f(x + 8 * u) + ',' + f(y + 1 * u) +
      ' ' + f(x) + ',' + f(y + 3 * u) + '" fill="' + color + '" stroke="rgba(255,255,255,.9)" style="stroke-width:' + f(1.2 * u) + '" stroke-linejoin="round"/>' +
      // mellvédek
      '<g fill="' + dark + '">' +
      '<rect x="' + f(x - 9 * u) + '" y="' + f(y - 20 * u) + '" width="' + f(4 * u) + '" height="' + f(6 * u) + '" rx="' + f(u) + '"/>' +
      '<rect x="' + f(x - 2 * u) + '" y="' + f(y - 23 * u) + '" width="' + f(4 * u) + '" height="' + f(6 * u) + '" rx="' + f(u) + '"/>' +
      '<rect x="' + f(x + 5 * u) + '" y="' + f(y - 20 * u) + '" width="' + f(4 * u) + '" height="' + f(6 * u) + '" rx="' + f(u) + '"/>' +
      '</g>' +
      '<line x1="' + f(x) + '" y1="' + f(y - 20 * u) + '" x2="' + f(x) + '" y2="' + f(y - 34 * u) + '" stroke="#e2e8f0" style="stroke-width:' + f(1.6 * u) + '"/>' +
      '<polygon points="' + f(x) + ',' + f(y - 34 * u) + ' ' + f(x + 11 * u) + ',' + f(y - 30.5 * u) + ' ' + f(x) + ',' + f(y - 27 * u) +
      '" fill="#fbbf24" stroke="#92400e" style="stroke-width:' + f(0.8 * u) + '" stroke-linejoin="round"/>' +
      // világító ablakok és kapu
      '<g fill="#fde68a" stroke="rgba(120,53,15,.65)" style="stroke-width:' + f(0.7 * u) + '">' +
      '<rect x="' + f(x - 3 * u) + '" y="' + f(y - 14 * u) + '" width="' + f(6 * u) + '" height="' + f(8 * u) + '" rx="' + f(2.6 * u) + '"/>' +
      '<rect x="' + f(x - 11 * u) + '" y="' + f(y + 1 * u) + '" width="' + f(5 * u) + '" height="' + f(5 * u) + '" rx="' + f(u) + '"/>' +
      '<rect x="' + f(x + 6 * u) + '" y="' + f(y + 1 * u) + '" width="' + f(5 * u) + '" height="' + f(5 * u) + '" rx="' + f(u) + '"/>' +
      '</g>' +
      '<path d="M' + f(x - 3.6 * u) + ' ' + f(y + 11 * u) + ' v' + f(-7 * u) + ' a' + f(3.6 * u) + ' ' + f(3.6 * u) +
      ' 0 0 1 ' + f(7.2 * u) + ' 0 v' + f(7 * u) + ' z" fill="' + dark + '"/>' +
      '</g>';
  }
  return '<g class="building"' + op + '>' + shadow +
    // izometrikus falak
    '<polygon points="' + f(x - 11 * u) + ',' + f(y - 2 * u) + ' ' + f(x) + ',' + f(y - 7 * u) + ' ' + f(x) + ',' + f(y + 10 * u) +
    ' ' + f(x - 11 * u) + ',' + f(y + 7 * u) + '" fill="' + mid + '" stroke="rgba(255,255,255,.88)" style="stroke-width:' + f(1.2 * u) + '" stroke-linejoin="round"/>' +
    '<polygon points="' + f(x) + ',' + f(y - 7 * u) + ' ' + f(x + 11 * u) + ',' + f(y - 2 * u) + ' ' + f(x + 11 * u) + ',' + f(y + 7 * u) +
    ' ' + f(x) + ',' + f(y + 10 * u) + '" fill="' + color + '" stroke="rgba(255,255,255,.88)" style="stroke-width:' + f(1.2 * u) + '" stroke-linejoin="round"/>' +
    // tető két síkja
    '<polygon points="' + f(x - 14 * u) + ',' + f(y - 2 * u) + ' ' + f(x) + ',' + f(y - 18 * u) + ' ' + f(x) + ',' + f(y - 7 * u) +
    '" fill="' + dark + '" stroke="rgba(255,255,255,.9)" style="stroke-width:' + f(1.2 * u) + '" stroke-linejoin="round"/>' +
    '<polygon points="' + f(x) + ',' + f(y - 18 * u) + ' ' + f(x + 14 * u) + ',' + f(y - 2 * u) + ' ' + f(x) + ',' + f(y - 7 * u) +
    '" fill="' + darken(color, 0.72) + '" stroke="rgba(255,255,255,.9)" style="stroke-width:' + f(1.2 * u) + '" stroke-linejoin="round"/>' +
    '<rect x="' + f(x + 5.2 * u) + '" y="' + f(y - 16 * u) + '" width="' + f(3.8 * u) + '" height="' + f(7 * u) + '" rx="' + f(0.8 * u) +
    '" fill="' + dark + '" stroke="rgba(255,255,255,.65)" style="stroke-width:' + f(0.8 * u) + '"/>' +
    '<g fill="#fde68a" stroke="rgba(120,53,15,.65)" style="stroke-width:' + f(0.7 * u) + '">' +
    '<rect x="' + f(x - 8 * u) + '" y="' + f(y + 0.5 * u) + '" width="' + f(5 * u) + '" height="' + f(5 * u) + '" rx="' + f(u) + '"/>' +
    '<rect x="' + f(x + 4.5 * u) + '" y="' + f(y - 0.5 * u) + '" width="' + f(5 * u) + '" height="' + f(5 * u) + '" rx="' + f(u) + '"/>' +
    '</g>' +
    '<path d="M' + f(x - 2.8 * u) + ' ' + f(y + 10 * u) + ' v' + f(-6.5 * u) + ' a' + f(2.8 * u) + ' ' + f(2.8 * u) +
    ' 0 0 1 ' + f(5.6 * u) + ' 0 v' + f(6.5 * u) + ' z" fill="' + dark + '"/>' +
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
  const padTop = R * 0.72;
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
    } else if (state.phase === 'main' && buildMode) {
      if (buildMode === 'road') legalEdges = legalRoadEdges();
      else { legalVertices = legalForMode(buildMode); ghostType = buildMode === 'city' ? 'city' : 'house'; }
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
    '<stop offset="0%" stop-color="#1b7f96"/><stop offset="38%" stop-color="#12617c"/>' +
    '<stop offset="72%" stop-color="#0b435f"/><stop offset="100%" stop-color="#062c42"/>' +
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
    '<radialGradient id="grad-wood" cx="42%" cy="28%" r="82%"><stop offset="0%" stop-color="#62a86b"/><stop offset="58%" stop-color="#3d7f4c"/><stop offset="100%" stop-color="#275c36"/></radialGradient>' +
    '<radialGradient id="grad-clay" cx="42%" cy="25%" r="84%"><stop offset="0%" stop-color="#e09a6d"/><stop offset="58%" stop-color="#c46a3d"/><stop offset="100%" stop-color="#8a4a2a"/></radialGradient>' +
    '<radialGradient id="grad-grain" cx="42%" cy="25%" r="84%"><stop offset="0%" stop-color="#f2dd7e"/><stop offset="58%" stop-color="#dfbd4a"/><stop offset="100%" stop-color="#b08a24"/></radialGradient>' +
    '<radialGradient id="grad-wool" cx="42%" cy="25%" r="84%"><stop offset="0%" stop-color="#a9c97a"/><stop offset="58%" stop-color="#7cab52"/><stop offset="100%" stop-color="#557f3a"/></radialGradient>' +
    '<radialGradient id="grad-ore" cx="42%" cy="22%" r="86%"><stop offset="0%" stop-color="#aebccb"/><stop offset="58%" stop-color="#7d8ea3"/><stop offset="100%" stop-color="#52657a"/></radialGradient>' +
    '<radialGradient id="grad-desert" cx="42%" cy="25%" r="84%"><stop offset="0%" stop-color="#f6e3aa"/><stop offset="58%" stop-color="#e8cd86"/><stop offset="100%" stop-color="#c6a15a"/></radialGradient>';
  b.tiles.forEach((tile) => {
    const geom = tileGeom.get(String(tile.id));
    s += '<clipPath id="clip-' + escapeHtml(tile.id) + '"><polygon points="' + points(geom.verts) + '"/></clipPath>';
  });
  s += '</defs><g id="boardWorld">';

  // tenger, mélység és fény
  s += '<rect x="' + f(minX - w * 0.35) + '" y="' + f(minY - h * 0.35) + '" width="' + f(w * 1.7) +
    '" height="' + f(h * 1.7) + '" fill="url(#seaGrad)"/>' +
    '<ellipse cx="' + f(minX + w / 2) + '" cy="' + f(minY + h * 0.52) + '" rx="' + f(w * 0.48) + '" ry="' + f(h * 0.43) +
    '" fill="url(#seaGlow)"/>';
  const seaRnd = seededRandom('sea:' + state.code);
  for (let i = 0; i < 34; i += 1) {
    const x = minX - w * 0.18 + seaRnd() * w * 1.36;
    const y = minY - h * 0.14 + seaRnd() * h * 1.28;
    const len = (7 + seaRnd() * 15) * u;
    const alpha = 0.07 + seaRnd() * 0.15;
    s += '<path d="M' + f(x) + ' ' + f(y) + ' q' + f(len / 4) + ' ' + f(-3 * u) + ' ' + f(len / 2) + ' 0 t' + f(len / 2) +
      ' 0" fill="none" stroke="rgba(165,243,252,' + f(alpha) + ')" style="stroke-width:' + f(1.45 * u) +
      '" stroke-linecap="round"/>';
    if (i % 9 === 0) {
      s += '<circle cx="' + f(x + len * 0.72) + '" cy="' + f(y - 4 * u) + '" r="' + f(1.15 * u) + '" fill="rgba(224,242,254,.55)"/>';
    }
  }

  const sortedTiles = b.tiles.slice().sort((a, b2) => a.y - b2.y || a.x - b2.x);
  // sziget árnyéka és homokos talapzat
  sortedTiles.forEach((tile) => {
    const geom = tileGeom.get(String(tile.id));
    s += '<polygon points="' + points(geom.verts, 3 * u, 15 * u, 1.12, geom.center) +
      '" fill="rgba(3,35,48,.34)" stroke="rgba(103,232,249,.16)" style="stroke-width:' + f(2 * u) + '" stroke-linejoin="round"/>';
  });
  sortedTiles.forEach((tile) => {
    const geom = tileGeom.get(String(tile.id));
    s += '<polygon points="' + points(geom.verts, 0, 9 * u, 1.09, geom.center) +
      '" fill="url(#sandGrad)" stroke="rgba(255,237,190,.72)" style="stroke-width:' + f(1.8 * u) + '" stroke-linejoin="round"/>';
  });
  // sziklaoldalak / kiemelés
  sortedTiles.forEach((tile) => {
    const geom = tileGeom.get(String(tile.id));
    s += '<polygon points="' + points(geom.verts, 0, 6 * u, 1.02, geom.center) +
      '" fill="url(#cliffGrad)" stroke="rgba(45,28,18,.72)" style="stroke-width:' + f(1.7 * u) + '" stroke-linejoin="round"/>';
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
      '<polygon class="tile-side" points="' + points(verts, 0, 3.8 * u, 1.006, center) +
      '" fill="rgba(62,39,24,.88)" stroke="rgba(35,22,14,.75)" style="stroke-width:' + f(1.5 * u) + '" stroke-linejoin="round"/>' +
      '<polygon class="tile-hex" points="' + pts + '" fill="url(#grad-' + resKey + ')" style="stroke-width:' + f(2.2 * u) + '"/>' +
      '<g clip-path="url(#clip-' + escapeHtml(tile.id) + ')">' +
      '<ellipse cx="' + f(center.x - 17 * u) + '" cy="' + f(center.y - 19 * u) + '" rx="' + f(35 * u) + '" ry="' + f(15 * u) +
      '" fill="rgba(255,255,255,.13)"/>' + tileDecor(tile, u) +
      '<polygon points="' + pts + '" fill="none" stroke="rgba(255,255,255,.18)" style="stroke-width:' + f(1 * u) + '" stroke-linejoin="round"/>' +
      '</g>' +
      '<polygon class="tile-frame" points="' + innerPts + '" style="stroke-width:' + f(1.05 * u) + '"/>';
    if (tile.number) {
      const hot = tile.number === 6 || tile.number === 8;
      const pips = 6 - Math.abs(7 - tile.number);
      s += '<g class="number-badge' + (hot ? ' hot' : '') + '">' +
        '<ellipse cx="' + f(center.x + 1.5 * u) + '" cy="' + f(center.y + 15.5 * u) + '" rx="' + f(14 * u) + '" ry="' + f(4.2 * u) +
        '" fill="rgba(30,18,6,.34)"/>' +
        '<circle class="badge-face" cx="' + f(center.x) + '" cy="' + f(center.y) + '" r="' + f(14.8 * u) +
        '" fill="url(#badgeGrad)" stroke="#8a4b12" style="stroke-width:' + f(1.8 * u) + '"/>' +
        '<circle class="badge-inner" cx="' + f(center.x) + '" cy="' + f(center.y) + '" r="' + f(12.1 * u) +
        '" fill="none" stroke="rgba(146,64,14,.38)" style="stroke-width:' + f(1 * u) + '"/>' +
        '<text x="' + f(center.x) + '" y="' + f(center.y - 2.8 * u) + '" font-size="' + f(16.5 * u) + '">' + escapeHtml(tile.number) + '</text>';
      const spread = 4.55 * u;
      for (let i = 0; i < pips; i += 1) {
        const px = center.x + (i - (pips - 1) / 2) * spread;
        s += '<circle class="pip" cx="' + f(px) + '" cy="' + f(center.y + 8.4 * u) + '" r="' + f(1.65 * u) +
          '" stroke="none" style="stroke:none"/>';
      }
      s += '</g>';
    }
    s += '</g>';
  });

  // üres élek halvány nyomvonala
  b.edges.forEach((e) => {
    const a = projectedVertexById(e.vertexIds[0]);
    const c = projectedVertexById(e.vertexIds[1]);
    if (!a || !c) return;
    s += '<line x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" stroke="rgba(255,248,220,.20)" style="stroke-width:' + f(2.3 * u) +
      ';stroke-dasharray:' + f(3.5 * u) + ' ' + f(4.5 * u) + '" stroke-linecap="round" pointer-events="none"/>';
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
      '<line x1="' + f(a.x) + '" y1="' + f(a.y + 2 * u) + '" x2="' + f(c.x) + '" y2="' + f(c.y + 2 * u) +
      '" stroke="rgba(40,24,8,.55)" style="stroke-width:' + f(10.5 * u) + '" stroke-linecap="round" pointer-events="none"/>' +
      '<line class="glow-line" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" style="stroke-width:' + f(6.4 * u) + ';stroke-dasharray:' + f(6.5 * u) + ' ' + f(5 * u) + '"/>' +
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
      '" stroke="rgba(20,12,5,.42)" style="stroke-width:' + f(12 * u) + '" stroke-linecap="round"/>' +
      '<line class="road-casing" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" style="stroke-width:' + f(11.8 * u) + '"/>' +
      '<line class="road-line" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" stroke="' + color + '" style="stroke-width:' + f(8.4 * u) + '"/>' +
      '<line class="road-planks" x1="' + f(a.x) + '" y1="' + f(a.y) + '" x2="' + f(c.x) + '" y2="' + f(c.y) +
      '" style="stroke-width:' + f(8.4 * u) + ';stroke-dasharray:' + f(1.7 * u) + ' ' + f(5.2 * u) + '"/>' +
      '<line class="road-highlight" x1="' + f(a.x) + '" y1="' + f(a.y - 1.7 * u) + '" x2="' + f(c.x) + '" y2="' + f(c.y - 1.7 * u) +
      '" style="stroke-width:' + f(1.7 * u) + '"/>' +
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
      '<circle class="ghost-ring" cx="' + f(v.x) + '" cy="' + f(v.y) + '" r="' + f(7.5 * u) +
      '" style="stroke-width:' + f(1.5 * u) + '"/>' +
      '<circle class="legal-dot" cx="' + f(v.x) + '" cy="' + f(v.y) + '" r="' + f(2.6 * u) + '"/>' +
      '<g class="ghost" transform="translate(' + f(v.x) + ' ' + f(v.y) + ') scale(0.68) translate(' + f(-v.x) + ' ' + f(-v.y) + ')">' +
      buildingSvg(v.x, v.y, myColor, ghostType, u, true) + '</g>' +
      '</g>';
  });

  const robberTile = tileById(state.robberTileId);
  if (robberTile) {
    const center = projectPoint(robberTile);
    s += robberSvg(center.x + 22 * u, center.y - 17 * u, u);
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
        ? '🏗️ Kezdő ház: koppints egy fénypontra a táblán (ingyen van).'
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
    ' aria-pressed="' + (selected ? 'true' : 'false') + '">' +
    '<span class="resource-chip-icon" aria-hidden="true">' + r.icon + '</span>' +
    '<span class="resource-chip-name">' + escapeHtml(r.name) + '</span>' +
    '<span class="resource-chip-count">neked: ' + count + '</span></button>';
}
function stepper(side, value, min, max) {
  return '<div class="trade-stepper" aria-label="Mennyiség">' +
    '<button type="button" data-trade-step="' + side + ':-1"' + (value <= min ? ' disabled' : '') + ' aria-label="Kevesebb">−</button>' +
    '<strong>' + value + ' db</strong>' +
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
    '<div class="trade-builder-title"><strong>Ajánlat a többieknek</strong><span>Válassz bal oldalt, mit adsz, jobb oldalt, mit kérsz.</span></div>' +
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

  let bankReason = '';
  if (!myMain) bankReason = state.phase === 'main' ? 'Csak a saját körödben cserélhetsz.' : 'A bankkal a dobás után cserélhetsz.';
  else if (tradeSelection.bankGive === tradeSelection.bankWant) bankReason = 'Válassz másik nyersanyagot, amit kapni szeretnél.';
  else if ((res[tradeSelection.bankGive] || 0) < 4) bankReason = '4 db ' + RESOURCES[tradeSelection.bankGive].name + ' kell hozzá (neked ' + (res[tradeSelection.bankGive] || 0) + ' van).';

  $('bankBox').innerHTML =
    '<div class="bank-head"><div><strong>Bank</strong><span>4 egyforma → 1 választott</span></div><span class="bank-rate">4 : 1</span></div>' +
    '<div class="bank-columns">' +
      '<section class="bank-side"><h3>Ebből adok 4-et</h3><div class="bank-chip-row">' +
        RES_ORDER.map((k) => bankChip('give', k, k === tradeSelection.bankGive, res[k] || 0)).join('') + '</div></section>' +
      '<div class="trade-flow-arrow" aria-hidden="true">→</div>' +
      '<section class="bank-side"><h3>Ezt kapom</h3><div class="bank-chip-row">' +
        RES_ORDER.map((k) => bankChip('want', k, k === tradeSelection.bankWant, res[k] || 0)).join('') + '</div></section>' +
    '</div>' +
    '<div class="trade-summary bank-summary">Adsz: <strong>4 ' + RESOURCES[tradeSelection.bankGive].icon + ' ' +
      escapeHtml(RESOURCES[tradeSelection.bankGive].name) + '</strong><span aria-hidden="true">→</span>Kapsz: <strong>1 ' +
      RESOURCES[tradeSelection.bankWant].icon + ' ' + escapeHtml(RESOURCES[tradeSelection.bankWant].name) + '</strong></div>' +
    '<button class="btn btn-outline btn-block trade-send" id="bankTradeBtn" type="button"' +
      (bankReason ? ' disabled' : '') + '>Csere a bankkal</button>' +
    (bankReason ? '<p class="trade-note">' + escapeHtml(bankReason) + '</p>' : '');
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
function handleBoardNode(node) {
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
        $('boardSvg').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    });
  });

  bindBoardCamera();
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
