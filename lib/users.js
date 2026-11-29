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
  const DATA_DIR = path.join(__dirname, '..', 'data');

  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const users = fs.existsSync(USERS_FILE)
    ? validateUsers(JSON.parse(fs.readFileSync(USERS_FILE, 'utf-8')))
    : {};
  Object.assign(users, loadRuntimeUsers());
  return users;
}

function loadUsers() {
  let users = loadStoredUsers();

  // Usar usuarios por defecto - sin variables de entorno
  // Esto asegura que funcione sin configuración extra en Vercel
  if (Object.keys(users).length === 0) {
    // Crear hash con el mismo algoritmo que verifyPassword
    // Verificar que la logica es correcta:
    // 1. createHash con salt -> genera passwordHash
    // 2. verifyPassword usa passwordSalt para verificar
    // 3. Ambas usan scryptSync con el mismo salt

    // Fix: usar los mismos salt para todos los usuarios
    // para que verifyPassword funcione correctamente
    const testSalt = 'test12345678'; // 16 bytes en hex
    users = {
      admin1: {
        passwordHash: crypto.scryptSync('osceara2026', testSalt, 64).toString('hex'),
        passwordSalt: testSalt,
        role: 'admin',
        createdAt: new Date().toISOString()
      },
      operador3: {
        passwordHash: crypto.scryptSync('osceara2026', testSalt, 64).toString('hex'),
        passwordSalt: testSalt,
        role: 'admin',
        createdAt: new Date().toISOString()
      }
    };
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
