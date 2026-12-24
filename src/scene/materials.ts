/**
 * What furniture is made of. Every material is lit by the room it stands in
 * (lib/roomlight) and, where a photograph exists, textured at real size:
 * the models carry their UVs in metres, with timber grain along each part.
 */
import * as THREE from 'three';
import { photo, reliefStrength } from '../lib/assets';
import { lit, ROOM_GLSL, roomUniforms, type LitOptions } from '../lib/roomlight';
import { shade } from '../lib/textures';

const cache = new Map<string, THREE.Material>();
/** One shared material per name, lit by its room. */
export function mat<T extends THREE.Material>(key: string, make: () => T): T {
  let m = cache.get(key) as T | undefined;
  if (!m) {
    m = make();
    if (m instanceof THREE.MeshStandardMaterial && !m.userData.lit) lit(m);
    cache.set(key, m);
  }
  return m;
}

type Params = THREE.MeshStandardMaterialParameters;
function made(p: Params, o: LitOptions = {}) {
  const m = lit(new THREE.MeshStandardMaterial(p), o);
  m.userData.lit = true;
  return m;
}

/** A photographic tile stores twice-as-bright as 0.5, so a tint is doubled. */
const dyed = (hex: string) => new THREE.Color(hex).multiplyScalar(2);

/** Colour, relief and sheen from photographs. `w`, `h`: metres the colour map covers. */
function textured(name: string, color: string, size: [number, number], relief: [number, number], strength: number, p: Params, sheen = 0.25, key = ''): THREE.MeshStandardMaterial {
  const map = photo(name, ...size);
  const normalMap = photo(`${name}-n`, ...relief);
  if (!map || !normalMap) return made({ color, ...p });
  const steep = reliefStrength(name, strength);
  return made(
    { map, normalMap, normalScale: new THREE.Vector2(steep, steep), color: dyed(color), ...p },
    {
      key: `tex${sheen}${key}`,
      defines: { USE_PACKED_NORMALMAP: '' },
      edit: (s) => {
        s.fragmentShader = s.fragmentShader
          .replace('#include <map_fragment>', `#include <map_fragment>\nfloat raised = texture2D(normalMap, vNormalMapUv).b - 0.5;\ndiffuseColor.rgb *= 1.0 + raised * 0.7;`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - raised * ${sheen.toFixed(2)}, 0.05, 1.0);`);
        if (key === 'sheer')
          // cloth hung in a window also glows with the light behind it
          s.fragmentShader = s.fragmentShader.replace('iblIrradiance += PI * E;\n  // the picture', 'E = mix(E, atGather(atProbe(atWorld, room), -wN), 0.5) * 1.12;\n  iblIrradiance += PI * E;\n  // the picture');
      },
    },
  );
}

// `ao`: the geometry carries soft contact shading in its vertex colours
export const wood = (color: string, ao = false) =>
  mat(`wood${color}${ao}`, () => textured('wood', color, [0.5, 1], [0.5, 1], 0.7, { roughness: 0.52, vertexColors: ao }, 0.35));
export const fabric = (color: string, side: THREE.Side = THREE.FrontSide, ao = false, sheer = false) =>
  mat(`linen${color}${side}${ao}${sheer}`, () => textured('linen', color, [0.96, 0.96], [0.16, 0.16], 0.9, { roughness: 0.94, side, vertexColors: ao }, 0.05, sheer ? 'sheer' : ''));
export const paint = (color: string, rough = 0.42, ao = false) => mat(`paint${color}${rough}${ao}`, () => made({ color, roughness: rough, vertexColors: ao }));
export const ceramic = (color: string, rough = 0.12, ao = false) => mat(`cer${color}${rough}${ao}`, () => made({ color, roughness: rough, vertexColors: ao }));
export const porcelain = () => ceramic('#f7f6f2', 0.1);

const METALS: Record<string, [string, number, number]> = {
  brass: ['#c3a779', 0.27, 1],
  chrome: ['#e6e9eb', 0.07, 1],
  steel: ['#c3c6c8', 0.3, 1],
  iron: ['#2a2928', 0.5, 0.55],
};
export const metal = (kind: string, ao = false) =>
  mat(`${kind}${ao}`, () => {
    const [color, roughness, metalness] = METALS[kind] ?? METALS.steel;
    return kind === 'steel'
      ? textured('metal', color, [0.6, 0.6], [0.3, 0.3], 0.35, { roughness, metalness, vertexColors: ao }, 0.15)
      : made({ color, roughness, metalness, vertexColors: ao });
  });
export const brass = () => metal('brass');
export const chrome = () => metal('chrome');
export const steel = () => metal('steel');
export const black = (ao = false) => mat(`black${ao}`, () => made({ color: '#1f1e1c', roughness: 0.42, metalness: 0.2, vertexColors: ao }));
export const darkGlass = (rough = 0.06, ao = false) => mat(`darkglass${rough}${ao}`, () => made({ color: '#0d0e0f', roughness: rough, vertexColors: ao }));
export const soil = () => mat('soil', () => made({ color: '#33281f', roughness: 1 }));
export const paper = () => mat('mat', () => made({ color: '#f3efe7', roughness: 0.95 }));
export const mirrorMat = () => mat('mirror', () => made({ color: '#e9eef0', metalness: 1, roughness: 0.02 }));
export const glow = () => mat('glow', () => made({ color: '#2a1a10', emissive: new THREE.Color('#ff7a2c'), emissiveIntensity: 1.5, roughness: 1 }));

const NOISE = /* glsl */ `
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise3(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return noise3(p) * 0.55 + noise3(p * 2.1) * 0.29 + noise3(p * 4.3) * 0.16; }`;

/** Charred logs dusted with ash, glowing underneath and in a few cracks. */
const embers = () =>
  mat('ember', () =>
    made(
      { color: '#1b1613', roughness: 0.95 },
      {
        key: 'ember',
        edit: (s) =>
          void (s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}`).replace(
            '#include <emissivemap_fragment>',
            `float up = normalize((vec4(normal, 0.0) * viewMatrix).xyz).y;
            float ember = smoothstep(0.4, 0.66, fbm(atWorld * vec3(13.0, 17.0, 13.0)));
            float crack = smoothstep(0.92, 1.0, 1.0 - abs(fbm(atWorld * vec3(46.0, 70.0, 46.0)) * 2.0 - 1.0));
            float breath = 0.75 + 0.25 * sin(atTime * 1.3 + fbm(atWorld * 7.0) * 12.0);
            float hot = (crack * (0.15 + ember) + smoothstep(0.2, -0.75, up) * (0.3 + 0.7 * ember)) * breath;
            totalEmissiveRadiance += mix(vec3(0.95, 0.07, 0.006), vec3(1.0, 0.36, 0.06), saturate(hot)) * hot * 1.7;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.27, 0.26, 0.25), smoothstep(0.5, 0.78, fbm(atWorld * 40.0)) * 0.6 * smoothstep(-0.1, 0.7, up));`,
          )),
      },
    ),
  );

