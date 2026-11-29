/**
 * OSCEARA — Lógica de la IU web
 * Perfiles de clientes para seguro de vida
 * Archivo: app.js
 */

// ============ ESTADO DE LA APP ============
const state = {
  sessionToken: localStorage.getItem('session_token'),
  username: localStorage.getItem('username'),
  userRole: localStorage.getItem('user_role'),
  demoMode: new URLSearchParams(window.location.search).get('mode') === 'demo',
  currentStep: 1,
  profiles: [],
  familiares: [],
  fichaNumber: null,
  // Guardar temporales de cada paso
  stepData: {
    1: {},
    2: {},
    3: {},
    4: {}
  }
};

// ============ AUTH CHECK ============
async function checkAuth() {
  if (!state.sessionToken) {
    window.location.href = 'login.html';
    return false;
  }
  // Verificar que el token sea válido
  try {
    const resp = await fetch('/api/profiles', {
      headers: { 'Authorization': `Bearer ${state.sessionToken}` }
    });
    if (resp.status === 401) {
      localStorage.removeItem('session_token');
      localStorage.removeItem('username');
      localStorage.removeItem('user_role');
      state.sessionToken = null;
      state.username = null;
      state.userRole = null;
      window.location.href = 'login.html';
      return false;
    }
    if (!resp.ok) {
      console.error('Error verificando la sesión:', resp.status);
      return false;
    }
    const data = await resp.json();
    if (data.role !== 'admin' && data.role !== 'viewer') {
      localStorage.removeItem('session_token');
      localStorage.removeItem('username');
      localStorage.removeItem('user_role');
      window.location.href = 'login.html';
      return false;
    }
    state.userRole = data.role;
    localStorage.setItem('user_role', data.role);
  } catch (e) {
    console.error('No se pudo verificar la sesión:', e);
    return false;
  }
  return true;
}

// ============ INICIALIZACIÓN ============
document.addEventListener('DOMContentLoaded', async () => {
  console.log('[DEBUG] DOMContentLoaded - Initialize');
  if (state.demoMode) {
    document.body.classList.add('demo-mode');
    document.querySelector('.header-user-name').textContent = 'Modo demostración';
    document.querySelector('.header-user-role').textContent = 'Solo lectura · datos ficticios';
    const notice = document.getElementById('read-only-notice');
    notice.textContent = 'Modo demostración: estos perfiles son ficticios y solo se pueden consultar.';
    notice.hidden = false;
    document.getElementById('profiles-list').style.display = 'flex';
    await fetchProfiles();
    return;
  }

  const authOk = await checkAuth();
  if (!authOk) return;

  const adminBar = document.getElementById('admin-buttons-bar');
  if (adminBar) {
    adminBar.style.display = 'flex';
  }

  if (state.userRole === 'viewer') {
    document.body.classList.add('viewer-mode');
    document.querySelector('.header-user-name').textContent = state.username || 'Empleado';
    document.querySelector('.header-user-role').textContent = 'Consulta de perfiles · solo lectura';
    const notice = document.getElementById('read-only-notice');
    notice.textContent = 'Modo consulta: podés ver las fichas completas, pero no crear, editar ni borrar perfiles.';
    notice.hidden = false;
    document.getElementById('profiles-list').style.display = 'flex';
    await fetchProfiles();
    return;
  }

  await fetchProfiles();

  loadState();
  console.log('[DEBUG] State after loadState:', state);
  initStepper();
  initForms();
  initFamilyTable();
  initSigilCanvas();
  initDateFields();
  initMetadata();
  bindEvents();
  loadLastDraft();
  console.log('[DEBUG] App initialized, currentStep:', state.currentStep);
});

// ============ CARGA/SALVA ESTADO (localStorage) ============
function saveState() {
  localStorage.setItem('osceara_state', JSON.stringify({
    currentStep: state.currentStep,
    profiles: state.profiles,
    familiares: state.familiares,
    fichaNumber: state.fichaNumber,
    stepData: state.stepData
  }));
}

function loadState() {
  const saved = localStorage.getItem('osceara_state');
  if (saved) {
    const data = JSON.parse(saved);
    state.currentStep = data.currentStep || 1;
    state.profiles = data.profiles || [];
    state.familiares = data.familiares || [];
    state.fichaNumber = data.fichaNumber || null;
    if (data.stepData) {
      state.stepData = data.stepData;
    }
    // Establecer la ficha
    const fichaEl = document.getElementById('ficha-number');
    if (fichaEl) fichaEl.textContent = state.fichaNumber || '—';
    // Establecer fecha
    const fechaEl = document.getElementById('fecha-carga');
    const fechaEl2 = document.getElementById('fecha-solicitud');
    if (fechaEl) fechaEl.textContent = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' });
    if (fechaEl2) fechaEl2.value = new Date().toISOString().split('T')[0];
  } else {
    state.fichaNumber = generateFichaNumber();
    setFichaNumber(state.fichaNumber);
  }

  // Restaurar datos de pasos si existen
  if (state.stepData[1]) {
    const savedTipoTramite = state.stepData[1]['tipo-tramite'] || 'Titular';
    // Restaurar el radio seleccionado
    const radio = document.querySelector('input[name="tipo-tramite"][value="' + savedTipoTramite + '"]');
    if (radio) {
      radio.checked = true;
    } else {
      // Fallback: marcar el primero
      const firstRadio = document.querySelector('input[name="tipo-tramite"]');
      if (firstRadio) firstRadio.checked = true;
    }
    // Guardar en state
    document.querySelector('input[name="tipo-tramite"]:checked').value = savedTipoTramite;
  }
  if (state.stepData[2]) {
    Object.keys(state.stepData[2]).forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = state.stepData[2][id];
    });
  }
  if (state.stepData[3]) {
    Object.keys(state.stepData[3]).forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = state.stepData[3][id];
    });
  }
  // Debug: verificar estado inicial
  console.log('[OSCEARA] State inicial:', state);
  if (state.stepData[4]) {
    state.familiares = state.stepData[4]['familiares'] || [];
    renderFamilyTable();
  }
}

function loadLastDraft() {
  const saved = localStorage.getItem('osceara_draft');
  if (saved) {
    try {
      const draft = JSON.parse(saved);
      if (draft.stepData) {
        Object.assign(state.stepData, draft.stepData);
      }
    } catch (e) { /* ignora */ }
  }
}

function saveDraft() {
  const draft = {
    stepData: {
      1: { 'tipo-tramite': document.querySelector('input[name="tipo-tramite"]:checked')?.value || '' },
      2: { ...getStep2Data() },
      3: { ...getStep3Data() },
      4: { familiares: [...state.familiares] }
    }
  };
  localStorage.setItem('osceara_draft', JSON.stringify(draft));
}

