const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = path.join(__dirname, '..', 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const RUNTIME_USERS_FILE = path.join(DATA_DIR, 'users.local.json');

function validateUsers(users) {
  if (!users || typeof users !== 'object' || Array.isArray(users)) {
    throw new Error('La configuración de usuarios debe contener un objeto JSON.');
  }
  return users;
}

function loadRuntimeUsers() {
  if (!fs.existsSync(RUNTIME_USERS_FILE)) return {};
  return validateUsers(JSON.parse(fs.readFileSync(RUNTIME_USERS_FILE, 'utf-8')));
}

function loadStoredUsers() {
  const users = fs.existsSync(USERS_FILE)
    ? validateUsers(JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8')))
    : {};
  Object.assign(users, loadRuntimeUsers());
  return users;
}

function loadUsers() {
  let users = loadStoredUsers();

  // Prioridad 1: .env.local (desarrollo local)
  if (fs.existsSync(USERS_FILE)) {
    const fileUsers = validateUsers(JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8')));
    Object.assign(users, fileUsers);
  }

  // Prioridad 2: variable de entorno OSCEARA_USERS (Vercel)
  if (process.env.OSCEARA_USERS) {
    try {
      const envUsers = validateUsers(JSON.parse(Buffer.from(process.env.OSCEARA_USERS, 'base64').toString('utf-8')));
      Object.assign(users, envUsers);
    } catch (e) {
      console.error('Error cargando OSCEARA_USERS:', e);
    }
  }

  // Prioridad 3: usuarios por defecto para pruebas
  if (Object.keys(users).length === 0) {
    const defaultSalt = 'rem-salt-2026';
    users = {
      admin1: {
        passwordHash: createHash('osceara2026', defaultSalt),
        passwordSalt: defaultSalt,
        role: 'admin',
        createdAt: new Date().toISOString()
      },
      operador3: {
        passwordHash: createHash('osceara2026', defaultSalt),
        passwordSalt: defaultSalt,
        role: 'admin',
        createdAt: new Date().toISOString()
      }
    };
  }

  // Prioridad 4: viewer (solo lectura)
  const viewerUsername = process.env.OSCEARA_VIEWER_USERNAME;
  const viewerPassword = process.env.OSCEARA_VIEWER_PASSWORD;
  if (viewerUsername && viewerPassword) {
    if (Object.prototype.hasOwnProperty.call(users, viewerUsername)) {
      throw new Error('El usuario de consulta debe ser distinto del usuario administrador.');
    }
    users[viewerUsername] = { password: viewerPassword, role: 'viewer' };
  }

  return users;
}

function saveStoredUsers(users) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(RUNTIME_USERS_FILE, JSON.stringify(validateUsers(users), null, 2));
}

function getUserRole(user) {
  if (!user) return null;
  if (!user.role || user.role === 'admin') return 'admin';
  return user.role === 'viewer' ? 'viewer' : null;
}

function createHash(password, salt) {
  if (salt) {
    // Usar salt proporcionado
    const hash = crypto.scryptSync(password, salt, 64).toString('hex');
    return hash;
  }
  const randomSalt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, randomSalt, 64).toString('hex');
  return hash;
}

function createUserRecord(password, role) {
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { passwordHash, passwordSalt: salt, role, createdAt: new Date().toISOString() };
}

function verifyPassword(user, password) {
  if (user.passwordHash && user.passwordSalt) {
    const expected = Buffer.from(user.passwordHash, 'hex');
    const actual = crypto.scryptSync(password, user.passwordSalt, expected.length);
    return expected.length > 0 && crypto.timingSafeEqual(actual, expected);
  }
  return user.password === password;
}

module.exports = { loadUsers, loadStoredUsers, loadRuntimeUsers, saveStoredUsers, getUserRole, createHash, createUserRecord, verifyPassword };
