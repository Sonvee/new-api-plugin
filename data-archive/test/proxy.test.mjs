import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { gzipSync } from 'node:zlib';

import { meta as pluginMeta, report as sendPluginReport } from '../plugin.js';
import { createArchive } from '../archive-proxy/archive.mjs';
import { createBufferedCapture } from '../archive-proxy/buffered-capture.mjs';
import { createArchiveProxy } from '../archive-proxy/proxy.mjs';

const REPORT_SECRET = 'archive-test-secret';
const MIB = 1024 * 1024;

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

async function setup(t, handler, proxyOptions = {}) {
  const root = await mkdtemp(join(tmpdir(), 'data-archive-proxy-'));
  const upstreamUrl = await listen(createServer(handler), t);
  const url = await listen(createArchiveProxy({
    upstreamUrl, archiveDir: root, reportSecret: REPORT_SECRET, ...proxyOptions,
  }), t);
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
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const days = (await readdir(root)).filter(name => /^\d{4}-\d{2}-\d{2}$/.test(name));
    for (const day of days) {
      const dayPath = join(root, day);
      for (const directory of await readdir(dayPath)) {
        try {
          const meta = JSON.parse(await readFile(join(dayPath, directory, 'meta.json'), 'utf8'));
          if (meta.request_id !== id) continue;
          assert.ok([meta.new_api_request_id, meta.request_id].includes(basename(directory)));
          return join(dayPath, directory);
        } catch (error) {
          if (error.code !== 'ENOENT') throw error;
        }
      }
    }
    await delay(10);
  }
  assert.fail('Archive directory was not created');
}

async function readMeta(path, ready = () => true) {
  const metaPath = join(path, 'meta.json');
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const meta = JSON.parse(await readFile(metaPath, 'utf8'));
      if (ready(meta)) return meta;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    await delay(10);
  }
  assert.fail('Archive metadata did not reach the expected state');
}

async function postReport(t, url, archiveMode, ctx, record, secret = REPORT_SECRET) {
  const send = t.mock.fn(() => ({ status: 204 }));
  globalThis.utils = { fetch: send };
  try {
    sendPluginReport({
      ...ctx,
      config: { ...ctx.config, archiveMode, archiveReportUrl: `${url}/_archive/report`, archiveReportSecret: secret },
    }, record);
  } finally {
    delete globalThis.utils;
  }
  assert.equal(send.mock.callCount(), 1);
  const [{ url: address, ...options }] = send.mock.calls[0].arguments;
  return fetch(address, options);
}

test('archives long JSON and a compressed response with byte-for-byte fidelity', { timeout: 8000 }, async (t) => {
  const raw = Buffer.from(`{\n  "messages":[{"role":"user","content": "${'中文🙂'.repeat(120000)}"}]\n}`);
  const compressed = gzipSync(Buffer.from('{\n  "output": "保留格式🙂"\n}'));
  const seenByGateway = Promise.withResolvers();
  const { url, root } = await setup(t, async (req, res) => {
    seenByGateway.resolve({ body: await readBody(req), headers: req.headers });
    res.writeHead(200, { 'content-type': 'application/json', 'content-encoding': 'gzip' }).end(compressed);
  }, { reportSecret: '' });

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
  const meta = await readMeta(path);
  assert.equal(meta.request_body_parts, undefined);
  assert.deepEqual(await readFile(join(path, 'request.body')), raw);
  assert.deepEqual(await readFile(join(path, 'response.body')), compressed);
  assert.equal(meta.path, '/v1/chat/completions');
  assert.equal(meta.response_status, 200);
  assert.equal(meta.response_content_encoding, 'gzip');
  assert.equal(meta.request_complete, true);
  assert.equal(meta.response_complete, true);
  assert.equal(meta.archive_mode, 'raw');
  assert.equal(meta.archive_filter, 'all');
  assert.equal(pluginMeta.configSchema.properties.archiveMode.default, 'raw');
  const filter = pluginMeta.configSchema.properties.archiveFilter;
  assert.equal(filter.default, 'all');
  assert.deepEqual(filter.enum, ['all', 'success', 'failure']);
  assert.deepEqual(filter.enumTitles.map(title => title.zh), ['全部', '仅成功', '仅失败']);
  assert.equal(Object.hasOwn(pluginMeta.configSchema.properties, 'summaryFields'), false);
  for (const name of ['archiveLogMetadata', 'archiveReportMetadata']) {
    const { type, default: enabled } = pluginMeta.configSchema.properties[name];
    assert.equal(type, 'boolean');
    assert.equal(enabled, true);
  }
  assert.equal(Object.hasOwn(pluginMeta.configSchema.properties, 'archiveUserInfo'), false);
  assert.deepEqual((await readdir(path)).sort(), ['meta.json', 'request.body', 'response.body']);
  assert.doesNotMatch(JSON.stringify(meta), /test-query|test-auth|test-cookie|client-supplied-id/);
});

