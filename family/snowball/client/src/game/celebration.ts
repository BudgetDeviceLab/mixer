/**
 * The winner's trophy, with their face on it. It is a small scene of its own,
 * drawn on top of the village, so nothing in the village can get in its way.
 */
import * as THREE from 'three';
import { TAU } from '../../../shared/math.ts';
import type { PlayerInfo } from '../../../shared/protocol.ts';
import { facesOf } from '../render/faces.ts';
import type { Quality } from '../render/quality.ts';
import { glowSprite } from '../render/sky.ts';
import { colorTexture, css, drawCanvas } from '../render/textures.ts';

/**
 * Where the middle of the trophy goes and how tall it is, as shares of the
 * picture's width and height. It shrinks if there isn't the width for that.
 */
export interface Framing {
  x: number;
  y: number;
  height: number;
}

const TROPHY_HEIGHT = 3.75;
/** Including some room to swing in. */
const TROPHY_WIDTH = 4.1;
const FOV = 28;
const CONFETTI_COLORS = [0xd62839, 0x2fa84f, 0xffd166, 0x5cb8ff, 0xff7be0, 0xffffff];

/** Outline of the cup from the foot up, as [distance from the middle, height]. */
const CUP: [number, number][] = [
  [0, 0.62], [0.78, 0.62], [0.78, 0.72], [0.6, 0.8], [0.26, 0.94], [0.17, 1.08], [0.24, 1.18],
  [0.17, 1.28], [0.3, 1.4], [0.72, 1.56], [1.02, 1.86], [1.18, 2.3], [1.25, 2.85], [1.25, 3.4],
  [1.36, 3.52], [1.36, 3.62], [1.24, 3.62], [1.14, 3.4], [1.1, 2.6], [0, 1.9],
];
const HANDLE: [number, number][] = [[1.16, 3.3], [1.68, 3.42], [1.98, 3], [1.76, 2.4], [1.02, 1.98]];

export class Celebration {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 60);
  private readonly trophy = new THREE.Group();
  private readonly rays: THREE.Mesh;
  private readonly confetti: Confetti;
  private readonly framing: Framing;
  private readonly size = new THREE.Vector2();
  private time = 0;
  private over = false;

  constructor(winner: PlayerInfo, quality: Quality, framing: Framing) {
    this.framing = framing;
    this.camera.position.z = this.distance(16 / 9);

    // Darkens the village, so that the gold stands out.
    const shade = plane(200, 200, { color: 0x0c1640, opacity: 0.62, transparent: true });
    shade.position.z = -12;
    this.rays = plane(17, 17, {
      map: raysTexture(), transparent: true, opacity: 0.36, blending: THREE.AdditiveBlending,
    });
    this.rays.position.z = -6;
    const halo = glowSprite(0xffc75a, 11, 0.55);
    halo.position.z = -5;
    this.confetti = new Confetti(Math.round(quality.burstParticles * 0.6), this.camera.position.z);
    this.scene.add(shade, this.rays, halo, this.trophy, this.confetti.mesh);
    for (const [order, o] of [shade, this.rays, halo].entries()) o.renderOrder = order - 5;

    this.buildTrophy(winner, quality.detail);
  }

  /** How far to stand back for the trophy to fit in a picture of this shape. */
  private distance(aspect: number): number {
    const { x, height } = this.framing;
    const width = 2 * Math.min(x, 1 - x);
    const picture = Math.max(TROPHY_HEIGHT / height, TROPHY_WIDTH / width / aspect);
    return picture / 2 / Math.tan((FOV * Math.PI) / 360);
  }

  private buildTrophy(winner: PlayerInfo, detail: number): void {
    const model = new THREE.Group();
    model.position.y = -TROPHY_HEIGHT / 2;
    this.trophy.add(model);
    const gold = new THREE.MeshMatcapMaterial({ matcap: shine('#fffbe0', '#ffcf3f', '#c77d10', '#5f3202') });
    const wood = new THREE.MeshMatcapMaterial({ matcap: shine('#d79b78', '#7a3b22', '#46190c', '#1f0903') });
    const round = Math.round(40 * detail);

    const outline = CUP.map(([x, y]) => new THREE.Vector2(x, y));
    model.add(new THREE.Mesh(new THREE.LatheGeometry(outline, round), gold));
    for (const side of [-1, 1]) {
      const curve = new THREE.CatmullRomCurve3(HANDLE.map(([x, y]) => new THREE.Vector3(x * side, y, 0)));
      model.add(new THREE.Mesh(new THREE.TubeGeometry(curve, round, 0.11, 10), gold));
    }
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 1.12, 0.62, round), wood);
    base.position.y = 0.31;
    model.add(base);

    // The face, in a golden frame on the front of the cup.
    const medal = new THREE.Group();
    medal.position.set(0, 2.52, 1.36);
    // Deep enough to reach back to the curved side of the cup.
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.04, 0.8, round).rotateX(Math.PI / 2), gold);
    drum.position.z = -0.42;
    const backing = new THREE.Mesh(
      new THREE.CircleGeometry(1, round),
      new THREE.MeshBasicMaterial({ color: winner.color, toneMapped: false }),
    );
    const frame = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 12, round), gold);
    const face = plane(2.02, 2.02, { transparent: true, toneMapped: false });
    face.position.z = 0.02;
    const show = (picture: HTMLCanvasElement) => {
      if (this.over) return;
      face.material.map?.dispose();
      face.material.map = colorTexture(picture);
      face.material.needsUpdate = true;
    };
    show(facesOf(winner, (photos) => show(photos.happy)).happy);
    medal.add(drum, backing, frame, face);

    const plate = plane(1.5, 0.34, { map: nameTexture(winner.name), transparent: true, toneMapped: false });
    plate.position.set(0, 0.31, 1.13);
    model.add(medal, plate);
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    // Pops up a little too big, then settles.
    const grow = Math.min(1, t / 0.75);
    const back = grow - 1;
    this.trophy.scale.setScalar(Math.max(0.001, 1 + 2.7 * back ** 3 + 1.7 * back ** 2));
    // Swings from side to side instead of spinning, so the face is always on show.
    this.trophy.rotation.y = Math.sin(t * 1.1) * 0.42 + (1 - grow) * 5;
    this.trophy.position.y = Math.sin(t * 1.7) * 0.06;
    this.rays.rotation.z = t * 0.12;
    this.confetti.update(dt);
  }

  /** Draws on top of whatever has just been drawn. */
  render(renderer: THREE.WebGLRenderer): void {
    const { x: w, y: h } = renderer.getSize(this.size);
    this.camera.aspect = w / h;
    this.camera.position.z = this.distance(w / h);
    this.camera.setViewOffset(w, h, (0.5 - this.framing.x) * w, (0.5 - this.framing.y) * h, w, h);
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = true;
  }

  dispose(): void {
    this.over = true;
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      o.material.map?.dispose();
      o.material.matcap?.dispose();
      o.material.dispose();
    });
    this.confetti.mesh.dispose();
  }
}

