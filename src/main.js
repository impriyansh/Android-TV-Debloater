// The web page. It draws the screens and reacts to clicks.
// All the real work (talking to the TV, reading app lists) lives in src/core
// and src/connect, so this file is mostly about what you see.

import { TvSession } from './core/session.js';
import { History, browserStorage, memoryStorage } from './core/history.js';
import { LEVELS } from './core/packages.js';
import { buildScript } from './core/pm.js';
import { createDemoTv } from './connect/demo.js';

const app = document.getElementById('app');
const dialog = document.getElementById('dialog');
const toasts = document.getElementById('toasts');
const storage = browserStorage();
// Replaced with a forget-on-close history while the demo TV is open.
let history = new History(storage);

// Where the bridge program is downloaded from. It sits next to this page.
const BRIDGE_FILE = new URL('./tv-bridge.mjs', location.href).href;

const state = {
  session: null, // the connected TV
  conn: null, // how we are connected (has close())
  via: null, // "usb", "wifi" or "demo"
  level: 'suggested',
  show: 'all',
  query: '',
  selected: new Set(),
  busy: new Set(),
  tab: 'usb',
  tvIp: storage?.getItem('tv-debloater:ip') || '',
  bridgePort: Number(storage?.getItem('tv-debloater:port')) || 8555,
  connecting: false,
};

// Makes text safe to put inside HTML.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const tvKey = () => state.session?.info?.serial || state.session?.name || 'tv';

// ---------- Little pieces used on several screens ----------

function toast(message, { kind = 'info', action, onAction, timeout = 4500 } = {}) {
  const el = document.createElement('div');
  el.className = `toast toast-${kind}`;
  el.innerHTML = `<span>${esc(message)}</span>`;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action;
    b.onclick = () => { el.remove(); onAction(); };
    el.append(b);
  }
  toasts.append(el);
  setTimeout(() => el.classList.add('out'), timeout);
  setTimeout(() => el.remove(), timeout + 400);
}

// Shows a pop up and waits for "yes" or "no".
function confirmBox({ title, body, yes = 'Continue', danger = false }) {
  return new Promise((resolve) => {
    dialog.innerHTML = `
      <form method="dialog" class="dialog-inner">
        <h2>${esc(title)}</h2>
        <div class="dialog-body">${body}</div>
        <div class="dialog-actions">
          <button value="no" class="btn btn-ghost">Cancel</button>
          <button value="yes" class="btn ${danger ? 'btn-warn' : 'btn-primary'}" autofocus>${esc(yes)}</button>
        </div>
      </form>`;
    dialog.onclose = () => resolve(dialog.returnValue === 'yes');
    dialog.returnValue = '';
    dialog.showModal();
  });
}

function initials(name) {
  const words = String(name).replace(/[^A-Za-z0-9 +]/g, ' ').split(/\s+/).filter(Boolean);
  return ((words[0]?.[0] || '?') + (words[1]?.[0] || '')).toUpperCase();
}

