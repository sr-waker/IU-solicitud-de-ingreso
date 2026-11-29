/**
 * API: GET /api/profiles
 * POST /api/profiles
 * CRUD de perfiles.
 * - GET: autenticación requerida
 * - POST: autenticación requerida (crear)
 * - PUT/DELETE: autenticación requerida (edición/borrado)
 */
const fs = require('fs');
const path = require('path');
const { authenticate } = require('../lib/auth');

const DATA_DIR = path.join(__dirname, '..', 'data');
const PROFILES_DIR = path.join(DATA_DIR, 'profiles');

const DEMO_PROFILES = [
  {
    id: 'DEMO-0001',
    fichaNumber: 'DEMO-0001',
    fecha: '2026-01-15',
    tipoTramite: 'Titular',
    titular: {
      apellidoNombre: 'Titular de Demostración',
      tipoDocumento: 'DNI',
      nroDocumento: '00.000.001',
      sexo: 'X',
      fechaNacimiento: '1990-01-01',
      estadoCivil: 'Soltero/a',
      nacionalidad: 'Argentina',
      tel1: '0000-0001',
      tel2: '0000-0002',
      domicilio: {
        calle: 'Calle Ficticia',
        altura: '100',
        piso: '1',
        entreCalles: 'Calle Demo y Avenida Prueba',
        cp: '0000',
        localidad: 'Localidad Demo',
        partido: 'Partido Demo',
        provincia: 'Provincia Demo',
      },
    },
    laboral: {
      lugarTrabajo: 'Empresa de Prueba',
      cuit: '00-00000000-0',
      telTrabajo: '0000-0003',
      domicilioLaboral: {
        calle: 'Avenida de Prueba',
        altura: '200',
        localidad: 'Localidad Demo',
        cp: '0000',
        partido: 'Partido Demo',
        provincia: 'Provincia Demo',
      },
    },
    familiares: [
      {
        parentesco: 'Hijo/a',
        apellidoNombre: 'Familiar de Demostración',
        fechaNacimiento: '2015-01-01',
        cuil: '00-00000000-0',
        codem: 'CONSTANCIA FICTICIA',
      },
    ],
    aclaracion: 'Registro ficticio para probar la consulta de perfiles.',
    firma: 'DEMO: FIRMA FICTICIA',
  },
];

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(PROFILES_DIR)) {
  fs.mkdirSync(PROFILES_DIR, { recursive: true });
}

function validProfileId(id) {
  return /^[a-zA-Z0-9_-]+$/.test(id);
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

  if (req.method === 'GET') {
    res.setHeader('Cache-Control', 'no-store');
    const query = new URLSearchParams(req.url.split('?')[1] || '');
    if (query.get('mode') === 'demo') {
      return res.status(200).json({ ok: true, profiles: DEMO_PROFILES });
    }
  }

  const auth = authenticate(req);

  // ---- GET: listar o ver ----
  if (req.method === 'GET') {
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'No autorizado. Ingresá sesión.' });
    }

    const query = new URLSearchParams(req.url.split('?')[1] || '');
    const id = query.get('id');

    if (id) {
      if (!validProfileId(id)) {
        return res.status(400).json({ ok: false, error: 'Identificador de perfil inválido' });
      }
      // Ver perfil específico
      const data = readProfile(id);
      if (!data) return res.status(404).json({ ok: false, error: 'Perfil no encontrado' });
      return res.status(200).json({ ok: true, data, role: auth.role });
    }

    // Listar todos los perfiles
    const files = fs.readdirSync(PROFILES_DIR).filter(f => f.endsWith('.json'));
    const profiles = files.map(f => {
      const data = JSON.parse(fs.readFileSync(path.join(PROFILES_DIR, f), 'utf-8'));
      return { id: f.replace('.json', ''), ...data };
    });

    return res.status(200).json({ ok: true, profiles, role: auth.role });
  }

  // ---- POST: crear ----
  if (req.method === 'POST') {
    if (!auth) {
      return res.status(401).json({ ok: false, error: 'No autorizado. Ingresá sesión.' });
    }
    if (auth.role !== 'admin') {
      return res.status(403).json({ ok: false, error: 'Tu cuenta solo permite consultar perfiles.' });
    }

    // Extraer la ficha creada por el cliente (no por el servidor)
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const { fichaNumber } = body;

    if (!fichaNumber || !validProfileId(fichaNumber)) {
      return res.status(400).json({ ok: false, error: 'Nro de ficha inválido' });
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
    if (auth.role !== 'admin') {
      return res.status(403).json({ ok: false, error: 'Tu cuenta solo permite consultar perfiles.' });
    }
    if (!validProfileId(id)) {
      return res.status(400).json({ ok: false, error: 'Identificador de perfil inválido' });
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
    if (auth.role !== 'admin') {
      return res.status(403).json({ ok: false, error: 'Tu cuenta solo permite consultar perfiles.' });
    }
    if (!validProfileId(id)) {
      return res.status(400).json({ ok: false, error: 'Identificador de perfil inválido' });
    }

    deleteProfile(id);
    return res.status(200).json({ ok: true, message: 'Perfil eliminado' });
  }

  res.status(405).json({ ok: false, error: 'Método no permitido' });
};
