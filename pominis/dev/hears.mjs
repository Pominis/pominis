/** Loaded before a program (`node --import`): writes down every connection it or a program of its begins that leads off this computer, a line for each: `host:port`, a tab, and who began it. For silent.sh and web/test/met.test.mjs. */
import { appendFileSync } from 'node:fs';
import dgram from 'node:dgram';
import dns from 'node:dns';
import net from 'node:net';

const HERE = /^(?:localhost|127\.\d+\.\d+\.\d+|::1|::ffff:127\..*|0\.0\.0\.0|\[::1\])$/;
const to = process.env.POMINIS_HEARS;
/** Who it was: the first lines of the stack that are no part of Node, after a tab. */
const who = () =>
  (new Error().stack ?? '')
    .split('\n')
    .slice(1)
    .filter((line) => !/node:|hears\.mjs/.test(line))
    .slice(0, 3)
    .map((line) =>
      line
        .trim()
        .replace(/^at /, '')
        .replace(/file:\/\/\S*?\/(?=packages|apps|plugins|pominis|node_modules)/, ''),
    )
    .join(' < ');
const hear = (what) => to && appendFileSync(to, `${what}\t${who() || process.argv.slice(1, 4).join(' ')}\n`);
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  const given = Array.isArray(args[0]) ? args[0][0] : args[0];
  const [host, port] = given && typeof given === 'object' ? [given.host ?? given.hostname, given.port] : [args[1], given];
  if (port !== undefined && host && !HERE.test(String(host))) hear(`${host}:${port}`);
  return connect.apply(this, args);
};
for (const [holder, name] of [
  [dns, 'lookup'],
  [dns, 'resolve'],
  [dns.promises, 'lookup'],
  [dns.promises, 'resolve'],
]) {
  const was = holder[name];
  holder[name] = function (host, ...rest) {
    if (!HERE.test(String(host))) hear(`the name ${host}`);
    return was.call(this, host, ...rest);
  };
}
const send = dgram.Socket.prototype.send;
dgram.Socket.prototype.send = function (...args) {
  hear(`a packet to ${args.find((one) => typeof one === 'string') ?? '?'}`);
  return send.apply(this, args);
};
