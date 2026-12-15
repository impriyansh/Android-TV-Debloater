import { describe as group, it, expect } from 'vitest';
import { isValidPackage, commands, parseLists, checkResult, buildScript, UNDO } from '../src/core/pm.js';

group('package names', () => {
  it('accepts real package names', () => {
    for (const id of ['android', 'com.netflix.ninja', 'tv.alphonso.alphonso_eula', 'com.google.android.tv.remote.service']) {
      expect(isValidPackage(id)).toBe(true);
    }
  });

  it('turns away anything that could sneak extra commands onto the TV', () => {
    for (const id of ['', 'com.x; reboot', 'com.x && rm -rf /', '$(reboot)', 'com x', '-u', 'com..x', '.com', 'com.x\nreboot']) {
      expect(isValidPackage(id)).toBe(false);
      expect(() => commands.disable(id)).toThrow();
    }
  });
});

group('commands', () => {
  it('only ever touches user 0, so the app stays in the system and can come back', () => {
    expect(commands.disable('com.a')).toBe('pm disable-user --user 0 com.a');
    expect(commands.enable('com.a')).toBe('pm enable --user 0 com.a');
    expect(commands.remove('com.a')).toBe('pm uninstall -k --user 0 com.a');
    expect(commands.restore('com.a')).toBe('pm install-existing --user 0 com.a');
  });

  it('knows how to undo every action', () => {
    for (const action of Object.keys(commands)) expect(commands[UNDO[action]]).toBeTypeOf('function');
  });
});

group('reading the app list', () => {
  const output = [
    '@@ALL',
    'package:com.a',
    'package:com.b',
    'package:com.c',
    'package:com.d uid:10050',
    '@@INSTALLED',
    'package:com.a',
    'package:com.b',
    'package:com.d uid:10050',
    '@@DISABLED',
    'package:com.b',
    '@@SYSTEM',
    'package:com.a',
    'package:com.b',
    'package:com.c',
    '',
  ].join('\r\n');

  it('works out if each app is on, off or removed', () => {
    expect(parseLists(output)).toEqual([
      { id: 'com.a', system: true, state: 'active' },
      { id: 'com.b', system: true, state: 'disabled' },
      { id: 'com.c', system: true, state: 'removed' },
      { id: 'com.d', system: false, state: 'active' },
    ]);
  });

  it('skips junk lines', () => {
    expect(parseLists('@@ALL\nWARNING: linker\npackage:ok.app\npackage:bad;name\npackage:\n')).toEqual([
      { id: 'ok.app', system: false, state: 'removed' },
    ]);
  });
});

group('reading what pm says back', () => {
  it('spots success', () => {
    expect(checkResult('disable', 'Package com.a new state: disabled-user').ok).toBe(true);
    expect(checkResult('enable', 'Package com.a new state: enabled').ok).toBe(true);
    expect(checkResult('remove', 'Success\n').ok).toBe(true);
    expect(checkResult('restore', 'Package com.a installed for user: 0').ok).toBe(true);
  });

  it('gives a readable reason when the TV says no', () => {
    const r = checkResult('disable', 'Error: java.lang.SecurityException: Shell cannot change component state for com.a to 3');
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Remove/);
    expect(checkResult('remove', 'Failure [not installed for 0]').reason).toMatch(/not there/);
    expect(checkResult('remove', '').reason).toMatch(/did not answer/);
  });
});

group('the adb script', () => {
  it('writes one line per change with its undo next to it', () => {
    const script = buildScript([{ id: 'com.a', action: 'disable' }, { id: 'com.b', action: 'remove' }]);
    expect(script).toContain('adb shell pm disable-user --user 0 com.a    # undo: adb shell pm enable --user 0 com.a');
    expect(script).toContain('adb shell pm uninstall -k --user 0 com.b    # undo: adb shell pm install-existing --user 0 com.b');
    expect(script.startsWith('#!/bin/sh')).toBe(true);
  });
});
