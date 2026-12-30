/**
 * Runs the development server in the background, for people and coding agents alike.
 *
 *     node tools/server.mjs start | stop | restart | status | log
 *
 * Starting builds first. Restarting leaves the old server running if the build fails.
 * IntelliJ can attach to it: use "Attach to the running server".
 */
import { execFileSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const PORT = 8088;
const DEBUG_PORT = 5005;
const JAVA_VERSION = 25;
const isWindows = process.platform === 'win32';

const server = path.resolve(import.meta.dirname, '../server');
// The running server has its own copy of the jar, because Windows won't let a build replace it.
const folder = path.join(server, '.running');
const jar = path.join(folder, 'server.jar');
const pidFile = path.join(folder, 'server.pid');
const logFile = path.join(folder, 'server.log');

function fail(message) {
  console.error(message);
  process.exit(1);
}

/** JAVA_HOME, or on Windows the computer's own setting, which older terminals don't know yet. */
function findJavaHome() {
  const homes = [process.env.JAVA_HOME];
  if (isWindows) {
    try {
      const key = String.raw`HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\Environment`;
      homes.push(execFileSync('reg', ['query', key, '/v', 'JAVA_HOME'], { encoding: 'utf8', stdio: 'pipe' }).match(/REG_\w+\s+(.+)/)?.[1].trim());
    } catch { /* Not set. */ }
  }
  const isRightVersion = (home) => home && existsSync(path.join(home, 'release'))
    && Number(readFileSync(path.join(home, 'release'), 'utf8').match(/JAVA_VERSION="(\d+)/)?.[1]) >= JAVA_VERSION;
  return homes.find(isRightVersion) ?? fail(`JAVA_HOME has to point at JDK ${JAVA_VERSION} or later.`);
}

/** The process started by this script, if it is still running. Never anyone else's. */
function findRunning() {
  if (!existsSync(pidFile)) return undefined;
  const pid = Number(readFileSync(pidFile, 'utf8'));
  try {
    const command = isWindows
      ? execFileSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`], { encoding: 'utf8' })
      : execFileSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' });
    // Windows may give the same folder in different capitals.
    return command.toLowerCase().includes(jar.toLowerCase()) ? pid : undefined;
  } catch {
    return undefined;
  }
}

const isPortUsed = (port) => new Promise((resolve) => {
  const socket = connect(port, '127.0.0.1');
  socket.once('connect', () => { socket.destroy(); resolve(true); });
  socket.once('error', () => resolve(false));
});

const isReady = () => fetch(`http://127.0.0.1:${PORT}/web/status`).then((r) => r.ok, () => false);

function build(javaHome) {
  console.log('Building...');
  const [command, ...start] = isWindows ? ['cmd', '/c', '.\\mvnw.cmd'] : ['./mvnw'];
  try {
    execFileSync(command, [...start, '-q', '-B', '-DskipTests', 'package'], { cwd: server, stdio: 'inherit', env: { ...process.env, JAVA_HOME: javaHome } });
  } catch {
    fail('The build failed, so nothing was started or stopped.');
  }
}

async function stop() {
  const pid = findRunning();
  if (pid) {
    process.kill(pid);
    for (let i = 0; i < 50 && findRunning(); i++) await sleep(100);
    console.log('Stopped.');
  }
  rmSync(pidFile, { force: true });
  return Boolean(pid);
}

async function start(javaHome) {
  for (const port of [PORT, DEBUG_PORT]) {
    if (await isPortUsed(port)) fail(`Port ${port} is in use by something else, perhaps the server in IntelliJ. Stop that first.`);
  }
  mkdirSync(folder, { recursive: true });
  copyFileSync(path.join(server, 'target/codemixer-server-0.1.0.jar'), jar);

  const log = openSync(logFile, 'w');
  const child = spawn(path.join(javaHome, 'bin/java'), [
    `-agentlib:jdwp=transport=dt_socket,server=y,suspend=n,address=127.0.0.1:${DEBUG_PORT}`,
    '-Dspring.profiles.active=dev', '-jar', jar,
  ], { cwd: server, detached: true, windowsHide: true, stdio: ['ignore', log, log] });
  let hasEnded = false;
  child.once('exit', () => { hasEnded = true; });
  writeFileSync(pidFile, String(child.pid));

  for (let i = 0; i < 240 && !hasEnded; i++) {
    if (await isReady()) {
      console.log(`Running at http://localhost:${PORT}\nLog, including sign-in codes: ${logFile}`);
      child.unref();
      return;
    }
    await sleep(250);
  }
  await stop();
  // Spring explains some problems in words. Otherwise the first warnings are nearest to the cause.
  const text = readFileSync(logFile, 'utf8');
  const warnings = text.match(/^\S+ +(WARN|ERROR) .*/gm)?.slice(0, 4).map((line) => line.replace(/^.*? : /, ''));
  const reason = text.match(/APPLICATION FAILED TO START[\s\S]*/)?.[0] ?? warnings?.join('\n') ?? text.slice(-2000);
  fail(`${reason.trim()}\n\nThe server didn't start. The whole log is ${logFile}`);
}

const command = process.argv[2];
if (command === 'start' || command === 'restart') {
  if (command === 'start' && findRunning()) fail('Already running. Use restart to pick up changes.');
  const javaHome = findJavaHome();
  build(javaHome);
  await stop();
  await start(javaHome);
} else if (command === 'stop') {
  if (!await stop()) console.log('It was not running.');
} else if (command === 'status') {
  console.log(findRunning() ? `Running at http://localhost:${PORT}` : await isPortUsed(PORT) ? `Not running, but something else is using port ${PORT}.` : 'Not running.');
} else if (command === 'log') {
  console.log(existsSync(logFile) ? readFileSync(logFile, 'utf8') : 'No log yet.');
} else {
  fail('Use: node tools/server.mjs start | stop | restart | status | log');
}