function getStep2Data() {
  const ids = ['apellido-nombre', 'tipo-documento', 'nro-documento', 'sexo', 'fecha-nacimiento', 'estado-civil', 'nacionalidad', 'tel1', 'tel2', 'domicilio-calle', 'domicilio-altura', 'domicilio-piso', 'domicilio-entre', 'domicilio-cp', 'domicilio-localidad', 'domicilio-partido', 'domicilio-provincia'];
  const data = {};
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) data[id] = el.value;
  });
  return data;
}

function getStep3Data() {
  const ids = ['lugar-trabajo', 'cuit', 'tel-trabajo', 'domicilio-laboral-calle', 'domicilio-laboral-altura', 'domicilio-laboral-localidad', 'domicilio-laboral-cp', 'domicilio-laboral-partido', 'domicilio-laboral-provincia', 'copiar-domicilio'];
  const data = {};
  ids.forEach(id => {
    const el = document.getElementById(id);
    if (el) data[id] = el.checked ? '1' : el.value;
  });
  return data;
}

// ============ GENERACIÓN DE NÚMERO DE FIFA ============
function generateFichaNumber() {
  const now = new Date();
  const year = now.getFullYear().toString().slice(-2);
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const seq = String(Math.floor(Math.random() * 9000) + 1000);
  return `2026-${month}-${seq}`;
}

function setFichaNumber(val) {
  document.getElementById('ficha-number').textContent = val;
}

// ============ STEPPER ============
function initStepper() {
  const steps = document.querySelectorAll('.step');
  steps.forEach(step => {
    step.addEventListener('click', () => {
      const num = parseInt(step.dataset.step);
      if (num === state.currentStep) return;
      if (num < state.currentStep) {
        // Retroceder sin restricciones
        state.currentStep = num;
        updateStepper();
        showStep(state.currentStep);
        saveState();
      } else {
        // Avanzar: validate fields
        if (validateStep(state.currentStep)) {
          state.currentStep = num;
          updateStepper();
          showStep(state.currentStep);
          saveState();
        }
      }
    });
  });
}

function updateStepper() {
  const steps = document.querySelectorAll('.step');
  steps.forEach(step => {
    const num = parseInt(step.dataset.step);
    step.classList.remove('active', 'done');
    if (num === state.currentStep) {
      step.classList.add('active');
    } else if (num < state.currentStep) {
      step.classList.add('done');
    }
  });

  // Actualizar barra de progreso
  const total = 4;
  const pct = ((state.currentStep - 1) / total) * 100;
  document.getElementById('progress-fill').style.width = pct + '%';
}

function showStep(step) {
  const sections = document.querySelectorAll('.step-content');
  sections.forEach(sec => {
    sec.classList.toggle('active', parseInt(sec.id.replace('step', '')) === step);
  });
}

function validateStep(step) {
  const section = document.getElementById(`step${step}`);
  if (!section) return true;

  const inputs = section.querySelectorAll('input[required], select[required]');
  let hasErrors = false;

  for (const inp of inputs) {
    if (!inp.value || inp.value.trim() === '') {
      showFieldError(inp);
      hasErrors = true;
    }
  }

  // Validar campos específicos
  if (step === 1) {
    const sel = document.querySelector('input[name="tipo-tramite"]:checked');
    if (!sel) {
      const wrap = document.querySelector('input[name="tipo-tramite"]');
      if (wrap) showFieldError(wrap.closest('.radio-card'));
      hasErrors = true;
    }
  }

  if (step === 2) {
    const required = ['apellido-nombre', 'tipo-documento', 'nro-documento', 'sexo', 'fecha-nacimiento', 'estado-civil', 'domicilio-calle', 'domicilio-altura', 'domicilio-cp', 'domicilio-localidad', 'domicilio-provincia'];
    for (const id of required) {
      const el = document.getElementById(id);
      if (!el || !el.value || el.value.trim() === '') {
        showFieldError(el);
        hasErrors = true;
      }
    }
    if (document.getElementById('fecha-nacimiento').value) {
      const dob = new Date(document.getElementById('fecha-nacimiento').value);
      const now = new Date();
      let age = now.getFullYear() - dob.getFullYear();
      const diffMeses = now.getMonth() - dob.getMonth();
      if (diffMeses < 0 || (diffMeses === 0 && now.getDate() < dob.getDate())) age--;
      if (age < 18) {
        showFieldError(document.getElementById('fecha-nacimiento'));
        hasErrors = true;
      }
    }
  }

  if (step === 3) {
    const required = ['lugar-trabajo', 'cuit', 'domicilio-laboral-calle', 'domicilio-laboral-localidad', 'domicilio-laboral-provincia'];
    for (const id of required) {
      const el = document.getElementById(id);
      if (!el || !el.value || el.value.trim() === '') {
        showFieldError(el);
        hasErrors = true;
      }
    }
  }

  // Forzar que el usuario complete todos los campos antes de avanzar
  if (hasErrors) {
    const missing = [];
    const tipoTramite = document.querySelector('input[name="tipo-tramite"]:checked');
    if (!tipoTramite && step === 1) missing.push('Tipo de trámite');

    const ids2 = ['apellido-nombre', 'tipo-documento', 'nro-documento', 'sexo', 'fecha-nacimiento', 'estado-civil', 'domicilio-calle', 'domicilio-altura', 'domicilio-cp', 'domicilio-localidad', 'domicilio-provincia'];
    const labels2 = ['Apellido y Nombre', 'Tipo de Documento', 'N° de Documento', 'Sexo', 'Fecha de Nacimiento', 'Estado Civil', 'Calle', 'Altura/N°', 'Código Postal', 'Localidad', 'Provincia'];
    if (step === 2) {
      ids2.forEach((id, i) => {
        if (!document.getElementById(id)?.value) missing.push(labels2[i]);
      });
    }
    const ids3 = ['lugar-trabajo', 'cuit', 'domicilio-laboral-calle', 'domicilio-laboral-localidad', 'domicilio-laboral-provincia'];
    const labels3 = ['Lugar de Trabajo', 'CUIT', 'Calle Dom. Laboral', 'Localidad', 'Provincia'];
    if (step === 3) {
      ids3.forEach((id, i) => {
        if (!document.getElementById(id)?.value) missing.push(labels3[i]);
      });
    }
    if (step === 4 && state.familiares.length === 0) {
      missing.push('Familiares a cargo');
    }

    if (missing.length > 0) {
      const msg = `⚠️ Completá los siguientes campos antes de continuar:\n${missing.join('\n')}`;
      if (!confirm(msg)) return false;
    }
  }

  return true;
}

