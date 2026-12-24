/**
 * Light inside the house.
 *
 * Daylight was traced once, ahead of time (tools/studio/light), and stored
 * in parts: open sky, light bounced between surfaces, and bounced sun at three
 * times of day. The parts are recombined here for any hour, and the bounced
 * ones are tinted with whatever colours the room is painted.
 *
 *  - walls, floors and ceilings read the result from one atlas;
 *  - furniture and trim read it from points in the air of each room;
 *  - shiny things reflect a picture of the room they stand in;
 *  - lamps light only the room they hang or stand in.
 *
 * `lit()` teaches any standard material to use all of this.
 *
 * Each layout has light of its own. The textures, uniforms and shaders are made once,
 * large enough for any of them, and `setBake` fills them for the current plan.
 */
import * as THREE from 'three';
import central from '../assets/light/central/light.json';
import classic from '../assets/light/classic/light.json';
import open from '../assets/light/open/light.json';
import side from '../assets/light/side/light.json';
import { CEIL, LEVEL_H, PLAN, ROOMS, roomAt, type LayoutId, type Rect } from '../scene/plan';
import type { Daylight } from './daylight';
import { LITE } from './device';

export const LAMP_SLOTS = LITE ? 5 : 8;
let INDEX = new Map<string, number>();
export const roomIndex = (id: string) => INDEX.get(id) ?? 0;

interface RoomGrid {
  n: [number, number, number];
  o: number;
  min: [number, number, number];
  max: [number, number, number];
}
/** Where a surface lies in the atlas, which surfaces its bounced light comes from, and the average light on it. */
type SurfaceRect = [
  x: number, y: number, w: number, h: number,
  floor: number, walls: number, ceiling: number,
  sky: number, bounce: number, morning: number, midday: number, evening: number,
];
interface Meta {
  rooms: Record<string, RoomGrid>;
  surfaces: Record<string, SurfaceRect>;
  size: [number, number];
  scale: { sky: number; bounce: number; sun: number };
  power: number;
}
const METAS = { classic, open, central, side } as unknown as Record<LayoutId, Meta>;
const depthOf = (m: Meta) => Object.values(m.rooms).reduce((s, g) => s + g.n[2], 0);
/** Room for the layout with the most rooms, and for the one with the most points in the air. */
const N = Math.max(...Object.values(METAS).map((m) => Object.keys(m.rooms).length));
const DEPTH = Math.max(...Object.values(METAS).map(depthOf));
const NX = 16;
const NY = 5;
let meta = METAS.classic;

// ---------------------------------------------------------------- shared uniforms

/** Reflection size of a room, and the atlas that holds every room at five levels of blur. */
const RS = LITE ? 64 : 128;
const REFL = new THREE.Vector2(Math.ceil(RS * (2 - 1 / 16)) + 5 * 4, N * (RS + 4));

const target = (w: number, h: number) => {
  const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false });
  t.texture.colorSpace = THREE.NoColorSpace;
  return t;
};
const lightRT = target(...meta.size);
const reflRT = target(REFL.x, REFL.y);

const probeData = new Uint16Array(NX * NY * 4 * DEPTH * 4);
const probeTex = new THREE.Data3DTexture(probeData, NX, NY * 4, DEPTH);
probeTex.type = THREE.HalfFloatType;
probeTex.format = THREE.RGBAFormat;
probeTex.minFilter = probeTex.magFilter = THREE.LinearFilter;
probeTex.unpackAlignment = 1;

const bounds = (rects: Rect[]) => ({
  x0: Math.min(...rects.map((r) => r.x0)),
  x1: Math.max(...rects.map((r) => r.x1)),
  z0: Math.min(...rects.map((r) => r.z0)),
  z1: Math.max(...rects.map((r) => r.z1)),
});

/** Where each room's reflection is taken from: the middle of its largest part. */
export let EYES: THREE.Vector3[] = [];

const roomTex = new THREE.DataTexture(new Float32Array(N * 6 * 4), N, 6, THREE.RGBAFormat, THREE.FloatType);
const roomMap = new THREE.DataTexture(new Uint8Array(100 * 200), 100, 200, THREE.RedFormat, THREE.UnsignedByteType);
roomMap.unpackAlignment = 1;

