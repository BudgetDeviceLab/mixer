/** The words beside the trophy on a phone, and the button for a new game. */
import type { PlayerId, Standing, Victory } from '../../../shared/protocol.ts';
import type { Rules, RuleSetId } from '../../../shared/rules.ts';
import { ordinal } from '../game/standings.ts';
import { RulePicker } from './rulePicker.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export class VictoryScreen {
  private readonly screen = $('victory');
  private readonly next = $('next-game');
  private readonly wait = $('victory-wait');
  private readonly picker = new RulePicker($('next-rules'));
  private timer = 0;

  constructor(playAgain: (rules: RuleSetId) => void) {
    // Not 'click': the game suppresses those to stop Safari zooming.
    $('play-again').addEventListener('pointerup', () => playAgain(this.picker.chosen));
  }

  /** `rules` are the ones just played, and `choices` what could be played next. */
  show(victory: Victory | null, me: PlayerId, rules: Rules, choices: Rules[]): void {
    clearInterval(this.timer);
    this.screen.hidden = !victory;
    $('game').classList.toggle('won', victory !== null);
    if (!victory) return;

    const [winner] = victory.standings;
    $('victory-title').textContent = winner!.id === me ? 'You win!' : `${winner!.name} wins!`;
    $('victory-place').textContent = describe(victory.standings.find((p) => p.id === me), rules);
    this.picker.show(choices, rules.id);

    const readyAt = performance.now() + victory.playAgainInMs;
    const count = () => {
      const seconds = Math.ceil((readyAt - performance.now()) / 1000);
      this.next.hidden = seconds > 0;
      this.wait.hidden = seconds <= 0;
      this.wait.textContent = `Next game in ${seconds}…`;
      if (seconds <= 0) clearInterval(this.timer);
    };
    this.timer = window.setInterval(count, 200);
    count();
  }
}

/** How this player did, in a sentence. */
function describe(mine: Standing | undefined, { knockout }: Rules): string {
  if (mine?.place === 1) {
    return `${knockout ? 'Last one standing' : `First to ${mine.score}`}, and champion of the snowball fight!`;
  }
  if (mine && knockout) return `You came ${ordinal(mine.place)}.`;
  if (mine && mine.score > 0) {
    return `You came ${ordinal(mine.place)} with ${mine.score} point${mine.score === 1 ? '' : 's'}.`;
  }
  return 'Get ready for the next game!';
}
