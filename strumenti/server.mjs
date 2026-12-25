// Prova in locale: node strumenti/server.mjs [porta] [cartella]
// Serve docs/ sotto /vangelo-app/, come farà GitHub Pages.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const DOCS = process.argv[3] ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const BASE = '/vangelo-app/';
const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.png': 'image/png' };
const porta = Number(process.argv[2] ?? 8137);

createServer(async (q, r) => {
  const { pathname } = new URL(q.url, 'http://x');
  if (!pathname.startsWith(BASE)) return r.writeHead(302, { Location: BASE }).end();
  const file = normalize(decodeURIComponent(pathname.slice(BASE.length)) || 'index.html');
  if (file.startsWith('..')) return r.writeHead(403).end();
  try {
    const dati = await readFile(join(DOCS, file));
    r.writeHead(200, { 'Content-Type': TIPI[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'max-age=600' }).end(dati);
  } catch { r.writeHead(404).end('Non trovato'); }
}).listen(porta, '127.0.0.1', () => console.log(`http://localhost:${porta}${BASE}`));
