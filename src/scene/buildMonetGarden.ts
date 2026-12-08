import { sanctuaryCastings } from './nightSanctuary';
import { createSoftGlowTexture } from './buildParticles';
import * as THREE from 'three';
import { bakeMeshWorldGeometry, loadGLTFWithRetry } from './gltfLoader';
import type { ConservatoryHandle, PropId } from '../types';

// Deterministic PRNG so the Monet garden drifts, trees & stone placement stay art-directed every load
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// S-curve garden path centerline (2D XZ) matching cameraRig.ts
const PATH_XZ: Array<[number, number]> = [
  [-6.2, 14.0],
  [-5.35, 11.8],
  [-4.72, 10.0],
  [-4.42, 8.65],
  [-4.45, 7.1],
  [-4.35, 5.75],
  [-3.65, 4.55],
  [-2.55, 3.72],
  [-1.2, 3.22],
  [-0.15, 2.85],
];

const pathCurve2D = new THREE.CatmullRomCurve3(
  PATH_XZ.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  false,
  'catmullrom',
  0.5,
);
const PATH_SAMPLES = pathCurve2D.getSpacedPoints(80);

function distToPath(x: number, z: number): number {
  let minD2 = Infinity;
  for (let i = 0; i < PATH_SAMPLES.length; i++) {
    const p = PATH_SAMPLES[i];
    const dx = x - p.x;
    const dz = z - p.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < minD2) minD2 = d2;
  }
  return Math.sqrt(minD2);
}

// Serene Monet Water-Lily Pond cove nestled in a mossy hollow on the right-midground!
const POND_CENTER_X = 3.9;
const POND_CENTER_Z = 8.6;
const POND_RX = 3.85;
const POND_RZ = 2.75;
const pondLanternX = 8.15, pondLanternZ = 7.35;
const POND_WATER_Y = -0.14;

const benchX = 1.05, benchZ = 11.15;
const distToBench = (x: number, z: number) => Math.hypot(x - benchX, z - benchZ);

function pondNormalizedDist(x: number, z: number): number {
  const dx = (x - POND_CENTER_X) / POND_RX;
  const dz = (z - POND_CENTER_Z) / POND_RZ;
  return Math.hypot(dx, dz);
}

/**
 * Continuous rolling Monet meadow topography:
 * - Level sunlit sanctuary glade at (0, 0) (r < 3.4)
 * - Gently recessed S-curve stepping-stone path
 * - Mossy water-lily pond basin at (3.9, 8.6)
 * - Lush occluding floral hillock ("障景花丘") around (-1.85, 6.35) hiding the hero bouquet from the entrance
 * - Rolling amphitheater hills rising softly around the perimeter
 */
export function getTerrainHeight(x: number, z: number, dPath = distToPath(x, z)): number {
  const rSanctuary = Math.hypot(x, z);
  const sanctuaryMask = THREE.MathUtils.smoothstep(rSanctuary, 3.15, 5.4);

  const pathMask = THREE.MathUtils.smoothstep(dPath, 0.95, 2.35);

  const rolling =
    Math.sin(x * 0.14 + 0.6) * Math.cos(z * 0.13 - 0.4) * 0.65 +
    Math.sin((x + z) * 0.09) * 0.45 +
    Math.cos(x * 0.24 - z * 0.21) * 0.20;

  // Key occluding floral hillock centered at (-1.85, 6.35) blocking direct entrance -> bouquet sightline
  const hx = (x + 2.25) / 2.25;
  const hz = (z - 6.05) / 1.85;
  const hillock = 2.48 * Math.exp(-(hx * hx + hz * hz));

  // Secondary framing meadow knolls
  const kx1 = (x + 9.2) / 4.0;
  const kz1 = (z - 8.2) / 4.2;
  const knollLeft = 1.72 * Math.exp(-(kx1 * kx1 + kz1 * kz1));

  const kx2 = (x - 8.5) / 4.5;
  const kz2 = (z - 3.6) / 4.6;
  const knollRight = 1.65 * Math.exp(-(kx2 * kx2 + kz2 * kz2));

  // Distant painterly valley rim
  const rim = Math.max(0, (rSanctuary - 13.5) * 0.068);
  const backRise = z < -5 ? Math.pow((-z - 5) * 0.068, 1.15) * .56 : 0;

  const baseHeight = (rolling * 0.52 + 0.12) * sanctuaryMask * pathMask;
  let h =
    baseHeight +
    hillock * sanctuaryMask * THREE.MathUtils.smoothstep(dPath, .72, 1.62) +
    knollLeft * pathMask +
    knollRight * sanctuaryMask +
    (rim + backRise) * sanctuaryMask;

  // Gently scoop the Monet water-lily pond basin below POND_WATER_Y
  const pDist = pondNormalizedDist(x, z);
  if (pDist < 1.35) {
    const basin = 1 - THREE.MathUtils.smoothstep(pDist, 0.62, 1.32);
    h = THREE.MathUtils.lerp(h, POND_WATER_Y - 0.46, basin);
  }

  return THREE.MathUtils.lerp(.10, h, THREE.MathUtils.smoothstep(distToBench(x,z), 1.18, 1.85));
}

// =========================================================================
// Procedural High-Craft Textures (Weathered Limestone, Silver Birch Bark, Leaf Sprigs)
// =========================================================================
function createLimestoneTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ddd6c8';
  ctx.fillRect(0, 0, s, s);

  const rng = createRng(4109);
  for (let i = 0; i < 4200; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const r = 0.8 + rng() * 4.5;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(248, 244, 234, 0.22)' : 'rgba(150, 142, 126, 0.18)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 320; i++) {
    const x = rng() * s;
    const y = rng() * s;
    const r = 2 + rng() * 9;
    ctx.fillStyle = 'rgba(104, 134, 102, 0.13)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createMedallionFloorTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  const cx = s / 2;
  const cy = s / 2;
  const bg = ctx.createRadialGradient(cx, cy, 18, cx, cy, s * 0.5);
  bg.addColorStop(0, '#dfd8cb');
  bg.addColorStop(0.68, '#d2cbbd');
  bg.addColorStop(0.91, '#aebca8');
  bg.addColorStop(1, '#617f62');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  ctx.strokeStyle = 'rgba(104, 122, 102, 0.38)';
  ctx.lineWidth = 3;
  [92, 162, 224].forEach((rad) => {
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
  });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 92, cy + Math.sin(a) * 92);
    ctx.lineTo(cx + Math.cos(a) * 224, cy + Math.sin(a) * 224);
    ctx.stroke();
  }

  const rng = createRng(9912);
  for (let i = 0; i < 3200; i++) {
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,253,248,0.14)' : 'rgba(110,118,102,0.14)';
    ctx.fillRect(rng() * s, rng() * s, 2.5, 2.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Seamless moss pores and clover stippling. Wrap each mark across the tile boundary.
function mossTextures(rng: () => number, compact: boolean) {
  const size = compact ? 256 : 512;
  const surfaces = ['#d4dcd6', '#bababa'].map(base => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, size, size);
    return ctx;
  });
  for (let i = 0; i < 18500; i++) {
    const x = rng()*size, y = rng()*size, a = rng()*Math.PI;
    const broad = i < 320;
    const radius = broad ? 4+rng()*8 : .45+rng()*1.8;
    const bright = rng() > .45;
    // Keep the same random sequence for placement of the rest of the garden.
    if (compact && i % 4 !== 0) continue;
    surfaces.forEach((ctx, layer) => {
      ctx.fillStyle = layer ? (bright ? '#dedede' : '#838383') : (bright ? '#f0f3df' : '#829989');
      ctx.globalAlpha = broad ? .16 : .48;
      for (const dx of [0, x < size / 2 ? size : -size]) {
        for (const dy of [0, y < size / 2 ? size : -size]) {
          if (x+dx < -radius || y+dy < -radius || x+dx > size+radius || y+dy > size+radius) continue;
          ctx.beginPath();
          ctx.ellipse(x+dx,y+dy,radius,radius*.54,a,0,2*Math.PI);
          ctx.fill();
        }
      }
    });
  }
  const [map, relief] = surfaces.map(ctx => {
    const tex = new THREE.CanvasTexture(ctx.canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(18,18);
    return tex;
  });
  map.colorSpace = THREE.SRGBColorSpace;
  return {map, bumpMap: relief, roughnessMap: relief, bumpScale: .024};
}

