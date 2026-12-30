/** The phone: register, learn the controls, then join the game. */
import '@fontsource/mountains-of-christmas/latin-700.css';
import '@fontsource-variable/fredoka/index.css';
import '../styles/player.css';
import { isOutdated } from '@codemixer/networking/client/freshness';
import { enterFullscreen, leaveFullscreen } from '@codemixer/networking/client/fullscreen';
import type { RuleChoice } from '../../../shared/protocol.ts';
import { connect, reportTrouble } from '../net/connection.ts';
import { Game } from './game.ts';
import { setUpMenu } from './menu.ts';
import { Registration, type Registered } from './register/registration.ts';
import { quick, session } from './session.ts';
import { allowSound } from './sounds.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const joinScreen = $('join');
const gameScreen = $('game');

const socket = connect();
reportTrouble(socket);
let game: Game | null = null;
/** True from choosing to play until leaving; survives lost connections. */
let wantsToPlay = quick;
/** Learning the controls, which happens before joining. */
let practicing = false;
/** Timer for the pause before joining. */
let joining = 0;
let rules: RuleChoice | null = null;

// -- Joining -----------------------------------------------------------------

let me: Registered = { name: session.name, look: session.look, photos: undefined };
const registration = new Registration({
  play(registered) {
    me = registered;
    wantsToPlay = true;
    // This runs inside the tap on the button, which browsers insist on.
    void enterFullscreen();
    allowSound();
    if (session.trained) join();
    else practice();
  },
  chooseRules: (id) => socket.emit('chooseRules', id),
  save: (registered) => socket.emit('save', { sessionId: session.id, ...registered }),
});
if (quick) joinScreen.hidden = true;
else registration.start();

setUpMenu({
  isPlaying: () => wantsToPlay,
  practice() {
    socket.emit('leave');
    // They'll be back, so the rules shouldn't be up for grabs meanwhile.
    if (rules) socket.emit('chooseRules', rules.current);
    allowSound();
    practice();
  },
  change() {
    leaveVillage();
    registration.changeFace();
  },
  leave() {
    leaveVillage();
    registration.welcome();
  },
});
// Some apps for scanning QR codes open pages in a cut-down browser of their own.
$('browser-tip').hidden = !/Android/.test(navigator.userAgent) || document.fullscreenEnabled;

/** Teaches the controls first. The server hears nothing until that's done. */
function practice(): void {
  practicing = true;
  showNotice('Getting ready…');
  // Give the notice a chance to appear before the scenery is built.
  setTimeout(() => {
    if (!practicing || !openGame()) return;
    hideNotice();
    game!.practice(me.look, () => {
      if (!practicing) return;
      session.rememberTraining();
      practicing = false;
      join();
    });
  }, 30);
}

function join(): void {
  showNotice('Off to the village…');
  clearTimeout(joining);
  if (!socket.connected) return; // Happens on 'connect' instead.
  joining = window.setTimeout(() => {
    // Build the village before asking to be let in. Doing it afterwards would
    // miss whatever happened there in the meantime.
    if (!wantsToPlay || practicing || !openGame()) return;
    game!.prepare();
    // Photos are kept in this page's memory and sent every time, in case the
    // server has restarted. It recognizes ones it already has.
    socket.emit('join', { sessionId: session.id, ...me }, (response) => {
      if (!wantsToPlay || practicing) return;
      if (response.ok) {
        hideNotice();
        game!.begin(response, rules!.choices);
      } else {
        leaveVillage();
        registration.start(response.error);
      }
    });
  }, 30); // As above.
}

/** Switches to the game screen. Returns false if this phone can't show it. */
function openGame(): boolean {
  joinScreen.hidden = true;
  gameScreen.hidden = false;
  try {
    game ??= new Game(socket);
  } catch (error) {
    console.error(error);
    wantsToPlay = practicing = false;
    showNotice("This phone's browser couldn't start 3D graphics. Try closing other tabs, or use Chrome or Safari.", {
      label: 'Try again',
      action: () => location.reload(),
    });
    return false;
  }
  return true;
}

/** Back to the joining screens. The server keeps their place and score. */
function leaveVillage(): void {
  wantsToPlay = practicing = false;
  socket.emit('leave');
  game?.pause();
  hideNotice();
  leaveFullscreen();
  gameScreen.hidden = true;
  joinScreen.hidden = false;
}

// -- Connection --------------------------------------------------------------

// Always the first thing to arrive on a new connection.
socket.on('rules', (choice) => {
  rules = choice;
  registration.rules(choice);
});
socket.on('connect', () => {
  if (wantsToPlay) {
    if (!practicing) join();
  } else {
    socket.emit('recall', session.id, (profile) => {
      if (profile && !wantsToPlay) registration.recalled(profile);
    });
  }
  // The server may have been updated while this page was left open.
  void isOutdated().then((outdated) => {
    if (outdated && !registration.busy) location.reload();
  });
});
socket.on('disconnect', () => {
  if (!wantsToPlay || practicing) return;
  game?.pause();
  showNotice('Reconnecting to the village…');
});
socket.on('replaced', () => {
  wantsToPlay = false;
  game?.pause();
  showNotice("You're playing in another tab.", {
    label: 'Play here instead',
    action: () => {
      wantsToPlay = true;
      join();
    },
  });
});

if (matchMedia('(pointer: coarse)').matches) {
  // A phone that switches apps stops running this page. Leave cleanly so the
  // player isn't left standing in the snow, and come straight back on return.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') socket.disconnect();
    else socket.connect();
  });
}

function showNotice(text: string, button?: { label: string; action: () => void }): void {
  $('notice-text').textContent = text;
  const el = $<HTMLButtonElement>('notice-button');
  el.hidden = !button;
  el.textContent = button?.label ?? '';
  el.onclick = button?.action ?? null;
  $('notice').hidden = false;
}

function hideNotice(): void {
  $('notice').hidden = true;
}