function showFieldError(el) {
  if (!el) return;
  const card = el.closest('.card');
  if (card) {
    card.style.borderColor = '#F59E0B';
    card.style.boxShadow = '0 0 0 2px rgba(245, 158, 11, 0.15)';
  }
  const parent = el.closest('.form-group');
  if (parent) {
    parent.style.color = '#F59E0B';
    parent.style.fontWeight = '600';
    if (parent.querySelector('.error-msg')) {
      parent.querySelector('.error-msg').textContent = 'Campo obligatorio';
    } else {
      const msg = document.createElement('span');
      msg.className = 'error-msg';
      msg.style.color = '#F59E0B';
      msg.style.fontSize = '11px';
      msg.style.marginTop = '2px';
      msg.textContent = 'Campo obligatorio';
      parent.appendChild(msg);
    }
  }
  el.style.borderColor = '#F59E0B';
  el.style.boxShadow = '0 0 0 2px rgba(245, 158, 11, 0.15);';
}

function clearFieldError(el) {
  if (!el) return;
  const card = el.closest('.card');
  if (card) {
    card.style.borderColor = 'transparent';
    card.style.boxShadow = 'var(--shadow)';
  }
  const parent = el.closest('.form-group');
  if (parent) {
    parent.style.color = '';
    parent.style.fontWeight = '';
    const msg = parent.querySelector('.error-msg');
    if (msg) msg.remove();
  }
  el.style.borderColor = '';
  el.style.boxShadow = '';
}

// ============ FORMULARIOS ============
function initForms() {
  // Lista completa de campos que se auto-guardarán en cada paso
  const autoSaveFields = {
    2: ['apellido-nombre', 'tipo-documento', 'nro-documento', 'sexo', 'fecha-nacimiento', 'estado-civil', 'nacionalidad', 'tel1', 'tel2',
        'domicilio-calle', 'domicilio-altura', 'domicilio-piso', 'domicilio-entre', 'domicilio-cp', 'domicilio-localidad', 'domicilio-partido', 'domicilio-provincia'],
    3: ['lugar-trabajo', 'cuit', 'tel-trabajo', 'domicilio-laboral-calle', 'domicilio-laboral-altura', 'domicilio-laboral-localidad', 'domicilio-laboral-cp', 'domicilio-laboral-partido', 'domicilio-laboral-provincia']
  };

  Object.entries(autoSaveFields).forEach(([step, ids]) => {
    ids.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', () => {
          state.stepData[step][id] = el.value;
          saveState();
          clearFieldError(el);
        });
      }
    });
  });

  // Selección de tipo de trámite (paso 1)
  const tramiteInput = document.querySelector('input[name="tipo-tramite"]');
  if (tramiteInput) {
    tramiteInput.addEventListener('change', () => {
      state.stepData[1]['tipo-tramite'] = tramiteInput.value;
      saveState();
      clearFieldError(tramiteInput);
    });
  }

  // Campo CUIT (paso 3)
  const cuitEl = document.getElementById('cuit');
  if (cuitEl) cuitEl.addEventListener('input', (e) => maskCuit(e.target));
}

function maskCuit(input) {
  let val = input.value.replace(/\D/g, '');
  if (val.length > 0) {
    val = val.slice(0, 2) + '-' + val.slice(2, 9) + '-' + val.slice(9, 11);
  }
  input.value = val;
}

// ============ TABLA DE FAMILIARES ============
function initFamilyTable() {
  const addBtn = document.getElementById('btn-agregar-familiar');
  addBtn.addEventListener('click', addFamiliarRow);

  state.familiares.forEach(() => addFamiliarRow());
}

function addFamiliarRow() {
  const list = document.getElementById('familiares-list');
  const row = document.createElement('div');
  row.className = 'fam-row';
  row.innerHTML = `
    <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));">
      <div class="form-group">
        <label>Parentesco</label>
        <select class="fam-parentesco">
          <option value="Cónyuge">Cónyuge</option>
          <option value="Concubina/o">Concubina/o</option>
          <option value="Hijo/a">Hijo/a</option>
        </select>
      </div>
      <div class="form-group">
        <label>Apellido y Nombre</label>
        <input type="text" class="fam-nombre" placeholder="Apellido y Nombre">
      </div>
      <div class="form-group">
        <label>Fecha de Nacimiento</label>
        <input type="date" class="fam-fnac">
      </div>
      <div class="form-group">
        <label>N° de CUIL</label>
        <input type="text" class="fam-cuil" maxlength="11" placeholder="XX-XXXXXXXX-X">
      </div>
      <div class="form-group">
        <label>CODEM / Constancia</label>
        <input type="text" class="fam-codem" placeholder="Adjuntar constancia">
      </div>
      <div class="form-group">
        <label>&nbsp;</label>
        <button class="btn action-btn" onclick="removeFamiliarRow(this)">✕</button>
      </div>
    </div>
  `;
  list.appendChild(row);

  // Inicializar campos
  const fnac = row.querySelector('.fam-fnac');
  const cuil = row.querySelector('.fam-cuil');
  const codem = row.querySelector('.fam-codem');
  const nombre = row.querySelector('.fam-nombre');
  const parentesco = row.querySelector('.fam-parentesco');

  if (fnac) {
    fnac.addEventListener('change', () => {
      const dob = new Date(fnac.value);
      if (!isNaN(dob.getTime())) {
        const now = new Date();
        let age = now.getFullYear() - dob.getFullYear();
        const m = now.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
        row.querySelector('.fam-edad').textContent = age + ' años';
      }
    });
  }
  if (cuil) {
    cuil.addEventListener('input', (e) => maskCuit(e.target));
  }

  state.familiares.push({});
  saveState();
  saveDraft();
}

function removeFamiliarRow(btn) {
  const row = btn.closest('.fam-row');
  if (row) row.remove();
  state.familiares.pop();
  saveState();
  saveDraft();
}

function renderFamilyTable() {
  const list = document.getElementById('familiares-list');
  list.innerHTML = '';
  state.familiares.forEach((_, idx) => {
    const row = document.createElement('div');
    row.className = 'fam-row';
    row.innerHTML = `
      <div class="form-grid" style="grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));">
        <div class="form-group">
          <label>Parentesco</label>
          <select class="fam-parentesco">
            <option value="Cónyuge">Cónyuge</option>
            <option value="Concubina/o">Concubina/o</option>
            <option value="Hijo/a">Hijo/a</option>
          </select>
        </div>
        <div class="form-group">
          <label>Apellido y Nombre</label>
          <input type="text" class="fam-nombre" placeholder="Apellido y Nombre">
        </div>
        <div class="form-group">
          <label>Fecha de Nacimiento</label>
          <input type="date" class="fam-fnac">
        </div>
        <div class="form-group">
          <label>N° de CUIL</label>
          <input type="text" class="fam-cuil" maxlength="11" placeholder="XX-XXXXXXXX-X">
        </div>
        <div class="form-group">
          <label>CODEM / Constancia</label>
          <input type="text" class="fam-codem" placeholder="Adjuntar constancia">
        </div>
        <div class="form-group">
          <label>&nbsp;</label>
          <button class="btn action-btn" onclick="removeFamiliarRow(this)">✕</button>
        </div>
      </div>
    `;
    list.appendChild(row);
  });
}

