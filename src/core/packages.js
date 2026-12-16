// This is our own list of apps that often come preinstalled on Android TVs,
// with a short note in plain English about what happens if you turn each one off.
//
// We wrote these notes ourselves. We used the Universal Android Debloater
// project (https://github.com/Universal-Debloater-Alliance/universal-android-debloater-next-generation)
// as a reference to double check some package names, but none of its text is copied here.
//
// Each app gets one of four levels:
//   safe    - turning it off is fine for almost everyone
//   careful - fine, but you lose the feature the note talks about
//   expert  - only do this if you know why, something else may stop working
//   keep    - the TV needs this, so the app will not let you touch it

export const LEVELS = {
  safe: { label: 'Safe', long: 'Safe to turn off', order: 0 },
  careful: { label: 'Careful', long: 'Fine, but you lose a feature', order: 1 },
  expert: { label: 'Expert', long: 'Only if you know why', order: 2 },
  keep: { label: 'Keep', long: 'Your TV needs this', order: 3 },
  unknown: { label: 'Unknown', long: 'Not in our list yet', order: 4 },
};

// brand is just a tag to help you find things, it does not change what we do.
const P = (id, name, brand, level, note) => ({ id, name, brand, level, note });

export const PACKAGES = [
  // Google apps you can get back from the Play Store at any time
  P('com.google.android.youtube.tv', 'YouTube', 'Google', 'safe', 'The YouTube app. Turn it off only if you never watch YouTube on this TV. You can turn it back on here or get it from the Play Store.'),
  P('com.google.android.youtube.tvmusic', 'YouTube Music', 'Google', 'safe', 'Music streaming app. Nothing else needs it.'),
  P('com.google.android.youtube.tvkids', 'YouTube Kids', 'Google', 'safe', 'The kids version of YouTube. Nothing else needs it.'),
  P('com.google.android.youtube.tvunplugged', 'YouTube TV', 'Google', 'safe', 'Paid live TV service from Google, US only. Safe if you do not pay for it.'),
  P('com.google.android.play.games', 'Google Play Games', 'Google', 'safe', 'A game hub that most people never open. Games still work without it.'),
  P('com.google.android.music', 'Google Play Music', 'Google', 'safe', 'This app was shut down years ago. It does nothing now.'),
  P('com.google.android.videos', 'Google TV (Play Movies)', 'Google', 'careful', 'The store for buying and renting movies. On Google TV models the Shop row on the home screen may go empty.'),
  P('com.google.android.apps.tv.dreamx', 'Ambient mode', 'Google', 'careful', 'The photo and art screensaver on Google TV. Turn it off and the TV will use a plain screensaver or a black screen.'),
  P('com.google.android.backdrop', 'Backdrop', 'Google', 'careful', 'The photo screensaver on older Android TV models. You lose the pretty pictures when the TV is idle.'),
  P('com.android.dreams.basic', 'Basic screensaver', 'Android', 'safe', 'The simple colour screensaver. Nothing else needs it.'),
  P('com.android.dreams.phototable', 'Photo screensaver', 'Android', 'safe', 'An old photo table screensaver that almost no one uses.'),
  P('com.google.android.tv.bugreportsender', 'Bug report sender', 'Google', 'safe', 'Sends crash reports to Google. Your TV works the same without it.'),
  P('com.google.android.feedback', 'Feedback', 'Google', 'safe', 'The "send feedback" screen. Nothing breaks without it.'),
  P('com.google.android.apps.tv.netoscope', 'Network diagnostics', 'Google', 'safe', 'A tool that checks your internet when something goes wrong. Most people never see it.'),
  P('com.google.android.tv.remote.service', 'Phone remote service', 'Google', 'careful', 'Lets the Google TV app on your phone act as a remote. Turn it off and the phone remote stops working.'),
  P('com.google.android.apps.mediashell', 'Chromecast built-in', 'Google', 'careful', 'Lets you cast videos from your phone to the TV. Turn it off and the cast button on your phone will not find this TV.'),
  P('com.google.android.katniss', 'Google app for Android TV', 'Google', 'expert', 'Powers voice search and the Google Assistant. Turn it off and the mic button on the remote stops working.'),
  P('com.google.android.speech.pumpkin', 'Offline voice commands', 'Google', 'careful', 'Understands simple voice commands without the internet. Only matters if you talk to your TV.'),
  P('com.google.android.tts', 'Speech services', 'Google', 'careful', 'Reads text out loud. Needed by TalkBack and some apps that speak. Safe if you do not use those.'),
  P('com.google.android.marvin.talkback', 'TalkBack', 'Google', 'careful', 'Screen reader for people who cannot see the screen well. Keep it if anyone in your home uses it.'),
  P('com.google.android.tv', 'Live Channels', 'Google', 'careful', 'Watches channels from an antenna or cable box plugged into the TV. Safe if you only stream.'),
  P('com.google.android.tvrecommendations', 'Android TV Core Services', 'Google', 'expert', 'Fills the rows of suggestions on the home screen. On some TVs the home screen acts up without it.'),
  P('com.google.android.tv.frameworkpackagestubs', 'Activity stub', 'Google', 'expert', 'A small helper that catches links apps try to open. Some apps may show errors without it.'),
  P('com.android.printspooler', 'Print service', 'Android', 'safe', 'Lets apps print. Nobody prints from a TV.'),
  P('com.android.wallpaper.livepicker', 'Live wallpaper picker', 'Android', 'safe', 'Picks moving wallpapers, which TVs do not use.'),
  P('com.android.cts.priv.ctsshim', 'Test helper', 'Android', 'careful', 'A leftover from Google\'s factory tests. It does nothing for you, but a few TVs complain when it is gone.'),
  P('com.android.cts.ctsshim', 'Test helper', 'Android', 'careful', 'A leftover from Google\'s factory tests. It does nothing for you, but a few TVs complain when it is gone.'),
  P('com.android.vending', 'Google Play Store', 'Google', 'expert', 'Installs and updates apps. Turn it off and your apps stop getting updates and you cannot install new ones.'),

  // Streaming apps that TV makers add because they get paid to
  P('com.netflix.ninja', 'Netflix', 'Streaming', 'safe', 'Turn it off if you do not use Netflix. The Netflix button on your remote will do nothing.'),
  P('com.netflix.partner.activation', 'Netflix partner helper', 'Streaming', 'safe', 'Helps the preinstalled Netflix sign in on first start. Not needed after that.'),
  P('com.amazon.amazonvideo.livingroom', 'Prime Video', 'Streaming', 'safe', 'Turn it off if you do not use Prime Video. The Prime button on your remote will do nothing.'),
  P('com.disney.disneyplus', 'Disney+', 'Streaming', 'safe', 'Turn it off if you do not use Disney+.'),
  P('com.spotify.tv.android', 'Spotify', 'Streaming', 'safe', 'Turn it off if you do not use Spotify on the TV.'),
  P('com.apple.atve.androidtv.appletv', 'Apple TV', 'Streaming', 'safe', 'Turn it off if you do not use Apple TV+.'),
  P('com.apple.atve.sony.appletv', 'Apple TV (Sony)', 'Streaming', 'safe', 'The Sony build of Apple TV+. Turn it off if you do not use it.'),
  P('com.hulu.livingroomplus', 'Hulu', 'Streaming', 'safe', 'Turn it off if you do not use Hulu.'),
  P('tv.pluto.android', 'Pluto TV', 'Streaming', 'safe', 'Free TV with ads. Turn it off if you do not watch it.'),
  P('com.plexapp.android', 'Plex', 'Streaming', 'safe', 'Media player for your own movie library. Turn it off if you do not use Plex.'),
  P('com.nousguide.android.rbtv', 'Red Bull TV', 'Streaming', 'safe', 'Sports and events channel. Nothing else needs it.'),
  P('tv.alphonso.alphonso_eula', 'Alphonso', 'Tracking', 'safe', 'Watches what is on your screen to show you targeted ads. Turning it off is a privacy win.'),

  // Sony Bravia
  P('com.sony.dtv.smarthelp', 'Help guide', 'Sony', 'safe', 'The built in user manual. Nothing breaks without it.'),
  P('com.sony.dtv.sonyselect', 'Sony Select', 'Sony', 'safe', 'A row of apps Sony wants you to try. Safe to turn off.'),
  P('com.sony.dtv.livingfit', 'Living Decor', 'Sony', 'safe', 'Shows pictures and a clock when you are not watching. Different from the screensaver.'),
  P('com.sony.dtv.seeds.iot', 'Smart speaker control', 'Sony', 'careful', 'Lets an Alexa or Google speaker turn the TV on and off. Safe if you do not do that.'),
  P('com.sony.dtv.timers', 'Timers', 'Sony', 'careful', 'Sleep and wake timers. On some models the Timer button stops working without it.'),
  P('com.sony.dtv.calibrationmonitor', 'Calman for Bravia', 'Sony', 'careful', 'Colour calibration tool for experts. Safe if you never calibrate your screen.'),
  P('com.sony.dtv.tvx', 'Sony TV player', 'Sony', 'keep', 'Shows the picture from antenna, cable and HDMI inputs. The TV needs it.'),

  // Xiaomi Mi Box and Mi TV
  P('com.mitv.tvhome.michannel', 'Mi Channel', 'Xiaomi', 'safe', 'A feed of videos and ads from Xiaomi. Safe to turn off.'),
  P('com.miui.tv.analytics', 'Xiaomi analytics', 'Xiaomi', 'safe', 'Sends usage data to Xiaomi. Turning it off is a privacy win.'),
  P('com.xiaomi.android.tvsetup.partnercustomizer', 'Setup customizer', 'Xiaomi', 'safe', 'Installs partner apps during first setup. Not needed after that.'),
  P('com.mitv.download.service', 'Xiaomi download service', 'Xiaomi', 'careful', 'Downloads things for Xiaomi apps in the background. Usually safe.'),
  P('com.mitv.videoplayer', 'Mi video player', 'Xiaomi', 'careful', 'Xiaomi\'s video player, which shows ads. You may need another player for files on a USB stick.'),
  P('com.mitv.milinkservice', 'Mi screen casting', 'Xiaomi', 'careful', 'Lets Xiaomi phones mirror their screen to the TV.'),
  P('com.mitv.tvhome.atv', 'PatchWall', 'Xiaomi', 'expert', 'Xiaomi\'s own home screen. Only turn it off if your TV also has the normal Android TV home screen, or you may end up with no home screen.'),
  P('mitv.service', 'Mi TV service', 'Xiaomi', 'expert', 'Core Xiaomi TV service. Some people turn it off, but picture and input settings can break.'),

  // TCL
  P('com.tcl.waterfall.overseas', 'TCL Channel', 'TCL', 'safe', 'Free streaming channels with ads from TCL. Safe to turn off.'),
  P('com.tcl.guard', 'TV Guard', 'TCL', 'careful', 'A "cleaner" app that runs all the time and shows pop ups. Most people do not need it.'),

  // Nvidia Shield
  P('com.nvidia.tegrazone3', 'Nvidia Games', 'Nvidia', 'safe', 'A game store front. Games you already have keep working.'),
  P('com.nvidia.stats', 'Nvidia stats', 'Nvidia', 'safe', 'Sends usage data to Nvidia. Turning it off is a privacy win.'),
  P('com.nvidia.feedback', 'Nvidia feedback', 'Nvidia', 'safe', 'The "send feedback" screen. Nothing else needs it.'),
  P('com.plexapp.mediaserver.smb', 'Plex Media Server', 'Nvidia', 'safe', 'Turns the Shield into a Plex server. Safe if you do not run one.'),
  P('com.nvidia.ota', 'Nvidia system updates', 'Nvidia', 'expert', 'Downloads Shield updates. Turn it off and you stop getting fixes and security patches.'),
  P('com.nvidia.shieldtech.accessoryserver', 'Shield accessories', 'Nvidia', 'keep', 'Talks to the Shield remote and controller. Without it they stop working.'),

  // Amazon Fire TV
  P('com.amazon.bueller.photos', 'Amazon Photos', 'Amazon', 'safe', 'Shows your Amazon Photos. Safe if you do not use them.'),
  P('com.amazon.bueller.music', 'Amazon Music', 'Amazon', 'safe', 'Music streaming. Safe if you do not use it.'),
  P('com.amazon.ags.app', 'GameCircle', 'Amazon', 'safe', 'An old Amazon game service that is shut down.'),
  P('com.amazon.device.crashmanager', 'Crash reports', 'Amazon', 'safe', 'Sends crash reports to Amazon. The TV works the same without it.'),
  P('com.amazon.dp.logger', 'Amazon logger', 'Amazon', 'careful', 'Collects logs for Amazon. Usually safe, but Fire TV may turn it back on after an update.'),
  P('com.amazon.avod', 'Prime Video (Fire TV)', 'Amazon', 'careful', 'Prime Video built into Fire TV. Parts of the home screen may look empty without it.'),
  P('com.amazon.vizzini', 'Alexa voice', 'Amazon', 'expert', 'Powers the Alexa button on the remote. Voice search stops working without it.'),
  P('com.amazon.device.software.ota', 'Fire TV updates', 'Amazon', 'expert', 'Downloads Fire OS updates. Turn it off and you stop getting fixes and security patches.'),
  P('com.amazon.tv.forcedotaupdater.v2', 'Forced updates', 'Amazon', 'expert', 'Forces big updates to install. Some people turn it off to stay on an older version.'),
  P('com.amazon.venezia', 'Amazon Appstore', 'Amazon', 'keep', 'The app store on Fire TV. The app list breaks without it.'),
  P('com.amazon.tv.launcher', 'Fire TV home', 'Amazon', 'keep', 'The Fire TV home screen.'),
  P('com.amazon.tv.ime', 'Fire TV keyboard', 'Amazon', 'keep', 'The on screen keyboard. You could not type passwords without it.'),

  // Core parts of Android TV. The app refuses to touch these.
  P('com.google.android.tvlauncher', 'Android TV Home', 'Google', 'keep', 'The home screen on Android TV. Some TVs reset themselves when it is gone.'),
  P('com.google.android.apps.tv.launcherx', 'Google TV Home', 'Google', 'keep', 'The home screen on Google TV.'),
  P('com.google.android.leanbacklauncher', 'Android TV Home (old)', 'Google', 'keep', 'The home screen on older Android TV models.'),
  P('com.google.android.tungsten.setupwraith', 'TV setup', 'Google', 'keep', 'The first time setup. On some TVs, like Sony, the volume controls break without it.'),
  P('com.google.android.tv.axel', 'Remote IR service', 'Google', 'keep', 'Lets the remote control the volume of your soundbar or TV.'),
  P('com.google.android.leanback.ime', 'TV keyboard', 'Google', 'keep', 'The on screen keyboard. You could not type passwords without it.'),
  P('com.google.android.inputmethod.latin', 'Gboard', 'Google', 'keep', 'The on screen keyboard on some TVs. You could not type without it.'),
  P('com.google.android.gms', 'Google Play services', 'Google', 'keep', 'Almost every Google feature and many apps need this.'),
  P('com.google.android.gsf', 'Google services framework', 'Google', 'keep', 'Signs you in to your Google account.'),
  P('com.google.android.webview', 'Android System WebView', 'Google', 'keep', 'Shows web pages inside apps. Many apps crash without it.'),
  P('com.android.tv.settings', 'Settings', 'Android', 'keep', 'The Settings app. You need it to undo things.'),
  P('com.android.systemui', 'System UI', 'Android', 'keep', 'Draws the volume bar, notifications and more.'),
  P('com.android.providers.tv', 'TV storage', 'Android', 'keep', 'Stores the channel list for every TV app.'),
];

