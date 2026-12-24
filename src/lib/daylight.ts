import * as THREE from 'three';

/** Daylight keyframes: morning (0), afternoon (0.5), evening (1). */
interface Key {
  sun: [number, number, number]; // position relative to the room (outside, north)
  sunColor: string;
  sunIntensity: number;
  skyTop: string;
  skyBottom: string;
  foliage: string;
  outside: number;
  lamps: number;
  /** Colour and strength of light from the open sky. */
  skyLight: string;
  skyPower: number;
  /** How bright rooms should feel, and how much of the sky's light the garden shows. */
  level: number;
  outdoor: number;
}

const KEYS: Key[] = [
  {
    sun: [7, 6.5, -9],
    sunColor: '#ffe0bd',
    sunIntensity: 5.6,
    skyTop: '#bcd2e2',
    skyBottom: '#f6e6d0',
    foliage: '#c9d6b4',
    outside: 1.45,
    lamps: 0,
    skyLight: '#e3ebf6',
    skyPower: 4.4,
    level: 0.95,
    outdoor: 0.24,
  },
  {
    sun: [-1.5, 11, -8],
    sunColor: '#fff3e3',
    sunIntensity: 6.4,
    skyTop: '#a9c6de',
    skyBottom: '#eef1ec',
    foliage: '#c4d4ad',
    outside: 1.6,
    lamps: 0,
    skyLight: '#edf1f7',
    skyPower: 5.4,
    level: 1,
    outdoor: 0.24,
  },
  {
    sun: [-8.5, 3.3, -8],
    sunColor: '#ffb27a',
    sunIntensity: 2.6,
    skyTop: '#5a6e93',
    skyBottom: '#f3a877',
    foliage: '#8a8a78',
    outside: 0.9,
    lamps: 1,
    skyLight: '#8e9fc0',
    skyPower: 1.2,
    level: 0.2,
    outdoor: 0.2,
  },
];

export interface Daylight {
  sunDir: THREE.Vector3; // from room toward the sun (normalised)
  sunPos: THREE.Vector3;
  sunColor: THREE.Color;
  sunIntensity: number;
  skyTop: THREE.Color;
  skyBottom: THREE.Color;
  foliage: THREE.Color;
  outside: number;
  lamps: number;
  skyLight: THREE.Color;
  level: number;
  outdoor: number;
}

const ca = new THREE.Color();
const cb = new THREE.Color();

function lerpColor(out: THREE.Color, a: string, b: string, t: number) {
  ca.set(a);
  cb.set(b);
  return out.copy(ca).lerp(cb, t);
}

/** The smoothed time of day, advanced every frame by the lighting rig. */
export const daylightState = { t: 0.5 };

export const daylight: Daylight = {
  sunDir: new THREE.Vector3(),
  sunPos: new THREE.Vector3(),
  sunColor: new THREE.Color(),
  sunIntensity: 0,
  skyTop: new THREE.Color(),
  skyBottom: new THREE.Color(),
  foliage: new THREE.Color(),
  outside: 1,
  lamps: 0,
  skyLight: new THREE.Color(),
  level: 1,
  outdoor: 0,
};

export function sampleDaylight(t: number): Daylight {
  const x = Math.min(0.9999, Math.max(0, t)) * (KEYS.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const n = (k: 'sunIntensity' | 'outside' | 'lamps' | 'skyPower' | 'level' | 'outdoor') => a[k] + (b[k] - a[k]) * s;
  daylight.sunPos.set(...a.sun).lerp(new THREE.Vector3(...b.sun), s);
  daylight.sunDir.copy(daylight.sunPos).normalize();
  lerpColor(daylight.sunColor, a.sunColor, b.sunColor, s);
  lerpColor(daylight.skyTop, a.skyTop, b.skyTop, s);
  lerpColor(daylight.skyBottom, a.skyBottom, b.skyBottom, s);
  lerpColor(daylight.foliage, a.foliage, b.foliage, s);
  daylight.sunIntensity = n('sunIntensity');
  daylight.outside = n('outside');
  daylight.lamps = n('lamps');
  lerpColor(daylight.skyLight, a.skyLight, b.skyLight, s).multiplyScalar(n('skyPower'));
  daylight.level = n('level');
  daylight.outdoor = n('outdoor');
  return daylight;
}

sampleDaylight(0.5);

export function timeLabel(t: number) {
  return t < 0.25 ? 'Morning' : t < 0.75 ? 'Afternoon' : 'Evening';
}