// Picks a steady colour for each brand, so apps from the same company match.
function hue(text) {
  let h = 0;
  for (const c of String(text)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

const ICON = {
  usb: '<svg viewBox="0 0 24 24"><path d="M12 2v14M8 6l4-4 4 4M7 12v2a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-3M12 16v3"/><circle cx="12" cy="20.5" r="1.5"/><rect x="15" y="9" width="4" height="2"/><circle cx="7" cy="11" r="1"/></svg>',
  wifi: '<svg viewBox="0 0 24 24"><path d="M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/></svg>',
  undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  lock: '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>',
  globe: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
};

// ---------- Screen 1: connect ----------

function renderHome() {
  const usbOk = 'usb' in navigator;
  const ip = isAddress(state.tvIp) ? state.tvIp : '192.168.1.50';
  const tabs = [
    ['usb', ICON.usb, 'USB cable'],
    ['wifi', ICON.wifi, 'Wi-Fi'],
    ['demo', ICON.play, 'Try a demo'],
  ];
  const panels = {
    usb: `
      <p>Plug a USB cable from this computer into your TV or TV box, then press Connect and pick your TV in the list.</p>
      ${usbOk ? '' : '<p class="note note-warn">This browser cannot use USB. Open this page in Chrome or Edge on a computer, or use Wi-Fi.</p>'}
      <p class="hint">Most TVs only have USB ports for flash drives, which do not work for this. TV boxes like Chromecast with Google TV and Nvidia Shield do work. If yours does not show up, use Wi-Fi.</p>
      <button class="btn btn-primary btn-big" data-connect="usb" ${usbOk ? '' : 'disabled'}>${ICON.usb} Connect with USB</button>`,
    wifi: `
      <p>Web pages cannot talk to your TV over Wi-Fi by themselves, so a tiny helper runs on your computer and passes messages along. It needs <a href="https://nodejs.org" target="_blank" rel="noopener">Node.js</a> and nothing else.</p>
      <div class="field-row">
        <label class="field field-grow"><span>Your TV's IP address</span>
          <input id="tv-ip" inputmode="decimal" autocomplete="off" spellcheck="false" placeholder="192.168.1.50" value="${esc(state.tvIp)}" />
        </label>
        <label class="field field-port"><span>Bridge port</span>
          <input id="bridge-port" inputmode="numeric" autocomplete="off" placeholder="8555" value="${esc(state.bridgePort)}" />
        </label>
      </div>
      <ol class="mini-steps">
        <li><a href="${esc(BRIDGE_FILE)}" download="tv-bridge.mjs">Download tv-bridge.mjs</a> and open a terminal in the folder it saved to.</li>
        <li>Run this and leave the window open:
          <div class="codebox"><code id="bridge-cmd">${esc(bridgeCommand())}</code><button class="icon-btn" data-copy="bridge-cmd" title="Copy">${ICON.copy}</button></div>
        </li>
        <li>Press Connect, then press <b>Allow</b> on the TV.</li>
      </ol>
      <button class="btn btn-primary btn-big" data-connect="wifi">${ICON.wifi} Connect over Wi-Fi</button>`,
    demo: `
      <p>No TV nearby? Play with a pretend Sony TV that lives in this page. It works exactly like the real thing, and nothing leaves your browser.</p>
      <button class="btn btn-primary btn-big" data-connect="demo">${ICON.play} Open the demo TV</button>`,
  };

  app.innerHTML = `
    <section class="hero">
      <div class="hero-text">
        <span class="eyebrow">${ICON.globe} Runs in your browser · nothing to install</span>
        <h1>Your TV came with <em>too many apps.</em></h1>
        <p class="lead">Connect your Android TV, see every app that came with it in plain English, and switch off the ones you never use. Every change can be undone with one click.</p>
        <ul class="ticks">
          <li>${ICON.shield} A plain-English note for every common TV app</li>
          <li>${ICON.undo} Turning apps off is gentle and fully reversible</li>
          <li>${ICON.lock} Core system apps are locked so you cannot break your TV</li>
        </ul>
      </div>
      <div class="card connect-card">
        <div class="tabs" role="tablist">
          ${tabs.map(([id, icon, label]) => `<button role="tab" class="tab ${state.tab === id ? 'on' : ''}" aria-selected="${state.tab === id}" data-tab="${id}">${icon}<span>${label}</span></button>`).join('')}
        </div>
        <div class="tab-panel">${panels[state.tab]}</div>
        ${state.connecting ? '<div class="connecting"><div class="spinner"></div><p>Connecting… If your TV shows <b>Allow debugging?</b>, tick <b>Always allow</b> and press <b>Allow</b>.</p></div>' : ''}
      </div>
    </section>

    <section id="setup" class="setup">
      <h2>Before you connect: switch on developer mode</h2>
      <p class="section-lead">You only do this once. It takes about a minute with your TV remote.</p>
      <div class="steps">
        <article class="step card">
          <span class="step-num">1</span>
          <h3>Unlock developer options</h3>
          <p><b>Google TV:</b> Settings → System → About → click <b>Android TV OS build</b> 7 times.</p>
          <p><b>Older Android TV:</b> Settings → Device Preferences → About → click <b>Build</b> 7 times.</p>
          <p><b>Fire TV:</b> Settings → My Fire TV → About → click your TV's name 7 times.</p>
        </article>
        <article class="step card">
          <span class="step-num">2</span>
          <h3>Turn on debugging</h3>
          <p>Go back one screen and open <b>Developer options</b>. Turn on <b>USB debugging</b> (on Fire TV it is called <b>ADB debugging</b>).</p>
          <p class="hint">On most TVs this also turns on debugging over Wi-Fi.</p>
        </article>
        <article class="step card">
          <span class="step-num">3</span>
          <h3>Find your TV's IP address</h3>
          <p>Only needed for Wi-Fi. Settings → Network &amp; Internet → click your Wi-Fi name. It looks like <code>192.168.1.50</code>.</p>
          <p class="hint">Your computer and TV must be on the same Wi-Fi.</p>
        </article>
        <article class="step card">
          <span class="step-num">4</span>
          <h3>Connect and press Allow</h3>
          <p>Use the box above. Your TV asks <b>Allow debugging?</b> the first time. Tick <b>Always allow</b> and press <b>Allow</b>.</p>
          <p class="hint">When you are done, you can turn USB debugging off again.</p>
        </article>
      </div>
    </section>

    <section class="levels">
      <h2>What the colours mean</h2>
      <div class="level-grid">
        ${Object.entries(LEVELS).map(([key, l]) => `
          <div class="level-card card"><span class="badge lv-${key}">${esc(l.label)}</span><p>${esc(levelBlurb(key))}</p></div>`).join('')}
      </div>
    </section>`;

  app.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { state.tab = b.dataset.tab; renderHome(); }));
  app.querySelectorAll('[data-connect]').forEach((b) => (b.onclick = () => connect(b.dataset.connect)));
  const ipInput = app.querySelector('#tv-ip');
  const portInput = app.querySelector('#bridge-port');
  if (ipInput) {
    const update = () => {
      state.tvIp = ipInput.value.trim();
      const port = Number(portInput.value);
      state.bridgePort = Number.isInteger(port) && port > 0 && port < 65536 ? port : 8555;
      save('tv-debloater:ip', state.tvIp);
      save('tv-debloater:port', String(state.bridgePort));
      app.querySelector('#bridge-cmd').textContent = bridgeCommand();
    };
    ipInput.oninput = update;
    portInput.oninput = update;
  }
  wireCopyButtons();
}

