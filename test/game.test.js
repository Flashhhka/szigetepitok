import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame, joinGame, applyAction, publicState, generateBoard,
  legalSetupHouseVertexIds, legalSetupRoadEdgeIds, legalBuildRoadEdgeIds,
  legalBuildHouseVertexIds, computeLongestRoad, playerPoints, GameError,
} from '../src/game.js';

function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let idCounter = 0;
const idGen = () => `id-${++idCounter}`;
const NOW = 1_700_000_000_000;

function twoPlayerGame(seed = 42) {
  let state = createGame({
    code: 'ABCDE', hostId: 'host', hostName: 'Zsolt', now: NOW, rng: seededRng(seed), idGen,
  });
  state = joinGame(state, { playerId: 'guest', name: 'Vendég', now: NOW });
  state = applyAction(state, 'host', { type: 'start' }, { now: NOW, rng: seededRng(seed + 1), idGen });
  return state;
}

function completeSetup(state, seed = 7) {
  let s = state;
  let guard = 0;
  while (s.phase === 'setup' && guard++ < 50) {
    const current = s.currentPlayerId;
    if (s.setup.step === 'house') {
      const vertexId = legalSetupHouseVertexIds(s)[0];
      s = applyAction(s, current, { type: 'placeSetupHouse', vertexId }, { now: NOW, idGen });
    } else {
      const edgeId = legalSetupRoadEdgeIds(s)[0];
      s = applyAction(s, current, { type: 'placeSetupRoad', edgeId }, { now: NOW, idGen });
    }
  }
  return s;
}

function diceRng(a, b) {
  const values = [(a - 1) / 6 + 0.01, (b - 1) / 6 + 0.01];
  return () => values.shift() ?? 0.5;
}

test('tábla: 19 mező, helyes erőforrás- és számeloszlás, 54 csúcs, 72 él', () => {
  const board = generateBoard(seededRng(1));
  assert.equal(board.tiles.length, 19);
  const counts = {};
  for (const t of board.tiles) counts[t.resource] = (counts[t.resource] || 0) + 1;
  assert.deepEqual(counts, { wood: 4, clay: 3, grain: 4, wool: 4, ore: 3, desert: 1 });
  const numbers = board.tiles.filter((t) => t.number !== null).map((t) => t.number).sort((a, b) => a - b);
  assert.deepEqual(numbers, [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12]);
  assert.equal(board.tiles.find((t) => t.resource === 'desert').number, null);
  assert.equal(board.vertices.length, 54);
  assert.equal(board.edges.length, 72);
  for (const v of board.vertices) {
    assert.ok(v.tileIds.length >= 1 && v.adjacentVertexIds.length >= 2 && v.edgeIds.length >= 2);
  }
  for (const e of board.edges) assert.equal(e.vertexIds.length, 2);
});

test('solo létrehozás: host + 3 bot, azonnal setup, kígyó sorrend', () => {
  const state = createGame({
    code: 'SOLO1', hostId: 'host', hostName: 'Zsolt', solo: true, now: NOW, rng: seededRng(3), idGen,
  });
  assert.equal(state.phase, 'setup');
  assert.equal(state.players.length, 4);
  assert.deepEqual(state.players.slice(1).map((p) => p.name), ['Boti', 'Robi', 'Zsiga']);
  assert.ok(state.players.slice(1).every((p) => p.isBot));
  const ids = state.players.map((p) => p.id);
  assert.deepEqual(state.setup.order, [...ids, ...[...ids].reverse()]);
  assert.equal(state.currentPlayerId, 'host');
});

test('publikus állapot: csak a saját nyersanyag látszik', () => {
  const state = twoPlayerGame();
  state.players[0].resources.wood = 3;
  state.players[1].resources.ore = 2;
  const pub = publicState(state, 'host');
  assert.equal(pub.viewerPlayerId, 'host');
  assert.equal(pub.players[0].resources.wood, 3);
  assert.equal(pub.players[1].resources, undefined);
  assert.equal(pub.players[1].resourceCount, 2);
  assert.ok(pub.legal);
  assert.equal(pub.botThinking, null);
});

