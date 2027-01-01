// Szigetépítők – tiszta játékszabály-motor (nincs I/O, nincs dependency).
// A worker ezt használja; minden validáció szerveroldalon, itt történik.

export const RESOURCES = ['wood', 'clay', 'grain', 'wool', 'ore'];

export const COSTS = {
  road: { wood: 1, clay: 1 },
  house: { wood: 1, clay: 1, grain: 1, wool: 1 },
  city: { grain: 2, ore: 3 },
  devCard: { wool: 1, grain: 1, ore: 1 },
};
export const DEV_CARD_TYPES = ['knight', 'victoryPoint', 'roadBuilding', 'yearOfPlenty', 'monopoly'];
const DEV_DECK_COMPOSITION = [
  ...Array(14).fill('knight'),
  ...Array(5).fill('victoryPoint'),
  ...Array(2).fill('roadBuilding'),
  ...Array(2).fill('yearOfPlenty'),
  ...Array(2).fill('monopoly'),
];

export const BOT_NAMES = ['Boti', 'Robi', 'Zsiga', 'Pisti', 'Marci'];
export const PLAYER_COLORS = ['#e11d2e', '#2563eb', '#f97316', '#9333ea'];
export const WIN_POINTS = 10;
export const PIECE_LIMITS = { road: 15, house: 5, city: 4 };
export const MAX_PLAYERS = 4;
export const MIN_PLAYERS = 2;

const TILE_RESOURCES = [
  'wood', 'wood', 'wood', 'wood',
  'clay', 'clay', 'clay',
  'grain', 'grain', 'grain', 'grain',
  'wool', 'wool', 'wool', 'wool',
  'ore', 'ore', 'ore',
  'desert',
];
// A–R számkorongok a klasszikus sorrendben, kívülről befelé spirálban lerakva.
const NUMBER_TOKENS = [5, 2, 6, 3, 8, 10, 9, 12, 11, 4, 8, 10, 9, 4, 5, 6, 3, 11];
const PORT_TYPES = [null, null, null, null, 'wood', 'clay', 'grain', 'wool', 'ore'];

export class GameError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'GameError';
    this.status = status;
  }
}

function fail(message, status = 400) {
  throw new GameError(message, status);
}

function defaultId() {
  return globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function shuffle(arr, rng) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(rng() * (i + 1)));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function emptyResources() {
  return { wood: 0, clay: 0, grain: 0, wool: 0, ore: 0 };
}

export function resourceCount(player) {
  return RESOURCES.reduce((sum, r) => sum + (player.resources?.[r] || 0), 0);
}

export function validateName(name) {
  if (typeof name !== 'string') fail('Add meg a neved!');
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 1) fail('Add meg a neved!');
  if (trimmed.length > 24) fail('A név legfeljebb 24 karakter lehet.');
  return trimmed;
}

// ---------------------------------------------------------------- tábla ---

export function generateBoard(rng = Math.random) {
  const coords = [];
  for (let q = -2; q <= 2; q++) {
    for (let r = -2; r <= 2; r++) {
      if (Math.abs(q + r) <= 2) coords.push({ q, r });
    }
  }
  const resources = shuffle(TILE_RESOURCES, rng);
  const tiles = coords.map(({ q, r }, i) => ({
    id: `t${i}`,
    q,
    r,
    x: round(Math.sqrt(3) * (q + r / 2)),
    y: round(1.5 * r),
    resource: resources[i],
    number: null,
  }));

  // Számkorongok A–R sorrendben, spirálban kívülről befelé, a sivatagot
  // kihagyva. A kezdőpont úgy van megválasztva, hogy 6-os és 8-as soha
  // ne kerüljön szomszédos mezőre, bárhol is van a sivatag.
  const byCoord = new Map(tiles.map((t) => [`${t.q},${t.r}`, t]));
  const ring = (radius) => tiles
    .filter((t) => Math.max(Math.abs(t.q), Math.abs(t.r), Math.abs(t.q + t.r)) === radius)
    .sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x));
  const outer = ring(2);
  const spiral = [
    ...outer.slice(1), outer[0],
    ...ring(1),
    byCoord.get('0,0'),
  ];
  let numberIndex = 0;
  for (const tile of spiral) {
    if (tile.resource !== 'desert') tile.number = NUMBER_TOKENS[numberIndex++];
  }

  // Csúcsok (vertexek) és élek deduplikálva, koordináta alapján.
  const vertexByKey = new Map();
  const edgeByKey = new Map();
  const key = (x, y) => `${x.toFixed(3)},${y.toFixed(3)}`;

  for (const tile of tiles) {
    const corners = [];
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 180) * (60 * i - 30); // pointy-top hex
      const x = round(tile.x + Math.cos(angle));
      const y = round(tile.y + Math.sin(angle));
      const k = key(x, y);
      if (!vertexByKey.has(k)) {
        vertexByKey.set(k, { id: null, x, y, tileIds: [], adjacentVertexIds: [], edgeIds: [] });
      }
      const vertex = vertexByKey.get(k);
      if (!vertex.tileIds.includes(tile.id)) vertex.tileIds.push(tile.id);
      corners.push(vertex);
    }
    for (let i = 0; i < 6; i++) {
      const a = corners[i];
      const b = corners[(i + 1) % 6];
      const k = [key(a.x, a.y), key(b.x, b.y)].sort().join('|');
      if (!edgeByKey.has(k)) {
        edgeByKey.set(k, { id: null, a, b, tileIds: [] });
      }
      const edge = edgeByKey.get(k);
      if (!edge.tileIds.includes(tile.id)) edge.tileIds.push(tile.id);
    }
  }

  const vertices = [...vertexByKey.values()].sort((a, b) => a.y - b.y || a.x - b.x);
  vertices.forEach((v, i) => { v.id = `v${i}`; });

  const rawEdges = [...edgeByKey.values()].sort(
    (e1, e2) => (e1.a.y + e1.b.y) - (e2.a.y + e2.b.y) || (e1.a.x + e1.b.x) - (e2.a.x + e2.b.x),
  );
  const edges = rawEdges.map((e, i) => ({
    id: `e${i}`,
    vertexIds: [e.a.id, e.b.id],
    tileIds: e.tileIds,
  }));

  const vertexMap = new Map(vertices.map((v) => [v.id, v]));
  for (const edge of edges) {
    const [aId, bId] = edge.vertexIds;
    for (const [from, to] of [[aId, bId], [bId, aId]]) {
      const v = vertexMap.get(from);
      if (!v.adjacentVertexIds.includes(to)) v.adjacentVertexIds.push(to);
      if (!v.edgeIds.includes(edge.id)) v.edgeIds.push(edge.id);
    }
  }

  const ports = makePorts(edges, vertexMap, rng);

  return { tiles, vertices, edges, ports };
}

function makePorts(edges, vertexMap, rng = Math.random) {
  const coastal = edges
    .filter((e) => e.tileIds.length === 1)
    .map((e) => {
      const a = vertexMap.get(e.vertexIds[0]);
      const b = vertexMap.get(e.vertexIds[1]);
      return { edge: e, angle: Math.atan2((a.y + b.y) / 2, (a.x + b.x) / 2) };
    })
    .sort((x, y) => x.angle - y.angle);
  const portTypes = shuffle(PORT_TYPES, rng);
  const portSlots = [0, 3, 7, 10, 14, 17, 20, 24, 27];
  return portSlots.map((slot, i) => {
    const edge = coastal[slot % coastal.length].edge;
    const resource = portTypes[i];
    return {
      id: `p${i}`,
      edgeId: edge.id,
      vertexIds: [...edge.vertexIds],
      resource,
      ratio: resource ? 2 : 3,
    };
  });
}

function round(n) {
  return Math.round(n * 1000) / 1000;
}

// ------------------------------------------------------------- állapot ---

function makePlayer(id, name, isBot, color) {
  return {
    id,
    name,
    isBot: !!isBot,
    color,
    resources: emptyResources(),
    longestRoad: 0,
    hasLongestRoad: false,
    devCards: [],
    playedKnights: 0,
    hasLargestArmy: false,
    devCardPlayedTurn: null,
  };
}

function nextColor(state) {
  const used = new Set(state.players.map((p) => p.color));
  return PLAYER_COLORS.find((c) => !used.has(c)) || PLAYER_COLORS[state.players.length % 4];
}

function addLog(state, text, now, meta) {
  const entry = { id: state.nextLogId++, at: new Date(now).toISOString(), text };
  if (meta) entry.meta = meta;
  state.log.push(entry);
  if (state.log.length > 200) state.log = state.log.slice(-200);
}

// Régi (korábbi verzióval létrehozott) szobák állapotát kiegészíti az új mezőkkel.
function ensureStateShape(state) {
  if (!state.board.ports) {
    const vertexMap = new Map(state.board.vertices.map((v) => [v.id, v]));
    state.board.ports = makePorts(state.board.edges, vertexMap, () => 0.42);
  }
  if (!Array.isArray(state.devDeck)) {
    state.devDeck = shuffle(DEV_DECK_COMPOSITION, Math.random)
      .map((type, i) => ({ id: `dev-${i}`, type }));
  }
  if (!state.pendingDiscards) state.pendingDiscards = {};
  if (state.robberReturnPhase === undefined) state.robberReturnPhase = null;
  if (!state.freeRoadsRemaining) state.freeRoadsRemaining = 0;
  if (state.largestArmyHolderId === undefined) state.largestArmyHolderId = null;
  for (const p of state.players) {
    if (!Array.isArray(p.devCards)) p.devCards = [];
    if (!p.playedKnights) p.playedKnights = 0;
    if (p.hasLargestArmy === undefined) p.hasLargestArmy = false;
    if (p.devCardPlayedTurn === undefined) p.devCardPlayedTurn = null;
  }
  return state;
}

