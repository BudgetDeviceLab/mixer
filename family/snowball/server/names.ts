import { cleanName as clean } from '@codemixer/networking/host/names';
import { PLAYER } from '../shared/config.ts';

export { uniqueName } from '@codemixer/networking/host/names';

/** Tidies a requested name, or returns null if nothing usable is left. */
export const cleanName = (raw: unknown): string | null => clean(raw, PLAYER.nameMaxLength);
