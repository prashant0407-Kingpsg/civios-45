let authTokenMemory: string | null = null;
const guestSessionMemory = `gst_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;

export function setApiAuthToken(token: string | null): void {
  authTokenMemory = token;
}

export function getApiAuthToken(): string | null {
  return authTokenMemory;
}

export function getGuestSessionHeader(): string {
  return guestSessionMemory;
}

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('x-guest-session', guestSessionMemory);
  if (authTokenMemory) {
    headers.set('Authorization', `Bearer ${authTokenMemory}`);
  }
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();

  if (!res.ok) {
    const message =
      typeof data === 'object' && data !== null && 'error' in data && typeof data.error === 'string'
        ? data.error
        : `Request failed (${res.status})`;
    throw new Error(message);
  }

  return data as T;
}
