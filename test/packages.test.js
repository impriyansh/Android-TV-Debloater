import { it, expect } from 'vitest';
import { PACKAGES, LEVELS, describe, prettyName } from '../src/core/packages.js';
import { isValidPackage } from '../src/core/pm.js';

it('every app in the list has a real name, a known level and a note', () => {
  for (const p of PACKAGES) {
    expect(isValidPackage(p.id), p.id).toBe(true);
    expect(LEVELS[p.level], p.id).toBeTruthy();
    expect(p.level).not.toBe('unknown');
    expect(p.name.length, p.id).toBeGreaterThan(1);
    expect(p.note.length, p.id).toBeGreaterThan(15);
    expect(p.note.endsWith('.'), `${p.id} note should end with a full stop`).toBe(true);
  }
});

it('lists each app only once', () => {
  const ids = PACKAGES.map((p) => p.id);
  expect(new Set(ids).size).toBe(ids.length);
});

it('keeps the parts of Android the TV cannot live without locked', () => {
  for (const id of ['android', 'com.android.systemui', 'com.google.android.gms', 'com.android.tv.settings',
    'com.google.android.tvlauncher', 'com.google.android.apps.tv.launcherx', 'com.android.providers.media', 'com.droidlogic.app']) {
    expect(describe(id).level, id).toBe('keep');
  }
});

it('still describes apps that are not in the list', () => {
  expect(describe('com.vendor.thing', { system: true })).toMatchObject({ level: 'unknown', brand: 'Other' });
  expect(describe('org.videolan.vlc', { system: false })).toMatchObject({ level: 'unknown', brand: 'Installed by you' });
});

it('makes a readable name from a package name', () => {
  expect(prettyName('com.example.cool_player')).toBe('Cool player');
  expect(prettyName('com.sony.dtv.promoplayer')).toBe('Promoplayer');
});
