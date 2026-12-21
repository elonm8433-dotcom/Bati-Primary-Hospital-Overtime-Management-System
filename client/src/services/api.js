const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';
let token = localStorage.getItem('bati_token') || '';

export function setToken(value) {
  token = value || '';
  if (token) localStorage.setItem('bati_token', token);
  else localStorage.removeItem('bati_token');
}
export function getToken() { return token; }

async function parseResponse(response) {
  const contentType = response.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) {
    const message = typeof data === 'object' ? data.message : data;
    const error = new Error(message || `Request failed (${response.status}).`);
    error.status = response.status;
    error.details = data?.details;
    throw error;
  }
  return data;
}

export async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !(options.body instanceof FormData) && typeof options.body !== 'string') {
    headers.set('Content-Type', 'application/json');
    options = { ...options, body: JSON.stringify(options.body) };
  }
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  return parseResponse(response);
}

export async function downloadFile(path, fileName, options = {}) {
  const headers = new Headers(options.headers || {});
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!response.ok) return parseResponse(response);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName || response.headers.get('content-disposition')?.match(/filename="?([^";]+)"?/i)?.[1] || 'download';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  return { success: true };
}

export const queryString = (params) => new URLSearchParams(Object.entries(params).filter(([, value]) => value !== '' && value !== undefined && value !== null)).toString();