/** Take the rooms of the current plan into account: where each one is, and which light belongs to it. */
export function readRooms() {
  meta = METAS[PLAN.layout.id];
  INDEX = new Map(ROOMS.map((r, i) => [r.id, i]));
  EYES = ROOMS.map((r) => {
    const area = (q: Rect) => (q.x1 - q.x0) * (q.z1 - q.z0);
    const q = [...r.rects].sort((a, b) => area(b) - area(a))[0];
    const [x, z] = r.eye ?? [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2];
    return new THREE.Vector3(x, r.level * LEVEL_H + 1.3, z);
  });
  const d = roomTex.image.data as Float32Array;
  d.fill(0);
  let base = 0;
  ROOMS.forEach((r, i) => {
    const g = meta.rooms[r.id];
    const b = bounds(r.rects);
    const y = r.level * LEVEL_H;
    const rows = [
      [...g.min, base],
      [...g.max, 0],
      [...g.n, 0],
      [b.x0 + 0.06, y, b.z0 + 0.06, 0],
      [b.x1 - 0.06, y + CEIL, b.z1 - 0.06, 0],
      [...EYES[i].toArray(), 0],
    ];
    rows.forEach((v, k) => d.set(v, (k * N + i) * 4));
    base += g.n[2];
  });
  roomTex.needsUpdate = true;
  const map = roomMap.image.data as Uint8Array;
  for (let l = 0; l < 2; l++)
    for (let j = 0; j < 100; j++)
      for (let i = 0; i < 100; i++) map[(l * 100 + j) * 100 + i] = INDEX.get(roomAt(-4.95 + i * 0.1, -4.95 + j * 0.1, l as 0 | 1)?.id ?? '') ?? 0;
  roomMap.needsUpdate = true;
  tints = ROOMS.map(() => ({ floor: new THREE.Color(1, 1, 1), walls: new THREE.Color(1, 1, 1), ceiling: new THREE.Color(1, 1, 1) }));
  roomArea = ROOMS.map((r) => {
    const b = bounds(r.rects);
    const w = b.x1 - b.x0;
    const h = b.z1 - b.z0;
    return 2 * w * h + 2 * (w + h) * CEIL;
  });
  lamps = [];
  lampKey = '';
  taking = null;
  due.clear();
  ROOMS.forEach((_, i) => due.set(i, 0));
}

const shared = {
  atRoomMap: { value: roomMap },
  atRooms: { value: roomTex },
  atProbes: { value: probeTex },
  atLight: { value: lightRT.texture },
  atRefl: { value: reflRT.texture },
  atLampPos: { value: Array.from({ length: LAMP_SLOTS }, () => new THREE.Vector4()) },
  atLampCol: { value: Array.from({ length: LAMP_SLOTS }, () => new THREE.Vector4()) },
  atLampN: { value: 0 },
  atSky: { value: new THREE.Color() },
  atGround: { value: new THREE.Color() },
  /** How brightly lampshades glow. */
  atGlow: { value: new THREE.Color() },
  atTime: { value: 0 },
};
/** For the few materials that write their own shader. */
export const roomUniforms: Record<string, THREE.IUniform> = shared;

// ---------------------------------------------------------------- shader

const OCT = /* glsl */ `
vec2 atOct(vec3 d) {
  d /= abs(d.x) + abs(d.y) + abs(d.z);
  vec2 e = d.y >= 0.0 ? d.xz : (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0);
  return e * 0.5 + 0.5;
}`;

