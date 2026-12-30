import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ARENA, DT, PLAYER, SNOWBALL } from '../shared/config.ts';
import { sweepBlock, sweepCylinder, type Block, type Collider } from '../shared/colliders.ts';
import { launchSnowball, pitchToHit, snowballAt, stepPlayer, sweepPlayer, sweepWorld } from '../shared/simulation.ts';
import { body, input, ticks } from './helpers.ts';

const near = (actual: number, expected: number, tolerance = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

const wall: Block = { kind: 'block', x: 0, z: -5, rot: 0, hx: 4, hz: 0.5, height: 2, roof: 0 };

describe('player movement', () => {
  const walk = (over: Parameters<typeof input>[0], seconds: number, colliders: Collider[] = []) => {
    const b = body({ yaw: over?.yaw ?? 0 });
    for (let i = 0; i < ticks(seconds); i++) stepPlayer(b, input(over), colliders);
    return b;
  };

  test('accelerates to top speed and no further', () => {
    const b = walk({ moveZ: 1 }, 2);
    near(Math.hypot(b.vx, b.vz), PLAYER.maxSpeed);
  });

  test('forward follows the direction being looked in', () => {
    const north = walk({ moveZ: 1, yaw: 0 }, 1);
    assert.ok(north.z < -3);
    near(north.x, 0);
    const west = walk({ moveZ: 1, yaw: Math.PI / 2 }, 1);
    assert.ok(west.x < -3);
    near(west.z, 0);
  });

  test('strafing right moves right', () => {
    assert.ok(walk({ moveX: 1 }, 1).x > 3);
  });

  test('diagonal movement is not faster', () => {
    const b = walk({ moveX: 1, moveZ: 1 }, 2);
    near(Math.hypot(b.vx, b.vz), PLAYER.maxSpeed);
  });

  test('stops at walls without storing up speed', () => {
    const b = walk({ moveZ: 1 }, 5, [wall]);
    near(b.z, -4.5 + PLAYER.radius);
    near(b.vz, 0);
  });

  test('slides along a wall when walking into it at an angle', () => {
    const b = walk({ moveZ: 1, yaw: 0.5 }, 1.6, [{ ...wall, hx: 50 }]);
    assert.ok(b.x < -1.5, `slid to ${b.x}`);
    near(b.z, -4.5 + PLAYER.radius, 1e-3);
  });

  test('cannot leave the arena', () => {
    const b = walk({ moveZ: 1 }, 20);
    near(b.z, -(ARENA.size / 2 - PLAYER.radius));
  });

  test('pitch is limited', () => {
    assert.equal(walk({ pitch: 9 }, DT).pitch, PLAYER.maxPitch);
  });

  test('snowballs can only be thrown once per cooldown', () => {
    const b = body();
    let thrown = 0;
    for (let i = 0; i < ticks(SNOWBALL.cooldown * 3); i++) {
      if (stepPlayer(b, input({ fire: true }), [])) thrown++;
    }
    assert.equal(thrown, 3);
  });
});

describe('snowball flight', () => {
  const at = { x: 0, y: 0, z: 0 };

  test('starts at eye level and falls under gravity', () => {
    const launch = launchSnowball(body());
    assert.equal(snowballAt(launch, 0, at).y, PLAYER.eyeHeight);
    const t = 0.5;
    snowballAt(launch, t, at);
    near(at.y, PLAYER.eyeHeight + launch.velocity.y * t - (SNOWBALL.gravity * t * t) / 2);
    near(Math.hypot(launch.velocity.x, launch.velocity.y, launch.velocity.z), SNOWBALL.speed);
  });

  test('aiming level at someone hits them out to 15 metres', () => {
    for (const distance of [2, 5, 10, 15]) {
      assert.ok(fly(body(), 0, -distance), `missed at ${distance} m`);
    }
  });

  test('pitchToHit finds an angle that lands on target', () => {
    for (const distance of [4, 12, 20, 30]) {
      const pitch = pitchToHit(distance, 1.2);
      assert.ok(pitch !== null);
      assert.ok(fly(body({ pitch }), 0, -distance), `missed at ${distance} m`);
    }
    assert.equal(pitchToHit(500, 1.2), null);
  });

  /** Throws a snowball and reports whether it reaches a player at (x, z). */
  function fly(from: ReturnType<typeof body>, x: number, z: number): boolean {
    const launch = launchSnowball(from);
    let a = { ...launch.origin };
    for (let t = DT; t < SNOWBALL.lifetime; t += DT) {
      const b = snowballAt(launch, t, { x: 0, y: 0, z: 0 });
      const ground = sweepWorld(a, b, []);
      const player = sweepPlayer(a, b, x, z);
      if (player !== null && player <= (ground?.t ?? 1)) return true;
      if (ground) return false;
      a = b;
    }
    return false;
  }
});

describe('collision detection', () => {
  const p = (x: number, y: number, z: number) => ({ x, y, z });

  test('fast snowballs cannot pass through thin obstacles between steps', () => {
    const fence: Block = { ...wall, hz: 0.05 };
    const hit = sweepWorld(p(0, 1, 20), p(0, 1, -40), [fence]);
    assert.ok(hit);
    near(hit.point.z, -5 + 0.05 + SNOWBALL.radius);
  });

  test('snowballs clear obstacles they are above', () => {
    assert.equal(sweepBlock(p(0, 2.5, 0), p(0, 2.5, -10), 0.15, wall), null);
    assert.notEqual(sweepBlock(p(0, 2.1, 0), p(0, 2.1, -10), 0.15, wall), null);
  });

  test('rotation is taken into account', () => {
    const turned: Block = { ...wall, rot: Math.PI / 2 };
    assert.equal(sweepBlock(p(3, 1, 0), p(3, 1, -10), 0.15, turned), null);
    assert.notEqual(sweepBlock(p(3, 1, 0), p(3, 1, -10), 0.15, wall), null);
  });

  test('gabled roofs are solid along the ridge and open beside it', () => {
    const house: Block = { ...wall, hx: 2, hz: 2, height: 2.5, roof: 2 };
    assert.notEqual(sweepBlock(p(0, 4, 0), p(0, 4, -10), 0.15, house), null);
    assert.equal(sweepBlock(p(1.8, 4, 0), p(1.8, 4, -10), 0.15, house), null);
  });

  test('cylinders only block between their bottom and top', () => {
    const post = { kind: 'cylinder', x: 0, z: -5, r: 0.5, y0: 1, y1: 3 } as const;
    assert.equal(sweepCylinder(p(0, 0.5, 0), p(0, 0.5, -10), 0.15, post), null);
    assert.equal(sweepCylinder(p(0, 3.5, 0), p(0, 3.5, -10), 0.15, post), null);
    near(sweepCylinder(p(0, 2, 0), p(0, 2, -10), 0.15, post)!, (5 - 0.65) / 10);
  });

  test('the nearest obstacle wins', () => {
    const hit = sweepWorld(p(0, 1, 0), p(0, 1, -20), [{ ...wall, z: -12 }, wall]);
    near(hit!.point.z, -4.5 + SNOWBALL.radius);
  });
});
