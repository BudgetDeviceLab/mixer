/** A bundled-up cartoon snowball fighter with an oversized head. */
import * as THREE from 'three';
import { clamp, lerp, TAU } from '../../../shared/math.ts';
import type { Expression } from '../../../shared/look.ts';
import type { PlayerInfo } from '../../../shared/protocol.ts';
import { costumeParts, HEAD_RADIUS } from './costumes.ts';
import { disposeFaces, facesOf, faceTextures, type FacePictures, type FaceTextures } from './faces.ts';
import type { Quality } from './quality.ts';
import { colorTexture, drawCanvas, glowTexture } from './textures.ts';

const HEAD_Y = 1.42;
/** Big heads are funnier, and make faces easier to recognise on the TV. */
const HEAD_SCALE = 1.22;
const SHOULDER_Y = 0.86;
const HIP_Y = 0.42;

/** Curved patch on the front of the head that carries the face. */
const FACE_WIDTH = 1.62;
const FACE_HEIGHT = 1.72;
const faceGeometry = new THREE.SphereGeometry(
  HEAD_RADIUS + 0.018, 18, 14,
  Math.PI * 1.5 - FACE_WIDTH / 2, FACE_WIDTH,
  Math.PI / 2 - FACE_HEIGHT / 2, FACE_HEIGHT,
);

let bodyMaterial: THREE.Material | undefined;
let shadowMaterial: THREE.Material | undefined;
const shadowGeometry = new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2);

const SHOCKED_SECONDS = 1.5;
const ANGRY_SECONDS = 0.9;
const THROW_SECONDS = 0.45;
const CHEER_SECONDS = 1.1;

/** Which face to pull, given seconds since last being hit and throwing. */
export function expressionAfter(sinceHit: number, sinceThrow: number): Expression {
  if (sinceHit < SHOCKED_SECONDS) return 'shocked';
  if (sinceThrow < ANGRY_SECONDS) return 'angry';
  return 'happy';
}

export class Character {
  readonly group = new THREE.Group();
  private readonly label: THREE.Sprite | null;
  private readonly rig = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly leftArm: THREE.Mesh;
  private readonly rightArm: THREE.Mesh;
  private readonly leftLeg: THREE.Mesh;
  private readonly rightLeg: THREE.Mesh;
  private readonly faceMaterial: THREE.MeshBasicMaterial;
  private faces: FaceTextures;
  private disposed = false;
  private readonly labelRange: readonly [number, number];

  private stride = Math.random() * TAU;
  private time = Math.random() * 10;
  private run = 0;
  // Seconds since each thing last happened.
  private sinceThrow = 99;
  private sinceHit = 99;
  private sinceCheer = 99;
  private spin = 1;

  /** `label` is where the name will be read from, or null for no name. */
  constructor(info: PlayerInfo, quality: Quality, label: 'tv' | 'phone' | null) {
    const realShadows = quality.shadowMapSize > 0;
    bodyMaterial ??= realShadows
      ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
      : new THREE.MeshLambertMaterial({ vertexColors: true });
    const parts = costumeParts(info, quality.detail);
    const mesh = (g: THREE.BufferGeometry, x: number, y: number, parent: THREE.Object3D) => {
      const m = new THREE.Mesh(g, bodyMaterial);
      m.position.set(x, y, 0);
      m.castShadow = realShadows;
      parent.add(m);
      return m;
    };

    mesh(parts.body, 0, 0, this.rig);
    mesh(parts.head, 0, 0, this.head);
    this.leftArm = mesh(parts.arm, -0.31, SHOULDER_Y, this.rig);
    this.rightArm = mesh(parts.arm, 0.31, SHOULDER_Y, this.rig);
    this.leftLeg = mesh(parts.leg, -0.16, HIP_Y, this.rig);
    this.rightLeg = mesh(parts.leg, 0.16, HIP_Y, this.rig);

    this.faces = faceTextures(facesOf(info, (photos) => this.setFaces(photos)));
    this.faceMaterial = new THREE.MeshBasicMaterial({
      map: this.faces.happy,
      transparent: true,
      alphaTest: 0.4,
      // Show faces exactly as photographed, whatever the scene's exposure.
      toneMapped: false,
    });
    this.head.add(new THREE.Mesh(faceGeometry, this.faceMaterial));
    this.head.position.y = HEAD_Y;
    this.rig.add(this.head);
    this.group.add(this.rig);

    if (!realShadows) {
      shadowMaterial ??= new THREE.MeshBasicMaterial({
        map: glowTexture(), color: 0x2c3f73, transparent: true, opacity: 0.55, depthWrite: false,
      });
      const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial);
      shadow.position.y = 0.03;
      this.group.add(shadow);
    }