export const ROOM_GLSL = /* glsl */ `
#define AT_LAMPS ${LAMP_SLOTS}
varying vec3 atWorld;
uniform sampler2D atRoomMap;
uniform highp sampler2D atRooms;
uniform highp sampler3D atProbes;
uniform sampler2D atRefl;
uniform vec4 atLampPos[AT_LAMPS];
uniform vec4 atLampCol[AT_LAMPS];
uniform int atLampN;
uniform vec3 atSky;
uniform vec3 atGround;
uniform vec3 atGlow;
uniform float atTime;
#ifdef AT_SURFACE
uniform sampler2D atLight;
uniform vec4 atRect;
uniform int atRoomId;
#endif
${OCT}
float atLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
int atRoom(vec3 p) {
  vec2 c = clamp(p.xz, -4.99, 4.99);
  return int(texelFetch(atRoomMap, ivec2((c.x + 5.0) * 10.0, (c.y + 5.0) * 10.0 + (p.y > ${(LEVEL_H - 0.13).toFixed(2)} ? 100.0 : 0.0)), 0).r * 255.0 + 0.5);
}
vec4 atInfo(int room, int row) { return texelFetch(atRooms, ivec2(room, row), 0); }
mat4x3 atProbe(vec3 p, int room) {
  vec4 lo = atInfo(room, 0);
  vec3 hi = atInfo(room, 1).xyz, n = atInfo(room, 2).xyz;
  vec3 c = clamp((p - lo.xyz) / (hi - lo.xyz), 0.0, 1.0) * (n - 1.0) + 0.5;
  vec3 q = vec3(c.xy, c.z + lo.w) / vec3(${NX}.0, ${NY * 4}.0, ${DEPTH}.0);
  return mat4x3(texture(atProbes, q).rgb, texture(atProbes, q + vec3(0.0, 0.25, 0.0)).rgb, texture(atProbes, q + vec3(0.0, 0.5, 0.0)).rgb, texture(atProbes, q + vec3(0.0, 0.75, 0.0)).rgb);
}
/** Light arriving at a surface facing n. Shaped so a surface turned from a bright window dims gently instead of going black. */
vec3 atGather(mat4x3 s, vec3 n) {
  vec3 len = sqrt(s[1] * s[1] + s[2] * s[2] + s[3] * s[3]) + 1e-6;
  vec3 k = min(len * 0.5 / max(s[0], vec3(1e-5)), 0.95);
  vec3 q = saturate(0.5 + 0.5 * (s[1] * n.x + s[2] * n.y + s[3] * n.z) / len);
  vec3 p = 1.0 + 2.0 * k, low = (1.0 - k) / (1.0 + k);
  return s[0] * (low + (1.0 - low) * (p + 1.0) * pow(q, p));
}
vec3 atReflLevel(int room, vec2 o, int l) {
  float s = ${RS}.0 / float(1 << l);
  vec2 at = vec2(${RS}.0 * (2.0 - 2.0 / float(1 << l)) + 4.0 * float(l) + 2.0, float(room) * ${RS + 4}.0 + 2.0);
  return texture(atRefl, (at + o * s) / vec2(${REFL.x}.0, ${REFL.y}.0)).rgb;
}
/** What a shiny surface at p sees in direction r, given how rough it is. */
vec3 atMirror(int room, vec3 p, vec3 r, float rough) {
  vec3 lo = atInfo(room, 3).xyz, hi = atInfo(room, 4).xyz;
  vec3 q = clamp(p, lo + 0.01, hi - 0.01);
  vec3 inv = 1.0 / (abs(r) + 1e-5) * mix(vec3(-1.0), vec3(1.0), step(0.0, r));
  vec3 t = max((hi - q) * inv, (lo - q) * inv);
  vec2 o = atOct(normalize(q + r * min(min(t.x, t.y), t.z) - atInfo(room, 5).xyz));
  float l = clamp(rough, 0.0, 1.0) * 4.0;
  int a = int(l);
  return mix(atReflLevel(room, o, a), atReflLevel(room, o, min(a + 1, 4)), fract(l));
}
/** How a lamp spreads its light: 0 opal globe, 1 open drum shade, 2 solid dome. */
float atShade(float down, float kind) {
  if (kind < 0.5) return 1.0;
  if (kind < 1.5) return 0.32 + 1.1 * smoothstep(0.44, 0.7, abs(down));
  return 0.03 + 1.7 * smoothstep(0.34, 0.66, down);
}`;

const INDIRECT = /* glsl */ `
{
  vec3 wN = normalize((vec4(geometryNormal, 0.0) * viewMatrix).xyz);
  vec3 wG = normalize((vec4(nonPerturbedNormal, 0.0) * viewMatrix).xyz);
  vec3 wV = normalize((vec4(geometryViewDir, 0.0) * viewMatrix).xyz);
  vec3 wR = reflect(-wV, wN);
#ifdef AT_OUTDOOR
  vec3 E = mix(atGround, atSky, wN.y * 0.5 + 0.5);
  float open = 1.0;
  #ifdef USE_COLOR
    open = vColor.g;
  #endif
  iblIrradiance += PI * E * open;
  radiance += mix(atGround, atSky, smoothstep(-0.15, 0.25, wR.y)) * open;
#else
  #ifdef AT_SURFACE
    int room = atRoomId;
    vec4 lt = texture2D(atLight, vMapUv * atRect.zw + atRect.xy);
    vec3 E = lt.rgb;
    float open = lt.a;
    #ifdef USE_NORMALMAP
      mat4x3 air = atProbe(atWorld, room);
      E *= clamp(atLum(atGather(air, wN)) / max(atLum(atGather(air, wG)), 1e-4), 0.35, 1.9);
    #endif
  #else
    int room = atRoom(atWorld + wG * 0.07);
    vec3 E = atGather(atProbe(atWorld, room), wN);
    float open = 1.0;
    #ifdef USE_COLOR
      open = vColor.g;
    #endif
  #endif
  iblIrradiance += PI * E;
  // the picture was taken mid-room: dim it where less light arrives
  float here = atLum(E) / max(atLum(atReflLevel(room, atOct(wN), 4)), 1e-4);
  float see = clamp(mix(1.0, here, smoothstep(0.05, 0.6, material.roughness)), 0.12, 1.5);
  see *= computeSpecularOcclusion(saturate(dot(wN, wV)), open, material.roughness);
  float over = saturate(1.0 + 1.4 * dot(wR, wG));
  radiance += atMirror(room, atWorld, wR, material.roughness) * see * over * over;
  #ifdef USE_CLEARCOAT
    clearcoatRadiance += atMirror(room, atWorld, reflect(-wV, normalize((vec4(geometryClearcoatNormal, 0.0) * viewMatrix).xyz)), material.clearcoatRoughness) * open;
  #endif
  // lamps in this room; a lampshade is a soft, broad light, so highlights stay wide
  float keep = material.roughness;
  material.roughness = max(keep, 0.42);
  for (int i = 0; i < AT_LAMPS; i++) {
    if (i >= atLampN) break;
    vec4 lp = atLampPos[i];
    if (int(lp.w) != room) continue;
    vec3 v = lp.xyz - atWorld;
    float d2 = dot(v, v);
    vec3 l = v / sqrt(d2);
    float fall = pow2(saturate(1.0 - pow4(sqrt(d2) / 7.0))) / (d2 + 0.03);
    directLight.color = atLampCol[i].rgb * atShade(l.y, atLampCol[i].w) * fall * open;
    directLight.direction = normalize((viewMatrix * vec4(l, 0.0)).xyz);
    directLight.visible = true;
    RE_Direct(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
  material.roughness = keep;
#endif
}`;

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };

