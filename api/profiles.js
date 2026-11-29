/**
 * API: GET /api/profiles
 * POST /api/profiles
 * CRUD de perfiles.
 * - GET: sin autenticación (solo lectura)
 * - POST: autenticación requerida (crear)
 * - PUT/DELETE: autenticación requerida (edición/borrado)
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const PROFILES_DIR = path.join(DATA_DIR, 'profiles');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(PROFILES_DIR)) {
  fs.mkdirSync(PROFILES_DIR, { recursive: true });
}

let sessions = {};
let users = {};

function loadSessions() {
  if (fs.existsSync(SESSIONS_FILE)) {
    try { sessions = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf-8')); } catch (e) { sessions = {}; }
  } else {
    sessions = {};
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
  }
  return sessions;
}

function loadUsers() {
  if (fs.existsSync(USERS_FILE)) {
    try { users = JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8')); } catch (e) { users = {}; }
  } else {
    users = {};
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
  }
  return users;
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function createToken(userId) {
  const token = generateToken();
  sessions[token] = {
    userId,
    createdAt: new Date().toISOString(),
    lastActivity: new Date().toISOString(),
  };
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
  return token;
}

function authenticate(req) {
  const authHeader = req.headers?.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) return null;

  const loadedSessions = loadSessions();
  const session = loadedSessions[token];

  if (!session) return null;

  // Actualizar última actividad
  session.lastActivity = new Date().toISOString();
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(loadedSessions, null, 2));

  return session;
}

function getProfileFile(id) {
  return path.join(PROFILES_DIR, `${id}.json`);
}

function readProfile(id) {
  const file = getProfileFile(id);
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf-8'));
}

function writeProfile(id, data) {
  const file = getProfileFile(id);
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  return data;
}

function deleteProfile(id) {
  const file = getProfileFile(id);
  if (fs.existsSync(file)) {
    fs.unlinkSync(file);
  }
}

module.exports = (req, res) => {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    return res.status(200).json({ ok: true });
  }

  const auth = authenticate(req);

  // ---- GET: listar o ver ----
  if (req.method === 'GET') {
    const query = new URLSearchParams(req.url.split('?')[1] || '');
    const id = query.get('id');

    if (id) {
      // Ver perfil específico (sin auth, lectura)
      const data = readProfile(id);
      if (!data) return res.status(404).json({ ok: false, error: 'Perfil no encontrado' });
      return res.status(200).json({ ok: true, data });
    }

    // Listar todos los perfiles
    const files = fs.readdirSync(PROFILES_DIR).filter(f => f.endsWith('.json'));
    const profiles = files.map(f => {
      const data = JSON.parse(fs.readFileSync(path.join(PROFILES_DIR, f), 'utf-8'));
      return { id: f.replace('.json', ''), ...data };
    });

    return res.status(200).json({ ok: true, profiles });
  }

  // ---- POST: crear ----
  if (req.method === 'POST') {
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'No autorizado. Ingresá sesión.' });
    }

    // Extraer la ficha creada por el cliente (no por el servidor)
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const { fichaNumber } = body;

    if (!fichaNumber) {
      return res.status(400).json({ ok: false, error: 'Falta el nro de ficha' });
    }

    // Verificar duplicado
    const existing = fs.readdirSync(PROFILES_DIR).filter(f => f.endsWith('.json'));
    if (existing.includes(`${fichaNumber}.json`)) {
      return res.status(409).json({ ok: false, error: 'Ya existe un perfil con este nro de ficha' });
    }

    const data = {
      id: fichaNumber,
      fichaNumber,
      fecha: new Date().toISOString(),
      creadoPor: auth.userId,
      ...body,
    };

    writeProfile(fichaNumber, data);
    return res.status(201).json({ ok: true, data });
  }

  // ---- PUT /api/profiles/[id] ----
  if (req.method === 'PUT') {
    const urlParts = req.url.split('/');
    const id = urlParts[urlParts.length - 1];
    if (!id) return res.status(400).json({ ok: false, error: 'Falta el id' });

    if (!auth) {
      return res.status(401).json({ ok: false, error: 'No autorizado' });
    }

    const existing = readProfile(id);
    if (!existing) return res.status(404).json({ ok: false, error: 'Perfil no encontrado' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const updated = {
      ...existing,
      ...body,
      modificadoPor: auth.userId,
      modificadoEn: new Date().toISOString(),
    };

    writeProfile(id, updated);
    return res.status(200).json({ ok: true, data: updated });
  }

  // ---- DELETE ----
  if (req.method === 'DELETE') {
    const urlParts = req.url.split('/');
    const id = urlParts[urlParts.length - 1];
    if (!id) return res.status(400).json({ ok: false, error: 'Falta el id' });

    if (!auth) {
      return res.status(401).json({ ok: false, error: 'No autorizado' });
    }

    deleteProfile(id);
    return res.status(200).json({ ok: true, message: 'Perfil eliminado' });
  }

  res.status(405).json({ ok: false, error: 'Método no permitido' });
};