test('archives Playground SSE, forwards it immediately, and applies callback settings', { timeout: 8000 }, async (t) => {
  const requestId = 'gateway-sse-id';
  const first = Buffer.from('data: {"object":"chat.completion.chunk","choices":[{"index":0,"delta":{"role":"assistant","content":"第一段🙂","reasoning_content":"先想","tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"lookup","arguments":"{"}}]}}]}\r\n\r\n');
  const last = Buffer.from('data: {"object":"chat.completion.chunk","choices":[{"index":0,"delta":{"content":"第二段","reasoning_content":"再答","tool_calls":[{"index":0,"function":{"arguments":"}"}}]},"finish_reason":"tool_calls"}]}\r\n\r\ndata: [DONE]\r\n\r\n');
  const finish = Promise.withResolvers();
  t.after(() => finish.resolve());
  const { url, root } = await setup(t, async (req, res) => {
    await readBody(req);
    res.writeHead(200, { 'content-type': 'text/event-stream', 'x-oneapi-request-id': requestId });
    res.write(first);
    await finish.promise;
    res.end(last);
  });

  const response = await post(`${url}/pg/chat/completions`, '{"stream":true}', { 'content-type': 'application/json' });
  const chunks = response[Symbol.asyncIterator]();
  assert.deepEqual((await chunks.next()).value, first);
  assert.deepEqual(await readdir(root), []);
  const ctx = {
    model: 'chat', upstreamModel: 'actual-chat', group: 'Team', channel: { id: 7, type: 1 }, attempt: 0,
    config: { archiveFilter: 'success' },
  };
  const metadata = {
    requestId,
    user: { id: 23, username: 'caller' },
    token: { id: 41, name: 'automation' },
    request: { media: [{ mimeType: 'image/png' }] },
    response: { status: 200, stream: true },
    usage: { promptTokens: 12, completionTokens: 0 },
    cost: { quota: 560, usd: 0.00112 },
    startedAt: 1796364124314,
    durationMs: 37,
    firstResponseMs: 5,
  };
  const record = {
    ...metadata,
    request: { ...metadata.request, body: { prompt: '中文🙂'.repeat(1000) } },
    response: { ...metadata.response, events: [{ data: { text: '第一段🙂' } }] },
  };
  const originalRecord = structuredClone(record);
  assert.equal((await postReport(t, url, 'processed', ctx, record, 'wrong-secret')).status, 401);
  assert.equal((await postReport(t, url, 'both', ctx, record)).status, 204);
  assert.deepEqual(record, originalRecord);
  finish.resolve();
  const tail = [];
  for await (const chunk of chunks) tail.push(chunk);
  assert.deepEqual(Buffer.concat(tail), last);
  const path = await archivePath(root, response);
  const meta = await readMeta(path);
  assert.deepEqual(await readFile(join(path, 'response.body')), Buffer.concat([first, last]));
  assert.equal(meta.response_complete, true);
  assert.equal(meta.archive_mode, 'both');
  assert.equal(meta.archive_filter, 'success');
  assert.equal(meta.new_api_request_id, requestId);
  assert.equal(meta.path, '/pg/chat/completions');
  const { config, ...context } = ctx;
  assert.deepEqual(meta.report_data, { context, record: metadata });
  assert.equal(Object.hasOwn(meta, 'log_data'), false);
  assert.equal(Object.hasOwn(meta, 'report_data_omitted'), false);
  assert.doesNotMatch(JSON.stringify(meta), /archive-test-secret/);
  assert.deepEqual(JSON.parse(await readFile(join(path, 'request.json'), 'utf8')), { stream: true });
  const readable = JSON.parse(await readFile(join(path, 'response.json'), 'utf8'));
  assert.deepEqual(readable.choices[0], {
    index: 0,
    message: {
      role: 'assistant',
      content: '第一段🙂第二段',
      reasoning_content: '先想再答',
      tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'lookup', arguments: '{}' } }],
    },
    finish_reason: 'tool_calls',
  });
  assert.equal(readable.complete, true);
  assert.equal(Object.hasOwn(readable, 'events'), false);
  assert.deepEqual((await readdir(path)).sort(), ['meta.json', 'request.body', 'request.json', 'response.body', 'response.json']);
});