test('váróterem: indítás 2 játékossal, bot hozzáadás/eltávolítás, kick, host-jog', () => {
  let state = createGame({ code: 'LOB12', hostId: 'host', hostName: 'Zsolt', now: NOW, rng: seededRng(5), idGen });
  assert.throws(
    () => applyAction(state, 'host', { type: 'start' }, { now: NOW, idGen }),
    /Legalább 2 játékos/,
  );
  state = joinGame(state, { playerId: 'guest', name: 'Vendég', now: NOW });
  assert.throws(
    () => applyAction(state, 'guest', { type: 'addBot' }, { now: NOW, idGen }),
    (err) => err instanceof GameError && err.status === 403,
  );
  state = applyAction(state, 'host', { type: 'addBot' }, { now: NOW, idGen });
  assert.equal(state.players.length, 3);
  const bot = state.players.find((p) => p.isBot);
  state = applyAction(state, 'host', { type: 'removeBot', playerId: bot.id }, { now: NOW, idGen });
  assert.equal(state.players.length, 2);
  state = applyAction(state, 'host', { type: 'kick', playerId: 'guest' }, { now: NOW, idGen });
  assert.equal(state.players.length, 1);
  assert.throws(
    () => joinGame(state, { playerId: 'x', name: 'Zsolt', now: NOW }),
    /már foglalt/,
  );
});

test('setup: távolságszabály, második ház nyersanyaga, majd roll fázis', () => {
  let state = twoPlayerGame();
  const firstVertex = legalSetupHouseVertexIds(state)[0];
  state = applyAction(state, 'host', { type: 'placeSetupHouse', vertexId: firstVertex }, { now: NOW, idGen });
  // út csak a ház mellé mehet
  const badEdge = state.board.edges.find((e) => !e.vertexIds.includes(firstVertex));
  assert.throws(
    () => applyAction(state, 'host', { type: 'placeSetupRoad', edgeId: badEdge.id }, { now: NOW, idGen }),
    /házad mellé/,
  );
  state = applyAction(state, 'host', { type: 'placeSetupRoad', edgeId: legalSetupRoadEdgeIds(state)[0] }, { now: NOW, idGen });
  // vendég nem építhet a host háza mellé
  const adjacent = state.board.vertices.find((v) => v.id === firstVertex).adjacentVertexIds[0];
  assert.throws(
    () => applyAction(state, 'guest', { type: 'placeSetupHouse', vertexId: adjacent }, { now: NOW, idGen }),
    /szomszédos/,
  );
  // rossz sorrend
  assert.throws(
    () => applyAction(state, 'host', { type: 'placeSetupHouse', vertexId: legalSetupHouseVertexIds(state)[0] }, { now: NOW, idGen }),
    /nem te vagy soron/,
  );

  state = completeSetup(state);
  assert.equal(state.phase, 'roll');
  assert.equal(state.currentPlayerId, 'host');
  assert.equal(state.buildings.length, 4);
  assert.equal(state.roads.length, 4);
  // minden játékos annyi kezdő nyersanyagot kapott, ahány nem-sivatag mező
  // van a második háza mellett (a setup sorrend második felében lerakott)
  for (const player of state.players) {
    const total = Object.values(player.resources).reduce((a, b) => a + b, 0);
    assert.ok(total >= 1 && total <= 3, `kezdő nyersanyag: ${total}`);
  }
});

test('dobás termelése, rablós mező nem termel', () => {
  let state = completeSetup(twoPlayerGame(11));
  for (const p of state.players) p.resources = { wood: 0, clay: 0, grain: 0, wool: 0, ore: 0 };
  // keresünk egy épület melletti, nem-rablós mezőt
  const building = state.buildings[0];
  const vertex = state.board.vertices.find((v) => v.id === building.vertexId);
  const tile = vertex.tileIds
    .map((id) => state.board.tiles.find((t) => t.id === id))
    .find((t) => t.number !== null && t.id !== state.robberTileId);
  const total = tile.number;
  const a = Math.min(6, total - 1);
  const b = total - a;
  state = applyAction(state, 'host', { type: 'roll' }, { now: NOW, rng: diceRng(a, b), idGen });
  assert.equal(state.phase, 'main');
  assert.equal(state.dice.total, total);
  assert.ok(state.dice.producingTileIds.includes(tile.id));
  const owner = state.players.find((p) => p.id === building.playerId);
  assert.ok(owner.resources[tile.resource] >= 1);
});

