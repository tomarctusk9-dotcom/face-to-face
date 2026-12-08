import http from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync, createWriteStream, createReadStream, unlinkSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname, normalize } from 'node:path';
import crypto from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT || process.env.BACKEND_PORT || 3001);

const uploadsDir = join(__dirname, 'uploads', 'videos');
mkdirSync(uploadsDir, { recursive: true });
const jwtSecret = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

const allowedOrigins = (process.env.FRONTEND_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

// --- Base de datos ---
// Admite dos motores seleccionados por DATABASE_URL:
//   - PostgreSQL externo (postgres://... o postgresql://...): usa el Pool de node-postgres (persistente, para Render/Supabase/Neon)
//   - Ruta de archivo local o vacío: usa PGlite (con archivo o en memoria, para desarrollo local)
const dbUrl = process.env.DATABASE_URL || './pgdata';
const isExternalPostgres = /^postgres(ql)?:\/\//i.test(dbUrl);
let db;
let dbType;

async function initDb() {
  const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf-8');

  if (isExternalPostgres) {
    dbType = 'pg';
    const poolConfig = { connectionString: dbUrl, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 10000 };
    if (/supabase\.co|render\.com|neon\.tech|aiven|elephantsql|railway/i.test(dbUrl)) {
      poolConfig.ssl = { rejectUnauthorized: false };
    }
    poolConfig.options = '-c search_path=facetoface_app,public';
    db = new pg.Pool(poolConfig);

    try {
      const client = await db.connect();
      await client.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
      await client.query(schema);
      client.release();
      console.log('[db] Connected to external PostgreSQL (schema: facetoface_app) and initialized schema');
    } catch (err) {
      console.error('[db] External PostgreSQL connection failed:', err.message);
      throw err;
    }
    return;
  }

  dbType = 'pglite';
  try {
    db = new PGlite(dbUrl);
    await db.waitForReady;
  } catch (err) {
    console.error('[db] PGlite failed with DATABASE_URL="' + dbUrl + '", falling back to in-memory:', err.message);
    try {
      db = new PGlite(':memory:');
      await db.waitForReady;
    } catch (err2) {
      console.error('[db] PGlite in-memory also failed:', err2.message);
      throw err2;
    }
  }
  await db.exec(schema);
  console.log('[db] Database initialized successfully (PGlite)');
}
await initDb();

async function query(sql, params = []) {
  return db.query(sql, params);
}

async function queryOne(sql, params = []) {
  const res = await db.query(sql, params);
  return res.rows[0] || null;
}

// --- Cifrado de contraseñas (scrypt) ---
function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt:${salt.toString('hex')}:${hash.toString('hex')}`;
}

function verifyPassword(password, stored) {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = Buffer.from(parts[1], 'hex');
  const hash = Buffer.from(parts[2], 'hex');
  const test = crypto.scryptSync(password, salt, 64);
  return crypto.timingSafeEqual(hash, test);
}

// --- JWT (tokens de sesión) ---
function signJwt(payload) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const data = `${enc(header)}.${enc({ ...payload, iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 7 * 86400 })}`;
  const sig = crypto.createHmac('sha256', jwtSecret).update(data).digest('base64url');
  return `${data}.${sig}`;
}

function verifyJwt(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const data = `${parts[0]}.${parts[1]}`;
    const sig = crypto.createHmac('sha256', jwtSecret).update(data).digest('base64url');
    if (sig !== parts[2]) return null;
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

// --- Tiempo real con SSE ---
const sseClients = new Map(); // idUsuario -> conjunto de respuestas

function broadcast(userId, event, data) {
  const clients = sseClients.get(userId);
  if (!clients) return;
  for (const res of clients) {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  }
}

function broadcastToAll(event, data) {
  for (const clients of sseClients.values()) {
    for (const res of clients) {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    }
  }
}

// --- Utilidades de seguridad ---
const MAX_BODY_BYTES = 64 * 1024;
const REQUEST_TIMEOUT_MS = 10_000;
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = { global: 120, auth: 20, login: 6, write: 30, read: 60 };
const MAX_BACKOFF_MS = 15 * 60_000;
const rateBuckets = new Map();

function rateLimit(ip, bucket) {
  const max = RATE_LIMIT_MAX[bucket] || RATE_LIMIT_MAX.read;
  const now = Date.now();
  const key = `${ip}:${bucket}`;
  const entry = rateBuckets.get(key);
  if (entry?.blockedUntil > now) return { allowed: false, remaining: 0, limit: max, retryAfter: Math.ceil((entry.blockedUntil - now) / 1000) };
  if (!entry || now - entry.windowStart > RATE_LIMIT_WINDOW_MS) {
    rateBuckets.set(key, { windowStart: now, count: 1, violations: entry?.violations || 0, blockedUntil: 0 });
    return { allowed: true, remaining: max - 1, limit: max, retryAfter: 0 };
  }
  entry.count++;
  if (entry.count > max) {
    entry.violations++;
    const backoff = Math.min(MAX_BACKOFF_MS, RATE_LIMIT_WINDOW_MS * (2 ** Math.min(entry.violations - 1, 4)));
    entry.blockedUntil = now + backoff;
    return { allowed: false, remaining: 0, limit: max, retryAfter: Math.ceil(backoff / 1000) };
  }
  return { allowed: true, remaining: max - entry.count, limit: max, retryAfter: 0 };
}

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of rateBuckets) {
    if (now - entry.windowStart > RATE_LIMIT_WINDOW_MS * 2) rateBuckets.delete(key);
  }
}, RATE_LIMIT_WINDOW_MS).unref();

function getClientIp(request) {
  const forwarded = request.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) return forwarded.split(',')[0].trim();
  return request.socket.remoteAddress || 'unknown';
}

function corsHeaders(origin, isHttps = false) {
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Cache-Control': 'no-store',
  };
  if (origin && allowedOrigins.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
  }
  if (isHttps) headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains';
  return headers;
}

function sendJson(response, status, body, origin, extraHeaders = {}) {
  applyRateLimitHeaders(response, response.rateLimit);
  if (status === 400) {
    const reqInfo = {
      method: response._reqMethod,
      url: response._reqUrl,
      hasAuth: response._hasAuth,
      contentType: response._contentType,
      bodyPreview: response._req?._rawBody ? response._req._rawBody.slice(0, 500) : null,
      responseBody: body,
      timestamp: new Date().toISOString(),
    };
    console.log('[400-debug] 400 Bad Request returned:', JSON.stringify(reqInfo, null, 2));
  }
  response.writeHead(status, { ...corsHeaders(origin, response.isHttps), 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
  response.end(JSON.stringify(body));
}

function applyRateLimitHeaders(response, rate) {
  if (!rate) return;
  response.setHeader('X-RateLimit-Limit', String(rate.limit));
  response.setHeader('X-RateLimit-Remaining', String(rate.remaining));
  if (rate.retryAfter > 0) response.setHeader('Retry-After', String(rate.retryAfter));
}

function getBearerToken(request) {
  const auth = request.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

function getAuthUser(request) {
  let token = getBearerToken(request);
  if (!token && request.url) {
    const url = new URL(request.url, 'http://localhost');
    token = url.searchParams.get('token');
  }
  if (!token) return null;
  const payload = verifyJwt(token);
  if (!payload) return null;
  return { id: payload.sub, phone: payload.phone, token };
}

async function readBody(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let aborted = false;
    request.on('data', (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > MAX_BODY_BYTES) { aborted = true; request.destroy(); reject(new Error('Body too large')); return; }
      chunks.push(chunk);
    });
    request.on('end', () => { if (!aborted) { const raw = Buffer.concat(chunks).toString('utf-8'); request._rawBody = raw; resolve(raw); } });
    request.on('error', (err) => { if (!aborted) reject(err); });
  });
}

async function parseJsonBody(request) {
  const raw = await readBody(request);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (process.env.DEBUG_400 === '1') {
      console.log(`[400-debug] parseJsonBody OK for ${request.method} ${request.url}`, { raw, parsed });
    }
    return parsed;
  } catch {
    console.log(`[400-debug] Invalid JSON for ${request.method} ${request.url}`, { raw });
    throw new Error('Invalid JSON');
  }
}

// --- Formateadores de filas (snake_case -> camelCase para la API) ---
function formatProfile(row, includeIdentity = false) {
  if (!row) return null;
  const base = {
    id: row.id, display_name: row.display_name, avatar_url: row.avatar_url,
    cover_url: row.cover_url, bio: row.bio, phone: row.phone,
    account_type: row.account_type, is_active: row.is_active, is_admin: row.is_admin,
    is_verified_merchant: Boolean(row.is_verified_merchant),
    verified_at: row.verified_at?.toISOString?.() ?? row.verified_at ?? null,
    is_private: Boolean(row.is_private),
    premium_subscription: row.premium_subscription || 'none',
    premium_subscribed_at: row.premium_subscribed_at?.toISOString?.() ?? row.premium_subscribed_at ?? null,
    account_status: row.account_status || 'active',
    status_reason: row.status_reason || '',
    last_seen: row.last_seen?.toISOString?.() ?? row.last_seen,
    created_at: row.created_at?.toISOString?.() ?? row.created_at,
  };
  // Los datos de la identificación oficial solo se entregan al propio usuario o a un administrador
  if (includeIdentity) {
    return {
      ...base,
      official_id_type: row.official_id_type || '',
      official_id_number: row.official_id_number || '',
      official_id_photo: row.official_id_photo || '',
      identity_verified: row.identity_verified || 'pending',
    };
  }
  return base;
}

function formatPost(row) {
  if (!row) return null;
  return {
    id: row.id, user_id: row.user_id, content: row.content,
    image_url: row.image_url, video_url: row.video_url,
    video_id: row.video_id ?? null,
    created_at: row.created_at?.toISOString?.() ?? row.created_at,
  };
}

function formatVideo(row) {
  if (!row) return null;
  return {
    id: row.id, user_id: row.user_id, post_id: row.post_id ?? null,
    product_id: row.product_id ?? null,
    title: row.title, description: row.description,
    category: row.category, duration_seconds: row.duration_seconds,
    file_size: Number(row.file_size), mime_type: row.mime_type,
    view_count: row.view_count,
    created_at: row.created_at?.toISOString?.() ?? row.created_at,
  };
}

// --- Manejadores de rutas ---

async function handleSignup(request, response, origin) {
  const body = await parseJsonBody(request);
  const phone = (body.phone || '').trim();
  const password = body.password || '';
  const displayName = (body.display_name || '').trim();
  const accountType = body.account_type === 'youth' ? 'youth' : 'adult';
  const youthDetails = body.youth_details;
  const isPrivate = Boolean(body.is_private);
  const officialIdType = (body.official_id_type || '').trim();
  const officialIdNumber = (body.official_id_number || '').trim().toUpperCase();
  const officialIdPhoto = (body.official_id_photo || '').trim();

  if (!phone || !password || !displayName) {
    sendJson(response, 400, { error: 'El número de celular, el nombre y la contraseña son obligatorios' }, origin); return;
  }
  if (password.length < 8) { sendJson(response, 400, { error: 'La contraseña debe tener al menos 8 caracteres' }, origin); return; }
  if (!officialIdNumber) { sendJson(response, 400, { error: 'El identificador oficial (CURP o documento de identidad) es obligatorio' }, origin); return; }
  if (!officialIdPhoto) { sendJson(response, 400, { error: 'Debes adjuntar la fotografía de tu identificación oficial' }, origin); return; }
  if (!/^data:image\//.test(officialIdPhoto)) { sendJson(response, 400, { error: 'La fotografía de identificación debe ser una imagen válida' }, origin); return; }
  if (Math.ceil((officialIdPhoto.length * 3) / 4) > ID_PHOTO_MAX_BYTES) { sendJson(response, 400, { error: 'La fotografía de identificación no puede pesar más de 4 MB' }, origin); return; }
  if (!/^\+?[\d\s()-]{7,20}$/.test(phone)) { sendJson(response, 400, { error: 'Escribe un número de celular válido' }, origin); return; }
  if (officialIdNumber.length < 8 || officialIdNumber.length > 30) { sendJson(response, 400, { error: 'El identificador oficial debe tener entre 8 y 30 caracteres' }, origin); return; }

  // Candado de una sola cuenta por persona: el número oficial de identidad nunca puede repetirse,
  // aunque se intente registrar con un celular distinto.
  const existingIdentity = await queryOne('SELECT id FROM users WHERE official_id_number = $1', [officialIdNumber]);
  if (existingIdentity) { sendJson(response, 409, { error: 'Esta identificación oficial ya tiene una cuenta activa en FaceToFace. Cada persona puede tener una sola cuenta.' }, origin); return; }
  const existingPhone = await queryOne('SELECT id FROM users WHERE phone = $1', [phone]);
  if (existingPhone) { sendJson(response, 409, { error: 'Este número de celular ya está registrado' }, origin); return; }

  const passwordHash = hashPassword(password);
  const userId = crypto.randomUUID();
  await query(
    'INSERT INTO users (id, email, password_hash, display_name, phone, account_type, is_private, official_id_type, official_id_number, official_id_photo, identity_verified) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)',
    [userId, '', passwordHash, displayName, phone, accountType, isPrivate, officialIdType, officialIdNumber, officialIdPhoto, 'pending'],
  );

  if (accountType === 'youth' && youthDetails) {
    const bd = youthDetails.birth_date;
    if (!bd || new Date(bd) >= new Date(Date.now() - 18 * 365.25 * 86400000)) {
      sendJson(response, 400, { error: 'La Cuenta Juvenil requiere ser menor de 18 años' }, origin); return;
    }
    if (!youthDetails.guardian_name?.trim() || !youthDetails.guardian_phone?.trim()) {
      sendJson(response, 400, { error: 'Faltan datos del tutor' }, origin); return;
    }
    await query(
      'INSERT INTO youth_account_details (user_id, birth_date, guardian_name, guardian_email, guardian_phone) VALUES ($1, $2, $3, $4, $5)',
      [userId, bd, youthDetails.guardian_name.trim(), '', youthDetails.guardian_phone.trim()],
    );
  }

  // El primer usuario registrado se convierte en el administrador principal
  const adminCount = (await query('SELECT COUNT(*)::int AS cnt FROM users WHERE is_admin = true')).rows[0]?.cnt ?? 0;
  if (adminCount === 0) {
    await query('UPDATE users SET is_admin = true, identity_verified = \'verified\' WHERE id = $1', [userId]);
  }

  const token = signJwt({ sub: userId, phone });
  sendJson(response, 201, { token, user: { id: userId, phone } }, origin);
}

async function handleLogin(request, response, origin) {
  const body = await parseJsonBody(request);
  const phone = (body.phone || '').trim();
  const password = body.password || '';
  if (!phone || !password) { sendJson(response, 400, { error: 'El número de celular y la contraseña son obligatorios' }, origin); return; }

  const user = await queryOne('SELECT * FROM users WHERE phone = $1', [phone]);
  if (!user || !verifyPassword(password, user.password_hash)) {
    sendJson(response, 401, { error: 'Celular o contraseña incorrectos' }, origin); return;
  }
  if (user.account_status === 'blocked' || user.account_status === 'suspended') {
    sendJson(response, 403, { error: user.account_status === 'blocked' ? 'Esta cuenta ha sido bloqueada por incumplir las normas de la comunidad.' : 'Esta cuenta está suspendida temporalmente. Contacta al soporte.' }, origin);
    return;
  }
  // Si la plataforma aún no tiene administrador, la primera cuenta que inicie sesión se convierte en administrador principal
  const adminCount = (await query('SELECT COUNT(*)::int AS cnt FROM users WHERE is_admin = true')).rows[0]?.cnt ?? 0;
  if (adminCount === 0) {
    await query('UPDATE users SET is_admin = true WHERE id = $1', [user.id]);
  }
  const token = signJwt({ sub: user.id, phone: user.phone });
  await query('UPDATE users SET is_active = true, last_seen = now() WHERE id = $1', [user.id]);
  sendJson(response, 200, { token, user: { id: user.id, phone: user.phone } }, origin);
}

async function handleResetPassword(request, response, origin) {
  const body = await parseJsonBody(request);
  const phone = (body.phone || '').trim();
  const user = await queryOne('SELECT id FROM users WHERE phone = $1', [phone]);
  // Siempre devuelve éxito para evitar revelar qué cuentas existen
  sendJson(response, 200, { message: 'Si el número de celular existe, se ha enviado un mensaje de recuperación.' }, origin);
}

// --- Verificación y recuperación: métodos de validación de identidad ---
// 1) Código temporal de 6 dígitos por SMS  2) Identificación oficial  3) Documento con revisión manual

const CODE_TTL_MS = 10 * 60 * 1000; // el código caduca a los 10 minutos
const CODE_MAX_ATTEMPTS = 5; // intentos fallidos permitidos por código

function hashVerificationCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

// Emite un código temporal de 6 dígitos. En producción se envía por SMS mediante una
// pasarela externa; en este entorno se entrega en la respuesta para poder completar el flujo.
async function issueVerificationCode(userId, purpose) {
  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await query(
    'INSERT INTO verification_codes (id, user_id, purpose, code_hash, expires_at) VALUES ($1, $2, $3, $4, $5)',
    [crypto.randomUUID(), userId, purpose, hashVerificationCode(code), new Date(Date.now() + CODE_TTL_MS)],
  );
  return code;
}

async function handleVerificationSend(request, response, origin) {
  const body = await parseJsonBody(request);
  const phone = (body.phone || '').trim();
  const purpose = body.purpose === 'signup' ? 'signup' : 'recovery';
  const user = await queryOne('SELECT id, phone FROM users WHERE phone = $1', [phone]);
  // Respuesta uniforme para no revelar qué números están registrados
  if (!user) { sendJson(response, 200, { message: 'Si el número de celular existe, recibirás un código de verificación por SMS.', sms_code: null }, origin); return; }
  const code = await issueVerificationCode(user.id, purpose);
  sendJson(response, 200, { message: 'Código de verificación enviado por SMS al celular registrado.', sms_code: code }, origin);
}

async function handleVerificationCheck(request, response, origin) {
  const body = await parseJsonBody(request);
  const phone = (body.phone || '').trim();
  const code = (body.code || '').trim();
  const purpose = body.purpose === 'signup' ? 'signup' : 'recovery';
  if (!phone || !/^\d{6}$/.test(code)) { sendJson(response, 400, { error: 'Escribe el código de 6 dígitos que recibiste por SMS' }, origin); return; }
  const user = await queryOne('SELECT id FROM users WHERE phone = $1', [phone]);
  if (!user) { sendJson(response, 400, { error: 'El código no es válido o ha expirado' }, origin); return; }
  const row = await queryOne(
    "SELECT id, expires_at, used_at FROM verification_codes WHERE user_id = $1 AND purpose = $2 AND used_at IS NULL ORDER BY created_at DESC LIMIT 1",
    [user.id, purpose],
  );
  const notExpired = row && new Date(row.expires_at).getTime() > Date.now();
  if (!row || !notExpired || row.code_hash !== hashVerificationCode(code)) {
    sendJson(response, 400, { error: 'El código no es válido o ha expirado' }, origin); return;
  }
  await query('UPDATE verification_codes SET used_at = now() WHERE id = $1', [row.id]);
  sendJson(response, 200, { verified: true, message: 'Código verificado correctamente.' }, origin);
}

// Verificación directa ingresando el identificador oficial asociado a la cuenta
async function handleVerificationById(request, response, origin) {
  const body = await parseJsonBody(request);
  const phone = (body.phone || '').trim();
  const officialIdNumber = (body.official_id_number || '').trim().toUpperCase();
  if (!phone || !officialIdNumber) { sendJson(response, 400, { error: 'Escribe tu celular y tu identificador oficial' }, origin); return; }
  const user = await queryOne('SELECT id FROM users WHERE phone = $1', [phone]);
  if (!user) { sendJson(response, 400, { error: 'Los datos no coinciden con ninguna cuenta activa' }, origin); return; }
  const match = await queryOne(
    "SELECT id FROM users WHERE id = $1 AND official_id_number = $2",
    [user.id, officialIdNumber],
  );
  if (!match) { sendJson(response, 400, { error: 'Los datos no coinciden con ninguna cuenta activa' }, origin); return; }
  sendJson(response, 200, { verified: true, message: 'Identificación oficial validada correctamente.' }, origin);
}

// Solicitud de recuperación mediante documento oficial: queda pendiente de revisión manual
// en el panel de administración. Una vez aprobada, el usuario podrá restablecer su acceso.
async function handleRecoveryByDocument(request, response, origin) {
  const body = await parseJsonBody(request);
  const phone = (body.phone || '').trim();
  const documentPhoto = (body.document_photo || '').trim();
  if (!phone) { sendJson(response, 400, { error: 'Escribe el número de celular de tu cuenta' }, origin); return; }
  if (!documentPhoto || !/^data:image\//.test(documentPhoto)) { sendJson(response, 400, { error: 'Adjunta la fotografía de tu documento oficial' }, origin); return; }
  if (Math.ceil((documentPhoto.length * 3) / 4) > ID_PHOTO_MAX_BYTES) { sendJson(response, 400, { error: 'La fotografía del documento no puede pesar más de 4 MB' }, origin); return; }
  const user = await queryOne('SELECT id FROM users WHERE phone = $1', [phone]);
  if (!user) { sendJson(response, 200, { message: 'Si el número de celular existe, tu solicitud quedará pendiente de revisión.' }, origin); return; }
  const openRequest = await queryOne(
    "SELECT id FROM account_recovery_requests WHERE user_id = $1 AND status = 'pending' LIMIT 1",
    [user.id],
  );
  if (openRequest) { sendJson(response, 409, { error: 'Ya tienes una solicitud de recuperación pendiente de revisión' }, origin); return; }
  await query(
    'INSERT INTO account_recovery_requests (id, user_id, phone, document_photo) VALUES ($1, $2, $3, $4)',
    [crypto.randomUUID(), user.id, phone, documentPhoto],
  );
  sendJson(response, 200, { message: 'Solicitud enviada. Cuando el administrador la apruebe, podrás restablecer tu acceso.' }, origin);
}

// Estado de la solicitud de recuperación más reciente del número indicado
async function handleRecoveryStatus(request, response, origin) {
  const phone = new URL(request.url, 'http://localhost').searchParams.get('phone') || '';
  const row = await queryOne(
    `SELECT r.status, r.review_note, r.created_at FROM account_recovery_requests r
     JOIN users u ON r.user_id = u.id WHERE u.phone = $1 ORDER BY r.created_at DESC LIMIT 1`,
    [phone],
  );
  sendJson(response, 200, { request: row ? { status: row.status, review_note: row.review_note, created_at: row.created_at?.toISOString?.() ?? row.created_at } : null }, origin);
}

// --- Administración: solicitudes de recuperación por documento ---
function formatRecoveryRequest(row) {
  if (!row) return null;
  return {
    id: row.id, user_id: row.user_id, phone: row.phone,
    document_photo: row.document_photo,
    status: row.status, review_note: row.review_note || '',
    created_at: row.created_at?.toISOString?.() ?? row.created_at,
    user: row.user_display_name ? { id: row.user_id, display_name: row.user_display_name } : null,
  };
}

async function handleAdminListRecovery(request, response, origin) {
  const admin = await requireAdmin(request, response, origin);
  if (!admin) return;
  const status = new URL(request.url, 'http://localhost').searchParams.get('status');
  let rows;
  if (status && ['pending', 'approved', 'rejected'].includes(status)) {
    rows = (await query(
      'SELECT r.*, u.display_name AS user_display_name FROM account_recovery_requests r JOIN users u ON r.user_id = u.id WHERE r.status = $1 ORDER BY r.created_at DESC LIMIT 100',
      [status],
    )).rows;
  } else {
    rows = (await query(
      'SELECT r.*, u.display_name AS user_display_name FROM account_recovery_requests r JOIN users u ON r.user_id = u.id ORDER BY r.created_at DESC LIMIT 100',
    )).rows;
  }
  sendJson(response, 200, { requests: rows.map(formatRecoveryRequest) }, origin);
}

// Al aprobar una solicitud, se marca verificada la identidad y se emite una contraseña temporal
// que el administrador entrega al usuario para que recupere el acceso y luego la cambie.
async function handleAdminReviewRecovery(request, response, origin, params) {
  const admin = await requireAdmin(request, response, origin);
  if (!admin) return;
  const body = await parseJsonBody(request);
  const status = ['approved', 'rejected'].includes(body.decision) ? body.decision : null;
  if (!status) { sendJson(response, 400, { error: 'Decisión inválida' }, origin); return; }
  const target = await queryOne('SELECT id FROM account_recovery_requests WHERE id = $1 AND status = \'pending\'', [params.id]);
  if (!target) { sendJson(response, 404, { error: 'Solicitud no encontrada o ya revisada' }, origin); return; }
  await query(
    'UPDATE account_recovery_requests SET status = $1, review_note = $2, reviewed_at = now(), reviewed_by = $3 WHERE id = $4',
    [status, (body.reason || '').trim(), admin.id, params.id],
  );
  let temporaryPassword = null;
  if (status === 'approved') {
    temporaryPassword = crypto.randomBytes(6).toString('hex').toUpperCase(); // 12 caracteres
    await query(
      "UPDATE users SET password_hash = $1, identity_verified = 'verified' WHERE id = $2",
      [hashPassword(temporaryPassword), target.user_id],
    );
  }
  sendJson(response, 200, { success: true, temporary_password: temporaryPassword }, origin);
}

async function handleAuthVerify(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Token inválido o expirado' }, origin); return; }
  const profile = await queryOne('SELECT * FROM users WHERE id = $1', [authUser.id]);
  sendJson(response, 200, { user: { id: authUser.id, phone: authUser.phone }, profile: formatProfile(profile, true) }, origin);
}

async function handleGetProfile(request, response, origin, params) {
  const profile = await queryOne('SELECT * FROM users WHERE id = $1', [params.id]);
  if (!profile) { sendJson(response, 404, { error: 'Perfil no encontrado' }, origin); return; }
  // Los datos de identificación oficial solo se ven en el propio perfil o desde una cuenta administradora
  const requester = getAuthUser(request);
  let includeIdentity = false;
  if (requester) {
    if (requester.id === params.id) includeIdentity = true;
    else {
      const r = await queryOne('SELECT is_admin FROM users WHERE id = $1', [requester.id]);
      includeIdentity = Boolean(r?.is_admin);
    }
  }
  sendJson(response, 200, { profile: formatProfile(profile, includeIdentity) }, origin);
}

// --- Administración: gestión de usuarios ---
async function requireAdmin(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return null; }
  const user = await queryOne('SELECT is_admin FROM users WHERE id = $1', [authUser.id]);
  if (!user?.is_admin) { sendJson(response, 403, { error: 'No autorizado' }, origin); return null; }
  return authUser;
}

async function handleAdminListUsers(request, response, origin) {
  const admin = await requireAdmin(request, response, origin);
  if (!admin) return;
  const q = new URL(request.url, 'http://localhost').searchParams.get('q') || '';
  const rows = (await query(
    'SELECT * FROM users WHERE display_name ILIKE $1 OR phone ILIKE $1 ORDER BY created_at DESC LIMIT 100',
    [`%${q}%`],
  )).rows;
  sendJson(response, 200, { users: rows.map((u) => formatProfile(u, true)) }, origin);
}

// Revisión de identidad: el administrador aprueba o rechaza la identificación oficial enviada en el registro
async function handleAdminReviewIdentity(request, response, origin, params) {
  const admin = await requireAdmin(request, response, origin);
  if (!admin) return;
  const body = await parseJsonBody(request);
  const decision = ['verified', 'rejected'].includes(body.decision) ? body.decision : null;
  if (!decision) { sendJson(response, 400, { error: 'Decisión inválida' }, origin); return; }
  const result = await queryOne(
    "UPDATE users SET identity_verified = $1 WHERE id = $2 AND identity_verified <> 'verified' RETURNING *",
    [decision, params.id],
  );
  if (!result) { sendJson(response, 404, { error: 'Usuario no encontrado o identidad ya verificada' }, origin); return; }
  sendJson(response, 200, { profile: formatProfile(result, true) }, origin);
}

async function handleAdminSetUserStatus(request, response, origin, params) {
  const admin = await requireAdmin(request, response, origin);
  if (!admin) return;
  const body = await parseJsonBody(request);
  const status = ['active', 'suspended', 'blocked'].includes(body.status) ? body.status : null;
  if (!status) { sendJson(response, 400, { error: 'Estado inválido' }, origin); return; }
  const target = await queryOne('SELECT is_admin FROM users WHERE id = $1', [params.id]);
  if (!target) { sendJson(response, 404, { error: 'Usuario no encontrado' }, origin); return; }
  if (target.is_admin) { sendJson(response, 403, { error: 'No puedes modificar la cuenta de otro administrador' }, origin); return; }
  await query(
    'UPDATE users SET account_status = $1, status_reason = $2, status_changed_at = now(), status_changed_by = $3 WHERE id = $4',
    [status, (body.reason || '').trim(), admin.id, params.id],
  );
  const updated = await queryOne('SELECT * FROM users WHERE id = $1', [params.id]);
  sendJson(response, 200, { profile: formatProfile(updated) }, origin);
}

async function handleUpdateProfile(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const allowed = ['display_name', 'avatar_url', 'cover_url', 'bio', 'phone'];
  // Seguridad: is_verified_merchant, is_admin y verified_at NO están en la lista permitida —
  // solo los administradores pueden cambiarlos mediante endpoints dedicados.
  const sets = [];
  const vals = [];
  let idx = 1;
  for (const key of allowed) {
    if (body[key] !== undefined) { sets.push(`${key} = $${idx}`); vals.push(typeof body[key] === 'string' ? body[key].trim() : body[key]); idx++; }
  }
  if (sets.length === 0) { sendJson(response, 400, { error: 'No hay campos para actualizar' }, origin); return; }
  vals.push(authUser.id);
  await query(`UPDATE users SET ${sets.join(', ')} WHERE id = $${idx}`, vals);
  const profile = await queryOne('SELECT * FROM users WHERE id = $1', [authUser.id]);
  sendJson(response, 200, { profile: formatProfile(profile) }, origin);
}

async function handleUpdatePresence(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  await query('UPDATE users SET is_active = $1, last_seen = now() WHERE id = $2', [Boolean(body.is_active), authUser.id]);
  broadcastToAll('presence_update', { user_id: authUser.id, is_active: Boolean(body.is_active) });
  sendJson(response, 200, { success: true }, origin);
}

// --- Anuncios (banners / videos patrocinados, requieren aprobación del administrador) ---
function formatAd(row) {
  if (!row) return null;
  return {
    id: row.id, user_id: row.user_id, business_name: row.business_name,
    title: row.title, body: row.body, image_url: row.image_url,
    video_url: row.video_url ?? null, link_url: row.link_url,
    status: row.status, review_note: row.review_note || '',
    reviewed_at: row.reviewed_at?.toISOString?.() ?? row.reviewed_at ?? null,
    created_at: row.created_at?.toISOString?.() ?? row.created_at,
    advertiser: row.advertiser_display_name ? { display_name: row.advertiser_display_name } : null,
  };
}

const AD_IMAGE_MAX_BYTES = 4 * 1024 * 1024;
const ID_PHOTO_MAX_BYTES = 4 * 1024 * 1024;
function isDataImage(url) {
  return typeof url === 'string' && url.startsWith('data:image/');
}

async function handleCreateAd(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const user = await queryOne('SELECT account_type FROM users WHERE id = $1', [authUser.id]);
  if (user?.account_type === 'youth') { sendJson(response, 403, { error: 'Las Cuentas Juveniles no pueden enviar anuncios' }, origin); return; }
  const body = await parseJsonBody(request);
  const title = (body.title || '').trim();
  const businessName = (body.business_name || '').trim();
  const bodyText = (body.body || '').trim();
  const imageUrl = (body.image_url || '').trim();
  const videoUrl = (body.video_url || '').trim() || null;
  const linkUrl = (body.link_url || '').trim();
  if (!title || !businessName) { sendJson(response, 400, { error: 'El nombre del negocio y el título del anuncio son obligatorios' }, origin); return; }
  if (!imageUrl && !videoUrl) { sendJson(response, 400, { error: 'El anuncio necesita una imagen (banner) o un video' }, origin); return; }
  if (imageUrl && isDataImage(imageUrl)) {
    const size = Math.ceil((imageUrl.length * 3) / 4);
    if (size > AD_IMAGE_MAX_BYTES) { sendJson(response, 400, { error: 'La imagen del banner no puede pesar más de 4 MB' }, origin); return; }
  }
  if (linkUrl && !/^https?:\/\//i.test(linkUrl)) { sendJson(response, 400, { error: 'El enlace debe comenzar con http:// o https://' }, origin); return; }
  const id = crypto.randomUUID();
  await query(
    'INSERT INTO ads (id, user_id, business_name, title, body, image_url, video_url, link_url) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
    [id, authUser.id, businessName, title, bodyText, imageUrl, videoUrl, linkUrl],
  );
  const ad = await queryOne('SELECT * FROM ads WHERE id = $1', [id]);
  sendJson(response, 201, { ad: formatAd(ad) }, origin);
}

async function handleListApprovedAds(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const rows = (await query(
    `SELECT a.*, u.display_name AS advertiser_display_name FROM ads a JOIN users u ON a.user_id = u.id WHERE a.status = 'approved' ORDER BY created_at DESC LIMIT 10`,
  )).rows;
  sendJson(response, 200, { ads: rows.map(formatAd) }, origin);
}

async function handleListMyAds(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const rows = (await query(
    'SELECT * FROM ads WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
    [authUser.id],
  )).rows;
  sendJson(response, 200, { ads: rows.map(formatAd) }, origin);
}

async function handleAdminListAds(request, response, origin) {
  const admin = await requireAdmin(request, response, origin);
  if (!admin) return;
  const status = new URL(request.url, 'http://localhost').searchParams.get('status');
  let rows;
  if (status && ['pending', 'approved', 'rejected'].includes(status)) {
    rows = (await query('SELECT * FROM ads WHERE status = $1 ORDER BY created_at DESC LIMIT 100', [status])).rows;
  } else {
    rows = (await query('SELECT * FROM ads ORDER BY created_at DESC LIMIT 100')).rows;
  }
  sendJson(response, 200, { ads: rows.map(formatAd) }, origin);
}

async function handleAdminReviewAd(request, response, origin, params) {
  const admin = await requireAdmin(request, response, origin);
  if (!admin) return;
  const body = await parseJsonBody(request);
  const status = ['approved', 'rejected'].includes(body.decision) ? body.decision : null;
  if (!status) { sendJson(response, 400, { error: 'Decisión inválida' }, origin); return; }
  const result = await queryOne(
    'UPDATE ads SET status = $1, review_note = $2, reviewed_at = now(), reviewed_by = $3 WHERE id = $4 RETURNING *',
    [status, (body.reason || '').trim(), admin.id, params.id],
  );
  if (!result) { sendJson(response, 404, { error: 'Anuncio no encontrado' }, origin); return; }
  sendJson(response, 200, { ad: formatAd(result) }, origin);
}

// --- Donaciones voluntarias (mantenimiento y gastos de operación del sitio) ---
function formatDonation(row) {
  if (!row) return null;
  return {
    id: row.id, user_id: row.user_id ?? null,
    donor_name: row.donor_name, donor_email: row.donor_email,
    amount: Number(row.amount), purpose: row.purpose, ad_id: row.ad_id ?? null,
    message: row.message, status: row.status,
    created_at: row.created_at?.toISOString?.() ?? row.created_at,
  };
}

async function handleCreateDonation(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const amount = Math.round(parseFloat(body.amount) * 100) / 100;
  if (!Number.isFinite(amount) || amount < 1 || amount > 100000) { sendJson(response, 400, { error: 'El monto de la donación debe estar entre 1 y 100000' }, origin); return; }
  const purpose = ['operations', 'ads_support'].includes(body.purpose) ? body.purpose : 'operations';
  const adId = (body.ad_id || '').trim() || null;
  if (adId) {
    const ad = await queryOne('SELECT id, user_id FROM ads WHERE id = $1', [adId]);
    if (!ad) { sendJson(response, 404, { error: 'Anuncio no encontrado' }, origin); return; }
    if (ad.user_id !== authUser.id) { sendJson(response, 403, { error: 'Solo puedes respaldar tus propios anuncios con una donación' }, origin); return; }
  }
  const profile = await queryOne('SELECT display_name, email FROM users WHERE id = $1', [authUser.id]);
  const id = crypto.randomUUID();
  await query(
    'INSERT INTO donations (id, user_id, donor_name, donor_email, amount, purpose, ad_id, message) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)',
    [id, authUser.id, (body.donor_name || '').trim() || profile.display_name, profile.email, amount, purpose, adId, (body.message || '').trim()],
  );
  const donation = await queryOne('SELECT * FROM donations WHERE id = $1', [id]);
  sendJson(response, 201, { donation: formatDonation(donation) }, origin);
}

async function handleListMyDonations(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const rows = (await query('SELECT * FROM donations WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [authUser.id])).rows;
  sendJson(response, 200, { donations: rows.map(formatDonation) }, origin);
}

async function handleAdminListDonations(request, response, origin) {
  const admin = await requireAdmin(request, response, origin);
  if (!admin) return;
  const rows = (await query('SELECT * FROM donations ORDER BY created_at DESC LIMIT 100')).rows;
  sendJson(response, 200, { donations: rows.map(formatDonation) }, origin);
}

// --- Series y documentales: temporadas y capítulos secuenciales ---
// El propietario (administrador) publica libremente; las empresas publican tras una
// donación voluntaria y su contenido queda pendiente de revisión del administrador.
function formatEpisode(row) {
  if (!row) return null;
  return {
    id: row.id, series_id: row.series_id,
    season: row.season, episode_number: row.episode_number,
    title: row.title, description: row.description,
    video_url: row.video_url, thumbnail_url: row.thumbnail_url,
    status: row.status, review_note: row.review_note || '',
    created_at: row.created_at?.toISOString?.() ?? row.created_at,
  };
}

function formatSeries(row, episodes = []) {
  if (!row) return null;
  return {
    id: row.id, user_id: row.user_id,
    title: row.title, description: row.description,
    content_type: row.content_type, cover_url: row.cover_url,
    status: row.status, review_note: row.review_note || '',
    created_at: row.created_at?.toISOString?.() ?? row.created_at,
    author: row.author_name ? { display_name: row.author_name } : null,
    episodes: episodes.map(formatEpisode),
  };
}

async function userHasSeriesDonation(userId) {
  const row = await queryOne(
    "SELECT id FROM donations WHERE user_id = $1 AND purpose = 'series_support' LIMIT 1",
    [userId],
  );
  return Boolean(row);
}

async function handleCreateSeries(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const user = await queryOne('SELECT is_admin, account_type FROM users WHERE id = $1', [authUser.id]);
  if (!user) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  if (user.account_type === 'youth') { sendJson(response, 403, { error: 'Las Cuentas Juveniles no pueden publicar series' }, origin); return; }
  const isAdminOwner = Boolean(user.is_admin);
  if (!isAdminOwner && !(await userHasSeriesDonation(authUser.id))) {
    sendJson(response, 403, { error: 'Para publicar series o documentales, las empresas y personas morales deben realizar antes una donación voluntaria en la sección de Apoyo Comunitario.' }, origin);
    return;
  }
  const body = await parseJsonBody(request);
  const title = (body.title || '').trim();
  const description = (body.description || '').trim();
  const contentType = ['serie', 'documental'].includes(body.content_type) ? body.content_type : 'serie';
  const coverUrl = (body.cover_url || '').trim();
  if (!title) { sendJson(response, 400, { error: 'El título de la serie es obligatorio' }, origin); return; }
  if (coverUrl && isDataImage(coverUrl)) {
    const size = Math.ceil((coverUrl.length * 3) / 4);
    if (size > AD_IMAGE_MAX_BYTES) { sendJson(response, 400, { error: 'La portada no puede pesar más de 4 MB' }, origin); return; }
  }
  const id = crypto.randomUUID();
  await query(
    'INSERT INTO series (id, user_id, title, description, content_type, cover_url, status, reviewed_at, reviewed_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)',
    [id, authUser.id, title, description, contentType, coverUrl, isAdminOwner ? 'approved' : 'pending', isAdminOwner ? new Date() : null, isAdminOwner ? authUser.id : null],
  );
  const series = await queryOne('SELECT * FROM series WHERE id = $1', [id]);
  sendJson(response, 201, { series: formatSeries(series) }, origin);
}

async function handleListApprovedSeries(request, response, origin) {
  const rows = (await query(
    `SELECT s.*, u.display_name AS author_name FROM series s JOIN users u ON s.user_id = u.id WHERE s.status = 'approved' ORDER BY s.created_at DESC LIMIT 100`,
  )).rows;
  const result = [];
  for (const row of rows) {
    const eps = (await query(
      "SELECT * FROM series_episodes WHERE series_id = $1 AND status = 'approved' ORDER BY season ASC, episode_number ASC",
      [row.id],
    )).rows;
    result.push(formatSeries(row, eps));
  }
  sendJson(response, 200, { series: result }, origin);
}

async function handleListMySeries(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const rows = (await query('SELECT * FROM series WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50', [authUser.id])).rows;
  const result = [];
  for (const row of rows) {
    const eps = (await query(
      'SELECT * FROM series_episodes WHERE series_id = $1 ORDER BY season ASC, episode_number ASC',
      [row.id],
    )).rows;
    result.push(formatSeries(row, eps));
  }
  sendJson(response, 200, { series: result }, origin);
}

async function handleAdminListSeries(request, response, origin) {
  const admin = await requireAdmin(request, response, origin);
  if (!admin) return;
  const status = new URL(request.url, 'http://localhost').searchParams.get('status');
  let rows;
  if (status && ['pending', 'approved', 'rejected'].includes(status)) {
    rows = (await query('SELECT * FROM series WHERE status = $1 ORDER BY created_at DESC LIMIT 100', [status])).rows;
  } else {
    rows = (await query('SELECT * FROM series ORDER BY created_at DESC LIMIT 100')).rows;
  }
  const result = [];
  for (const row of rows) {
    const eps = (await query(
      'SELECT * FROM series_episodes WHERE series_id = $1 ORDER BY season ASC, episode_number ASC',
      [row.id],
    )).rows;
    result.push(formatSeries(row, eps));
  }
  sendJson(response, 200, { series: result }, origin);
}

async function handleAdminReviewSeries(request, response, origin, params) {
  const admin = await requireAdmin(request, response, origin);
  if (!admin) return;
  const body = await parseJsonBody(request);
  const status = ['approved', 'rejected'].includes(body.decision) ? body.decision : null;
  if (!status) { sendJson(response, 400, { error: 'Decisión inválida' }, origin); return; }
  const result = await queryOne(
    'UPDATE series SET status = $1, review_note = $2, reviewed_at = now(), reviewed_by = $3 WHERE id = $4 RETURNING *',
    [status, (body.reason || '').trim(), admin.id, params.id],
  );
  if (!result) { sendJson(response, 404, { error: 'Serie no encontrada' }, origin); return; }
  sendJson(response, 200, { series: formatSeries(result) }, origin);
}

async function handleCreateEpisode(request, response, origin, params) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const user = await queryOne('SELECT is_admin FROM users WHERE id = $1', [authUser.id]);
  if (!user) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const series = await queryOne('SELECT * FROM series WHERE id = $1', [params.id]);
  if (!series) { sendJson(response, 404, { error: 'Serie no encontrada' }, origin); return; }
  const isAdminOwner = Boolean(user.is_admin);
  if (series.user_id !== authUser.id && !isAdminOwner) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  const body = await parseJsonBody(request);
  const title = (body.title || '').trim();
  const description = (body.description || '').trim();
  const videoUrl = (body.video_url || '').trim();
  const thumbnailUrl = (body.thumbnail_url || '').trim();
  const season = Math.max(1, Math.floor(Number(body.season) || 1));
  if (!title || !videoUrl) { sendJson(response, 400, { error: 'El título y el video del capítulo son obligatorios' }, origin); return; }
  if (videoUrl && !/^https?:\/\//i.test(videoUrl)) { sendJson(response, 400, { error: 'El enlace del video debe comenzar con http:// o https://' }, origin); return; }
  if (thumbnailUrl && isDataImage(thumbnailUrl)) {
    const size = Math.ceil((thumbnailUrl.length * 3) / 4);
    if (size > AD_IMAGE_MAX_BYTES) { sendJson(response, 400, { error: 'La miniatura no puede pesar más de 4 MB' }, origin); return; }
  }
  // Numeración secuencial: toma el siguiente número libre de la temporada
  const last = await queryOne(
    'SELECT MAX(episode_number) AS max_num FROM series_episodes WHERE series_id = $1 AND season = $2',
    [series.id, season],
  );
  const episodeNumber = (last?.max_num || 0) + 1;
  const id = crypto.randomUUID();
  await query(
    'INSERT INTO series_episodes (id, series_id, season, episode_number, title, description, video_url, thumbnail_url, status, reviewed_at, reviewed_by) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)',
    [id, series.id, season, episodeNumber, title, description, videoUrl, thumbnailUrl, isAdminOwner ? 'approved' : 'pending', isAdminOwner ? new Date() : null, isAdminOwner ? authUser.id : null],
  );
  const episode = await queryOne('SELECT * FROM series_episodes WHERE id = $1', [id]);
  sendJson(response, 201, { episode: formatEpisode(episode) }, origin);
}

async function handleDeleteEpisode(request, response, origin, params) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const user = await queryOne('SELECT is_admin FROM users WHERE id = $1', [authUser.id]);
  const episode = await queryOne('SELECT se.*, s.user_id AS series_owner FROM series_episodes se JOIN series s ON se.series_id = s.id WHERE se.id = $1', [params.id]);
  if (!episode) { sendJson(response, 404, { error: 'Capítulo no encontrado' }, origin); return; }
  if (episode.series_owner !== authUser.id && !user?.is_admin) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  await query('DELETE FROM series_episodes WHERE id = $1', [params.id]);
  sendJson(response, 200, { success: true }, origin);
}

async function handleAdminReviewEpisode(request, response, origin, params) {
  const admin = await requireAdmin(request, response, origin);
  if (!admin) return;
  const body = await parseJsonBody(request);
  const status = ['approved', 'rejected'].includes(body.decision) ? body.decision : null;
  if (!status) { sendJson(response, 400, { error: 'Decisión inválida' }, origin); return; }
  const result = await queryOne(
    'UPDATE series_episodes SET status = $1, review_note = $2, reviewed_at = now(), reviewed_by = $3 WHERE id = $4 RETURNING *',
    [status, (body.reason || '').trim(), admin.id, params.id],
  );
  if (!result) { sendJson(response, 404, { error: 'Capítulo no encontrado' }, origin); return; }
  sendJson(response, 200, { episode: formatEpisode(result) }, origin);
}



// --- Publicaciones ---
async function handleGetPosts(request, response, origin) {
  const url = new URL(request.url, 'http://localhost');
  const userId = url.searchParams.get('user_id');
  const feed = url.searchParams.get('feed');
  let rows;
  if (feed === 'following') {
    const authUser = getAuthUser(request);
    if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
    const friendRows = (await query("SELECT requester_id, addressee_id FROM friendships WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1)", [authUser.id])).rows;
    const friendIds = friendRows.map((f) => f.requester_id === authUser.id ? f.addressee_id : f.requester_id);
    if (friendIds.length === 0) { sendJson(response, 200, { posts: [] }, origin); return; }
    rows = (await query('SELECT * FROM posts WHERE user_id = ANY($1) ORDER BY created_at DESC LIMIT 50', [friendIds])).rows;
  } else if (userId) {
    rows = (await query('SELECT * FROM posts WHERE user_id = $1 ORDER BY created_at DESC', [userId])).rows;
  } else {
    rows = (await query('SELECT * FROM posts ORDER BY created_at DESC LIMIT 50')).rows;
  }
  const posts = [];
  for (const row of rows) {
    const [profRes, commentsRes, likesRes] = await Promise.all([
      query('SELECT * FROM users WHERE id = $1', [row.user_id]),
      query('SELECT c.*, u.display_name, u.avatar_url, u.cover_url, u.bio, u.phone, u.account_type, u.is_active, u.is_admin, u.last_seen, u.created_at FROM comments c JOIN users u ON c.user_id = u.id WHERE c.post_id = $1 ORDER BY c.created_at ASC', [row.id]),
      query('SELECT * FROM likes WHERE post_id = $1', [row.id]),
    ]);
    posts.push({
      ...formatPost(row),
      profiles: formatProfile(profRes.rows[0]),
      comments: commentsRes.rows.map((c) => ({ id: c.id, user_id: c.user_id, post_id: c.post_id, content: c.content, created_at: c.created_at?.toISOString?.() ?? c.created_at, profiles: { id: c.user_id, display_name: c.display_name, avatar_url: c.avatar_url, cover_url: c.cover_url, bio: c.bio, phone: c.phone, account_type: c.account_type, is_active: c.is_active, is_admin: c.is_admin, last_seen: c.last_seen?.toISOString?.() ?? c.last_seen, created_at: c.created_at?.toISOString?.() ?? c.created_at } })),
      likes: likesRes.rows.map((l) => ({ id: l.id, user_id: l.user_id, post_id: l.post_id, created_at: l.created_at?.toISOString?.() ?? l.created_at })),
    });
  }
  sendJson(response, 200, { posts }, origin);
}

async function handleCreatePost(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const content = (body.content || '').trim();
  const imageUrl = (body.image_url || '').trim();
  const videoUrl = (body.video_url || '').trim() || null;
  if (!content && !imageUrl && !videoUrl) { sendJson(response, 400, { error: 'Publicación vacía' }, origin); return; }
  const id = crypto.randomUUID();
  await query('INSERT INTO posts (id, user_id, content, image_url, video_url) VALUES ($1, $2, $3, $4, $5)', [id, authUser.id, content, imageUrl, videoUrl]);
  const post = await queryOne('SELECT * FROM posts WHERE id = $1', [id]);
  broadcastToAll('post_created', formatPost(post));
  sendJson(response, 201, { post: formatPost(post) }, origin);
}

async function handleDeletePost(request, response, origin, params) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const post = await queryOne('SELECT * FROM posts WHERE id = $1', [params.id]);
  if (!post) { sendJson(response, 404, { error: 'Publicación no encontrada' }, origin); return; }
  const user = await queryOne('SELECT is_admin FROM users WHERE id = $1', [authUser.id]);
  if (post.user_id !== authUser.id && !user.is_admin) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  await query('DELETE FROM posts WHERE id = $1', [params.id]);
  broadcastToAll('post_deleted', { id: params.id });
  sendJson(response, 200, { success: true }, origin);
}

// --- Comentarios ---
async function handleCreateComment(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const postId = body.post_id;
  const content = (body.content || '').trim();
  const parentId = (body.parent_id || '').trim() || null;
  if (!postId || !content) { sendJson(response, 400, { error: 'Faltan campos' }, origin); return; }
  if (parentId) {
    const parent = await queryOne('SELECT id, post_id, user_id FROM comments WHERE id = $1', [parentId]);
    if (!parent || parent.post_id !== postId) { sendJson(response, 400, { error: 'Comentario padre no válido' }, origin); return; }
  }
  const id = crypto.randomUUID();
  await query('INSERT INTO comments (id, user_id, post_id, content, parent_id) VALUES ($1, $2, $3, $4, $5)', [id, authUser.id, postId, content, parentId]);
  const comment = await queryOne('SELECT c.*, u.display_name, u.avatar_url, u.cover_url, u.bio, u.phone, u.account_type, u.is_active, u.is_admin, u.last_seen, u.created_at FROM comments c JOIN users u ON c.user_id = u.id WHERE c.id = $1', [id]);
  const post = await queryOne('SELECT user_id FROM posts WHERE id = $1', [postId]);
  if (post && post.user_id !== authUser.id) {
    await query('INSERT INTO notifications (id, user_id, actor_id, post_id, type) VALUES ($1, $2, $3, $4, $5)', [crypto.randomUUID(), post.user_id, authUser.id, postId, 'comment']);
    broadcast(post.user_id, 'notification', {});
  }
  if (parentId) {
    const parentRow = await queryOne('SELECT user_id FROM comments WHERE id = $1', [parentId]);
    if (parentRow && parentRow.user_id !== authUser.id && (!post || parentRow.user_id !== post.user_id)) {
      await query('INSERT INTO notifications (id, user_id, actor_id, post_id, type) VALUES ($1, $2, $3, $4, $5)', [crypto.randomUUID(), parentRow.user_id, authUser.id, postId, 'comment']);
      broadcast(parentRow.user_id, 'notification', {});
    }
  }
  broadcastToAll('comment_created', { post_id: postId });
  sendJson(response, 201, { comment: { id: comment.id, user_id: comment.user_id, post_id: comment.post_id, parent_id: comment.parent_id ?? null, content: comment.content, created_at: comment.created_at?.toISOString?.() ?? comment.created_at, profiles: { id: comment.user_id, display_name: comment.display_name, avatar_url: comment.avatar_url, cover_url: comment.cover_url, bio: comment.bio, phone: comment.phone, account_type: comment.account_type, is_active: comment.is_active, is_admin: comment.is_admin, last_seen: comment.last_seen?.toISOString?.() ?? comment.last_seen, created_at: comment.created_at?.toISOString?.() ?? comment.created_at } } }, origin);
}

async function handleDeleteComment(request, response, origin, params) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const comment = await queryOne('SELECT * FROM comments WHERE id = $1', [params.id]);
  if (!comment) { sendJson(response, 404, { error: 'Comentario no encontrado' }, origin); return; }
  if (comment.user_id !== authUser.id) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  await query('DELETE FROM comments WHERE id = $1', [params.id]);
  broadcastToAll('comment_deleted', { post_id: comment.post_id, id: params.id });
  sendJson(response, 200, { success: true }, origin);
}

// --- Me gusta ---
async function handleToggleLike(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const postId = body.post_id;
  if (!postId) { sendJson(response, 400, { error: 'Falta el identificador de la publicación' }, origin); return; }
  const existing = await queryOne('SELECT * FROM likes WHERE user_id = $1 AND post_id = $2', [authUser.id, postId]);
  if (existing) {
    await query('DELETE FROM likes WHERE user_id = $1 AND post_id = $2', [authUser.id, postId]);
    broadcastToAll('like_changed', { post_id: postId });
    sendJson(response, 200, { liked: false }, origin);
  } else {
    await query('INSERT INTO likes (id, user_id, post_id) VALUES ($1, $2, $3)', [crypto.randomUUID(), authUser.id, postId]);
    const post = await queryOne('SELECT user_id FROM posts WHERE id = $1', [postId]);
    if (post && post.user_id !== authUser.id) {
      await query('INSERT INTO notifications (id, user_id, actor_id, post_id, type) VALUES ($1, $2, $3, $4, $5)', [crypto.randomUUID(), post.user_id, authUser.id, postId, 'like']);
      broadcast(post.user_id, 'notification', {});
    }
    broadcastToAll('like_changed', { post_id: postId });
    sendJson(response, 200, { liked: true }, origin);
  }
}

// --- Notificaciones ---
async function handleGetNotifications(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const rows = (await query(
    `SELECT n.*, u.display_name AS actor_name, u.avatar_url AS actor_avatar, p.content AS post_content
     FROM notifications n
     JOIN users u ON n.actor_id = u.id
     LEFT JOIN posts p ON n.post_id = p.id
     WHERE n.user_id = $1
     ORDER BY n.created_at DESC LIMIT 20`,
    [authUser.id],
  )).rows;
  const notifications = rows.map((r) => ({
    id: r.id, user_id: r.user_id, actor_id: r.actor_id, post_id: r.post_id,
    type: r.type, read: r.read, created_at: r.created_at?.toISOString?.() ?? r.created_at,
    actor: { id: r.actor_id, display_name: r.actor_name, avatar_url: r.actor_avatar },
    post: r.post_id ? { id: r.post_id, content: r.post_content } : null,
  }));
  sendJson(response, 200, { notifications }, origin);
}

async function handleMarkNotificationsRead(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  await query('UPDATE notifications SET read = true WHERE user_id = $1 AND read = false', [authUser.id]);
  sendJson(response, 200, { success: true }, origin);
}

// --- Amistades ---
async function handleSendFriendRequest(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const addresseeId = body.addressee_id;
  if (!addresseeId) { sendJson(response, 400, { error: 'Falta el destinatario de la solicitud' }, origin); return; }
  if (addresseeId === authUser.id) { sendJson(response, 400, { error: 'No puedes enviarte una solicitud a ti mismo' }, origin); return; }
  const existing = await queryOne('SELECT * FROM friendships WHERE (requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)', [authUser.id, addresseeId]);
  if (existing) {
    if (existing.status === 'accepted') sendJson(response, 409, { error: 'Ya son amigos' }, origin);
    else if (existing.status === 'pending' && existing.requester_id === authUser.id) sendJson(response, 409, { error: 'Ya enviaste una solicitud pendiente' }, origin);
    else sendJson(response, 409, { error: 'Esta persona ya te envió una solicitud' }, origin);
    return;
  }
  const id = crypto.randomUUID();
  await query('INSERT INTO friendships (id, requester_id, addressee_id, status) VALUES ($1, $2, $3, $4)', [id, authUser.id, addresseeId, 'pending']);
  await query('INSERT INTO notifications (id, user_id, actor_id, type) VALUES ($1, $2, $3, $4)', [crypto.randomUUID(), addresseeId, authUser.id, 'friend_request']);
  broadcast(addresseeId, 'notification', {});
  broadcast(addresseeId, 'friendship_update', {});
  sendJson(response, 201, { friendship: { id, requester_id: authUser.id, addressee_id: addresseeId, status: 'pending' } }, origin);
}

async function handleAcceptFriendRequest(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const requesterId = body.requester_id;
  if (!requesterId) { sendJson(response, 400, { error: 'Falta el solicitante de la solicitud' }, origin); return; }
  const result = await queryOne("UPDATE friendships SET status = 'accepted', updated_at = now() WHERE requester_id = $1 AND addressee_id = $2 AND status = 'pending' RETURNING *", [requesterId, authUser.id]);
  if (!result) { sendJson(response, 404, { error: 'Solicitud no encontrada' }, origin); return; }
  await query('INSERT INTO notifications (id, user_id, actor_id, type) VALUES ($1, $2, $3, $4)', [crypto.randomUUID(), requesterId, authUser.id, 'friend_accept']);
  broadcast(requesterId, 'notification', {});
  broadcast(requesterId, 'friendship_update', {});
  broadcast(authUser.id, 'friendship_update', {});
  sendJson(response, 200, { friendship: result }, origin);
}

async function handleDeclineFriendRequest(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  await query("DELETE FROM friendships WHERE requester_id = $1 AND addressee_id = $2 AND status = 'pending'", [body.requester_id, authUser.id]);
  broadcast(authUser.id, 'friendship_update', {});
  sendJson(response, 200, { success: true }, origin);
}

async function handleCancelFriendRequest(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  await query("DELETE FROM friendships WHERE requester_id = $1 AND addressee_id = $2 AND status = 'pending'", [authUser.id, body.addressee_id]);
  sendJson(response, 200, { success: true }, origin);
}

async function handleRemoveFriend(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  await query("DELETE FROM friendships WHERE ((requester_id = $1 AND addressee_id = $2) OR (requester_id = $2 AND addressee_id = $1)) AND status = 'accepted'", [authUser.id, body.user_id]);
  broadcast(authUser.id, 'friendship_update', {});
  sendJson(response, 200, { success: true }, origin);
}

async function handleListFriends(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const accepted = (await query("SELECT requester_id, addressee_id FROM friendships WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1)", [authUser.id])).rows;
  const friendIds = accepted.map((f) => f.requester_id === authUser.id ? f.addressee_id : f.requester_id);
  const friends = friendIds.length > 0 ? (await query(`SELECT * FROM users WHERE id = ANY($1)`, [friendIds])).rows.map(formatProfile) : [];
  const received = (await query("SELECT f.*, u.display_name, u.avatar_url, u.cover_url, u.bio, u.phone, u.account_type, u.is_active, u.is_admin, u.last_seen, u.created_at FROM friendships f JOIN users u ON f.requester_id = u.id WHERE f.addressee_id = $1 AND f.status = 'pending'", [authUser.id])).rows;
  const sent = (await query("SELECT f.*, u.display_name, u.avatar_url, u.cover_url, u.bio, u.phone, u.account_type, u.is_active, u.is_admin, u.last_seen, u.created_at FROM friendships f JOIN users u ON f.addressee_id = u.id WHERE f.requester_id = $1 AND f.status = 'pending'", [authUser.id])).rows;
  sendJson(response, 200, {
    friends,
    pendingReceived: received.map((r) => ({ id: r.id, requester_id: r.requester_id, addressee_id: r.addressee_id, status: r.status, created_at: r.created_at?.toISOString?.() ?? r.created_at, updated_at: r.updated_at?.toISOString?.() ?? r.updated_at, requester: { id: r.requester_id, display_name: r.display_name, avatar_url: r.avatar_url, cover_url: r.cover_url, bio: r.bio, phone: r.phone, account_type: r.account_type, is_active: r.is_active, is_admin: r.is_admin, last_seen: r.last_seen?.toISOString?.() ?? r.last_seen, created_at: r.created_at?.toISOString?.() ?? r.created_at } })),
    pendingSent: sent.map((r) => ({ id: r.id, requester_id: r.requester_id, addressee_id: r.addressee_id, status: r.status, created_at: r.created_at?.toISOString?.() ?? r.created_at, updated_at: r.updated_at?.toISOString?.() ?? r.updated_at, addressee: { id: r.addressee_id, display_name: r.display_name, avatar_url: r.avatar_url, cover_url: r.cover_url, bio: r.bio, phone: r.phone, account_type: r.account_type, is_active: r.is_active, is_admin: r.is_admin, last_seen: r.last_seen?.toISOString?.() ?? r.last_seen, created_at: r.created_at?.toISOString?.() ?? r.created_at } })),
  }, origin);
}

// --- Productos ---
async function handleGetProducts(request, response, origin) {
  const url = new URL(request.url, 'http://localhost');
  const userId = url.searchParams.get('user_id');
  const marketplace = url.searchParams.get('marketplace') === 'true';

  if (marketplace) {
    const rows = (await query(
      `SELECT p.*, u.display_name AS seller_name, u.avatar_url AS seller_avatar, u.is_verified_merchant
       FROM products p JOIN users u ON p.user_id = u.id
       WHERE u.is_verified_merchant = true AND u.account_type = 'adult'
       ORDER BY p.created_at DESC LIMIT 50`
    )).rows;
    const result = [];
    for (const p of rows) {
      const likeCount = (await query('SELECT COUNT(*)::int AS cnt FROM product_likes WHERE product_id = $1', [p.id])).rows[0]?.cnt ?? 0;
      result.push({
        id: p.id, user_id: p.user_id, title: p.title, price: Number(p.price),
        description: p.description, image_url: p.image_url,
        created_at: p.created_at?.toISOString?.() ?? p.created_at,
        like_count: likeCount,
        seller: { id: p.user_id, display_name: p.seller_name, avatar_url: p.seller_avatar, is_verified_merchant: Boolean(p.is_verified_merchant) },
      });
    }
    sendJson(response, 200, { products: result }, origin);
    return;
  }

  if (!userId) { sendJson(response, 400, { error: 'Falta el identificador del usuario' }, origin); return; }
  const products = (await query('SELECT * FROM products WHERE user_id = $1 ORDER BY created_at DESC', [userId])).rows;
  const result = [];
  for (const p of products) {
    const likes = (await query('SELECT * FROM product_likes WHERE product_id = $1', [p.id])).rows;
    const comments = (await query('SELECT pc.*, u.display_name, u.avatar_url, u.cover_url, u.bio, u.phone, u.account_type, u.is_active, u.is_admin, u.last_seen, u.created_at FROM product_comments pc JOIN users u ON pc.user_id = u.id WHERE pc.product_id = $1 ORDER BY pc.created_at ASC', [p.id])).rows;
    result.push({ id: p.id, user_id: p.user_id, title: p.title, price: Number(p.price), description: p.description, image_url: p.image_url, created_at: p.created_at?.toISOString?.() ?? p.created_at, likes: likes.map((l) => ({ id: l.id, product_id: l.product_id, user_id: l.user_id, created_at: l.created_at?.toISOString?.() ?? l.created_at })), comments: comments.map((c) => ({ id: c.id, product_id: c.product_id, user_id: c.user_id, content: c.content, created_at: c.created_at?.toISOString?.() ?? c.created_at, profiles: { id: c.user_id, display_name: c.display_name, avatar_url: c.avatar_url, cover_url: c.cover_url, bio: c.bio, phone: c.phone, account_type: c.account_type, is_active: c.is_active, is_admin: c.is_admin, last_seen: c.last_seen?.toISOString?.() ?? c.last_seen, created_at: c.created_at?.toISOString?.() ?? c.created_at } })) });
  }
  sendJson(response, 200, { products: result }, origin);
}

async function handleCreateProduct(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const user = await queryOne('SELECT account_type FROM users WHERE id = $1', [authUser.id]);
  if (user.account_type === 'youth') { sendJson(response, 403, { error: 'Las Cuentas Juveniles no pueden publicar productos' }, origin); return; }
  const body = await parseJsonBody(request);
  const title = (body.title || '').trim();
  const price = parseFloat(body.price);
  if (!title || isNaN(price) || price < 0) { sendJson(response, 400, { error: 'Título y precio válidos son obligatorios' }, origin); return; }
  const id = crypto.randomUUID();
  await query('INSERT INTO products (id, user_id, title, price, description, image_url) VALUES ($1, $2, $3, $4, $5, $6)', [id, authUser.id, title, price, (body.description || '').trim(), body.image_url || '']);
  const product = await queryOne('SELECT * FROM products WHERE id = $1', [id]);
  sendJson(response, 201, { product: { ...formatPost(product), id: product.id, user_id: product.user_id, title: product.title, price: Number(product.price), description: product.description, image_url: product.image_url, created_at: product.created_at?.toISOString?.() ?? product.created_at } }, origin);
}

async function handleDeleteProduct(request, response, origin, params) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const product = await queryOne('SELECT * FROM products WHERE id = $1', [params.id]);
  if (!product) { sendJson(response, 404, { error: 'Producto no encontrado' }, origin); return; }
  if (product.user_id !== authUser.id) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  await query('DELETE FROM products WHERE id = $1', [params.id]);
  sendJson(response, 200, { success: true }, origin);
}

async function handleToggleProductLike(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const existing = await queryOne('SELECT * FROM product_likes WHERE product_id = $1 AND user_id = $2', [body.product_id, authUser.id]);
  if (existing) { await query('DELETE FROM product_likes WHERE product_id = $1 AND user_id = $2', [body.product_id, authUser.id]); sendJson(response, 200, { liked: false }, origin); }
  else { await query('INSERT INTO product_likes (id, product_id, user_id) VALUES ($1, $2, $3)', [crypto.randomUUID(), body.product_id, authUser.id]); sendJson(response, 200, { liked: true }, origin); }
}

async function handleCreateProductComment(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const content = (body.content || '').trim();
  if (!body.product_id || !content) { sendJson(response, 400, { error: 'Faltan campos' }, origin); return; }
  const id = crypto.randomUUID();
  await query('INSERT INTO product_comments (id, product_id, user_id, content) VALUES ($1, $2, $3, $4)', [id, body.product_id, authUser.id, content]);
  const comment = await queryOne('SELECT pc.*, u.display_name, u.avatar_url, u.cover_url, u.bio, u.phone, u.account_type, u.is_active, u.is_admin, u.last_seen, u.created_at FROM product_comments pc JOIN users u ON pc.user_id = u.id WHERE pc.id = $1', [id]);
  sendJson(response, 201, { comment: { id: comment.id, product_id: comment.product_id, user_id: comment.user_id, content: comment.content, created_at: comment.created_at?.toISOString?.() ?? comment.created_at, profiles: { id: comment.user_id, display_name: comment.display_name, avatar_url: comment.avatar_url, cover_url: comment.cover_url, bio: comment.bio, phone: comment.phone, account_type: comment.account_type, is_active: comment.is_active, is_admin: comment.is_admin, last_seen: comment.last_seen?.toISOString?.() ?? comment.last_seen, created_at: comment.created_at?.toISOString?.() ?? comment.created_at } } }, origin);
}

async function handleDeleteProductComment(request, response, origin, params) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const comment = await queryOne('SELECT * FROM product_comments WHERE id = $1', [params.id]);
  if (!comment) { sendJson(response, 404, { error: 'Comentario no encontrado' }, origin); return; }
  if (comment.user_id !== authUser.id) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  await query('DELETE FROM product_comments WHERE id = $1', [params.id]);
  sendJson(response, 200, { success: true }, origin);
}

// --- Conversaciones y mensajes ---
async function handleGetConversations(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const convos = (await query('SELECT * FROM conversations WHERE user1_id = $1 OR user2_id = $1 ORDER BY last_message_at DESC', [authUser.id])).rows;
  const result = [];
  for (const c of convos) {
    const otherId = c.user1_id === authUser.id ? c.user2_id : c.user1_id;
    const otherUser = await queryOne('SELECT * FROM users WHERE id = $1', [otherId]);
    const lastMsg = await queryOne('SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at DESC LIMIT 1', [c.id]);
    const unreadRes = await queryOne('SELECT count(*)::int AS cnt FROM messages WHERE conversation_id = $1 AND sender_id = $2 AND read = false', [c.id, otherId]);
    result.push({ ...c, created_at: c.created_at?.toISOString?.() ?? c.created_at, last_message_at: c.last_message_at?.toISOString?.() ?? c.last_message_at, other_user: formatProfile(otherUser), last_message: lastMsg ? { id: lastMsg.id, conversation_id: lastMsg.conversation_id, sender_id: lastMsg.sender_id, content: lastMsg.content, read: lastMsg.read, created_at: lastMsg.created_at?.toISOString?.() ?? lastMsg.created_at } : null, unread_count: unreadRes?.cnt || 0 });
  }
  sendJson(response, 200, { conversations: result }, origin);
}

async function handleGetMessages(request, response, origin, params) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const conv = await queryOne('SELECT * FROM conversations WHERE id = $1', [params.id]);
  if (!conv || (conv.user1_id !== authUser.id && conv.user2_id !== authUser.id)) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  const messages = (await query('SELECT * FROM messages WHERE conversation_id = $1 ORDER BY created_at ASC', [params.id])).rows;
  sendJson(response, 200, { messages: messages.map((m) => ({ id: m.id, conversation_id: m.conversation_id, sender_id: m.sender_id, content: m.content, read: m.read, created_at: m.created_at?.toISOString?.() ?? m.created_at })) }, origin);
}

async function handleCreateConversation(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const otherUserId = body.other_user_id;
  const productId = body.product_id || null;
  if (!otherUserId) { sendJson(response, 400, { error: 'Falta el otro usuario de la conversación' }, origin); return; }

  if (productId) {
    const [me, other] = await Promise.all([
      queryOne('SELECT account_type FROM users WHERE id = $1', [authUser.id]),
      queryOne('SELECT account_type FROM users WHERE id = $1', [otherUserId]),
    ]);
    if (me?.account_type === 'youth' || other?.account_type === 'youth') { sendJson(response, 403, { error: 'Las Cuentas Juveniles no pueden participar en conversaciones comerciales' }, origin); return; }
  }

  const existing = await queryOne('SELECT * FROM conversations WHERE ((user1_id = $1 AND user2_id = $2) OR (user1_id = $2 AND user2_id = $1)) AND (product_id IS $3)', [authUser.id, otherUserId, productId]);
  if (existing) { sendJson(response, 200, { conversation: { ...existing, created_at: existing.created_at?.toISOString?.() ?? existing.created_at, last_message_at: existing.last_message_at?.toISOString?.() ?? existing.last_message_at } }, origin); return; }
  const id = crypto.randomUUID();
  await query('INSERT INTO conversations (id, user1_id, user2_id, product_id) VALUES ($1, $2, $3, $4)', [id, authUser.id, otherUserId, productId]);
  const conv = await queryOne('SELECT * FROM conversations WHERE id = $1', [id]);
  sendJson(response, 201, { conversation: { ...conv, created_at: conv.created_at?.toISOString?.() ?? conv.created_at, last_message_at: conv.last_message_at?.toISOString?.() ?? conv.last_message_at } }, origin);
}

async function handleSendMessage(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const content = (body.content || '').trim();
  if (!body.conversation_id || !content) { sendJson(response, 400, { error: 'Faltan campos' }, origin); return; }
  const conv = await queryOne('SELECT * FROM conversations WHERE id = $1', [body.conversation_id]);
  if (!conv || (conv.user1_id !== authUser.id && conv.user2_id !== authUser.id)) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  if (conv.product_id) {
    const me = await queryOne('SELECT account_type FROM users WHERE id = $1', [authUser.id]);
    if (me?.account_type === 'youth') { sendJson(response, 403, { error: 'Las Cuentas Juveniles no pueden enviar mensajes comerciales' }, origin); return; }
  }
  const id = crypto.randomUUID();
  await query('INSERT INTO messages (id, conversation_id, sender_id, content) VALUES ($1, $2, $3, $4)', [id, body.conversation_id, authUser.id, content]);
  await query('UPDATE conversations SET last_message_at = now() WHERE id = $1', [body.conversation_id]);
  const msg = await queryOne('SELECT * FROM messages WHERE id = $1', [id]);
  const otherId = conv.user1_id === authUser.id ? conv.user2_id : conv.user1_id;
  broadcast(otherId, 'message', { conversation_id: body.conversation_id });
  sendJson(response, 201, { message: { id: msg.id, conversation_id: msg.conversation_id, sender_id: msg.sender_id, content: msg.content, read: msg.read, created_at: msg.created_at?.toISOString?.() ?? msg.created_at } }, origin);
}

async function handleMarkMessagesRead(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  await query('UPDATE messages SET read = true WHERE conversation_id = $1 AND sender_id != $2 AND read = false', [body.conversation_id, authUser.id]);
  sendJson(response, 200, { success: true }, origin);
}

// --- Reportes ---
async function handleCreateReport(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  if (!body.post_id || !body.reason) { sendJson(response, 400, { error: 'Faltan campos' }, origin); return; }
  const existing = await queryOne('SELECT id FROM reports WHERE reporter_id = $1 AND post_id = $2', [authUser.id, body.post_id]);
  if (existing) { sendJson(response, 409, { error: 'Ya reportaste esta publicación' }, origin); return; }
  await query('INSERT INTO reports (id, reporter_id, post_id, reason) VALUES ($1, $2, $3, $4)', [crypto.randomUUID(), authUser.id, body.post_id, body.reason]);
  sendJson(response, 201, { success: true }, origin);
}

async function handleGetReports(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const user = await queryOne('SELECT is_admin FROM users WHERE id = $1', [authUser.id]);
  if (!user.is_admin) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  const status = new URL(request.url, 'http://localhost').searchParams.get('status');
  let rows;
  if (status === 'pending') rows = (await query("SELECT * FROM reports WHERE status = 'pending' ORDER BY created_at DESC")).rows;
  else if (status === 'reviewed') rows = (await query("SELECT * FROM reports WHERE status != 'pending' ORDER BY created_at DESC")).rows;
  else rows = (await query('SELECT * FROM reports ORDER BY created_at DESC')).rows;
  const result = [];
  for (const r of rows) {
    const reporter = await queryOne('SELECT * FROM users WHERE id = $1', [r.reporter_id]);
    const post = await queryOne('SELECT * FROM posts WHERE id = $1', [r.post_id]);
    let postWithRelations = null;
    if (post) {
      const author = await queryOne('SELECT * FROM users WHERE id = $1', [post.user_id]);
      postWithRelations = { ...formatPost(post), profiles: formatProfile(author) };
    }
    result.push({ id: r.id, reporter_id: r.reporter_id, post_id: r.post_id, reason: r.reason, status: r.status, created_at: r.created_at?.toISOString?.() ?? r.created_at, reporter: formatProfile(reporter), post: postWithRelations });
  }
  sendJson(response, 200, { reports: result }, origin);
}

async function handleUpdateReport(request, response, origin, params) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const user = await queryOne('SELECT is_admin FROM users WHERE id = $1', [authUser.id]);
  if (!user.is_admin) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  const body = await parseJsonBody(request);
  await query('UPDATE reports SET status = $1 WHERE id = $2', [body.status || 'reviewed', params.id]);
  sendJson(response, 200, { success: true }, origin);
}

// --- Búsqueda ---
async function handleSearch(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const q = new URL(request.url, 'http://localhost').searchParams.get('q') || '';
  if (!q.trim()) { sendJson(response, 200, { results: [] }, origin); return; }
  const rows = (await query('SELECT * FROM users WHERE display_name ILIKE $1 LIMIT 10', [`%${q}%`])).rows;
  sendJson(response, 200, { results: rows.map(formatProfile) }, origin);
}

// --- Contactos ---
async function handleGetContacts(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const rows = (await query('SELECT * FROM users ORDER BY is_active DESC, last_seen DESC LIMIT 20')).rows;
  sendJson(response, 200, { contacts: rows.map(formatProfile) }, origin);
}

// --- Verificación de comerciantes ---
async function handleApplyMerchant(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const user = await queryOne('SELECT account_type FROM users WHERE id = $1', [authUser.id]);
  if (user.account_type === 'youth') { sendJson(response, 403, { error: 'Las Cuentas Juveniles no pueden ser comerciantes verificados' }, origin); return; }
  const existing = await queryOne('SELECT * FROM merchant_accounts WHERE user_id = $1', [authUser.id]);
  if (existing && existing.status === 'approved') { sendJson(response, 409, { error: 'Ya eres un comerciante verificado' }, origin); return; }
  if (existing && existing.status === 'pending') { sendJson(response, 409, { error: 'Ya tienes una solicitud pendiente' }, origin); return; }
  const body = await parseJsonBody(request);
  const businessName = (body.business_name || '').trim();
  const businessEmail = (body.business_email || '').trim().toLowerCase();
  const phone = (body.phone || '').trim();
  const taxId = (body.tax_id || '').trim();
  if (!businessName || !businessEmail) { sendJson(response, 400, { error: 'Nombre del negocio y correo comercial son obligatorios' }, origin); return; }
  const id = crypto.randomUUID();
  if (existing) {
    await query(
      'UPDATE merchant_accounts SET business_name=$1, business_email=$2, phone=$3, tax_id=$4, status=$5, submitted_at=now(), reviewed_at=NULL, reviewed_by=NULL, rejection_reason=$6 WHERE user_id=$7',
      [businessName, businessEmail, phone, taxId, 'pending', '', authUser.id],
    );
  } else {
    await query(
      'INSERT INTO merchant_accounts (id, user_id, business_name, business_email, phone, tax_id, status) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [id, authUser.id, businessName, businessEmail, phone, taxId, 'pending'],
    );
  }
  const account = await queryOne('SELECT * FROM merchant_accounts WHERE user_id = $1', [authUser.id]);
  sendJson(response, 201, { account: formatMerchantAccount(account) }, origin);
}

function formatMerchantAccount(row) {
  if (!row) return null;
  return {
    id: row.id, user_id: row.user_id, business_name: row.business_name,
    business_email: row.business_email, phone: row.phone, tax_id: row.tax_id,
    status: row.status, submitted_at: row.submitted_at?.toISOString?.() ?? row.submitted_at,
    reviewed_at: row.reviewed_at?.toISOString?.() ?? row.reviewed_at ?? null,
    reviewed_by: row.reviewed_by ?? null, rejection_reason: row.rejection_reason,
  };
}

async function handleGetMyMerchantAccount(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const account = await queryOne('SELECT * FROM merchant_accounts WHERE user_id = $1', [authUser.id]);
  sendJson(response, 200, { account: account ? formatMerchantAccount(account) : null }, origin);
}

async function handleListMerchantApplications(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const user = await queryOne('SELECT is_admin FROM users WHERE id = $1', [authUser.id]);
  if (!user.is_admin) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  const status = new URL(request.url, 'http://localhost').searchParams.get('status');
  let rows;
  if (status) rows = (await query('SELECT m.*, u.display_name AS user_name, u.avatar_url AS user_avatar, u.email AS user_email FROM merchant_accounts m JOIN users u ON m.user_id = u.id WHERE m.status = $1 ORDER BY m.submitted_at DESC', [status])).rows;
  else rows = (await query('SELECT m.*, u.display_name AS user_name, u.avatar_url AS user_avatar, u.email AS user_email FROM merchant_accounts m JOIN users u ON m.user_id = u.id ORDER BY m.submitted_at DESC')).rows;
  sendJson(response, 200, { applications: rows.map((r) => ({ ...formatMerchantAccount(r), user: { id: r.user_id, display_name: r.user_name, avatar_url: r.user_avatar, email: r.user_email } })) }, origin);
}

async function handleReviewMerchant(request, response, origin, params) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const user = await queryOne('SELECT is_admin FROM users WHERE id = $1', [authUser.id]);
  if (!user.is_admin) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  const body = await parseJsonBody(request);
  const decision = body.decision === 'approve' ? 'approved' : body.decision === 'reject' ? 'rejected' : body.decision === 'suspend' ? 'suspended' : null;
  if (!decision) { sendJson(response, 400, { error: 'Decisión inválida' }, origin); return; }
  const account = await queryOne('SELECT * FROM merchant_accounts WHERE id = $1', [params.id]);
  if (!account) { sendJson(response, 404, { error: 'Solicitud no encontrada' }, origin); return; }
  await query('UPDATE merchant_accounts SET status=$1, reviewed_at=now(), reviewed_by=$2, rejection_reason=$3 WHERE id=$4', [decision, authUser.id, (body.reason || '').trim(), params.id]);
  if (decision === 'approved') {
    await query('UPDATE users SET is_verified_merchant=true, verified_at=now() WHERE id=$1', [account.user_id]);
  } else if (decision === 'suspended' || decision === 'rejected') {
    await query('UPDATE users SET is_verified_merchant=false, verified_at=NULL WHERE id=$1', [account.user_id]);
  }
  broadcast(account.user_id, 'merchant_update', { status: decision });
  const updated = await queryOne('SELECT * FROM merchant_accounts WHERE id = $1', [params.id]);
  sendJson(response, 200, { account: formatMerchantAccount(updated) }, origin);
}

// --- Pedidos y pagos protegidos ---
function formatOrder(row) {
  if (!row) return null;
  return {
    id: row.id, buyer_id: row.buyer_id, seller_id: row.seller_id,
    product_id: row.product_id, amount: Number(row.amount),
    status: row.status, payment_method: row.payment_method, card_last4: row.card_last4,
    shipping_address: row.shipping_address, tracking_number: row.tracking_number ?? null,
    escrow_release_at: row.escrow_release_at?.toISOString?.() ?? row.escrow_release_at ?? null,
    created_at: row.created_at?.toISOString?.() ?? row.created_at,
    updated_at: row.updated_at?.toISOString?.() ?? row.updated_at,
  };
}

function formatOrderEvent(row) {
  if (!row) return null;
  return {
    id: row.id, order_id: row.order_id, actor_id: row.actor_id ?? null,
    event: row.event, detail: row.detail,
    created_at: row.created_at?.toISOString?.() ?? row.created_at,
  };
}

async function createOrderEvent(orderId, actorId, event, detail) {
  await query('INSERT INTO order_events (id, order_id, actor_id, event, detail) VALUES ($1,$2,$3,$4,$5)', [crypto.randomUUID(), orderId, actorId, event, detail]);
}

async function handleCreateOrder(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const productId = body.product_id;
  const paymentMethod = ['virtual_card', 'bank_transfer', 'wallet'].includes(body.payment_method) ? body.payment_method : 'virtual_card';
  const cardLast4 = (body.card_last4 || '').replace(/\D/g, '').slice(-4);
  const shippingAddress = (body.shipping_address || '').trim();
  if (!productId) { sendJson(response, 400, { error: 'product_id es obligatorio' }, origin); return; }
  if (paymentMethod === 'virtual_card' && cardLast4.length !== 4) { sendJson(response, 400, { error: 'Se requieren los últimos 4 dígitos de la tarjeta' }, origin); return; }
  if (!shippingAddress) { sendJson(response, 400, { error: 'La dirección de envío es obligatoria' }, origin); return; }
  const product = await queryOne('SELECT * FROM products WHERE id = $1', [productId]);
  if (!product) { sendJson(response, 404, { error: 'Producto no encontrado' }, origin); return; }
  if (product.user_id === authUser.id) { sendJson(response, 400, { error: 'No puedes comprar tu propio producto' }, origin); return; }
  const seller = await queryOne('SELECT account_type, is_verified_merchant FROM users WHERE id = $1', [product.user_id]);
  if (seller.account_type === 'youth') { sendJson(response, 403, { error: 'El vendedor no está autorizado para vender' }, origin); return; }
  const buyer = await queryOne('SELECT account_type FROM users WHERE id = $1', [authUser.id]);
  if (buyer.account_type === 'youth') { sendJson(response, 403, { error: 'Las Cuentas Juveniles no pueden realizar compras' }, origin); return; }
  const amount = parseFloat(product.price);
  const id = crypto.randomUUID();
  const escrowReleaseAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  await query(
    'INSERT INTO orders (id, buyer_id, seller_id, product_id, amount, status, payment_method, card_last4, shipping_address, escrow_release_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [id, authUser.id, product.user_id, productId, amount, 'escrow_held', paymentMethod, cardLast4, shippingAddress, escrowReleaseAt],
  );
  await createOrderEvent(id, authUser.id, 'order_created', `Pedido creado con protección de fondos. Pago retenido en depósito de garantía hasta confirmar recepción.`);
  await createOrderEvent(id, authUser.id, 'payment_held', `Pago de ${amount.toFixed(2)} MXN retenido en escrow.`);
  broadcast(product.user_id, 'order_update', { order_id: id });
  await query('INSERT INTO notifications (id, user_id, actor_id, post_id, type) VALUES ($1, $2, $3, $4, $5)', [crypto.randomUUID(), product.user_id, authUser.id, null, 'purchase']);
  broadcast(product.user_id, 'notification', {});
  const order = await queryOne('SELECT * FROM orders WHERE id = $1', [id]);
  sendJson(response, 201, { order: formatOrder(order) }, origin);
}

async function handleGetOrders(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const role = new URL(request.url, 'http://localhost').searchParams.get('role') || 'all';
  let rows;
  if (role === 'buyer') rows = (await query('SELECT * FROM orders WHERE buyer_id = $1 ORDER BY created_at DESC', [authUser.id])).rows;
  else if (role === 'seller') rows = (await query('SELECT * FROM orders WHERE seller_id = $1 ORDER BY created_at DESC', [authUser.id])).rows;
  else rows = (await query('SELECT * FROM orders WHERE buyer_id = $1 OR seller_id = $1 ORDER BY created_at DESC', [authUser.id])).rows;
  const orders = [];
  for (const o of rows) {
    const product = o.product_id ? await queryOne('SELECT id, title, price, image_url FROM products WHERE id = $1', [o.product_id]) : null;
    const buyer = await queryOne('SELECT id, display_name, avatar_url FROM users WHERE id = $1', [o.buyer_id]);
    const seller = await queryOne('SELECT id, display_name, avatar_url, is_verified_merchant FROM users WHERE id = $1', [o.seller_id]);
    const events = (await query('SELECT * FROM order_events WHERE order_id = $1 ORDER BY created_at ASC', [o.id])).rows;
    orders.push({
      ...formatOrder(o),
      product: product ? { id: product.id, title: product.title, price: Number(product.price), image_url: product.image_url } : null,
      buyer: buyer ? { id: buyer.id, display_name: buyer.display_name, avatar_url: buyer.avatar_url } : null,
      seller: seller ? { id: seller.id, display_name: seller.display_name, avatar_url: seller.avatar_url, is_verified_merchant: Boolean(seller.is_verified_merchant) } : null,
      events: events.map(formatOrderEvent),
    });
  }
  sendJson(response, 200, { orders }, origin);
}

async function handleGetOrder(request, response, origin, params) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const order = await queryOne('SELECT * FROM orders WHERE id = $1', [params.id]);
  if (!order) { sendJson(response, 404, { error: 'Pedido no encontrado' }, origin); return; }
  if (order.buyer_id !== authUser.id && order.seller_id !== authUser.id) {
    const adminUser = await queryOne('SELECT is_admin FROM users WHERE id = $1', [authUser.id]);
    if (!adminUser.is_admin) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  }
  const product = order.product_id ? await queryOne('SELECT id, title, price, image_url FROM products WHERE id = $1', [order.product_id]) : null;
  const buyer = await queryOne('SELECT id, display_name, avatar_url FROM users WHERE id = $1', [order.buyer_id]);
  const seller = await queryOne('SELECT id, display_name, avatar_url, is_verified_merchant FROM users WHERE id = $1', [order.seller_id]);
  const events = (await query('SELECT * FROM order_events WHERE order_id = $1 ORDER BY created_at ASC', [order.id])).rows;
  sendJson(response, 200, {
    order: {
      ...formatOrder(order),
      product: product ? { id: product.id, title: product.title, price: Number(product.price), image_url: product.image_url } : null,
      buyer: buyer ? { id: buyer.id, display_name: buyer.display_name, avatar_url: buyer.avatar_url } : null,
      seller: seller ? { id: seller.id, display_name: seller.display_name, avatar_url: seller.avatar_url, is_verified_merchant: Boolean(seller.is_verified_merchant) } : null,
      events: events.map(formatOrderEvent),
    },
  }, origin);
}

async function handleUpdateOrderStatus(request, response, origin, params) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const body = await parseJsonBody(request);
  const order = await queryOne('SELECT * FROM orders WHERE id = $1', [params.id]);
  if (!order) { sendJson(response, 404, { error: 'Pedido no encontrado' }, origin); return; }
  const isBuyer = order.buyer_id === authUser.id;
  const isSeller = order.seller_id === authUser.id;
  if (!isBuyer && !isSeller) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  const action = body.action;
  const now = new Date();
  let newStatus = order.status;
  let detail = '';
  if (action === 'ship' && isSeller && order.status === 'escrow_held') {
    newStatus = 'shipped';
    detail = body.tracking_number ? `Envío realizado. Número de seguimiento: ${body.tracking_number}` : 'Envío realizado.';
    if (body.tracking_number) await query('UPDATE orders SET tracking_number=$1 WHERE id=$2', [body.tracking_number.trim(), order.id]);
  } else if (action === 'confirm_delivery' && isBuyer && (order.status === 'shipped' || order.status === 'escrow_held')) {
    newStatus = 'delivered';
    detail = 'Entrega confirmada por el comprador. Iniciando liberación de fondos del escrow.';
  } else if (action === 'release_funds' && isBuyer && order.status === 'delivered') {
    newStatus = 'completed';
    detail = 'Fondos liberados al vendedor. Transacción completada con protección.';
  } else if (action === 'auto_release' && (order.status === 'delivered') && (order.escrow_release_at && new Date(order.escrow_release_at) <= now)) {
    newStatus = 'completed';
    detail = 'Fondos liberados automáticamente (periodo de escrow finalizado).';
  } else if (action === 'dispute' && (isBuyer || isSeller) && ['escrow_held', 'shipped', 'delivered'].includes(order.status)) {
    newStatus = 'disputed';
    detail = (body.reason || '').trim() || 'Disputa abierta. El equipo revisará el caso.';
  } else if (action === 'cancel' && isBuyer && order.status === 'escrow_held') {
    newStatus = 'cancelled';
    detail = 'Pedido cancelado por el comprador. Reembolso procesado.';
  } else if (action === 'refund' && isSeller && order.status === 'disputed') {
    newStatus = 'refunded';
    detail = 'Reembolso emitido por el vendedor. Fondos devueltos al comprador.';
  } else {
    sendJson(response, 400, { error: 'Acción no válida para el estado actual del pedido' }, origin); return;
  }
  await query('UPDATE orders SET status=$1, updated_at=now() WHERE id=$2', [newStatus, order.id]);
  await createOrderEvent(order.id, authUser.id, `status_${newStatus}`, detail);
  broadcast(order.buyer_id, 'order_update', { order_id: order.id });
  broadcast(order.seller_id, 'order_update', { order_id: order.id });
  const updated = await queryOne('SELECT * FROM orders WHERE id = $1', [order.id]);
  sendJson(response, 200, { order: formatOrder(updated) }, origin);
}

// --- Videos ---
const MAX_SHORT_VIDEO_SIZE = 150 * 1024 * 1024; // 150 MB (Reels)
const MAX_LONG_VIDEO_SIZE = 5 * 1024 * 1024 * 1024; // 5 GB (Videos largos)
const UPLOAD_TIMEOUT_MS = 2 * 60 * 60 * 1000; // 2 h: una subida de 5 GB con conexión lenta puede tardar horas
const VIDEO_MIME_TYPES = ['video/mp4', 'video/webm', 'video/ogg', 'video/quicktime'];

// Escribe el cuerpo multipart directamente en el disco para que los videos de varios GB nunca se carguen en memoria.
function parseMultipart(request) {
  return new Promise((resolve, reject) => {
    const contentType = request.headers['content-type'] || '';
    if (!contentType.includes('multipart/form-data')) { reject(new Error('Not multipart')); return; }
    const boundaryMatch = contentType.match(/boundary=(?:"([^"]+)"|([^;\s]+))/);
    if (!boundaryMatch) { reject(new Error('No boundary')); return; }
    const boundary = Buffer.from('--' + (boundaryMatch[1] || boundaryMatch[2]));

    const fields = {};
    const files = [];
    let current = null;
    let buf = Buffer.alloc(0);
    let state = 'preamble';
    let total = 0;
    let finished = false;

    const fail = (err) => {
      if (finished) return;
      finished = true;
      for (const f of files) { try { f.ws?.end(); unlinkSync(f.path); } catch {} }
      request.destroy();
      reject(err);
    };

    const appendData = (chunk) => {
      if (current?.path) { current.ws.write(chunk); current.size += chunk.length; }
      else if (current) { current.chunks.push(chunk); current.size += chunk.length; }
    };

    const startPart = (headerStr) => {
      const nameMatch = headerStr.match(/name="([^"]+)"/);
      const mime = headerStr.match(/Content-Type: ([^\r\n]+)/i)?.[1]?.trim() || 'application/octet-stream';
      if (/\bfilename="/.test(headerStr)) {
        const filename = headerStr.match(/filename="([^"]*)"/)?.[1] || 'video';
        const partPath = join(uploadsDir, `${crypto.randomUUID()}.part`);
        current = { field: nameMatch?.[1], filename, mime, path: partPath, ws: createWriteStream(partPath), size: 0 };
        files.push(current);
      } else {
        current = { field: nameMatch?.[1], chunks: [], size: 0 };
      }
    };

    const endPart = () => {
      if (!current) return;
      if (current.path) current.ws.end();
      else fields[current.field] = Buffer.concat(current.chunks).toString('utf-8');
      current = null;
    };

    request.on('data', (chunk) => {
      if (finished) return;
      total += chunk.length;
      if (total > MAX_LONG_VIDEO_SIZE + 1024 * 1024) { fail(new Error('Video too large')); return; }
      buf = buf.length ? Buffer.concat([buf, chunk]) : chunk;

      let scanning = true;
      while (scanning) {
        if (state === 'headers') {
          const headerEnd = buf.indexOf('\r\n\r\n');
          if (headerEnd === -1) { if (buf.length > 64 * 1024) fail(new Error('Headers too large')); scanning = false; break; }
          const headerStr = buf.slice(0, headerEnd).toString('utf-8');
          buf = buf.slice(headerEnd + 4);
          startPart(headerStr);
          state = 'data';
        }
        const idx = buf.indexOf(boundary);
        if (idx === -1) {
          const safe = Math.max(0, buf.length - boundary.length - 4);
          if (state === 'data' && safe > 0) {
            appendData(buf.slice(0, safe));
            buf = buf.slice(safe);
          }
          scanning = false; break;
        }
        let dataEnd = idx;
        if (dataEnd >= 2 && buf[dataEnd - 2] === 0x0d && buf[dataEnd - 1] === 0x0a) dataEnd -= 2;
        if (state === 'data') appendData(buf.slice(0, dataEnd));
        endPart();
        buf = buf.slice(idx + boundary.length);
        if (buf[0] === 0x2d && buf[1] === 0x2d) {
          finished = true;
          resolve({ fields, files });
          return;
        }
        if (buf[0] === 0x0d && buf[1] === 0x0a) buf = buf.slice(2);
        state = 'headers';
      }
    });

    request.on('end', () => { if (!finished) fail(new Error('Incomplete upload')); });
    request.on('error', (err) => fail(err));
  });
}

async function handleUploadVideo(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }

  let parsed;
  try { parsed = await parseMultipart(request); }
  catch (e) {
    if (response.headersSent) return;
    if (e.message === 'Video too large') { sendJson(response, 413, { error: 'El video es demasiado grande. Los videos largos pueden pesar hasta 5 GB.' }, origin); return; }
    sendJson(response, 400, { error: 'Error al procesar el archivo' }, origin);
    return;
  }

  const file = parsed.files.find((f) => f.field === 'video');
  if (!file) { sendJson(response, 400, { error: 'No se encontró el archivo de video' }, origin); return; }

  const cleanup = () => { try { unlinkSync(file.path); } catch {} };
  const category = parsed.fields['category'] === 'long' ? 'long' : 'short';
  const title = (parsed.fields['title'] || '').trim();
  const description = (parsed.fields['description'] || '').trim();
  const durationSeconds = parseInt(parsed.fields['duration_seconds'] || '0', 10);
  const postId = (parsed.fields['post_id'] || '').trim() || null;
  const productId = (parsed.fields['product_id'] || '').trim() || null;

  if (!VIDEO_MIME_TYPES.includes(file.mime)) {
    cleanup();
    sendJson(response, 400, { error: 'Formato no soportado. Usa MP4, WebM, OGG o MOV.' }, origin); return;
  }

  const maxSize = category === 'short' ? MAX_SHORT_VIDEO_SIZE : MAX_LONG_VIDEO_SIZE;
  if (file.size > maxSize) {
    cleanup();
    const label = category === 'short' ? '150 MB' : '5 GB';
    sendJson(response, 413, { error: `El video no puede pesar más de ${label}` }, origin); return;
  }

  const maxDuration = category === 'short' ? 180 : 480;
  if (durationSeconds <= 0) { cleanup(); sendJson(response, 400, { error: 'No se pudo determinar la duración del video' }, origin); return; }
  if (durationSeconds > maxDuration) {
    cleanup();
    const mins = Math.floor(maxDuration / 60);
    sendJson(response, 400, { error: `Los videos ${category === 'short' ? 'cortos' : 'largos'} no pueden durar más de ${mins} minutos` }, origin); return;
  }

  const videoId = crypto.randomUUID();
  const ext = file.filename.match(/\.(\w+)$/)?.[1] || (file.mime === 'video/webm' ? 'webm' : 'mp4');
  const fileName = `${videoId}.${ext}`;
  const filePath = join(uploadsDir, fileName);

  try {
    renameSync(file.path, filePath);
  } catch (e) {
    cleanup();
    sendJson(response, 500, { error: 'Error al guardar el video' }, origin); return;
  }

  await query(
    'INSERT INTO videos (id, user_id, post_id, product_id, title, description, category, duration_seconds, file_path, file_size, mime_type) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
    [videoId, authUser.id, postId, productId, title, description, category, durationSeconds, fileName, file.size, file.mime]
  );

  const video = await queryOne('SELECT * FROM videos WHERE id = $1', [videoId]);
  broadcastToAll('video_created', formatVideo(video));
  sendJson(response, 201, { video: formatVideo(video) }, origin);
}

async function handleListVideos(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const url = new URL(request.url, 'http://localhost');
  const category = url.searchParams.get('category');
  const userId = url.searchParams.get('user_id');

  let sql = 'SELECT v.*, u.display_name AS user_name, u.avatar_url AS user_avatar, u.is_verified_merchant FROM videos v JOIN users u ON v.user_id = u.id';
  const params = [];
  const conditions = [];
  if (category) { params.push(category); conditions.push(`v.category = ${params.length}`); }
  if (userId) { params.push(userId); conditions.push(`v.user_id = ${params.length}`); }
  if (conditions.length) sql += ' WHERE ' + conditions.join(' AND ');
  sql += ' ORDER BY v.created_at DESC LIMIT 50';

  const rows = (await query(sql, params)).rows;
  const videos = rows.map((r) => ({
    ...formatVideo(r),
    user: { id: r.user_id, display_name: r.user_name, avatar_url: r.user_avatar, is_verified_merchant: Boolean(r.is_verified_merchant) },
  }));
  sendJson(response, 200, { videos }, origin);
}

async function handleStreamVideo(request, response, origin, params) {
  const video = await queryOne('SELECT * FROM videos WHERE id = $1', [params.id]);
  if (!video) { sendJson(response, 404, { error: 'Video no encontrado' }, origin); return; }

  const filePath = join(uploadsDir, video.file_path);
  if (!existsSync(filePath)) { sendJson(response, 404, { error: 'Archivo no encontrado' }, origin); return; }

  const stat = statSync(filePath);
 const fileSize = stat.size;
  const range = request.headers.range;

  if (range) {
    const match = range.match(/bytes=(\d*)-(\d*)/);
    const start = match && match[1] ? parseInt(match[1], 10) : 0;
    const end = match && match[2] ? parseInt(match[2], 10) : fileSize - 1;
    const chunkSize = end - start + 1;
    const stream = createReadStream(filePath, { start, end });
    response.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': video.mime_type,
      'Cache-Control': 'public, max-age=3600',
    });
    stream.pipe(response);
  } else {
    response.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': video.mime_type,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=3600',
    });
    createReadStream(filePath).pipe(response);
  }

  query('UPDATE videos SET view_count = view_count + 1 WHERE id = $1', [video.id]).catch(() => {});
}

async function handleDeleteVideo(request, response, origin, params) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  const video = await queryOne('SELECT * FROM videos WHERE id = $1', [params.id]);
  if (!video) { sendJson(response, 404, { error: 'Video no encontrado' }, origin); return; }
  const user = await queryOne('SELECT is_admin FROM users WHERE id = $1', [authUser.id]);
  if (video.user_id !== authUser.id && !user.is_admin) { sendJson(response, 403, { error: 'No autorizado' }, origin); return; }
  const filePath = join(uploadsDir, video.file_path);
  try { if (existsSync(filePath)) unlinkSync(filePath); } catch {}
  await query('DELETE FROM videos WHERE id = $1', [params.id]);
  broadcastToAll('video_deleted', { id: params.id });
  sendJson(response, 200, { success: true }, origin);
}

// --- SSE (tiempo real) ---
async function handleSSE(request, response, origin) {
  const authUser = getAuthUser(request);
  if (!authUser) { sendJson(response, 401, { error: 'Debes iniciar sesión' }, origin); return; }
  response.writeHead(200, { ...corsHeaders(origin, response.isHttps), 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', 'Connection': 'keep-alive' });
  response.write(': connected\n\n');
  if (!sseClients.has(authUser.id)) sseClients.set(authUser.id, new Set());
  sseClients.get(authUser.id).add(response);
  request.on('close', () => { sseClients.get(authUser.id)?.delete(response); });
}

// --- Enrutador ---
const routes = [
  { method: 'POST',   path: '/api/auth/signup',           handler: handleSignup,                bucket: 'auth' },
  { method: 'POST',   path: '/api/auth/login',            handler: handleLogin,                 bucket: 'login' },
  { method: 'POST',   path: '/api/auth/reset',            handler: handleResetPassword,         bucket: 'auth' },
  { method: 'POST',   path: '/api/auth/verification/send', handler: handleVerificationSend,     bucket: 'auth' },
  { method: 'POST',   path: '/api/auth/verification/check', handler: handleVerificationCheck,   bucket: 'auth' },
  { method: 'POST',   path: '/api/auth/verification/id',  handler: handleVerificationById,      bucket: 'auth' },
  { method: 'POST',   path: '/api/auth/recovery/document', handler: handleRecoveryByDocument,   bucket: 'auth' },
  { method: 'GET',    path: '/api/auth/recovery/status',  handler: handleRecoveryStatus,        bucket: 'auth' },
  { method: 'GET',    path: '/api/auth/verify',           handler: handleAuthVerify,            bucket: 'login' },
  { method: 'GET',    path: '/api/me',                    handler: handleAuthVerify,            bucket: 'auth' },
  { method: 'GET',    path: '/api/profiles/:id',          handler: handleGetProfile,            bucket: 'read' },
  { method: 'PUT',    path: '/api/profile',               handler: handleUpdateProfile,         bucket: 'write' },
  { method: 'POST',   path: '/api/presence',              handler: handleUpdatePresence,        bucket: 'write' },
  { method: 'GET',    path: '/api/posts',                 handler: handleGetPosts,              bucket: 'read' },
  { method: 'POST',   path: '/api/posts',                 handler: handleCreatePost,            bucket: 'write' },
  { method: 'DELETE', path: '/api/posts/:id',             handler: handleDeletePost,            bucket: 'write' },
  { method: 'POST',   path: '/api/comments',              handler: handleCreateComment,         bucket: 'write' },
  { method: 'DELETE', path: '/api/comments/:id',          handler: handleDeleteComment,         bucket: 'write' },
  { method: 'POST',   path: '/api/likes',                 handler: handleToggleLike,            bucket: 'write' },
  { method: 'GET',    path: '/api/notifications',         handler: handleGetNotifications,      bucket: 'read' },
  { method: 'POST',   path: '/api/notifications/read',    handler: handleMarkNotificationsRead, bucket: 'write' },
  { method: 'POST',   path: '/api/friends/request',       handler: handleSendFriendRequest,     bucket: 'write' },
  { method: 'POST',   path: '/api/friends/accept',        handler: handleAcceptFriendRequest,   bucket: 'write' },
  { method: 'POST',   path: '/api/friends/decline',       handler: handleDeclineFriendRequest,  bucket: 'write' },
  { method: 'DELETE', path: '/api/friends/request',       handler: handleCancelFriendRequest,   bucket: 'write' },
  { method: 'DELETE', path: '/api/friends',               handler: handleRemoveFriend,          bucket: 'write' },
  { method: 'GET',    path: '/api/friends',               handler: handleListFriends,           bucket: 'read' },
  { method: 'GET',    path: '/api/products',              handler: handleGetProducts,           bucket: 'read' },
  { method: 'POST',   path: '/api/products',              handler: handleCreateProduct,         bucket: 'write' },
  { method: 'DELETE', path: '/api/products/:id',          handler: handleDeleteProduct,         bucket: 'write' },
  { method: 'POST',   path: '/api/product-likes',         handler: handleToggleProductLike,     bucket: 'write' },
  { method: 'POST',   path: '/api/product-comments',      handler: handleCreateProductComment,  bucket: 'write' },
  { method: 'DELETE', path: '/api/product-comments/:id',  handler: handleDeleteProductComment,  bucket: 'write' },
  { method: 'GET',    path: '/api/conversations',         handler: handleGetConversations,      bucket: 'read' },
  { method: 'POST',   path: '/api/conversations',         handler: handleCreateConversation,    bucket: 'write' },
  { method: 'GET',    path: '/api/conversations/:id/messages', handler: handleGetMessages,     bucket: 'read' },
  { method: 'POST',   path: '/api/messages',              handler: handleSendMessage,           bucket: 'write' },
  { method: 'POST',   path: '/api/messages/read',         handler: handleMarkMessagesRead,      bucket: 'write' },
  { method: 'POST',   path: '/api/reports',               handler: handleCreateReport,          bucket: 'write' },
  { method: 'GET',    path: '/api/reports',               handler: handleGetReports,            bucket: 'read' },
  { method: 'PUT',    path: '/api/reports/:id',           handler: handleUpdateReport,          bucket: 'write' },
  { method: 'GET',    path: '/api/search',                handler: handleSearch,                bucket: 'read' },
  { method: 'GET',    path: '/api/contacts',              handler: handleGetContacts,           bucket: 'read' },
  { method: 'GET',    path: '/api/realtime',              handler: handleSSE,                   bucket: 'read' },
  // Administración: listar y gestionar usuarios (suspender/bloquear)
  { method: 'GET',    path: '/api/admin/users',            handler: handleAdminListUsers,        bucket: 'read' },
  { method: 'PUT',    path: '/api/admin/users/:id/status', handler: handleAdminSetUserStatus,   bucket: 'write' },
  { method: 'PUT',    path: '/api/admin/users/:id/identity', handler: handleAdminReviewIdentity, bucket: 'write' },
  { method: 'GET',    path: '/api/admin/recovery',         handler: handleAdminListRecovery,     bucket: 'read' },
  { method: 'PUT',    path: '/api/admin/recovery/:id/review', handler: handleAdminReviewRecovery, bucket: 'write' },
  // Anuncios: contenido patrocinado, pendiente hasta que un administrador lo apruebe
  { method: 'POST',   path: '/api/ads',                    handler: handleCreateAd,              bucket: 'write' },
  { method: 'GET',    path: '/api/ads',                    handler: handleListApprovedAds,       bucket: 'read' },
  { method: 'GET',    path: '/api/ads/mine',               handler: handleListMyAds,             bucket: 'read' },
  { method: 'GET',    path: '/api/admin/ads',              handler: handleAdminListAds,          bucket: 'read' },
  { method: 'PUT',    path: '/api/admin/ads/:id/review',   handler: handleAdminReviewAd,         bucket: 'write' },
  // Donaciones voluntarias (mantenimiento del sitio; nunca obligatorias)
  { method: 'POST',   path: '/api/donations',              handler: handleCreateDonation,        bucket: 'write' },
  { method: 'GET',    path: '/api/donations/mine',         handler: handleListMyDonations,       bucket: 'read' },
  { method: 'GET',    path: '/api/admin/donations',        handler: handleAdminListDonations,    bucket: 'read' },
  // Series y documentales: el propietario publica libremente; las empresas tras donación voluntaria (pendiente de revisión)
  { method: 'POST',   path: '/api/series',                 handler: handleCreateSeries,          bucket: 'write' },
  { method: 'GET',    path: '/api/series',                 handler: handleListApprovedSeries,    bucket: 'read' },
  { method: 'GET',    path: '/api/series/mine',            handler: handleListMySeries,          bucket: 'read' },
  { method: 'POST',   path: '/api/series/:id/episodios',   handler: handleCreateEpisode,         bucket: 'write' },
  { method: 'DELETE', path: '/api/episodios/:id',          handler: handleDeleteEpisode,         bucket: 'write' },
  { method: 'GET',    path: '/api/admin/series',           handler: handleAdminListSeries,       bucket: 'read' },
  { method: 'PUT',    path: '/api/admin/series/:id/review',      handler: handleAdminReviewSeries,  bucket: 'write' },
  { method: 'PUT',    path: '/api/admin/episodios/:id/review',   handler: handleAdminReviewEpisode, bucket: 'write' },
  // Verificación de comerciantes
  { method: 'POST',   path: '/api/merchant/apply',        handler: handleApplyMerchant,         bucket: 'write' },
  { method: 'GET',    path: '/api/merchant/me',           handler: handleGetMyMerchantAccount,  bucket: 'read' },
  { method: 'GET',    path: '/api/merchant/applications', handler: handleListMerchantApplications, bucket: 'read' },
  { method: 'PUT',    path: '/api/merchant/:id/review',   handler: handleReviewMerchant,        bucket: 'write' },
  // Pedidos y pagos protegidos
  { method: 'POST',   path: '/api/orders',                handler: handleCreateOrder,           bucket: 'write' },
  { method: 'GET',    path: '/api/orders',                handler: handleGetOrders,             bucket: 'read' },
  { method: 'GET',    path: '/api/orders/:id',            handler: handleGetOrder,              bucket: 'read' },
  { method: 'PUT',    path: '/api/orders/:id/status',     handler: handleUpdateOrderStatus,     bucket: 'write' },
  // Videos
  { method: 'POST',   path: '/api/videos',                handler: handleUploadVideo,            bucket: 'write' },
  { method: 'GET',    path: '/api/videos',                handler: handleListVideos,             bucket: 'read' },
  { method: 'GET',    path: '/api/videos/:id/stream',     handler: handleStreamVideo,            bucket: 'read' },
  { method: 'DELETE', path: '/api/videos/:id',            handler: handleDeleteVideo,            bucket: 'write' },
];

function matchRoute(method, pathname) {
  for (const route of routes) {
    if (route.method !== method) continue;
    const parts = route.path.split('/');
    const pathParts = pathname.split('/');
    if (parts.length !== pathParts.length) continue;
    const params = {};
    let match = true;
    for (let i = 0; i < parts.length; i++) {
      if (parts[i].startsWith(':')) { params[parts[i].slice(1)] = decodeURIComponent(pathParts[i]); }
      else if (parts[i] !== pathParts[i]) { match = false; break; }
    }
    if (match) return { route, params };
  }
  return null;
}

const server = http.createServer(async (request, response) => {
  const origin = request.headers.origin || '';
  const ip = getClientIp(request);
  const isHttps = request.headers['x-forwarded-proto'] === 'https' || (request.socket && request.socket.encrypted === true);
  response.isHttps = Boolean(isHttps);

  const requestUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);

  // Captura metadatos de la petición para depurar errores 400 (usado por sendJson)
  response._req = request;
  response._reqMethod = request.method;
  response._reqUrl = request.url;
  response._hasAuth = Boolean(request.headers.authorization);
  response._contentType = request.headers['content-type'] || null;

  const isVideoUpload = requestUrl.pathname === '/api/videos' && request.method === 'POST';
  const isVideoStream = requestUrl.pathname.startsWith('/api/videos/') && requestUrl.pathname.endsWith('/stream');
  const timeout = isVideoUpload ? setTimeout(() => {
    if (!response.headersSent) sendJson(response, 504, { error: 'Tiempo de espera agotado en la subida' }, origin);
    request.destroy();
  }, UPLOAD_TIMEOUT_MS) : isVideoStream ? null : setTimeout(() => {
    if (!response.headersSent) sendJson(response, 504, { error: 'Tiempo de espera agotado' }, origin);
    request.destroy();
  }, REQUEST_TIMEOUT_MS);
  if (timeout) request.on('close', () => clearTimeout(timeout));

  if (request.method === 'OPTIONS') {
    response.writeHead(204, corsHeaders(origin, response.isHttps));
    response.end();
    return;
  }

  try {
    const matched = matchRoute(request.method, requestUrl.pathname);
    if (matched) {
      const globalLimit = rateLimit(ip, 'global');
      const routeLimit = rateLimit(ip, matched.route.bucket || 'read');
      const rl = !globalLimit.allowed ? globalLimit : routeLimit;
      response.rateLimit = rl;
      if (!rl.allowed) { sendJson(response, 429, { error: 'Demasiadas peticiones. Inténtalo más tarde.' }, origin); return; }

      await matched.route.handler(request, response, origin, matched.params);
      return;
    }

    if (request.method === 'GET') {
      serveStatic(request, response, origin, requestUrl);
      return;
    }

    sendJson(response, 404, { error: 'Ruta no encontrada' }, origin);
  } catch (error) {
    if (response.headersSent) return;
    if (error?.message === 'Body too large') { sendJson(response, 413, { error: 'El contenido es demasiado grande' }, origin); return; }
    if (error?.message === 'Invalid JSON') { sendJson(response, 400, { error: 'Petición no válida' }, origin); return; }
    console.error('Error en la petición del backend:', error);
    sendJson(response, 500, { error: 'Error interno del servidor' }, origin);
  }
});

// --- Servidor de archivos estáticos (producción: sirve el frontend compilado desde dist/) ---
const distDir = join(__dirname, '..', 'dist');
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.map': 'application/json',
};

function serveStatic(request, response, origin, requestUrl) {
  if (!existsSync(distDir)) {
    sendJson(response, 404, { error: 'Frontend no compilado. Ejecuta npm run build primero.' }, origin);
    return;
  }

  let pathname = requestUrl.pathname;
  if (pathname === '/') pathname = '/index.html';

  const filePath = normalize(join(distDir, pathname));
  if (!filePath.startsWith(distDir)) {
    sendJson(response, 403, { error: 'Prohibido' }, origin);
    return;
  }

  if (existsSync(filePath) && statSync(filePath).isFile()) {
    const mime = MIME_TYPES[extname(filePath)] || 'application/octet-stream';
    const data = readFileSync(filePath);
    response.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'public, max-age=3600' });
    response.end(data);
    return;
  }

  const indexPath = join(distDir, 'index.html');
  if (existsSync(indexPath)) {
    const data = readFileSync(indexPath);
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
    response.end(data);
    return;
  }

  sendJson(response, 404, { error: 'No encontrado' }, origin);
}

// Desactiva el tiempo de espera por defecto de Node (5 minutos) para que las subidas de varios GB no se corten;
// el temporizador UPLOAD_TIMEOUT_MS de arriba gestiona las subidas lentas.
server.requestTimeout = 0;

server.listen(port, () => {
  console.log(`FaceToFace server listening on port ${port}`);
});