// Saves a small setting, if the browser lets us.
function save(key, value) {
  try { storage?.setItem(key, value); } catch { /* storage is full or blocked */ }
}

// Only letters, numbers, dots, colons and dashes, so the command we show you
// to copy can never contain anything surprising.
function isAddress(text) {
  return /^[A-Za-z0-9.:-]{1,64}$/.test(text || '');
}

function bridgeCommand() {
  const ip = isAddress(state.tvIp) ? state.tvIp : '192.168.1.50';
  return `node tv-bridge.mjs ${ip}${state.bridgePort !== 8555 ? ` --port ${state.bridgePort}` : ''}`;
}

function levelBlurb(key) {
  return {
    safe: 'Nothing else needs it. Turning it off just frees up space and stops it running in the background.',
    careful: 'Fine to turn off, but you lose the feature in the note, like casting or the photo screensaver.',
    expert: 'Something else may stop working, like voice search or updates. Read the note first.',
    keep: 'Your TV needs it to work. These are locked, so you cannot turn them off by mistake.',
    unknown: 'Came with your TV but is not in our list yet. Look it up before you touch it.',
  }[key];
}

function wireCopyButtons(root = document) {
  root.querySelectorAll('[data-copy]').forEach((b) => {
    b.onclick = async () => {
      const text = document.getElementById(b.dataset.copy).textContent;
      try {
        await navigator.clipboard.writeText(text);
        toast('Copied', { kind: 'ok', timeout: 1500 });
      } catch {
        toast('Could not copy. Select the text and copy it yourself.', { kind: 'warn' });
      }
    };
  });
}