// ============ FIRMA DIGITAL (Canvas) ============
function initSigilCanvas() {
  const canvas = document.getElementById('firma-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let drawing = false;

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width - 4;
    canvas.height = 120;
    ctx.fillStyle = '#FDFDFD';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#9CA3AF';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(canvas.width, canvas.height);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, canvas.height);
    ctx.lineTo(canvas.width, 0);
    ctx.stroke();
  }

  canvas.addEventListener('mousedown', (e) => {
    drawing = true;
    ctx.beginPath();
    ctx.moveTo(e.offsetX, e.offsetY);
  });

  canvas.addEventListener('mousemove', (e) => {
    if (!drawing) return;
    ctx.lineTo(e.offsetX, e.offsetY);
    ctx.stroke();
  });

  canvas.addEventListener('mouseup', () => drawing = false);
  canvas.addEventListener('mouseleave', () => drawing = false);

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    drawing = true;
    ctx.beginPath();
    ctx.moveTo(touch.clientX, touch.clientY);
  });

  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    const touch = e.touches[0];
    if (!drawing) return;
    ctx.lineTo(touch.clientX, touch.clientY);
    ctx.stroke();
  });

  canvas.addEventListener('touchend', () => drawing = false);

  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);
}

// ============ CAMPOS DE FECHA ============
function initDateFields() {
  const dob = document.getElementById('fecha-nacimiento');
  if (dob) {
    dob.addEventListener('change', () => {
      const value = dob.value;
      if (value) {
        const [y, m, d] = value.split('-').map(Number);
        const fecha = new Date(y, m - 1, d);
        const ahora = new Date();
        let edad = ahora.getFullYear() - fecha.getFullYear();
        const diffMeses = ahora.getMonth() - fecha.getMonth();
        if (diffMeses < 0 || (diffMeses === 0 && ahora.getDate() < fecha.getDate())) edad--;
        document.getElementById('edad').value = edad;
      }
    });
  }

  // Fecha de solicitud
  const fechaSol = document.getElementById('fecha-solicitud');
  if (fechaSol) {
    fechaSol.value = new Date().toISOString().split('T')[0];
  }
}

// ============ METADATA ============
function initMetadata() {
  const fechaEl = document.getElementById('fecha-carga');
  const fechaSol = document.getElementById('fecha-solicitud');
  if (fechaEl) {
    fechaEl.textContent = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' });
  }
  if (fechaSol) {
    fechaSol.value = new Date().toISOString().split('T')[0];
  }
}

// ============ BOTONES Y EVENTOS ============
function bindEvents() {
  // Navegación de pasos
  document.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.action;
      if (action === 'previous') {
        if (state.currentStep > 1) {
          state.currentStep--;
          updateStepper();
          showStep(state.currentStep);
          saveState();
        }
      } else if (action === 'next') {
        try {
          console.log('[DEBUG] Step "next" clicked, currentStep:', state.currentStep);
          const result = validateStep(state.currentStep);
          console.log('[DEBUG] validateStep returned:', result);
          if (result) {
            state.currentStep++;
            console.log('[DEBUG] Stepping to', state.currentStep);
            updateStepper();
            showStep(state.currentStep);
            saveState();
            console.log('[DEBUG] Step advanced to', state.currentStep);
            // Confirmación visual inmediata
            const activeSection = document.querySelector('.step-content.active');
            if (activeSection) {
              activeSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          } else {
            console.log('[DEBUG] Validation failed, staying on step', state.currentStep);
            alert('⚠️ Completá los campos obligatorios antes de continuar.');
          }
        } catch (err) {
          console.error('[DEBUG] Error en next handler:', err);
          alert('Error: ' + err.message);
        }
      }
    });
  });

  // Guardar borrador
  document.getElementById('btn-guardar-borrador').addEventListener('click', () => {
    saveDraft();
    alert('✓ Borrador guardado correctamente.');
  });

  // Generar PDF
  document.getElementById('btn-generar-pdf').addEventListener('click', () => {
    generatePDF();
  });

  // Enviar solicitud
  document.getElementById('btn-enviar').addEventListener('click', () => {
    // 1. Mostrar resumen de revisión
    showSummaryModal();
  });

  // Confirmar envío después de revisar
  const summaryModal = document.getElementById('summary-modal');
  if (summaryModal) {
    summaryModal.addEventListener('click', (e) => {
      if (e.target === summaryModal) {
        // Cerrar modal sin enviar
        summaryModal.style.display = 'none';
        summaryModal.innerHTML = '';
      }
    });
  }
}

