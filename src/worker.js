// Szigetépítők – Cloudflare Worker API (D1 binding: DB).
// Útvonalak:
//   POST /api/rooms                    {name, solo?}        -> 201 {code, playerId, token, state}
//   POST /api/rooms/:code/join         {name}               -> {code, playerId, token, state}
//   GET  /api/rooms/:code/state?since=N  (Bearer token)     -> {unchanged, ...}
//   POST /api/rooms/:code/action       {expectedVersion, action} (Bearer) -> {state} | 409 {error, state}

import { createGame, joinGame, applyAction, publicState, GameError, validateName } from './game.js';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const DEFAULT_ROOM_TTL_DAYS = 7;
const RATE_WINDOW_MS = 60 * 1000;
const RATE_LIMITS = { create: 30, join: 60, action: 600 };
const MAX_BODY_BYTES = 16 * 1024;

// Az első éles telepítéskor a D1 adatbázis a Worker telepítése közben jön
// létre, ezért a migráció önmagában nem elég: a Worker az első API-híváskor
// biztonságosan létrehozza a hiányzó táblákat is.
const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS rooms (
     code TEXT PRIMARY KEY,
     state_json TEXT NOT NULL,
     version INTEGER NOT NULL,
     host_player_id TEXT,
     phase TEXT NOT NULL,
     created_at INTEGER NOT NULL,
     updated_at INTEGER NOT NULL
   )`,
  `CREATE TABLE IF NOT EXISTS players (
     player_id TEXT PRIMARY KEY,
     room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
     token_hash TEXT,
     name TEXT NOT NULL,
     is_bot INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL
   )`,
  'CREATE INDEX IF NOT EXISTS idx_players_room ON players(room_code)',
  'CREATE INDEX IF NOT EXISTS idx_players_token ON players(room_code, token_hash)',
  'CREATE INDEX IF NOT EXISTS idx_rooms_updated ON rooms(updated_at)',
  `CREATE TABLE IF NOT EXISTS rate_limits (
     bucket_key TEXT NOT NULL,
     window_start INTEGER NOT NULL,
     count INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (bucket_key, window_start)
   )`,
  'CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON rate_limits(window_start)',
];

const schemaReadyByDb = new WeakMap();

async function ensureSchema(env) {
  let ready = schemaReadyByDb.get(env.DB);
  if (!ready) {
    ready = (async () => {
      for (const sql of SCHEMA_STATEMENTS) {
        await env.DB.prepare(sql).run();
      }
    })();
    schemaReadyByDb.set(env.DB, ready);
  }
  try {
    await ready;
  } catch (err) {
    schemaReadyByDb.delete(env.DB);
    throw err;
  }
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

function errorResponse(message, status, extra = {}) {
  return jsonResponse({ error: message, ...extra }, status);
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomCode() {
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

function randomToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function clientIp(request) {
  return request.headers.get('CF-Connecting-IP')
    || (request.headers.get('X-Forwarded-For') || '').split(',')[0].trim()
    || 'unknown';
}

// D1 alapú rate limit: IP-hash + művelet, percenkénti ablak.
async function checkRateLimit(env, request, kind, now) {
  const ipHash = await sha256Hex(clientIp(request));
  const bucketKey = `${kind}:${ipHash}`;
  const windowStart = Math.floor(now / RATE_WINDOW_MS) * RATE_WINDOW_MS;
  const row = await env.DB.prepare(
    `INSERT INTO rate_limits (bucket_key, window_start, count) VALUES (?, ?, 1)
     ON CONFLICT(bucket_key, window_start) DO UPDATE SET count = count + 1
     RETURNING count`,
  ).bind(bucketKey, windowStart).first();
  return row && row.count <= RATE_LIMITS[kind];
}

async function readJsonBody(request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new GameError('Túl nagy kérés.', 413);
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new GameError('Érvénytelen kérésformátum.');
    }
    return parsed;
  } catch (err) {
    if (err instanceof GameError) throw err;
    throw new GameError('Érvénytelen JSON a kérésben.');
  }
}

async function loadRoom(env, code) {
  const row = await env.DB.prepare(
    'SELECT code, state_json, version FROM rooms WHERE code = ?',
  ).bind(code).first();
  if (!row) return null;
  return { code: row.code, version: row.version, state: JSON.parse(row.state_json) };
}

// Optimista mentés: csak ha a verzió közben nem változott.
async function saveRoom(env, state, expectedVersion, now) {
  const result = await env.DB.prepare(
    `UPDATE rooms SET state_json = ?, version = ?, host_player_id = ?, phase = ?, updated_at = ?
     WHERE code = ? AND version = ?`,
  ).bind(
    JSON.stringify(state), state.version, state.hostId, state.phase, now, state.code, expectedVersion,
  ).run();
  return (result?.meta?.changes ?? 0) > 0;
}

// A players tábla szinkronban tartása az állapottal (token-hash-ek megőrzésével).
async function syncPlayers(env, state, now) {
  const existing = await env.DB.prepare(
    'SELECT player_id, token_hash, created_at FROM players WHERE room_code = ?',
  ).bind(state.code).all();
  const byId = new Map((existing?.results || []).map((r) => [r.player_id, r]));
  await env.DB.prepare('DELETE FROM players WHERE room_code = ?').bind(state.code).run();
  for (const player of state.players) {
    const prev = byId.get(player.id);
    await env.DB.prepare(
      `INSERT INTO players (player_id, room_code, token_hash, name, is_bot, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).bind(
      player.id,
      state.code,
      prev ? prev.token_hash : null,
      player.name,
      player.isBot ? 1 : 0,
      prev ? prev.created_at : now,
    ).run();
  }
}

