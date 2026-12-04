import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';

import { createArchiveProxy } from './proxy.mjs';

async function listen(server, t) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  });
  return `http://127.0.0.1:${server.address().port}`;
}

async function setup(t, handler) {
  const root = await mkdtemp(join(tmpdir(), 'meta-info-proxy-'));
  const upstreamUrl = await listen(createServer(handler), t);
  const url = await listen(createArchiveProxy({ upstreamUrl, archiveDir: root }), t);
  t.after(() => rm(root, { recursive: true, force: true }));
  return { url, root };
}

async function post(url, body, headers = {}) {
  const outgoing = request(url, { method: 'POST', headers });
  const incoming = once(outgoing, 'response');
  outgoing.end(body);
  const [response] = await incoming;
  return response;
}

async function readBody(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

async function archivePath(root, response) {
  const id = response.headers['x-archive-request-id'];
  assert.match(id, /^[\da-f-]{36}$/);
  const [day] = await readdir(root);
  return join(root, day, id);
}

async function readMeta(path) {
  const metaPath = join(path, 'meta.json');
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      return JSON.parse(await readFile(metaPath, 'utf8'));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await delay(10);
    }
  }
  assert.fail('Archive metadata was not written');
}

test('archives long JSON and a compressed response with byte-for-byte fidelity', { timeout: 8000 }, async (t) => {
  const raw = Buffer.from(`{\n  "messages":[{"role":"user","content": "${'中文🙂'.repeat(1000)}"}]\n}`);
  const compressed = gzipSync(Buffer.from('{\n  "output": "保留格式🙂"\n}'));
  const seenByGateway = Promise.withResolvers();
  const { url, root } = await setup(t, async (req, res) => {
    seenByGateway.resolve({ body: await readBody(req), headers: req.headers });
    res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip' }).end(compressed);
  });

  const response = await post(`${url}/v1/chat/completions?key=test-query`, raw, {
    'content-type': 'application/json',
    'authorization': 'Bearer test-auth',
    'cookie': 'session=test-cookie',
    'x-archive-request-id': 'client-supplied-id',
  });
  assert.equal(response.statusCode, 200);
  assert.deepEqual(await readBody(response), compressed);
  const gateway = await seenByGateway.promise;
  assert.deepEqual(gateway.body, raw);
  assert.equal(gateway.headers.authorization, 'Bearer test-auth');
  assert.equal(gateway.headers['x-archive-request-id'], response.headers['x-archive-request-id']);

  const path = await archivePath(root, response);
  assert.deepEqual(await readFile(join(path, 'request.body')), raw);
  assert.deepEqual(await readFile(join(path, 'response.body')), compressed);
  const meta = await readMeta(path);
  assert.equal(meta.path, '/v1/chat/completions');
  assert.equal(meta.response_status, 200);
  assert.equal(meta.response_content_encoding, 'gzip');
  assert.equal(meta.request_complete, true);
  assert.equal(meta.response_complete, true);
  assert.doesNotMatch(JSON.stringify(meta), /test-query|test-auth|test-cookie|client-supplied-id/);
});

test('writes and forwards the first SSE event before the gateway finishes', { timeout: 8000 }, async (t) => {
  const first = Buffer.from('data: {"delta":"第一段🙂"}\r\n\r\n');
  const last = Buffer.from('data: [DONE]\r\n\r\n');
  const finish = Promise.withResolvers();
  t.after(() => finish.resolve());
  const { url, root } = await setup(t, async (req, res) => {
    await readBody(req);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(first);
    await finish.promise;
    res.end(last);
  });

  const response = await post(`${url}/v1/responses`, '{"stream":true}');
  const chunks = response[Symbol.asyncIterator]();
  assert.deepEqual((await chunks.next()).value, first);
  const path = await archivePath(root, response);
  assert.deepEqual(await readFile(join(path, 'response.body')), first);
  finish.resolve();
  const tail = [];
  for await (const chunk of chunks) tail.push(chunk);
  assert.deepEqual(Buffer.concat(tail), last);
  assert.deepEqual(await readFile(join(path, 'response.body')), Buffer.concat([first, last]));
  assert.equal((await readMeta(path)).response_complete, true);
});

test('keeps partial SSE output when the client disconnects', { timeout: 8000 }, async (t) => {
  const first = Buffer.from('data: partial\n\n');
  const { url, root } = await setup(t, async (req, res) => {
    await readBody(req);
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(first);
  });

  const response = await post(`${url}/v1/messages`, '{"stream":true}');
  const [chunk] = await once(response, 'data');
  assert.deepEqual(chunk, first);
  response.destroy();
  const path = await archivePath(root, response);
  const meta = await readMeta(path);
  assert.equal(meta.request_complete, true);
  assert.equal(meta.response_complete, false);
  assert.deepEqual(await readFile(join(path, 'response.body')), first);
});

test('forwards paths outside the archive selection without writing files', { timeout: 8000 }, async (t) => {
  const { url, root } = await setup(t, async (req, res) => {
    res.end(await readBody(req));
  });
  const response = await post(`${url}/api/user/login`, 'example');
  assert.equal((await readBody(response)).toString(), 'example');
  assert.equal(response.headers['x-archive-request-id'], undefined);
  assert.deepEqual(await readdir(root), []);
});