test('redacts encrypted reasoning in readable JSON and the final Responses snapshot', { timeout: 8000 }, async (t) => {
  const requestId = 'gateway-responses-sse-id';
  const reasoning = { type: 'reasoning', summary: [], encrypted_content: 'encrypted-response-fixture' };
  const imageUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQABAAD/'.repeat(100);
  const input = { input: [
    { ...reasoning, encrypted_content: 'encrypted-request-fixture' },
    { type: 'input_image', image_url: imageUrl },
  ] };
  const output = [reasoning, { type: 'message', content: [{ type: 'output_text', text: '你好' }] }];
  const finalResponse = { id: 'resp_1', output, usage: { output_tokens: 2 } };
  const body = [
    { type: 'response.output_text.delta', delta: '你' },
    { type: 'response.output_text.delta', delta: '好' },
    { type: 'response.completed', response: finalResponse },
  ].map(event => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join('');
  const { url, root } = await setup(t, async (req, res) => {
    assert.equal((await readBody(req)).toString(), JSON.stringify(input));
    res.writeHead(200, { 'content-type': 'text/event-stream', 'x-oneapi-request-id': requestId }).end(body);
  });

  const response = await post(`${url}/v1/responses`, JSON.stringify(input), { 'content-type': 'application/json' });
  assert.equal((await readBody(response)).toString(), body);
  assert.equal((await postReport(t, url, 'processed', {}, { requestId })).status, 204);
  const path = await archivePath(root, response);
  await readMeta(path);
  assert.deepEqual(JSON.parse(await readFile(join(path, 'request.json'), 'utf8')), {
    input: [
      { ...reasoning, encrypted_content: '' },
      { type: 'input_image', image_url: '' },
    ],
  });
  assert.deepEqual(JSON.parse(await readFile(join(path, 'response.json'), 'utf8')), {
    format: 'sse', complete: true,
    response: { ...finalResponse, output: [{ ...reasoning, encrypted_content: '' }, output[1]] },
  });
  assert.deepEqual((await readMeta(path)).raw_fallback, []);
});

test('merges Responses text without a final snapshot and retains the original stream', { timeout: 8000 }, async (t) => {
  const requestId = 'gateway-responses-no-snapshot-id';
  const first = { item_id: 'msg_1', output_index: 1, content_index: 0 };
  const second = { ...first, content_index: 1 };
  const third = { ...first, item_id: 'msg_2', output_index: 2 };
  const error = { type: 'error', code: 'server_error', message: 'Stream interrupted' };
  const pending = '{"type":"response.output_text.delta","delta":"下一';
  const events = [
    ...[
      [first, '":"'], [second, '摘'], [third, '另'], [first, '《'], [first, '复'], [first, '联'],
    ].map(([location, delta], index) => ({
      ...location, type: 'response.output_text.delta', sequence_number: index + 13, delta,
      logprobs: [], safety_buffering: false, obfuscation: `padding-${index}`,
    })),
    { ...second, type: 'response.output_text.done', text: '摘要' },
    error,
  ];
  const body = events.map(event => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join('') +
    `event: response.output_text.delta\ndata: ${pending}\n`;
  const { url, root } = await setup(t, async (req, res) => {
    await readBody(req);
    res.writeHead(200, { 'content-type': 'text/event-stream', 'x-oneapi-request-id': requestId }).end(body);
  });

  const response = await post(`${url}/v1/responses`, '{}');
  assert.equal((await readBody(response)).toString(), body);
  assert.equal((await postReport(t, url, 'processed', {}, { requestId })).status, 204);
  const path = await archivePath(root, response);
  const meta = await readMeta(path);
  assert.equal(meta.response_complete, true);
  assert.deepEqual(meta.raw_fallback, ['response.body']);
  assert.deepEqual(JSON.parse(await readFile(join(path, 'response.json'), 'utf8')), {
    format: 'sse',
    complete: false,
    output_text: [
      { ...first, text: '":"《复联' },
      { ...second, text: '摘要' },
      { ...third, text: '另' },
    ],
    events: [{ event: 'error', data: error }],
    partial_event: { event: 'response.output_text.delta', data: pending },
  });
  assert.equal(await readFile(join(path, 'response.body'), 'utf8'), body);
});

test('keeps partial SSE output when the client disconnects', { timeout: 8000 }, async (t) => {
  const first = Buffer.from('data: partial\n');
  const requestId = 'gateway-disconnect-id';
  const { url, root } = await setup(t, async (req, res) => {
    await readBody(req);
    res.writeHead(200, { 'content-type': 'text/event-stream', 'x-oneapi-request-id': requestId });
    res.write(first);
  });

  const response = await post(`${url}/v1/messages`, '{"stream":true}');
  const [chunk] = await once(response, 'data');
  assert.deepEqual(chunk, first);
  response.destroy();
  const ctx = { config: { archiveFilter: 'failure' } };
  assert.equal((await postReport(t, url, 'processed', ctx, { requestId })).status, 204);
  const path = await archivePath(root, response);
  const processed = await readMeta(path);
  assert.equal(processed.request_complete, true);
  assert.equal(processed.response_complete, false);
  assert.equal(processed.archive_mode, 'processed');
  assert.equal(processed.archive_filter, 'failure');
  assert.deepEqual(processed.raw_fallback, ['response.body']);
  const readable = JSON.parse(await readFile(join(path, 'response.json'), 'utf8'));
  assert.equal(readable.complete, false);
  assert.equal(readable.partial_event.data, 'partial');
  assert.deepEqual(await readFile(join(path, 'response.body')), first);
});

test('keeps only readable JSON after a late report in processed mode', { timeout: 8000 }, async (t) => {
  const requestId = 'gateway-processed-id';
  const { url, root } = await setup(t, async (req, res) => {
    await readBody(req);
    res.writeHead(200, {
      'content-type': 'application/json',
      'content-encoding': 'gzip',
      'x-oneapi-request-id': requestId,
    }).end(gzipSync('{"output":"保留格式🙂"}'));
  });
  const response = await post(`${url}/v1/responses`, '{"id":9007199254740993}', { 'content-type': 'application/json' });
  await readBody(response);
  assert.deepEqual(await readdir(root), []);
  const record = { requestId };
  assert.equal((await postReport(t, url, 'processed', {}, record)).status, 204);
  assert.equal((await postReport(t, url, 'both', {}, record)).status, 204);
  const path = await archivePath(root, response);
  const meta = await readMeta(path);
  assert.deepEqual((await readdir(path)).sort(), ['meta.json', 'request.json', 'response.json']);
  assert.equal(await readFile(join(path, 'request.json'), 'utf8'), '{\n  "id": 9007199254740993\n}\n');
  assert.deepEqual(JSON.parse(await readFile(join(path, 'response.json'), 'utf8')), { output: '保留格式🙂' });
  assert.equal(meta.archive_mode, 'processed');
  assert.equal(meta.archive_filter, 'all');
  assert.deepEqual(meta.raw_fallback, []);
});

test('writes only matching outcomes for either result filter', { timeout: 8000 }, async (t) => {
  for (const archiveFilter of ['success', 'failure']) {
    await t.test(archiveFilter, async (subtest) => {
      const { url, root } = await setup(subtest, async (req, res) => {
        assert.equal((await readBody(req)).length, MIB + 1);
        // 两种情况都收到完整的 HTTP 200，最终结果由 New API 的报告确定。
        res.writeHead(200, { 'x-oneapi-request-id': req.headers['x-test-request-id'] }).end('complete');
      });
      const ctx = { config: { archiveFilter, archiveReportMetadata: false } };

      const excluded = archiveFilter === 'success' ? 'failure' : 'success';
      for (const outcome of [excluded, archiveFilter]) {
        const requestId = 'gateway-' + outcome;
        const body = Buffer.alloc(MIB + 1, 0x41);
        const response = await post(`${url}/v1/chat/completions`, body, { 'x-test-request-id': requestId });
        assert.equal((await readBody(response)).toString(), 'complete');
        assert.deepEqual(await readdir(root), []);
        const record = { requestId, error: outcome === 'failure' ? { status: 502 } : undefined };
        assert.equal((await postReport(subtest, url, 'both', ctx, record)).status, 204);
        if (outcome === excluded) {
          // 重复回调即使报告了相反结果，也不能让已筛除的请求落盘。
          const error = outcome === 'success' ? { status: 502 } : undefined;
          assert.equal((await postReport(subtest, url, 'raw', ctx, { requestId, error })).status, 204);
          assert.deepEqual(await readdir(root), []);
        } else {
          const path = await archivePath(root, response);
          const meta = await readMeta(path);
          assert.equal(meta.archive_filter, archiveFilter);
          assert.equal(meta.archive_mode, 'both');
          assert.equal(meta.request_truncated, true);
          assert.equal(meta.request_complete, false);
          assert.equal(Object.hasOwn(meta, 'report_data'), false);
          assert.deepEqual(await readdir(join(path, '..')), [meta.new_api_request_id]);
          assert.deepEqual(await readFile(join(path, 'request.body')), body.subarray(0, MIB));
          assert.equal(await readFile(join(path, 'response.body'), 'utf8'), 'complete');
        }
      }
    });
  }
});

test('keeps large readable and fallback bodies in single files', { timeout: 8000 }, async (t) => {
  const requestData = { input: '中文🙂'.repeat(215000) };
  const requestBody = gzipSync(JSON.stringify(requestData));
  const responseBody = gzipSync(JSON.stringify({ output: 'x'.repeat(8 * MIB) }));
  const requestId = 'gateway-http-failure-id';
  const { url, root } = await setup(t, async (req, res) => {
    assert.deepEqual(await readBody(req), requestBody);
    res.writeHead(500, {
      'x-oneapi-request-id': requestId,
      'content-type': 'application/json',
      'content-encoding': 'gzip',
    }).end(responseBody);
  });

  const response = await post(`${url}/v1/chat/completions`, requestBody, {
    'content-type': 'application/json', 'content-encoding': 'gzip',
  });
  assert.equal(response.statusCode, 500);
  assert.deepEqual(await readBody(response), responseBody);
  const ctx = { config: { archiveFilter: 'failure' } };
  assert.equal((await postReport(t, url, 'processed', ctx, { requestId })).status, 204);
  const path = await archivePath(root, response);
  const meta = await readMeta(path);
  assert.equal(meta.request_complete, true);
  assert.equal(meta.response_complete, true);
  assert.equal(meta.request_json_parts, undefined);
  assert.equal(meta.response_body_parts, undefined);
  assert.deepEqual(JSON.parse(await readFile(join(path, 'request.json'), 'utf8')), requestData);
  assert.deepEqual(await readFile(join(path, 'response.body')), responseBody);
  assert.deepEqual(meta.raw_fallback, ['response.body']);
  assert.deepEqual(JSON.parse(await readFile(join(path, 'response.json'), 'utf8')), {
    format: 'unavailable', complete: true, reason: 'body_exceeds_8_mib',
  });
  assert.deepEqual((await readdir(path)).sort(), ['meta.json', 'request.json', 'response.body', 'response.json']);
  assert.deepEqual(await readdir(root), [meta.started_at.slice(0, 10)]);
});

test('expires an unconfirmed HTTP 200 without writing an archive', { timeout: 8000 }, async (t) => {
  const requestId = 'gateway-missing-report-id';
  const expired = Promise.withResolvers();
  t.mock.method(console, 'warn', (...args) => expired.resolve(args));
  const { url, root } = await setup(t, async (req, res) => {
    await readBody(req);
    res.writeHead(200, { 'x-oneapi-request-id': requestId }).end('complete');
  });

  const response = await post(`${url}/v1/chat/completions`, '{}');
  await readBody(response);
  assert.deepEqual(await expired.promise, ['Archive report missing', response.headers['x-archive-request-id'], requestId]);
  assert.equal((await postReport(t, url, 'raw', {}, { requestId })).status, 204);
  assert.deepEqual(await readdir(root), []);
});

test('truncates captures at the shared memory limit and reuses released memory', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'data-archive-budget-'));
  const archives = Array.from({ length: 34 }, () => createArchive(root, { headers: {} }, '/v1/responses'));
  const captures = archives.map(archive => createBufferedCapture(archive));
  t.after(async () => {
    for (const capture of captures) capture.release();
    await rm(root, { recursive: true, force: true });
  });
  const fullBody = Buffer.alloc(MIB, 0x41);
  for (const capture of captures.slice(0, 32)) {
    capture.append('request', fullBody);
    capture.append('response', fullBody);
  }
  assert.deepEqual(await readdir(root), []);

  const [overflow, next] = captures.slice(32);
  const [overflowArchive, nextArchive] = archives.slice(32);
  const prefix = Buffer.from('sample');
  overflow.append('request', prefix);
  captures[0].release();
  overflow.append('request', prefix);
  next.append('request', prefix);
  assert.deepEqual(await readdir(root), []);

  await overflow.publish();
  await next.publish();
  assert.equal(overflowArchive.meta.request_truncated, true);
  assert.equal((await readFile(join(overflowArchive.directory, 'request.body'))).length, 0);
  assert.equal(nextArchive.meta.request_truncated, undefined);
  assert.deepEqual(await readFile(join(nextArchive.directory, 'request.body')), prefix);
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

test('forwards the original body when the archive directory cannot be created', { timeout: 8000 }, async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'data-archive-blocked-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const archiveDir = join(root, 'not-a-directory');
  await writeFile(archiveDir, 'blocked');
  const { url } = await setup(t, async (req, res) => {
    res.end(await readBody(req));
  }, { archiveDir, reportSecret: '' });

  const body = Buffer.from('{"input":"保留原文"}');
  const response = await post(`${url}/v1/responses`, body);
  assert.equal(response.statusCode, 200);
  assert.equal(response.headers['x-archive-request-id'], undefined);
  assert.deepEqual(await readBody(response), body);
});

