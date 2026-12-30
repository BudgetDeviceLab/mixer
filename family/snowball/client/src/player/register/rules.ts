/** The last step for the first person in: choosing the rules for everybody. */
import type { RuleChoice } from '../../../../shared/protocol.ts';
import type { RuleSetId } from '../../../../shared/rules.ts';
import { RulePicker } from '../rulePicker.ts';

const $ = (id: string) => document.getElementById(id)!;

export class RulesStep {
  private readonly section = $('step-rules');
  private readonly picker = new RulePicker($('rules-choices'));
  private choice: RuleChoice | null = null;
  private done: ((chosen: RuleSetId) => void) | null = null;

  constructor() {
    $('rules-done').addEventListener('click', () => {
      this.section.hidden = true;
      this.done?.(this.picker.chosen);
    });
  }

  /** Whether there is anything to choose. */
  get isOpen(): boolean {
    return this.choice !== null && !this.choice.settled;
  }

  open(done: (chosen: RuleSetId) => void): void {
    this.done = done;
    this.section.hidden = false;
    this.draw();
  }

  /** News from the server, which may come while someone is still deciding. */
  update(choice: RuleChoice): void {
    const before = this.choice;
    this.choice = choice;
    if (choice.settled === before?.settled && choice.current === before.current) return;
    // With a choice still to come, this isn't the last button before playing.
    $('look-done').textContent = this.isOpen ? 'Next' : "Let's play!";
    if (!this.section.hidden) this.draw();
  }

  private draw(): void {
    const { choices, current, settled } = this.choice!;
    $('rules-title').textContent = settled ? 'The rules are set!' : 'Which rules?';
    $('rules-message').textContent = settled
      ? 'Someone just got in ahead of you and picked these.'
      : "You're the first one in, so you pick for everybody.";
    this.picker.show(settled ? choices.filter((r) => r.id === current) : choices, current);
  }
}
