/**
 * Online no film is drawn, cut or encoded on this machine. OpenFilm's code stays as it is: it starts its renderer, its headless browser and ffmpeg by name, as
 * programs, and this file, loaded before anything of theirs in every Node process of the Studio, is who answers to those names. What is asked goes to
 * the tab the maker has open (desk.mjs), and what comes back looks as the program's own end.
 *
 *   POMINIS_OUT     the Studio stands online (../out.mjs): then this holds. POMINIS_TAB=1 the same on one's own computer, POMINIS_TAB=0 not even online.
 *   POMINIS_DESK    set here for the processes this one starts: where the list of works is
 *
 * Loaded by the Studio first of all, and by its children through NODE_OPTIONS.
 */
import child, { ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { randomBytes } from 'node:crypto';
import { syncBuiltinESMExports } from 'node:module';
import { basename } from 'node:path';
import { PassThrough } from 'node:stream';
import { promisify } from 'node:util';

const env = process.env;
const on = env.POMINIS_TAB ? env.POMINIS_TAB !== '0' : Boolean(env.POMINIS_OUT);
if (on) {
  env.POMINIS_DESK ??= `http://127.0.0.1:${Number(env.OPENFILM_STUDIO_PORT ?? 4899) + 7}/in/${randomBytes(24).toString('hex')}`;
  if (!env.NODE_OPTIONS?.includes(import.meta.url)) env.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ''} --import=${import.meta.url}`.trim();
}
/** Where the works are laid down: { port, secret, address }; null: everything is done here, as OpenFilm does it. */
export const DESK = on
  ? { address: env.POMINIS_DESK, port: Number(new URL(env.POMINIS_DESK).port), secret: env.POMINIS_DESK.split('/').pop() }
  : null;
/** For a program that is given an environment of its own, the assistant's (as ../ways.mjs `waysOf`): what its commands look at is drawn in the tab as well. */
export const handsOf = () =>
  on
    ? Object.fromEntries(
        ['NODE_OPTIONS', 'POMINIS_DESK', 'POMINIS_TAB', 'POMINIS_PORTS'].flatMap((name) => (env[name] ? [[name, env[name]]] : [])),
      )
    : {};

/** Lays one work down and waits for its end: what the tab said. `onPart(part, said)`, `onState('waiting' | 'taken')`. */
export async function ask(work, { signal, onPart = () => {}, onState = () => {}, onNumber = () => {} } = {}) {
  signal?.throwIfAborted();
  const res = await fetch(`${DESK.address}/work`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(work),
    signal,
  });
  if (!res.ok) throw new Error(`the list of works answered ${res.status}`);
  let rest = '';
  const text = new TextDecoder();
  for await (const some of res.body) {
    rest += text.decode(some, { stream: true });
    const lines = rest.split('\n');
    rest = lines.pop();
    for (const line of lines) {
      const said = JSON.parse(line);
      if ('done' in said) return said.done;
      if ('failed' in said) throw Object.assign(new Error(said.failed || 'The tab could not do it.'), { code: said.code, tab: true });
      if (said.n) onNumber(said.n);
      if (said.state) onState(said.state);
      if (said.part !== undefined) onPart(said.part, said.said);
    }
  }
  throw new Error('The Studio is closing.');
}

/** What looks like a program that was started: its pipes, its end, and a way to stop it. */
export class Hand extends EventEmitter {
  constructor(name, args, { stdio } = {}) {
    super();
    const pipes = Array.isArray(stdio) ? stdio : [stdio, stdio, stdio];
    const pipe = (n) => (pipes[n] === undefined || pipes[n] === null || pipes[n] === 'pipe' ? new PassThrough() : null);
    Object.assign(this, {
      stdin: pipe(0),
      stdout: pipe(1),
      stderr: pipe(2),
      pid: undefined,
      exitCode: null,
      signalCode: null,
      killed: false,
      connected: pipes.includes('ipc'),
      spawnfile: name,
      spawnargs: [name, ...args],
    });
    this.stdio = [this.stdin, this.stdout, this.stderr];
    this.abort = new AbortController();
    setImmediate(() => this.emit('spawn'));
  }
  kill(how = 'SIGTERM') {
    if (this.exitCode !== null || this.signalCode !== null) return false;
    this.killed = true;
    this.abort.abort(new Error('stopped'));
    this.over(null, how);
    return true;
  }
  /** It has ended. */
  over(code, signal = null, words = '') {
    if (this.exitCode !== null || this.signalCode !== null) return;
    this.exitCode = code;
    this.signalCode = signal;
    this.connected = false;
    if (words) this.stderr?.write(words);
    this.stdout?.end();
    this.stderr?.end();
    this.emit('exit', code, signal);
    const pipes = [this.stdout, this.stderr].filter((one) => one && !one.readableEnded && !one.destroyed);
    for (const one of pipes) if (one.readableFlowing === null) one.resume(); // nobody listens: as Node does with a program that has ended
    let left = pipes.length;
    const close = () => this.emit('close', code, signal);
    if (!left) return void setImmediate(close);
    for (const one of pipes)
      one.once('close', () => {
        left -= 1;
        if (!left) close();
      });
  }
  /** Kept until who stands in is there to listen. */
  send(...message) {
    (this.waiting ??= []).push(message);
    return true;
  }
  disconnect() {
    this.connected = false;
  }
  ref() {}
  unref() {}
}

/** Who stands in for a program: null, and it is started as always. */
function standIn(file, args, options) {
  const name = basename(String(file)).replace(/\.exe$/, '');
  if (name === 'ffmpeg') return import('./tools.mjs').then((they) => they.ffmpeg);
  if (args.some((one) => /[\\/]render-worker\.mjs$/.test(one))) return import('./films.mjs').then((they) => they.worker);
  return null;
}
if (on) {
  const { spawn, execFile } = child;
  const listed = (args) => (Array.isArray(args) ? args.map(String) : []);
  child.spawn = function (file, args, options) {
    const who = standIn(file, listed(args));
    if (!who) return spawn.call(this, file, args, options);
    const how = (Array.isArray(args) ? options : args) ?? {};
    const hand = new Hand(file, listed(args), how);
    const started = () => spawn.call(child, file, args, options);
    begin(who, hand, listed(args), how, started);
    return hand;
  };
  child.execFile = function (file, args, options, done) {
    if (!Array.isArray(args)) [args, options, done] = [[], args, options];
    if (typeof options === 'function') [options, done] = [{}, options];
    const who = standIn(file, args.map(String));
    if (!who) return execFile.call(this, file, args, options, done);
    const how = options ?? {};
    const hand = new Hand(file, args.map(String));
    const out = [];
    const err = [];
    hand.stdout.on('data', (one) => out.push(one));
    hand.stderr.on('data', (one) => err.push(one));
    const as = (all) => {
      const whole = Buffer.concat(all);
      return how.encoding === 'buffer' || how.encoding === null ? whole : whole.toString(how.encoding ?? 'utf8');
    };
    let late = null;
    if (how.timeout > 0) late = setTimeout(() => hand.kill(how.killSignal), how.timeout);
    hand.on('close', (code, signal) => {
      clearTimeout(late);
      if (!done) return;
      const said = [as(out), as(err)];
      if (code === 0) return done(null, ...said);
      const cmd = [file, ...args].join(' ');
      done(
        hand.failure ??
          Object.assign(new Error(`Command failed: ${cmd}\n${said[1]}`), {
            code,
            signal,
            killed: hand.killed,
            cmd,
            stdout: said[0],
            stderr: said[1],
          }),
        ...said,
      );
    });
    begin(who, hand, args.map(String), how, () => spawn.call(child, file, args, { ...how, stdio: 'pipe' }));
    return hand;
  };
  child.execFile[promisify.custom] = (...all) => {
    let hand;
    const said = new Promise((ok, no) => {
      hand = child.execFile(...all, (error, stdout, stderr) =>
        error ? no(Object.assign(error, { stdout, stderr })) : ok({ stdout, stderr }),
      );
    });
    said.child = hand;
    return said;
  };
  syncBuiltinESMExports();
  /* and who opens a browser for pictures of pages (packages/openfilm/src/browser.mjs `launch`) */
  globalThis.pominisBrowser = () => import('./browser.mjs').then((they) => they.launch());
  /* and who renders a film in words, without their worker (plugins/film/lib/film-command.mjs) */
  globalThis.pominisRender = (args, options) => import('./films.mjs').then((they) => they.asked(args, options));
}
/** A stand-in is begun: it does the work, or says it cannot (`null`), and then the program itself is started and its pipes go through. */
function begin(who, hand, args, options, started) {
  if (options.signal) {
    const stop = () => {
      hand.failure = Object.assign(new Error('The operation was aborted', { cause: options.signal.reason }), {
        name: 'AbortError',
        code: 'ABORT_ERR',
      });
      if (hand.kill(options.killSignal)) hand.emit('error', hand.failure);
    };
    if (options.signal.aborted) setImmediate(stop);
    else options.signal.addEventListener('abort', stop, { once: true });
  }
  if (hand.listenerCount('error') === 0) hand.on('error', () => {});
  who
    .then((they) => they(hand, args, options))
    .then((done) => {
      if (done !== null || hand.exitCode !== null || hand.signalCode !== null) return;
      const real = started();
      hand.pid = real.pid;
      if (hand.stdin && real.stdin) hand.stdin.pipe(real.stdin).on('error', () => {});
      if (hand.stdout && real.stdout) real.stdout.pipe(hand.stdout, { end: false });
      if (hand.stderr && real.stderr) real.stderr.pipe(hand.stderr, { end: false });
      hand.abort.signal.addEventListener('abort', () => real.kill('SIGKILL'));
      real.on('error', (error) => {
        hand.failure = error;
        hand.emit('error', error);
        hand.over(1);
      });
      real.on('close', (code, signal) => hand.over(code, signal));
    })
    .catch((error) => hand.over(1, null, `${error.message}\n`));
}
export { ChildProcess };
