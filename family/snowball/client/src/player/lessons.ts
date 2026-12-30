/** What a new player has to do, in order. The scenery is in training.ts. */
import { wrapAngle, yawToward } from '../../../shared/math.ts';
import { LESSON } from '../../../shared/world.ts';

export type Lesson = 'move' | 'aim' | 'throw' | 'done';
export const LESSON_COUNT = 3;

/** How long to keep the snowman in the sights, so that sweeping past isn't enough. */
const AIM_SECONDS = 0.35;

export class Lessons {
  current: Lesson = 'move';
  private aimedFor = 0;

  /** Call every frame. Returns true if that completed the lesson. */
  update(dt: number, at: { x: number; z: number }, aimed: boolean): boolean {
    if (this.current === 'move') {
      const { x, z, reach } = LESSON.present;
      if (Math.hypot(at.x - x, at.z - z) > reach) return false;
      this.current = 'aim';
      return true;
    }
    if (this.current === 'aim') {
      this.aimedFor = aimed ? this.aimedFor + dt : 0;
      if (this.aimedFor < AIM_SECONDS) return false;
      this.current = 'throw';
      return true;
    }
    return false;
  }

  /** Call when a snowball hits the snowman. Returns true if that was the last lesson. */
  hitSnowman(): boolean {
    // Anyone who does it early has plainly worked out how to aim.
    if (this.current !== 'aim' && this.current !== 'throw') return false;
    this.current = 'done';
    return true;
  }

  /** Where the player should be heading or looking. */
  get goal(): { x: number; z: number } {
    return this.current === 'move' ? LESSON.present : LESSON.snowman;
  }
}

/** How far to turn to face something: positive is to the left. */
export const turnToward = (at: { x: number; z: number }, yaw: number, goal: { x: number; z: number }) =>
  wrapAngle(yawToward(goal.x - at.x, goal.z - at.z) - yaw);
