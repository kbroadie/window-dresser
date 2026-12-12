import * as THREE from 'three';
import { CURVE } from '../model/exposure';

/** The parts of the light that three.js doesn't do: soft shadows, light that depends on the room, and the curve of a camera. */

const put = (chunk: 'tonemapping_pars_fragment' | 'lights_pars_begin' | 'lights_fragment_begin', from: string, next: string) => {
  if (!THREE.ShaderChunk[chunk].includes(from)) throw new Error(`three.js changed ${chunk}`);
  THREE.ShaderChunk[chunk] = THREE.ShaderChunk[chunk].replaceAll(from, next);
};
const n = (x: number) => x.toFixed(5), REACH = Math.log(1 + CURVE.bend * (CURVE.white - CURVE.start));

/** Colors keep their own hue until they are very bright. Below zero, the exposure means no curve at all, so a color is exactly itself. */
export const TONE = `
float bend(float x) { return x < ${n(CURVE.start)} ? x : min(1.0, ${n(CURVE.start)} + ${n((1 - CURVE.start) / REACH)} * log(1.0 + ${n(CURVE.bend)} * (x - ${n(CURVE.start)}))); }
float unbend(float y) { return y < ${n(CURVE.start)} ? y : ${n(CURVE.start)} + (exp((y - ${n(CURVE.start)}) * ${n(REACH / (1 - CURVE.start))}) - 1.0) / ${n(CURVE.bend)}; }
`;
put('tonemapping_pars_fragment', 'vec3 CustomToneMapping( vec3 color ) { return color; }', `${TONE}
vec3 CustomToneMapping( vec3 color ) {
  if (toneMappingExposure < 0.0) return clamp(color * -toneMappingExposure, 0.0, 1.0);
  color = max(color, 0.0) * toneMappingExposure;
  float peak = max(color.r, max(color.g, color.b));
  if (peak < ${n(CURVE.start)}) return color;
  float less = bend(peak);
  return mix(color * (less / peak), vec3(less), 1.0 - 1.0 / (0.12 * (peak - less) + 1.0));
}`);

// A lamp is a few inches across, so it is never endlessly bright right beside it.
put('lights_pars_begin', 'float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );', 'float distanceFalloff = 1.0 / ( lightDistance * lightDistance + 16.0 );');

// Nothing that faces away from a light needs its shadow.
put('lights_fragment_begin', '( directLight.visible && receiveShadow )', '( directLight.visible && receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 )');

/**
 * The sun is half a degree across, so a shadow gets softer the farther it falls. First find how far away what casts it is, then blur by that much.
 * This takes the place of all of three.js's own shadows, and knows only about the sun and lamps.
 */
