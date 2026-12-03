// QA only: the local stacks run without edge-runtime, so this gateway runs the real delete-account
// function source with Node and forwards everything else (including Realtime) to the stack API.
// node .work/stacks/functions-gateway.mjs <runId> <listenPort>
import { createServer, request as forward } from 'node:http';
import { connect } from 'node:net';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const [runId = 'gcd-test', port = '54506'] = process.argv.slice(2);
const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '..', '..');
const creds = JSON.parse(readFileSync(resolve(root, '.work/qa', runId, 'credentials.private.json'), 'utf8'));
const upstream = new URL(creds.apiUrl);
if (upstream.hostname !== '127.0.0.1') throw new Error('LOOPBACK_ONLY');

const env = { SUPABASE_URL: creds.apiUrl.replace(/\/$/, ''), SUPABASE_ANON_KEY: creds.anonKey, SUPABASE_SERVICE_ROLE_KEY: creds.serviceRoleKey };
let handler;
globalThis.Deno = { env: { get: key => env[key] }, serve: fn => { handler = fn; } };
await import(pathToFileURL(resolve(root, 'supabase/functions/delete-account/index.ts')).href);

const server = createServer(async (incoming, outgoing) => {
  if (incoming.url.startsWith('/functions/v1/delete-account')) {
    const chunks = [];
    for await (const chunk of incoming) chunks.push(chunk);
    const request = new Request(`http://127.0.0.1:${port}${incoming.url}`, {
      method: incoming.method, headers: incoming.headers, body: ['GET', 'HEAD'].includes(incoming.method) ? undefined : Buffer.concat(chunks),
    });
    const response = await handler(request);
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
    console.log(`delete-account -> ${response.status}`);
    return;
  }
  const proxied = forward({ hostname: upstream.hostname, port: upstream.port, path: incoming.url, method: incoming.method, headers: incoming.headers }, answer => {
    outgoing.writeHead(answer.statusCode, answer.headers);
    answer.pipe(outgoing);
  });
  proxied.on('error', () => { outgoing.writeHead(502).end(); });
  incoming.pipe(proxied);
});
server.on('upgrade', (incoming, socket, head) => {
  const target = connect(Number(upstream.port), upstream.hostname, () => {
    const lines = [`${incoming.method} ${incoming.url} HTTP/1.1`];
    for (let i = 0; i < incoming.rawHeaders.length; i += 2) lines.push(`${incoming.rawHeaders[i]}: ${incoming.rawHeaders[i + 1]}`);
    target.write(`${lines.join('\r\n')}\r\n\r\n`);
    if (head.length) target.write(head);
    socket.pipe(target).pipe(socket);
  });
  target.on('error', () => socket.destroy());
  socket.on('error', () => target.destroy());
});
server.listen(Number(port), '127.0.0.1', () => console.log(`functions gateway ${port} -> ${creds.apiUrl} (${runId})`));