    this.label = label && createLabel(info.name, info.color, label === 'tv');
    this.labelRange = label === 'tv' ? [0.42, 1.5] : [0.36, 1.1];
    if (this.label) this.group.add(this.label);
  }

  setFaces(pictures: FacePictures): void {
    // Photos can finish downloading after their owner has left.
    if (this.disposed) return;
    disposeFaces(this.faces);
    this.faces = faceTextures(pictures);
    this.faceMaterial.map = this.faces[this.expression];
  }

  throwSnowball(): void {
    this.sinceThrow = 0;
  }

  getHit(): void {
    this.sinceHit = 0;
    this.spin = Math.random() < 0.5 ? -1 : 1;
  }

  cheer(): void {
    this.sinceCheer = 0;
  }

  private get expression(): Expression {
    return expressionAfter(this.sinceHit, this.sinceThrow);
  }

  update(dt: number, speed: number, pitch: number, camera: THREE.Camera): void {
    this.time += dt;
    this.sinceThrow += dt;
    this.sinceHit += dt;
    this.sinceCheer += dt;
    this.run = lerp(this.run, clamp(speed / 4, 0, 1), 1 - Math.exp(-dt * 12));
    this.stride += dt * (speed * 2.7);

    const texture = this.faces[this.expression];
    if (this.faceMaterial.map !== texture) this.faceMaterial.map = texture;

    // Running and breathing.
    const swing = Math.sin(this.stride) * this.run;
    const breathe = Math.sin(this.time * 2.2) * (1 - this.run);
    this.leftLeg.rotation.x = swing * 1.05;
    this.rightLeg.rotation.x = -swing * 1.05;
    this.leftArm.rotation.set(-swing * 1.0, 0, -0.32 - breathe * 0.05);
    this.rightArm.rotation.set(swing * 1.0, 0, 0.32 + breathe * 0.05);
    this.rig.position.y = Math.abs(Math.cos(this.stride)) * 0.09 * this.run;
    this.rig.rotation.set(-0.13 * this.run, 0, Math.sin(this.stride) * 0.05 * this.run);
    this.rig.scale.set(1, 1 + breathe * 0.012, 1);
    this.head.rotation.set(
      clamp(pitch, -0.6, 0.6) * 0.7 + 0.13 * this.run,
      Math.sin(this.time * 0.7) * 0.18 * (1 - this.run),
      Math.sin(this.stride) * -0.09 * this.run,
    );

    // Throwing: wind up over the shoulder, then a big follow-through.
    if (this.sinceThrow < THROW_SECONDS) {
      const t = this.sinceThrow / THROW_SECONDS;
      const armAngle = t < 0.3 ? lerp(2.9, 2.2, t / 0.3) : lerp(2.2, -0.2, (t - 0.3) / 0.7);
      this.rightArm.rotation.set(armAngle, 0, 0.15);
      this.leftArm.rotation.x = 0.9 * (1 - t);
      this.rig.rotation.x -= Math.sin(t * Math.PI) * 0.28;
      this.rig.rotation.y = lerp(0.35, 0, t);
    }

    // Celebrating with both arms up.
    if (this.sinceCheer < CHEER_SECONDS && this.sinceThrow >= THROW_SECONDS) {
      const t = this.sinceCheer / CHEER_SECONDS;
      const fade = Math.sin(Math.min(1, t * 1.15) * Math.PI);
      this.rig.position.y += Math.abs(Math.sin(t * Math.PI * 3)) * 0.3 * fade;
      this.leftArm.rotation.set(2.9 * fade, 0, -0.35 - Math.sin(t * 24) * 0.25);
      this.rightArm.rotation.set(2.9 * fade, 0, 0.35 + Math.sin(t * 24) * 0.25);
    }

    // Being hit: knocked back, arms flung out, a dizzy spin, then recover.
    if (this.sinceHit < SHOCKED_SECONDS) {
      const t = this.sinceHit / SHOCKED_SECONDS;
      const jolt = Math.exp(-t * 5);
      this.rig.rotation.x += 0.75 * jolt;
      this.rig.rotation.y += this.spin * TAU * (1 - (1 - Math.min(1, t * 1.6)) ** 3);
      this.rig.rotation.z += Math.sin(t * 22) * 0.24 * (1 - t);
      this.rig.position.y += Math.sin(Math.min(1, t * 4) * Math.PI) * 0.35;
      this.leftArm.rotation.set(0.4 * jolt, 0, -1.9 * (1 - t));
      this.rightArm.rotation.set(0.4 * jolt, 0, 1.9 * (1 - t));
      this.head.scale.setScalar(HEAD_SCALE * (1 + 0.28 * jolt));
    } else {
      this.head.scale.setScalar(HEAD_SCALE);
    }

    if (!this.label) return;
    // Keep the name about the same size on screen as distance changes.
    const distance = camera.position.distanceTo(this.group.position);
    const size = clamp(distance * 0.036, ...this.labelRange);
    this.label.scale.set(size * LABEL_ASPECT, size, 1);
    this.label.position.y = 2.62 + size * 0.5;
  }

  dispose(): void {
    // Costume shapes are shared; only these belong to one character.
    this.disposed = true;
    disposeFaces(this.faces);
    this.faceMaterial.dispose();
    this.label?.material.map?.dispose();
    this.label?.material.dispose();
  }
}

const LABEL_ASPECT = 5;

function createLabel(name: string, color: number, seeThroughWalls: boolean): THREE.Sprite {
  const canvas = drawCanvas(512, 512 / LABEL_ASPECT, (ctx) => {
    const { width: w, height: h } = ctx.canvas;
    let size = 58;
    const font = () => `600 ${size}px "Fredoka Variable", system-ui, sans-serif`;
    ctx.font = font();
    while (ctx.measureText(name).width > w - 70 && size > 20) {
      size -= 2;
      ctx.font = font();
    }
    const width = ctx.measureText(name).width + 54;
    ctx.fillStyle = 'rgba(16, 24, 56, 0.72)';
    ctx.beginPath();
    ctx.roundRect((w - width) / 2, 9, width, h - 18, 40);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = `#${color.toString(16).padStart(6, '0')}`;
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, w / 2, h / 2 + 3);
  });
  return new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: colorTexture(canvas),
      transparent: true,
      depthWrite: false,
      // On phones a name showing through a wall would give away a hiding place.
      depthTest: !seeThroughWalls,
      fog: false,
    }),
  );
}
