// Checks the Wi-Fi path from end to end, all on this computer:
//   Tango (the page's ADB code) -> WebSocket -> tv-bridge -> TCP -> pretend TV
import { it, expect, afterAll } from 'vitest';
import { connectBridge } from '../src/connect/adb.js';
import { startBridge, encodeFrame, decodeFrames, originAllowed, parseTarget } from '../public/tv-bridge.mjs';
import { startFakeAdbd } from './fake-adbd.js';
import { createDemoTv } from '../src/connect/demo.js';
import { TvSession } from '../src/core/session.js';

const closers = [];
afterAll(() => closers.forEach((c) => c()));

it('only lets the debloater page in', () => {
  expect(originAllowed('https://impriyansh.github.io')).toBe(true);
  expect(originAllowed('http://localhost:5173')).toBe(true);
  expect(originAllowed('http://127.0.0.1:4173')).toBe(true);
  expect(originAllowed(undefined)).toBe(true); // a program, not a web page
  expect(originAllowed('https://evil.example')).toBe(false);
  expect(originAllowed('https://impriyansh.github.io.evil.example')).toBe(false);
  expect(originAllowed('null')).toBe(false);
  expect(originAllowed('https://my.site', 'https://my.site')).toBe(true);
});

it('reads the TV address you type', () => {
  expect(parseTarget('192.168.1.50')).toEqual({ host: '192.168.1.50', port: 5555 });
  expect(parseTarget('192.168.1.50:5556')).toEqual({ host: '192.168.1.50', port: 5556 });
  expect(parseTarget('[fe80::1]:5555')).toEqual({ host: 'fe80::1', port: 5555 });
  expect(parseTarget('fe80::1')).toEqual({ host: 'fe80::1', port: 5555 });
  expect(parseTarget('1.2.3.4:abc')).toBe(null);
  expect(parseTarget('1.2.3.4:99999')).toBe(null);
  expect(parseTarget('a;b')).toBe(null);
});

it('packs and unpacks WebSocket frames of every size', () => {
  for (const size of [0, 5, 125, 126, 1000, 65535, 65536, 200000]) {
    const data = Buffer.alloc(size, 7);
    const { frames, rest } = decodeFrames(encodeFrame(data));
    expect(frames).toHaveLength(1);
    expect(frames[0].payload.equals(data)).toBe(true);
    expect(rest.length).toBe(0);
  }
  // Half a frame waits for the rest.
  const half = encodeFrame(Buffer.alloc(300, 1)).subarray(0, 100);
  expect(decodeFrames(half).frames).toHaveLength(0);
});

it('runs a full session over Wi-Fi through the bridge', async () => {
  const tv = createDemoTv();
  const adbd = await startFakeAdbd(tv.run);
  closers.push(() => adbd.server.close());
  const bridge = await new Promise((resolve) => {
    const s = startBridge({ tvHost: '127.0.0.1', tvPort: adbd.port, port: 0 }, () => resolve(s));
  });
  closers.push(() => bridge.close());

  const conn = await connectBridge(`ws://127.0.0.1:${bridge.address().port}`);
  const session = new TvSession(conn.run, { name: conn.name });
  await session.loadInfo();
  expect(session.info.model).toBe('Demo Bravia 4K');

  await session.refresh();
  expect(session.apps.find((a) => a.id === 'com.netflix.ninja').state).toBe('active');

  await session.act('disable', 'com.netflix.ninja');
  expect(tv.apps.get('com.netflix.ninja').state).toBe('disabled');
  expect(adbd.seen).toContain('exec:pm disable-user --user 0 com.netflix.ninja');

  await session.setState('com.netflix.ninja', 'active');
  expect(tv.apps.get('com.netflix.ninja').state).toBe('active');
  await conn.close();
}, 20000);

it('says clearly when the bridge is not running', async () => {
  await expect(connectBridge('ws://127.0.0.1:1')).rejects.toThrow(/tv-bridge is running/);
});
