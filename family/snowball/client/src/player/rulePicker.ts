/** Buttons for choosing between sets of rules, one of which is always chosen. */
import type { Rules, RuleSetId } from '../../../shared/rules.ts';

export class RulePicker {
  private readonly el: HTMLElement;
  chosen: RuleSetId = 'default';

  constructor(el: HTMLElement) {
    this.el = el;
  }

  show(choices: Rules[], chosen: RuleSetId): void {
    this.el.replaceChildren(
      ...choices.map(({ id, name, summary }) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.rules = id;
        button.dataset.notAControl = '';
        const title = document.createElement('b');
        title.textContent = name;
        const text = document.createElement('span');
        text.textContent = summary;
        button.append(title, text);
        // The game suppresses clicks to stop Safari zooming, and a keyboard
        // makes nothing else. Choosing twice does no harm.
        button.addEventListener('pointerup', () => this.choose(id));
        button.addEventListener('click', () => this.choose(id));
        return button;
      }),
    );
    this.choose(chosen);
  }

  private choose(id: RuleSetId): void {
    this.chosen = id;
    for (const b of this.el.querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b.dataset.rules === id));
    }
  }
}