// ============ RESUMEN DE REVISIÓN (Antes de Enviar) ============
function showSummaryModal() {
  const requiredStep2 = ['apellido-nombre', 'tipo-documento', 'nro-documento', 'sexo', 'fecha-nacimiento', 'estado-civil', 'domicilio-calle', 'domicilio-altura', 'domicilio-cp', 'domicilio-localidad', 'domicilio-provincia'];
  const requiredStep3 = ['lugar-trabajo', 'cuit', 'domicilio-laboral-calle', 'domicilio-laboral-localidad', 'domicilio-laboral-provincia'];
  const missing = [];

  for (const id of requiredStep2) {
    if (!document.getElementById(id)?.value) missing.push('Paso 2 - ' + id.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()));
  }
  for (const id of requiredStep3) {
    if (!document.getElementById(id)?.value) missing.push('Paso 3 - ' + id.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()));
  }
  if (state.familiares.length === 0) missing.push('Familiares a cargo');
  if (!document.querySelector('input[name="tipo-tramite"]:checked')) missing.push('Tipo de trámite');

  if (missing.length > 0) {
    const msg = `⚠️ El siguiente dato falta para enviar:\n${missing.join('\n')}\n\n¿Deseas corregir los datos o cancelar?`;
    if (!confirm(msg)) return;
  }

  // Construir resumen
  const resumen = `
    <div style="display:flex; flex-direction:column; gap:12px; padding:20px;">
      <h2 style="color:#0F4C81; margin:0;">Review del perfil</h2>
      <p style="margin:0; font-size:13px; color:#6B7280;">Revisá todos los datos antes de enviar.</p>

      <div style="display:flex; flex-direction:column; gap:6px; padding:12px; background:#F8FAFC; border:1px solid var(--border); border-radius:6px;">
        <strong style="font-size:12px; color:#6B7280;">Datos del titular</strong>
        <div style="font-size:13px;">
          <b>Apellido y Nombre:</b> ${document.getElementById('apellido-nombre')?.value || '—'}<br>
          <b>Documento:</b> ${document.getElementById('tipo-documento')?.value || '—'} ${document.getElementById('nro-documento')?.value || '—'}<br>
          <b>Sexo:</b> ${document.getElementById('sexo')?.value || '—'}<br>
          <b>Fecha Nacimiento:</b> ${document.getElementById('fecha-nacimiento')?.value || '—'}<br>
          <b>Estado Civil:</b> ${document.getElementById('estado-civil')?.value || '—'}<br>
          <b>Nacionalidad:</b> ${document.getElementById('nacionalidad')?.value || '—'}
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:6px; padding:12px; background:#F8FAFC; border:1px solid var(--border); border-radius:6px;">
        <strong style="font-size:12px; color:#6B7280;">Domicilio</strong>
        <div style="font-size:13px;">
          ${document.getElementById('domicilio-calle')?.value ? '<b>Calle:</b> ' + document.getElementById('domicilio-calle').value + '<br>' : ''}
          ${document.getElementById('domicilio-altura')?.value ? '<b>Altura:</b> ' + document.getElementById('domicilio-altura').value + '<br>' : ''}
          ${document.getElementById('domicilio-piso')?.value ? '<b>Piso:</b> ' + document.getElementById('domicilio-piso').value + '<br>' : ''}
          ${document.getElementById('domicilio-localidad')?.value ? '<b>Localidad:</b> ' + document.getElementById('domicilio-localidad').value + '<br>' : ''}
          ${document.getElementById('domicilio-provincia')?.value ? '<b>Provincia:</b> ' + document.getElementById('domicilio-provincia').value + '<br>' : ''}
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:6px; padding:12px; background:#F8FAFC; border:1px solid var(--border); border-radius:6px;">
        <strong style="font-size:12px; color:#6B7280;">Datos laborales</strong>
        <div style="font-size:13px;">
          <b>Empresa:</b> ${document.getElementById('lugar-trabajo')?.value || '—'}<br>
          <b>CUIT:</b> ${document.getElementById('cuit')?.value || '—'}
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:6px; padding:12px; background:#F8FAFC; border:1px solid var(--border); border-radius:6px;">
        <strong style="font-size:12px; color:#6B7280;">Familiares</strong>
        <div style="font-size:13px;">
          ${state.familiares.length > 0 ? '<em style="color:#9CA3AF;">' + state.familiares.length + ' familiar(es) agregado(s). Ver tabla en el paso 4 para revisar datos completos.</em>' : '<em style="color:#F59E0B;">No hay familiares cargados. Agregá en el paso 4.</em>'}
        </div>
      </div>
    </div>
  `;

  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position: fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); 
    z-index:9999; display:flex; align-items:center; justify-content:center;
  `;
  overlay.innerHTML = `
    <div style="background:#FFF; border-radius:10px; padding:24px; max-width:520px; width:90%; max-height:80vh; overflow-y:auto; box-shadow:0 4px 20px rgba(0,0,0,0.3);">
      ${resumen}
      <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:20px;">
        <button id="btn-cancel-summary" style="padding:10px 20px; border:1px solid var(--border); border-radius:6px; font-size:14px; cursor:pointer;">Cancelar</button>
        <button id="btn-confirm-send" style="padding:10px 20px; background:var(--primary); color:white; border:none; border-radius:6px; font-size:14px; font-weight:600; cursor:pointer;">Enviar solicitud</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  // Botón cancelar
  document.getElementById('btn-cancel-summary').addEventListener('click', () => {
    overlay.remove();
  });

  // Botón enviar
  document.getElementById('btn-confirm-send').addEventListener('click', () => {
    overlay.remove();
    // Guardar y confirmar
    saveState();
    alert('✓ Solicitud enviada correctamente.\nLos datos se han guardado y se han compartido con el perfil de la ficha.');
  });
}

// ============ VALIDACIÓN COMPLETA ============
function validateCompleteForm() {
  const requiredStep2 = ['apellido-nombre', 'tipo-documento', 'nro-documento', 'sexo', 'fecha-nacimiento', 'estado-civil', 'domicilio-calle', 'domicilio-altura', 'domicilio-cp', 'domicilio-localidad', 'domicilio-provincia'];
  const requiredStep3 = ['lugar-trabajo', 'cuit', 'domicilio-laboral-calle', 'domicilio-laboral-localidad', 'domicilio-laboral-provincia'];

  for (const id of requiredStep2) {
    const el = document.getElementById(id);
    if (!el || !el.value || el.value.trim() === '') return false;
  }
  for (const id of requiredStep3) {
    const el = document.getElementById(id);
    if (!el || !el.value || el.value.trim() === '') return false;
  }
  if (!state.familiares.length) return false;
  return true;
}

// ============ GENERAR PDF ============
function generatePDF() {
  // En un entorno real se usaría jsPDF o window.print()
  // Por ahora mostramos un modal con el resumen
  const resumen = document.createElement('div');
  resumen.style.cssText = `
    position: fixed; top:0; left:0; width:100%; height:100%; background:#FFF; 
    z-index:9999; display:flex; flex-direction:column; padding:20px;
  `;
  resumen.innerHTML = `
    <div style="flex:1; overflow-y:auto;">
      <h2 style="color:#0F4C81; margin-bottom:16px;">Generador de PDF Oficial</h2>
      <div style="background:#FFF8E7; border:1px solid #F59E0B; border-radius:6px; padding:16px; margin-bottom:16px;">
        <strong style="color:#92400E;">⚠️ ATENCIÓN</strong><br>
        El PDF oficial se genera suscrito al estándar OSCEARA (RNOS: 0-0280-8). La generación real se conecta a la plantilla institucional.
      </div>
      <h3 style="margin:12px 0 8px;">Resumen del perfil</h3>
      <div style="font-size:14px; line-height:1.8;">
        <b>Ficha:</b> ${state.fichaNumber}<br>
        <b>Fecha:</b> ${document.getElementById('fecha-solicitud').value}<br>
        <b>Tipo de trámite:</b> ${document.querySelector('input[name="tipo-tramite"]:checked')?.value || '—'}<br>
        <b>Titular:</b> ${document.getElementById('apellido-nombre')?.value || '—'}<br>
        <b>DNI:</b> ${document.getElementById('nro-documento')?.value || '—'}<br>
        <b>Sexo:</b> ${document.getElementById('sexo')?.value || '—'}<br>
        <b>Domicilio:</b> ${document.getElementById('domicilio-calle')?.value || ''} ${document.getElementById('domicilio-altura')?.value || ''}, ${document.getElementById('domicilio-localidad')?.value || ''}, ${document.getElementById('domicilio-provincia')?.value || ''}<br>
        <b>Empresa:</b> ${document.getElementById('lugar-trabajo')?.value || '—'}<br>
        <b>CUIT:</b> ${document.getElementById('cuit')?.value || '—'}<br>
        <b>Familiares:</b> ${state.familiares.length} personas
      </div>
      <div style="margin-top:16px; text-align:center;">
        <button onclick="document.body.removeChild(${resumen})" style="padding:10px 20px; border:none; border-radius:6px; background:#0F4C81; color:white; cursor:pointer;">Cerrar</button>
      </div>
    </div>
  `;
  document.body.appendChild(resumen);
  setTimeout(() => {
    resumen.style.display = 'none';
    setTimeout(() => resumen.remove(), 300);
  }, 8000);
}

