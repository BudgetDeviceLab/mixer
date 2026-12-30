/** Twilight sky, moon, stars and the mountains on the horizon. */
import * as THREE from 'three';
import { seededRandom, TAU } from '../../../shared/math.ts';
import { Builder } from './builder.ts';
import { glowTexture } from './textures.ts';

export const HORIZON = 0x7d8fc4;
const ZENITH = 0x101d52;

export function createSky(): THREE.Group {
  const group = new THREE.Group();
  const random = seededRandom(24);

  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(320, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        zenith: { value: new THREE.Color(ZENITH) },
        middle: { value: new THREE.Color(0x34498f) },
        horizon: { value: new THREE.Color(HORIZON) },
        blush: { value: new THREE.Color(0xe8a0a8) },
      },
      vertexShader: `
        varying vec3 dir;
        void main() {
          dir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 zenith, middle, horizon, blush;
        varying vec3 dir;
        void main() {
          float h = normalize(dir).y;
          vec3 c = mix(horizon, middle, smoothstep(0.02, 0.28, h));
          c = mix(c, zenith, smoothstep(0.25, 0.85, h));
          // The last of the sunset, low in the west.
          float west = pow(max(0.0, -normalize(dir).x), 2.0);
          c = mix(c, blush, west * 0.55 * (1.0 - smoothstep(0.0, 0.3, h)));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  );
  dome.renderOrder = -10;
  group.add(dome);

  const stars: number[] = [];
  for (let i = 0; i < 420; i++) {
    const a = random() * TAU;
    const y = 0.16 + random() * 0.84;
    const r = Math.sqrt(1 - y * y);
    stars.push(Math.cos(a) * r * 300, y * 300, Math.sin(a) * r * 300);
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(stars, 3));
  const starPoints = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({
      color: 0xf4f6ff,
      size: 2.4,
      map: glowTexture(),
      sizeAttenuation: false,
      transparent: true,
      depthWrite: false,
      fog: false,
    }),
  );
  starPoints.renderOrder = -9;
  group.add(starPoints);

  const moonAt = new THREE.Vector3(110, 120, -200);
  const halo = glowSprite(0xcfdcff, 110, 0.55);
  halo.position.copy(moonAt);
  halo.renderOrder = -8;
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(13, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xfdf8e6, fog: false }),
  );
  moon.position.copy(moonAt);
  moon.renderOrder = -7;
  group.add(halo, moon);

  group.add(createMountains(random));
  return group;
}

function createMountains(random: () => number): THREE.Mesh {
  const b = new Builder();
  const count = 34;
  for (let i = 0; i < count; i++) {
    const a = ((i + random() * 0.7) / count) * TAU;
    const distance = 165 + random() * 45;
    const height = 26 + random() * 34;
    const radius = height * (0.85 + random() * 0.4);
    b.at(Math.cos(a) * distance, Math.sin(a) * distance, random() * TAU);
    b.cone(radius, height, 0, height / 2 - 2, 0, 0x5d70ad, { flat: true }, 7);
    // Snow cap: the same cone, cut lower and nudged outward.
    b.cone(radius * 0.52, height * 0.5, 0, height * 0.75 - 1.6, 0, 0xc9d6f5, { flat: true }, 7);
  }
  return new THREE.Mesh(
    b.buildSolid(),
    new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }),
  );
}

/** Additive glow that always faces the camera. */
export function glowSprite(color: number, size: number, opacity = 0.6): THREE.Sprite {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      color,
      opacity,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );
  sprite.scale.setScalar(size);
  return sprite;
}