THREE.ShaderChunk.shadowmap_pars_fragment = `#ifdef USE_SHADOWMAP
  #if NUM_DIR_LIGHT_SHADOWS > 0
    uniform sampler2D directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
    varying vec4 vDirectionalShadowCoord[NUM_DIR_LIGHT_SHADOWS];
    struct DirectionalLightShadow { float shadowIntensity; float shadowBias; float shadowNormalBias; float shadowRadius; vec2 shadowMapSize; };
    uniform DirectionalLightShadow directionalLightShadows[NUM_DIR_LIGHT_SHADOWS];
  #endif
  #if NUM_POINT_LIGHT_SHADOWS > 0
    uniform samplerCube pointShadowMap[NUM_POINT_LIGHT_SHADOWS];
    varying vec4 vPointShadowCoord[NUM_POINT_LIGHT_SHADOWS];
    struct PointLightShadow { float shadowIntensity; float shadowBias; float shadowNormalBias; float shadowRadius; vec2 shadowMapSize; float shadowCameraNear; float shadowCameraFar; };
    uniform PointLightShadow pointLightShadows[NUM_POINT_LIGHT_SHADOWS];
  #endif
  uniform vec3 uSunSpan;
  float speckle() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * PI2; }
  vec2 disk(int i, float count, float turn) { float r = sqrt((float(i) + 0.5) / count), a = float(i) * 2.39996323 + turn; return vec2(cos(a), sin(a)) * r; }
  float getShadow(sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord) {
    vec3 at = shadowCoord.xyz / shadowCoord.w;
    at.z += shadowBias;
    if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 || at.z > 1.0) return 1.0;
    vec2 inch = 1.0 / uSunSpan.xy;
    float turn = speckle(), sum = 0.0, count = 0.0;
    for (int i = 0; i < SEEK; i ++) {
      float d = textureLod(shadowMap, at.xy + disk(i, float(SEEK), turn) * inch * 2.2, 0.0).r;
      if (d < at.z) { sum += d; count += 1.0; }
    }
    if (count == 0.0) return 1.0;
    if (count > float(SEEK) - 0.5) return 0.0;
    float wide = clamp((at.z - sum / count) * uSunSpan.z * shadowRadius, 0.8, 4.0), lit = 0.0;
    for (int i = 0; i < BLUR; i ++) lit += step(at.z - wide * 0.35 / uSunSpan.z, textureLod(shadowMap, at.xy + disk(i, float(BLUR), turn) * inch * wide, 0.0).r);
    return lit / float(BLUR);
  }
  float getPointShadow(samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar) {
    vec3 to = shadowCoord.xyz;
    float far = length(to), turn = speckle(), sum = 0.0, count = 0.0, span = shadowCameraFar - shadowCameraNear;
    if (far > shadowCameraFar) return 1.0;
    vec3 way = to / far, side = normalize(cross(way, abs(way.x) > abs(way.z) ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), up = cross(way, side);
    float seek = min(0.12, shadowRadius / far * 1.6), edge = far - 0.8 - far * 0.006;
    // Cube maps keep the depth along each face, so turn it back into how far away it is.
    #define HOW_FAR(v) (shadowCameraNear * shadowCameraFar / (shadowCameraFar - textureLod(shadowMap, v, 0.0).r * span) * length(v) / max(abs((v).x), max(abs((v).y), abs((v).z))))
    for (int i = 0; i < SEEK; i ++) {
      vec2 o = disk(i, float(SEEK), turn) * seek; vec3 v = way + side * o.x + up * o.y;
      float d = HOW_FAR(v);
      if (d < edge) { sum += d; count += 1.0; }
    }
    if (count == 0.0) return 1.0;
    if (count > float(SEEK) - 0.5) return 0.0;
    float near = sum / count, wide = clamp(shadowRadius * (far - near) / max(near, 1.0) / far, 0.003, 0.12), lit = 0.0;
    for (int i = 0; i < BLUR; i ++) { vec2 o = disk(i, float(BLUR), turn) * wide; vec3 v = way + side * o.x + up * o.y; lit += step(edge - wide * far * 0.35, HOW_FAR(v)); }
    return lit / float(BLUR);
  }
#endif`;

const blank = () => { const t = new THREE.DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1); t.needsUpdate = true; return t as THREE.Texture; };

/** How many parts of rooms can have light of their own stored, and how many doorways between rooms there can be. */
export const STORED = 32;
export const WAYS = 24;
const none = () => { const t = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1); t.needsUpdate = true; return t; };

/** Shared by everything that is lit. */
export const room = {
  /** Light worked out in 3D, as six stacks for each part of a room: what comes from +x, -x, above, below, +z and -z. */
  uStored: { value: none() },
  /** Where each part is, how many boxes of air it has each way, where its stacks start, how tall a box is, and which room it is in and how much of it to use. */
  uStoredAt: { value: Array.from({ length: STORED }, () => new THREE.Vector4(1e6, 1e6, 1, 1)) }, uStoredMany: { value: Array.from({ length: STORED }, () => new THREE.Vector4(1, 1, 1, 0)) }, uStoredUp: { value: Array<number>(STORED).fill(1) },
  uStoredZone: { value: Array.from({ length: STORED }, () => new THREE.Vector2(-1, 0)) },
  /** The middle of each open doorway between rooms, half its width along x and z, and the rooms on each side. The light on both sides meets there. */
  uStoredWays: { value: Array.from({ length: WAYS }, () => new THREE.Vector4(1e6, 1e6, 0, 0)) }, uStoredWayZones: { value: Array.from({ length: WAYS }, () => new THREE.Vector2(-1, -1)) },
  /** Light at every spot in the house, and under that how much more of it comes from one way along x, and then y. */
  uField: { value: blank() }, uFieldBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  /** Which spots are indoors, and in which rooms. */
  uInside: { value: blank() }, uInsideBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  /** From the sky and back up from the ground, outside. */
  uSkyE: { value: new THREE.Vector3(1, 1, 1) }, uGroundE: { value: new THREE.Vector3(1, 1, 1) },
  uSkyTop: { value: new THREE.Vector3() }, uSkyLow: { value: new THREE.Vector3() },
  /** 1 with the roof off. */
  uOpen: { value: 0 },
  /** 1 to light everything the same. */
  uEven: { value: 0 },
  uAo: { value: blank() }, uAoSize: { value: new THREE.Vector2() }, uScreen: { value: new THREE.Vector2(1, 1) },
  /** In the isometric view, how far back the camera is, and otherwise 0. */
  uFlat: { value: 0 },
  /** How many inches the sun's shadow map covers across, up and deep. */
  uSunSpan: { value: new THREE.Vector3(1, 1, 1) },
  /** What white looks like through the camera, against the light where you are. */
  uWhite: { value: new THREE.Vector3(1, 1, 1) },
};

