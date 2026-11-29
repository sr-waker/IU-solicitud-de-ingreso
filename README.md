# OSCEARA — Crear Perfil de Cliente (Sistema Web con Login)

## Estado actual del proyecto

```
OSCEARA_UI/
├── api/               # API de Vercel (login, register, perfiles)
├── data/              # Almacenamiento local (usuarios, sesiones, perfiles)
├── index.html         # Aplicación principal (stepper + formularios)
├── login.html         # Página de ingreso (usuario + contraseña)
├── register.html      # Registro de nueva cuenta
├── app.js             # Lógica con autenticación y API
├── styles.css         # Estilos (incluye lista de perfiles)
├── vercel.json        # Configuración de deploy
└── README.md          # Esta documentación
```

## ¿Qué hizo este audit?

- ✅ Eliminados archivos obsoletos: `main.py`, `build/`, `dist/`, `osceara_ui.exe`, `preview.html`, `osceara_ui.spec`, `PROYECTO UI OSCEARA/`
- ✅ Estructurado para Vercel (HTML/CSS/JS puro, sin dependencias)
- ✅ API de autenticación y CRUD de perfiles listos para desplegar

## Características

- **4 pasos** con barra de progreso y stepper visual
- **Datos Personales**: apellido, nombre, documento (DNI/LC/LE/Pasaporte), sexo (F/M/X), fecha de nacimiento, estado civil, contacto, domicilio real
- **Datos Laborales**: empresa/agencia, CUIT con máscara, teléfono laboral, domicilio laboral, checkbox "Copiar domicilio real"
- **Grupo Familiar**: tabla dinámica con "Agregar Familiar", advertencia CUIL/CODEM de ANSES, campo CODEM/Constancia
- **Firma digital** mediante canvas
- **Lista de perfiles**: ver todos los perfiles compartidos (ver diferente de crear/editar)

## Autenticación

### 1. Crear la primera cuenta (solo la primera vez)
```bash
# Abrir register.html en el navegador y crear usuario + contraseña
# O usar la API directamente:
curl -X POST https://tu-app.vercel.app/api/register \
  -H "Content-Type: application/json" \
  -d '{"username":"operador1","password":"tu_contraseña"}'
```

### 2. Iniciar sesión
```bash
curl -X POST https://tu-app.vercel.app/api/login \
  -H "Content-Type: application/json" \
  -d '{"username":"operador1","password":"tu_contraseña"}'
# Respuesta: { "ok": true, "token": "abc123...", "username": "operador1", "fecha": "..." }
```

### 3. Usar la app con sesión
```bash
# Guardar el token y usarlo en las peticiones
curl -H "Authorization: Bearer abc123..." https://tu-app.vercel.app/api/profiles
```

## Compartir perfiles entre 4 personas

### Modo online (recomendado)
- Cada trabajador inicia sesión con su cuenta
- Los perfiles se guardan en el servidor y se comparten en la **Lista de Perfiles**
- El trabajador puede **ver, crear, editar** perfiles (según permisos)

### Modo offline (fallback)
- Si no hay conexión, usar **Exportar/Importar JSON** como antes
- El `localStorage` mantiene el borrador en el navegador

## Deploy en Vercel (10 minutos)

### 1. Subir el proyecto a GitHub
```bash
cd C:\Users\Administrador\Desktop\OSCEARA_UI
git init
git add .
git commit -m "OSCEARA UI con login"
git branch -M main
git remote add origin https://github.com/tu-usuario/osceara-ui.git
git push -u origin main
```

### 2. Conectar a Vercel
- Ir a [vercel.com](https://vercel.com)
- Nuevo proyecto → conectar el repositorio `osceara-ui`
- Configuración automática:
  - Build Command: `npx vercel-build` o dejar vacío
  - Output Directory: `.` (raíz)
  - Install Command: `npm install` (o dejar vacío, es estático)

### 3. Variables de entorno (opcional)
- `VERCEL_URL`: URL de tu app en Vercel

### 4. Deploy
- Vercel detecta HTML/CSS/JS estático
- Deploy listo en ~2 minutos

## Flujo de trabajo con login

1. **El trabajador abre la web** → ve `login.html`
2. **Ingresa usuario/contraseña** → redirige a `index.html`
3. **Crea el perfil** → guarda en el servidor (acción protect)
4. **Ver perfiles** → ve la lista compartida
5. **Edita/funciona** → solo con sesión

## Notas importantes

- Los datos se almacenan en `data/` en el servidor
- En Vercel, el almacenamiento es **ephemeral** (se borra entre deploys)
- Para persistencia real, conectar `data/` a un servicio externo (Firebase, Supabase, etc.)
- La app es 100% offline en modo local (offline-first)