export function createGame({ code, hostId, hostName, solo = false, now = Date.now(), rng = Math.random, idGen = defaultId }) {
  const name = validateName(hostName);
  const board = generateBoard(rng);
  const desert = board.tiles.find((t) => t.resource === 'desert');
  const state = {
    code,
    version: 1,
    phase: 'lobby',
    hostId,
    players: [makePlayer(hostId, name, false, PLAYER_COLORS[0])],
    currentPlayerId: null,
    setup: null,
    board,
    buildings: [],
    roads: [],
    robberTileId: desert.id,
    dice: null,
    tradeOffer: null,
    devDeck: shuffle(DEV_DECK_COMPOSITION, rng).map((type, i) => ({ id: `dev-${i}`, type })),
    pendingDiscards: {},
    robberReturnPhase: null,
    freeRoadsRemaining: 0,
    log: [],
    winnerId: null,
    botThinking: null,
    createdAt: new Date(now).toISOString(),
    updatedAt: new Date(now).toISOString(),
    // belső mezők (a publikus állapotból kimaradnak):
    nextLogId: 1,
    turnNumber: 0,
    longestRoadHolderId: null,
    largestArmyHolderId: null,
    botTradeTurn: {},
  };
  addLog(state, `${name} létrehozta a szobát.`, now);
  if (solo) {
    for (const botName of BOT_NAMES.slice(0, 3)) {
      state.players.push(makePlayer(idGen(), botName, true, nextColor(state)));
    }
    addLog(state, 'Egyjátékos mód: Boti, Robi és Zsiga csatlakozott.', now);
    startGame(state, now, rng);
  }
  return state;
}