async function authenticate(env, request, code) {
  const header = request.headers.get('Authorization') || '';
  const match = header.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const tokenHash = await sha256Hex(match[1].trim());
  const row = await env.DB.prepare(
    'SELECT player_id FROM players WHERE room_code = ? AND token_hash = ?',
  ).bind(code, tokenHash).first();
  return row ? row.player_id : null;
}

export async function cleanupOldRooms(env, now = Date.now()) {
  await ensureSchema(env);
  const ttlDays = Number(env?.ROOM_TTL_DAYS);
  const safeTtlDays = Number.isFinite(ttlDays) && ttlDays > 0
    ? Math.min(ttlDays, 365)
    : DEFAULT_ROOM_TTL_DAYS;
  const cutoff = now - safeTtlDays * 24 * 60 * 60 * 1000;
  await env.DB.prepare(
    'DELETE FROM players WHERE room_code IN (SELECT code FROM rooms WHERE updated_at < ?)',
  ).bind(cutoff).run();
  await env.DB.prepare('DELETE FROM rooms WHERE updated_at < ?').bind(cutoff).run();
  await env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?')
    .bind(now - RATE_WINDOW_MS * 2).run();
}

function opportunisticCleanup(env, ctx, now) {
  const promise = cleanupOldRooms(env, now).catch(() => {});
  if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(promise);
  return promise;
}