test('hetes: rabló fázis, kötelező áldozat, lopás', () => {
  let state = completeSetup(twoPlayerGame(13));
  state.players[1].resources = { wood: 2, clay: 0, grain: 0, wool: 0, ore: 0 };
  state = applyAction(state, 'host', { type: 'roll' }, { now: NOW, rng: diceRng(3, 4), idGen });
  assert.equal(state.phase, 'robber');
  assert.throws(
    () => applyAction(state, 'host', { type: 'moveRobber', tileId: state.robberTileId }, { now: NOW, idGen }),
    /másik mezőre/,
  );
  // a vendég háza melletti mező
  const guestBuilding = state.buildings.find((b) => b.playerId === 'guest');
  const guestVertex = state.board.vertices.find((v) => v.id === guestBuilding.vertexId);
  const tileId = guestVertex.tileIds.find((id) => id !== state.robberTileId);
  assert.throws(
    () => applyAction(state, 'host', { type: 'moveRobber', tileId }, { now: NOW, idGen }),
    /kitől lopsz/,
  );
  const hostBefore = Object.values(state.players[0].resources).reduce((x, y) => x + y, 0);
  state = applyAction(state, 'host', { type: 'moveRobber', tileId, victimId: 'guest' }, { now: NOW, rng: () => 0, idGen });
  assert.equal(state.phase, 'main');
  assert.equal(state.robberTileId, tileId);
  assert.equal(state.players[1].resources.wood, 1);
  const hostAfter = Object.values(state.players[0].resources).reduce((x, y) => x + y, 0);
  assert.equal(hostAfter, hostBefore + 1);
});

test('építés: út, ház, város költsége és kapcsolódása', () => {
  let state = completeSetup(twoPlayerGame(17));
  state.phase = 'main';
  state.currentPlayerId = 'host';
  const host = state.players[0];
  host.resources = { wood: 5, clay: 5, grain: 5, wool: 5, ore: 5 };

  // ház útkapcsolat nélkül nem megy
  const farVertex = state.board.vertices.find(
    (v) => legalSetupHouseVertexIds(state).includes(v.id)
      && !legalBuildHouseVertexIds(state, 'host').includes(v.id),
  );
  assert.throws(
    () => applyAction(state, 'host', { type: 'buildHouse', vertexId: farVertex.id }, { now: NOW, idGen }),
    /utadhoz kell kapcsolódnia/,
  );

  // utakat építünk, amíg házhely nyílik
  let guard = 0;
  while (legalBuildHouseVertexIds(state, 'host').length === 0 && guard++ < 6) {
    const edgeId = legalBuildRoadEdgeIds(state, 'host')[0];
    state = applyAction(state, 'host', { type: 'buildRoad', edgeId }, { now: NOW, idGen });
    state.players[0].resources = { wood: 5, clay: 5, grain: 5, wool: 5, ore: 5 };
  }
  const houseSpot = legalBuildHouseVertexIds(state, 'host')[0];
  assert.ok(houseSpot);
  const before = { ...state.players[0].resources };
  state = applyAction(state, 'host', { type: 'buildHouse', vertexId: houseSpot }, { now: NOW, idGen });
  assert.equal(state.players[0].resources.wood, before.wood - 1);
  assert.equal(state.players[0].resources.wool, before.wool - 1);

  state.players[0].resources = { wood: 0, clay: 0, grain: 2, wool: 0, ore: 3 };
  state = applyAction(state, 'host', { type: 'upgradeCity', vertexId: houseSpot }, { now: NOW, idGen });
  assert.equal(state.buildings.find((b) => b.vertexId === houseSpot).type, 'city');
  assert.equal(state.players[0].resources.grain, 0);
  assert.equal(state.players[0].resources.ore, 0);
});

