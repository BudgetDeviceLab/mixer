/** Remembers who this browser is, so a player can leave and come back. */
import { Memory, newSessionId } from '@codemixer/networking/client/memory';
import { parseLook, type Look } from '../../../shared/look.ts';
import { randomLook } from './register/wardrobe.ts';

const QUICK_NAMES = ['Dash', 'Merry', 'Pip', 'Robin', 'Ivy', 'Chilly', 'Bauble', 'Clove', 'Icicle', 'Cracker'];

/**
 * `/?quick` skips the join screen and makes each browser tab its own player,
 * which is handy for testing alone.
 */
export const quick = new URLSearchParams(location.search).has('quick');

const memory = new Memory('snowball', quick ? sessionStorage : localStorage);

function readLook(): Look | null {
  try {
    return parseLook(JSON.parse(memory.read('look') ?? 'null'));
  } catch {
    return null;
  }
}

const id = memory.read('session') ?? newSessionId();
memory.write('session', id);

export const session = {
  id,
  name: memory.read('name') ?? (quick ? QUICK_NAMES[Math.floor(Math.random() * QUICK_NAMES.length)]! : ''),
  look: readLook() ?? randomLook(),
  rememberName(name: string): void {
    this.name = name;
    memory.write('name', name);
  },
  /** For passing the phone to another person. Takes effect on reloading. */
  becomeSomeoneElse(): void {
    memory.write('session', newSessionId());
    memory.write('trained', '');
    this.rememberName('');
  },
  /** Whether they have been shown the controls. */
  trained: quick || memory.read('trained') === 'yes',
  rememberTraining(): void {
    this.trained = true;
    memory.write('trained', 'yes');
  },
  rememberLook(look: Look): void {
    this.look = look;
    memory.write('look', JSON.stringify(look));
  },
};
