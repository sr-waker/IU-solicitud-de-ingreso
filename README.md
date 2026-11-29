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

Los perfiles reales requieren iniciar sesión. La cuenta administradora puede crear lectores desde **Cuentas lectoras**. Los lectores ven fichas completas, pero no pueden crear, editar ni borrar; la API aplica estos permisos además de ocultar las acciones en pantalla. El botón **Entrar sin login** abre una demostración con perfiles ficticios, sin consultar los perfiles reales.

### 1. Crear la cuenta administradora inicial

Solo si todavía no existe una cuenta administradora, abrir `register.html` y elegir usuario y contraseña. El primer registro crea el administrador; a partir de entonces, solo un administrador autenticado puede crear cuentas lectoras.
```bash
# También se puede configurar la primera cuenta por API:
curl -X POST https://tu-app.vercel.app/api/register \
  -H "Content-Type: application/json" \
  -d '{"username":"operador1","password":"tu_contraseña"}'
```

Si ya existe una cuenta admin y no conocés su contraseña, no se puede recuperarla. En una terminal local interactiva, ejecutá `node scripts/reset-admin.js`: el comando crea un nuevo admin, desactiva el anterior, convierte contraseñas antiguas a hash y revoca las sesiones locales. La contraseña nueva se solicita sin mostrarla. Luego desplegá el cambio en `data/users.json`. Si `OSCEARA_USERS` está configurada en Vercel, quitála o reemplazá su valor antes del despliegue para evitar que vuelva a habilitar la cuenta anterior.

### 2. Iniciar sesión
```bash
curl -X POST https://tu-app.vercel.app/api/login \
  -H "Content-Type: application/json" \
  -d '{"username":"operador1","password":"tu_contraseña"}'
# Respuesta: { "ok": true, "token": "abc123...", "username": "operador1", "role": "admin", "fecha": "..." }
```

### 3. Agregar cuentas lectoras

Iniciar sesión como administrador, abrir **Cuentas lectoras** e ingresar usuario y contraseña inicial (mínimo 8 caracteres). La API asigna el rol de lector y guarda las contraseñas nuevas con hash; no acepta un rol enviado por el navegador. No compartir las credenciales de administrador.

### 4. Usar la app con sesión
```bash
# Guardar el token y usarlo en las peticiones
curl -H "Authorization: Bearer abc123..." https://tu-app.vercel.app/api/profiles
```

## Compartir perfiles entre empleados

### Modo online (recomendado)
- Los empleados inician sesión con cuentas lectoras creadas por el administrador
- Los perfiles se guardan en el servidor y se comparten en la **Lista de Perfiles**
- Los empleados pueden ver las fichas completas, pero no crear, editar ni borrar perfiles
- Solo el administrador conserva los permisos de modificación

### Modo offline (fallback)
- Si no hay conexión, usar **Exportar/Importar JSON** como antes
- El `localStorage` mantiene el borrador en el navegador

> **Persistencia en Vercel:** los archivos JSON locales no son almacenamiento persistente en funciones serverless. Para conservar perfiles y cuentas lectoras tras reinicios o nuevos despliegues, conectar una base de datos antes del uso de producción.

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

1. **El trabajador abre la web** → inicia sesión en `login.html`
2. **Ingresa usuario/contraseña** → accede a `index.html` y a los perfiles
3. **Crea el perfil** → guarda en el servidor (acción protect)
4. **Ver perfiles** → ve la lista compartida
5. **Edita/funciona** → solo con sesión

## Notas importantes

- Los datos se almacenan en `data/` en el servidor
- En Vercel, el almacenamiento es **ephemeral** (se borra entre deploys)
- Para persistencia real, conectar `data/` a un servicio externo (Firebase, Supabase, etc.)
- La app es 100% offline en modo local (offline-first)
v2
