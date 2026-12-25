import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createLocalServer } from '../server/local.ts';

async function start(t, filename) {
  const server = createLocalServer(filename);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const stop = async () => {
    if (!server.listening) return;
    await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  };
  t.after(stop);
  return {
    base, stop,
    async send(body, cookie = '') {
      const response = await fetch(base + '/api/table', {
        method: 'POST', headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify(body)
      });
      const data = await response.json();
      return { ...data, status: response.status, cookie: response.headers.get('set-cookie') };
    }
  };
}

test('the game page restricts requests to its own server and uses a guest session', async t => {
  const {base} = await start(t);
  for (const path of ['/', '/index.html']) {
    const page = await fetch(base + path);
    const policy = page.headers.get('content-security-policy').split(';').map(s => s.trim());
    assert.ok(policy.includes("default-src 'self'"));
    assert.ok(policy.includes("connect-src 'self'"));
    assert.ok(policy.includes("base-uri 'none'"));
    await page.body.cancel();
  }
  const guest = await fetch(base + '/api/table', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'resume' })
  });
  assert.equal(guest.status, 200);
  assert.equal(guest.headers.get('x-table-guest'), '1');
  assert.equal(guest.headers.get('x-table-owner'), '0');
  assert.equal((await guest.json()).game.phase, 'ready');
});

test('the local table serves game assets and keeps server files private', async t => {
  const {base} = await start(t);
  const home = await fetch(base);
  assert.match(await home.text(), /src="\/play\/main.js"/);
  for (const [path, mime] of [
    ['main.js', 'text/javascript'], ['vendor/three.module.min.js', 'text/javascript'],
    ['style.css', 'text/css'], ['glove.bin', 'application/octet-stream'],
    ['velvet-ace.mp3', 'audio/mpeg'], ['vendor/cinzel.woff2', 'font/woff2'],
    ['court/CK.svg', 'image/svg+xml']
  ]) {
    const res = await fetch(base + '/play/' + path);
    assert.equal(res.status, 200, path);
    assert.equal(res.headers.get('content-type').split(';')[0], mime);
    assert.ok((await res.arrayBuffer()).byteLength > 0);
  }
  for (const path of ['/.data/casino.sqlite', '/server/blackjack.js', '/play/../.env', '/.git/config', '/README.md']) {
    assert.equal((await fetch(base + path)).status, 404);
  }
});

test('a guest can deal and reopen the same hand after a server restart', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'casino-lite-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'test.sqlite');
  const first = await start(t, file);
  const initial = await first.send({ action: 'resume' });
  assert.equal(initial.status, 200);
  assert.match(initial.cookie, /HttpOnly/);
  const cookie = initial.cookie.split(';')[0];
  const move = { action: 'deal', bet: 25, revision: initial.revision };
  const dealt = await first.send(move, cookie);
  assert.equal(dealt.status, 200);
  assert.notEqual(dealt.revision, initial.revision);
  assert.equal('shoe' in dealt.game, false);
  if (dealt.game.phase === 'turn') assert.deepEqual(dealt.game.dealer[1], {id: 'd1'});
  await first.stop();

  const second = await start(t, file);
  const resumed = await second.send({ action: 'resume' }, cookie);
  assert.equal(resumed.revision, dealt.revision);
  assert.deepEqual(resumed.game, dealt.game);
  assert.equal((await second.send(move, cookie)).status, 409);
  const other = await second.send({ action: 'resume' });
  assert.equal(other.game.phase, 'ready');
  assert.notEqual(other.revision, resumed.revision);
});

test('the local API rejects oversized requests and cross-site moves', async t => {
  const { base, send } = await start(t);
  assert.equal((await send({ action: 'X'.repeat(300) })).status, 400);
  const res = await fetch(base + '/api/table', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Sec-Fetch-Site': 'cross-site' },
    body: JSON.stringify({ action: 'resume' })
  });
  assert.equal(res.status, 403);
});
