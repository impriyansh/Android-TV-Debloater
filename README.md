# Android TV Debloater

Your TV came with too many apps. This web page connects to your Android TV,
shows every app that came with it with a plain-English note about what it
does, and lets you switch off the ones you never use. Every change can be
undone with one click.

**Try it:** https://impriyansh.github.io/Android-TV-Debloater/
(press **Try a demo** if you do not have a TV nearby)

![The app list, connected to a demo TV](docs/dashboard.png)

<img src="docs/phone.png" alt="The same list on a phone, with every safe app selected" width="300" />

## What it does

- **Connects straight from the browser.** Over a USB cable (Chrome or Edge),
  or over Wi-Fi with a tiny helper. There is no app to install on the TV.
- **Explains every app.** Almost 90 common TV apps from Google, Sony, Xiaomi,
  TCL, Nvidia and Amazon have a short note and a safety level:
  - **Safe** – nothing else needs it
  - **Careful** – fine, but you lose a feature (like casting or the photo screensaver)
  - **Expert** – something else may stop working (like voice search or updates)
  - **Keep** – the TV needs it, so the app will not let you touch it
  - **Unknown** – came with the TV but is not in the list yet
- **Gentle by default.** "Turn off" uses `pm disable-user`, which keeps the
  app on the TV but stops it from running. "Remove" uses
  `pm uninstall -k --user 0`, which hides the app for your user but keeps the
  original copy in the system. Nothing is ever deleted from the TV for good.
- **Undo anything.** Every change goes into a History list stored in your
  browser. Undo one app, or undo everything at once. You can also copy your
  changes as an `adb` script to repeat them on another TV.

## How to use it on your TV

1. **Unlock developer options.**
   - Google TV: Settings → System → About → click **Android TV OS build** 7 times.
   - Older Android TV: Settings → Device Preferences → About → click **Build** 7 times.
   - Fire TV: Settings → My Fire TV → About → click your TV's name 7 times.
2. **Turn on debugging.** Open **Developer options** and turn on
   **USB debugging** (on Fire TV it is called **ADB debugging**).
3. **Connect.**
   - **USB:** plug the TV or TV box into your computer, open the page in
     Chrome or Edge, and press **Connect with USB**. Most TVs only have USB
     ports for flash drives, which will not work. TV boxes like Chromecast
     with Google TV and Nvidia Shield do.
   - **Wi-Fi:** find your TV's IP address in Settings → Network & Internet.
     Download [`tv-bridge.mjs`](public/tv-bridge.mjs) from the page, and run
     it with [Node.js](https://nodejs.org):
     ```sh
     node tv-bridge.mjs 192.168.1.50
     ```
     Then press **Connect over Wi-Fi**. Chrome may ask to let the page reach
     devices on your network. Say yes.
4. **Press Allow on the TV.** The first time, the TV asks
   "Allow debugging?". Tick **Always allow** and press **Allow**.

When you are done you can turn USB debugging off again.

### Why Wi-Fi needs a helper

Web pages are not allowed to open plain network connections, so they cannot
reach the TV's ADB port (5555) by themselves. `tv-bridge.mjs` is a single
file, under 200 lines, that only uses what comes with Node.js. It listens on
your own computer only (`127.0.0.1:8555`) and passes bytes between the page
and the TV. It refuses any web page except this one, so other sites you
visit cannot use it.

## Run it on your computer

```sh
npm install
npm run dev        # opens the site at http://localhost:5173
npm test           # unit tests, plus a full Wi-Fi session against a pretend TV
npm run build      # builds the site into dist/
npm run check:ui   # opens the built site in Chromium at 5 screen sizes and
                   # clicks through the demo (needs Playwright installed)
```

## How it is built

- `src/core/packages.js` – the list of apps, notes and safety levels
- `src/core/pm.js` – builds the `pm` commands and reads what the TV says back.
  Package names are checked before they go into any command.
- `src/core/session.js` – one connected TV: read the app list, change an app,
  put it back
- `src/connect/adb.js` – the real connection, over WebUSB or the Wi-Fi bridge
- `src/connect/demo.js` – a pretend TV for the demo and the tests
- `public/tv-bridge.mjs` – the Wi-Fi helper
- Plain JavaScript with [Vite](https://vite.dev). Deployed to GitHub Pages by
  `.github/workflows/pages.yml` on every push to `main`.

## Where the data comes from

The app notes in `src/core/packages.js` are written for this project. Package
names were checked against the
[Universal Android Debloater Next Generation](https://github.com/Universal-Debloater-Alliance/universal-android-debloater-next-generation)
list, but none of its text is copied. If you know what an "Unknown" app on
your TV does, a pull request adding it is very welcome.

The app list on your TV is read live from the TV with `pm list packages`.
Nothing is sent anywhere else: the page has no server, no analytics and no
tracking.

## Credits

- [Tango ADB](https://github.com/yume-chan/ya-webadb) by Simon Chan (MIT),
  which speaks the ADB protocol inside the browser.
- [Universal Android Debloater Next Generation](https://github.com/Universal-Debloater-Alliance/universal-android-debloater-next-generation),
  used as a reference for package names.

## Disclaimer

Changing system apps can make parts of your TV stop working. Everything this
tool does can be undone, and a factory reset always brings every app back,
but you use it at your own risk.

## License

MIT, see [LICENSE](LICENSE).