// Whole families of packages that the TV needs. Anything whose name starts
// with one of these is treated as "keep" even if it is not in the list above.
export const KEEP_PREFIXES = [
  'com.android.providers.',
  'com.android.bluetooth',
  'com.android.shell',
  'com.android.packageinstaller',
  'com.google.android.packageinstaller',
  'com.android.permissioncontroller',
  'com.google.android.permissioncontroller',
  'com.android.networkstack',
  'com.google.android.networkstack',
  'com.android.inputdevices',
  'com.android.externalstorage',
  'com.android.server.',
  'com.droidlogic',
  'com.mediatek.',
  'com.realtek.',
  'com.amlogic.',
];

// The one package that must never be touched: Android itself.
const KEEP_EXACT = new Set(['android']);

const BY_ID = new Map(PACKAGES.map((p) => [p.id, p]));

// Look up what we know about a package. If it is not in our list we still
// return something useful, so every app on the TV gets a card.
export function describe(id, { system = true } = {}) {
  const known = BY_ID.get(id);
  if (known) return known;
  if (KEEP_EXACT.has(id) || KEEP_PREFIXES.some((p) => id.startsWith(p))) {
    return { id, name: prettyName(id), brand: 'System', level: 'keep', note: 'Part of the system that runs your TV. Leave it alone.' };
  }
  return {
    id,
    name: prettyName(id),
    brand: system ? 'Other' : 'Installed by you',
    level: 'unknown',
    note: system
      ? 'Came with the TV, but it is not in our list yet. Look it up before you turn it off.'
      : 'You or an app store installed this. You can uninstall it the normal way from Settings too.',
  };
}

// Turn "com.example.cool_player" into "Cool player" so it reads a bit nicer.
export function prettyName(id) {
  const parts = id.split('.').filter((s) => !['com', 'android', 'google', 'tv', 'app', 'apps', 'org', 'net'].includes(s));
  const last = (parts[parts.length - 1] || id).replace(/[_-]+/g, ' ');
  return last.charAt(0).toUpperCase() + last.slice(1);
}