test('kereskedelem: ajánlat, elutasítás, elfogadás, bank 4:1', () => {
  let state = completeSetup(twoPlayerGame(19));
  state.phase = 'main';
  state.currentPlayerId = 'host';
  state.players[0].resources = { wood: 2, clay: 0, grain: 0, wool: 0, ore: 4 };
  state.players[1].resources = { wood: 0, clay: 1, grain: 0, wool: 0, ore: 0 };

  state = applyAction(state, 'host', {
    type: 'createTrade', giveResource: 'wood', giveCount: 2, wantResource: 'clay', wantCount: 1,
  }, { now: NOW, idGen });
  assert.ok(state.tradeOffer);
  assert.equal(state.tradeOffer.responses.guest, 'pending');
  state = applyAction(state, 'guest', { type: 'respondTrade', accept: false }, { now: NOW, idGen });
  assert.equal(state.tradeOffer, null); // mindenki elutasította

  state = applyAction(state, 'host', {
    type: 'createTrade', giveResource: 'wood', giveCount: 2, wantResource: 'clay', wantCount: 1,
  }, { now: NOW, idGen });
  state = applyAction(state, 'guest', { type: 'respondTrade', accept: true }, { now: NOW, idGen });
  assert.equal(state.tradeOffer, null);
  assert.equal(state.players[0].resources.wood, 0);
  assert.equal(state.players[0].resources.clay, 1);
  assert.equal(state.players[1].resources.wood, 2);

  state = applyAction(state, 'host', { type: 'bankTrade', giveResource: 'ore', wantResource: 'grain' }, { now: NOW, idGen });
  assert.equal(state.players[0].resources.ore, 0);
  assert.equal(state.players[0].resources.grain, 1);
  assert.throws(
    () => applyAction(state, 'host', { type: 'bankTrade', giveResource: 'grain', wantResource: 'wood' }, { now: NOW, idGen }),
    /4 egyforma/,
  );
});

test('leghosszabb út: 5 út +2 pont, ellenfél háza megszakítja', () => {
  let state = completeSetup(twoPlayerGame(23));
  // 5 hosszú lánc keresése a táblán
  const adjacency = new Map();
  for (const e of state.board.edges) {
    const [a, b] = e.vertexIds;
    if (!adjacency.has(a)) adjacency.set(a, []);
    if (!adjacency.has(b)) adjacency.set(b, []);
    adjacency.get(a).push({ edgeId: e.id, to: b });
    adjacency.get(b).push({ edgeId: e.id, to: a });
  }
  function findChain(start, length) {
    const path = [];
    const usedEdges = new Set();
    const usedVertices = new Set([start]);
    function dfs(v) {
      if (path.length === length) return true;
      for (const step of adjacency.get(v)) {
        if (usedEdges.has(step.edgeId) || usedVertices.has(step.to)) continue;
        usedEdges.add(step.edgeId); usedVertices.add(step.to); path.push(step);
        if (dfs(step.to)) return true;
        path.pop(); usedEdges.delete(step.edgeId); usedVertices.delete(step.to);
      }
      return false;
    }
    return dfs(start) ? { vertices: [start, ...path.map((p) => p.to)], edges: path.map((p) => p.edgeId) } : null;
  }
  const chain = findChain(state.board.vertices[10].id, 5);
  assert.ok(chain);

  state.buildings = [];
  state.roads = chain.edges.slice(0, 4).map((edgeId) => ({ edgeId, playerId: 'host' }));
  state.phase = 'main';
  state.currentPlayerId = 'host';
  state.players[0].resources = { wood: 1, clay: 1, grain: 0, wool: 0, ore: 0 };
  state = applyAction(state, 'host', { type: 'buildRoad', edgeId: chain.edges[4] }, { now: NOW, idGen });
  assert.equal(state.players[0].longestRoad, 5);
  assert.equal(state.players[0].hasLongestRoad, true);
  assert.equal(playerPoints(state, 'host'), 2);

  // ellenfél háza a lánc közepén megszakítja az utat
  const cut = structuredClone(state);
  cut.buildings = [{ vertexId: chain.vertices[2], playerId: 'guest', type: 'house' }];
  assert.equal(computeLongestRoad(cut, 'host'), 3);
});

