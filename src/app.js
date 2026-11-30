import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './database.js';
import { parseUserList, resolveUser } from './auth.js';
import { HttpError } from './errors.js';
import { createRepository } from './repository.js';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// En producción Nginx sirve /content y /media directamente; aquí también se sirven para desarrollo.
function staticDirs(mediaDir) {
  return [
    { prefix: '/shared/', dir: path.join(projectRoot, 'shared') },
    { prefix: '/media/', dir: mediaDir },
    { prefix: '/', dir: path.join(projectRoot, 'public') },
  ];
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ogg': 'audio/ogg',
};

// connect-src incluye 'self' (API). media-src para los audios. Sin scripts en línea.
const SECURITY_HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; media-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
};

const MAX_BODY_BYTES = 512 * 1024;

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'La petición es demasiado grande.');
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'El cuerpo de la petición no contiene JSON válido.');
  }
}

function resolveStatic(dirs, relativePath) {
  for (const { prefix, dir } of dirs) {
    if (!relativePath.startsWith(prefix)) continue;
    let requested;
    try {
      requested = decodeURIComponent(relativePath.slice(prefix.length));
    } catch {
      return null;
    }
    const filePath = path.resolve(dir, requested || 'index.html');
    if (filePath !== dir && !filePath.startsWith(dir + path.sep)) return null;
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) return filePath;
    return null;
  }
  return null;
}

function serveStatic(res, dirs, relativePath) {
  const filePath = resolveStatic(dirs, relativePath);
  if (!filePath) return false;
  const extension = path.extname(filePath).toLowerCase();
  const content = fs.readFileSync(filePath);
  // Los archivos con hash en el nombre (contenido compilado, audios) no cambian nunca.
  const immutable = /\.[0-9a-f]{8,}\.(json|ogg|webp)$/.test(filePath) || relativePath.startsWith('/media/');
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    'Content-Type': MIME_TYPES[extension] || 'application/octet-stream',
    'Content-Length': content.length,
    'Cache-Control': extension === '.html' || relativePath.endsWith('manifest.json') || relativePath === '/sw.js'
      ? 'no-store'
      : immutable ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  res.end(content);
  return true;
}

export function createApp(options = {}) {
  const db = options.db || openDatabase(options.databaseOptions);
  const repo = createRepository(db, { now: options.now });
  const dirs = staticDirs(options.mediaDir || process.env.MEDIA_DIR || path.join(projectRoot, 'media'));
  const authOptions = {
    devUser: options.auth?.devUser ?? null,
    allowedUsers: options.auth?.allowedUsers ?? parseUserList(process.env.APP_USERS),
  };

  // [método, ruta, handler({ user, body, query })] -> [status, payload]
  const routes = [
    ['GET', '/session', ({ user }) => [200, { user: user.username, displayName: user.display_name, settings: user.settings }]],
    ['PUT', '/settings', ({ user, body }) => [200, { settings: repo.updateSettings(user, body) }]],
    ['GET', '/state', ({ user, query }) => [200, repo.getState(user, Number.parseInt(query.get('since') ?? '0', 10))]],
    ['POST', '/sync', ({ user, body }) => [200, repo.sync(user, body)]],
    ['GET', '/export', ({ user }) => [200, repo.exportUser(user)]],
    // Borra todo el progreso. Pide una confirmación explícita en el cuerpo para que no se dispare por error.
    ['POST', '/reset', ({ user, body }) => {
      if (body.confirm !== 'empezar-de-cero') throw new HttpError(400, 'Falta la confirmación para borrar el progreso.');
      return [200, repo.resetProgress(user)];
    }],
  ];

  async function handleApi(req, res, route, query) {
    const method = req.method;
    if (route === '/health' && method === 'GET') return sendJson(res, 200, { ok: true });

    const username = resolveUser(req, authOptions);
    if (!username) throw new HttpError(401, 'Necesitas iniciar sesión.');
    const user = repo.ensureUser(username);

    let pathMatched = false;
    for (const [routeMethod, routePath, handler] of routes) {
      if (routePath !== route) continue;
      pathMatched = true;
      if (routeMethod !== method) continue;
      const body = method === 'GET' ? {} : await readJsonBody(req);
      if (body === null || typeof body !== 'object' || Array.isArray(body)) {
        throw new HttpError(400, 'El cuerpo de la petición debe ser un objeto JSON.');
      }
      const [status, payload] = await handler({ user, body, query });
      return sendJson(res, status, payload);
    }
    if (pathMatched) throw new HttpError(405, 'Método no permitido.');
    throw new HttpError(404, 'API no encontrada.');
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      const { pathname } = url;
      if (pathname === '/api' || pathname.startsWith('/api/')) {
        return await handleApi(req, res, pathname.slice('/api'.length) || '/', url.searchParams);
      }
      if ((req.method === 'GET' || req.method === 'HEAD') && serveStatic(res, dirs, pathname)) return;
      throw new HttpError(404, 'Ruta no encontrada.');
    } catch (error) {
      // Los HttpError son intencionados y su mensaje es para la persona; el resto se oculta.
      const expected = error instanceof HttpError;
      const status = expected ? error.status : 500;
      if (!expected) console.error(error);
      if (res.headersSent) return res.destroy();
      sendJson(res, status, { error: expected ? error.message : 'Error interno del servidor.', ...(expected && error.details ? error.details : {}) });
    }
  });

  server.on('close', () => {
    if (!options.db) db.close();
  });

  return { server, db, repo };
}
