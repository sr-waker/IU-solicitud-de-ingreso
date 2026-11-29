/**
 * API: POST /api/register
 * Crea una nueva cuenta de usuario.
 * Solo se debe usar una vez para configurar la primera cuenta.
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

function loadUsers() {
  if (process.env.OSCEARA_USERS) {
    try { return JSON.parse(Buffer.from(process.env.OSCEARA_USERS, 'base64').toString('utf-8')); }
    catch (e) { /* fallar al siguiente método */ }
  }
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

  const users = loadUsers();

  if (users[username]) {
    return res.status(409).json({ ok: false, error: 'El usuario ya existe' });
  }

  users[username] = { password, createdAt: new Date().toISOString() };

  // Guardar en archivo local (siempre, para persistir)
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2));
  } catch (e) {
    return res.status(500).json({ ok: false, error: 'No se pudo guardar el usuario' });
  }

  return res.status(201).json({ ok: true, message: 'Usuario creado correctamente' });
};
