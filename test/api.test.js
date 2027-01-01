import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';

// Minimális fake D1: csak a worker által használt SQL-mintákat érti.
class FakeStatement {
  constructor(db, sql) {
    this.db = db;
    this.sql = sql.replace(/\s+/g, ' ').trim();
    this.args = [];
  }

  bind(...args) {
    this.args = args;
    return this;
  }

  async first() {
    const { db, sql, args } = this;
    if (sql.startsWith('INSERT INTO rate_limits')) {
      const [bucket, windowStart] = args;
      const key = `${bucket}|${windowStart}`;
      const count = (db.rateLimits.get(key) || 0) + 1;
      db.rateLimits.set(key, count);
      return { count };
    }
    if (sql.startsWith('SELECT code, state_json, version FROM rooms')) {
      const room = db.rooms.get(args[0]);
      return room ? { code: room.code, state_json: room.state_json, version: room.version } : null;
    }
    if (sql.startsWith('SELECT player_id FROM players')) {
      const [roomCode, tokenHash] = args;
      const player = db.players.find((p) => p.room_code === roomCode && p.token_hash === tokenHash);
      return player ? { player_id: player.player_id } : null;
    }
    throw new Error(`Fake D1: ismeretlen first() SQL: ${sql}`);
  }

  async all() {
    const { db, sql, args } = this;
    if (sql.startsWith('SELECT player_id, token_hash, created_at FROM players')) {
      return { results: db.players.filter((p) => p.room_code === args[0]) };
    }
    throw new Error(`Fake D1: ismeretlen all() SQL: ${sql}`);
  }

  async run() {
    const { db, sql, args } = this;
    if (sql.startsWith('CREATE TABLE IF NOT EXISTS') || sql.startsWith('CREATE INDEX IF NOT EXISTS')) {
      return { meta: { changes: 0 } };
    }
    if (sql.startsWith('INSERT INTO rooms')) {
      const [code, state_json, version, host_player_id, phase, created_at, updated_at] = args;
      if (db.rooms.has(code)) throw new Error('UNIQUE constraint failed: rooms.code');
      db.rooms.set(code, { code, state_json, version, host_player_id, phase, created_at, updated_at });
      return { meta: { changes: 1 } };
    }
    if (sql.startsWith('INSERT INTO players')) {
      const [player_id, room_code, token_hash, name, is_bot, created_at] = args;
      db.players.push({ player_id, room_code, token_hash, name, is_bot, created_at });
      return { meta: { changes: 1 } };
    }
    if (sql.startsWith('UPDATE rooms')) {
      const [state_json, version, host_player_id, phase, updated_at, code, expected] = args;
      const room = db.rooms.get(code);
      if (!room || room.version !== expected) return { meta: { changes: 0 } };
      Object.assign(room, { state_json, version, host_player_id, phase, updated_at });
      return { meta: { changes: 1 } };
    }
    if (sql.startsWith('DELETE FROM players WHERE room_code IN')) {
      const cutoff = args[0];
      const oldCodes = new Set(
        [...db.rooms.values()].filter((r) => r.updated_at < cutoff).map((r) => r.code),
      );
      const before = db.players.length;
      db.players = db.players.filter((p) => !oldCodes.has(p.room_code));
      return { meta: { changes: before - db.players.length } };
    }
    if (sql.startsWith('DELETE FROM players WHERE room_code =')) {
      const before = db.players.length;
      db.players = db.players.filter((p) => p.room_code !== args[0]);
      return { meta: { changes: before - db.players.length } };
    }
    if (sql.startsWith('DELETE FROM rooms WHERE updated_at <')) {
      let changes = 0;
      for (const [code, room] of db.rooms) {
        if (room.updated_at < args[0]) { db.rooms.delete(code); changes++; }
      }
      return { meta: { changes } };
    }
    if (sql.startsWith('DELETE FROM rate_limits')) {
      let changes = 0;
      for (const key of db.rateLimits.keys()) {
        if (Number(key.split('|')[1]) < args[0]) { db.rateLimits.delete(key); changes++; }
      }
      return { meta: { changes } };
    }
    throw new Error(`Fake D1: ismeretlen run() SQL: ${sql}`);
  }
}

