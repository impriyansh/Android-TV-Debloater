import { it, expect, beforeEach } from 'vitest';
import { TvSession } from '../src/core/session.js';
import { History, memoryStorage, browserStorage } from '../src/core/history.js';
import { createDemoTv } from '../src/connect/demo.js';

let tv, session;
beforeEach(async () => {
  tv = createDemoTv();
  session = new TvSession(tv.run);
  await session.loadInfo();
  await session.refresh();
});

const find = (id) => session.apps.find((a) => a.id === id);

it('reads the TV name and the full app list with our notes', () => {
  expect(session.info).toMatchObject({ maker: 'Sony', model: 'Demo Bravia 4K', android: '12', sdk: 31 });
  expect(find('com.netflix.ninja')).toMatchObject({ name: 'Netflix', level: 'safe', state: 'active', system: true });
  expect(find('com.google.android.music').state).toBe('removed');
  expect(find('com.google.android.feedback').state).toBe('disabled');
  expect(find('org.videolan.vlc')).toMatchObject({ level: 'unknown', system: false });
});

it('turns an app off and back on', async () => {
  await session.act('disable', 'com.netflix.ninja');
  expect(tv.apps.get('com.netflix.ninja').state).toBe('disabled');
  await session.act('enable', 'com.netflix.ninja');
  expect(tv.apps.get('com.netflix.ninja').state).toBe('active');
});

it('removes an app and brings it back', async () => {
  await session.act('remove', 'com.netflix.ninja');
  await session.refresh();
  expect(find('com.netflix.ninja').state).toBe('removed');
  await session.act('restore', 'com.netflix.ninja');
  await session.refresh();
  expect(find('com.netflix.ninja').state).toBe('active');
});

it('refuses to touch apps the TV needs', async () => {
  await expect(session.act('disable', 'com.google.android.gms')).rejects.toThrow(/needed by your TV/);
  await expect(session.act('remove', 'android')).rejects.toThrow(/needed by your TV/);
  expect(tv.apps.get('com.google.android.gms').state).toBe('active');
});

it('passes on a readable reason when the TV says no', async () => {
  await expect(session.act('disable', 'com.google.android.music')).rejects.toThrow(/not there/);
});

it('puts an app back exactly how it was, even after two changes', async () => {
  await session.act('disable', 'com.netflix.ninja');
  await session.act('remove', 'com.netflix.ninja');
  await session.setState('com.netflix.ninja', 'active');
  expect(tv.apps.get('com.netflix.ninja').state).toBe('active');

  // This one started off, so undo should leave it off.
  await session.act('remove', 'com.google.android.feedback');
  await session.setState('com.google.android.feedback', 'disabled');
  expect(tv.apps.get('com.google.android.feedback').state).toBe('disabled');
});

it('remembers changes per TV and forgets them once undone', () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const h = new History(storage);
  h.add('tv1', { id: 'com.a', action: 'disable', before: 'active', at: 1 });
  h.add('tv1', { id: 'com.b', action: 'remove', before: 'active', at: 2 });
  h.add('tv2', { id: 'com.c', action: 'disable', before: 'active', at: 3 });
  expect(h.list('tv1').map((e) => e.id)).toEqual(['com.b', 'com.a']);
  h.forget('tv1', 'com.b');
  expect(h.list('tv1').map((e) => e.id)).toEqual(['com.a']);
  expect(h.list('tv2')).toHaveLength(1);
  h.clear('tv1');
  expect(h.list('tv1')).toEqual([]);
});

it('keeps working when the browser will not store anything', () => {
  const broken = { getItem: () => { throw new Error('no'); }, setItem: () => { throw new Error('no'); } };
  const h = new History(broken);
  expect(() => h.add('tv', { id: 'com.a', action: 'disable' })).not.toThrow();
  expect(h.list('tv')).toEqual([]);
});

it('will not remove an app someone installed later, since it could not come back', async () => {
  await expect(session.act('remove', 'org.videolan.vlc')).rejects.toThrow(/delete it for good/);
  expect(tv.apps.get('org.videolan.vlc').state).toBe('active');
  await session.act('disable', 'org.videolan.vlc');
  expect(tv.apps.get('org.videolan.vlc').state).toBe('disabled');
});

it('keeps the real reason when bringing an app back fails', async () => {
  const s = new TvSession(async (cmd) => (cmd.startsWith('pm install-existing') ? "Package com.gone doesn't exist" : ''));
  await expect(s.act('restore', 'com.gone')).rejects.toThrow(/not there/);
});

it('tries "cmd package" when an old pm does not know install-existing', async () => {
  const sent = [];
  const s = new TvSession(async (cmd) => {
    sent.push(cmd);
    return cmd.startsWith('pm ') ? 'Error: unknown command \'install-existing\'' : 'Package com.a installed for user: 0';
  });
  await s.act('restore', 'com.a');
  expect(sent).toEqual(['pm install-existing --user 0 com.a', 'cmd package install-existing --user 0 com.a']);
});

it('can forget only the newest change for an app', () => {
  const h = new History(memoryStorage());
  h.add('tv', { id: 'com.a', action: 'disable', before: 'active', at: 1 });
  h.add('tv', { id: 'com.a', action: 'remove', before: 'disabled', at: 2 });
  h.forgetLast('tv', 'com.a');
  expect(h.list('tv')).toMatchObject([{ action: 'disable' }]);
});

it('starts even when the browser blocks storage', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('SecurityError'); } });
  try {
    expect(browserStorage()).toBe(null);
    expect(() => new History().list('tv')).not.toThrow();
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  }
});
