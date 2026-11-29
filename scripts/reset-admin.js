const fs = require('fs');
const path = require('path');
const readline = require('readline');
const { createUserRecord, getUserRole } = require('../lib/users');

const DATA_DIR = path.join(__dirname, '..', 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const RUNTIME_USERS_FILE = path.join(DATA_DIR, 'users.local.json');
const SESSIONS_FILE = path.join(DATA_DIR, 'sessions.json');

function hashExistingUser(user, role) {
  const record = user.passwordHash && user.passwordSalt
    ? { ...user, role }
    : { ...createUserRecord(user.password || '', role), createdAt: user.createdAt || new Date().toISOString() };
  delete record.password;
  return record;
}

function createReplacementAdmin(users, username, password) {
  if (!users || typeof users !== 'object' || Array.isArray(users)) {
    throw new Error('El archivo de usuarios no contiene un objeto válido.');
  }
  if (Object.prototype.hasOwnProperty.call(users, username)) {
    throw new Error('Ese usuario ya existe; elegí otro nombre para la nueva cuenta.');
  }

  const nextUsers = {};
  for (const [existingUsername, user] of Object.entries(users)) {
    const role = getUserRole(user) === 'admin' ? 'disabled' : user.role;
    nextUsers[existingUsername] = hashExistingUser(user, role);
  }
  nextUsers[username] = createUserRecord(password, 'admin');
  return nextUsers;
}

function writeJsonAtomically(filePath, data) {
  const temporaryPath = `${filePath}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
  fs.renameSync(temporaryPath, filePath);
}

function askLine(prompt) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise(resolve => rl.question(prompt, answer => {
    rl.close();
    resolve(answer);
  }));
}

function askHidden(prompt) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
      reject(new Error('Ejecutá este comando en una terminal interactiva.'));
      return;
    }

    let value = '';
    process.stdout.write(prompt);
    process.stdin.setRawMode(true);
    process.stdin.resume();
    const onData = chunk => {
      for (const char of chunk.toString('utf8')) {
        if (char === '\u0003') {
          process.stdin.setRawMode(false);
          process.stdin.removeListener('data', onData);
          process.stdout.write('\n');
          reject(new Error('Operación cancelada.'));
          return;
        }
        if (char === '\r' || char === '\n') {
          process.stdin.setRawMode(false);
          process.stdin.removeListener('data', onData);
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (char === '\u007f' || char === '\b') {
          value = value.slice(0, -1);
        } else if (char >= ' ') {
          value += char;
        }
      }
    };
    process.stdin.on('data', onData);
  });
}

async function main() {
  if (process.env.OSCEARA_USERS) {
    throw new Error('OSCEARA_USERS está configurada en este entorno. Actualizá primero esa configuración para no reactivar la cuenta anterior.');
  }

  if (!fs.existsSync(USERS_FILE)) {
    throw new Error('No se encontró data/users.json; no se modificó ningún archivo.');
  }

  const username = (await askLine('Usuario para la nueva cuenta admin: ')).trim();
  if (!/^[a-zA-Z0-9._-]{3,50}$/.test(username)) {
    throw new Error('Usá entre 3 y 50 caracteres: letras, números, punto, guion o guion bajo.');
  }

  const password = await askHidden('Nueva contraseña (mínimo 12 caracteres, no se mostrará): ');
  if (password.length < 12) {
    throw new Error('La contraseña debe tener al menos 12 caracteres.');
  }
  const confirmation = await askHidden('Repetí la contraseña: ');
  if (password !== confirmation) {
    throw new Error('Las contraseñas no coinciden.');
  }

  const users = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  if (fs.existsSync(RUNTIME_USERS_FILE)) {
    Object.assign(users, JSON.parse(fs.readFileSync(RUNTIME_USERS_FILE, 'utf8')));
  }
  const nextUsers = createReplacementAdmin(users, username, password);
  writeJsonAtomically(USERS_FILE, nextUsers);
  if (fs.existsSync(RUNTIME_USERS_FILE)) {
    writeJsonAtomically(RUNTIME_USERS_FILE, nextUsers);
  }
  writeJsonAtomically(SESSIONS_FILE, {});
  console.log('Nueva cuenta admin creada; las cuentas admin anteriores fueron desactivadas y las sesiones revocadas.');
  console.log('No se muestra ni se guarda la contraseña en texto plano.');
}

if (require.main === module) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

module.exports = { createReplacementAdmin };