async function handleCreate(request, env, ctx) {
  const now = Date.now();
  if (!(await checkRateLimit(env, request, 'create', now))) {
    return errorResponse('Túl sok szobalétrehozás, próbáld kicsit később!', 429);
  }
  const body = await readJsonBody(request);
  const name = validateName(body.name);
  const solo = body.solo === true;
  const playerId = crypto.randomUUID();
  const token = randomToken();
  const tokenHash = await sha256Hex(token);

  let state = null;
  for (let attempt = 0; attempt < 10 && !state; attempt++) {
    const code = randomCode();
    const candidate = createGame({ code, hostId: playerId, hostName: name, solo, now });
    try {
      await env.DB.prepare(
        `INSERT INTO rooms (code, state_json, version, host_player_id, phase, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(code, JSON.stringify(candidate), candidate.version, candidate.hostId, candidate.phase, now, now).run();
      state = candidate;
    } catch (err) {
      if (!/unique|constraint/i.test(String(err?.message || err))) throw err;
      // kódütközés: új kódot próbálunk
    }
  }
  if (!state) return errorResponse('Nem sikerült szobát létrehozni, próbáld újra!', 500);

  await env.DB.prepare(
    `INSERT INTO players (player_id, room_code, token_hash, name, is_bot, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`,
  ).bind(playerId, state.code, tokenHash, name, now).run();
  // Botok sorai token nélkül (syncPlayers a host tokenjét megőrzi).
  if (state.players.length > 1) await syncPlayers(env, state, now);

  opportunisticCleanup(env, ctx, now);
  return jsonResponse(
    { code: state.code, playerId, token, state: publicState(state, playerId) },
    201,
  );
}

async function handleJoin(request, env, code) {
  const now = Date.now();
  if (!(await checkRateLimit(env, request, 'join', now))) {
    return errorResponse('Túl sok csatlakozási kísérlet, próbáld kicsit később!', 429);
  }
  const body = await readJsonBody(request);
  const name = validateName(body.name);
  const playerId = crypto.randomUUID();
  const token = randomToken();
  const tokenHash = await sha256Hex(token);

  for (let attempt = 0; attempt < 3; attempt++) {
    const room = await loadRoom(env, code);
    if (!room) return errorResponse('Ilyen kódú szoba nincs.', 404);
    const next = joinGame(room.state, { playerId, name, now });
    if (await saveRoom(env, next, room.version, now)) {
      await env.DB.prepare(
        `INSERT INTO players (player_id, room_code, token_hash, name, is_bot, created_at)
         VALUES (?, ?, ?, ?, 0, ?)`,
      ).bind(playerId, code, tokenHash, name, now).run();
      return jsonResponse({ code, playerId, token, state: publicState(next, playerId) });
    }
    // verzióütközés: újrapróbáljuk friss állapottal
  }
  return errorResponse('A szoba állapota közben megváltozott, próbáld újra!', 409);
}

async function handleState(request, env, code, url) {
  const room = await loadRoom(env, code);
  if (!room) return errorResponse('Ilyen kódú szoba nincs.', 404);
  const playerId = await authenticate(env, request, code);
  if (!playerId) return errorResponse('Érvénytelen vagy hiányzó token.', 401);

  const sinceParam = url.searchParams.get('since');
  if (sinceParam !== null) {
    const since = Number(sinceParam);
    if (!Number.isInteger(since) || since < 0) {
      return errorResponse('Érvénytelen since paraméter.');
    }
    if (since === room.state.version) {
      return jsonResponse({ unchanged: true, version: room.state.version, serverTime: Date.now() });
    }
  }
  return jsonResponse({ unchanged: false, state: publicState(room.state, playerId) });
}

async function handleAction(request, env, code) {
  const now = Date.now();
  if (!(await checkRateLimit(env, request, 'action', now))) {
    return errorResponse('Túl sok művelet, lassíts egy kicsit!', 429);
  }
  const room = await loadRoom(env, code);
  if (!room) return errorResponse('Ilyen kódú szoba nincs.', 404);
  const playerId = await authenticate(env, request, code);
  if (!playerId) return errorResponse('Érvénytelen vagy hiányzó token.', 401);

  const body = await readJsonBody(request);
  if (!Number.isInteger(body.expectedVersion)) {
    return errorResponse('Hiányzik vagy érvénytelen az expectedVersion.');
  }
  if (body.expectedVersion !== room.state.version) {
    return errorResponse('Az állapot közben megváltozott.', 409, {
      state: publicState(room.state, playerId),
    });
  }

  let next;
  try {
    next = applyAction(room.state, playerId, body.action, { now });
  } catch (err) {
    if (err instanceof GameError) return errorResponse(err.message, err.status);
    throw err;
  }

  if (!(await saveRoom(env, next, room.version, now))) {
    const fresh = await loadRoom(env, code);
    return errorResponse('Az állapot közben megváltozott.', 409, {
      state: fresh ? publicState(fresh.state, playerId) : null,
    });
  }
  await syncPlayers(env, next, now);
  return jsonResponse({ state: publicState(next, playerId) });
}

export async function handleRequest(request, env, ctx) {
  try {
    if (!env || !env.DB) return errorResponse('A szerver nincs megfelelően beállítva (hiányzó DB).', 500);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    await ensureSchema(env);

    if (path === '/api/rooms') {
      if (request.method !== 'POST') return errorResponse('Ez a művelet nem támogatott.', 405);
      return await handleCreate(request, env, ctx);
    }

    const match = path.match(/^\/api\/rooms\/([A-Za-z0-9]{5})\/(join|state|action)$/);
    if (match) {
      const code = match[1].toUpperCase();
      const kind = match[2];
      if (kind === 'join') {
        if (request.method !== 'POST') return errorResponse('Ez a művelet nem támogatott.', 405);
        return await handleJoin(request, env, code);
      }
      if (kind === 'state') {
        if (request.method !== 'GET') return errorResponse('Ez a művelet nem támogatott.', 405);
        return await handleState(request, env, code, url);
      }
      if (request.method !== 'POST') return errorResponse('Ez a művelet nem támogatott.', 405);
      return await handleAction(request, env, code);
    }

    return errorResponse('Ismeretlen végpont.', 404);
  } catch (err) {
    if (err instanceof GameError) return errorResponse(err.message, err.status);
    console.error('Worker hiba:', err);
    return errorResponse('Szerverhiba történt, próbáld újra!', 500);
  }
}

export default {
  fetch(request, env, ctx) {
    return handleRequest(request, env, ctx);
  },
  async scheduled(event, env, ctx) {
    const promise = cleanupOldRooms(env, Date.now());
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(promise);
    await promise;
  },
};
