/**
 * API: POST /api/login
 * Verifica usuario y contraseña, devuelve token de sesión.
 * Acepta la cuenta administradora y las cuentas lectoras configuradas.
 *
 * NOTA: En Vercel, req.body no está parseado automáticamente.
 * Se lee el body desde el stream HTTP raw.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { loadUsers, getUserRole, verifyPassword } = require('../lib/users');

const DATA_DIR = path.join(__dirname, '..', 'data');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

function loadSessions() {
  if (process.env.OSCEARA_SESSIONS) {
    try { return JSON.parse(Buffer.from(process.env.OSCEARA_SESSIONS, 'base64').toString('utf-8')); }
    catch (e) { /* fallar al siguiente método */ }
  }

  // En Vercel, no podemos crear directorios. Usar tmpdir o memoria.
  const os = require('os');
  const DATA_DIR = os.tmpdir();
  const SESSIONS_FILE = path.join(DATA_DIR, 'osceara_sessions.json');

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

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk.toString('utf8'); });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

module.exports = async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    return res.status(200).json({ ok: true });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Metodo no permitido' });
  }

  try {
    const body = await readBody(req);
    let parsed;
    try {
      parsed = JSON.parse(body || '{}');
    } catch (e) {
      return res.status(400).send(JSON.stringify({ ok: false, error: 'Cuerpo invalido' }));
    }
    const username = typeof parsed.username === 'string' ? parsed.username.trim() : '';
    const password = typeof parsed.password === 'string' ? parsed.password : '';

    if (!username || !password) {
      return res.status(400).send(JSON.stringify({ ok: false, error: 'Faltan usuario o contraseña' }));
    }

    const loadedUsers = loadUsers();
    const loadedSessions = loadSessions();

    // Verificar usuario
    const user = loadedUsers[username];
    const role = getUserRole(user);
    if (!user || !role || !verifyPassword(user, password)) {
      return res.status(401).send(JSON.stringify({ ok: false, error: 'Usuario o contraseña incorrectos' }));
    }

    // Verificar sesión
    const token = generateToken();
    loadedSessions[token] = {
      userId: username,
      role,
      createdAt: new Date().toISOString(),
      lastActivity: new Date().toISOString(),
    };

    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(loadedSessions, null, 2));

    return res.status(200).send(JSON.stringify({
      ok: true,
      token: token,
      username: username,
      role,
      fecha: new Date().toISOString(),
    }));
  } catch (err) {
    console.error('Error en login:', err);
    return res.status(500).send(JSON.stringify({ ok: false, error: 'Error interno del servidor' }));
  }
};