// ---------- Connecting ----------

async function connect(via) {
  if (state.connecting) return;
  state.connecting = true;
  renderHome();
  let conn;
  try {
    if (via === 'demo') {
      conn = createDemoTv();
    } else {
      // The ADB library is only loaded when you connect a real TV, so the
      // first page opens faster.
      const adb = await import('./connect/adb.js');
      conn = via === 'usb' ? await adb.connectUsb() : await adb.connectBridge(`ws://127.0.0.1:${state.bridgePort}`);
    }
    if (!conn) return; // You closed the USB picker.
    const session = new TvSession(conn.run, { name: conn.name });
    await session.loadInfo();
    await session.refresh();
    history = via === 'demo' ? new History(memoryStorage()) : new History(storage);
    Object.assign(state, { session, conn, via, selected: new Set(), busy: new Set(), level: 'suggested', show: 'all', query: '' });
    // "disconnected" can finish normally or with an error. Either way the TV is gone.
    const gone = () => {
      if (state.conn === conn) {
        toast('The TV disconnected.', { kind: 'warn' });
        disconnect();
      }
    };
    conn.disconnected?.then(gone, gone);
    toast(`Connected to ${session.info.model}`, { kind: 'ok' });
  } catch (e) {
    console.error(e);
    // Let go of the TV, so pressing Connect again starts clean.
    if (conn && state.conn !== conn) {
      try { await conn.close?.(); } catch { /* already gone */ }
    }
    toast(friendlyError(e), { kind: 'error', timeout: 9000 });
  } finally {
    state.connecting = false;
    state.session ? renderDashboard() : renderHome();
  }
}

function friendlyError(e) {
  const m = String(e?.message || e);
  if (e?.name === 'NotFoundError' || /No device selected/i.test(m)) return 'No TV was picked.';
  if (e?.name === 'SecurityError') return 'The browser blocked USB access. Allow it and try again.';
  return m;
}

async function disconnect() {
  const conn = state.conn;
  Object.assign(state, { session: null, conn: null, via: null, selected: new Set(), busy: new Set(), connecting: false });
  document.body.classList.remove('has-bulk');
  try { await conn?.close?.(); } catch { /* already gone */ }
  renderHome();
}

// ---------- Screen 2: the app list ----------

function visibleApps() {
  const q = state.query.toLowerCase();
  return state.session.apps
    .filter((a) => {
      if (state.level === 'suggested') { if (!['safe', 'careful'].includes(a.level)) return false; }
      else if (state.level !== 'all' && a.level !== state.level) return false;
      if (state.show === 'on' && a.state !== 'active') return false;
      if (state.show === 'off' && a.state === 'active') return false;
      if (q && !`${a.name} ${a.id} ${a.brand} ${a.note}`.toLowerCase().includes(q)) return false;
      return true;
    })
    .sort((a, b) => LEVELS[a.level].order - LEVELS[b.level].order || a.name.localeCompare(b.name));
}

function stats() {
  const apps = state.session.apps;
  return {
    total: apps.filter((a) => a.state !== 'removed').length,
    removable: apps.filter((a) => a.level === 'safe' && a.state === 'active').length,
    off: apps.filter((a) => a.state !== 'active').length,
    changes: history.list(tvKey()).length,
  };
}