function buildMonetSkyDome(fogColor: THREE.Color) {
  const uniforms = {
    uTime: { value: 0 },
    uFogColor: {value: fogColor},
    uSunDir: { value: new THREE.Vector3(-.06, .39, -.92).normalize() },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uFogColor;
      varying vec3 vWorldDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = p * 2.04 + vec2(1.7, 9.2);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.15, 1.0);
        float up = clamp(dir.y, 0.0, 1.0);

        vec3 sky = mix(uFogColor, vec3(.012,.034,.082), smoothstep(.03,.46,up));
        sky = mix(sky,vec3(.0045,.012,.034),smoothstep(.43,.98,up));
        vec2 uv = dir.xz/(up+.34)*vec2(1.6,3.2)+vec2(uTime*.0009,0.);
        vec2 warp = vec2(fbm(uv*.69),fbm(uv*.81+5.));
        float cloud = smoothstep(.37,.78,fbm(uv+warp*1.8))*smoothstep(.06,.28,up);
        float d = length(dir-uSunDir);
        float afterglow = smoothstep(.05,.13,up)*(1.-smoothstep(.13,.28,up));
        sky += vec3(.034,.041,.065)*afterglow*(.55+.45*dot(dir.xz,normalize(uSunDir.xz)));
        sky += cloud*vec3(.032,.052,.086)*(.35+1.15*exp(-d*2.6));
        sky += vec3(.078,.111,.163)*(exp(-d*9.)+.75*exp(-d*34.));
        float aa=max(fwidth(d),.0003);
        float disk=1.-smoothstep(.024-aa,.024+aa,d);
        float shadow=length(dir-normalize(uSunDir+vec3(.010,.004,0.)));
        sky += vec3(1.05,1.18,1.32)*disk*smoothstep(.023-aa,.023+aa,shadow);
        float az=atan(dir.z,dir.x);
        for(int layer=0;layer<2;layer++){
          float k=float(layer);
          float ridge=.112-.031*k+.024*sin(2.*az+k)+.012*cos(4.*az+2.*k);
          sky=mix(sky,uFogColor*(.68+.15*k),.78*(1.-smoothstep(ridge-.025,ridge+.037,h)));
        }
        sky=mix(uFogColor,sky,smoothstep(.015,.07,up));
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(68, 40, 28), skyMat);
  dome.name = 'MonetSkyDome';
  return { dome, uniforms };
}

// =========================================================================
// Serene Monet Water-Lily Pond Shader (Animated Ripples + Sky Reflections)
// =========================================================================
function buildMonetWaterPond(rng: () => number) {
  const group = new THREE.Group();
  group.name = 'MonetWaterLilyPond';

  const uniforms = {
    uTime: { value: 0 },
    uLitRatio: { value: 0 },
    uBankLight: { value: new THREE.Vector3(pondLanternX, getTerrainHeight(pondLanternX, pondLanternZ) + 1.24, pondLanternZ) },
  };

  const waterGeo = new THREE.CircleGeometry(1, 48);
  waterGeo.rotateX(-Math.PI / 2);
  waterGeo.scale(POND_RX * 1.12, 1, POND_RZ * 1.12);

  const waterMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uLitRatio;
      uniform vec3 uBankLight;
      varying vec2 vUv;
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz;
        float r = length((vUv - 0.5) * 2.0);
        // Layered gentle Monet pond water ripples
        float w1 = sin(p.x * 3.8 + uTime * 1.15) * cos(p.y * 3.2 - uTime * 0.85);
        float w2 = sin((p.x - p.y) * 6.2 - uTime * 1.55) * 0.5;
        float ripple = (w1 + w2) * 0.5 + 0.5;

        vec3 N=normalize(vec3(.036*w1,1.,.045*w2));
        vec3 R=reflect(normalize(vWorldPos-cameraPosition),N);
        vec3 col=mix(vec3(.006,.025,.037),vec3(.095,.185,.265),pow(1.-abs(R.y),2.));
        vec3 lamp=normalize(vec3(.55,1.28,7.65)-vWorldPos);
        col+=vec3(1.25,.51,.13)*pow(max(dot(lamp,R),0.),92.);
        vec3 bankLight = normalize(uBankLight-vWorldPos);
        col += vec3(.66,.31,.095)*pow(max(dot(R,bankLight),0.),76.)*(.75+.25*ripple);
        col+=vec3(.39,.54,.72)*pow(max(dot(R,normalize(vec3(.38,.29,-.88))),0.),64.)*(.8+.2*ripple);
        float edgeAlpha = (1.0-smoothstep(0.78,1.0,r)) * 0.90;
        gl_FragColor = vec4(col, edgeAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const waterSurface = new THREE.Mesh(waterGeo, waterMat);
  waterSurface.position.set(POND_CENTER_X, POND_WATER_Y, POND_CENTER_Z);
  group.add(waterSurface);

  // Floating notched Monet lily pads + delicate ivory/blush water lilies!
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x3b6a48,
    roughness: 0.62,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const lilyPetalIvory = new THREE.MeshStandardMaterial({
    color: 0xf7f1e6,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });
  const lilyPetalBlush = new THREE.MeshStandardMaterial({
    color: 0xf2d3d8,
    roughness: 0.48,
    side: THREE.DoubleSide,
  });
  const lilyCenterMat = new THREE.MeshStandardMaterial({
    color: 0xecc458,
    roughness: 0.55,
  });

  const padShape = new THREE.Shape();
  padShape.moveTo(0, 0);
  padShape.absarc(0, 0, 1, 0.24, Math.PI * 2 - 0.24, false);
  padShape.closePath();
  const padGeo = new THREE.ShapeGeometry(padShape, 18);
  padGeo.rotateX(-Math.PI / 2);

  const pads = new THREE.InstancedMesh(padGeo, padMat, 24);
  pads.receiveShadow = true;
  const petalGeo = new THREE.ConeGeometry(0.032, 0.095, 5);
  const ivoryPetals = new THREE.InstancedMesh(petalGeo, lilyPetalIvory, 56);
  const blushPetals = new THREE.InstancedMesh(petalGeo, lilyPetalBlush, 56);
  const centers = new THREE.InstancedMesh(new THREE.SphereGeometry(0.025, 8, 8), lilyCenterMat, 8);
  const part = new THREE.Object3D();
  group.add(pads, ivoryPetals, blushPetals, centers);
  for (let i = 0; i < 24; i++) {
    const a = rng() * Math.PI * 2;
    const rad = Math.sqrt(rng()) * 0.76;
    const px = POND_CENTER_X + Math.cos(a) * POND_RX * rad;
    const pz = POND_CENTER_Z + Math.sin(a) * POND_RZ * rad;
    const scale = 0.16 + rng() * 0.22;
    part.position.set(px, POND_WATER_Y + 0.012, pz);
    part.rotation.set(0, rng() * Math.PI * 2, 0);
    part.scale.setScalar(scale);
    part.updateMatrix();
    pads.setMatrixAt(i, part.matrix);

    // Put a delicate blooming sculpted water lily atop ~1/3 of the pads
    if (i % 3 === 0) {
      const petals = i % 6 === 0 ? blushPetals : ivoryPetals;
      let slot = Math.floor(i / 6) * 14;
      part.scale.set(1, 1, 0.35);
      for (let ring = 0; ring < 2; ring++) {
        const count = ring === 0 ? 8 : 6;
        for (let p = 0; p < count; p++) {
          const pa = (p / count) * Math.PI * 2 + ring * 0.4;
          part.position.set(px + Math.cos(pa) * (0.042 - ring * 0.016),
            POND_WATER_Y + 0.047 + ring * 0.012, pz + Math.sin(pa) * (0.042 - ring * 0.016));
          part.rotation.set(0, -pa, -(ring === 0 ? 1.05 : 0.62));
          part.updateMatrix();
          petals.setMatrixAt(slot++, part.matrix);
        }
      }
      part.position.set(px, POND_WATER_Y + 0.05, pz);
      part.rotation.set(0, 0, 0);
      part.scale.setScalar(1);
      part.updateMatrix();
      centers.setMatrixAt(i / 3, part.matrix);
    }
  }

  return { group, uniforms };
}

// =========================================================================
// Volumetric Diagonal Golden-Hour Tyndall Sunbeams (Silken, Restrained Glow)
// =========================================================================
function buildSunbeamShafts() {
  const group = new THREE.Group();
  group.name = 'TyndallSunbeams';

  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.13 },
    uColor: { value: new THREE.Color(0xffe7b8) },
  };

  const beamMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float edge = pow(abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.0);
        float vert = smoothstep(0.0, 0.28, vUv.y) * (1.0-smoothstep(0.20, 1.0, vUv.y));
        float shimmer = 0.84 + 0.16 * sin(vUv.x * 18.84 + uTime * 0.45) * cos(vUv.y * 6.0 - uTime * 0.35);
        float alpha = edge * vert * shimmer * uOpacity;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });

  // Slanted cleanly along the lower golden-hour sun angle so beams feel warm & poetic, never glaring!
  const shafts: Array<{ pos: [number, number, number]; topR: number; botR: number; h: number; rx: number; rz: number }> = [
    { pos: [0.85, 4.1, -0.65], topR: 0.9, botR: 2.25, h: 9.8, rx: 0.38, rz: 0.44 },
    { pos: [0.15, 4.5, -0.15], topR: 0.62, botR: 1.65, h: 10.2, rx: 0.36, rz: 0.46 },
    { pos: [-3.85, 3.8, 8.35], topR: 0.56, botR: 1.55, h: 8.2, rx: 0.38, rz: 0.44 },
  ];

  shafts.forEach((s) => {
    const geo = new THREE.CylinderGeometry(s.topR, s.botR, s.h, 24, 1, true);
    const mesh = new THREE.Mesh(geo, beamMat);
    mesh.position.set(...s.pos);
    mesh.rotation.set(s.rx, 0, s.rz);
    group.add(mesh);
  });

  return { group, uniforms };
}