// ============ EXPORT / IMPORT JSON (Compartir entre 4 usuarios) ============
document.getElementById('btn-exportar').addEventListener('click', exportProfile);
document.getElementById('btn-importar').addEventListener('click', importProfile);
// Carpeta de perfiles local: PERFILES
const PERFILES_DIR = 'PERFILES';

function showSaveToFolderPrompt() {
  alert(`💾 Guardá el JSON en la carpeta:\n\n${PERFILES_DIR}/\n\nElegí guardar ahí, y el siguiente paso lo encontrarás ahí.`);
}

function exportProfile() {
  const nombreTitular = document.getElementById('apellido-nombre')?.value || 'anonimo';
  // Sanitizar el nombre para usarlo en el archivo (quitar espacios y caracteres especiales)
  const nombreArchivo = nombreTitular.split(' ').map(p => p.charAt(0)).join('') + '_' + state.fichaNumber;

  const data = {
    fichaNumber: state.fichaNumber,
    fecha: document.getElementById('fecha-solicitud')?.value || new Date().toISOString().split('T')[0],
    tipoTramite: document.querySelector('input[name="tipo-tramite"]:checked')?.value || '',
    titular: {
      apellidoNombre: document.getElementById('apellido-nombre')?.value || '',
      tipoDocumento: document.getElementById('tipo-documento')?.value || '',
      nroDocumento: document.getElementById('nro-documento')?.value || '',
      sexo: document.getElementById('sexo')?.value || '',
      fechaNacimiento: document.getElementById('fecha-nacimiento')?.value || '',
      estadoCivil: document.getElementById('estado-civil')?.value || '',
      nacionalidad: document.getElementById('nacionalidad')?.value || '',
      tel1: document.getElementById('tel1')?.value || '',
      tel2: document.getElementById('tel2')?.value || '',
      domicilio: {
        calle: document.getElementById('domicilio-calle')?.value || '',
        altura: document.getElementById('domicilio-altura')?.value || '',
        piso: document.getElementById('domicilio-piso')?.value || '',
        entreCalles: document.getElementById('domicilio-entre')?.value || '',
        cp: document.getElementById('domicilio-cp')?.value || '',
        localidad: document.getElementById('domicilio-localidad')?.value || '',
        partido: document.getElementById('domicilio-partido')?.value || '',
        provincia: document.getElementById('domicilio-provincia')?.value || ''
      }
    },
    laboral: {
      lugarTrabajo: document.getElementById('lugar-trabajo')?.value || '',
      cuit: document.getElementById('cuit')?.value || '',
      telTrabajo: document.getElementById('tel-trabajo')?.value || '',
      domicilioLaboral: {
        calle: document.getElementById('domicilio-laboral-calle')?.value || '',
        altura: document.getElementById('domicilio-laboral-altura')?.value || '',
        localidad: document.getElementById('domicilio-laboral-localidad')?.value || '',
        cp: document.getElementById('domicilio-laboral-cp')?.value || '',
        partido: document.getElementById('domicilio-laboral-partido')?.value || '',
        provincia: document.getElementById('domicilio-laboral-provincia')?.value || ''
      }
    },
    familiares: state.familiares,
    aclaracion: document.getElementById('aclaracion')?.value || '',
    firma: ''
  };

  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${nombreArchivo}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showSaveToFolderPrompt();
}

function importProfile() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.multiple = true;
  input.onchange = (e) => {
    const files = e.target.files;
    if (!files.length) return;
    for (const file of files) {
      if (!file.name.endsWith('.json')) {
        alert(`⚠️ El archivo "${file.name}" no es JSON. Solo se aceptan .json.`);
        continue;
      }
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target.result);
          applyProfileData(data);
          openPreview(data);
        } catch (err) {
          alert(`❌ Error al leer "${file.name}": ${err.message}`);
        }
      };
      reader.readAsText(file);
    }
  };
  input.click();
}

function applyProfileData(data) {
  document.getElementById('apellido-nombre').value = data.titular?.apellidoNombre || '';
  document.getElementById('tipo-documento').value = data.titular?.tipoDocumento || 'DNI';
  document.getElementById('nro-documento').value = data.titular?.nroDocumento || '';
  document.getElementById('sexo').value = data.titular?.sexo || 'F';
  document.getElementById('fecha-nacimiento').value = data.titular?.fechaNacimiento || '';
  document.getElementById('estado-civil').value = data.titular?.estadoCivil || 'Soltero';
  document.getElementById('nacionalidad').value = data.titular?.nacionalidad || '';
  document.getElementById('tel1').value = data.titular?.tel1 || '';
  document.getElementById('tel2').value = data.titular?.tel2 || '';
  document.getElementById('domicilio-calle').value = data.titular?.domicilio?.calle || '';
  document.getElementById('domicilio-altura').value = data.titular?.domicilio?.altura || '';
  document.getElementById('domicilio-piso').value = data.titular?.domicilio?.piso || '';
  document.getElementById('domicilio-entre').value = data.titular?.domicilio?.entreCalles || '';
  document.getElementById('domicilio-cp').value = data.titular?.domicilio?.cp || '';
  document.getElementById('domicilio-localidad').value = data.titular?.domicilio?.localidad || '';
  document.getElementById('domicilio-partido').value = data.titular?.domicilio?.partido || '';
  document.getElementById('domicilio-provincia').value = data.titular?.domicilio?.provincia || '';
  document.getElementById('lugar-trabajo').value = data.laboral?.lugarTrabajo || '';
  document.getElementById('cuit').value = data.laboral?.cuit || '';
  document.getElementById('tel-trabajo').value = data.laboral?.telTrabajo || '';
  document.getElementById('domicilio-laboral-calle').value = data.laboral?.domicilioLaboral?.calle || '';
  document.getElementById('domicilio-laboral-altura').value = data.laboral?.domicilioLaboral?.altura || '';
  document.getElementById('domicilio-laboral-localidad').value = data.laboral?.domicilioLaboral?.localidad || '';
  document.getElementById('domicilio-laboral-cp').value = data.laboral?.domicilioLaboral?.cp || '';
  document.getElementById('domicilio-laboral-partido').value = data.laboral?.domicilioLaboral?.partido || '';
  document.getElementById('domicilio-laboral-provincia').value = data.laboral?.domicilioLaboral?.provincia || '';
  document.getElementById('aclaracion').value = data.aclaracion || '';

  state.familiares = data.familiares || [];
  renderFamilyTable();

  if (data.fichaNumber) {
    state.fichaNumber = data.fichaNumber;
    document.getElementById('ficha-number').textContent = data.fichaNumber;
  }
  if (data.fecha) {
    document.getElementById('fecha-solicitud').value = data.fecha;
  }
  if (data.tipoTramite) {
    const radio = document.querySelector('input[name="tipo-tramite"][value="' + data.tipoTramite + '"]');
    if (radio) radio.checked = true;
  }
  saveState();
  showSummaryModal();
}

