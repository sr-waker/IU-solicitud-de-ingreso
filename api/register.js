/**
 * API: POST /api/register
 * Crea la primera cuenta administradora o una cuenta lectora desde una sesión admin.
 *
 * NOTA: En Vercel, req.body no está parseado automáticamente.
 * Se lee el body desde el stream HTTP raw.
 */

const { authenticate } = require('../lib/auth');
const { loadUsers, loadRuntimeUsers, saveStoredUsers, getUserRole, createUserRecord } = require('../lib/users');

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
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
    if (password.length < 8) {
      return res.status(400).send(JSON.stringify({ ok: false, error: 'La contraseña debe tener al menos 8 caracteres.' }));
    }

    const users = loadUsers();

    if (users[username]) {
      return res.status(409).send(JSON.stringify({ ok: false, error: 'El usuario ya existe' }));
    }

    const hasAdmin = Object.values(users).some(user => getUserRole(user) === 'admin');
    let role = 'admin';
    if (hasAdmin) {
      const auth = authenticate(req);
      if (!auth) {
        return res.status(401).send(JSON.stringify({ ok: false, error: 'Ingresá con la cuenta administradora para crear lectores.' }));
      }
      if (auth.role !== 'admin') {
        return res.status(403).send(JSON.stringify({ ok: false, error: 'Solo la cuenta administradora puede crear lectores.' }));
      }
      role = 'viewer';
    }

    const runtimeUsers = loadRuntimeUsers();
    if (runtimeUsers[username]) {
      return res.status(409).send(JSON.stringify({ ok: false, error: 'El usuario ya existe' }));
    }
    runtimeUsers[username] = createUserRecord(password, role);

    try {
      saveStoredUsers(runtimeUsers);
    } catch (e) {
      console.error('No se pudo guardar la cuenta:', e);
      return res.status(500).send(JSON.stringify({ ok: false, error: 'No se pudo guardar la cuenta' }));
    }

    return res.status(201).send(JSON.stringify({ ok: true, username, role }));
  } catch (err) {
    console.error('Error en register:', err);
    return res.status(500).send(JSON.stringify({ ok: false, error: 'Error interno del servidor' }));
  }
};
