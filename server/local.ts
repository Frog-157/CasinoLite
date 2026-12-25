import { createServer, type IncomingMessage } from 'node:http';
import { mkdirSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openTableDatabase } from './sqlite.js';
import { visitorTable } from './visitor.js';

const root = fileURLToPath(new URL('../public/', import.meta.url));
// Keep game requests, fonts, scripts, images and audio on this local server.
const policy = [
  "default-src 'self'", "connect-src 'self'", "base-uri 'none'",
  "object-src 'none'", "form-action 'none'", "frame-ancestors 'none'"
].join('; ');
const mime: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg', '.bin': 'application/octet-stream', '.txt': 'text/plain; charset=utf-8'
};

// Resolve URLs against an inventory of shipped assets, never against the database directory.
const assets = new Map<string, string>();
for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile() || !mime[extname(entry.name)]) continue;
  const path = join(entry.parentPath, entry.name);
  assets.set('/' + relative(root, path).split(sep).join('/'), path);
}

async function table(req: IncomingMessage, url: URL, db: ReturnType<typeof openTableDatabase>) {
  if (req.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 256) return Response.json({ error: 'invalid_request' }, { status: 400 });
    chunks.push(chunk);
  }
  const headers = new Headers();
  for (const key of ['content-type', 'cookie', 'sec-fetch-site']) {
    const value = req.headers[key];
    if (typeof value === 'string') headers.set(key, value);
  }
  const request = new Request(url, { method: 'POST', headers, body: Buffer.concat(chunks) });
  return visitorTable(request, db, null);
}

export function createLocalServer(filename = ':memory:') {
  const db = openTableDatabase(filename);
  const server = createServer(async (req, res) => {
    try {
      const host = '127.0.0.1:' + req.socket.localPort;
      if (req.headers.host !== host && req.headers.host !== 'localhost:' + req.socket.localPort) {
        return res.writeHead(403).end();
      }
      const url = new URL(req.url || '/', 'http://' + host);
      if (url.pathname === '/api/table') {
        const response = await table(req, url, db);
        const bytes = Buffer.from(await response.arrayBuffer());
        return res.writeHead(response.status, Object.fromEntries(response.headers)).end(bytes);
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      }
      const file = assets.get(url.pathname === '/' ? '/index.html' : url.pathname);
      if (!file) return res.writeHead(404).end();
      const body = await readFile(file);
      if (extname(file) === '.html') res.setHeader('Content-Security-Policy', policy);
      res.writeHead(200, {
        'Content-Type': mime[extname(file)],
        'Content-Length': body.length,
        'X-Content-Type-Options': 'nosniff'
      }).end(req.method === 'HEAD' ? undefined : body);
    } catch {
      res.writeHead(500).end();
    }
  });
  server.on('close', () => db.conn.close());
  return server;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const data = fileURLToPath(new URL('../.data/', import.meta.url));
  mkdirSync(data, { recursive: true });
  const port = Number(process.env.PORT || 3000);
  createLocalServer(join(data, 'casino.sqlite')).listen(port, '127.0.0.1', () => {
    console.log('Casino Lite is running at http://127.0.0.1:' + port);
  });
}