export interface LitOptions {
  /** Name of the variation, so materials with the same shader share it. */
  key?: string;
  outdoor?: boolean;
  defines?: Record<string, string | number>;
  uniforms?: Record<string, THREE.IUniform>;
  /** Extra shader edits. */
  edit?: (s: Shader) => void;
}

/**
 * With edges smoothed, a pixel on the rim of a thin triangle reads its values from just outside it, where the
 * shading of a tight fold runs past black or white and leaves specks. `centroid` keeps the reading inside.
 */
const inside = (part: 'color_pars_vertex' | 'color_pars_fragment') => THREE.ShaderChunk[part].replace('varying', 'centroid varying');

/** Light a material with the room it is in. */
export function lit<T extends THREE.MeshStandardMaterial>(m: T, o: LitOptions = {}): T {
  if (o.outdoor) m.defines = { ...m.defines, AT_OUTDOOR: '' };
  if (o.defines) m.defines = { ...m.defines, ...o.defines };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, o.uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 atWorld;')
      .replace('#include <color_pars_vertex>', inside('color_pars_vertex'))
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 atW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          atW = instanceMatrix * atW;
        #endif
        atWorld = (modelMatrix * atW).xyz;`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <color_pars_fragment>', inside('color_pars_fragment'))
      .replace('#include <normal_pars_fragment>', `#include <normal_pars_fragment>\n${ROOM_GLSL}`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${INDIRECT}`);
    o.edit?.(s as Shader);
  };
  m.customProgramCacheKey = () => `lit-${o.key ?? ''}`;
  return m;
}

/** Placement of a surface's own light within the atlas, for the `atRect` uniform; null for trim. */
export function lightRect(id: string): THREE.Vector4 | null {
  const r = meta.surfaces[id];
  const [AW, AH] = meta.size;
  // canvas rows run downwards, texture rows upwards; the atlas is drawn the same way up as the canvases
  return r ? new THREE.Vector4(r[0] / AW, 1 - (r[1] + r[3]) / AH, r[2] / AW, r[3] / AH) : null;
}

// ---------------------------------------------------------------- colours of the rooms

/** Linear average colour of each room's floor, walls and ceiling, against the greys the light was traced with. */
const BAKED = { floor: 0.42, walls: 0.72, ceiling: 0.82 } as const;
let tints: { floor: THREE.Color; walls: THREE.Color; ceiling: THREE.Color }[] = [];
let stale = true;

/** Tell the light what colour a surface has become (linear average). */
export function setSurfaceColour(id: string, c: THREE.Color) {
  const cut = id.lastIndexOf('-');
  const part = id.slice(cut + 1) as keyof typeof BAKED;
  const i = INDEX.get(id.slice(0, cut));
  if (i === undefined || !(part in BAKED)) return;
  // very dark paint still leaves a little light to see by
  const soft = (v: number) => Math.min(1.25, 0.14 + 0.86 * (v / BAKED[part]));
  tints[i][part].setRGB(soft(c.r), soft(c.g), soft(c.b));
  stale = true;
  requestReflection(i, 900);
}

// ---------------------------------------------------------------- lamps