test('forwards the full response when its archive file cannot be opened', { timeout: 8000 }, async (t) => {
  const body = 'data: example\n\ndata: [DONE]\n\n';
  const { url, root } = await setup(t, async (req, res) => {
    await readBody(req);
    const [day] = await readdir(root);
    await writeFile(join(root, day, req.headers['x-archive-request-id'], 'response.body'), 'occupied');
    res.writeHead(200, { 'content-type': 'text/event-stream' }).end(body);
  }, { reportSecret: '' });

  const response = await post(`${url}/v1/responses`, '{}');
  assert.equal(response.statusCode, 200);
  assert.equal((await readBody(response)).toString(), body);
  const meta = await readMeta(await archivePath(root, response));
  assert.equal(meta.response_complete, false);
  assert.equal(meta.response_archive_error, 'EEXIST');
});

test('saves the full usage log and report from a callback that arrives before capture', { timeout: 8000 }, async (t) => {
  const requestId = 'gateway-log-id';
  const logAccessToken = 'test-log-access-token';
  const row = {
    id: 9007199254740993n.toString(), user_id: 23, created_at: 1796373275, type: 2,
    content: '', username: 'test-user', token_name: 'test-token',
    model_name: 'test-model', quota: 9888, prompt_tokens: 67649, completion_tokens: 0,
    use_time: 35, is_stream: false, channel: 125, channel_name: '测试渠道 - Flux', token_id: 41,
    group: 'Test group', ip: '', request_id: requestId, other: '', extra: { flag: false, missing: null },
  };
  const query = Promise.withResolvers();
  const release = Promise.withResolvers();
  t.after(() => release.resolve());
  let lookups = 0;
  const { url, root } = await setup(t, async (req, res) => {
    if (req.method === 'GET') {
      query.resolve({ path: req.url, authorization: req.headers.authorization });
      await release.promise;
      lookups += 1;
      const items = lookups === 1 ? [] : [
        { ...row, request_id: 'other-request' },
        { ...row, type: 5, content: 'Previous failed channel attempt' },
        { ...row, id: JSON.rawJSON(row.id) },
      ];
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ success: true, data: { items } }));
      return;
    }
    await readBody(req);
    res.writeHead(200, { 'x-oneapi-request-id': requestId }).end('complete');
  });

  const config = { archiveLogAccessToken: logAccessToken };
  const ctx = { config, model: 'callback-model' };
  const record = { requestId, response: { stream: true }, usage: { completionTokens: 4 } };
  assert.equal((await postReport(t, url, 'raw', ctx, record)).status, 204);
  const response = await post(`${url}/v1/chat/completions`, '{}');
  assert.equal((await readBody(response)).toString(), 'complete');
  const path = await archivePath(root, response);
  const observed = await query.promise;
  assert.equal(observed.path, `/api/log/?request_id=${requestId}&page_size=10`);
  assert.equal(observed.authorization, `Bearer ${logAccessToken}`);
  const capture = await readMeta(path);
  assert.deepEqual(capture.report_data, { context: { model: 'callback-model' }, record });
  assert.equal(Object.hasOwn(capture, 'log_data'), false);
  release.resolve();

  const meta = await readMeta(path, value => Boolean(value.log_data));
  assert.equal(lookups, 2);
  const rawMeta = await readFile(join(path, 'meta.json'), 'utf8');
  const exact = JSON.parse(rawMeta, (key, value, context) => key === 'id' ? context.source : value);
  assert.deepEqual(exact, { ...capture, log_data: row });
  assert.equal(meta.request_id, response.headers['x-archive-request-id']);
  assert.equal(meta.new_api_request_id, row.request_id);
  assert.doesNotMatch(rawMeta, /test-log-access-token|archive-test-secret/);
});

