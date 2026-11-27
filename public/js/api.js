// Llamadas a la API con los mismos criterios que repartos-app:
// - redirect:'manual' para detectar que Authelia quiere login (respuesta 'opaqueredirect');
// - errores tipados para que la cola offline sepa si reintentar, esperar al login o descartar.
export class OfflineError extends Error {}
export class SessionExpiredError extends Error {}
export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `Error ${status}`);
    this.status = status;
    this.body = body;
  }
}

export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(`api${path}`, {
      method,
      redirect: 'manual',
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(method === 'GET' ? 10_000 : 15_000),
    });
  } catch {
    throw new OfflineError('Sin conexión');
  }
  if (res.type === 'opaqueredirect' || res.status === 401 || res.status === 403) {
    throw new SessionExpiredError('Sesión caducada');
  }
  let payload = null;
  try {
    payload = await res.json();
  } catch {
    // Authelia u otro intermediario devolvió HTML: lo tratamos como sesión caducada.
    if (res.ok) throw new SessionExpiredError('Respuesta inesperada');
  }
  if (!res.ok) throw new ApiError(res.status, payload);
  return payload;
}