export interface Lamp {
  position: THREE.Vector3;
  /** 0 opal globe, 1 open drum shade, 2 solid dome. */
  spread: number;
  power: number;
  room: number;
}
let lamps: Lamp[] = [];
let lampKey = '';
const GLOW = new THREE.Color(1, 0.78, 0.52);
let roomArea: number[] = [];

export function setLamps(list: Lamp[]) {
  const key = list.map((l) => `${l.room},${l.position.x.toFixed(1)},${l.position.z.toFixed(1)},${l.power}`).join('|');
  if (key !== lampKey) {
    lampKey = key;
    stale = true;
  }
  lamps = list;
}

// ---------------------------------------------------------------- recombining the traced light

let probes: Float32Array | null = null;
let roomMean: { sky: number; bounce: number; sun: [number, number, number] }[] = [];
let quads: THREE.Mesh | null = null;
const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const stage = new THREE.Scene();

/** The traced light of the current plan, once it has loaded. */
export function setBake(bin: ArrayBuffer, a: THREE.Texture, b: THREE.Texture) {
  const half = new Uint16Array(bin);
  probes = new Float32Array(half.length);
  for (let i = 0; i < half.length; i++) probes[i] = THREE.DataUtils.fromHalfFloat(half[i]);
  roomMean = [];
  const [AW, AH] = meta.size;
  if (quads) {
    stage.remove(quads);
    quads.geometry.dispose();
    const old = quads.material as THREE.ShaderMaterial;
    old.uniforms.a.value.dispose();
    old.uniforms.b.value.dispose();
    old.dispose();
  }
  lightRT.setSize(AW, AH);
  for (const r of ROOMS) {
    const g = meta.rooms[r.id];
    const n = g.n[0] * g.n[1] * g.n[2];
    const m = [0, 0, 0, 0, 0];
    for (let p = 0; p < n; p++) for (let k = 0; k < 5; k++) m[k] += probes[(g.o + p) * 20 + k * 4] / n;
    roomMean.push({ sky: m[0], bounce: m[1], sun: [m[2], m[3], m[4]] });
  }
  const pos: number[] = [];
  const uv: number[] = [];
  const box: number[] = [];
  const info: number[] = [];
  for (const [id, r] of Object.entries(meta.surfaces)) {
    const [x, y, w, h, f, wl, c] = r;
    const room = roomIndex(id.slice(0, id.lastIndexOf('-')));
    const p = [x - 1, y - 1, x + w + 1, y + h + 1];
    for (const [i, j] of [[0, 1], [2, 1], [2, 3], [0, 1], [2, 3], [0, 3]]) {
      pos.push((p[i] / AW) * 2 - 1, 1 - (p[j] / AH) * 2, 0);
      uv.push(p[i] / AW, 1 - p[j] / AH);
      box.push(x / AW, 1 - (y + h) / AH, (x + w) / AW, 1 - y / AH);
      info.push(room, f, wl, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('box', new THREE.Float32BufferAttribute(box, 4));
  geo.setAttribute('info', new THREE.Float32BufferAttribute(info, 4));
  const mat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      a: { value: a },
      b: { value: b },
      sky: { value: new THREE.Color() },
      sun: { value: new THREE.Color() },
      hour: { value: new THREE.Vector3() },
      tint: { value: Array.from({ length: N * 3 }, () => new THREE.Color(1, 1, 1)) },
      gain: { value: Array.from({ length: N }, () => new THREE.Color(1, 1, 1)) },
      glow: { value: Array.from({ length: N }, () => new THREE.Color(0, 0, 0)) },
    },
    vertexShader: /* glsl */ `
      in vec4 box; in vec4 info;
      out vec2 p; flat out vec4 lim; flat out vec4 what;
      void main() { p = uv; lim = box; what = info; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform sampler2D a, b;
      uniform vec3 sky, sun, hour;
      uniform vec3 tint[${N * 3}];
      uniform vec3 gain[${N}];
      uniform vec3 glow[${N}];
      in vec2 p; flat in vec4 lim; flat in vec4 what;
      out vec4 frag;
      const vec2 px = vec2(${(1 / AW).toExponential(6)}, ${(1 / AH).toExponential(6)});
      void main() {
        // a small blur evens out the 8-bit steps the light was stored in, but stops at a real edge: the next wall may be far brighter
        vec3 A0 = texture(a, clamp(p, lim.xy + px * 0.5, lim.zw - px * 0.5)).rgb, B0 = texture(b, clamp(p, lim.xy + px * 0.5, lim.zw - px * 0.5)).rgb;
        vec3 A = vec3(0.0), B = vec3(0.0); float w = 0.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 q = clamp(p + vec2(i, j) * px, lim.xy + px * 0.5, lim.zw - px * 0.5);
          vec3 A1 = texture(a, q).rgb, B1 = texture(b, q).rgb, d = max(abs(A1 - A0), abs(B1 - B0));
          float k = (i == 0 ? 2.0 : 1.0) * (j == 0 ? 2.0 : 1.0) * (1.0 - smoothstep(0.012, 0.03, max(d.x, max(d.y, d.z))));
          A += A1 * k; B += B1 * k; w += k;
        }
        A /= w; B /= w;
        int r = int(what.x + 0.5);
        vec3 hue = tint[r * 3] * what.y + tint[r * 3 + 1] * what.z + tint[r * 3 + 2] * what.w;
        vec2 s = pow(A.rg, vec2(${meta.power.toFixed(2)})) * vec2(${meta.scale.sky.toFixed(6)}, ${meta.scale.bounce.toFixed(6)});
        float n = dot(pow(B, vec3(${meta.power.toFixed(2)})), hour) * ${meta.scale.sun.toFixed(6)};
        vec3 e = (sky * (s.x + s.y * hue) + sun * n * hue) * gain[r] + glow[r] * hue * A.b;
        frag = vec4(e, A.b);
      }`,
  });
  quads = new THREE.Mesh(geo, mat);
  quads.frustumCulled = false;
  stage.add(quads);
  stale = true;
}