test('independently controls report storage and usage log lookup', { timeout: 8000 }, async (t) => {
  const requestId = 'gateway-panel-log-id';
  const token = 'test-panel-log-token';
  const row = { request_id: requestId, type: 2, model_name: 'panel-model', username: null, quota: 10 };
  const record = { requestId, user: { username: 'callback-user' }, durationMs: 50 };
  const scenarios = [
    { archiveLogMetadata: false, archiveReportMetadata: true },
    { archiveLogMetadata: true, archiveReportMetadata: false },
    { archiveLogMetadata: false, archiveReportMetadata: false },
  ];
  for (const switches of scenarios) {
    const { archiveLogMetadata, archiveReportMetadata } = switches;
    await t.test(`log=${archiveLogMetadata}, report=${archiveReportMetadata}`, async (subtest) => {
      let lookups = 0;
      const { url, root } = await setup(subtest, async (req, res) => {
        if (req.method === 'GET') {
          lookups += 1;
          assert.equal(req.headers.authorization, `Bearer ${token}`);
          res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
            success: true, data: { items: [row] },
          }));
          return;
        }
        await readBody(req);
        res.writeHead(200, { 'x-oneapi-request-id': requestId }).end('complete');
      });
      const response = await post(`${url}/v1/chat/completions`, '{}');
      await readBody(response);
      const config = { ...switches, archiveLogAccessToken: token, archiveFilter: 'success' };
      assert.equal((await postReport(subtest, url, 'raw', { config }, record)).status, 204);
      const directory = await archivePath(root, response);
      const meta = await readMeta(directory, value => !archiveLogMetadata || Boolean(value.log_data));
      assert.equal(meta.archive_filter, 'success');
      assert.deepEqual(meta.report_data, archiveReportMetadata ? { context: {}, record } : undefined);
      assert.deepEqual(meta.log_data, archiveLogMetadata ? row : undefined);
      assert.equal(lookups, archiveLogMetadata ? 1 : 0);
    });
  }
});

