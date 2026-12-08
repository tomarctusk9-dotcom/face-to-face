# FaceToFace

Red social construida con React, Vite y un servidor Node.js que sirve el API y el frontend compilado en un solo puerto.

## Desarrollo local

```bash
npm install
npm run dev          # frontend en http://localhost:5173
npm run server       # servidor API en http://localhost:3001 (en otra terminal)
```

Copia `.env.example` a `.env` y rellena las variables antes de arrancar el servidor.

## Despliegue en Render

1. Sube este repositorio a GitHub.
2. En Render, crea un Web Service conectado al repo.
3. Build Command: `npm install && npm run build`
4. Start Command: `npm run start`
5. Variables de entorno:
   - `DATABASE_URL`: URL de conexión de Supabase (Project Settings → Database → Connection string)
   - `JWT_SECRET`: pulsa "Generate" en Render
   - `FRONTEND_ORIGIN`: la URL pública de Render tras el primer despliegue

La base de datos vive en Supabase, así que los datos persisten aunque el servidor gratuito de Render se reinicie.