const skyL = new THREE.Color();
const sunL = new THREE.Color();
const hour = new THREE.Vector3();
let last = '';
/** Overall brightness wanted for a typical room, before tone mapping. */
const WANT = 0.52;
/** How far the eye gets used to the colour of daylight: white paint looks white, yet a sunny room stays a little warm. */
const ADAPT = 0.8;
const CHANNELS = ['r', 'g', 'b'] as const;

function relight(gl: THREE.WebGLRenderer, day: Daylight, t: number) {
  if (!quads || !probes) return;
  skyL.copy(day.skyLight);
  sunL.copy(day.sunColor).multiplyScalar(day.sunIntensity / Math.PI);
  const x = Math.min(1, Math.max(0, t)) * 2;
  hour.set(Math.max(0, 1 - x), 1 - Math.abs(x - 1), Math.max(0, x - 1));
  const lum = (c: THREE.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  const u = (quads.material as THREE.ShaderMaterial).uniforms;
  u.sky.value.copy(skyL);
  u.sun.value.copy(sunL);
  u.hour.value.copy(hour);
  const all = new THREE.Color();
  const cast = new THREE.Color();
  let base = 0;
  ROOMS.forEach((room, r) => {
    const g = meta.rooms[room.id];
    const m = roomMean[r];
    // the eye adapts: small, dim rooms are lifted most of the way to a comfortable level
    const sunlit = m.sun[0] * hour.x + m.sun[1] * hour.y + m.sun[2] * hour.z;
    const level = lum(skyL) * (m.sky + m.bounce) + lum(sunL) * sunlit;
    const bright = THREE.MathUtils.clamp(Math.pow((WANT * day.level) / Math.max(level, 1e-5), 0.8), 0.7, 14);
    const q = tints[r];
    // it adapts to the colour of the light too, judged by what falls on the walls and ceiling. They count as grey here,
    // so a painted room still takes on its colour, and lamplight is left as warm as it is
    cast.setRGB(0, 0, 0);
    for (const [part, share] of [['walls', 0.6], ['ceiling', 0.4]] as const) {
      const [, , , , f, w, c, sky, bounce, ...sun] = meta.surfaces[`${room.id}-${part}`];
      const grey = lum(q.walls) * w + lum(q.ceiling) * c;
      const n = sun[0] * hour.x + sun[1] * hour.y + sun[2] * hour.z;
      for (const k of CHANNELS) cast[k] += share * (skyL[k] * sky + (skyL[k] * bounce + sunL[k] * n) * (q.floor[k] * f + grey));
    }
    const mean = Math.max(lum(cast), 1e-5);
    const gain: THREE.Color = u.gain.value[r];
    for (const k of CHANNELS) gain[k] = Math.pow(mean / Math.max(cast[k], 1e-5), ADAPT * (1 - day.lamps));
    gain.multiplyScalar((bright * mean) / Math.max(lum(cast.multiply(gain)), 1e-5));
    u.tint.value[r * 3].copy(q.floor);
    u.tint.value[r * 3 + 1].copy(q.walls);
    u.tint.value[r * 3 + 2].copy(q.ceiling);
    all.setRGB(0, 0, 0).add(q.floor).multiplyScalar(0.35);
    all.r += q.walls.r * 0.45 + q.ceiling.r * 0.2;
    all.g += q.walls.g * 0.45 + q.ceiling.g * 0.2;
    all.b += q.walls.b * 0.45 + q.ceiling.b * 0.2;
    // light from the room's lamps after it has bounced around
    let power = 0;
    for (const l of lamps) if (l.room === r) power += l.power;
    const amb = (day.lamps * power * 2.6) / roomArea[r];
    u.glow.value[r].copy(GLOW).multiplyScalar(amb);
    const [nx, ny, nz] = g.n;
    for (let z = 0; z < nz; z++)
      for (let y = 0; y < ny; y++)
        for (let xx = 0; xx < nx; xx++) {
          const p = (g.o + (z * ny + y) * nx + xx) * 20;
          for (let k = 0; k < 4; k++) {
            const sd = probes![p + k];
            const sb = probes![p + 4 + k];
            const sn = probes![p + 8 + k] * hour.x + probes![p + 12 + k] * hour.y + probes![p + 16 + k] * hour.z;
            const o = (((base + z) * NY * 4 + k * NY + y) * NX + xx) * 4;
            const lamp = k ? 0 : amb;
            probeData[o] = THREE.DataUtils.toHalfFloat((skyL.r * (sd + sb * all.r) + sunL.r * sn * all.r) * gain.r + lamp * GLOW.r * all.r);
            probeData[o + 1] = THREE.DataUtils.toHalfFloat((skyL.g * (sd + sb * all.g) + sunL.g * sn * all.g) * gain.g + lamp * GLOW.g * all.g);
            probeData[o + 2] = THREE.DataUtils.toHalfFloat((skyL.b * (sd + sb * all.b) + sunL.b * sn * all.b) * gain.b + lamp * GLOW.b * all.b);
          }
        }
    base += nz;
  });
  probeTex.needsUpdate = true;
  shared.atSky.value.copy(skyL).multiplyScalar(day.outdoor);
  shared.atGround.value.copy(shared.atSky.value).multiplyScalar(0.3).add(new THREE.Color(sunL.r * 0.1, sunL.g * 0.12, sunL.b * 0.06));
  const keep = gl.getRenderTarget();
  gl.setRenderTarget(lightRT);
  gl.render(stage, flat);
  gl.setRenderTarget(keep);
}

const byDistance = (eye: THREE.Vector3, here: number) => (a: Lamp, b: Lamp) =>
  a.position.distanceToSquared(eye) + (a.room === here ? 0 : 400) - b.position.distanceToSquared(eye) - (b.room === here ? 0 : 400);

// ---------------------------------------------------------------- reflections

const cube = new THREE.WebGLCubeRenderTarget(RS, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
const eye = new THREE.CubeCamera(0.12, 140, cube);
let eyeSet = false;
const due = new Map<number, number>();
let taking: { room: number; face: number } | null = null;

/** Things that should not appear in a room's reflection (and must be put back). */
export const hideInReflection = new Set<() => () => void>();

function requestReflection(room: number, wait: number) {
  due.set(room, Math.min(due.get(room) ?? Infinity, performance.now() + wait));
}
export function refreshReflections(wait = 400) {
  for (let i = 0; i < ROOMS.length; i++) requestReflection(i, wait);
}
/** How many rooms (or whether one room) still wait for their reflection. */
export const reflectionsPending = (id?: string) =>
  id ? Number(due.has(roomIndex(id)) || taking?.room === roomIndex(id)) : due.size + (taking ? 1 : 0);

const blur = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  depthTest: false,
  depthWrite: false,
  uniforms: { env: { value: cube.texture }, rough: { value: 0 }, size: { value: RS } },
  vertexShader: `out vec2 q; uniform float size; void main() { q = uv * (size + 4.0) - 2.0; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform samplerCube env; uniform float rough, size;
    in vec2 q; out vec4 frag;
    vec3 look(vec2 px) {
      vec2 e = px / size * 2.0 - 1.0;
      // the border continues across the fold of the map
      if (abs(e.x) > 1.0) e = vec2(sign(e.x) * (2.0 - abs(e.x)), -e.y);
      if (abs(e.y) > 1.0) e = vec2(-e.x, sign(e.y) * (2.0 - abs(e.y)));
      vec3 d = vec3(e.x, 1.0 - abs(e.x) - abs(e.y), e.y);
      if (d.y < 0.0) d.xz = (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0);
      return normalize(d);
    }
    void main() {
      vec3 n = look(q);
      if (rough < 0.02) { frag = vec4(min(textureLod(env, n, 0.0).rgb, vec3(30.0)), 1.0); return; }
      vec3 up = abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
      vec3 tx = normalize(cross(up, n)), ty = cross(n, tx);
      float a = rough * rough, a2 = a * a, w = 0.0; vec3 c = vec3(0.0);
      const int S = 48;
      for (int i = 0; i < S; i++) {
        float u = (float(i) + 0.5) / float(S), v = fract(float(i) * 0.61803399);
        float ct = sqrt((1.0 - u) / (1.0 + (a2 - 1.0) * u)), st = sqrt(1.0 - ct * ct), ph = 6.2831853 * v;
        vec3 h = tx * (st * cos(ph)) + ty * (st * sin(ph)) + n * ct;
        vec3 l = reflect(-n, h);
        float nl = dot(n, l);
        if (nl <= 0.0) continue;
        float d = a2 / (3.14159265 * pow(ct * ct * (a2 - 1.0) + 1.0, 2.0));
        float lod = 0.5 * log2(4.0 / (float(S) * d) * (6.0 * ${RS}.0 * ${RS}.0) / 12.5663706) + 1.0;
        c += min(textureLod(env, l, max(lod, 0.0)).rgb, vec3(16.0)) * nl; w += nl;
      }
      frag = vec4(c / max(w, 1e-4), 1.0);
    }`,
});
const blurStage = new THREE.Scene();
const blurQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur);
blurQuad.frustumCulled = false;
blurStage.add(blurQuad);