export function joinGame(state, { playerId, name, now = Date.now() }) {
  const next = structuredClone(state);
  const cleanName = validateName(name);
  if (next.phase !== 'lobby') fail('Ez a játék már elkezdődött, nem lehet csatlakozni.', 409);
  if (next.players.length >= MAX_PLAYERS) fail('A szoba megtelt (legfeljebb 4 játékos).', 409);
  if (next.players.some((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
    fail('Ez a név már foglalt ebben a szobában.', 409);
  }
  next.players.push(makePlayer(playerId, cleanName, false, nextColor(next)));
  if (!next.players.some((p) => !p.isBot && p.id !== playerId)) {
    next.hostId = playerId; // üres (csak botos) szobában a csatlakozó lesz a házigazda
  }
  addLog(next, `${cleanName} csatlakozott a szobához.`, now);
  next.version += 1;
  next.updatedAt = new Date(now).toISOString();
  return next;
}

function rollDie(rng) {
  return 1 + Math.min(5, Math.floor(rng() * 6));
}

function startGame(state, now, rng = Math.random) {
  // Kezdődobás: mindenki két kockával dob, a legnagyobb kezd,
  // döntetlennél az érintettek újradobnak.
  let contenders = state.players.map((p) => p.id);
  let startRolls = [];
  let starterId = contenders[0];
  for (let round = 0; round < 50; round++) {
    startRolls = contenders.map((playerId) => {
      const a = rollDie(rng);
      const b = rollDie(rng);
      return { playerId, a, b, total: a + b };
    });
    const max = Math.max(...startRolls.map((r) => r.total));
    const leaders = startRolls.filter((r) => r.total === max).map((r) => r.playerId);
    if (leaders.length === 1) { starterId = leaders[0]; break; }
    contenders = leaders;
    starterId = leaders[0];
  }
  const ids = state.players.map((p) => p.id);
  const startIndex = ids.indexOf(starterId);
  const baseOrder = [...ids.slice(startIndex), ...ids.slice(0, startIndex)];
  state.setup = {
    order: [...baseOrder, ...[...baseOrder].reverse()],
    baseOrder,
    startRolls,
    turnIndex: 0,
    step: 'house',
    pendingHouseVertexId: null,
  };
  state.phase = 'setup';
  state.currentPlayerId = baseOrder[0];
  state.dice = null;
  state.tradeOffer = null;
  state.winnerId = null;
  state.turnNumber = 1;
  state.pendingDiscards = {};
  state.robberReturnPhase = null;
  state.freeRoadsRemaining = 0;
  const rollsText = startRolls
    .map((r) => `${playerById(state, r.playerId).name}: ${r.total}`)
    .join(', ');
  addLog(state, `Kezdődobás (${rollsText}). ${playerById(state, starterId).name} kezd!`, now);
  addLog(state, 'A játék elkezdődött! Mindenki lerak 2 települést és 2 utat.', now);
}

function resetForRematch(state, now, rng) {
  state.board = generateBoard(rng);
  state.buildings = [];
  state.roads = [];
  state.robberTileId = state.board.tiles.find((t) => t.resource === 'desert').id;
  state.dice = null;
  state.tradeOffer = null;
  state.winnerId = null;
  state.botThinking = null;
  state.longestRoadHolderId = null;
  state.largestArmyHolderId = null;
  state.botTradeTurn = {};
  state.devDeck = shuffle(DEV_DECK_COMPOSITION, rng).map((type, i) => ({ id: `dev-${i}`, type }));
  state.pendingDiscards = {};
  state.robberReturnPhase = null;
  state.freeRoadsRemaining = 0;
  for (const p of state.players) {
    p.resources = emptyResources();
    p.longestRoad = 0;
    p.hasLongestRoad = false;
    p.devCards = [];
    p.playedKnights = 0;
    p.hasLargestArmy = false;
    p.devCardPlayedTurn = null;
  }
  addLog(state, 'Új játék indul ugyanazokkal a játékosokkal!', now);
  startGame(state, now, rng);
}

// ------------------------------------------------------------ segédek ---

function playerById(state, id) {
  return state.players.find((p) => p.id === id) || null;
}

function requirePlayer(state, id) {
  const p = playerById(state, id);
  if (!p) fail('Nem vagy játékos ebben a szobában.', 403);
  return p;
}

function requireHost(state, actorId) {
  requirePlayer(state, actorId);
  if (state.hostId !== actorId) fail('Ezt csak a házigazda teheti meg.', 403);
}

function requireCurrent(state, actorId) {
  if (state.currentPlayerId !== actorId) fail('Most nem te vagy soron.', 409);
}

function requirePhase(state, phases, message) {
  if (!phases.includes(state.phase)) fail(message || 'Ez most nem tehető meg.', 409);
}

function tileById(state, id) {
  return state.board.tiles.find((t) => t.id === id) || null;
}
function vertexById(state, id) {
  return state.board.vertices.find((v) => v.id === id) || null;
}
function edgeById(state, id) {
  return state.board.edges.find((e) => e.id === id) || null;
}
function buildingAt(state, vertexId) {
  return state.buildings.find((b) => b.vertexId === vertexId) || null;
}
function roadAt(state, edgeId) {
  return state.roads.find((r) => r.edgeId === edgeId) || null;
}

function pieceCount(state, playerId, type) {
  if (type === 'road') return state.roads.filter((r) => r.playerId === playerId).length;
  return state.buildings.filter((b) => b.playerId === playerId && b.type === type).length;
}

function canAfford(player, cost) {
  return Object.entries(cost).every(([r, n]) => (player.resources[r] || 0) >= n);
}

function pay(player, cost) {
  for (const [r, n] of Object.entries(cost)) player.resources[r] -= n;
}

function validResource(r) {
  return RESOURCES.includes(r);
}

// Ház helye szabályos-e (üres + távolságszabály)?
function houseSpotFree(state, vertexId) {
  const vertex = vertexById(state, vertexId);
  if (!vertex) return false;
  if (buildingAt(state, vertexId)) return false;
  return vertex.adjacentVertexIds.every((id) => !buildingAt(state, id));
}

// Kapcsolódik-e a csúcs a játékos úthálózatához?
function vertexConnectedToRoads(state, vertexId, playerId) {
  const vertex = vertexById(state, vertexId);
  return vertex.edgeIds.some((edgeId) => roadAt(state, edgeId)?.playerId === playerId);
}

// Út építhető-e: üres, és valamelyik végpontján keresztül kapcsolódik a
// saját hálózathoz, de ellenfél épületén nem haladhat át (az a végpont
// nem számít kapcsolódási pontnak).
function roadSpotLegal(state, edgeId, playerId) {
  const edge = edgeById(state, edgeId);
  if (!edge || roadAt(state, edgeId)) return false;
  return edge.vertexIds.some((vertexId) => {
    const building = buildingAt(state, vertexId);
    if (building && building.playerId !== playerId) return false; // blokkolt végpont
    if (building && building.playerId === playerId) return true;
    return vertexConnectedToRoads(state, vertexId, playerId);
  });
}

export function legalSetupHouseVertexIds(state) {
  return state.board.vertices.filter((v) => houseSpotFree(state, v.id)).map((v) => v.id);
}

export function legalSetupRoadEdgeIds(state) {
  const pending = state.setup?.pendingHouseVertexId;
  if (!pending) return [];
  const vertex = vertexById(state, pending);
  return vertex.edgeIds.filter((edgeId) => !roadAt(state, edgeId));
}

export function legalBuildRoadEdgeIds(state, playerId) {
  return state.board.edges.filter((e) => roadSpotLegal(state, e.id, playerId)).map((e) => e.id);
}

export function legalBuildHouseVertexIds(state, playerId) {
  return state.board.vertices
    .filter((v) => houseSpotFree(state, v.id) && vertexConnectedToRoads(state, v.id, playerId))
    .map((v) => v.id);
}

export function legalUpgradeCityVertexIds(state, playerId) {
  return state.buildings
    .filter((b) => b.playerId === playerId && b.type === 'house')
    .map((b) => b.vertexId);
}

// Rabló: mely mezőkre léphet, és ott kik az áldozatok (nyersanyaggal)?
export function robberOptions(state, playerId) {
  return state.board.tiles
    .filter((t) => t.id !== state.robberTileId)
    .map((tile) => {
      const victimIds = [];
      for (const v of state.board.vertices) {
        if (!v.tileIds.includes(tile.id)) continue;
        const b = buildingAt(state, v.id);
        if (b && b.playerId !== playerId && !victimIds.includes(b.playerId)) {
          const victim = playerById(state, b.playerId);
          if (victim && resourceCount(victim) > 0) victimIds.push(b.playerId);
        }
      }
      return { tileId: tile.id, victimIds };
    });
}

// -------------------------------------------------- pontok, leghosszabb út ---

export function computeLongestRoad(state, playerId) {
  const ownEdges = state.roads.filter((r) => r.playerId === playerId);
  if (ownEdges.length === 0) return 0;
  const edgeMap = new Map(state.board.edges.map((e) => [e.id, e]));
  const adjacency = new Map(); // vertexId -> [{edgeId, to}]
  for (const road of ownEdges) {
    const edge = edgeMap.get(road.edgeId);
    const [a, b] = edge.vertexIds;
    if (!adjacency.has(a)) adjacency.set(a, []);
    if (!adjacency.has(b)) adjacency.set(b, []);
    adjacency.get(a).push({ edgeId: road.edgeId, to: b });
    adjacency.get(b).push({ edgeId: road.edgeId, to: a });
  }
  const blocked = (vertexId) => {
    const b = buildingAt(state, vertexId);
    return b && b.playerId !== playerId;
  };

  let best = 0;
  const total = ownEdges.length;
  const used = new Set();

  function dfs(vertexId, length, isStart) {
    if (length > best) best = length;
    if (blocked(vertexId) && !isStart) return; // ellenfél épületén nem megy át
    if (length + (total - used.size) <= best) return; // branch & bound
    for (const step of adjacency.get(vertexId) || []) {
      if (used.has(step.edgeId)) continue;
      used.add(step.edgeId);
      dfs(step.to, length + 1, false);
      used.delete(step.edgeId);
    }
  }

  for (const road of ownEdges) {
    const edge = edgeMap.get(road.edgeId);
    for (const start of edge.vertexIds) dfs(start, 0, true);
  }
  return best;
}

export function hiddenVictoryPoints(state, playerId) {
  const player = playerById(state, playerId);
  return (player?.devCards || []).filter((c) => c.type === 'victoryPoint').length;
}

export function playerPoints(state, playerId, { includeHidden = true } = {}) {
  let points = 0;
  for (const b of state.buildings) {
    if (b.playerId === playerId) points += b.type === 'city' ? 2 : 1;
  }
  const player = playerById(state, playerId);
  if (player?.hasLongestRoad) points += 2;
  if (player?.hasLargestArmy) points += 2;
  if (includeHidden) points += hiddenVictoryPoints(state, playerId);
  return points;
}

export function bankTradeRate(state, playerId, giveResource) {
  let rate = 4;
  for (const port of state.board.ports || []) {
    const owned = port.vertexIds.some((vertexId) => buildingAt(state, vertexId)?.playerId === playerId);
    if (!owned) continue;
    if (port.resource === giveResource) rate = Math.min(rate, 2);
    else if (!port.resource) rate = Math.min(rate, 3);
  }
  return rate;
}

function recalcLargestArmy(state, now) {
  const max = Math.max(0, ...state.players.map((p) => p.playedKnights || 0));
  let holderId = null;
  if (max >= 3) {
    const leaders = state.players.filter((p) => (p.playedKnights || 0) === max);
    if (state.largestArmyHolderId && leaders.some((p) => p.id === state.largestArmyHolderId)) {
      holderId = state.largestArmyHolderId;
    } else if (leaders.length === 1) {
      holderId = leaders[0].id;
    }
  }
  if (holderId !== state.largestArmyHolderId) {
    state.largestArmyHolderId = holderId;
    if (holderId) {
      addLog(state, `${playerById(state, holderId).name} kapja a Legnagyobb lovagi hatalom kártyát (+2 pont)!`, now);
    }
  }
  for (const p of state.players) p.hasLargestArmy = p.id === holderId;
}

function recalcLongestRoad(state, now) {
  for (const p of state.players) p.longestRoad = computeLongestRoad(state, p.id);
  const max = Math.max(0, ...state.players.map((p) => p.longestRoad));
  let holderId = null;
  if (max >= 5) {
    const leaders = state.players.filter((p) => p.longestRoad === max);
    if (state.longestRoadHolderId && leaders.some((p) => p.id === state.longestRoadHolderId)) {
      holderId = state.longestRoadHolderId; // döntetlennél a korábbi birtokos megtartja
    } else if (leaders.length === 1) {
      holderId = leaders[0].id;
    }
  }
  if (holderId !== state.longestRoadHolderId) {
    state.longestRoadHolderId = holderId;
    if (holderId) {
      addLog(state, `${playerById(state, holderId).name} kapja a Leghosszabb út kártyát (+2 pont)!`, now);
    }
  }
  for (const p of state.players) p.hasLongestRoad = p.id === holderId;
}

function checkVictory(state, playerId, now) {
  if (state.phase === 'finished' || !playerId) return false;
  if (playerPoints(state, playerId) >= WIN_POINTS) {
    state.phase = 'finished';
    state.winnerId = playerId;
    state.tradeOffer = null;
    const hidden = hiddenVictoryPoints(state, playerId);
    if (hidden > 0) {
      addLog(state, `${playerById(state, playerId).name} felfedi rejtett győzelmi pont kártyáit: +${hidden} pont.`, now);
    }
    addLog(state, `🏆 ${playerById(state, playerId).name} elérte a 10 pontot és megnyerte a játékot!`, now);
    return true;
  }
  return false;
}

// ------------------------------------------------------------- akciók ---

function doStart(state, actorId, now, rng) {
  requireHost(state, actorId);
  requirePhase(state, ['lobby'], 'A játék már elkezdődött.');
  if (state.players.length < MIN_PLAYERS) fail('Legalább 2 játékos kell az indításhoz.');
  startGame(state, now, rng);
}

function doAddBot(state, actorId, now, idGen) {
  requireHost(state, actorId);
  requirePhase(state, ['lobby'], 'Botot csak a váróteremben lehet hozzáadni.');
  if (state.players.length >= MAX_PLAYERS) fail('A szoba megtelt (legfeljebb 4 játékos).', 409);
  const usedNames = new Set(state.players.map((p) => p.name.toLowerCase()));
  const botName = BOT_NAMES.find((n) => !usedNames.has(n.toLowerCase())) || `Bot ${state.players.length}`;
  const bot = makePlayer(idGen(), botName, true, nextColor(state));
  state.players.push(bot);
  addLog(state, `${botName} (bot) csatlakozott.`, now);
}

function doRemoveBot(state, actorId, action, now) {
  requireHost(state, actorId);
  requirePhase(state, ['lobby'], 'Botot csak a váróteremben lehet eltávolítani.');
  const target = playerById(state, action.playerId);
  if (!target || !target.isBot) fail('Ilyen bot nincs a szobában.', 404);
  state.players = state.players.filter((p) => p.id !== target.id);
  addLog(state, `${target.name} (bot) eltávolítva.`, now);
}

function doKick(state, actorId, action, now) {
  requireHost(state, actorId);
  requirePhase(state, ['lobby'], 'Játékost csak a váróteremből lehet kitenni.');
  if (action.playerId === actorId) fail('Magadat nem teheted ki.');
  const target = playerById(state, action.playerId);
  if (!target) fail('Ilyen játékos nincs a szobában.', 404);
  state.players = state.players.filter((p) => p.id !== target.id);
  addLog(state, `${target.name} ki lett téve a szobából.`, now);
}

function doLeave(state, actorId, now) {
  const actor = requirePlayer(state, actorId);
  if (state.phase === 'lobby' || state.phase === 'finished') {
    state.players = state.players.filter((p) => p.id !== actorId);
    addLog(state, `${actor.name} elhagyta a szobát.`, now);
    if (state.hostId === actorId) {
      const nextHost = state.players.find((p) => !p.isBot) || state.players[0];
      state.hostId = nextHost ? nextHost.id : null;
      if (nextHost && !nextHost.isBot) addLog(state, `${nextHost.name} lett az új házigazda.`, now);
    }
    if (state.players.length === 0) state.phase = 'finished';
    return;
  }
  // Játék közben: a távozó helyét bot veszi át, hogy a játék folytatódhasson.
  actor.isBot = true;
  addLog(state, `${actor.name} kilépett, a helyét bot veszi át.`, now);
  if (state.hostId === actorId) {
    const nextHost = state.players.find((p) => !p.isBot);
    if (nextHost) {
      state.hostId = nextHost.id;
      addLog(state, `${nextHost.name} lett az új házigazda.`, now);
    }
  }
  if (!state.players.some((p) => !p.isBot)) {
    state.phase = 'finished';
    state.winnerId = null;
    state.tradeOffer = null;
    addLog(state, 'Minden játékos kilépett, a játék véget ért.', now);
  }
}

function doRematch(state, actorId, now, rng) {
  requireHost(state, actorId);
  requirePhase(state, ['finished'], 'Új játékot csak a befejezett játék után lehet indítani.');
  if (state.players.length < MIN_PLAYERS) fail('Legalább 2 játékos kell az új játékhoz.');
  resetForRematch(state, now, rng);
}

function doPlaceSetupHouse(state, actorId, action, now) {
  requirePhase(state, ['setup'], 'Most nem a kezdő lerakás fázisa van.');
  requireCurrent(state, actorId);
  if (state.setup.step !== 'house') fail('Előbb az utat kell leraknod a házad mellé.', 409);
  const vertex = vertexById(state, action.vertexId);
  if (!vertex) fail('Ilyen csúcs nincs a táblán.');
  if (!houseSpotFree(state, action.vertexId)) {
    fail('Ide nem építhetsz házat: foglalt, vagy szomszédos csúcson már áll épület.');
  }
  const actor = requirePlayer(state, actorId);
  state.buildings.push({ vertexId: action.vertexId, playerId: actorId, type: 'house' });
  state.setup.pendingHouseVertexId = action.vertexId;
  state.setup.step = 'road';
  addLog(state, `${actor.name} házat rakott le.`, now);

  // Második ház: a szomszédos mezőkről 1-1 nyersanyag (sivatagról nem).
  const isSecondHouse = state.setup.turnIndex >= state.players.length;
  if (isSecondHouse) {
    const gained = [];
    for (const tileId of vertex.tileIds) {
      const tile = tileById(state, tileId);
      if (tile.resource !== 'desert') {
        actor.resources[tile.resource] += 1;
        gained.push(tile.resource);
      }
    }
    if (gained.length) {
      addLog(state, `${actor.name} kezdő nyersanyagot kapott a második háza mellől.`, now);
    }
  }
}

function doPlaceSetupRoad(state, actorId, action, now) {
  requirePhase(state, ['setup'], 'Most nem a kezdő lerakás fázisa van.');
  requireCurrent(state, actorId);
  if (state.setup.step !== 'road') fail('Előbb a házat kell leraknod.', 409);
  const edge = edgeById(state, action.edgeId);
  if (!edge) fail('Ilyen él nincs a táblán.');
  if (!edge.vertexIds.includes(state.setup.pendingHouseVertexId)) {
    fail('Az útnak a most lerakott házad mellé kell kerülnie.');
  }
  if (roadAt(state, action.edgeId)) fail('Itt már van út.');
  const actor = requirePlayer(state, actorId);
  state.roads.push({ edgeId: action.edgeId, playerId: actorId });
  addLog(state, `${actor.name} utat rakott le.`, now);
  state.setup.pendingHouseVertexId = null;
  state.setup.step = 'house';
  state.setup.turnIndex += 1;
  if (state.setup.turnIndex >= state.setup.order.length) {
    const starterId = state.setup.baseOrder[0];
    state.setup = null;
    state.phase = 'roll';
    state.currentPlayerId = starterId;
    addLog(state, `Kezdődik a játék! ${playerById(state, starterId).name} dob először.`, now);
  } else {
    state.currentPlayerId = state.setup.order[state.setup.turnIndex];
  }
}

function doRoll(state, actorId, now, rng) {
  requirePhase(state, ['roll'], 'Most nem dobhatsz.');
  requireCurrent(state, actorId);
  const actor = requirePlayer(state, actorId);
  const a = rollDie(rng);
  const b = rollDie(rng);
  const total = a + b;
  const producingTileIds = total === 7
    ? []
    : state.board.tiles
        .filter((t) => t.number === total && t.id !== state.robberTileId)
        .map((t) => t.id);
  state.dice = { a, b, total, playerId: actorId, producingTileIds };
  addLog(state, `${actor.name} dobott: ${a} + ${b} = ${total}.`, now);

  if (total === 7) {
    addLog(state, 'Hetes! Nem termelődik nyersanyag.', now);
    state.pendingDiscards = {};
    for (const p of state.players) {
      const count = resourceCount(p);
      if (count > 7) {
        const discardCount = Math.floor(count / 2);
        if (p.isBot) {
          botDiscardCards(state, p, discardCount, now);
        } else {
          state.pendingDiscards[p.id] = discardCount;
        }
      }
    }
    state.robberReturnPhase = 'main';
    if (Object.keys(state.pendingDiscards).length > 0) {
      state.phase = 'discard';
      addLog(state, 'Akinek 7-nél több kártyája van, eldobja a felét.', now);
    } else {
      state.phase = 'robber';
      addLog(state, 'A rablót mozgatni kell.', now);
    }
    return;
  }
  const gains = new Map();
  for (const tileId of producingTileIds) {
    const tile = tileById(state, tileId);
    for (const vertex of state.board.vertices) {
      if (!vertex.tileIds.includes(tileId)) continue;
      const building = buildingAt(state, vertex.id);
      if (!building) continue;
      const amount = building.type === 'city' ? 2 : 1;
      const owner = playerById(state, building.playerId);
      owner.resources[tile.resource] += amount;
      if (!gains.has(owner.id)) gains.set(owner.id, {});
      const perRes = gains.get(owner.id);
      perRes[tile.resource] = (perRes[tile.resource] || 0) + amount;
    }
  }
  if (gains.size === 0) {
    addLog(state, 'Senki nem kapott nyersanyagot.', now);
  } else {
    const parts = [...gains.entries()].map(([id, perRes]) => {
      const n = Object.values(perRes).reduce((a, b) => a + b, 0);
      return `${playerById(state, id).name} +${n}`;
    });
    const meta = {
      kind: 'production',
      gains: [...gains.entries()].map(([id, perRes]) => ({
        playerId: id, name: playerById(state, id).name, resources: perRes,
      })),
    };
    addLog(state, `Termelés: ${parts.join(', ')}.`, now, meta);
  }
  state.phase = 'main';
}

function botDiscardCards(state, bot, count, now) {
  // A bot a legkevésbé értékes, leginkább felesleges lapjait dobja el.
  let remaining = count;
  while (remaining > 0) {
    const candidates = RESOURCES.filter((r) => bot.resources[r] > 0)
      .sort((a, b) => (bot.resources[b] - bot.resources[a])
        || (RESOURCE_VALUE[a] - RESOURCE_VALUE[b]));
    if (!candidates.length) break;
    bot.resources[candidates[0]] -= 1;
    remaining -= 1;
  }
  addLog(state, `${bot.name} eldobott ${count} nyersanyagkártyát.`, now);
}

function doDiscard(state, actorId, action, now) {
  requirePhase(state, ['discard'], 'Most nem kell kártyát eldobnod.');
  const actor = requirePlayer(state, actorId);
  const required = state.pendingDiscards[actorId];
  if (!required) fail('Neked most nem kell kártyát eldobnod.', 409);
  const cards = action.resources || {};
  let total = 0;
  for (const [resource, count] of Object.entries(cards)) {
    if (!validResource(resource)) fail('Érvénytelen nyersanyag.');
    if (!Number.isInteger(count) || count < 0) fail('Érvénytelen darabszám.');
    if (count > (actor.resources[resource] || 0)) fail('Nincs ennyi kártyád ebből a nyersanyagból.');
    total += count;
  }
  if (total !== required) fail(`Pontosan ${required} kártyát kell eldobnod (most ${total} van kijelölve).`);
  for (const [resource, count] of Object.entries(cards)) actor.resources[resource] -= count;
  delete state.pendingDiscards[actorId];
  addLog(state, `${actor.name} eldobott ${required} nyersanyagkártyát.`, now);
  if (Object.keys(state.pendingDiscards).length === 0) {
    state.phase = 'robber';
    addLog(state, 'Most a rablót kell áthelyezni.', now);
  }
}

function doMoveRobber(state, actorId, action, now, rng) {
  requirePhase(state, ['robber'], 'Most nem kell rablót mozgatni.');
  requireCurrent(state, actorId);
  const tile = tileById(state, action.tileId);
  if (!tile) fail('Ilyen mező nincs a táblán.');
  if (action.tileId === state.robberTileId) fail('A rablót másik mezőre kell mozgatni.');
  const actor = requirePlayer(state, actorId);
  const options = robberOptions(state, actorId).find((o) => o.tileId === action.tileId);
  const victimIds = options ? options.victimIds : [];

  let victim = null;
  if (victimIds.length > 0) {
    if (!action.victimId) fail('Válaszd ki, kitől lopsz nyersanyagot!');
    if (!victimIds.includes(action.victimId)) fail('Ettől a játékostól itt nem lophatsz.');
    victim = playerById(state, action.victimId);
  } else if (action.victimId) {
    fail('Itt nincs kitől lopni.');
  }

  state.robberTileId = action.tileId;
  addLog(state, `${actor.name} áthelyezte a rablót.`, now);
  if (victim) {
    const pool = [];
    for (const r of RESOURCES) for (let i = 0; i < victim.resources[r]; i++) pool.push(r);
    const stolen = pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
    victim.resources[stolen] -= 1;
    actor.resources[stolen] += 1;
    addLog(state, `${actor.name} ellopott egy nyersanyagot ${victim.name} játékostól.`, now);
  }
  state.phase = state.robberReturnPhase || 'main';
  state.robberReturnPhase = null;
}

function doBuildRoad(state, actorId, action, now) {
  const usingFreeRoad = state.freeRoadsRemaining > 0;
  if (!(state.phase === 'main' || (state.phase === 'roll' && usingFreeRoad))) {
    fail('Utat csak a köröd fő fázisában építhetsz.', 409);
  }
  requireCurrent(state, actorId);
  const actor = requirePlayer(state, actorId);
  if (!edgeById(state, action.edgeId)) fail('Ilyen él nincs a táblán.');
  if (roadAt(state, action.edgeId)) fail('Itt már van út.');
  if (!roadSpotLegal(state, action.edgeId, actorId)) {
    fail('Az útnak kapcsolódnia kell a saját hálózatodhoz, és ellenfél épületén nem haladhat át.');
  }
  if (pieceCount(state, actorId, 'road') >= PIECE_LIMITS.road) fail('Nincs több útdarabod (15 a maximum).');
  if (usingFreeRoad) {
    state.freeRoadsRemaining -= 1;
  } else {
    if (!canAfford(actor, COSTS.road)) fail('Nincs elég nyersanyagod úthoz (fa + tégla kell).');
    pay(actor, COSTS.road);
  }
  state.roads.push({ edgeId: action.edgeId, playerId: actorId });
  addLog(state, usingFreeRoad ? `${actor.name} ingyen utat épített (Útépítés kártya).` : `${actor.name} utat épített.`, now);
  recalcLongestRoad(state, now);
  checkVictory(state, actorId, now);
}

function doBuildHouse(state, actorId, action, now) {
  requirePhase(state, ['main'], 'Házat csak a köröd fő fázisában építhetsz.');
  requireCurrent(state, actorId);
  const actor = requirePlayer(state, actorId);
  if (!vertexById(state, action.vertexId)) fail('Ilyen csúcs nincs a táblán.');
  if (!houseSpotFree(state, action.vertexId)) {
    fail('Ide nem építhetsz házat: foglalt, vagy szomszédos csúcson már áll épület.');
  }
  if (!vertexConnectedToRoads(state, action.vertexId, actorId)) {
    fail('A háznak a saját utadhoz kell kapcsolódnia.');
  }
  if (pieceCount(state, actorId, 'house') >= PIECE_LIMITS.house) fail('Nincs több házdarabod (5 a maximum), fejlessz várossá egyet!');
  if (!canAfford(actor, COSTS.house)) fail('Nincs elég nyersanyagod házhoz (fa, tégla, gabona, gyapjú kell).');
  pay(actor, COSTS.house);
  state.buildings.push({ vertexId: action.vertexId, playerId: actorId, type: 'house' });
  addLog(state, `${actor.name} házat épített.`, now);
  recalcLongestRoad(state, now); // ellenfél útját megszakíthatja
  checkVictory(state, actorId, now);
}

function doUpgradeCity(state, actorId, action, now) {
  requirePhase(state, ['main'], 'Várost csak a köröd fő fázisában építhetsz.');
  requireCurrent(state, actorId);
  const actor = requirePlayer(state, actorId);
  const building = buildingAt(state, action.vertexId);
  if (!building || building.playerId !== actorId || building.type !== 'house') {
    fail('Csak a saját házadat fejlesztheted várossá.');
  }
  if (pieceCount(state, actorId, 'city') >= PIECE_LIMITS.city) fail('Nincs több városdarabod (4 a maximum).');
  if (!canAfford(actor, COSTS.city)) fail('Nincs elég nyersanyagod városhoz (2 gabona + 3 érc kell).');
  pay(actor, COSTS.city);
  building.type = 'city';
  addLog(state, `${actor.name} várossá fejlesztette a házát.`, now);
  checkVictory(state, actorId, now);
}

function doBankTrade(state, actorId, action, now) {
  requirePhase(state, ['main'], 'Bankkal csak a köröd fő fázisában cserélhetsz.');
  requireCurrent(state, actorId);
  const actor = requirePlayer(state, actorId);
  if (!validResource(action.giveResource) || !validResource(action.wantResource)) {
    fail('Érvénytelen nyersanyag.');
  }
  if (action.giveResource === action.wantResource) fail('Ugyanazt nem cserélheted önmagára.');
  const rate = bankTradeRate(state, actorId, action.giveResource);
  if ((actor.resources[action.giveResource] || 0) < rate) {
    fail(`A banki cseréhez ${rate} egyforma nyersanyag kell.`);
  }
  actor.resources[action.giveResource] -= rate;
  actor.resources[action.wantResource] += 1;
  addLog(state, `${actor.name} bankkal cserélt (${rate}:1${rate < 4 ? ', kikötővel' : ''}).`, now);
}

function doCreateTrade(state, actorId, action, now, idGen) {
  requirePhase(state, ['main'], 'Kereskedelmi ajánlatot csak a köröd fő fázisában tehetsz.');
  requireCurrent(state, actorId);
  const actor = requirePlayer(state, actorId);
  if (state.tradeOffer) fail('Már van aktív kereskedelmi ajánlat.', 409);
  const { giveResource, giveCount, wantResource, wantCount } = action;
  if (!validResource(giveResource) || !validResource(wantResource)) fail('Érvénytelen nyersanyag.');
  if (giveResource === wantResource) fail('Ugyanazt nem cserélheted önmagára.');
  for (const n of [giveCount, wantCount]) {
    if (!Number.isInteger(n) || n < 1 || n > 20) fail('A darabszám 1 és 20 közötti egész szám legyen.');
  }
  if ((actor.resources[giveResource] || 0) < giveCount) {
    fail('Nincs ennyi nyersanyagod az ajánlathoz.');
  }
  const responses = {};
  for (const p of state.players) if (p.id !== actorId) responses[p.id] = 'pending';
  state.tradeOffer = {
    id: idGen(),
    fromPlayerId: actorId,
    giveResource,
    giveCount,
    wantResource,
    wantCount,
    responses,
    createdAt: new Date(now).toISOString(),
  };
  addLog(state, `${actor.name} kereskedelmi ajánlatot tett.`, now);
}

function doRespondTrade(state, actorId, action, now) {
  requirePhase(state, ['main'], 'Most nincs kereskedelmi fázis.');
  const offer = state.tradeOffer;
  if (!offer) fail('Nincs aktív kereskedelmi ajánlat.', 409);
  if (offer.fromPlayerId === actorId) fail('A saját ajánlatodra nem válaszolhatsz.');
  const actor = requirePlayer(state, actorId);
  if (!(actorId in offer.responses)) fail('Erre az ajánlatra nem válaszolhatsz.', 403);
  if (offer.responses[actorId] !== 'pending') fail('Erre az ajánlatra már válaszoltál.', 409);
  if (typeof action.accept !== 'boolean') fail('Jelezd, elfogadod-e az ajánlatot!');

  if (!action.accept) {
    offer.responses[actorId] = 'rejected';
    addLog(state, `${actor.name} elutasította az ajánlatot.`, now);
    if (Object.values(offer.responses).every((r) => r === 'rejected')) {
      state.tradeOffer = null;
      addLog(state, 'Mindenki elutasította az ajánlatot.', now);
    }
    return;
  }
  const from = playerById(state, offer.fromPlayerId);
  if ((from.resources[offer.giveResource] || 0) < offer.giveCount) {
    fail('Az ajánlattevőnek már nincs meg a felajánlott nyersanyaga.', 409);
  }
  if ((actor.resources[offer.wantResource] || 0) < offer.wantCount) {
    fail('Nincs elég nyersanyagod ehhez a cseréhez.');
  }
  from.resources[offer.giveResource] -= offer.giveCount;
  actor.resources[offer.giveResource] += offer.giveCount;
  actor.resources[offer.wantResource] -= offer.wantCount;
  from.resources[offer.wantResource] += offer.wantCount;
  addLog(state, `${actor.name} elfogadta ${from.name} ajánlatát, a csere megtörtént.`, now);
  state.tradeOffer = null;
}

function doCancelTrade(state, actorId, now) {
  requirePhase(state, ['main'], 'Most nincs kereskedelmi fázis.');
  if (!state.tradeOffer) fail('Nincs aktív kereskedelmi ajánlat.', 409);
  if (state.tradeOffer.fromPlayerId !== actorId) fail('Csak az ajánlattevő vonhatja vissza az ajánlatot.', 403);
  state.tradeOffer = null;
  addLog(state, `${requirePlayer(state, actorId).name} visszavonta az ajánlatát.`, now);
}

const DEV_CARD_NAMES = {
  knight: 'Lovag',
  victoryPoint: 'Győzelmi pont',
  roadBuilding: 'Útépítés',
  yearOfPlenty: 'Találmány',
  monopoly: 'Monopólium',
};

function playableDevCards(state, player) {
  if (!player || state.currentPlayerId !== player.id) return [];
  if (!['roll', 'main'].includes(state.phase)) return [];
  if (player.devCardPlayedTurn === state.turnNumber) return [];
  return (player.devCards || []).filter(
    (c) => c.type !== 'victoryPoint' && c.boughtTurn !== state.turnNumber,
  );
}

function doBuyDevCard(state, actorId, now) {
  requirePhase(state, ['main'], 'Fejlesztési kártyát csak a köröd fő fázisában vehetsz.');
  requireCurrent(state, actorId);
  const actor = requirePlayer(state, actorId);
  if (!state.devDeck.length) fail('Elfogyott a fejlesztési kártyapakli.', 409);
  if (!canAfford(actor, COSTS.devCard)) {
    fail('Nincs elég nyersanyagod fejlesztési kártyához (gyapjú, gabona, érc kell).');
  }
  pay(actor, COSTS.devCard);
  const card = state.devDeck.pop();
  actor.devCards.push({ ...card, boughtTurn: state.turnNumber });
  addLog(state, `${actor.name} fejlesztési kártyát vásárolt.`, now);
  checkVictory(state, actorId, now); // rejtett győzelmi ponttal azonnal nyerhet
}

function doPlayDevCard(state, actorId, action, now) {
  requirePhase(state, ['roll', 'main'], 'Fejlesztési kártyát csak a saját körödben játszhatsz ki.');
  requireCurrent(state, actorId);
  const actor = requirePlayer(state, actorId);
  const index = actor.devCards.findIndex((c) => c.id === action.cardId);
  if (index < 0) fail('Ilyen fejlesztési kártyád nincs.', 404);
  const card = actor.devCards[index];
  if (card.type === 'victoryPoint') fail('A győzelmi pont kártya nem játszható ki, rejtve számít.');
  if (card.boughtTurn === state.turnNumber) {
    fail('A vásárlás körében még nem játszhatod ki ezt a kártyát.', 409);
  }
  if (actor.devCardPlayedTurn === state.turnNumber) {
    fail('Ebben a körben már játszottál ki fejlesztési kártyát.', 409);
  }

  // Előbb validáljuk a kártyaspecifikus választást, hogy hiba esetén
  // a kártya ne vesszen el.
  if (card.type === 'yearOfPlenty') {
    if (!Array.isArray(action.resources) || action.resources.length !== 2
      || action.resources.some((r) => !validResource(r))) {
      fail('Válassz ki pontosan 2 nyersanyagot a Találmány kártyához.');
    }
  }
  if (card.type === 'monopoly' && !validResource(action.resource)) {
    fail('Nevezd meg a nyersanyagot a Monopólium kártyához.');
  }

  actor.devCards.splice(index, 1);
  actor.devCardPlayedTurn = state.turnNumber;
  addLog(state, `${actor.name} kijátszotta a ${DEV_CARD_NAMES[card.type]} kártyát.`, now);

  if (card.type === 'knight') {
    actor.playedKnights += 1;
    recalcLargestArmy(state, now);
    if (checkVictory(state, actorId, now)) return;
    state.robberReturnPhase = state.phase;
    state.phase = 'robber';
  } else if (card.type === 'roadBuilding') {
    const remainingPieces = PIECE_LIMITS.road - pieceCount(state, actorId, 'road');
    state.freeRoadsRemaining += Math.max(0, Math.min(2, remainingPieces));
    addLog(state, `${actor.name} ${state.freeRoadsRemaining} ingyen utat építhet.`, now);
  } else if (card.type === 'yearOfPlenty') {
    for (const r of action.resources) actor.resources[r] += 1;
  } else if (card.type === 'monopoly') {
    let taken = 0;
    for (const other of state.players) {
      if (other.id === actorId) continue;
      taken += other.resources[action.resource] || 0;
      other.resources[action.resource] = 0;
    }
    actor.resources[action.resource] += taken;
    addLog(state, `${actor.name} monopóliuma ${taken} kártyát hozott.`, now);
  }
}

function doEndTurn(state, actorId, now) {
  requirePhase(state, ['main'], 'Most nem fejezheted be a kört.');
  requireCurrent(state, actorId);
  const actor = requirePlayer(state, actorId);
  if (checkVictory(state, actorId, now)) return;
  state.tradeOffer = null;
  state.freeRoadsRemaining = 0;
  const index = state.players.findIndex((p) => p.id === actorId);
  const next = state.players[(index + 1) % state.players.length];
  state.currentPlayerId = next.id;
  state.phase = 'roll';
  state.dice = null;
  state.turnNumber += 1;
  addLog(state, `${actor.name} befejezte a körét. ${next.name} következik.`, now);
  checkVictory(state, next.id, now); // kör elején is lehet 10 pontja (pl. leghosszabb út)
}

// ---------------------------------------------------------------- botok ---

const RESOURCE_VALUE = { wood: 1.0, clay: 1.0, grain: 1.1, wool: 0.9, ore: 1.1 };

function pips(number) {
  return number == null ? 0 : 6 - Math.abs(7 - number);
}

function vertexScore(state, vertexId, player) {
  const vertex = vertexById(state, vertexId);
  let score = 0;
  const seen = new Set();
  for (const tileId of vertex.tileIds) {
    const tile = tileById(state, tileId);
    if (tile.resource === 'desert') continue;
    score += pips(tile.number) * RESOURCE_VALUE[tile.resource];
    if (!seen.has(tile.resource)) {
      seen.add(tile.resource);
      score += 1.6; // diverzitás
      // hiányzó erőforrás (amiből a játékosnak nincs termelése) extra érték
      const produces = state.buildings.some(
        (b) => b.playerId === player.id
          && vertexById(state, b.vertexId).tileIds.some((id) => tileById(state, id).resource === tile.resource),
      );
      if (!produces && state.buildings.some((b) => b.playerId === player.id)) score += 2.2;
    }
  }
  return score;
}

function bestByScore(ids, scoreFn) {
  let best = null;
  let bestScore = -Infinity;
  for (const id of ids) {
    const s = scoreFn(id);
    if (s > bestScore) { bestScore = s; best = id; }
  }
  return best;
}

function botSetupHouse(state, bot, now) {
  const legal = legalSetupHouseVertexIds(state);
  const vertexId = bestByScore(legal, (id) => vertexScore(state, id, bot));
  doPlaceSetupHouse(state, bot.id, { vertexId }, now);
  return `${bot.name} jó helyet keresett a házának…`;
}

function botSetupRoad(state, bot, now) {
  const legal = legalSetupRoadEdgeIds(state);
  const edgeId = bestByScore(legal, (id) => {
    const edge = edgeById(state, id);
    const other = edge.vertexIds.find((v) => v !== state.setup.pendingHouseVertexId);
    // a következő elérhető házhely értéke + a csúcs saját értéke
    const vertex = vertexById(state, other);
    let reach = 0;
    for (const adjId of vertex.adjacentVertexIds) {
      if (houseSpotFree(state, adjId)) reach = Math.max(reach, vertexScore(state, adjId, bot));
    }
    return reach + vertexScore(state, other, bot) * 0.3;
  });
  doPlaceSetupRoad(state, bot.id, { edgeId }, now);
  return `${bot.name} utat rakott a háza mellé.`;
}

function botRobber(state, bot, now, rng) {
  const options = robberOptions(state, bot.id);
  const scored = options.map((option) => {
    const tile = tileById(state, option.tileId);
    let score = 0;
    for (const vertex of state.board.vertices) {
      if (!vertex.tileIds.includes(tile.id)) continue;
      const b = buildingAt(state, vertex.id);
      if (!b) continue;
      const weight = pips(tile.number) * (b.type === 'city' ? 2 : 1);
      score += b.playerId === bot.id ? -weight * 2 : weight;
    }
    const richestVictim = Math.max(
      0,
      ...option.victimIds.map((id) => resourceCount(playerById(state, id))),
    );
    score += richestVictim * 0.8;
    if (tile.resource === 'desert') score -= 3;
    return { ...option, score };
  });
  scored.sort((x, y) => y.score - x.score);
  const choice = scored[0];
  let victimId;
  if (choice.victimIds.length) {
    victimId = choice.victimIds.reduce((a, b) =>
      resourceCount(playerById(state, a)) >= resourceCount(playerById(state, b)) ? a : b);
  }
  doMoveRobber(state, bot.id, { tileId: choice.tileId, victimId }, now, rng);
  return victimId
    ? `${bot.name} a rablót mozgatta és lopott.`
    : `${bot.name} áthelyezte a rablót.`;
}

function missingFor(player, cost) {
  const missing = {};
  let total = 0;
  for (const [r, n] of Object.entries(cost)) {
    const lack = Math.max(0, n - (player.resources[r] || 0));
    if (lack) { missing[r] = lack; total += lack; }
  }
  return { missing, total };
}

// Van-e olyan felesleg, amiből bankkal cserélhet a hiányzóra?
function botBankTradePlan(state, bot, cost) {
  const { missing, total } = missingFor(bot, cost);
  if (total === 0) return null;
  const want = Object.keys(missing)[0];
  let bestGive = null;
  for (const r of RESOURCES) {
    if (r === want) continue;
    const keep = cost[r] || 0;
    if ((bot.resources[r] || 0) - keep >= bankTradeRate(state, bot.id, r)) {
      if (!bestGive || bot.resources[r] > bot.resources[bestGive]) bestGive = r;
    }
  }
  return bestGive ? { giveResource: bestGive, wantResource: want } : null;
}

function botPlayableCard(state, bot, type) {
  return playableDevCards(state, bot).find((c) => c.type === type) || null;
}

function botRobberBlocks(state, bot) {
  return state.board.vertices.some((v) => v.tileIds.includes(state.robberTileId)
    && buildingAt(state, v.id)?.playerId === bot.id);
}

function botKnightStep(state, bot, now) {
  const knight = botPlayableCard(state, bot, 'knight');
  if (!knight) return null;
  const armyRace = bot.playedKnights >= 2 && !bot.hasLargestArmy;
  if (!botRobberBlocks(state, bot) && !armyRace) return null;
  doPlayDevCard(state, bot.id, { cardId: knight.id }, now);
  return `${bot.name} lovagkártyát játszott ki.`;
}

function botDevCardStep(state, bot, now, citySpots, houseSpots) {
  const target = citySpots.length ? COSTS.city : houseSpots.length ? COSTS.house : COSTS.road;
  const { missing, total } = missingFor(bot, target);

  const invention = botPlayableCard(state, bot, 'yearOfPlenty');
  if (invention && total >= 1 && total <= 2) {
    const picks = [];
    for (const [r, n] of Object.entries(missing)) for (let i = 0; i < n; i++) picks.push(r);
    while (picks.length < 2) picks.push('ore');
    doPlayDevCard(state, bot.id, { cardId: invention.id, resources: picks.slice(0, 2) }, now);
    return `${bot.name} Találmány kártyát játszott ki.`;
  }

  const monopoly = botPlayableCard(state, bot, 'monopoly');
  if (monopoly) {
    let bestResource = null;
    let bestCount = 0;
    for (const r of RESOURCES) {
      const count = state.players
        .filter((p) => p.id !== bot.id)
        .reduce((sum, p) => sum + (p.resources[r] || 0), 0);
      const value = count + (missing[r] ? 2 : 0);
      if (value > bestCount) { bestCount = value; bestResource = r; }
    }
    if (bestResource && bestCount >= 3) {
      doPlayDevCard(state, bot.id, { cardId: monopoly.id, resource: bestResource }, now);
      return `${bot.name} Monopólium kártyát játszott ki.`;
    }
  }

  const roadCard = botPlayableCard(state, bot, 'roadBuilding');
  if (roadCard) {
    const roadSpots = legalBuildRoadEdgeIds(state, bot.id);
    const opensHouse = roadSpots.some((edgeId) => edgeById(state, edgeId).vertexIds
      .some((v) => houseSpotFree(state, v)));
    if (roadSpots.length && (opensHouse || bot.longestRoad >= 3 || houseSpots.length === 0)) {
      doPlayDevCard(state, bot.id, { cardId: roadCard.id }, now);
      return `${bot.name} Útépítés kártyát játszott ki.`;
    }
  }

  const knightText = botKnightStep(state, bot, now);
  if (knightText) return knightText;
  return null;
}

function botMainStep(state, bot, now, idGen) {
  const citySpotsEarly = pieceCount(state, bot.id, 'city') < PIECE_LIMITS.city
    ? legalUpgradeCityVertexIds(state, bot.id) : [];
  const houseSpotsEarly = pieceCount(state, bot.id, 'house') < PIECE_LIMITS.house
    ? legalBuildHouseVertexIds(state, bot.id) : [];

  // 0) Ingyen utak (Útépítés kártya)
  if (state.freeRoadsRemaining > 0) {
    const roadSpots = legalBuildRoadEdgeIds(state, bot.id);
    if (roadSpots.length) {
      const edgeId = bestByScore(roadSpots, (id) => {
        const edge = edgeById(state, id);
        return Math.max(...edge.vertexIds.map((v) => vertexScore(state, v, bot)));
      });
      doBuildRoad(state, bot.id, { edgeId }, now);
      return `${bot.name} ingyen utat épített.`;
    }
    state.freeRoadsRemaining = 0;
  }

  // 0b) Fejlesztési kártya kijátszása, ha hasznos
  const devText = botDevCardStep(state, bot, now, citySpotsEarly, houseSpotsEarly);
  if (devText) return devText;

  // 1) Város
  const citySpots = pieceCount(state, bot.id, 'city') < PIECE_LIMITS.city
    ? legalUpgradeCityVertexIds(state, bot.id) : [];
  if (citySpots.length && canAfford(bot, COSTS.city)) {
    const vertexId = bestByScore(citySpots, (id) => vertexScore(state, id, bot));
    doUpgradeCity(state, bot.id, { vertexId }, now);
    return `${bot.name} várost épített!`;
  }
  // 2) Ház
  const houseSpots = pieceCount(state, bot.id, 'house') < PIECE_LIMITS.house
    ? legalBuildHouseVertexIds(state, bot.id) : [];
  if (houseSpots.length && canAfford(bot, COSTS.house)) {
    const vertexId = bestByScore(houseSpots, (id) => vertexScore(state, id, bot));
    doBuildHouse(state, bot.id, { vertexId }, now);
    return `${bot.name} házat épített.`;
  }
  // 3) Bankcsere a hiányzó nyersanyagra (város > ház prioritással)
  if (citySpots.length) {
    const plan = botBankTradePlan(state, bot, COSTS.city);
    if (plan) {
      doBankTrade(state, bot.id, plan, now);
      return `${bot.name} bankkal cserélt a városához.`;
    }
  }
  if (houseSpots.length) {
    const plan = botBankTradePlan(state, bot, COSTS.house);
    if (plan) {
      doBankTrade(state, bot.id, plan, now);
      return `${bot.name} bankkal cserélt a házához.`;
    }
  }
  // 4) Út, ha új házhelyet nyit vagy a leghosszabb útra hajt,
  //    és nem teszi tönkre a majdnem kész ház/város költségét.
  const roadSpots = pieceCount(state, bot.id, 'road') < PIECE_LIMITS.road
    ? legalBuildRoadEdgeIds(state, bot.id) : [];
  const savingForHouse = houseSpots.length && missingFor(bot, COSTS.house).total <= 1;
  const savingForCity = citySpots.length && missingFor(bot, COSTS.city).total <= 1;
  if (roadSpots.length && canAfford(bot, COSTS.road) && !savingForHouse && !savingForCity) {
    const scored = roadSpots.map((edgeId) => {
      const edge = edgeById(state, edgeId);
      let opens = 0;
      for (const vertexId of edge.vertexIds) {
        if (houseSpotFree(state, vertexId)) {
          opens = Math.max(opens, vertexScore(state, vertexId, bot));
        }
      }
      return { edgeId, opens };
    }).sort((a, b) => b.opens - a.opens);
    const wantsLongest = bot.longestRoad >= 4 && !bot.hasLongestRoad;
    if (scored[0].opens > 0 || wantsLongest || houseSpots.length === 0) {
      doBuildRoad(state, bot.id, { edgeId: scored[0].edgeId }, now);
      return `${bot.name} utat épített.`;
    }
  }
  // 4b) Fejlesztési kártya vásárlása, ha megteheti és nem egy építéstől
  //     veszi el az utolsó hiányzó nyersanyagot.
  if (state.devDeck.length && canAfford(bot, COSTS.devCard) && bot.devCards.length < 4) {
    const almostHouse = houseSpots.length && missingFor(bot, COSTS.house).total <= 1;
    const almostCity = citySpots.length && missingFor(bot, COSTS.city).total <= 1;
    if ((!houseSpots.length && !citySpots.length) || resourceCount(bot) >= 8
      || (!almostHouse && !almostCity && resourceCount(bot) >= 6)) {
      doBuyDevCard(state, bot.id, now);
      return `${bot.name} fejlesztési kártyát vásárolt.`;
    }
  }

  // 5) Kereskedelmi ajánlat, ha egy nyersanyag hiányzik és van feleslege
  //    (körönként egyszer, hogy elutasítás után ne ismételje).
  if (!state.tradeOffer && state.botTradeTurn[bot.id] !== state.turnNumber) {
    const target = citySpots.length ? COSTS.city : houseSpots.length ? COSTS.house : COSTS.road;
    const { missing, total } = missingFor(bot, target);
    if (total === 1) {
      const want = Object.keys(missing)[0];
      const surplus = RESOURCES
        .filter((r) => r !== want && (bot.resources[r] || 0) - (target[r] || 0) >= 2)
        .sort((a, b) => bot.resources[b] - bot.resources[a])[0];
      if (surplus) {
        state.botTradeTurn[bot.id] = state.turnNumber;
        doCreateTrade(state, bot.id, {
          giveResource: surplus, giveCount: 2, wantResource: want, wantCount: 1,
        }, now, idGen);
        return `${bot.name} kereskedelmi ajánlatot tett.`;
      }
    }
  }
  // 6) Kör vége
  doEndTurn(state, bot.id, now);
  return `${bot.name} befejezte a körét.`;
}

function botRespondTrade(state, bot, now) {
  const offer = state.tradeOffer;
  const hasEnough = (bot.resources[offer.wantResource] || 0) >= offer.wantCount;
  let accept = false;
  if (hasEnough) {
    const remaining = bot.resources[offer.wantResource] - offer.wantCount;
    const needsReceived = (bot.resources[offer.giveResource] || 0) <= 1;
    const fairRatio = offer.giveCount >= offer.wantCount;
    accept = (remaining >= 1 && needsReceived) || (fairRatio && remaining >= 0 && needsReceived)
      || (offer.giveCount > offer.wantCount && remaining >= 1);
  }
  doRespondTrade(state, bot.id, { accept }, now);
  return accept
    ? `${bot.name} elfogadta a kereskedelmi ajánlatot.`
    : `${bot.name} elutasította a kereskedelmi ajánlatot.`;
}

function doBotStep(state, actorId, now, rng, idGen) {
  requireHost(state, actorId);
  if (state.phase === 'finished') fail('A játék már véget ért.', 409);
  if (state.phase === 'lobby') fail('A játék még nem kezdődött el.', 409);

  // Eldobási fázis: a bot automatikusan eldob, emberre várunk.
  if (state.phase === 'discard') {
    const pendingBot = state.players.find((p) => p.isBot && state.pendingDiscards[p.id]);
    if (pendingBot) {
      const count = state.pendingDiscards[pendingBot.id];
      botDiscardCards(state, pendingBot, count, now);
      delete state.pendingDiscards[pendingBot.id];
      if (Object.keys(state.pendingDiscards).length === 0) state.phase = 'robber';
      state.botThinking = { playerId: pendingBot.id, text: `${pendingBot.name} eldobta a felesleges kártyáit.` };
      return;
    }
    fail('Eldobásra várunk egy játékostól.', 409);
  }

  // Előbb a kereskedelmi ajánlatra váró bot válaszol.
  if (state.tradeOffer) {
    const pendingBot = state.players.find(
      (p) => p.isBot && state.tradeOffer.responses[p.id] === 'pending',
    );
    if (pendingBot) {
      const text = botRespondTrade(state, pendingBot, now);
      state.botThinking = { playerId: pendingBot.id, text };
      return;
    }
    // Ha emberre várunk és a soron lévő bot az ajánlattevő, rövid ideig várunk
    // a válaszra, de az ajánlat 20 másodperc után lejár, hogy a bot köre
    // ne akadjon el végtelenül egy meg nem érkező emberi válasz miatt.
    if (playerById(state, state.currentPlayerId)?.isBot) {
      const createdMs = Date.parse(state.tradeOffer.createdAt || '');
      const allRejected = Object.values(state.tradeOffer.responses || {})
        .every((r) => r === 'rejected');
      if (allRejected || (Number.isFinite(createdMs) && now - createdMs >= 20000)) {
        const offerer = playerById(state, state.tradeOffer.fromPlayerId);
        state.tradeOffer = null;
        addLog(state, allRejected
          ? 'Mindenki elutasította az ajánlatot.'
          : `${offerer ? offerer.name : 'A bot'} ajánlata válasz nélkül lejárt.`, now);
        // fallthrough: a soron lévő bot folytatja a körét
      } else {
        fail('A bot kereskedelmi ajánlatára még válaszra várunk.', 409);
      }
    }
  }

  const current = playerById(state, state.currentPlayerId);
  if (!current || !current.isBot) fail('Most nem bot van soron.', 409);

  let text;
  if (state.phase === 'setup') {
    text = state.setup.step === 'house'
      ? botSetupHouse(state, current, now)
      : botSetupRoad(state, current, now);
  } else if (state.phase === 'roll') {
    text = botKnightStep(state, current, now);
    if (!text) {
      // Ingyen út dobás előtt (Útépítés kártya után lovag nem jöhet ugyanabban a körben,
      // de a kártya kijátszása után a bot még a dobás előtt lerakhatja az utakat.)
      if (state.freeRoadsRemaining > 0 && legalBuildRoadEdgeIds(state, current.id).length) {
        const edgeId = legalBuildRoadEdgeIds(state, current.id)[0];
        doBuildRoad(state, current.id, { edgeId }, now);
        text = `${current.name} ingyen utat épített.`;
      } else {
        state.freeRoadsRemaining = 0;
        doRoll(state, current.id, now, rng);
        text = `${current.name} dobott: ${state.dice.total}.`;
      }
    }
  } else if (state.phase === 'robber') {
    text = botRobber(state, current, now, rng);
  } else if (state.phase === 'main') {
    text = botMainStep(state, current, now, idGen);
  } else {
    fail('Most nincs bot lépés.', 409);
  }
  state.botThinking = { playerId: current.id, text };
}

// ---------------------------------------------------------- fő belépés ---

export function applyAction(state, actorId, action, { now = Date.now(), rng = Math.random, idGen = defaultId } = {}) {
  if (!action || typeof action.type !== 'string') fail('Érvénytelen akció.');
  const next = ensureStateShape(structuredClone(state));
  requirePlayer(next, actorId);
  if (action.type !== 'botStep') next.botThinking = null;

  switch (action.type) {
    case 'start': doStart(next, actorId, now, rng); break;
    case 'addBot': doAddBot(next, actorId, now, idGen); break;
    case 'removeBot': doRemoveBot(next, actorId, action, now); break;
    case 'kick': doKick(next, actorId, action, now); break;
    case 'leave': doLeave(next, actorId, now); break;
    case 'rematch': doRematch(next, actorId, now, rng); break;
    case 'placeSetupHouse': doPlaceSetupHouse(next, actorId, action, now); break;
    case 'placeSetupRoad': doPlaceSetupRoad(next, actorId, action, now); break;
    case 'roll': doRoll(next, actorId, now, rng); break;
    case 'buildRoad': doBuildRoad(next, actorId, action, now); break;
    case 'buildHouse': doBuildHouse(next, actorId, action, now); break;
    case 'upgradeCity': doUpgradeCity(next, actorId, action, now); break;
    case 'discard': doDiscard(next, actorId, action, now); break;
    case 'moveRobber': doMoveRobber(next, actorId, action, now, rng); break;
    case 'createTrade': doCreateTrade(next, actorId, action, now, idGen); break;
    case 'respondTrade': doRespondTrade(next, actorId, action, now); break;
    case 'cancelTrade': doCancelTrade(next, actorId, now); break;
    case 'buyDevCard': doBuyDevCard(next, actorId, now); break;
    case 'playDevCard': doPlayDevCard(next, actorId, action, now); break;
    case 'bankTrade': doBankTrade(next, actorId, action, now); break;
    case 'endTurn': doEndTurn(next, actorId, now); break;
    case 'botStep': doBotStep(next, actorId, now, rng, idGen); break;
    default: fail(`Ismeretlen akció: ${action.type}`);
  }

  next.version += 1;
  next.updatedAt = new Date(now).toISOString();
  return next;
}

// ------------------------------------------------------ publikus állapot ---

function legalForViewer(state, viewerId) {
  const viewer = playerById(state, viewerId);
  const isHost = state.hostId === viewerId;
  const isCurrent = state.currentPlayerId === viewerId;
  const legal = {
    canStart: isHost && state.phase === 'lobby' && state.players.length >= MIN_PLAYERS,
    canAddBot: isHost && state.phase === 'lobby' && state.players.length < MAX_PLAYERS,
    canRematch: isHost && state.phase === 'finished' && state.players.length >= MIN_PLAYERS,
    canRoll: isCurrent && state.phase === 'roll',
    canEndTurn: isCurrent && state.phase === 'main',
    canCancelTrade: !!state.tradeOffer && state.tradeOffer.fromPlayerId === viewerId,
    canRespondTrade: !!state.tradeOffer
      && state.phase === 'main'
      && state.tradeOffer.responses[viewerId] === 'pending',
    setupHouseVertexIds: [],
    setupRoadEdgeIds: [],
    buildRoadEdgeIds: [],
    buildHouseVertexIds: [],
    upgradeCityVertexIds: [],
    robberTileIds: [],
    robberVictims: [],
    affordable: { road: false, house: false, city: false, devCard: false },
    bankRates: { wood: 4, clay: 4, grain: 4, wool: 4, ore: 4 },
    canBuyDevCard: false,
    playableDevCardIds: [],
    discardRequired: 0,
  };
  if (!viewer) return legal;
  legal.affordable = {
    road: canAfford(viewer, COSTS.road),
    house: canAfford(viewer, COSTS.house),
    city: canAfford(viewer, COSTS.city),
    devCard: canAfford(viewer, COSTS.devCard),
  };
  for (const r of RESOURCES) legal.bankRates[r] = bankTradeRate(state, viewerId, r);
  legal.canBuyDevCard = isCurrent && state.phase === 'main'
    && legal.affordable.devCard && state.devDeck.length > 0;
  legal.playableDevCardIds = playableDevCards(state, viewer).map((c) => c.id);
  legal.discardRequired = state.pendingDiscards[viewerId] || 0;
  if (isCurrent && state.phase === 'setup') {
    if (state.setup.step === 'house') legal.setupHouseVertexIds = legalSetupHouseVertexIds(state);
    else legal.setupRoadEdgeIds = legalSetupRoadEdgeIds(state);
  }
  if (isCurrent && (state.phase === 'main'
    || (state.phase === 'roll' && state.freeRoadsRemaining > 0))) {
    if ((legal.affordable.road || state.freeRoadsRemaining > 0)
      && pieceCount(state, viewerId, 'road') < PIECE_LIMITS.road) {
      legal.buildRoadEdgeIds = legalBuildRoadEdgeIds(state, viewerId);
    }
  }
  if (isCurrent && state.phase === 'main') {
    if (legal.affordable.house && pieceCount(state, viewerId, 'house') < PIECE_LIMITS.house) {
      legal.buildHouseVertexIds = legalBuildHouseVertexIds(state, viewerId);
    }
    if (legal.affordable.city && pieceCount(state, viewerId, 'city') < PIECE_LIMITS.city) {
      legal.upgradeCityVertexIds = legalUpgradeCityVertexIds(state, viewerId);
    }
  }
  if (isCurrent && state.phase === 'robber') {
    const options = robberOptions(state, viewerId);
    legal.robberTileIds = options.map((o) => o.tileId);
    legal.robberVictims = options;
  }
  return legal;
}

export function publicState(rawState, viewerPlayerId) {
  const state = ensureStateShape(structuredClone(rawState));
  return {
    code: state.code,
    version: state.version,
    phase: state.phase,
    hostId: state.hostId,
    viewerPlayerId,
    players: state.players.map((p) => {
      const pub = {
        id: p.id,
        name: p.name,
        isBot: p.isBot,
        color: p.color,
        // Rejtett győzelmi pont csak a tulajdonosnak (és játék végén mindenkinek) látszik.
        points: playerPoints(state, p.id, {
          includeHidden: p.id === viewerPlayerId || state.phase === 'finished',
        }),
        longestRoad: p.longestRoad,
        hasLongestRoad: p.hasLongestRoad,
        playedKnights: p.playedKnights || 0,
        hasLargestArmy: !!p.hasLargestArmy,
        devCardCount: (p.devCards || []).length,
        resourceCount: resourceCount(p),
      };
      if (p.id === viewerPlayerId) {
        pub.resources = { ...p.resources };
        pub.devCards = structuredClone(p.devCards || []);
      }
      return pub;
    }),
    currentPlayerId: state.currentPlayerId,
    setup: state.setup ? structuredClone(state.setup) : null,
    board: structuredClone(state.board),
    buildings: structuredClone(state.buildings),
    roads: structuredClone(state.roads),
    robberTileId: state.robberTileId,
    dice: state.dice ? { ...state.dice, producingTileIds: [...state.dice.producingTileIds] } : null,
    tradeOffer: state.tradeOffer ? structuredClone(state.tradeOffer) : null,
    devDeckCount: state.devDeck.length,
    pendingDiscards: { ...state.pendingDiscards },
    freeRoadsRemaining: state.freeRoadsRemaining,
    turnNumber: state.turnNumber,
    log: structuredClone(state.log),
    winnerId: state.winnerId,
    legal: legalForViewer(state, viewerPlayerId),
    botThinking: state.botThinking ? { ...state.botThinking } : null,
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
  };
}
