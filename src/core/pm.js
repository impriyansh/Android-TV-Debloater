// Small helpers for talking to Android's package manager ("pm") on the TV.
// Everything here is plain text in, plain text out, so it is easy to test.

// A real Android package name is only letters, numbers, dots and underscores.
// We check this before putting a name into a command, so nothing odd can
// sneak into the shell on the TV.
const PACKAGE_RE = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)*$/;

export function isValidPackage(id) {
  return typeof id === 'string' && id.length <= 255 && PACKAGE_RE.test(id);
}

function safe(id) {
  if (!isValidPackage(id)) throw new Error(`"${id}" does not look like a package name`);
  return id;
}

// The four things we can do to an app, and how to undo each one.
// "disable" is the gentle option: the app stays on the TV but is switched off.
// "remove" hides the app from your user. The file stays in the system, so it
// can always come back, even after a factory reset.
export const commands = {
  disable: (id) => `pm disable-user --user 0 ${safe(id)}`,
  enable: (id) => `pm enable --user 0 ${safe(id)}`,
  remove: (id) => `pm uninstall -k --user 0 ${safe(id)}`,
  restore: (id) => `pm install-existing --user 0 ${safe(id)}`,
};

// What to run to undo each action.
export const UNDO = { disable: 'enable', remove: 'restore', enable: 'disable', restore: 'remove' };

// One shell call that asks for every list we need, split by marker lines.
// -u shows apps that were removed for this user too.
// -s is apps that came with the TV, -3 is apps someone installed later.
// -d is apps that are switched off.
export const LIST_COMMAND = [
  'echo @@ALL', 'pm list packages -u',
  'echo @@INSTALLED', 'pm list packages --user 0',
  'echo @@DISABLED', 'pm list packages -d --user 0',
  'echo @@SYSTEM', 'pm list packages -s -u',
].join('; ');

// Read the output of LIST_COMMAND and work out the state of every app.
// Returns a list like [{ id, system, state }] where state is
// "active", "disabled" or "removed".
export function parseLists(text) {
  const groups = {};
  let current = null;
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('@@')) {
      current = line.slice(2);
      groups[current] = new Set();
    } else if (current && line.startsWith('package:')) {
      // Some TVs add "uid:1000" after the name, so only keep the first word.
      const id = line.slice('package:'.length).split(/\s+/)[0];
      if (isValidPackage(id)) groups[current].add(id);
    }
  }
  const all = groups.ALL || new Set();
  const installed = groups.INSTALLED || new Set();
  const disabled = groups.DISABLED || new Set();
  const system = groups.SYSTEM || new Set();
  return [...all].sort().map((id) => ({
    id,
    system: system.has(id),
    state: !installed.has(id) ? 'removed' : disabled.has(id) ? 'disabled' : 'active',
  }));
}

// pm answers in a few different ways. This tells us if it worked, and if not,
// gives back a short reason a person can read.
export function checkResult(action, output) {
  const text = String(output).trim();
  const ok = {
    disable: /new state: disabled/i,
    enable: /new state: (enabled|default)/i,
    remove: /^Success/m,
    restore: /installed for user/i,
  }[action];
  if (ok && ok.test(text)) return { ok: true };
  if (/Shell cannot change component state/i.test(text)) {
    return { ok: false, reason: 'This TV does not let ADB switch this app off. Try "Remove" instead.' };
  }
  if (/not installed for 0|Unknown package|doesn't exist/i.test(text)) {
    return { ok: false, reason: 'The TV says this app is not there any more.' };
  }
  if (/DELETE_FAILED_INTERNAL_ERROR|Failure/i.test(text)) {
    return { ok: false, reason: `The TV refused: ${text.split('\n')[0]}` };
  }
  return { ok: false, reason: text ? text.split('\n')[0] : 'The TV did not answer.' };
}

// Builds a script you can paste into a terminal that has adb installed.
// Handy if you would rather run the commands yourself.
export function buildScript(changes) {
  const lines = [
    '#!/bin/sh',
    '# Made with Android TV Debloater. Run it with your TV connected over adb.',
    '# Every line here can be undone. The undo line is written next to it.',
    '',
  ];
  for (const { id, action } of changes) {
    lines.push(`adb shell ${commands[action](id)}    # undo: adb shell ${commands[UNDO[action]](id)}`);
  }
  return lines.join('\n') + '\n';
}