test('omits an oversized multibyte task result while keeping the remaining report metadata', { timeout: 8000 }, async (t) => {
  const requestId = 'gateway-large-report';
  const error = { status: 503, code: 'unavailable', type: 'new_api_error', message: '渠道暂时不可用' };
  const usage = { promptTokens: 5, completionTokens: 0 };
  const task = { status: 'FAILURE' };
  const oversized = '中文🙂'.repeat(110000);
  const metadata = { requestId, error, usage, task, response: { status: 503 } };
  const record = { ...metadata, task: { ...task, result: { output: oversized } } };
  const { url, root } = await setup(t, async (req, res) => {
    await readBody(req);
    res.writeHead(503, { 'x-oneapi-request-id': requestId }).end('unavailable');
  });
  const response = await post(`${url}/v1/responses`, '{}');
  await readBody(response);
  const ctx = { config: { archiveFilter: 'failure' } };
  assert.equal((await postReport(t, url, 'raw', ctx, record)).status, 204);

  const meta = await readMeta(await archivePath(root, response));
  assert.equal(meta.archive_filter, 'failure');
  assert.deepEqual(meta.report_data_omitted, ['task.result']);
  assert.deepEqual(meta.report_data, { context: {}, record: metadata });
  assert.equal(record.task.result.output, oversized);
});