class FakeDB {
  constructor() {
    this.rooms = new Map();
    this.players = [];
    this.rateLimits = new Map();
  }

  prepare(sql) {
    return new FakeStatement(this, sql);
  }
}

function makeEnv() {
  return { DB: new FakeDB() };
}

async function call(env, path, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const request = new Request(`http://test${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const ctx = { promises: [], waitUntil(p) { this.promises.push(p); } };
  const response = await worker.fetch(request, env, ctx);
  await Promise.all(ctx.promises);
  return { status: response.status, json: await response.json() };
}

test('solo szoba létrehozása: 201, kód, token hash-elve tárolódik', async () => {
  const env = makeEnv();
  const { status, json } = await call(env, '/api/rooms', {
    method: 'POST', body: { name: 'Zsolt', solo: true },
  });
  assert.equal(status, 201);
  assert.match(json.code, /^[A-Z0-9]{5}$/);
  assert.ok(json.playerId && json.token);
  assert.equal(json.state.phase, 'setup');
  assert.equal(json.state.players.length, 4);
  assert.equal(json.state.viewerPlayerId, json.playerId);
  assert.ok(json.state.players[0].resources);
  assert.equal(json.state.players[1].resources, undefined);

  const hostRow = env.DB.players.find((p) => p.player_id === json.playerId);
  assert.match(hostRow.token_hash, /^[0-9a-f]{64}$/);
  assert.notEqual(hostRow.token_hash, json.token);
  assert.equal(env.DB.players.length, 4); // botok is szerepelnek
});

test('csatlakozás, állapot since-szel, auth hibák', async () => {
  const env = makeEnv();
  const created = await call(env, '/api/rooms', { method: 'POST', body: { name: 'Zsolt' } });
  assert.equal(created.status, 201);
  assert.equal(created.json.state.phase, 'lobby');
  const { code, token: hostToken } = created.json;

  const joined = await call(env, `/api/rooms/${code}/join`, {
    method: 'POST', body: { name: 'Vendég' },
  });
  assert.equal(joined.status, 200);
  assert.equal(joined.json.state.players.length, 2);
  assert.notEqual(joined.json.token, hostToken);

  const version = joined.json.state.version;
  const unchanged = await call(env, `/api/rooms/${code}/state?since=${version}`, { token: hostToken });
  assert.equal(unchanged.json.unchanged, true);
  assert.equal(unchanged.json.version, version);
  assert.ok(unchanged.json.serverTime);

  const changed = await call(env, `/api/rooms/${code}/state?since=0`, { token: hostToken });
  assert.equal(changed.json.unchanged, false);
  assert.equal(changed.json.state.code, code);

  const noAuth = await call(env, `/api/rooms/${code}/state`);
  assert.equal(noAuth.status, 401);
  assert.ok(noAuth.json.error);

  const badToken = await call(env, `/api/rooms/${code}/state`, { token: 'hamis' });
  assert.equal(badToken.status, 401);

  const noRoom = await call(env, '/api/rooms/ZZZZZ/state', { token: hostToken });
  assert.equal(noRoom.status, 404);

  const joinNoRoom = await call(env, '/api/rooms/ZZZZZ/join', {
    method: 'POST', body: { name: 'Senki' },
  });
  assert.equal(joinNoRoom.status, 404);
});

test('akció: indítás, verzióütközés 409 állapottal, érvénytelen akció', async () => {
  const env = makeEnv();
  const created = await call(env, '/api/rooms', { method: 'POST', body: { name: 'Zsolt' } });
  const { code, token } = created.json;
  await call(env, `/api/rooms/${code}/join`, { method: 'POST', body: { name: 'Vendég' } });

  const stateRes = await call(env, `/api/rooms/${code}/state`, { token });
  const version = stateRes.json.state.version;

  const conflict = await call(env, `/api/rooms/${code}/action`, {
    method: 'POST', token, body: { expectedVersion: version + 5, action: { type: 'start' } },
  });
  assert.equal(conflict.status, 409);
  assert.ok(conflict.json.error);
  assert.equal(conflict.json.state.version, version);

  const started = await call(env, `/api/rooms/${code}/action`, {
    method: 'POST', token, body: { expectedVersion: version, action: { type: 'start' } },
  });
  assert.equal(started.status, 200);
  assert.equal(started.json.state.phase, 'setup');
  assert.equal(started.json.state.version, version + 1);
  // A kezdőt kockadobás dönti el: legális hely csak a soron lévőnek jár.
  const hostIsCurrent = started.json.state.currentPlayerId === started.json.state.viewerPlayerId;
  assert.equal(started.json.state.legal.setupHouseVertexIds.length > 0, hostIsCurrent);
  if (hostIsCurrent) {
    const vertexId = started.json.state.legal.setupHouseVertexIds[0];
    const placed = await call(env, `/api/rooms/${code}/action`, {
      method: 'POST',
      token,
      body: {
        expectedVersion: started.json.state.version,
        action: { type: 'placeSetupHouse', vertexId },
      },
    });
    assert.equal(placed.status, 200);
    assert.equal(placed.json.state.buildings.length, 1);
    assert.equal(placed.json.state.setup.step, 'road');
  }

  const invalid = await call(env, `/api/rooms/${code}/action`, {
    method: 'POST',
    token,
    body: { expectedVersion: started.json.state.version + (hostIsCurrent ? 1 : 0), action: { type: 'roll' } },
  });
  assert.equal(invalid.status, 409);
  assert.match(invalid.json.error, /dobhatsz/);
});

test('botStep API-n keresztül solo játékban', async () => {
  const env = makeEnv();
  const created = await call(env, '/api/rooms', {
    method: 'POST', body: { name: 'Zsolt', solo: true },
  });
  const { code, token } = created.json;
  let state = created.json.state;

  async function act(action) {
    const res = await call(env, `/api/rooms/${code}/action`, {
      method: 'POST', token, body: { expectedVersion: state.version, action },
    });
    assert.equal(res.status, 200, JSON.stringify(res.json));
    state = res.json.state;
  }

  // A kezdőt kockadobás dönti el: botok lépnek, amíg a host sorra nem kerül.
  let guard = 0;
  while (state.currentPlayerId !== state.viewerPlayerId && guard++ < 10) {
    await act({ type: 'botStep' });
    assert.ok(state.botThinking);
  }
  assert.equal(state.currentPlayerId, state.viewerPlayerId);
  const buildingsBefore = state.buildings.length;
  await act({ type: 'placeSetupHouse', vertexId: state.legal.setupHouseVertexIds[0] });
  await act({ type: 'placeSetupRoad', edgeId: state.legal.setupRoadEdgeIds[0] });
  assert.equal(state.buildings.length, buildingsBefore + 1);
});

test('rate limit: túl sok szobalétrehozás 429', async () => {
  const env = makeEnv();
  let last;
  for (let i = 0; i < 31; i++) {
    last = await call(env, '/api/rooms', { method: 'POST', body: { name: `Játékos${i}` } });
  }
  assert.equal(last.status, 429);
  assert.match(last.json.error, /Túl sok/);
});

test('scheduled takarítás: 7 napnál régebbi szoba törlődik', async () => {
  const env = makeEnv();
  const created = await call(env, '/api/rooms', { method: 'POST', body: { name: 'Zsolt' } });
  const { code } = created.json;
  const room = env.DB.rooms.get(code);
  room.updated_at = Date.now() - 8 * 24 * 60 * 60 * 1000;

  const ctx = { promises: [], waitUntil(p) { this.promises.push(p); } };
  await worker.scheduled({}, env, ctx);
  await Promise.all(ctx.promises);
  assert.equal(env.DB.rooms.has(code), false);
  assert.equal(env.DB.players.length, 0);
});

test('hibás kérések: név nélkül, ismeretlen végpont', async () => {
  const env = makeEnv();
  const noName = await call(env, '/api/rooms', { method: 'POST', body: {} });
  assert.equal(noName.status, 400);
  assert.match(noName.json.error, /neved/);

  const unknown = await call(env, '/api/valami');
  assert.equal(unknown.status, 404);
});