const PARS = `
uniform sampler2D uField, uInside, uAo;
uniform vec4 uFieldBox, uInsideBox;
uniform vec3 uSkyE, uGroundE, uSkyTop, uSkyLow, uWhite;
uniform float uOpen, uEven, uFlat;
uniform vec2 uAoSize, uScreen;
uniform sampler3D uStored;
uniform vec4 uStoredAt[${STORED}], uStoredMany[${STORED}], uStoredWays[${WAYS}];
uniform float uStoredUp[${STORED}];
uniform vec2 uStoredZone[${STORED}], uStoredWayZones[${WAYS}];

vec3 storedPart(int best, vec3 p, vec3 flatN, vec3 nw) {
  vec4 at = uStoredAt[best], many = uStoredMany[best];
  vec3 q = vec3((p.x - at.x) / at.z * many.x, p.y / uStoredUp[best], (p.z - at.y) / at.w * many.z) + flatN * 0.5;
  q = clamp(q, vec3(0.5), many.xyz - 0.5);
  vec3 size = vec3(textureSize(uStored, 0)), part = nw * nw;
  q.z += many.w;
  return part.x * texture(uStored, (q + vec3(0.0, 0.0, nw.x > 0.0 ? 0.0 : many.z)) / size).rgb
    + part.y * texture(uStored, (q + vec3(0.0, 0.0, nw.y > 0.0 ? 2.0 * many.z : 3.0 * many.z)) / size).rgb
    + part.z * texture(uStored, (q + vec3(0.0, 0.0, nw.z > 0.0 ? 4.0 * many.z : 5.0 * many.z)) / size).rgb;
}

/** Light that was worked out in 3D for a room, from the box of air in front of a surface, and how much of it there is to use. Where two parts of a room meet, half of each. */
vec3 storedLight(float zone, vec3 p, vec3 flatN, vec3 nw, float inner, out float much) {
  vec2 near = p.xz + flatN.xz * 3.0;
  int best = -1, next = -1; float off = 1e9, then = 1e9;
  for (int i = 0; i < ${STORED}; i ++) {
    if (abs(uStoredZone[i].x - zone) > 0.5 || uStoredZone[i].y <= 0.0) continue;
    vec2 o = max(uStoredAt[i].xy - near, near - uStoredAt[i].xy - uStoredAt[i].zw);
    float d = max(o.x, 0.0) + max(o.y, 0.0);
    if (d < off) { then = off; next = best; off = d; best = i; } else if (d < then) { then = d; next = i; }
  }
  much = 0.0;
  if (best < 0) return vec3(0.0);
  much = uStoredZone[best].y;
  vec3 e = storedPart(best, p, flatN, nw);
  // Through a doorway inside one room, like into its closet.
  return inner > 0.0 && next >= 0 ? mix(e, storedPart(next, p, flatN, nw), inner) : e;
}

/** Near an open doorway, how much of the light from the room on the other side to use, and which room that is. Inside a room, how much from its other part. */
float passing(vec2 at, float zone, out float other, out float inner) {
  float most = 0.0; other = -1.0; inner = 0.0;
  for (int i = 0; i < ${WAYS}; i ++) {
    vec2 z = uStoredWayZones[i];
    if (abs(z.x - zone) > 0.5 && abs(z.y - zone) > 0.5) continue;
    float w = 1.0 - smoothstep(0.0, 30.0, length(max(abs(at - uStoredWays[i].xy) - uStoredWays[i].zw, 0.0)));
    if (abs(z.x - z.y) < 0.5) inner = max(inner, w * 0.5);
    else if (w > most) { most = w; other = abs(z.x - zone) < 0.5 ? z.y : z.x; }
  }
  return most * 0.5;
}

/** The light at a spot, and how it changes with which way you face, from the squares around it that are in the same room. */
void roomSpot(vec2 at, float zone, out vec4 here, out vec3 x, out vec3 y) {
  ivec2 size = textureSize(uField, 0); size.y /= 3;
  vec2 p = clamp((at - uFieldBox.xy) / uFieldBox.zw * vec2(size), vec2(0.5), vec2(size) - 0.5) - 0.5, f = fract(p);
  ivec2 i = ivec2(p), down = ivec2(0, size.y);
  float all = 0.0;
  here = vec4(0.0); x = y = vec3(0.0);
  for (int k = 0; k < 4; k ++) {
    ivec2 o = ivec2(k & 1, k >> 1), c = min(i + o, size - 1);
    vec2 w = mix(1.0 - f, f, vec2(o));
    vec4 a = texelFetch(uField, c + down, 0);
    float much = w.x * w.y * (zone < 0.5 || abs(a.a - zone) < 0.5 ? 1.0 : 0.0002) + 1e-6;
    here += texelFetch(uField, c, 0) * much; x += a.rgb * much; y += texelFetch(uField, c + down * 2, 0).rgb * much; all += much;
  }
  here /= all; x /= all; y /= all;
}

vec3 roomLight(vec3 p, vec3 flatN, vec3 nw, out float inside) {
  inside = 1.0;
  // Each way a wall can face is a little different, so you can still see where they meet.
  if (uEven > 0.5) return vec3(PI) * dot(nw * nw, vec3(0.87, nw.y > 0.0 ? 1.0 : 0.91, 0.95));
  vec2 at = (p.xz + flatN.xz * 1.5 - uInsideBox.xy) / uInsideBox.zw;
  ivec2 many = textureSize(uInside, 0);
  float zone = floor(texelFetch(uInside, clamp(ivec2((p.xz + flatN.xz * 3.0 - uInsideBox.xy) / uInsideBox.zw * vec2(many)), ivec2(0), many - 1), 0).g * 255.0 + 0.5);
  vec4 here; vec3 px, py;
  roomSpot(p.xz + flatN.xz * 6.5, zone, here, px, py);
  vec3 more = px * nw.x + py * nw.z;
  #ifdef ROOF
    inside = 0.0;
    float cover = flatN.y > 0.3 ? 1.0 : here.a;
  #else
    inside = at == clamp(at, 0.0, 1.0) ? texture2D(uInside, at).r : 0.0;
    float cover = mix(here.a, 1.0, uOpen);
  #endif
  vec3 under = max(here.rgb * 0.2, here.rgb * (1.0 + 0.1 * nw.y) + 1.5 * more), lit = under;
  if (zone > 0.5) {
    float much, other, inner, w = passing(p.xz, zone, other, inner);
    vec3 stored = storedLight(zone, p, flatN, nw, inner, much);
    lit = mix(under, stored, much);
    if (w > 0.0) {
      // The other room as it is lit there: in 3D if that is ready, or else the simpler way.
      vec4 h2; vec3 x2, y2;
      roomSpot(p.xz + flatN.xz * 6.5, other, h2, x2, y2);
      vec3 plain = max(h2.rgb * 0.2, h2.rgb * (1.0 + 0.1 * nw.y) + 1.5 * (x2 * nw.x + y2 * nw.z)), there = storedLight(other, p, flatN, nw, 0.0, much);
      lit = mix(lit, mix(plain, there, much), w);
    }
  }
  under = lit;
  vec3 sky = mix(uGroundE, uSkyE, 0.5 + 0.5 * nw.y) * cover;
  vec3 all = mix(sky, under, inside * (1.0 - uOpen)) + under * uOpen * inside;
  inside *= 1.0 - uOpen;
  return all;
}

/** For glass: 0 on the face seen from inside the house, which the sun and moon can't reach, so they never shine in it there. */
float outerFace(vec3 n) {
  vec3 p = ((vec4(-vViewPosition, 1.0) - viewMatrix[3]) * viewMatrix).xyz, w = transformNormalByInverseViewMatrix(n, viewMatrix);
  vec2 at = (p.xz + w.xz * 1.5 - uInsideBox.xy) / uInsideBox.zw;
  return at == clamp(at, 0.0, 1.0) ? 1.0 - texture2D(uInside, at).r * (1.0 - uOpen) : 1.0;
}

vec3 skyLight(vec3 d) { return d.y > 0.0 ? mix(uSkyLow, uSkyTop, pow(min(1.0, d.y / 0.55), 0.6)) : mix(uSkyLow, uGroundE / PI, smoothstep(0.0, -0.06, d.y)); }

/** How much of the light around it a spot gets, where it is close to something else. */
float openness() {
  if (uAoSize.x < 2.0) return 1.0;
  vec2 p = gl_FragCoord.xy / uScreen * uAoSize - 0.5, f = fract(p);
  ivec2 i = ivec2(floor(p)), most = ivec2(uAoSize) - 1;
  float z = vViewPosition.z - uFlat, sum = 0.0, all = 0.0;
  // How deep this same surface would be at each spot that was looked at.
  vec2 slope = vec2(dFdx(z), dFdy(z)), px = uScreen / uAoSize;
  for (int k = 0; k < 4; k ++) {
    ivec2 o = ivec2(k & 1, k >> 1);
    vec2 s = texelFetch(uAo, clamp(i + o, ivec2(0), most), 0).rg, w = mix(1.0 - f, f, vec2(o));
    float much = (w.x * w.y + 0.001) * max(0.0, 1.0 - abs(s.g - z - dot(slope, (vec2(i + o) + 0.5) * px - gl_FragCoord.xy)) / (uFlat > 0.0 ? 1.2 + abs(z) * 0.002 : z * 0.006 + 0.2));
    sum += s.r * much; all += much;
  }
  return all < 0.0005 ? 1.0 : sum / all;
}
`;

