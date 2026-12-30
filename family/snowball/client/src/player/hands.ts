/** The player's own mittens and snowball, fixed in front of the camera. */
import * as THREE from 'three';
import { SNOWBALL } from '../../../shared/config.ts';
import type { Look } from '../../../shared/look.ts';
import { clamp, lerp } from '../../../shared/math.ts';
import { Builder } from '../render/builder.ts';
import { mittenColors } from '../render/costumes.ts';

const RIGHT = new THREE.Vector3(0.21, -0.27, -0.62);
const LEFT = new THREE.Vector3(-0.27, -0.35, -0.66);

export class Hands {
  readonly group = new THREE.Group();
  private readonly right: THREE.Mesh;
  private readonly left: THREE.Mesh;
  private readonly ball: THREE.Mesh;
  private sinceThrow = 99;
  private stride = 0;

  constructor(look: Look) {
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const colors = mittenColors(look);
    const mitten = (side: 1 | -1) => {
      const b = new Builder(1.4);
      b.ball(0.095, 0, 0, 0, colors.mitten, { sy: 1.1, sz: 1.25 }, 14);
      b.ball(0.04, -side * 0.085, 0.025, -0.02, colors.mitten, { sy: 1.5, rz: side * 0.6 }, 10);
      b.ring(0.082, 0.032, 0, -0.045, 0.1, colors.cuff, { rx: 0.45 });
      b.tube(0.082, 0.115, 0.36, 0, -0.13, 0.26, colors.sleeve, { rx: Math.PI / 2 - 0.45 }, 12);
      return new THREE.Mesh(b.buildSolid(), material);
    };
    this.right = mitten(1);
    this.left = mitten(-1);
    this.ball = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.085, 2),
      new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x6f82ad, flatShading: true }),
    );
    this.group.add(this.right, this.left, this.ball);
  }

  throwSnowball(): void {
    this.sinceThrow = 0;
  }

  /** Where the snowball is right now, in the world. */
  ballPosition(out: THREE.Vector3): THREE.Vector3 {
    this.group.updateWorldMatrix(true, true);
    return this.ball.getWorldPosition(out);
  }

  update(dt: number, speed: number, viewWidthAtOneMetre: number): void {
    this.sinceThrow += dt;
    this.stride += dt * speed * 2.7;
    const run = clamp(speed / 5, 0, 1);
    const bobX = Math.sin(this.stride) * 0.012 * run;
    const bobY = Math.abs(Math.cos(this.stride)) * 0.018 * run;
    // Keep the mittens inside the picture on narrow screens.
    const spread = clamp(viewWidthAtOneMetre / 1.1, 0.55, 1.15);

    this.right.position.copy(RIGHT);
    this.right.position.x *= spread;
    this.right.rotation.set(0, 0, 0);
    this.left.position.copy(LEFT);
    this.left.position.x *= spread;

    const swing = this.sinceThrow / 0.28;
    if (swing < 1) {
      // Up and forward, then drop away.
      const arc = Math.sin(swing * Math.PI);
      this.right.position.y += arc * 0.24;
      this.right.position.z -= arc * 0.3;
      this.right.position.x -= arc * 0.12;
      this.right.rotation.x = -arc * 1.1;
    }

    // Both hands come together to pack the next snowball.
    const pack = clamp((this.sinceThrow - 0.28) / (SNOWBALL.cooldown - 0.28), 0, 1);
    if (pack > 0 && pack < 1) {
      const together = Math.sin(pack * Math.PI);
      const press = Math.sin(pack * 22) * 0.018;
      this.right.position.x = lerp(this.right.position.x, 0.12 + press, together);
      this.right.position.y -= together * 0.04;
      this.left.position.x = lerp(this.left.position.x, -0.06 - press, together);
      this.left.position.y += together * 0.08;
    }
    this.right.position.x += bobX;
    this.right.position.y += bobY;
    this.left.position.x += bobX;
    this.left.position.y -= bobY;

    this.ball.position.copy(this.right.position);
    this.ball.position.y += 0.125;
    this.ball.position.z -= 0.035;
    this.ball.scale.setScalar(Math.max(0.001, pack));
  }
}
