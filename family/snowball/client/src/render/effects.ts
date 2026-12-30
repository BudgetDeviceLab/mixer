/** Snow: bursts when a snowball lands, and flakes drifting down everywhere. */
import * as THREE from 'three';
import { SNOWBALL } from '../../../shared/config.ts';
import type { Vec3 } from '../../../shared/math.ts';
import type { Quality } from './quality.ts';

/** A fixed pool of little snow chunks, all drawn in one call. */
export class SnowBursts {
  readonly mesh: THREE.InstancedMesh;
  private readonly count: number;
  private readonly position: Float32Array;
  private readonly velocity: Float32Array;
  private readonly size: Float32Array;
  private readonly life: Float32Array;
  private readonly duration: Float32Array;
  private readonly matrix = new THREE.Matrix4();
  private next = 0;

  constructor(quality: Quality) {
    const n = (this.count = quality.burstParticles);
    this.position = new Float32Array(n * 3);
    this.velocity = new Float32Array(n * 3);
    this.size = new Float32Array(n);
    this.life = new Float32Array(n);
    this.duration = new Float32Array(n).fill(1);
    this.mesh = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 0),
      new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x8ea3cc, flatShading: true }),
      n,
    );
    this.mesh.frustumCulled = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.matrix.makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) this.mesh.setMatrixAt(i, this.matrix);
  }

  burst(at: Vec3, amount: number, strength = 1): void {
    for (let i = 0; i < amount; i++) {
      const a = Math.random() * Math.PI * 2;
      const up = Math.random();
      const speed = (1.2 + Math.random() * 3.6) * strength;
      this.emit(
        at.x, at.y, at.z,
        Math.cos(a) * speed * (1 - up * 0.5), up * 3.8 * strength, Math.sin(a) * speed * (1 - up * 0.5),
        (0.035 + Math.random() ** 2 * 0.11) * (0.7 + strength * 0.3),
        0.45 + Math.random() * 0.5,
      );
    }
  }

  trail(at: Vec3): void {
    const drift = () => (Math.random() - 0.5) * 0.5;
    this.emit(at.x, at.y, at.z, drift(), drift(), drift(), 0.05 + Math.random() * 0.04, 0.35);
  }

  private emit(
    x: number, y: number, z: number, vx: number, vy: number, vz: number, size: number, seconds: number,
  ): void {
    const i = this.next;
    this.next = (i + 1) % this.count;
    this.position.set([x, y, z], i * 3);
    this.velocity.set([vx, vy, vz], i * 3);
    this.size[i] = size;
    this.life[i] = this.duration[i] = seconds;
  }

  update(dt: number): void {
    const { position: p, velocity: v } = this;
    for (let i = 0; i < this.count; i++) {
      if (this.life[i]! <= 0) continue;
      this.life[i]! -= dt;
      const j = i * 3;
      v[j + 1]! -= SNOWBALL.gravity * dt;
      p[j]! += v[j]! * dt;
      p[j + 1] = Math.max(0.02, p[j + 1]! + v[j + 1]! * dt);
      p[j + 2]! += v[j + 2]! * dt;
      const s = this.size[i]! * Math.min(1, (Math.max(0, this.life[i]!) / this.duration[i]!) * 2);
      this.matrix.makeScale(s, s, s).setPosition(p[j]!, p[j + 1]!, p[j + 2]!);
      this.mesh.setMatrixAt(i, this.matrix);
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

/**
 * Falling snow in a box that follows the camera. Every flake's path is worked
 * out on the graphics chip, so it costs the CPU nothing.
 */
export class Snowfall {
  readonly points: THREE.Points;
  private readonly material: THREE.ShaderMaterial;

  constructor(quality: Quality, box: number) {
    const seeds = Float32Array.from({ length: quality.snowflakes * 3 }, () => Math.random());
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        time: { value: 0 },
        box: { value: box },
        centre: { value: new THREE.Vector3() },
        pixels: { value: 1 },
      },
      vertexShader: `
        uniform float time, box, pixels;
        uniform vec3 centre;
        varying float fade;
        void main() {
          vec3 p = position * box;
          float s = fract(position.x * 91.7 + position.z * 47.3);
          p.y -= time * (0.9 + s * 0.9);
          p.x += sin(time * 0.6 + s * 40.0) * 0.7 + time * 0.25;
          p.z += cos(time * 0.5 + s * 60.0) * 0.7;
          // Wrap around the camera so the box is always full.
          p = mod(p - centre, box) + centre - box * 0.5;
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = pixels * (0.035 + s * 0.045) / max(0.4, -view.z);
          fade = smoothstep(0.4, 1.6, -view.z) * (1.0 - smoothstep(box * 0.35, box * 0.5, -view.z));
        }`,
      fragmentShader: `
        varying float fade;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(1.0, 1.0, 1.0, smoothstep(0.5, 0.15, d) * 0.85 * fade);
        }`,
    });
    this.points = new THREE.Points(geometry, this.material);
    this.points.frustumCulled = false;
  }

  update(time: number, camera: THREE.PerspectiveCamera, pixelHeight: number): void {
    const u = this.material.uniforms;
    u.time!.value = time;
    (u.centre!.value as THREE.Vector3).copy(camera.position);
    // Converts a size in metres to pixels at one metre away.
    u.pixels!.value = pixelHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }
}
