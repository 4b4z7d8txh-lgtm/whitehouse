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
  window: number;
  windowColor: string;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  env: number;
  lamps: number;
  dust: number;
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
    window: 2.4,
    windowColor: '#f3ece2',
    hemiSky: '#eef0ec',
    hemiGround: '#a99a88',
    hemi: 0.34,
    env: 0.45,
    lamps: 0,
    dust: 1,
  },
  {
    sun: [-1.5, 11, -8],
    sunColor: '#fff3e3',
    sunIntensity: 6.4,
    skyTop: '#a9c6de',
    skyBottom: '#eef1ec',
    foliage: '#c4d4ad',
    outside: 1.6,
    window: 2.8,
    windowColor: '#f5f3ee',
    hemiSky: '#f2f2ee',
    hemiGround: '#a89886',
    hemi: 0.38,
    env: 0.5,
    lamps: 0,
    dust: 0.8,
  },
  {
    sun: [-8.5, 3.3, -8],
    sunColor: '#ff9e5e',
    sunIntensity: 3.2,
    skyTop: '#5d6c92',
    skyBottom: '#f3a877',
    foliage: '#8a8a78',
    outside: 0.9,
    window: 1.1,
    windowColor: '#f0b58e',
    hemiSky: '#8e93ab',
    hemiGround: '#7d6a5c',
    hemi: 0.24,
    env: 0.26,
    lamps: 1,
    dust: 1.2,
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
  window: number;
  windowColor: THREE.Color;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemi: number;
  env: number;
  lamps: number;
  dust: number;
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
  window: 1,
  windowColor: new THREE.Color(),
  hemiSky: new THREE.Color(),
  hemiGround: new THREE.Color(),
  hemi: 0,
  env: 0,
  lamps: 0,
  dust: 0,
};

export function sampleDaylight(t: number): Daylight {
  const x = Math.min(0.9999, Math.max(0, t)) * (KEYS.length - 1);
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const n = (k: 'sunIntensity' | 'outside' | 'window' | 'hemi' | 'env' | 'lamps' | 'dust') => a[k] + (b[k] - a[k]) * s;
  daylight.sunPos.set(...a.sun).lerp(new THREE.Vector3(...b.sun), s);
  daylight.sunDir.copy(daylight.sunPos).normalize();
  lerpColor(daylight.sunColor, a.sunColor, b.sunColor, s);
  lerpColor(daylight.skyTop, a.skyTop, b.skyTop, s);
  lerpColor(daylight.skyBottom, a.skyBottom, b.skyBottom, s);
  lerpColor(daylight.foliage, a.foliage, b.foliage, s);
  lerpColor(daylight.windowColor, a.windowColor, b.windowColor, s);
  lerpColor(daylight.hemiSky, a.hemiSky, b.hemiSky, s);
  lerpColor(daylight.hemiGround, a.hemiGround, b.hemiGround, s);
  daylight.sunIntensity = n('sunIntensity');
  daylight.outside = n('outside');
  daylight.window = n('window');
  daylight.hemi = n('hemi');
  daylight.env = n('env');
  daylight.lamps = n('lamps');
  daylight.dust = n('dust');
  return daylight;
}

sampleDaylight(0.5);

export function timeLabel(t: number) {
  return t < 0.25 ? 'Morning' : t < 0.75 ? 'Afternoon' : 'Evening';
}
