// The real connection to a TV, using the Tango ADB library (MIT licence,
// https://github.com/yume-chan/ya-webadb). Tango speaks the same language
// as Google's own adb tool, but runs inside the browser.

import { Adb, AdbDaemonTransport, AdbPacket, AdbPacketSerializeStream } from '@yume-chan/adb';
import { AdbDaemonWebUsbDeviceManager, AdbDaemonWebUsbDevice } from '@yume-chan/adb-daemon-webusb';
import AdbWebCredentialStore from '@yume-chan/adb-credential-web';
import { MaybeConsumable, ReadableStream, StructDeserializeStream, pipeFrom } from '@yume-chan/stream-extra';

// The browser makes a key the first time and keeps it. The TV asks
// "Allow USB debugging?" once for this key. Tick "Always allow" and it
// will not ask again.
const credentials = new AdbWebCredentialStore('Android TV Debloater');

export const usbSupported = () => typeof navigator !== 'undefined' && !!navigator.usb && !!AdbDaemonWebUsbDeviceManager.BROWSER;

// Opens the browser's USB picker, then connects to the TV you pick.
export async function connectUsb() {
  const manager = AdbDaemonWebUsbDeviceManager.BROWSER;
  if (!manager) throw new Error('This browser cannot use USB. Try Chrome or Edge on a computer.');
  const device = await manager.requestDevice();
  if (!device) return null; // You closed the picker without choosing.
  let connection;
  try {
    connection = await device.connect();
  } catch (e) {
    if (e instanceof AdbDaemonWebUsbDevice.DeviceBusyError || e?.name === 'NetworkError') {
      throw new Error('Another program is using the TV. If you have adb on this computer, run "adb kill-server" and try again.');
    }
    throw e;
  }
  try {
    return await startAdb(device.serial, connection, device.name);
  } catch (e) {
    // Let go of the USB port, so pressing Connect again starts clean.
    try { await device.raw.close(); } catch { /* already closed */ }
    throw e;
  }
}

// Connects through the small tv-bridge helper, which passes data between
// this page (WebSocket) and the TV's network ADB port (TCP 5555).
// Browsers are not allowed to open plain network connections, so the bridge
// is the piece that does it for us.
export function connectBridge(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.binaryType = 'arraybuffer';
    // The browser does not tell us why a WebSocket failed, so the message
    // covers both likely reasons.
    const fail = () => new Error(
      'Could not reach the bridge. Check that tv-bridge is running and uses the same port. If it is, look at its window: it says there if it turned this page away.'
    );
    const timer = setTimeout(() => {
      ws.close();
      reject(fail());
    }, 8000);
    ws.onerror = () => {
      clearTimeout(timer);
      reject(fail());
    };
    ws.onopen = () => {
      clearTimeout(timer);
      ws.onerror = null;
      resolve(startAdb(url, webSocketConnection(ws), 'Wi-Fi TV').catch((e) => {
        ws.close();
        throw e;
      }));
    };
  });
}

// Turns a WebSocket into the stream of ADB packets that Tango expects.
function webSocketConnection(ws) {
  const bytes = new ReadableStream({
    start(controller) {
      ws.onmessage = (e) => controller.enqueue(new Uint8Array(e.data));
      ws.onclose = () => {
        try { controller.close(); } catch { /* already closed */ }
      };
    },
  });
  const readable = bytes.pipeThrough(new StructDeserializeStream(AdbPacket));
  const writable = pipeFrom(
    new MaybeConsumable.WritableStream({
      write(chunk) { ws.send(chunk); },
      close() { ws.close(); },
    }),
    new AdbPacketSerializeStream()
  );
  return { readable, writable };
}

async function startAdb(serial, connection, name) {
  // The TV shows "Allow debugging?" during this step. We wait up to a minute
  // so you have time to pick up the remote and press Allow.
  const transport = await withTimeout(
    AdbDaemonTransport.authenticate({ serial, connection, credentialStore: credentials }),
    60000,
    'The TV did not answer. Look at the TV screen for an "Allow debugging?" box and press Allow.'
  );
  const adb = new Adb(transport);
  return {
    name: name || 'Android TV',
    // If the TV stops answering (it went to sleep, or Wi-Fi dropped), give up
    // after 30 seconds instead of waiting forever.
    run: (cmd) => withTimeout(
      adb.subprocess.noneProtocol.spawnWaitText(cmd),
      30000,
      'The TV stopped answering. Check that it is on, then connect again.'
    ),
    close: () => adb.close(),
    disconnected: adb.disconnected,
  };
}

function withTimeout(promise, ms, message) {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), ms); }),
  ]);
}
