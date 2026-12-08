export function formatPrice(value: number): string {
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value);
}

export function timeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return 'justo ahora';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `hace ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `hace ${days} d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 4) return `hace ${weeks} sem`;
  const months = Math.floor(days / 30);
  if (months < 12) return `hace ${months} mes`;
  const years = Math.floor(days / 365);
  return `hace ${years} año${years > 1 ? 's' : ''}`;
}

export function getInitials(name: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return name.substring(0, 2).toUpperCase();
}

export function getAvatarUrl(avatarUrl: string, displayName: string): string {
  if (avatarUrl) return avatarUrl;
  const name = displayName || '?';
  const encoded = encodeURIComponent(name);
  const colors = ['1d4ed8', '059669', 'd97706', 'dc2626', '7c3aed', '0891b2'];
  const colorIndex = name.charCodeAt(0) % colors.length;
  const color = colors[colorIndex];
  return `https://ui-avatars.com/api/?name=${encoded}&background=${color}&color=fff&size=200&bold=true`;
}

export function translateErrorMessage(message: string): string {
  const normalized = message.trim().toLowerCase();

  if (normalized === 'user already registered') return 'Este número de celular ya está registrado';
  if (normalized === 'invalid login credentials') return 'Celular o contraseña incorrectos';
  if (normalized.includes('jwt') && normalized.includes('expired')) return 'Tu sesión ha caducado. Inicia sesión de nuevo.';
  if (normalized === 'failed to fetch' || normalized === 'network error' || normalized === 'networkerror') {
    return 'No se pudo conectar con el servidor. Inténtalo de nuevo.';
  }

  return message;
}
