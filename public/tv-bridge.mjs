#!/usr/bin/env node
// tv-bridge: lets the Android TV Debloater web page talk to your TV over Wi-Fi.
//
// Web pages are not allowed to open plain network connections, so they cannot
// reach the TV's ADB port by themselves. This tiny program runs on your
// computer and passes bytes back and forth:
//
//   web page  <--WebSocket-->  tv-bridge (this file)  <--TCP-->  TV port 5555
//
// It only uses what comes with Node.js, so there is nothing to install.
// Run it like this (put in your TV's IP address):
//
//   node tv-bridge.mjs 192.168.1.50
//
// It only listens on your own computer (127.0.0.1), and it only accepts the
// debloater page, so other websites you visit cannot use it.

import { createServer, connect } from 'node:net';
import { createHash } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Only these pages may use the bridge: the live site and a copy running on
// your own computer. Any other web page needs --allow-origin.
// Browsers always say which page is asking (the "Origin"). Programs on your
// computer do not, and we let them in, because they could talk to the TV
// directly anyway. Only web pages need to be kept out.
const ALLOWED = [/^https:\/\/impriyansh\.github\.io$/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/];
export const originAllowed = (origin, extra = null) =>
  origin === undefined || ALLOWED.some((re) => re.test(origin)) || (!!extra && origin === extra);

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

// Wraps bytes into one WebSocket "binary" frame. Server frames are not masked.
export function encodeFrame(payload, opcode = 0x2) {
  const len = payload.length;
  let head;
  if (len < 126) {
    head = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    head = Buffer.alloc(4);
    head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(len, 2);
  } else {
    head = Buffer.alloc(10);
    head[0] = 0x80 | opcode; head[1] = 127; head.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([head, payload]);
}

// Pulls as many whole frames as it can out of the bytes we have so far.
// Returns the frames and whatever bytes are left over for next time.
export function decodeFrames(buffer) {
  const frames = [];
  let offset = 0;
  while (buffer.length - offset >= 2) {
    const b0 = buffer[offset];
    const b1 = buffer[offset + 1];
    const masked = (b1 & 0x80) !== 0;
    let len = b1 & 0x7f;
    let pos = offset + 2;
    if (len === 126) {
      if (buffer.length < pos + 2) break;
      len = buffer.readUInt16BE(pos); pos += 2;
    } else if (len === 127) {
      if (buffer.length < pos + 8) break;
      len = Number(buffer.readBigUInt64BE(pos)); pos += 8;
    }
    const maskLen = masked ? 4 : 0;
    if (buffer.length < pos + maskLen + len) break;
    const mask = masked ? buffer.subarray(pos, pos + 4) : null;
    pos += maskLen;
    const payload = Buffer.from(buffer.subarray(pos, pos + len));
    if (mask) for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i & 3];
    frames.push({ opcode: b0 & 0x0f, payload });
    offset = pos + len;
  }
  return { frames, rest: buffer.subarray(offset) };
}

function handle(socket, { tvHost, tvPort, extraOrigin }) {
  let buffered = Buffer.alloc(0);
  let tv = null;

  const refuse = (status, text) => {
    socket.end(`HTTP/1.1 ${status}\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n${text}\n`);
  };

  const onFrameData = (chunk) => {
    buffered = Buffer.concat([buffered, chunk]);
    const { frames, rest } = decodeFrames(buffered);
    buffered = rest;
    for (const { opcode, payload } of frames) {
      if (opcode === 0x0 || opcode === 0x1 || opcode === 0x2) tv.write(payload);
      else if (opcode === 0x8) { socket.end(encodeFrame(Buffer.alloc(0), 0x8)); tv.end(); }
      else if (opcode === 0x9) socket.write(encodeFrame(payload, 0xa)); // ping -> pong
    }
  };

  // First we read the browser's "please upgrade to WebSocket" request.
  const onHandshake = (chunk) => {
    buffered = Buffer.concat([buffered, chunk]);
    const end = buffered.indexOf('\r\n\r\n');
    if (end === -1) {
      if (buffered.length > 16384) refuse('400 Bad Request', 'Request too large');
      return;
    }
    const head = buffered.subarray(0, end).toString('latin1');
    buffered = buffered.subarray(end + 4);
    socket.off('data', onHandshake);

    const headers = {};
    for (const line of head.split('\r\n').slice(1)) {
      const i = line.indexOf(':');
      if (i > 0) headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
    }
    const key = headers['sec-websocket-key'];
    if (!key || !/websocket/i.test(headers.upgrade || '')) {
      return refuse('426 Upgrade Required', 'tv-bridge is running. Open the Android TV Debloater page and choose Wi-Fi.');
    }
    if (!originAllowed(headers.origin, extraOrigin)) {
      console.log(`Refused a page from ${headers.origin || 'an unknown place'}. Use --allow-origin to let it in.`);
      return refuse('403 Forbidden', 'This page is not allowed to use tv-bridge.');
    }

    const accept = createHash('sha1').update(key + WS_GUID).digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);

    tv = connect({ host: tvHost, port: tvPort });
    tv.setNoDelay(true);
    tv.on('connect', () => console.log(`Connected the page to the TV at ${tvHost}:${tvPort}`));
    tv.on('data', (data) => socket.write(encodeFrame(data)));
    tv.on('error', (e) => {
      console.log(`Could not talk to the TV: ${e.message}`);
      socket.destroy();
    });
    tv.on('close', () => socket.end());
    socket.on('data', onFrameData);
    socket.on('close', () => tv.destroy());
    if (buffered.length) onFrameData(Buffer.alloc(0));
  };

  socket.on('data', onHandshake);
  socket.on('error', () => tv?.destroy());
}

