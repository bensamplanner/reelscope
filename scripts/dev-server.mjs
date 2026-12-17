import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
export const DIST_DIR = path.join(ROOT_DIR, 'dist');
export const HOST = '127.0.0.1';

const CLEAN_REWRITES = new Map([
  ['/', '/index.html'],
  ['/movies', '/movies.html'],
  ['/movie', '/movie.html'],
  ['/series', '/series.html'],
  ['/series-detail', '/series-detail.html'],
  ['/bongo-movies', '/bongo-movies.html'],
  ['/analysis', '/analysis.html'],
  ['/article', '/article.html'],
  ['/about', '/about.html'],
  ['/admin/login', '/admin/login.html'],
  ['/admin/dashboard', '/admin/dashboard.html'],
]);

const BLOCKED_TOP_SEGMENTS = new Set([
  'supabase',
  'netlify',
  'scripts',
  'node_modules',
  'readme.md',
  'netlify.toml',
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function parsePort(rawPort = process.env.PORT) {
  if (rawPort === undefined || rawPort === '') return 4173;
  const parsed = Number(rawPort);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 65535) {
    throw new Error(`Invalid PORT value: ${rawPort}`);
  }
  return parsed;
}

export async function assertDistDirectory(distDir = DIST_DIR) {
  let stat;
  try {
    stat = await fs.lstat(distDir);
  } catch {
    throw new Error(
      `Missing dist/ directory at "${distDir}". Build the public bundle first by running: node scripts/build-public.mjs`
    );
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) {
    throw new Error(
      `Invalid dist/ path at "${distDir}". Rebuild the public directory first by running: node scripts/build-public.mjs`
    );
  }
  return await fs.realpath(distDir);
}

export function resolveSafePath(rawPathname, distDir = DIST_DIR) {
  if (typeof rawPathname !== 'string' || !rawPathname.startsWith('/')) {
    return { ok: false, status: 400 };
  }

  let decoded;
  try {
    decoded = decodeURIComponent(rawPathname);
  } catch {
    return { ok: false, status: 400 };
  }

  // Reject null bytes and ASCII control characters
  if (/[\x00-\x1f\x7f]/.test(decoded)) {
    return { ok: false, status: 400 };
  }

  // Reject backslashes (Windows separator / traversal evasion)
  if (rawPathname.includes('\\') || decoded.includes('\\')) {
    return { ok: false, status: 404 };
  }

  const rawSegments = decoded.split('/').filter(Boolean);
  for (const seg of rawSegments) {
    if (seg === '.' || seg === '..' || seg.startsWith('.')) {
      return { ok: false, status: 404 };
    }
  }
  if (rawSegments.length > 0 && BLOCKED_TOP_SEGMENTS.has(rawSegments[0].toLowerCase())) {
    return { ok: false, status: 404 };
  }

  let cleanPath = decoded;
  if (cleanPath.length > 1 && cleanPath.endsWith('/')) {
    cleanPath = cleanPath.slice(0, -1);
  }

  const rewritten = CLEAN_REWRITES.get(cleanPath) || cleanPath;
  const relTarget = rewritten.replace(/^\/+/, '');
  if (!relTarget) {
    return { ok: false, status: 404 };
  }

  const resolvedDist = path.resolve(distDir);
  const target = path.resolve(resolvedDist, relTarget);
  const rel = path.relative(resolvedDist, target);

  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
    return { ok: false, status: 404 };
  }

  const relSegments = rel.split(path.sep);
  if (relSegments.some((seg) => !seg || seg === '.' || seg === '..' || seg.startsWith('.'))) {
    return { ok: false, status: 404 };
  }

  return { ok: true, filePath: target };
}

async function send404(res, distDir) {
  const fallback404 = path.join(distDir, '404.html');
  try {
    const stat = await fs.lstat(fallback404);
    if (!stat.isSymbolicLink() && stat.isFile()) {
      const html404 = await fs.readFile(fallback404);
      res.writeHead(404, {
        'Content-Type': 'text/html; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
      });
      res.end(html404);
      return;
    }
  } catch {
    // Fall through to plain text 404
  }
  res.writeHead(404, {
    'Content-Type': 'text/plain; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end('404 — Not Found');
}

export function createDevServer({ distDir = DIST_DIR, distRealDir, port = parsePort() } = {}) {
  return http.createServer(async (req, res) => {
    try {
      const rawUrl = req.url || '/';
      if (rawUrl.startsWith('//')) {
        await send404(res, distDir);
        return;
      }

      let reqUrl;
      try {
        reqUrl = new URL(rawUrl, `http://${HOST}:${port}`);
      } catch {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Bad Request');
        return;
      }

      const pathname = reqUrl.pathname;

      if (pathname === '/admin' || pathname === '/admin/') {
        res.writeHead(302, {
          Location: '/admin/login',
          'Cache-Control': 'no-store, max-age=0',
        });
        res.end();
        return;
      }

      if (pathname === '/.netlify/functions/public-config') {
        if (req.method !== 'GET') {
          res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8' });
          res.end(JSON.stringify({ error: 'Method not allowed.' }));
          return;
        }
        const supabaseUrl = process.env.SUPABASE_URL || '';
        const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || '';
        const configured = Boolean(supabaseUrl && supabaseAnonKey);
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(JSON.stringify({ supabaseUrl, supabaseAnonKey, configured }));
        return;
      }

      const resolved = resolveSafePath(pathname, distDir);
      if (!resolved.ok) {
        if (resolved.status === 400) {
          res.writeHead(400, {
            'Content-Type': 'text/plain; charset=utf-8',
            'X-Content-Type-Options': 'nosniff',
          });
          res.end('Bad Request');
          return;
        }
        await send404(res, distDir);
        return;
      }

      let resolvedFile = resolved.filePath;
      let data;
      try {
        let stat = await fs.lstat(resolvedFile);
        if (stat.isSymbolicLink()) {
          await send404(res, distDir);
          return;
        }
        if (stat.isDirectory()) {
          resolvedFile = path.join(resolvedFile, 'index.html');
          stat = await fs.lstat(resolvedFile);
          if (stat.isSymbolicLink()) {
            await send404(res, distDir);
            return;
          }
        }
        if (!stat.isFile()) {
          await send404(res, distDir);
          return;
        }

        const realFile = await fs.realpath(resolvedFile);
        const realRoot = distRealDir || (await fs.realpath(distDir));
        const realRel = path.relative(realRoot, realFile);
        if (!realRel || realRel.startsWith('..') || path.isAbsolute(realRel)) {
          await send404(res, distDir);
          return;
        }

        data = await fs.readFile(realFile);
      } catch {
        await send404(res, distDir);
        return;
      }

      const ext = path.extname(resolvedFile).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const headers = {
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
      };
      if (pathname === '/admin/login' || pathname === '/admin/dashboard' || pathname.startsWith('/admin/')) {
        headers['Cache-Control'] = 'no-store, max-age=0';
      }

      res.writeHead(200, headers);
      res.end(data);
    } catch {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Internal Server Error');
    }
  });
}

async function start() {
  const port = parsePort();
  const distRealDir = await assertDistDirectory(DIST_DIR);
  const server = createDevServer({ distDir: DIST_DIR, distRealDir, port });
  server.listen(port, HOST, () => {
    console.log(`ReelScope dev server running from dist/ at http://${HOST}:${port}`);
  });
}

const isEntrypoint = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isEntrypoint) {
  start().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
