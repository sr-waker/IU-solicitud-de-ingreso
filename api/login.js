/**
 * API: POST /api/login
 * Verifica usuario y contraseña, devuelve token de sesión.
 * Solo acepta credenciales compartidas.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

// Múltiples estrategias de almacenamiento (en orden de prioridad):
// 1. Variable de entorno (Vercel env vars) - persistente
// 2. Archivo local - para desarrollo sin Vercel
function loadUsers() {
  // Primero intentar desde variable de entorno
  if (process.env.OSCEARA_USERS) {
    try { return JSON.parse(Buffer.from(process.env.OSCEARA_USERS, 'base64').toString('utf-8')); }
    catch (e) { /* fallar al siguiente método */ }
  }
  // Si no existe, crear un archivo local
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(USERS_FILE)) {
    try { return JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8')); }
    catch (e) { return {}; }
  }
  const users = {};
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
  return users;
}

function loadSessions() {
  if (process.env.OSCEARA_SESSIONS) {
    try { return JSON.parse(Buffer.from(process.env.OSCEARA_SESSIONS, 'base64').toString('utf-8')); }
    catch (e) { /* fallar al siguiente método */ }
  }
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(SESSIONS_FILE)) {
    try { return JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf-8')); }
    catch (e) { return {}; }
  }
  const sessions = {};
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
  return sessions;
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

module.exports = (req, res) => {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    return res.status(200).json({ ok: true });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Método no permitido' });
  }

  let body;
  try {
    body = JSON.parse(req.body || '{}');
  } catch (e) {
    return res.status(400).json({ ok: false, error: 'Cuerpo inválido' });
  }

  const { username, password } = body;

  if (!username || !password) {
    return res.status(400).json({ ok: false, error: 'Faltan usuario o contraseña' });
  }

  const loadedUsers = loadUsers();
  const loadedSessions = loadSessions();

  // Verificar usuario
  const user = loadedUsers[username];
  if (!user || user.password !== password) {
    return res.status(401).json({ ok: false, error: 'Usuario o contraseña incorrectos' });
  }

  // Verificar sesión activa
  const token = generateToken();
  loadedSessions[token] = {
    userId: username,
    createdAt: new Date().toISOString(),
    lastActivity: new Date().toISOString(),
  };

  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(loadedSessions, null, 2));

  return res.status(200).json({
    ok: true,
    token: token,
    username: username,
    fecha: new Date().toISOString(),
  });
};
