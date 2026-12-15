// A TvSession is the app's view of one connected TV.
// It only needs a "run" function that sends a shell command to the TV and
// gives back the text it prints. That way the real TV, the demo TV and the
// tests all use the exact same code.

import { LIST_COMMAND, parseLists, commands, checkResult } from './pm.js';
import { describe } from './packages.js';

export class TvSession {
  constructor(run, { name = 'Android TV' } = {}) {
    this.run = run;
    this.name = name;
    this.info = null;
    this.apps = [];
  }

  // Ask the TV what it is, so we can show its name and Android version.
  async loadInfo() {
    const text = await this.run(
      'getprop ro.product.manufacturer; getprop ro.product.model; getprop ro.build.version.release; getprop ro.build.version.sdk; getprop ro.serialno'
    );
    const [maker = '', model = '', android = '', sdk = '', serial = ''] = text.split(/\r?\n/).map((s) => s.trim());
    this.info = { maker, model: model || this.name, android, sdk: Number(sdk) || 0, serial };
    return this.info;
  }

  // Read the full app list from the TV and add our notes to each app.
  async refresh() {
    const rows = parseLists(await this.run(LIST_COMMAND));
    this.apps = rows.map((row) => ({ ...describe(row.id, { system: row.system }), ...row }));
    return this.apps;
  }

  // Run one action ("disable", "enable", "remove" or "restore") on one app.
  // Throws a readable error if the TV says no.
  async act(action, id) {
    const make = commands[action];
    if (!make) throw new Error(`Unknown action ${action}`);
    const app = this.apps.find((a) => a.id === id);
    if (app && app.level === 'keep' && (action === 'disable' || action === 'remove')) {
      throw new Error(`${app.name} is needed by your TV, so we will not touch it.`);
    }
    // Apps someone installed later have no spare copy in the system, so
    // "remove" would delete them for good. We only offer the gentle switch off.
    if (app && !app.system && action === 'remove') {
      throw new Error(`${app.name} was installed later, so removing it would delete it for good. Turn it off instead, or uninstall it from the TV's Settings.`);
    }
    const output = await this.run(make(id));
    let result = checkResult(action, output);
    // A few TVs have a "pm" that does not know "install-existing", but their
    // newer "cmd package" tool does. Only try that when pm did not understand
    // the command, so a real reason (like "app not there") is not hidden.
    if (action === 'restore' && !result.ok && /unknown (command|option)|Error: unknown/i.test(output)) {
      const second = checkResult(action, await this.run(`cmd package install-existing --user 0 ${id}`));
      if (second.ok) result = second;
    }
    if (!result.ok) throw new Error(result.reason);
    if (app) app.state = action === 'disable' ? 'disabled' : action === 'remove' ? 'removed' : 'active';
    return app;
  }

  // Put an app back to how it was ("active" or "disabled"). Used by Undo.
  // An app that was removed and is also switched off needs two steps,
  // so we read the real state from the TV after each one.
  async setState(id, target) {
    const app = this.apps.find((a) => a.id === id);
    if (!app) throw new Error(`${id} is not on this TV`);
    if (app.state === 'removed' && target !== 'removed') {
      await this.act('restore', id);
      await this.#reread(app);
    }
    if (app.state === 'disabled' && target === 'active') await this.act('enable', id);
    if (app.state === 'active' && target === 'disabled') await this.act('disable', id);
    return app;
  }

  // Ask the TV again for the state of one app.
  async #reread(app) {
    const rows = parseLists(await this.run(LIST_COMMAND));
    const row = rows.find((r) => r.id === app.id);
    if (row) app.state = row.state;
  }
}