test('keeps callback metadata for HTTP 503 when no usage log matches', { timeout: 8000 }, async (t) => {
  const requestId = 'gateway-503-no-log';
  const retried = Promise.withResolvers();
  let lookups = 0;
  const { url, root } = await setup(t, async (req, res) => {
    if (req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
        success: true, data: { items: [] },
      }));
      if (++lookups === 2) retried.resolve();
      return;
    }
    await readBody(req);
    res.writeHead(503, { 'x-oneapi-request-id': requestId }).end('unavailable');
  });

  const response = await post(`${url}/v1/responses`, '{}');
  assert.equal(await readBody(response).then(body => body.toString()), 'unavailable');
  const config = { archiveLogAccessToken: 'test-log-token', archiveFilter: 'failure' };
  const record = {
    requestId, error: { status: 503 }, user: { id: 23, username: 'caller' }, durationMs: 4,
    response: { status: 503 },
  };
  const report = { ...record, response: { ...record.response, body: 'unavailable' } };
  assert.equal((await postReport(t, url, 'raw', { config, model: 'callback-model' }, report)).status, 204);
  await retried.promise;

  const path = await archivePath(root, response);
  const meta = await readMeta(path);
  assert.equal(meta.response_status, 503);
  assert.equal(meta.archive_filter, 'failure');
  assert.deepEqual(meta.report_data, { context: { model: 'callback-model' }, record });
  assert.equal(Object.hasOwn(meta, 'log_data'), false);
  assert.equal(await readFile(join(path, 'response.body'), 'utf8'), 'unavailable');
});