/** Bits of paper that tumble down in front of and behind the trophy, for ever. */
class Confetti {
  readonly mesh: THREE.InstancedMesh;
  private readonly bits: { x: number; y: number; z: number; fall: number; spin: number; turn: number }[];
  private readonly reach: number;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly angles = new THREE.Euler();
  private readonly position = new THREE.Vector3();
  private readonly scale = new THREE.Vector3(1, 1, 1);

  constructor(count: number, distance: number) {
    this.reach = distance * 0.55;
    this.mesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.11, 0.17),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }),
      count,
    );
    this.mesh.frustumCulled = false;
    const color = new THREE.Color();
    this.bits = Array.from({ length: count }, (_, i) => {
      this.mesh.setColorAt(i, color.setHex(CONFETTI_COLORS[i % CONFETTI_COLORS.length]!));
      return {
        x: (Math.random() - 0.5) * this.reach * 4,
        // Starts above the picture and rains down into it.
        y: this.reach * (1 + Math.random() * 2),
        z: Math.random() * 7 - 4,
        fall: 1 + Math.random() * 1.3,
        spin: 2 + Math.random() * 5,
        turn: Math.random() * TAU,
      };
    });
    this.update(0);
  }

  update(dt: number): void {
    this.bits.forEach((b, i) => {
      b.y -= b.fall * dt;
      b.turn += b.spin * dt;
      if (b.y < -this.reach) b.y += this.reach * 2;
      this.position.set(b.x + Math.sin(b.turn * 0.4) * 0.3, b.y, b.z);
      this.turn.setFromEuler(this.angles.set(b.turn, b.turn * 0.6, b.x));
      this.mesh.setMatrixAt(i, this.matrix.compose(this.position, this.turn, this.scale));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

function plane(
  width: number, height: number, look: THREE.MeshBasicMaterialParameters,
): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ depthWrite: false, ...look }),
  );
}

/** A picture of a polished ball, which three.js uses to shade metal cheaply. */
function shine(highlight: string, light: string, dark: string, edge: string): THREE.Texture {
  return colorTexture(drawCanvas(256, 256, (ctx) => {
    const ball = ctx.createRadialGradient(92, 78, 6, 128, 128, 132);
    ball.addColorStop(0, highlight);
    ball.addColorStop(0.3, light);
    ball.addColorStop(0.72, dark);
    ball.addColorStop(1, edge);
    ctx.fillStyle = ball;
    ctx.fillRect(0, 0, 256, 256);
    // Light bouncing back up off the snow.
    ctx.globalAlpha = 0.55;
    const below = ctx.createRadialGradient(168, 206, 2, 168, 206, 52);
    below.addColorStop(0, light);
    below.addColorStop(1, 'transparent');
    ctx.fillStyle = below;
    ctx.fillRect(0, 0, 256, 256);
  }));
}

function raysTexture(): THREE.Texture {
  return colorTexture(drawCanvas(1024, 1024, (ctx) => {
    ctx.scale(2, 2);
    const fade = ctx.createRadialGradient(256, 256, 40, 256, 256, 256);
    fade.addColorStop(0, css(0xffd98a, 0.9));
    fade.addColorStop(1, css(0xffd98a, 0));
    ctx.fillStyle = fade;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU;
      ctx.beginPath();
      ctx.moveTo(256, 256);
      ctx.arc(256, 256, 256, a, a + TAU / 28);
      ctx.fill();
    }
  }));
}

function nameTexture(name: string): THREE.Texture {
  return colorTexture(drawCanvas(512, 116, (ctx) => {
    ctx.fillStyle = '#ffd766';
    ctx.beginPath();
    ctx.roundRect(4, 4, 504, 108, 22);
    ctx.fill();
    ctx.fillStyle = '#4a2c00';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 66px "Fredoka Variable", system-ui, sans-serif';
    ctx.fillText(name, 256, 62, 470);
  }));
}