// =========================================================================
// Wind-Sway Shader Patcher for Instanced Botanical Meshes
// =========================================================================
function injectBotanicalWind(
  mat: THREE.MeshStandardMaterial,
  windUniform: { value: number },
  swayStrength = 0.085,
  heightStart = 0.06,
  invertHang = false,
  canopyNormals = false,
  heightEnd = 0.55,
) {
  mat.onBeforeCompile = (shader) => {
    if (canopyNormals) {
      shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
        `#include <normal_fragment_begin>
         normal *= faceDirection;`);
    }
    shader.uniforms.uWindTime = windUniform;
    const hExpr = invertHang
      ? `smoothstep(0.0, 0.65, -position.y)`
      : `smoothstep(${heightStart.toFixed(3)}, ${heightEnd.toFixed(3)}, position.y)`;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWindTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec3 instOrigin = vec3(0.0);
         #ifdef USE_INSTANCING
           instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
         #endif
         float hFactor = ${hExpr};
         float wavePhase = uWindTime * 1.42 + instOrigin.x * 0.42 + instOrigin.z * 0.36;
         float gust = sin(wavePhase) * 0.65 + sin(wavePhase * 2.13 + 1.4) * 0.35;
         transformed.x += gust * ${swayStrength.toFixed(4)} * hFactor;
         transformed.z += cos(wavePhase * 0.88 + 0.7) * ${(swayStrength * 0.65).toFixed(4)} * hFactor;`,
      );
  };
  mat.customProgramCacheKey = () => `monet-wind-${canopyNormals}-${swayStrength}-${heightStart}-${heightEnd}-${invertHang}`;
}

// =========================================================================
// Main Multi-Layered Monet Secret Garden Builder
// =========================================================================
export function buildMonetGarden(
  signal: AbortSignal,
  fogColor: THREE.Color,
  isCompact: boolean,
  onAssetsUpdated?: () => void,
  onAssetProgress?: (assetKey: 'sanctuary' | 'trees' | 'flora', ratio: number) => void,
  onAssetFailed?: (assetKey: 'sanctuary' | 'trees' | 'flora') => void,
): ConservatoryHandle & { loadPavilion(): void } {
  const root = new THREE.Group();
  root.name = 'MonetSecretGarden';

  const rng = createRng(20261128);
  const windTime = { value: 0 };

  const shadowify = <T extends THREE.Object3D>(obj: T, cast = true, receive = true): T => {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = cast;
        child.receiveShadow = receive;
      }
    });
    return obj;
  };

  // --- Shared Refined Architectural Materials ---
  const limestoneTex = createLimestoneTexture();
  const mossyRockMat = new THREE.MeshStandardMaterial({
    map: limestoneTex,
    color: 0x9aa494,
    roughness: 0.92,
    metalness: 0.02,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd6b574,
    roughness: 0.36,
    metalness: 0.66,
  });

  // =========================================================================
  // 1. PAINTERLY MONET SKY DOME & WATER-LILY POND COVE
  // =========================================================================
  const skyDome = buildMonetSkyDome(fogColor);
  root.add(skyDome.dome);

  const waterPond = buildMonetWaterPond(rng);
  root.add(waterPond.group);

  // =========================================================================
  // 2. SCULPTED ROLLING MEADOW TERRAIN WITH DEEP MOSSY SHADOW VARIATION
  // =========================================================================
  const treeSites: Record<string, number[][]> = {
    weeping_garden: [[-9.7,9.2,.87],[-2.49,5.55,.70],[8.6,4,.98],[-8.7,-0.9,.84],[-0.75,-11.6,.88]],
    slender_cypress: [[-10,2,.88],[-11.8,.6,.75],[7,-6,.86],[9,-7.2,.71],[-8,-9,.91],[-6.6,-7.6,.84],[-3.2,-13.4,.88],[2.1,-14.2,.82]],
    distant_canopy: [[-12,-5,1.12],[3,-12,1.05],[-1.6,-16.8,1.32],[-9.6,-19.2,1.42],[9.4,-18.8,1.38],
      [-17,6,1.35],[-17,-4,1.48],[-13,-16,1.22],[-5,-21,1.58],
      [4,-18,1.37],[13,-18,1.54],[19,-7,1.22],[18,5,1.43],[8,21,1.26],[-9,23,1.42]],
  };
  const canopySites = Object.values(treeSites).flat();
  const terrainGeo = new THREE.PlaneGeometry(92, 92, 128, 128);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const tColors = new Float32Array(tPos.count * 3);

  const meadowSun = new THREE.Color(0x2f4d3f);
  const meadowDeep = new THREE.Color(0x1c3228);
  const meadowSage = new THREE.Color(0x18312c);
  const pathMoss = new THREE.Color(0x182420);
  const pondBank = new THREE.Color(0x182920);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    const dPath = distToPath(x, z);
    const y = getTerrainHeight(x, z, dPath);
    tPos.setY(i, y);

    const n = 0.5 + 0.5 * Math.sin(x * 0.23 + z * 0.17) * Math.cos(x * 0.11 - z * 0.27);
    const rSanc = Math.hypot(x, z);
    const pDist = pondNormalizedDist(x, z);

    tmpCol.lerpColors(meadowDeep, meadowSun, THREE.MathUtils.clamp(n * 0.68 + y * 0.14, 0, 1));
    tmpCol.lerp(meadowSage, THREE.MathUtils.smoothstep(rSanc, 10, 17));
    if (dPath < 1.65) {
      tmpCol.lerp(pathMoss, (1 - dPath / 1.65) * 0.42);
    }
    if (pDist < 1.45) {
      tmpCol.lerp(pondBank, (1 - THREE.MathUtils.smoothstep(pDist, 0.75, 1.45)) * 0.85);
    }
    for (const [tx,tz,scale] of canopySites) {
      const dx = x - tx, dz = z - tz;
      const distanceSq = dx * dx + dz * dz;
      if (distanceSq < (4.8 * scale) ** 2) {
        tmpCol.multiplyScalar(.46 + .54 * THREE.MathUtils.smoothstep(Math.sqrt(distanceSq) / scale, 0, 4.8));
      }
    }
    tColors[i * 3] = tmpCol.r;
    tColors[i * 3 + 1] = tmpCol.g;
    tColors[i * 3 + 2] = tmpCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    ...mossTextures(rng, isCompact),
    emissive: 0x040d0c,
    vertexColors: true,
    roughness: 0.95,
    metalness: 0.0,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  root.add(terrain);

  // =========================================================================
  // 3. CURVED LIMESTONE STEPPING STONES, MOSSY BOULDERS, LOW GARDEN WALL & BENCH
  // =========================================================================
  const stoneGroup = new THREE.Group();
  stoneGroup.name = 'GardenStonework';
  const castings = sanctuaryCastings(root);
  const { place } = castings;
  for (let i=0; i<15; i++) {
    const t = i/14, p = pathCurve2D.getPointAt(t), dir = pathCurve2D.getTangentAt(t);
    const stagger = .085*Math.sin(i*2.4);
    const x=p.x+stagger*dir.z, z=p.z-stagger*dir.x;
    place('stepping_stone',x,getTerrainHeight(x,z),z,Math.atan2(dir.x,dir.z),.78+.14*rng());
  }
  // Organic weathered mossy boulders along the water-lily pond edge & curved hillock border
  const addMossyBoulder = (x: number, z: number, sx: number, sy: number, sz: number) => {
    const g = new THREE.DodecahedronGeometry(1, 2);
    const pa = g.attributes.position as THREE.BufferAttribute;
    const seed = x * 13.7 + z * 7.3;
    for (let i = 0; i < pa.count; i++) {
      const vx = pa.getX(i);
      const vy = pa.getY(i);
      const vz = pa.getZ(i);
      const n = 1 + Math.sin(vx * 3.1 + seed) * 0.14 + Math.cos(vz * 3.7 - seed) * 0.12;
      pa.setXYZ(i, vx * sx * n, vy * sy * (vy < 0 ? 0.55 : 1.0) * n, vz * sz * n);
    }
    g.computeVertexNormals();
    const rock = new THREE.Mesh(g, mossyRockMat);
    const toeHeight = Math.min(getTerrainHeight(x,z),getTerrainHeight(x-sx*.55,z),
      getTerrainHeight(x+sx*.55,z),getTerrainHeight(x,z-sz*.55),getTerrainHeight(x,z+sz*.55));
    rock.position.set(x,toeHeight,z);
    rock.rotation.y = rng() * Math.PI * 2;
    rock.castShadow = true;
    rock.receiveShadow = true;
    stoneGroup.add(rock);
  };

  // Ring of organic boulders framing the Monet lily pond bank
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rng() * 0.22;
    const rFactor = 0.96 + rng() * 0.22;
    const bx = POND_CENTER_X + Math.cos(a) * POND_RX * rFactor;
    const bz = POND_CENTER_Z + Math.sin(a) * POND_RZ * rFactor;
    if (distToBench(bx,bz) < 1.75 || distToPath(bx, bz) < 1.35 || Math.hypot(bx - pondLanternX, bz - pondLanternZ) < 0.9) continue;
    addMossyBoulder(bx, bz, 0.34 + rng() * 0.36, 0.22 + rng() * 0.24, 0.28 + rng() * 0.34);
  }

  // Low curving rustic dry-stone garden wall cradling the base of the occluding floral hillock!
  const wallPts = [
    new THREE.Vector3(-3.18, 0, 8.2),
    new THREE.Vector3(-3.30, 0, 6.8),
    new THREE.Vector3(-3.12, 0, 5.4),
    new THREE.Vector3(-2.63, 0, 4.4),
  ];
  const wallCurve = new THREE.CatmullRomCurve3(wallPts);
  const wallSamples = wallCurve.getSpacedPoints(5);
  for (let i = 0; i < wallSamples.length - 1; i++) {
    const p0 = wallSamples[i];
    const p1 = wallSamples[i + 1];
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const angle = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    const footing = Math.min(getTerrainHeight(p0.x,p0.z),getTerrainHeight(p1.x,p1.z),getTerrainHeight(mid.x,mid.z));
    place('stone_curb',mid.x,footing,mid.z,angle+Math.PI/2,p0.distanceTo(p1),1,1);
  }
  // Matching low dry-stone edging & classical garden urn framing the left floral border inside the gate
  const leftWallPts = [
    new THREE.Vector3(-5.78, 0, 7.15),
    new THREE.Vector3(-6.05, 0, 5.35),
    new THREE.Vector3(-5.70, 0, 3.35),
    new THREE.Vector3(-4.85, 0, 1.95),
  ];
  const leftWallSamples = new THREE.CatmullRomCurve3(leftWallPts).getSpacedPoints(4);
  for (let i = 0; i < leftWallSamples.length - 1; i++) {
    const p0 = leftWallSamples[i];
    const p1 = leftWallSamples[i + 1];
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const angle = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    const footing = Math.min(getTerrainHeight(p0.x,p0.z),getTerrainHeight(p1.x,p1.z),getTerrainHeight(mid.x,mid.z));
    place('stone_curb',mid.x,footing,mid.z,angle+Math.PI/2,p0.distanceTo(p1),0.92,0.95);
  }
  const leftUrnX = -6.38, leftUrnZ = 4.95;
  const leftUrnY = getTerrainHeight(leftUrnX, leftUrnZ);
  place('urn', leftUrnX, leftUrnY, leftUrnZ, 0.35, 1.12);
  // Subtle low curved stone terrace & classical urn anchoring the rear conservatory glade
  const rearWallPts = [
    new THREE.Vector3(-2.55, 0, -6.95),
    new THREE.Vector3(-0.95, 0, -7.45),
    new THREE.Vector3(0.85, 0, -7.45),
    new THREE.Vector3(2.45, 0, -6.90),
  ];
  const rearWallSamples = new THREE.CatmullRomCurve3(rearWallPts).getSpacedPoints(4);
  for (let i = 0; i < rearWallSamples.length - 1; i++) {
    const p0 = rearWallSamples[i];
    const p1 = rearWallSamples[i + 1];
    const mid = p0.clone().add(p1).multiplyScalar(0.5);
    const angle = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    const footing = Math.min(getTerrainHeight(p0.x,p0.z),getTerrainHeight(p1.x,p1.z),getTerrainHeight(mid.x,mid.z));
    place('stone_curb',mid.x,footing,mid.z,angle+Math.PI/2,p0.distanceTo(p1),0.90,0.92);
  }
  const rearUrnX = -0.35, rearUrnZ = -7.65;
  const rearUrnY = getTerrainHeight(rearUrnX, rearUrnZ);
  place('urn', rearUrnX, rearUrnY, rearUrnZ, 0.12, 1.08);
  root.add(stoneGroup);

  const benchAngle = Math.atan2(POND_CENTER_X-benchX, POND_CENTER_Z-benchZ);
  for (const dx of [-.46,.46]) for (const dz of [-.29,.29]) {
    place('stepping_stone',benchX+dx*Math.cos(benchAngle)+dz*Math.sin(benchAngle),.10,
      benchZ-dx*Math.sin(benchAngle)+dz*Math.cos(benchAngle),benchAngle,.89,1,.86);
  }
  place('bench',benchX,.165,benchZ,benchAngle);
  const archGroup = new THREE.Group();
  archGroup.name = 'BotanicalGardenArchway';
  const archX = -4.42;
  const archZ = 8.85;
  const archY = getTerrainHeight(archX, archZ);
  archGroup.position.set(archX, archY, archZ);
  archGroup.rotation.y = -0.14;

  const archHalfW = 1.42;
  const archSpringY = 2.05;
  const archTopY = 3.55;
  place('archway',archX,archY,archZ,-.14);
  const lamps = [[-5.95,10.95],[-2.75,10.15],[-5.65,6.90],[-2.85,4.90],[-1.35,2.55],[.55,7.65]];
  const litLampIndices = new Set(isCompact ? [2, 3] : [0, 2, 3, 5]);
  const archLanternLights: THREE.PointLight[] = [];
  const glow = createSoftGlowTexture();
  const halos: THREE.Sprite[] = [];
  lamps.forEach(([x,z], idx) => {
    const y=getTerrainHeight(x,z);
    place('lantern',x,y,z);
    if (litLampIndices.has(idx)) {
      const lamp=new THREE.PointLight(0xffba62,5.6,6.8,1.85);
      lamp.position.set(x,y+1.24,z);
      root.add(lamp);
      archLanternLights.push(lamp);
    }
    for (const mist of [false,true]) {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({map:glow,color:mist?0xef9b58:0xffc87c,opacity:mist?.10:.32,depthWrite:false,blending:THREE.AdditiveBlending}));
      halo.position.set(x,y+(mist?.12:1.27),z);
      halo.scale.set(mist?1.15:.90,mist?.29:.90,1);
      root.add(halo);
      halos.push(halo);
    }
  });
  for (const [x,z,emitLight] of [[-8.6,-4.2,true],[5.8,-8.2,false],[pondLanternX,pondLanternZ,true]] as Array<[number,number,boolean]>) {
    const y = getTerrainHeight(x,z);
    place('lantern',x,y,z);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: 0xffc385, opacity: emitLight ? .20 : .26, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    halo.position.set(x,y+1.24,z);
    halo.scale.setScalar(emitLight ? .78 : .96);
    root.add(halo);
    if (emitLight && !isCompact) {
      const light = new THREE.PointLight(0xffb45c,3.4,7.4,1.85);
      light.position.set(x,y+1.24,z);
      root.add(light);
    }
  }
  const archHit = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 3.2),
    new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }),
  );
  archHit.position.set(0, 1.65, 0);
  archHit.userData.interactiveId = 'door';
  archHit.userData.isHitPad = true;
  archGroup.add(archHit);

  root.add(shadowify(archGroup, true, true));

  // =========================================================================
  // 5. OPEN AIRY BOTANICAL PAVILION, PEDESTAL & CLASSICAL STONE URNS AT (0,0,0)
  // =========================================================================
  const pavilion = new THREE.Group();
  pavilion.name = 'SunlitBotanicalPavilion';

  const floorMedallion = new THREE.Mesh(
    new THREE.CylinderGeometry(2.82, 2.94, 0.07, 48),
    new THREE.MeshStandardMaterial({
      map: createMedallionFloorTexture(),
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  floorMedallion.position.y = -0.02;
  floorMedallion.receiveShadow = true;
  pavilion.add(floorMedallion);

  const pavRadius = 2.86;
  const colH = 3.55;
  for (const deg of [30,90,150,210,270,330]) {
    const a=deg*Math.PI/180;
    place('pavilion_column',Math.sin(a)*pavRadius,0,Math.cos(a)*pavRadius,a);
  }
  place('pavilion_dome',0,0,0);
  const urnLocations: Array<[number,number]>=[[-2.18,2.52],[2.18,2.48]];
  for(const [x,z] of urnLocations) place('urn',x,0,z);
  // 7 Delicate Dewdrop Glass Fairy-Lanterns suspended around the pavilion
  const fairyBulbMats: THREE.MeshStandardMaterial[] = [];
  const bulbCount = 7;
  for (let i = 0; i < bulbCount; i++) {
    const deg = 62 + (i / (bulbCount - 1)) * 236;
    const rad = THREE.MathUtils.degToRad(deg);
    const r = pavRadius;
    const bx = Math.sin(rad) * r;
    const bz = Math.cos(rad) * r;
    const by = 3.15 + Math.sin((i / (bulbCount - 1)) * Math.PI) * 0.21;

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, colH - by, 6), brassMat);
    cord.position.set(bx, by + (colH - by) / 2, bz);
    pavilion.add(cord);

    const bMat = new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? 0xfff5db : 0xdff8f0,
      emissive: i % 2 === 0 ? 0xffce74 : 0x82e2c8,
      emissiveIntensity: 0.22,
      roughness: 0.22,
    });
    fairyBulbMats.push(bMat);
    const lantern = new THREE.Mesh(new THREE.LatheGeometry([[0,-.10],[.044,-.077],[.065,-.036],[.068,0],[.054,.039],[.031,.075],[.022,.10]].map(([r,h])=>new THREE.Vector2(r,h)),16), bMat);
    
    lantern.position.set(bx, by, bz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.055, 10), brassMat);
    cap.position.set(bx, by + 0.09, bz);
    pavilion.add(lantern, cap);
  }

  place('pedestal',0,0,0);

  castings.load(
    isCompact ? './models/gate.mobile.glb' : './models/night_sanctuary.opt.glb',
    signal,
    onAssetsUpdated,
    (ratio) => onAssetProgress?.('sanctuary', ratio),
    () => onAssetFailed?.('sanctuary'),
  );

  root.add(shadowify(pavilion, true, true));

  // =========================================================================
  const dummy = new THREE.Object3D();
  loadGLTFWithRetry(
    isCompact ? './models/night_trees.mobile.glb' : './models/night_trees.opt.glb',
    signal,
    ({scene}) => {
      if (signal.aborted) return;
      scene.updateMatrixWorld(true);
      const patchedMats = new Set<THREE.Material>();
      for (const [kind, sites] of Object.entries(treeSites)) {
        const tree = scene.getObjectByName('tree__'+kind);
        if (!(tree instanceof THREE.Mesh)) continue;
        if (tree.material instanceof THREE.MeshStandardMaterial && !patchedMats.has(tree.material)) {
          patchedMats.add(tree.material);
          tree.material.envMapIntensity = 0.78;
          injectBotanicalWind(tree.material, windTime, .055, 1.15, false, true, 5.2);
        }
        const bakedGeo = bakeMeshWorldGeometry(tree);
        // Keep nearby trees together so a single visible crown does not
        // submit the whole ring of woodland behind the camera.
        const groves = new Map<string, number[]>();
        sites.forEach(([x, z], i) => {
          const cell = Math.floor(x / 12) + ',' + Math.floor(z / 12);
          const grove = groves.get(cell);
          if (grove) grove.push(i);
          else groves.set(cell, [i]);
        });
        for (const grove of groves.values()) {
          const batch = new THREE.InstancedMesh(bakedGeo, tree.material, grove.length);
          batch.name = tree.name;
          let maxScale = 0;
          grove.forEach((i, slot) => {
            const [x, z, scale] = sites[i];
            dummy.position.set(x, getTerrainHeight(x, z) - (kind === 'distant_canopy' ? .34 : .07), z);
            dummy.rotation.set(0, i * 2.39, 0);
            dummy.scale.setScalar(scale);
            dummy.updateMatrix();
            batch.setMatrixAt(slot, dummy.matrix);
            maxScale = Math.max(maxScale, scale);
          });
          batch.computeBoundingSphere();
          batch.boundingSphere!.radius += 0.07 * maxScale;
          batch.castShadow = kind !== 'distant_canopy';
          batch.receiveShadow = true;
          root.add(batch);
        }
      }
      onAssetProgress?.('trees', 1);
      onAssetsUpdated?.();
    },
    (evt) => {
      if (signal.aborted) return;
      if (evt.total) onAssetProgress?.('trees', 0.85 * Math.min(1, evt.loaded / evt.total));
    },
    () => {
      if (!signal.aborted) onAssetFailed?.('trees');
    },
  );

  const mistIndices = isCompact ? [0, 2, 5, 8, 11] : Array.from({ length: 13 }, (_, i) => i);
  const mist = mistIndices.map((i) => {
    const a=i*2.4, radius=15+i%4*2;
    const x=i===0?POND_CENTER_X:radius*Math.cos(a);
    const z=i===0?POND_CENTER_Z:radius*Math.sin(a);
    const veil=new THREE.Sprite(new THREE.SpriteMaterial({
      map:glow,color:0x3b678a,opacity:.135,depthWrite:false
    }));
    veil.position.set(x,(i===0?POND_WATER_Y:getTerrainHeight(x,z))+.32+i%3*.25,z);
    veil.scale.set(i===0?6:10+i%3,1+i%3*.35,1);
    root.add(veil);
    return {veil,x};
  });

  const positions:number[]=[], normals:number[]=[], colors:number[]=[], indices:number[]=[];
  const rootColor=new THREE.Color(0x0c1a13), tipColor=new THREE.Color(0x2e5042);
  for(let blade=0;blade<5;blade++){
    const angle=blade*2.4, dx=Math.cos(angle), dz=Math.sin(angle);
    const height=.12+rng()*.12, reach=.072+rng()*.095, start=positions.length/3;
    for(let k=0;k<=3;k++){
      const t=k/3, spread=.020+reach*t*t, width=.020*(1-t)+.0005;
      const color=rootColor.clone().lerp(tipColor,t);
      for(const side of [-1,1]){
        positions.push(dx*spread-dz*width*side,height*(1.65*t-.65*t*t),dz*spread+dx*width*side);
        normals.push(dx*.28,.96,dz*.28);
        colors.push(color.r,color.g,color.b);
      }
      if(k>0){const j=start+2*k;indices.push(j-2,j-1,j,j,j-1,j+1);}
    }
  }
  const tuft=new THREE.BufferGeometry();
  for(const [name,data] of Object.entries({position:positions,normal:normals,color:colors}))
    tuft.setAttribute(name,new THREE.Float32BufferAttribute(data,3));
  tuft.setIndex(indices);
  const grassMat=new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.96});
  injectBotanicalWind(grassMat,windTime,.035,.025,false,true);
  const grass=new THREE.InstancedMesh(tuft,grassMat,isCompact?1450:3200);
  grass.receiveShadow = true;
  for(let i=0;i<grass.count;){
    const radius=22*Math.pow(rng(),.73), angle=rng()*Math.PI*2;
    let x=radius*Math.cos(angle), z=radius*Math.sin(angle);
    if(i%4===0){
      const t=rng(), p=pathCurve2D.getPointAt(t), tangent=pathCurve2D.getTangentAt(t);
      const offset=(0.98+2.1*rng())*(rng()<.5?-1:1);
      x=p.x+offset*tangent.z; z=p.z-offset*tangent.x;
    } else if(i%4===1){
      // Soft velvety grass ring framing the 360° pavilion perimeter so close-up gaps never look like sparse stubble
      const rRing=3.15+Math.pow(rng(),0.78)*6.2, aRing=rng()*Math.PI*2;
      x=rRing*Math.cos(aRing); z=rRing*Math.sin(aRing);
    }
    if(distToBench(x,z)<1.65 || distToPath(x,z)<0.92 || Math.hypot(x,z)<3.10 || pondNormalizedDist(x,z)<1.04) continue;
    dummy.position.set(x,getTerrainHeight(x,z)-.015,z);
    dummy.rotation.set(0,angle,0);
    const scale=.72+.61*rng();
    dummy.scale.set(scale,scale*(1-.89*THREE.MathUtils.smoothstep(Math.hypot(x,z),14,22)),scale);
    dummy.updateMatrix();
    grass.setMatrixAt(i++,dummy.matrix);
  }
  grass.instanceMatrix.needsUpdate = true;
  grass.computeBoundingSphere();
  root.add(grass);

  const floraGroup = new THREE.Group();
  floraGroup.name = 'BlueHourBorders';
  root.add(floraGroup);
  const SPECIES_TINTS = {
    hydrangea_bush: [0xc4d5ff,0xcbd3fb], fern_frond_clump:[0x86af9b],
    foliage_bush:[0x719d89], wax_mist:[0xe5dfd1], wisteria_drape:[0xd8dcff],
    delphinium_blue_clump:[0xbdcffa], delphinium_white_clump:[0xcbdbdf],
    lavender_bush:[0xc0b8ec,0xb8c2f0], bellflower_spire:[0xb8cef5,0xc5ccf7],
    tulip_cream_tuft:[0xe5e3d6,0xdbe5df], scabiosa_cloud:[0xb9deda,0xc2dcf2],
    daisy_clump:[0xdbe3e6], rose_shrub:[0xcbe1db,0xd7e3ee],
  };
  type SpeciesKey = keyof typeof SPECIES_TINTS;

  interface FlowerPlacement {
    species: SpeciesKey;
    x: number;
    y: number;
    z: number;
    rotX: number;
    rotY: number;
    rotZ: number;
    sx: number;
    sy: number;
    sz: number;
    tintHex: number;
  }

  const placementsBySpecies = new Map<SpeciesKey, FlowerPlacement[]>();
  const addPlant = (
    species: SpeciesKey,
    x: number,
    z: number,
    scale: number,
    yOverride?: number,
    rotX = 0,
    rotZ = 0,
    tint?: number,
  ) => {
    const arr = placementsBySpecies.get(species) ?? [];
    const tints = SPECIES_TINTS[species];
    const tintHex = tint ?? tints[Math.floor(rng() * tints.length)];
    const xzVar = 0.88 + rng() * 0.24;
    const yVar = 0.86 + rng() * 0.28;
    arr.push({
      species,
      x,
      y: yOverride !== undefined ? yOverride : getTerrainHeight(x, z) - 0.03,
      z,
      rotX: rotX + (rng() - 0.5) * 0.16,
      rotY: rng() * Math.PI * 2,
      rotZ: rotZ + (rng() - 0.5) * 0.16,
      sx: scale * xzVar,
      sy: scale * yVar,
      sz: scale * (0.88 + rng() * 0.24),
      tintHex,
    });
    placementsBySpecies.set(species, arr);
  };

  // Elliptical colonies follow the stone bend and leave open intervals between beds.
  function drift(species:SpeciesKey,x:number,z:number,rx:number,rz:number,count:number,scale:number,tint?:number){
    const n=Math.round(count*(isCompact?.56:1));
    for(let i=0;i<n;i++){
      const a=i*2.39996, radius=Math.sqrt((i+.5)/n);
      const px=x+rx*radius*Math.cos(a), pz=z+rz*radius*Math.sin(a);
      if(distToBench(px,pz)<1.65 || distToPath(px,pz)<1.18 || Math.hypot(px,pz)<3.1 || pondNormalizedDist(px,pz)<1.04) continue;
      if(Math.hypot(px-leftUrnX,pz-leftUrnZ)<0.58 || Math.hypot(px-rearUrnX,pz-rearUrnZ)<0.58 || Math.hypot(px+8.6,pz+4.2)<0.75) continue;
      addPlant(species,px,pz,scale*(1+.07*Math.sin(a)),undefined,0,0,tint);
    }
  }
  for(const [x,z] of lamps){
    drift('fern_frond_clump',x,z,.98,.75,16,.75);
    drift('wax_mist',x+.32,z-.15,.42,.41,5,.70);
  }
  for(const [x,z,rx,rz] of [
      [-7.7,8.8,1.65,1.22],[-2.25,6.05,1.68,1.25],[-2.5,9.2,.98,.77],
      [-4.3,-3.5,2.3,1.25],[2.8,-4,2.5,1.3],[7.8,6.1,1.32,1.04]]){
    drift('hydrangea_bush',x,z,rx,rz,33,1.23);
    drift('fern_frond_clump',x,z+rz,rx,.71,20,.96);
    if(z<7) drift(x<0?'delphinium_blue_clump':'delphinium_white_clump',x,z-rz,rx,.52,12,1.37);
  }
  // Airy, breathable left-wing botanical vignettes (varied species + open mossy intervals, zero heavy hydrangea wall!)
  // 1) Classical urn pocket: wispy wax-mist & scabiosa spilling from the urn, edged by French lavender & moonlight tulips
  addPlant('scabiosa_cloud', leftUrnX, leftUrnZ, 0.72, leftUrnY + 0.60);
  addPlant('wax_mist', leftUrnX + 0.06, leftUrnZ - 0.05, 0.66, leftUrnY + 0.64);
  drift('lavender_bush',-6.55,5.55,1.35,1.20,10,.96);
  drift('tulip_cream_tuft',-5.95,4.35,1.05,0.95,8,.88);
  drift('fern_frond_clump',-6.45,5.05,1.45,1.35,10,.84);
  // 2) Open Monet meadow glade between the curve and pavilion left: swaying bellflowers, scabiosa, starry daisies & pale roses
  drift('bellflower_spire',-6.75,2.45,1.65,1.35,9,1.08);
  drift('scabiosa_cloud',-6.05,1.85,1.55,1.25,9,.94);
  drift('daisy_clump',-5.65,3.05,1.35,1.15,9,.82);
  drift('rose_shrub',-5.55,-0.55,1.35,1.15,7,.96);
  drift('fern_frond_clump',-6.35,1.15,1.75,1.45,10,.86);
  // 3) Quiet weeping-tree & mid-left lantern understory: soft dark foliage with airy white delphinium & lavender catching warm glow
  drift('foliage_bush',-8.85,1.25,1.85,1.55,11,1.12,0x7da493);
  drift('lavender_bush',-8.25,-1.85,1.65,1.40,9,.98);
  drift('delphinium_white_clump',-8.45,-2.65,1.55,1.20,7,1.26);
  drift('bellflower_spire',-7.45,-4.45,1.55,1.25,7,1.06);
  drift('fern_frond_clump',-8.35,-1.25,1.95,1.65,11,.92);
  // 4) Rear conservatory sanctuary glade (closes the dead-center 5m hole behind the pavilion with airy varied perennials!)
  addPlant('scabiosa_cloud', rearUrnX, rearUrnZ, 0.74, rearUrnY + 0.58);
  addPlant('wax_mist', rearUrnX + 0.06, rearUrnZ - 0.05, 0.68, rearUrnY + 0.63);
  drift('rose_shrub',-0.35,-4.55,2.15,1.15,8,1.00);
  drift('tulip_cream_tuft',-1.25,-5.15,1.75,1.05,9,.90);
  drift('scabiosa_cloud',0.85,-5.05,1.85,1.10,10,.96);
  drift('daisy_clump',-0.25,-4.25,2.25,1.10,11,.84);
  drift('fern_frond_clump',-0.25,-5.35,2.65,1.35,16,.94);
  // Stepped mid-rear perennial backdrop behind the low stone terrace arc leading into the weeping willow & woodland
  drift('lavender_bush',-0.85,-8.35,2.35,1.15,11,1.02);
  drift('bellflower_spire',0.65,-8.45,2.45,1.20,10,1.12);
  drift('delphinium_white_clump',-0.25,-9.35,2.65,1.10,9,1.34);
  drift('foliage_bush',-0.25,-9.15,3.15,1.35,15,1.28,0x7da493);
  // 5) Right-of-pavilion connecting border so full 360° orbit stays equally lush & breathable
  drift('lavender_bush',4.85,-0.85,1.55,1.35,9,.96);
  drift('bellflower_spire',5.25,0.95,1.50,1.30,8,1.06);
  drift('tulip_cream_tuft',4.45,1.65,1.30,1.10,7,.88);
  drift('daisy_clump',4.65,0.15,1.45,1.25,9,.82);
  drift('fern_frond_clump',5.05,0.15,1.75,1.55,11,.88);
  for(const [x,z] of [[-8.2,12.2],[-7.4,4.2],[1.5,11.3],[6.5,11],[7,2],[-6,-4],[3,-6]]){
    drift('foliage_bush',x,z,1.95,1.2,20,1.05);
    drift('fern_frond_clump',x,z+.8,1.75,.88,13,.84);
  }
  for (const [x0,z0,x1,z1] of [
      [-8,4,-13,-6],[-13,-6,-2,-10],[-2.4,-10.2,3.4,-10.8],[-14.2,0.5,-10.2,-9.2],
      [3,-11,13,-4],[13,-4,10,12]]) {
    const steps=Math.ceil(Math.hypot(x1-x0,z1-z0)/1.1);
    for(let j=0;j<steps;j++){
      const t=j/steps;
      const x=x0+(x1-x0)*t+.34*Math.sin(j*.7), z=z0+(z1-z0)*t;
      if(Math.hypot(x+8.6,z+4.2)<1.15) continue;
      addPlant('foliage_bush',x,z,3.10+.48*rng());
      addPlant('fern_frond_clump',x*.94,z*.94,.97);
      if(j%3===1) addPlant('hydrangea_bush',x*.97,z*.97,2.05,undefined,0,0,0x96bce4);
      if(j%3===0) addPlant('delphinium_blue_clump',x*1.07,z*1.07,2.32);
    }
  }
  // Let the woodland floor spill downhill beyond each copse's silhouette.
  for(const [tx,tz,scale] of treeSites.distant_canopy){
    const facing=Math.atan2(-5.75-tx,13-tz);
    for(let j=0;j<11;j++){
      const a=facing+(j-5)*.29, radius=scale*(2.15+.45*Math.cos(j*2.4));
      const x=tx+radius*Math.sin(a), z=tz+radius*Math.cos(a);
      addPlant('foliage_bush',x,z,2.3*scale,undefined,0,0,0x85ab9a);
      if(j%2===1) addPlant('fern_frond_clump',x,z+.25,1.6*scale);
    }
  }
  for (const [x,z,size] of [[-2.74,5.70,2.12],[-2.53,6.22,2.45],[-2.17,5.32,2.13]]) {
    addPlant('hydrangea_bush',x,z,size);
  }
  for(const side of [-1,1]){
    const offset=side*1.61;
    const x=archX+offset*Math.cos(-.14), z=archZ-offset*Math.sin(-.14);
    addPlant('hydrangea_bush',x,z,1.13);
    addPlant('foliage_bush',x,z,.61,archY+.80);
  }
  for(let i=0;i<23;i++){
    const a=i*Math.PI/22, offset=archHalfW*Math.cos(a);
    addPlant('wisteria_drape',archX+offset*Math.cos(-.14),archZ-offset*Math.sin(-.14),
      .46+.25*rng(),archY+archSpringY+(archTopY-archSpringY)*Math.sin(a));
  }
  for(let i=0;i<12;i++){
    const a=.68+i*.45;
    addPlant('wisteria_drape',Math.sin(a)*pavRadius,Math.cos(a)*pavRadius,.67,colH-.09);
  }
  loadGLTFWithRetry(
    isCompact ? './models/garden_flora.mobile.glb' : './models/garden_flora.opt.glb',
    signal,
    (gltf) => {
      if(signal.aborted) return;
      gltf.scene.updateMatrixWorld(true);
      const speciesMeshes = new Map<string, THREE.Mesh>();
      gltf.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          const rawKey = obj.name.startsWith('garden__')
            ? obj.name
            : obj.parent?.name.startsWith('garden__')
            ? obj.parent.name
            : obj.name;
          const cleanName = rawKey.replace(/^garden__/, '').replace(/\.\d+$/, '');
          if (!speciesMeshes.has(cleanName)) {
            speciesMeshes.set(cleanName, obj);
          }
        }
      });

      let baseMat: THREE.MeshStandardMaterial | null = null;
      for (const m of speciesMeshes.values()) {
        const candidate = Array.isArray(m.material) ? m.material[0] : m.material;
        if (candidate instanceof THREE.MeshStandardMaterial) {
          baseMat = candidate.clone();
          break;
        }
      }

      const makeGardenMat = (hanging: boolean) => {
        const mat = baseMat
          ? baseMat.clone()
          : new THREE.MeshStandardMaterial({
              color: 0xffffff,
              vertexColors: true,
              roughness: 0.62,
              metalness: 0.0,
            });
        mat.vertexColors = true;
        mat.roughness = 0.62;
        mat.metalness = 0.0;
        mat.side = THREE.DoubleSide;
        mat.envMapIntensity = 0.24;
        injectBotanicalWind(mat, windTime, hanging ? 0.085 : 0.068, 0.05, hanging);
        return mat;
      };

      const uprightGardenMat = makeGardenMat(false);
      const hangingGardenMat = makeGardenMat(true);
      const instDummy = new THREE.Object3D();
      const tintColor = new THREE.Color();

      const shadowCastingFlora = new Set<SpeciesKey>([
        'hydrangea_bush',
        'foliage_bush',
        'delphinium_blue_clump',
        'delphinium_white_clump',
        'rose_shrub',
      ]);
      for (const [speciesKey, list] of placementsBySpecies.entries()) {
        const src = speciesMeshes.get(speciesKey);
        if (!src || list.length === 0) continue;

        const geo = bakeMeshWorldGeometry(src);
        const mat = speciesKey === 'wisteria_drape' ? hangingGardenMat : uprightGardenMat;
        // A single bounding sphere around a meadow-wide species keeps its
        // entire population in the draw even when only one bed is on screen.
        const beds = new Map<string, FlowerPlacement[]>();
        for (const plant of list) {
          const key = list.length >= 40
            ? Math.floor(plant.x / 7) + ',' + Math.floor(plant.z / 7)
            : 'all';
          const bed = beds.get(key);
          if (bed) bed.push(plant);
          else beds.set(key, [plant]);
        }
        for (const bed of beds.values()) {
          const inst = new THREE.InstancedMesh(geo, mat, bed.length);
          inst.name = `Instanced_${speciesKey}`;
          inst.castShadow = shadowCastingFlora.has(speciesKey);
          inst.receiveShadow = true;
          bed.forEach((p, i) => {
            instDummy.position.set(p.x, p.y, p.z);
            instDummy.rotation.set(p.rotX, p.rotY, p.rotZ);
            instDummy.scale.set(p.sx, p.sy, p.sz);
            instDummy.updateMatrix();
            inst.setMatrixAt(i, instDummy.matrix);
            tintColor.setHex(p.tintHex);
            inst.setColorAt(i, tintColor);
          });
          inst.computeBoundingSphere();
          // Include shader-driven movement at the edge of the camera frustum.
          inst.boundingSphere!.radius += 0.5;
          floraGroup.add(inst);
        }
      }
      onAssetProgress?.('flora', 1);
      onAssetsUpdated?.();
    },
    (evt) => {
      if (signal.aborted) return;
      if (evt.total) onAssetProgress?.('flora', 0.85 * Math.min(1, evt.loaded / evt.total));
    },
    (err) => {
      if (!signal.aborted) onAssetFailed?.('flora');
      console.error('[MonetGarden] Failed to load garden_flora.glb:', err);
    },
  );

  // =========================================================================
  // 9. VOLUMETRIC GOLDEN-HOUR TYNDALL SUNBEAMS
  // =========================================================================
  const sunbeams = buildSunbeamShafts();
  root.add(sunbeams.group);

  // =========================================================================
  // 10. BALANCED GOLDEN-HOUR RAKING LIGHTING (ZERO BLOWN-OUT TOP GLARE!)
  // =========================================================================
  // Restrained sky-to-moss hemisphere ambient so foliage shadows stay velvety & sculptural
  const hemiLight = new THREE.HemisphereLight(0xaad4ff, 0x325248, .78);
  root.add(hemiLight);

  // Low golden-hour side-raking sunlight (elevation ~20deg instead of harsh overhead noon!)
  const sunLight = new THREE.DirectionalLight(0x8ac2ff, 1.14);
  sunLight.position.set(14.5, 6.2, -10.2);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(isCompact ? 1024 : 2048, isCompact ? 1024 : 2048);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 56;
  sunLight.shadow.camera.left = -23;
  sunLight.shadow.camera.right = 23;
  sunLight.shadow.camera.top = 23;
  sunLight.shadow.camera.bottom = -23;
  sunLight.shadow.bias = -0.0004;
  sunLight.shadow.normalBias = 0.024;
  root.add(sunLight);

  // Gentle low-angle front bounce so hero bouquet petals read richly without washing out top petals
  const frontFill = new THREE.DirectionalLight(0xfff1dc, .34);
  frontFill.position.set(-5.2, 2.8, 9.2);
  root.add(frontFill);

  // Cool cerulean twilight rim for subtle depth separation
  const skyRim = new THREE.DirectionalLight(0x9ad3ff, .84);
  skyRim.position.set(-6.0, 4.6, -8.4);
  root.add(skyRim);

  // Soft intimate pavilion warm lamp (gentle off-axis fill, never bleaching overhead!)
  const sanctuaryGlow = new THREE.SpotLight(0xffdfb4, 6.2, 7, .48, .90, 2);
  sanctuaryGlow.position.set(2.15, 3.65, 2.75);
  sanctuaryGlow.target.position.set(0,1.68,0);
  root.add(sanctuaryGlow.target);
  root.add(sanctuaryGlow);

  const cupolaGlow = new THREE.PointLight(0xffcf88, 1.15, 6.5, 2);
  cupolaGlow.position.set(0, 3.65, 0);
  root.add(cupolaGlow);

  let doorHoverBoost = 0;

  return {
    root,
    doorHitMeshes: [archHit],
    loadPavilion() {
      if (isCompact) castings.load('./models/pavilion.mobile.glb', signal, onAssetsUpdated);
    },
    propHitMeshes: [],
    setDoorOpen(_progress: number) {
      // Open floral garden archway
    },
    setDoorHover(hovered: boolean) {
      doorHoverBoost = hovered ? 1 : 0;
    },
    triggerProp(_prop: PropId) {
      return new THREE.Vector3();
    },
    updateLighting(litRatio: number, elapsed: number, _dt: number, isFinale: boolean) {
      const r = Math.max(0, Math.min(1, litRatio));
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.55);

      windTime.value = elapsed;
      mist.forEach(({veil,x},i) => {
        veil.position.x = x + .48*Math.sin(elapsed*.047+i);
        veil.material.opacity = .135 + .014*Math.sin(elapsed*.18+i);
      });
      skyDome.uniforms.uTime.value = elapsed;
      waterPond.uniforms.uTime.value = elapsed;
      waterPond.uniforms.uLitRatio.value = r;
      sunbeams.uniforms.uTime.value = elapsed;

      sunLight.intensity = 1.14+r*.24;
      hemiLight.intensity = .78+r*.18;
      frontFill.intensity = .34+r*.08;
      skyRim.intensity = .84+r*.36;
      sanctuaryGlow.intensity = 6.2 + r*1.4;
      cupolaGlow.intensity = 1.35 + r * 1.15 + (isFinale ? 0.45 : 0);
      sunbeams.uniforms.uOpacity.value=.006+r*.004;
      const litBulbs = Math.round(r * bulbCount);
      fairyBulbMats.forEach((mat, idx) => {
        const on = idx < litBulbs || isFinale;
        mat.emissiveIntensity = on ? 0.78 + pulse * 0.20 : 0.14;
      });

      for (const m of castings.glass) m.emissiveIntensity=2.45+doorHoverBoost*.24+pulse*.13;
      archLanternLights.forEach((l,i)=>{l.intensity=5.6+r*.9+.17*Math.sin(elapsed*1.1+i);});
      halos.forEach((h,i)=>{h.material.opacity=(i%2?.074:.22)+.018*Math.sin(elapsed*1.05+i);});
    },
  };
}