// Starts listening. Exported so the tests can run a bridge too.
export function startBridge({ tvHost, tvPort = 5555, port = 8555, extraOrigin = null }, ready) {
  const server = createServer((socket) => handle(socket, { tvHost, tvPort, extraOrigin }));
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      console.log(`Port ${port} is already in use. Try: node tv-bridge.mjs ${tvHost} --port ${port + 1}`);
      console.log(`Then type ${port + 1} into "Bridge port" on the web page.`);
    } else {
      console.log(`tv-bridge could not start: ${e.message}`);
    }
    process.exitCode = 1;
  });
  return server.listen(port, '127.0.0.1', ready);
}

// Reads "192.168.1.50", "192.168.1.50:5555", "[fe80::1]:5555" or "fe80::1".
// Returns null if it does not look right.
export function parseTarget(text) {
  let host = text;
  let port = '5555';
  const bracket = /^\[([^\]]+)\](?::(\d+))?$/.exec(text);
  if (bracket) {
    host = bracket[1];
    port = bracket[2] || port;
  } else if ((text.match(/:/g) || []).length === 1) {
    [host, port] = text.split(':');
  }
  const n = Number(port);
  if (!host || !/^[A-Za-z0-9.:%-]+$/.test(host) || !Number.isInteger(n) || n < 1 || n > 65535) return null;
  return { host, port: n };
}

function main(argv) {
  const args = argv.slice();
  const flag = (name, fallback) => {
    const i = args.indexOf(name);
    if (i === -1) return fallback;
    const value = args[i + 1];
    args.splice(i, 2);
    return value;
  };
  const usage = 'Usage: node tv-bridge.mjs <tv-ip>[:port] [--port 8555] [--allow-origin https://example.com]';
  const port = Number(flag('--port', '8555'));
  const extraOrigin = flag('--allow-origin', null);
  const [target] = args;
  if (!target || target === '--help' || target === '-h') {
    console.log(usage);
    process.exit(target ? 0 : 1);
  }
  const parsed = parseTarget(target);
  if (!parsed || !Number.isInteger(port) || port < 1 || port > 65535) {
    console.log(`That does not look right. Use your TV's IP address, like 192.168.1.50\n${usage}`);
    process.exit(1);
  }
  const { host: tvHost, port: tvPort } = parsed;

  startBridge({ tvHost, tvPort, port, extraOrigin }, () => {
    console.log(`tv-bridge is ready. TV: ${tvHost}:${tvPort}`);
    console.log(`In the web page, pick Wi-Fi and use: ws://127.0.0.1:${port}`);
    console.log('Leave this window open while you use the page. Press Ctrl+C to stop.');
  });
}

// Only start when this file is run directly, not when the tests import it.
// We compare real file paths, so names with spaces like "tv-bridge (1).mjs" work.
function runDirectly() {
  try {
    return !!process.argv[1] && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(resolve(process.argv[1]));
  } catch {
    return false;
  }
}
if (runDirectly()) main(process.argv.slice(2));