test('győzelem 10 pontnál házépítéssel, rematch', () => {
  let state = completeSetup(twoPlayerGame(29));
  // 6 egymással nem szomszédos csúcs: 4 város + 1 ház = 9 pont, a 6. helyre ház épül
  const spots = [];
  for (const vertexId of legalSetupHouseVertexIds(state)) {
    const vertex = state.board.vertices.find((v) => v.id === vertexId);
    if (spots.every((s) => !vertex.adjacentVertexIds.includes(s))) spots.push(vertexId);
    if (spots.length === 6) break;
  }
  assert.equal(spots.length, 6);
  state.buildings = [
    ...spots.slice(0, 4).map((vertexId) => ({ vertexId, playerId: 'host', type: 'city' })),
    { vertexId: spots[4], playerId: 'host', type: 'house' },
  ];
  const targetVertex = state.board.vertices.find((v) => v.id === spots[5]);
  state.roads = [{ edgeId: targetVertex.edgeIds[0], playerId: 'host' }];
  state.phase = 'main';
  state.currentPlayerId = 'host';
  state.players[0].resources = { wood: 1, clay: 1, grain: 1, wool: 1, ore: 0 };
  assert.equal(playerPoints(state, 'host'), 9);
  state = applyAction(state, 'host', { type: 'buildHouse', vertexId: spots[5] }, { now: NOW, idGen });
  assert.equal(state.phase, 'finished');
  assert.equal(state.winnerId, 'host');

  state = applyAction(state, 'host', { type: 'rematch' }, { now: NOW, rng: seededRng(31), idGen });
  assert.equal(state.phase, 'setup');
  assert.equal(state.buildings.length, 0);
  assert.equal(state.winnerId, null);
});

test('botStep: solo játékban a botok lépnek, botThinking kitöltve', () => {
  let state = createGame({
    code: 'BOT12', hostId: 'host', hostName: 'Zsolt', solo: true, now: NOW, rng: seededRng(37), idGen,
  });
  const rng = seededRng(38);
  // host lerakja a házát és útját
  state = applyAction(state, 'host', {
    type: 'placeSetupHouse', vertexId: legalSetupHouseVertexIds(state)[0],
  }, { now: NOW, idGen });
  state = applyAction(state, 'host', {
    type: 'placeSetupRoad', edgeId: legalSetupRoadEdgeIds(state)[0],
  }, { now: NOW, idGen });
  assert.ok(state.players.find((p) => p.id === state.currentPlayerId).isBot);
  state = applyAction(state, 'host', { type: 'botStep' }, { now: NOW, rng, idGen });
  assert.ok(state.botThinking);
  assert.equal(state.buildings.length, 2);
});

test('teljes bot-játék szimuláció: véget ér győztes 10 ponttal', () => {
  let state = createGame({
    code: 'SIM12', hostId: 'host', hostName: 'Zsolt', solo: true, now: NOW, rng: seededRng(41), idGen,
  });
  state.players[0].isBot = true; // mindenki bot, a host hívja a botStep-et
  const rng = seededRng(43);
  let steps = 0;
  while (state.phase !== 'finished' && steps < 5000) {
    state = applyAction(state, 'host', { type: 'botStep' }, { now: NOW + steps, rng, idGen });
    steps++;
  }
  assert.equal(state.phase, 'finished', `nem fejeződött be ${steps} lépésben`);
  assert.ok(state.winnerId);
  assert.ok(playerPoints(state, state.winnerId) >= 10);
});

test('hibás akció nem módosítja az állapotot, verzió nő', () => {
  const state = twoPlayerGame();
  const version = state.version;
  assert.throws(
    () => applyAction(state, 'host', { type: 'roll' }, { now: NOW, idGen }),
    GameError,
  );
  assert.equal(state.version, version);
  const next = applyAction(state, 'host', {
    type: 'placeSetupHouse', vertexId: legalSetupHouseVertexIds(state)[0],
  }, { now: NOW, idGen });
  assert.equal(next.version, version + 1);
  assert.equal(state.buildings.length, 0);
});

test('leave játék közben: bot veszi át, host átadódik', () => {
  let state = createGame({
    code: 'LEV12', hostId: 'host', hostName: 'Zsolt', solo: true, now: NOW, rng: seededRng(47), idGen,
  });
  // solo: csak a host ember; kilépéskor a játék véget ér
  state = applyAction(state, 'host', { type: 'leave' }, { now: NOW, idGen });
  assert.equal(state.phase, 'finished');

  let duo = twoPlayerGame(53);
  duo = applyAction(duo, 'host', { type: 'leave' }, { now: NOW, idGen });
  assert.equal(duo.hostId, 'guest');
  assert.equal(duo.players.find((p) => p.id === 'host').isBot, true);
  assert.notEqual(duo.phase, 'finished');
});
