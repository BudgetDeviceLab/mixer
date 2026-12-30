/** The television: a live broadcast of the snowball fight. */
import '@fontsource/mountains-of-christmas/latin-700.css';
import '@fontsource-variable/fredoka/index.css';
import '../styles/host.css';
import { isOutdated } from '@codemixer/networking/client/freshness';
import { keepAwake } from '@codemixer/networking/client/keepAwake';
import type { HostCommand, PlayerId } from '../../../shared/protocol.ts';
import type { Rules, RuleSetId } from '../../../shared/rules.ts';
import { DebugOverlay } from '../game/debug.ts';
import { GameView } from '../game/view.ts';
import { connect, reportTrouble } from '../net/connection.ts';
import { DETAILS, gpuOf, Pace } from '../render/pace.ts';
import { QUALITY } from '../render/quality.ts';
import { CAMERA_MODES, Director } from './director.ts';
import { Menu, type Action } from './menu.ts';
import { Overlay } from './overlay.ts';

const FEET_PER_METRE = 3.281;
const $ = (id: string) => document.getElementById(id)!;

// Names are painted onto labels, so the font has to be ready first.
await document.fonts.load('600 40px "Fredoka Variable"').catch(() => {});

const socket = connect();
reportTrouble(socket);
const overlay = new Overlay();
let canControl = false;

const view = new GameView($('view') as HTMLCanvasElement, QUALITY.host, {
  forTelevision: true,
  fov: 42,
  // Clear of the leaderboard, with the winner's name underneath.
  trophy: { x: 0.39, y: 0.39, height: 0.64 },
  events: {
    throw: (owner) => director.excite(owner, 0.6),
    hit: (e) => {
      director.excite(e.owner, 2.5);
      director.excite(e.hit.target, 1.5);
      const feet = Math.round(e.hit.distance * FEET_PER_METRE);
      overlay.announce(
        [nameOf(e.owner)], e.hit.out ? ' knocked out ' : ' hit ', [nameOf(e.hit.target)],
        feet >= 30 ? ` from ${feet} feet!` : '!',
      );
    },
    rosterChanged: () => {
      const players = [...view.roster.values()];
      overlay.setRoster(players);
      menu.setBotCount(players.filter((p) => p.isBot).length);
    },
    victory: (v) => overlay.setVictory(v),
    newGame: (rules) => {
      setRules(rules);
      overlay.announce('New game with the ', [rules.name], '!');
    },
  },
});
const director = new Director(view);
const menu = new Menu((command) => send(command));
const debug = new DebugOverlay(document.body, socket, view);
view.goTo('village');

const nameOf = (id: PlayerId) => view.roster.get(id)?.name ?? 'Someone';

// -- Connection --------------------------------------------------------------

socket.on('player', (info) => {
  // Runs before the view hears about it, so this tells arrivals from updates.
  if (!view.roster.has(info.id)) overlay.announce([info.name], ' joined the fight!');
});
view.listen(socket);
socket.on('rules', ({ choices }) => offerRules(choices));

socket.on('connect', () => {
  // The server may have been updated while this page was left open.
  void isOutdated().then((outdated) => outdated && location.reload());
  socket.emit('watch', (info) => {
    canControl = info.canControl;
    overlay.setConnected(true);
    overlay.setJoin(info.joinUrl, info.qrSvg);
    setRules(info.rules);
    view.begin(info.roster, info.t, null, info.victory);
    menu.open(false);
    menu.build(KEYS, canControl);
  });
});
socket.on('disconnect', () => overlay.setConnected(false));

// -- Keyboard ----------------------------------------------------------------

const send = (command: HostCommand) => socket.emit('host', command);

const KEYS: Record<string, Action> = {
  f: {
    label: 'Fullscreen',
    run: () => {
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen().catch(() => {});
    },
  },
  q: { label: 'QR code', run: () => overlay.toggleBigQr() },
  c: { label: 'Camera', run: () => overlay.showCameraMode(CAMERA_MODES[director.nextMode()]) },
  l: { label: 'Leaderboard', run: () => overlay.toggleFullBoard() },
  r: { label: 'New game', hostOnly: true, run: () => ($('confirm').hidden = false) },
};

// -- Starting a new game -----------------------------------------------------

let current: RuleSetId = 'default';
let offered: RuleSetId[] = [];

function setRules(rules: Rules): void {
  current = rules.id;
  overlay.setRules(rules);
  markCurrentRules();
}

/** Makes a button for each set of rules, numbered to match the keyboard. */
function offerRules(choices: Rules[]): void {
  offered = choices.map((r) => r.id);
  $('confirm-rules').replaceChildren(
    ...choices.map((rules, i) => {
      const button = document.createElement('button');
      const kbd = document.createElement('kbd');
      kbd.textContent = String(i + 1);
      const summary = document.createElement('small');
      summary.textContent = rules.summary;
      button.append(kbd, rules.name, summary);
      button.dataset.rules = rules.id;
      button.addEventListener('click', () => answer(rules.id));
      return button;
    }),
  );
  markCurrentRules();
}

function markCurrentRules(): void {
  for (const b of $('confirm-rules').children) {
    b.classList.toggle('current', (b as HTMLElement).dataset.rules === current);
  }
}

function answer(rules: RuleSetId | null): void {
  $('confirm').hidden = true;
  if (rules) socket.emit('startOver', rules);
}
$('confirm-no').addEventListener('click', () => answer(null));

window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const key = e.key.toLowerCase();
  if (!$('confirm').hidden) {
    // Y is for yes, the same again.
    const chosen = key === 'y' ? current : offered[Number(key) - 1];
    if (chosen) answer(chosen);
    if (key === 'n' || key === 'escape') answer(null);
    return;
  }
  if (key === 'escape') menu.open(false);
  if (key === 'b' && canControl) send(e.shiftKey ? 'removeBot' : 'addBot');
  const action = KEYS[key];
  if (action && (canControl || !action.hostOnly)) action.run();
});

// -- Picture -----------------------------------------------------------------

const resize = () => view.resize(window.innerWidth, window.innerHeight);
window.addEventListener('resize', resize);
resize();
keepAwake();

const pace = new Pace(gpuOf(view.renderer), DETAILS.length, (level) => view.setDetail(DETAILS[level]!));
let last = performance.now();
view.renderer.setAnimationLoop(() => {
  const now = performance.now();
  if (!pace.ready(now)) return;
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  director.update(dt);
  view.update(dt, now);
  view.render();
  pace.drawn(now);
  debug.frame(now);
});
