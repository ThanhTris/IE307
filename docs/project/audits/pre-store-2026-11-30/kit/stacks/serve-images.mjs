// QA only: serve .work/dish-images on 127.0.0.1:54630 for the local stacks.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, relative, extname, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', 'dish-images');
const types = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png' };

createServer(async (request, response) => {
  const path = resolve(root, '.' + decodeURIComponent(new URL(request.url, 'http://x').pathname));
  const inside = relative(root, path);
  if (!inside || inside.startsWith('..') || isAbsolute(inside) || !types[extname(path)]) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(path);
    response.writeHead(200, { 'content-type': types[extname(path)], 'content-length': body.length });
    response.end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(54630, '127.0.0.1', () => console.log('dish images on http://127.0.0.1:54630'));
