/** Name, photos, costume, and perhaps the rules. Returning players can skip most of it. */
import { PLAYER } from '../../../../shared/config.ts';
import { EXPRESSIONS, photoPath, type Expression, type Look } from '../../../../shared/look.ts';
import type { Profile, RuleChoice } from '../../../../shared/protocol.ts';
import type { RuleSetId } from '../../../../shared/rules.ts';
import { cutOut } from '../../render/faces.ts';
import { session } from '../session.ts';
import type { Photo } from './develop.ts';
import { PhotoStep, type PhotoSet } from './photos.ts';
import { RulesStep } from './rules.ts';
import { Wardrobe } from './wardrobe.ts';

export interface Registered {
  name: string;
  look: Look;
  /** Null for a cartoon face, undefined to keep whatever the server has. */
  photos: Record<Expression, ArrayBuffer> | null | undefined;
}

interface Events {
  /** The first one in has picked these. Comes just before `play`. */
  chooseRules: (id: RuleSetId) => void;
  /** Everything is chosen: into the village. */
  play: (r: Registered) => void;
  /** Worth remembering already, in case this page doesn't make it that far. */
  save: (r: Registered) => void;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export class Registration {
  private readonly events: Events;
  private readonly photoStep: PhotoStep;
  private readonly rulesStep = new RulesStep();
  private readonly wardrobe = new Wardrobe((look) => this.finish(look));
  private readonly nameField = $<HTMLInputElement>('name');
  private photos: PhotoSet | null = null;
  /** Settles when any photos from an earlier visit have been fetched. */
  private fetching: Promise<void> = Promise.resolve();

  constructor(events: Events) {
    this.events = events;
    this.photoStep = new PhotoStep({
      taken: (photos) => {
        this.photos = photos;
        events.save(this.registered());
      },
      done: (photos) => this.chooseLook(photos),
    });
    this.nameField.maxLength = PLAYER.nameMaxLength;

    $('name-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = this.nameField.value.trim();
      if (!name) {
        this.nameField.focus();
        return;
      }
      this.nameField.blur(); // Puts the on-screen keyboard away.
      session.rememberName(name);
      this.changeFace();
    });
    $('welcome-play').addEventListener('click', () => {
      this.hide();
      const registered = this.registered();
      this.ready(registered);
      // Hold on to a copy to send if the server ever loses them.
      void this.fetching.then(() => (registered.photos = this.registered().photos));
    });
    $('welcome-change').addEventListener('click', () => this.start());
    $('welcome-other').addEventListener('click', () => {
      session.becomeSomeoneElse();
      location.reload();
    });
  }

  /** True while choosing something, when interrupting would be rude. */
  get busy(): boolean {
    return ['step-photos', 'step-look', 'step-rules'].some((id) => !$(id).hidden);
  }

  /** What the rules are, and whether they can still be chosen. */
  rules(choice: RuleChoice): void {
    this.rulesStep.update(choice);
  }

  /** Starts from the beginning, optionally explaining why. */
  start(error = ''): void {
    this.hide();
    this.nameField.value = session.name;
    $('name-error').textContent = error;
    $('step-name').hidden = false;
  }

  /** Goes straight to the photos, showing any they already have. */
  changeFace(): void {
    this.hide();
    this.photoStep.open(this.photos);
    void this.fetching.then(() => this.photoStep.offer(this.photos));
  }

  /** For someone the game already knows. */
  welcome(face = this.photos?.happy.picture.toDataURL()): void {
    this.hide();
    $('welcome-title').textContent = `Welcome back, ${session.name}!`;
    const picture = $<HTMLImageElement>('welcome-face');
    picture.hidden = !face;
    if (face) picture.src = face;
    $('step-welcome').hidden = false;
  }

  /** The server remembers this phone. */
  recalled({ name, look, photos }: Profile): void {
    if (photos && !this.photos) {
      this.fetching = fetchPhotos(photos).then(
        (set) => void (this.photos ??= set),
        () => {}, // They stay on the server, which is what matters.
      );
      void this.fetching.then(() => this.photoStep.offer(this.photos));
    }
    if (this.busy) return;
    if (look) session.rememberLook(look);
    // Leave them be if they have already begun typing.
    if ($('step-name').hidden || document.activeElement === this.nameField) return;
    session.rememberName(name);
    this.welcome(photos ? photoPath(photos, 'happy') : undefined);
  }

  private registered(): Registered {
    const { name, look } = session;
    const p = this.photos;
    return {
      name,
      look,
      photos: p ? { happy: p.happy.jpeg, angry: p.angry.jpeg, shocked: p.shocked.jpeg } : undefined,
    };
  }

  private hide(): void {
    for (const id of ['step-name', 'step-welcome', 'step-photos', 'step-look', 'step-rules']) $(id).hidden = true;
  }

  private chooseLook(photos: PhotoSet | null): void {
    this.photos = photos;
    this.wardrobe.open(session.look, photos && {
      happy: photos.happy.picture, angry: photos.angry.picture, shocked: photos.shocked.picture,
    });
  }

  private finish(look: Look): void {
    session.rememberLook(look);
    // Having none by now was their choice, so say so.
    this.ready({ ...this.registered(), photos: this.registered().photos ?? null });
  }

  /** In they go, by way of choosing the rules if nobody has yet. */
  private ready(registered: Registered): void {
    if (!this.rulesStep.isOpen) return this.events.play(registered);
    this.rulesStep.open((rules) => {
      this.events.chooseRules(rules);
      this.events.play(registered);
    });
  }
}

async function fetchPhotos(id: string): Promise<PhotoSet> {
  const load = async (e: Expression): Promise<Photo> => {
    const response = await fetch(photoPath(id, e));
    if (!response.ok) throw new Error(`Photo ${e} is gone`);
    const blob = await response.blob();
    return { jpeg: await blob.arrayBuffer(), picture: cutOut(await createImageBitmap(blob)) };
  };
  const [happy, angry, shocked] = await Promise.all(EXPRESSIONS.map(load));
  return { happy: happy!, angry: angry!, shocked: shocked! };
}