function stepReflections(gl: THREE.WebGLRenderer, scene: THREE.Scene, here: number, faces: number) {
  if (!eyeSet) {
    eyeSet = true;
    eye.coordinateSystem = gl.coordinateSystem;
    eye.updateCoordinateSystem();
  }
  if (!taking) {
    const now = performance.now();
    let best = -1;
    for (const [r, when] of due) if (when <= now && (best < 0 || r === here)) best = r;
    if (best < 0) return;
    due.delete(best);
    taking = { room: best, face: 0 };
    eye.position.copy(EYES[best]);
    eye.updateMatrixWorld(true);
  }
  const keep = gl.getRenderTarget();
  // the picture leaves furniture out, so the sun's shadows must not be redrawn while it is taken
  const redraw = gl.shadowMap.needsUpdate;
  gl.shadowMap.needsUpdate = false;
  const back = [...hideInReflection].map((f) => f());
  for (let i = 0; i < faces && taking.face < 6; i++, taking.face++) {
    cube.texture.generateMipmaps = taking.face === 5;
    gl.setRenderTarget(cube, taking.face);
    gl.render(scene, eye.children[taking.face] as THREE.Camera);
  }
  for (const f of back) f();
  gl.shadowMap.needsUpdate = redraw;
  if (taking.face >= 6) {
    let x = 0;
    for (let l = 0; l < 5; l++) {
      const s = RS >> l;
      blur.uniforms.rough.value = l / 4;
      blur.uniforms.size.value = s;
      reflRT.viewport.set(x, taking.room * (RS + 4), s + 4, s + 4);
      reflRT.scissor.copy(reflRT.viewport);
      reflRT.scissorTest = true;
      gl.setRenderTarget(reflRT);
      const clear = gl.autoClear;
      gl.autoClear = false;
      gl.render(blurStage, flat);
      gl.autoClear = clear;
      x += s + 4;
    }
    taking = null;
  }
  gl.setRenderTarget(keep);
}

