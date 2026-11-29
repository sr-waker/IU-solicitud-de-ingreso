/**
 * API: POST /api/register
 * Crea la primera cuenta administradora o una cuenta lectora desde una sesión admin.
 */
const { authenticate } = require('../lib/auth');
const { loadUsers, loadRuntimeUsers, saveStoredUsers, getUserRole, createUserRecord } = require('../lib/users');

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
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  } catch (e) {
    return res.status(400).json({ ok: false, error: 'Cuerpo inválido' });
  }

  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!username || !password) {
    return res.status(400).json({ ok: false, error: 'Faltan usuario o contraseña' });
  }
  if (password.length < 8) {
    return res.status(400).json({ ok: false, error: 'La contraseña debe tener al menos 8 caracteres.' });
  }

  const users = loadUsers();

  if (users[username]) {
    return res.status(409).json({ ok: false, error: 'El usuario ya existe' });
  }

  const hasAdmin = Object.values(users).some(user => getUserRole(user) === 'admin');
  let role = 'admin';
  if (hasAdmin) {
    const auth = authenticate(req);
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'Ingresá con la cuenta administradora para crear lectores.' });
    }
    if (auth.role !== 'admin') {
      return res.status(403).json({ ok: false, error: 'Solo la cuenta administradora puede crear lectores.' });
    }
    role = 'viewer';
  }

  const runtimeUsers = loadRuntimeUsers();
  if (runtimeUsers[username]) {
    return res.status(409).json({ ok: false, error: 'El usuario ya existe' });
  }
  runtimeUsers[username] = createUserRecord(password, role);

  try {
    saveStoredUsers(runtimeUsers);
  } catch (e) {
    console.error('No se pudo guardar la cuenta:', e);
    return res.status(500).json({ ok: false, error: 'No se pudo guardar la cuenta' });
  }

  return res.status(201).json({ ok: true, username, role });
};
