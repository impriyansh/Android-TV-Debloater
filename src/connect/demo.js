// A pretend TV that lives inside the page. It answers the same shell commands
// a real TV does, so you can try the whole app without plugging anything in.
// The tests use it too.

const DEMO_APPS = {
  system: [
    'android', 'com.android.systemui', 'com.android.tv.settings', 'com.android.providers.tv',
    'com.android.providers.settings', 'com.android.bluetooth', 'com.android.shell',
    'com.android.printspooler', 'com.android.dreams.basic', 'com.android.wallpaper.livepicker',
    'com.android.cts.priv.ctsshim', 'com.android.vending',
    'com.google.android.gms', 'com.google.android.gsf', 'com.google.android.webview',
    'com.google.android.apps.tv.launcherx', 'com.google.android.tungsten.setupwraith',
    'com.google.android.leanback.ime', 'com.google.android.tv.axel',
    'com.google.android.youtube.tv', 'com.google.android.youtube.tvmusic', 'com.google.android.youtube.tvkids',
    'com.google.android.play.games', 'com.google.android.videos', 'com.google.android.apps.tv.dreamx',
    'com.google.android.tv.bugreportsender', 'com.google.android.feedback',
    'com.google.android.tv.remote.service', 'com.google.android.apps.mediashell',
    'com.google.android.katniss', 'com.google.android.tvrecommendations', 'com.google.android.tts',
    'com.google.android.marvin.talkback', 'com.google.android.tv',
    'com.netflix.ninja', 'com.netflix.partner.activation', 'com.amazon.amazonvideo.livingroom',
    'com.disney.disneyplus', 'com.spotify.tv.android', 'com.apple.atve.sony.appletv',
    'tv.alphonso.alphonso_eula', 'com.sony.dtv.smarthelp', 'com.sony.dtv.sonyselect',
    'com.sony.dtv.livingfit', 'com.sony.dtv.seeds.iot', 'com.sony.dtv.timers', 'com.sony.dtv.tvx',
    'com.sony.dtv.calibrationmonitor', 'com.sony.dtv.promoplayer',
  ],
  user: ['org.videolan.vlc', 'com.plexapp.android'],
};

export function createDemoTv() {
  // state is "active", "disabled" or "removed" for each app.
  const apps = new Map();
  for (const id of DEMO_APPS.system) apps.set(id, { system: true, state: 'active' });
  for (const id of DEMO_APPS.user) apps.set(id, { system: false, state: 'active' });
  // Start with a couple of apps already changed, so every filter has something in it.
  apps.set('com.google.android.music', { system: true, state: 'removed' });
  apps.get('com.google.android.feedback').state = 'disabled';

  const props = {
    'ro.product.manufacturer': 'Sony',
    'ro.product.model': 'Demo Bravia 4K',
    'ro.build.version.release': '12',
    'ro.build.version.sdk': '31',
    'ro.serialno': 'DEMO-0001',
  };

  const list = (filter) =>
    [...apps.entries()].filter(([, a]) => filter(a)).map(([id]) => `package:${id}`).join('\n');

  // Answers one simple command like "pm disable-user --user 0 com.x".
  function answer(raw) {
    const cmd = raw.trim();
    const words = cmd.split(/\s+/);
    const id = words[words.length - 1];
    const app = apps.get(id);
    if (words[0] === 'echo') return words.slice(1).join(' ');
    if (words[0] === 'getprop') return props[words[1]] ?? '';
    if (cmd.startsWith('pm list packages')) {
      const all = words.includes('-u');
      const onlySystem = words.includes('-s');
      const onlyDisabled = words.includes('-d');
      return list((a) =>
        (all || a.state !== 'removed') &&
        (!onlySystem || a.system) &&
        (!onlyDisabled || a.state === 'disabled'));
    }
    if (!app) return `Error: Unknown package: ${id}`;
    if (cmd.startsWith('pm disable-user')) {
      if (app.state === 'removed') return `Error: Unknown package: ${id}`;
      app.state = 'disabled';
      return `Package ${id} new state: disabled-user`;
    }
    if (cmd.startsWith('pm enable')) {
      if (app.state === 'removed') return `Error: Unknown package: ${id}`;
      app.state = 'active';
      return `Package ${id} new state: enabled`;
    }
    if (cmd.startsWith('pm uninstall')) {
      if (app.state === 'removed') return 'Failure [not installed for 0]';
      app.state = 'removed';
      return 'Success';
    }
    if (cmd.startsWith('pm install-existing') || cmd.startsWith('cmd package install-existing')) {
      if (!app.system && app.state === 'removed') return `Package ${id} doesn't exist`;
      // Like a real TV, bringing an app back does not switch it on if it was
      // also switched off before. We keep it simple and switch it on.
      app.state = 'active';
      return `Package ${id} installed for user: 0`;
    }
    return `/system/bin/sh: ${words[0]}: not found`;
  }

  // The real TV runs many commands joined with ";". We do the same.
  return {
    name: 'Demo TV',
    apps,
    async run(cmd) {
      await new Promise((r) => setTimeout(r, 40));
      return cmd.split(';').map((c) => answer(c)).filter((s) => s !== '').join('\n') + '\n';
    },
  };
}
