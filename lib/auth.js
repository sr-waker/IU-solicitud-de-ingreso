const fs = require('fs');
const path = require('path');
const { loadUsers, getUserRole } = require('./users');

const SESSIONS_FILE = path.join(__dirname, '..', 'data', 'sessions.json');

function authenticate(req) {
  const authHeader = req.headers?.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token || !fs.existsSync(SESSIONS_FILE)) return null;

  const sessions = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf-8'));
  const session = sessions[token];
  if (!session) return null;

  const user = loadUsers()[session.userId];
  const role = getUserRole(user);
  if (!role) return null;

  session.lastActivity = new Date().toISOString();
  fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessions, null, 2));
  return { userId: session.userId, role };
}

module.exports = { authenticate };