/** Low flames, drawn on a few crossed sheets. */
export const flames = () =>
  mat(
    'flames',
    () =>
      new THREE.ShaderMaterial({
        uniforms: { atTime: roomUniforms.atTime },
        vertexShader: `varying vec2 q; varying float seed; void main() { q = uv; seed = position.z * 40.0 + position.x * 0.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `uniform float atTime; varying vec2 q; varying float seed; ${NOISE}
          void main() {
            vec2 p = vec2(q.x * 2.0 - 1.0, q.y);
            float t = atTime * 1.35;
            p.x += (fbm(vec3(p.x * 2.0, p.y * 2.2 - t, seed)) - 0.5) * 0.75 * p.y;
            float tongues = fbm(vec3(p.x * 3.4, p.y * 1.5 - t * 1.25, seed + t * 0.22));
            float height = (0.35 + 0.95 * tongues) * (1.0 - p.x * p.x * 1.05);
            float body = smoothstep(height, height * 0.25, p.y) * smoothstep(0.0, 0.08, p.y) * smoothstep(1.0, 0.7, abs(p.x));
            vec3 c = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.62, 0.2), smoothstep(0.25, 0.95, body));
            gl_FragColor = vec4(c * body * body * 1.35, 0.0);
          }`,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
      }),
  );

/**
 * The shade a piece throws on the floor beneath it, from a sheet traced for
 * each model. It leans away from wherever most light comes from.
 */
export const contactShade = (sheet: THREE.Texture, raised: boolean) =>
  mat(
    `contact${raised}`,
    () =>
      new THREE.ShaderMaterial({
        uniforms: { ...roomUniforms, sheet: { value: sheet } },
        defines: raised ? { RAISED: '', RIM: '0.04' } : { RIM: '0.14' },
        vertexShader: /* glsl */ `
          attribute vec4 cell; attribute vec2 perMetre;
          varying vec2 q; varying vec4 lim; varying vec2 scale; varying vec3 atWorld; varying vec4 axes;
          void main() {
            q = uv; lim = cell; scale = perMetre;
            vec4 w = modelMatrix * vec4(position, 1.0);
            atWorld = w.xyz;
            axes = vec4(normalize(modelMatrix[0].xz), normalize(modelMatrix[2].xz));
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          #define saturate(a) clamp(a, 0.0, 1.0)
          uniform sampler2D sheet;
          varying vec2 q; varying vec4 lim; varying vec2 scale; varying vec4 axes;
          ${ROOM_GLSL}
          float at(vec2 p) { return texture2D(sheet, clamp(p, lim.xy, lim.zw)).r; }
          void main() {
            float s = at(q);
            #ifndef RAISED
              mat4x3 air = atProbe(atWorld, atRoom(atWorld + vec3(0.0, 0.05, 0.0)));
              vec2 lean = vec2(atLum(air[1]), atLum(air[3])) / max(atLum(air[0]), 1e-4);
              vec2 dir = vec2(dot(lean, axes.xy), dot(lean, axes.zw)) * scale * 0.5;
              float far = 0.0, w = 0.0;
              for (int i = 1; i <= 7; i++) {
                float t = (float(i) - 0.5 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) / 7.0, k = 1.15 - t;
                far += at(q + dir * t) * k; w += k;
              }
              s = max(s, mix(s, far / w, 0.75));
            #else
              // on a table only the darkest part, right under the piece: anything wider would hang in the air past the edge
              s = smoothstep(0.3, 1.0, s) * 0.85;
            #endif
            vec2 rim = min(q - lim.xy, lim.zw - q) / abs(scale);
            s *= smoothstep(0.0, RIM, min(rim.x, rim.y));
            gl_FragColor = vec4(vec3(0.018, 0.012, 0.008), saturate(s * 0.92));
          }`,
        transparent: true,
        depthWrite: false,
      }),
  );

/** Worktop stone, mapped by where it stands so veins run on from one unit to the next. */
export const stone = (ao = false) =>
  mat(`quartz${ao}`, () => {
    const map = photo('quartz');
    if (!map) return made({ color: '#efece6', roughness: 0.2, vertexColors: ao });
    return made(
      { map, color: dyed('#f1eee8'), roughness: 0.2, vertexColors: ao },
      {
        key: 'worktop',
        edit: (s) => {
          s.fragmentShader = s.fragmentShader.replace(
            '#include <map_fragment>',
            `vec3 fn = abs(normalize(cross(dFdx(atWorld), dFdy(atWorld))));
            vec2 st = fn.y > 0.6 ? atWorld.xz : fn.x > 0.6 ? atWorld.zy : atWorld.xy;
            diffuseColor.rgb *= texture2D(map, st / 2.4).rgb;`,
          );
        },
      },
    );
  });
/** Honed stone for hearths and table tops: cut from one slab, so it has veins but no tile joints. */
export const travertine = (ao = false) =>
  mat(`trav${ao}`, () => {
    const map = photo('quartz', 2.4);
    return made({ map: map ?? null, color: map ? dyed('#d8cbb4') : '#d8cbb4', roughness: 0.42, vertexColors: ao });
  });
const slate = () => mat('slate', () => textured('concrete', '#3c3d3f', [3.2, 3.2], [1.2, 1.2], 0.6, { roughness: 0.5, vertexColors: true }, 0.3));

/** Clear glass: almost invisible head-on, more of a mirror at a glance. */
export const glass = () =>
  mat('glass', () =>
    made(
      { color: '#ffffff', roughness: 0.03, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor },
      {
        key: 'glass',
        edit: (s) => {
          s.fragmentShader = s.fragmentShader.replace(
            '#include <opaque_fragment>',
            `float away = pow(1.0 - saturate(abs(dot(normal, geometryViewDir))), 5.0);
            gl_FragColor = vec4(totalSpecular + vec3(0.006, 0.009, 0.008), 0.035 + 0.9 * away);`,
          );
        },
      },
    ),
  );

/** The colour a pendant light starts with. */
export const PENDANT = '#efe7da';

/** Linen and opal shades glow as the light fades. */
export const lampshade = (color: string, side: THREE.Side = THREE.DoubleSide, ao = false) =>
  mat(`shade${color}${side}${ao}`, () =>
    made(
      { color, roughness: 0.7, side, vertexColors: ao },
      { key: 'shade', edit: (s) => void (s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * atGlow;')) },
    ),
  );

const leaf = (which: string) =>
  mat(`leaf${which}`, () => {
    const map = photo(which);
    const normalMap = photo(`${which}-n`);
    return made(
      { map, normalMap, color: map ? '#ffffff' : '#4f6f3c', roughness: 0.42, side: THREE.DoubleSide, vertexColors: true },
      {
        key: `leaf${which}`,
        defines: normalMap ? { USE_PACKED_NORMALMAP: '' } : {},
        // thin leaves let some light through
        edit: (s) =>
          void (s.fragmentShader = s.fragmentShader.replace(
            'iblIrradiance += PI * E;\n  // the picture',
            'E = mix(E, atGather(atProbe(atWorld, room), -wN) * vec3(1.05, 1.1, 0.6), 0.3);\n  iblIrradiance += PI * E;\n  // the picture',
          )),
      },
    );
  });

const FRIDGE = [
  () => textured('metal', '#c3c7ca', [0.6, 0.6], [0.3, 0.3], 0.3, { roughness: 0.32, metalness: 1, vertexColors: true }, 0.12),
  () => made({ color: '#f1f1ee', roughness: 0.26, vertexColors: true }),
  () => made({ color: '#232426', roughness: 0.34, vertexColors: true }),
];

/** Turn a material slot from the model file, such as `fabric|tint`, into a material. */
export function slotMaterial(slot: string, kind: string, v: number, c: string): THREE.Material {
  const [type, tone] = slot.split('|');
  const color = tone === 'tint' ? c : tone === 'soft' ? shade(c, 0.42) : tone === 'dark' ? shade(c, -0.55) : tone?.startsWith('#') ? tone : '#808080';
  switch (type) {
    case 'fabric':
      return fabric(color, kind === 'curtains' ? THREE.DoubleSide : THREE.FrontSide, true, kind === 'curtains');
    case 'wood':
      return wood(color, true);
    case 'stone':
      return tone === 'quartz' ? stone(true) : tone === 'slate' ? slate() : travertine(true);
    case 'metal':
      return metal(tone, true);
    case 'black':
      return black(true);
    case 'gloss':
      return darkGlass(tone === 'soft' ? 0.22 : tone === 'tv' ? 0.1 : 0.05, true);
    case 'glass':
      return glass();
    case 'ceramic':
      return ceramic(color, 0.1, true);
    case 'pottery':
      return ceramic(color, 0.6, true);
    case 'body':
      return mat(`fridge${v}`, FRIDGE[Math.min(v, 2)]);
    case 'mirror':
      return mirrorMat();
    case 'mount':
      return paper();
    case 'book':
      return mat('books', () => made({ color: '#ffffff', roughness: 0.78, vertexColors: true }));
    case 'leaf':
      return leaf(tone);
    case 'soil':
      return soil();
    case 'ember':
      return embers();
    case 'screen':
      return mat('readout', () => made({ color: '#0b0d0d', roughness: 0.1, emissive: new THREE.Color('#bfeee6'), emissiveIntensity: 0.5 }));
    case 'shade':
      // opal glass until another colour is chosen
      return lampshade(c === PENDANT ? '#f7f1e6' : c, THREE.FrontSide, true);
    default:
      return paint(color, 0.42, true);
  }
}

/**
 * A real product. Its picture stores the parts that can be recoloured as
 * neutral cloth or timber, marked in the roughness map's red channel; the
 * brightest marks are lampshades.
 */
export function realMaterial(src: THREE.MeshStandardMaterial, color: string, painted = false): THREE.Material {
  return mat(`${src.name}${color}${painted}`, () => {
    const m = src.clone();
    m.color.set(color);
    m.shadowSide = THREE.DoubleSide;
    m.userData.lit = true;
    return lit(m, {
      key: `real${painted}`,
      edit: (s) => {
        s.fragmentShader = s.fragmentShader
          .replace(
            '#include <map_fragment>',
            `vec3 skin = texture2D(map, vMapUv).rgb;
            float marks = texture2D(roughnessMap, vRoughnessMapUv).r;
            float dyed = smoothstep(0.2, 0.4, marks), shine = smoothstep(0.7, 0.9, marks);
            ${painted ? 'skin = mix(skin, vec3(0.5 * clamp(atLum(skin) * 2.0, 0.55, 1.0)), 0.88 * dyed);' : ''}
            diffuseColor.rgb = mix(skin, skin * 2.0 * diffuse, dyed);`,
          )
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * shine * atGlow;');
      },
    });
  });
}