// ============ NUEVO PERFIL ============
function nuevoPerfil() {
  // 1. Limpiar todos los campos del formulario
  const inputs = document.querySelectorAll('input[id], select[id], textarea[id]');
  inputs.forEach(el => {
    el.value = '';
  });

  // 2. Reiniciar el stepper a paso 1
  state.currentStep = 1;
  updateStepper();
  showStep(1);

  // 3. Generar nuevo número de ficha
  state.fichaNumber = generateFichaNumber();
  document.getElementById('ficha-number').textContent = state.fichaNumber;

  // 4. Reiniciar la tabla de familiares
  state.familiares = [];
  renderFamilyTable();

  // 5. Limpiar el estado guardado
  saveState();

  // 6. Cerrar cualquier modal abierto
  const overlay = document.getElementById('btn-cancel-summary');
  if (overlay) overlay.style.display = 'none';

  // 7. Mostrar resultado
  console.log('[DEBUG] Nuevo perfil iniciado - Paso 1');
  alert('✅ Nuevo perfil creado.\nReapareció el formulario en el paso 1. ¡Ingresá los datos del cliente!');
}

// ============ DRAG & DROP PARA ARCHIVOS JSON ============
const dropZone = document.getElementById('drop-zone');

// Eventos del drag & drop
dropZone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});

dropZone.addEventListener('dragleave', (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
});

dropZone.addEventListener('drop', async (e) => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const files = e.dataTransfer.files;
  if (!files.length) return;
  await handleFiles(files);
});

// Click en el drop zone = también sirve como selector de archivo
dropZone.addEventListener('click', () => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.multiple = true;
  input.onchange = (e) => {
    if (e.target.files.length) handleFiles(e.target.files);
  };
  input.click();
});

// Función principal para manejar archivos
async function handleFiles(files) {
  for (const file of files) {
    if (!file.name.endsWith('.json')) {
      alert(`⚠️ El archivo "${file.name}" no es un JSON. Solo se aceptan archivos .json.`);
      continue;
    }
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      applyProfileData(data);
      closePreview();
      showDropZoneMessage(`✅ Perfil "${data.titular?.apellidoNombre || 'Sin nombre'}"`);
    } catch (err) {
      alert(`❌ Error al leer "${file.name}":\n${err.message}`);
    }
  }
}

// Mostrar mensaje en el drop zone
function showDropZoneMessage(msg) {
  dropZone.innerHTML = `<p>✅ ${msg}</p><p style="font-size:12px; margin-top:4px;">Pulse "Importar Perfil (JSON)" para elegir otro archivo</p>`;
  setTimeout(() => {
    dropZone.innerHTML = `<p>💡 Arrastrá un archivo .json aquí u "Importar"</p>`;
  }, 3000);
}

// ============ PREVIEW DEL JSON ============
function openPreview(data) {
  const previewContent = document.getElementById('preview-content');
  previewContent.replaceChildren();

  const addSection = (title, fields) => {
    const section = document.createElement('section');
    section.className = 'profile-details-section';
    const heading = document.createElement('h4');
    heading.textContent = title;
    section.appendChild(heading);

    const grid = document.createElement('dl');
    grid.className = 'profile-details-grid';
    fields.forEach(([label, value]) => {
      const term = document.createElement('dt');
      term.textContent = label;
      const detail = document.createElement('dd');
      detail.textContent = value == null || value === '' ? '—' : String(value);
      grid.append(term, detail);
    });
    section.appendChild(grid);
    previewContent.appendChild(section);
  };

  const addressFields = (address, prefix = '') => [
    [`${prefix}Calle`, address?.calle],
    [`${prefix}Altura`, address?.altura],
    [`${prefix}Piso`, address?.piso],
    [`${prefix}Entre calles`, address?.entreCalles],
    [`${prefix}Código postal`, address?.cp],
    [`${prefix}Localidad`, address?.localidad],
    [`${prefix}Partido`, address?.partido],
    [`${prefix}Provincia`, address?.provincia],
  ];

  addSection('Datos de la ficha', [
    ['N° de ficha', data.fichaNumber],
    ['Fecha', data.fecha],
    ['Tipo de trámite', data.tipoTramite],
  ]);
  addSection('Datos personales', [
    ['Apellido y nombre', data.titular?.apellidoNombre],
    ['Tipo de documento', data.titular?.tipoDocumento],
    ['N° de documento', data.titular?.nroDocumento],
    ['Sexo', data.titular?.sexo],
    ['Fecha de nacimiento', data.titular?.fechaNacimiento],
    ['Estado civil', data.titular?.estadoCivil],
    ['Nacionalidad', data.titular?.nacionalidad],
    ['Teléfono 1', data.titular?.tel1],
    ['Teléfono 2', data.titular?.tel2],
    ...addressFields(data.titular?.domicilio),
  ]);
  addSection('Datos laborales', [
    ['Lugar de trabajo', data.laboral?.lugarTrabajo],
    ['CUIT', data.laboral?.cuit],
    ['Teléfono laboral', data.laboral?.telTrabajo],
    ...addressFields(data.laboral?.domicilioLaboral, 'Domicilio laboral · '),
  ]);

  (data.familiares || []).forEach((familiar, index) => {
    addSection(`Familiar ${index + 1}`, [
      ['Parentesco', familiar.parentesco],
      ['Apellido y nombre', familiar.apellidoNombre],
      ['Fecha de nacimiento', familiar.fechaNacimiento],
      ['CUIL', familiar.cuil],
      ['CODEM / constancia', familiar.codem],
    ]);
  });
  addSection('Observaciones', [['Aclaración', data.aclaracion]]);
  addSection('Firma', [['Estado', data.firma ? 'Firma de demostración adjunta' : 'No adjunta']]);
  document.getElementById('preview-modal').style.display = 'flex';
}