const BEFORE = `
vec3 wAt = ((vec4(geometryPosition, 1.0) - viewMatrix[3]) * viewMatrix).xyz, wFlat = transformNormalByInverseViewMatrix(nonPerturbedNormal, viewMatrix), wNormal = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix);
float inside, spare = openness();
vec3 around = roomLight(wAt, wFlat, wNormal, inside);
#ifdef MILKY
  // Light comes through it from the other side.
  float there; around = mix(around, roomLight(wAt, -wFlat, -wNormal, there), 0.5);
#endif
// What shiny things reflect is as bright as the room they are in. Outside, it is the sky.
vec3 scale = around / max(1e-4, dot(iblIrradiance, vec3(0.2126, 0.7152, 0.0722)));
vec3 back = transformDirectionByInverseViewMatrix(reflect(-geometryViewDir, geometryNormal), viewMatrix);
radiance = mix(mix(skyLight(back), around / PI, material.roughness), radiance * scale, inside);
#ifdef USE_CLEARCOAT
  clearcoatRadiance *= scale;
#endif
iblIrradiance = around; irradiance = vec3(0.0);
`;
const AFTER = `
// Light that gets into a corner of something pale comes back out again.
vec3 pale = material.diffuseColor, a3 = 2.0404 * pale - 0.3324, b3 = 0.6417 - 4.7951 * pale, c3 = 2.7552 * pale + 0.6903;
reflectedLight.indirectDiffuse *= max(vec3(spare), ((spare * a3 + b3) * spare + c3) * spare);
reflectedLight.indirectSpecular *= saturate(pow(saturate(dot(geometryNormal, geometryViewDir)) + spare, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + spare);
`;

/** Glass only reflects, over what is behind it. Milky glass and plastic glow with the light on their far side. The roof is always outside. */
export type Sort = 'lit' | 'roof' | 'glass' | 'milky';

/** How many materials there have been. */
export const made = { count: 0 };

/** Light a material the way the room it is in is lit. */
export function lit<M extends THREE.Material>(m: M, quick: boolean, sort: Sort = 'lit'): M {
  made.count++;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, room);
    s.fragmentShader = `#define ${sort.toUpperCase()}\n#define SEEK ${quick ? 5 : 8}\n#define BLUR ${quick ? 8 : 20}\n${s.fragmentShader}`
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${PARS}`)
      .replace('#include <lights_fragment_end>', `${BEFORE}#include <lights_fragment_end>${AFTER}`)
      .replace('#include <opaque_fragment>', `outgoingLight *= uWhite;\n#include <opaque_fragment>`);
    if (sort === 'glass') {
      s.fragmentShader = s.fragmentShader.replace('#include <premultiplied_alpha_fragment>', '');
      // Seen from inside, glass shows the lamps in the room but never the sun or the moon, which can't reach that side.
      s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= outerFace(nonPerturbedNormal);'));
    }
  };
  m.customProgramCacheKey = () => sort;
  return m;
}