// ---------------------------------------------------------------- every frame

let frames = 0;

/** Bring all light up to date. Cheap when nothing has changed. */
export function updateRoomLight(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Vector3, day: Daylight, t: number) {
  const key = t.toFixed(3);
  if (stale || key !== last) {
    const moved = key !== last;
    stale = false;
    last = key;
    relight(gl, day, t);
    if (moved) refreshReflections(250);
  }
  const here = roomIndex(roomAt(camera.x, camera.z, camera.y > LEVEL_H ? 1 : 0)?.id ?? 'hall');
  const near = day.lamps > 0.002 ? [...lamps].sort(byDistance(camera, here)).slice(0, LAMP_SLOTS) : [];
  shared.atLampN.value = near.length;
  near.forEach((l, i) => {
    shared.atLampPos.value[i].set(l.position.x, l.position.y, l.position.z, l.room);
    const k = l.power * day.lamps * 0.62;
    shared.atLampCol.value[i].set(GLOW.r * k, GLOW.g * k, GLOW.b * k, l.spread);
  });
  shared.atGlow.value.copy(GLOW).multiplyScalar(0.08 + day.lamps * 0.95);
  shared.atTime.value = (performance.now() / 1000) % 1000;
  // the first pictures wait until the sun's shadows exist
  if (probes && ++frames > 2) stepReflections(gl, scene, here, LITE ? 1 : 2);
}