function renderDashboard() {
  const { info } = state.session;
  const s = stats();
  const viaLabel = { usb: 'USB', wifi: 'Wi-Fi', demo: 'Demo' }[state.via];
  const levelChips = [['suggested', 'Suggested'], ['safe', 'Safe'], ['careful', 'Careful'], ['expert', 'Expert'], ['unknown', 'Unknown'], ['keep', 'Keep'], ['all', 'All']];
  const counts = Object.fromEntries(levelChips.map(([k]) => [k, state.session.apps.filter((a) => k === 'all' || (k === 'suggested' ? ['safe', 'careful'].includes(a.level) : a.level === k)).length]));

  app.innerHTML = `
    <section class="device card">
      <div class="device-main">
        <div class="tv-icon" aria-hidden="true"><svg viewBox="0 0 32 32"><rect x="3" y="6" width="26" height="17" rx="3" /><rect x="11" y="25" width="10" height="2" rx="1" /></svg></div>
        <div>
          <h1 class="device-name">${esc(info.model)}</h1>
          <p class="device-meta">${esc(info.maker)}${info.android ? ` · Android ${esc(info.android)}` : ''} · <span class="live-dot"></span> ${state.via === 'demo' ? 'Demo mode' : `Connected over ${esc(viaLabel)}`}</p>
        </div>
      </div>
      <div class="device-actions">
        <button class="btn btn-ghost" data-act="history">${ICON.undo} History</button>
        <button class="btn btn-ghost" data-act="disconnect">Disconnect</button>
      </div>
    </section>

    <section class="stats">
      <div class="stat card"><b>${s.total}</b><span>apps on the TV</span></div>
      <div class="stat card stat-safe"><b>${s.removable}</b><span>safe to turn off</span></div>
      <div class="stat card"><b>${s.off}</b><span>off or removed</span></div>
      <div class="stat card"><b>${s.changes}</b><span>changes you can undo</span></div>
    </section>

    <section class="toolbar">
      <label class="search">${ICON.search}<input id="q" type="search" placeholder="Search apps" value="${esc(state.query)}" autocomplete="off" /></label>
      <div class="chips" role="group" aria-label="Safety level">
        ${levelChips.map(([k, label]) => `<button class="chip ${state.level === k ? 'on' : ''} ${k !== 'all' && k !== 'suggested' ? 'chip-' + k : ''}" data-level="${k}">${label}<span>${counts[k]}</span></button>`).join('')}
      </div>
      <div class="seg" role="group" aria-label="Show">
        ${[['all', 'All'], ['on', 'On'], ['off', 'Off']].map(([k, l]) => `<button class="${state.show === k ? 'on' : ''}" data-show="${k}">${l}</button>`).join('')}
      </div>
    </section>

    <div class="list-head">
      <label class="check-all"><input type="checkbox" id="check-all" /> <span>Select all shown</span></label>
      <button class="link-btn" data-act="pick-safe">Select every safe app that is on</button>
    </div>
    <section id="list" class="list"></section>
    <div id="bulk" class="bulk" hidden></div>`;

  app.querySelector('#q').oninput = (e) => { state.query = e.target.value; renderList(); };
  app.querySelectorAll('[data-level]').forEach((b) => (b.onclick = () => { state.level = b.dataset.level; renderDashboard(); }));
  app.querySelectorAll('[data-show]').forEach((b) => (b.onclick = () => { state.show = b.dataset.show; renderDashboard(); }));
  app.querySelector('[data-act="disconnect"]').onclick = disconnect;
  app.querySelector('[data-act="history"]').onclick = openHistory;
  app.querySelector('[data-act="pick-safe"]').onclick = () => {
    state.selected = new Set(state.session.apps.filter((a) => a.level === 'safe' && a.state === 'active').map((a) => a.id));
    if (state.level !== 'safe') state.level = 'safe';
    state.show = 'on';
    renderDashboard();
  };
  app.querySelector('#check-all').onchange = (e) => {
    const shown = visibleApps().filter((a) => a.level !== 'keep');
    shown.forEach((a) => (e.target.checked ? state.selected.add(a.id) : state.selected.delete(a.id)));
    renderList();
  };
  // On phones the chips scroll sideways. Keep the picked one in view.
  app.querySelector('.chip.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  renderList();
}

function renderList() {
  const list = app.querySelector('#list');
  if (!list) return;
  const apps = visibleApps();
  if (!apps.length) {
    list.innerHTML = `<div class="empty card"><p>No apps match.</p><button class="btn btn-ghost" data-act="reset">Show everything</button></div>`;
    list.querySelector('[data-act="reset"]').onclick = () => { Object.assign(state, { level: 'all', show: 'all', query: '' }); renderDashboard(); };
  } else {
    list.innerHTML = apps.map(appRow).join('');
  }
  list.querySelectorAll('[data-pick]').forEach((c) => (c.onchange = () => {
    c.checked ? state.selected.add(c.dataset.pick) : state.selected.delete(c.dataset.pick);
    renderBulk();
  }));
  list.querySelectorAll('[data-do]').forEach((b) => (b.onclick = () => runActions([b.dataset.id], b.dataset.do)));
  const all = app.querySelector('#check-all');
  const pickable = apps.filter((a) => a.level !== 'keep');
  all.checked = pickable.length > 0 && pickable.every((a) => state.selected.has(a.id));
  renderBulk();
}

function appRow(a) {
  const busy = state.busy.has(a.id);
  const locked = a.level === 'keep';
  const stateLabel = { active: 'On', disabled: 'Off', removed: 'Removed' }[a.state];
  const btn = (action, label, style) =>
    `<button class="btn ${style} btn-sm" data-do="${action}" data-id="${a.id}" ${busy ? 'disabled' : ''}>${label}</button>`;
  // Remove is only offered for apps that came with the TV, because only
  // those have a spare copy in the system to bring back later.
  const removeBtn = a.system ? btn('remove', 'Remove', 'btn-ghost') : '';
  let actions;
  if (a.state === 'removed') actions = btn('restore', 'Bring back', 'btn-ok');
  else if (a.state === 'disabled') actions = btn('enable', 'Turn on', 'btn-ok') + (locked ? '' : removeBtn);
  else if (locked) actions = `<span class="locked">${ICON.lock} Protected</span>`;
  else actions = btn('disable', 'Turn off', 'btn-primary') + removeBtn;

  return `
    <article class="row card ${a.state !== 'active' ? 'is-off' : ''} ${busy ? 'is-busy' : ''}">
      <label class="row-check">${locked ? '' : `<input type="checkbox" data-pick="${a.id}" ${state.selected.has(a.id) ? 'checked' : ''} aria-label="Select ${esc(a.name)}" />`}</label>
      <div class="avatar" style="--h:${hue(a.brand)}">${esc(initials(a.name))}</div>
      <div class="row-text">
        <div class="row-title">
          <h3>${esc(a.name)}</h3>
          <span class="badge lv-${a.level}">${esc(LEVELS[a.level].label)}</span>
          <span class="pill st-${a.state}">${stateLabel}</span>
        </div>
        <p class="pkg">${esc(a.id)}</p>
        <p class="note-text">${esc(a.note)}</p>
      </div>
      <div class="row-actions">${busy ? '<div class="spinner spinner-sm"></div>' : actions}</div>
    </article>`;
}

function renderBulk() {
  const bar = app.querySelector('#bulk');
  if (!bar) return;
  const n = state.selected.size;
  bar.hidden = n === 0;
  // Lift the pop up messages so they sit above this bar.
  document.body.classList.toggle('has-bulk', n > 0);
  if (!n) return;
  bar.innerHTML = `
    <span><b>${n}</b> selected</span>
    <div class="bulk-actions">
      <button class="btn btn-ghost btn-sm" data-bulk="clear">Clear</button>
      <button class="btn btn-ghost btn-sm" data-bulk="remove">Remove</button>
      <button class="btn btn-primary btn-sm" data-bulk="disable">Turn off ${n}</button>
    </div>`;
  bar.querySelector('[data-bulk="clear"]').onclick = () => { state.selected.clear(); renderList(); };
  bar.querySelector('[data-bulk="disable"]').onclick = () => runActions([...state.selected], 'disable');
  bar.querySelector('[data-bulk="remove"]').onclick = () => runActions([...state.selected], 'remove');
}

// ---------- Doing things to apps ----------

const VERB = { disable: 'Turned off', enable: 'Turned on', remove: 'Removed', restore: 'Brought back' };

async function runActions(ids, action) {
  const session = state.session;
  let apps = ids.map((id) => session.apps.find((a) => a.id === id)).filter(Boolean);
  // Skip apps that are already in the state you asked for, locked ones,
  // and apps that cannot be removed safely (see appRow).
  const skipped = action === 'remove' ? apps.filter((a) => !a.system && a.state !== 'removed') : [];
  apps = apps.filter((a) => {
    if (action === 'disable') return a.level !== 'keep' && a.state === 'active';
    if (action === 'remove') return a.level !== 'keep' && a.system && a.state !== 'removed';
    if (action === 'enable') return a.state === 'disabled';
    if (action === 'restore') return a.state === 'removed';
    return false;
  });
  if (skipped.length) {
    toast(`Skipped ${skipped.map((a) => a.name).join(', ')}: installed later, so removing would delete it for good. Turn it off instead.`, { kind: 'warn', timeout: 8000 });
  }
  if (!apps.length) {
    if (!skipped.length) toast('Nothing to change. Those apps are already like that.', { kind: 'info' });
    return;
  }

  const risky = apps.filter((a) => a.level === 'expert' || a.level === 'unknown');
  if (action === 'remove' || ((action === 'disable') && (risky.length || apps.length > 1))) {
    const ok = await confirmBox(confirmText(action, apps, risky));
    if (!ok) return;
  }

  const done = [];
  const failed = [];
  for (const a of apps) {
    state.busy.add(a.id);
    renderList();
    const before = a.state;
    try {
      await session.act(action, a.id);
      done.push({ ...a, before });
      if (action === 'disable' || action === 'remove') {
        history.add(tvKey(), { id: a.id, name: a.name, action, before });
      } else {
        history.forget(tvKey(), a.id);
      }
    } catch (e) {
      failed.push(`${a.name}: ${e.message}`);
    } finally {
      state.busy.delete(a.id);
      state.selected.delete(a.id);
    }
  }
  // Read the list again so what you see always matches the TV.
  try { await session.refresh(); } catch { /* keep what we have */ }
  if (state.session === session) renderDashboard();

  if (done.length) {
    const what = done.length === 1 ? done[0].name : `${done.length} apps`;
    const undoable = action === 'disable' || action === 'remove';
    toast(`${VERB[action]} ${what}`, {
      kind: 'ok',
      action: undoable ? 'Undo' : null,
      // This Undo only takes back what just happened, not older changes.
      onAction: () => undoMany(done.map((a) => ({ id: a.id, to: a.before, onlyLast: true }))),
    });
  }
  if (failed.length) toast(failed.join(' · '), { kind: 'error', timeout: 9000 });
}

function confirmText(action, apps, risky) {
  const names = apps.slice(0, 8).map((a) => `<li><b>${esc(a.name)}</b> <span class="badge lv-${a.level}">${esc(LEVELS[a.level].label)}</span></li>`).join('');
  const more = apps.length > 8 ? `<li>and ${apps.length - 8} more</li>` : '';
  const warn = risky.length
    ? `<p class="note note-warn">${risky.length === 1 ? 'One of these is' : `${risky.length} of these are`} marked Expert or Unknown. Read their notes first. You can always undo from History.</p>`
    : '';
  if (action === 'remove') {
    return {
      title: `Remove ${apps.length === 1 ? apps[0].name : apps.length + ' apps'}?`,
      body: `<p>The app is hidden from your user, but the TV keeps the original copy in the system. You can bring it back here, or with a factory reset.</p><ul class="pick-list">${names}${more}</ul>${warn}`,
      yes: 'Remove',
      danger: true,
    };
  }
  return {
    title: `Turn off ${apps.length === 1 ? apps[0].name : apps.length + ' apps'}?`,
    body: `<p>Turned off apps stay on the TV but cannot run or show up. You can turn them back on any time.</p><ul class="pick-list">${names}${more}</ul>${warn}`,
    yes: 'Turn off',
    danger: risky.length > 0,
  };
}

// Puts apps back the way they were. Each item is { id, to, onlyLast }.
// With no "to", the app goes back to how it was before your first change.
async function undoMany(items) {
  const session = state.session;
  if (!session) return;
  const entries = history.list(tvKey());
  let ok = 0;
  const failed = [];
  for (const { id, to, onlyLast } of items) {
    // History is newest first, so the last match is the very first change.
    const first = entries.filter((e) => e.id === id).pop();
    const target = (to ?? first?.before) === 'disabled' ? 'disabled' : 'active';
    const name = session.apps.find((a) => a.id === id)?.name || first?.name || id;
    state.busy.add(id);
    renderList();
    try {
      await session.setState(id, target);
      onlyLast ? history.forgetLast(tvKey(), id) : history.forget(tvKey(), id);
      ok++;
    } catch (e) {
      failed.push(`${name}: ${e.message}`);
    } finally {
      state.busy.delete(id);
    }
  }
  try { await session.refresh(); } catch { /* keep what we have */ }
  if (state.session === session) renderDashboard();
  if (ok) toast(`Put back ${ok === 1 ? '1 app' : ok + ' apps'}`, { kind: 'ok' });
  if (failed.length) toast(failed.join(' · '), { kind: 'error', timeout: 9000 });
}

function openHistory() {
  const entries = history.list(tvKey());
  const ids = [...new Set(entries.map((e) => e.id))];
  const script = buildScript(entries.slice().reverse().map(({ id, action }) => ({ id, action })));
  dialog.innerHTML = `
    <div class="dialog-inner dialog-wide">
      <h2>History</h2>
      ${entries.length ? `
        <p>Everything you changed on this TV. Undo puts an app back exactly how it was.</p>
        <ul class="history">
          ${entries.map((e) => `
            <li>
              <div><b>${esc(e.name)}</b><span>${esc(VERB[e.action])} · ${esc(new Date(e.at).toLocaleString())}</span></div>
              <button class="btn btn-ghost btn-sm" data-undo="${esc(e.id)}">${ICON.undo} Undo</button>
            </li>`).join('')}
        </ul>
        <details class="script">
          <summary>Show these changes as an adb script</summary>
          <p class="hint">Handy for doing the same thing on a second TV from a terminal.</p>
          <div class="codebox codebox-tall"><pre id="script-text">${esc(script)}</pre><button class="icon-btn" data-copy="script-text" title="Copy">${ICON.copy}</button></div>
        </details>`
        : '<p class="empty-history">No changes yet. When you turn apps off, they show up here so you can undo them.</p>'}
      <div class="dialog-actions">
        ${entries.length ? '<button class="btn btn-warn" data-undo-all>Undo everything</button>' : ''}
        <button class="btn btn-primary" data-close>Close</button>
      </div>
    </div>`;
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  dialog.querySelectorAll('[data-undo]').forEach((b) => (b.onclick = () => { dialog.close(); undoMany([{ id: b.dataset.undo }]); }));
  const all = dialog.querySelector('[data-undo-all]');
  if (all) all.onclick = () => { dialog.close(); undoMany(ids.map((id) => ({ id }))); };
  wireCopyButtons(dialog);
  dialog.showModal();
}

// Close pop ups when you click the dark area around them.
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });

// Open the demo straight away with ?demo, handy for screenshots.
if (new URLSearchParams(location.search).has('demo')) connect('demo');
else renderHome();