function closePreview() {
  document.getElementById('preview-modal').style.display = 'none';
  document.getElementById('preview-content').innerHTML = '';
}

// Atajo para usar openPreview desde HTML
window.openPreview = openPreview;
window.closePreview = closePreview;

// ============ LISTA DE PERFILES ============
async function fetchProfiles() {
  try {
    const resp = await fetch(state.demoMode ? '/api/profiles?mode=demo' : '/api/profiles', {
      headers: state.demoMode ? {} : { 'Authorization': `Bearer ${state.sessionToken}` }
    });
    const data = await resp.json();
    if (resp.status === 401) {
      localStorage.removeItem('session_token');
      localStorage.removeItem('username');
      localStorage.removeItem('user_role');
      window.location.href = 'login.html';
      return false;
    }
    if (data.ok) {
      state.profiles = data.profiles || [];
      renderProfilesList();
      return true;
    }
    document.getElementById('profiles-tbody').innerHTML = '<tr><td colspan="4" style="text-align:center; color:#B91C1C;">No se pudo cargar la lista de demostración.</td></tr>';
    return false;
  } catch (e) {
    console.error('Error fetching profiles:', e);
    document.getElementById('profiles-tbody').innerHTML = '<tr><td colspan="4" style="text-align:center; color:#B91C1C;">No se pudo conectar para cargar los perfiles.</td></tr>';
    return false;
  }
}

function renderProfilesList() {
  const tbody = document.getElementById('profiles-tbody');
  const count = document.querySelector('.profiles-count');
  
  if (!state.profiles.length) {
    tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:#999;">No hay perfiles aún</td></tr>';
    count.textContent = '0 perfiles';
    return;
  }
  
  count.textContent = `${state.profiles.length} perfiles`;
  
  tbody.innerHTML = state.profiles.map(p => {
    const titular = p.titular?.apellidoNombre || 'Sin nombre';
    const fecha = p.fecha ? new Date(p.fecha).toLocaleDateString('es-AR') : '—';
    const profileId = JSON.stringify(p.id || p.fichaNumber).replace(/"/g, '&quot;');
    const actions = state.demoMode || state.userRole === 'viewer'
      ? `<button class="btn btn-sm btn-outline" onclick="viewProfile(${profileId})">👁️ Ver ficha completa</button>`
      : `
          <button class="btn btn-sm btn-outline" onclick="viewProfile(${profileId})">👁️ Ver</button>
          <button class="btn btn-sm btn-outline" onclick="openEditModal(${JSON.stringify(p).replace(/"/g, '&quot;')})">✏️ Editar</button>
          <button class="btn btn-sm btn-danger" onclick="deleteProfile(${profileId})">🗑️ Borrar</button>
        `;
    return `
      <tr>
        <td><strong>${p.fichaNumber || '—'}</strong></td>
        <td>${fecha}</td>
        <td>${titular}</td>
        <td class="actions">
          ${actions}
        </td>
      </tr>
    `;
  }).join('');
}

function closeProfilesList() {
  if (state.demoMode || state.userRole === 'viewer') {
    window.location.href = 'login.html';
    return;
  }
  document.getElementById('profiles-list').style.display = 'none';
}

function openProfilesList() {
  document.getElementById('profiles-list').style.display = 'flex';
  fetchProfiles();
}

function viewProfile(id) {
  const profile = state.profiles.find(item => (item.id || item.fichaNumber) === id);
  if (!profile) {
    alert('No se encontró el perfil solicitado.');
    return;
  }
  openPreview(profile);
}

function deleteProfile(id) {
  if (state.userRole !== 'admin') {
    alert('Tu cuenta solo permite consultar perfiles.');
    return;
  }

  if (!confirm(`¿Borrar el perfil ${id}?`)) return;
  
  const token = state.sessionToken;
  fetch(`/api/profiles/${id}`, {
    method: 'DELETE',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json'
    }
  }).then(async resp => {
    const data = await resp.json();
    if (data.ok) {
      alert('Perfil eliminado');
      fetchProfiles(); // Refrescar lista
    } else {
      alert(data.error || 'Error al eliminar');
    }
  });
}

function openReaderModal() {
  if (state.userRole !== 'admin') {
    alert('Solo la cuenta administradora puede crear lectores.');
    return;
  }
  document.getElementById('reader-error').hidden = true;
  document.getElementById('reader-modal').style.display = 'flex';
}

function closeReaderModal() {
  document.getElementById('reader-modal').style.display = 'none';
}

// Botón para abrir la lista
document.getElementById('btn-listar-perfiles').addEventListener('click', openProfilesList);
document.getElementById('btn-manage-readers').addEventListener('click', openReaderModal);
document.getElementById('reader-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const readerError = document.getElementById('reader-error');
  const submitButton = document.getElementById('reader-submit');
  readerError.hidden = true;

  if (state.userRole !== 'admin') {
    readerError.textContent = 'Solo la cuenta administradora puede crear lectores.';
    readerError.hidden = false;
    return;
  }

  submitButton.disabled = true;
  submitButton.textContent = 'Creando...';
  try {
    const response = await fetch('/api/register', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${state.sessionToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        username: document.getElementById('reader-username').value,
        password: document.getElementById('reader-password').value
      })
    });
    const data = await response.json();
    if (!response.ok || !data.ok) {
      readerError.textContent = data.error || 'No se pudo crear la cuenta lectora.';
      readerError.hidden = false;
      return;
    }

    alert(`Cuenta lectora "${data.username}" creada.`);
    document.getElementById('reader-form').reset();
    closeReaderModal();
  } catch (error) {
    console.error('Error creando cuenta lectora:', error);
    readerError.textContent = 'No se pudo conectar para crear la cuenta.';
    readerError.hidden = false;
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = 'Crear lector';
  }
});
document.getElementById('btn-nuevo-perfil').addEventListener('click', () => {
  // Verificar que haya sesión
  if (state.sessionToken && state.userRole === 'admin') {
    // Cerrar la lista si está abierta
    closeProfilesList();
    // Continuar con el nuevo perfil (la lógica está en app.js original)
    // Acá se puede reutilizar la función existente de app.js
  } else {
    alert('Tu cuenta solo permite consultar perfiles.');
  }
});

// ============ INTEGRACIÓN CON LOGIN/REGISTER ============
// Estos se definen en login.html y register.html, pero los exportamos aquí también
window.openProfilesList = openProfilesList;
window.closeProfilesList = closeProfilesList;
window.fetchProfiles = fetchProfiles;
window.renderProfilesList = renderProfilesList;
