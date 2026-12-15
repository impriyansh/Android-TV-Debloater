// A very small pretend TV that speaks the ADB network protocol on a TCP port.
// It is just enough for the tests: it says hello, and runs "exec:" commands
// by handing them to the demo TV.

import { createServer } from 'node:net';

const CMD = { CNXN: 0x4e584e43, OPEN: 0x4e45504f, OKAY: 0x59414b4f, WRTE: 0x45545257, CLSE: 0x45534c43, AUTH: 0x48545541 };

function packet(command, arg0, arg1, payload = Buffer.alloc(0)) {
  const head = Buffer.alloc(24);
  head.writeUInt32LE(command, 0);
  head.writeUInt32LE(arg0, 4);
  head.writeUInt32LE(arg1, 8);
  head.writeUInt32LE(payload.length, 12);
  let sum = 0;
  for (const b of payload) sum = (sum + b) >>> 0;
  head.writeUInt32LE(sum, 16);
  head.writeUInt32LE((command ^ 0xffffffff) >>> 0, 20);
  return Buffer.concat([head, payload]);
}

export function startFakeAdbd(run) {
  const seen = [];
  const server = createServer((socket) => {
    let buffer = Buffer.alloc(0);
    let nextId = 1;
    socket.on('data', async (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 24) {
        const len = buffer.readUInt32LE(12);
        if (buffer.length < 24 + len) break;
        const command = buffer.readUInt32LE(0);
        const arg0 = buffer.readUInt32LE(4);
        const payload = buffer.subarray(24, 24 + len);
        buffer = buffer.subarray(24 + len);
        if (command === CMD.CNXN) {
          // No "Allow debugging?" step here: the pretend TV trusts everyone.
          const banner = 'device::ro.product.name=fake;ro.product.model=FakeTV;ro.product.device=fake;features=shell_v2,cmd';
          socket.write(packet(CMD.CNXN, 0x01000001, 256 * 1024, Buffer.from(banner)));
        } else if (command === CMD.OPEN) {
          const service = payload.toString('utf8').replace(/\0$/, '');
          seen.push(service);
          const local = nextId++;
          socket.write(packet(CMD.OKAY, local, arg0));
          const cmd = service.replace(/^exec:|^shell:/, '');
          const text = await run(cmd);
          socket.write(packet(CMD.WRTE, local, arg0, Buffer.from(text)));
          socket.write(packet(CMD.CLSE, local, arg0));
        }
        // OKAY and CLSE from the page need no answer here.
      }
    });
    socket.on('error', () => {});
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, seen })));
}
