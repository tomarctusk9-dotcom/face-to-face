// Configuración global: única fuente de verdad para la URL de la API,
// construcción de rutas y normalización de URLs/slugs.

const RAW_API_URL = import.meta.env.VITE_API_URL || '';

// Base de la API sin barra final (acepta '' para usar el mismo origen).
export const API_URL = RAW_API_URL.trim().replace(/\/+$/, '');

// Une la base con una ruta: apiUrl('/api/posts') -> "{API_URL}/api/posts".
// Nunca produce dobles barras ni funciona distinto en local vs producción.
export function apiUrl(path: string): string {
  const suffix = path.trim().replace(/^\/+/, '');
  return `${API_URL}/${suffix}`;
}

// Construye "/api/a/b/c" codificando cada segmento (ids seguros).
export function apiPath(...segments: (string | number)[]): string {
  return `/api/${segments.map((s) => encodeURIComponent(String(s))).join('/')}`;
}

// Construye "?a=1&b=2" ignorando valores vacíos/undefined/null.
export function buildQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return qs ? `?${qs}` : '';
}

// Convierte texto a slug: "Café con Leche" -> "cafe-con-leche".
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

// Normaliza rutas internas de la app: quita dobles barras, garantiza
// barra inicial y sin barra final. normalizeRoute('perfil//x/') -> '/perfil/x'.
export function normalizeRoute(path: string): string {
  const trimmed = path.trim();
  if (!trimmed) return '/';
  const withSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  const cleaned = withSlash.replace(/\/{2,}/g, '/').replace(/\/+$/, '');
  return cleaned || '/';
}

// Ruta de perfil siempre segura: codifica el id y normaliza la ruta.
export function profileRoute(id: string): string {
  return normalizeRoute(`/perfil/${encodeURIComponent(id)}`);
}

// Resuelve archivos públicos (respaldo, favicon) respetando la base si la hubiera.
export function assetUrl(path: string): string {
  const suffix = path.trim().replace(/^\/+/, '');
  return `/${suffix}`;
}
