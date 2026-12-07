import * as THREE from 'three';
import type { SceneStage } from '../types';

export interface GuidingButterflyHandle {
  root: THREE.Group;
  hitMesh: THREE.Mesh;
  setHovered: (hovered: boolean) => void;
  setFlowerTarget: (worldPos: THREE.Vector3 | null) => void;
  getWorldPosition: (target: THREE.Vector3) => THREE.Vector3;
  update: (
    elapsed: number,
    dt: number,
    stage: SceneStage,
    journeyProgress: number,
    litRatio: number,
  ) => void;
}

/**
 * Hand-painted porcelain-ivory to glacier-blue & celadon-mint botanical lily petal texture
 * echoing the real Blender-sculpted hero bouquet inside the pavilion.
 */
function createBouquetPetalTexture(): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  // Soft translucent ivory-cream heart blooming into porcelain sky-blue & pale mint edges
  const grad = ctx.createRadialGradient(s * 0.5, s * 0.78, 18, s * 0.5, s * 0.48, s * 0.62);
  grad.addColorStop(0.0, '#d8f0dc'); // tender celadon base
  grad.addColorStop(0.28, '#f8f6ee'); // creamy porcelain white center
  grad.addColorStop(0.68, '#dceeff'); // soft ice cerulean mid-rim
  grad.addColorStop(0.90, '#8ec6f7'); // bouquet blue-lily porcelain edge
  grad.addColorStop(1.0, '#6aaae8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Delicate botanical parallel-arching petal veins
  ctx.lineCap = 'round';
  for (let i = -7; i <= 7; i++) {
    const frac = i / 7;
    const startX = s * 0.5 + frac * 22;
    const ctrlX = s * 0.5 + frac * 175;
    const endX = s * 0.5 + frac * 135;
    ctx.strokeStyle = i === 0 ? 'rgba(136, 198, 232, 0.42)' : 'rgba(148, 206, 238, 0.24)';
    ctx.lineWidth = i === 0 ? 3.2 : 1.6;
    ctx.beginPath();
    ctx.moveTo(startX, s * 0.96);
    ctx.quadraticCurveTo(ctrlX, s * 0.48, endX, s * 0.04);
    ctx.stroke();
  }

  // Luminous pearlescent edge highlight
  const edge = ctx.createLinearGradient(0, 0, 0, s);
  edge.addColorStop(0.0, 'rgba(255, 254, 248, 0.45)');
  edge.addColorStop(0.25, 'rgba(255, 254, 248, 0.0)');
  edge.addColorStop(1.0, 'rgba(204, 242, 224, 0.18)');
  ctx.fillStyle = edge;
  ctx.fillRect(0, 0, s, s);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Whisper-soft radial dew glow texture for drifting stardust motes & subtle petal moonlight aura.
 */
function createDewGlowTexture(): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0.0, 'rgba(255, 253, 244, 1.0)');
  g.addColorStop(0.25, 'rgba(216, 245, 255, 0.65)');
  g.addColorStop(0.62, 'rgba(154, 222, 245, 0.15)');
  g.addColorStop(1.0, 'rgba(154, 222, 245, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Parametric high-craft 3D sculpted lily/tulip petal geometry with natural spoon camber,
 * graceful tapered tip curl, and soft organic ruffled margins.
 */
function createSculptedPetalGeometry(length = 0.21, maxHalfWidth = 0.082): THREE.BufferGeometry {
  const segU = 16; // lengthwise from base (0) to tip (1)
  const segV = 10; // across width (-1 to +1)
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU; // 0 = base, 1 = tip
    // Graceful botanical lily-petal silhouette profile
    const widthProfile = Math.sin(Math.pow(u, 0.72) * Math.PI) * (0.94 + 0.14 * Math.sin(u * Math.PI * 2));
    const halfW = maxHalfWidth * widthProfile;
    // Longitudinal graceful arch (lifts up slightly in middle, gentle graceful reflex tip)
    const archY = Math.sin(u * Math.PI) * 0.026 - Math.pow(Math.max(0, u - 0.62), 2) * 0.09;
    const zPos = (u - 0.48) * length;

    for (let iv = 0; iv <= segV; iv++) {
      const vFrac = iv / segV; // 0..1
      const v = vFrac * 2 - 1; // -1..+1
      const x = v * halfW;
      // Transverse spoon-cup curve + delicate natural edge ruffle
      const cup = (v * v) * 0.024 * Math.sin(u * Math.PI);
      const ruffle = Math.sin(u * Math.PI * 3.0) * (v * v * v * v) * 0.007;
      const y = archY + cup + ruffle;

      positions.push(x, y, zPos);
      uvs.push(vFrac, 1 - u);
    }
  }

  const stride = segV + 1;
  for (let iu = 0; iu < segU; iu++) {
    for (let iv = 0; iv < segV; iv++) {
      const a = iu * stride + iv;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Synchronized S-curve breeze path from the Meadow Entrance through the classical archway,
// sweeping around the tall hydrangea bend, and returning gracefully to the hero bouquet!
const GUIDE_FLIGHT_POINTS = [
  new THREE.Vector3(-4.75, 1.72, 10.65), // 0.00 - Drifting gracefully in front of the archway
  new THREE.Vector3(-4.42, 2.02, 8.85),  // 0.16 - Gliding through the living wisteria archway
  new THREE.Vector3(-4.52, 1.72, 6.45),  // 0.34 - Skimming over stepping stones & hydrangeas
  new THREE.Vector3(-3.45, 1.88, 4.35),  // 0.52 - Sweeping around the hidden floral bend
  new THREE.Vector3(-1.55, 2.10, 3.05),  // 0.68 - Entering the moonlit glasshouse glade
  new THREE.Vector3(0.45, 2.42, 1.65),   // 0.82 - Curling warmly toward the revealed bouquet
  new THREE.Vector3(0.82, 2.38, -0.35),  // 0.92 - Wrapping softly around the upper blooms
  new THREE.Vector3(0.68, 2.28, 0.52),   // 1.00 - Orbiting serenely beside the bouquet ribbon
];

/**
 * Whisper-thin translucent moonlight breeze thread echoing the silk ribbon's wind current.
 */
interface BreezeFilament {
  mesh: THREE.Mesh;
  posAttr: THREE.BufferAttribute;
  uniforms: { uTime: { value: number }; uHover: { value: number }; uFlow: { value: number } };
}

function createBreezeFilament(segments: number): BreezeFilament {
  const positions = new Float32Array(segments * 2 * 3);
  const uvs = new Float32Array(segments * 2 * 2);
  const indices: number[] = [];
  for (let i = 0; i < segments; i++) {
    const u = i / (segments - 1);
    uvs[i * 4 + 0] = u;
    uvs[i * 4 + 1] = 0;
    uvs[i * 4 + 2] = u;
    uvs[i * 4 + 3] = 1;
    if (i < segments - 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    }
  }
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const uniforms = { uTime: { value: 0 }, uHover: { value: 0 }, uFlow: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHover;
      uniform float uFlow;
      varying vec2 vUv;
      void main() {
        float across = abs(vUv.y - 0.5) * 2.0;
        float thread = pow(max(0.0, 1.0 - across), 2.8);
        // Detached from the hero petal: fades in gently behind the leading petal and dissolves smoothly
        float fade = smoothstep(0.08, 0.24, vUv.x) * pow(max(0.0, 1.0 - vUv.x), 1.9);
        float wave = 0.72 + 0.28 * sin(vUv.x * 16.0 - uTime * 3.2);
        vec3 col = mix(vec3(0.78, 0.95, 1.0), vec3(1.0, 0.89, 0.68), vUv.x) * wave;
        gl_FragColor = vec4(col, thread * fade * (0.08 + uFlow * 0.20 + uHover * 0.03));
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, posAttr, uniforms };
}

/**
 * Plan C: Drifting Moonlight Silk Ribbon & Luminous Bouquet Petal (月光丝带与孤瓣花灵).
 * Keeps the exact `buildGuidingButterfly` / `GuidingButterflyHandle` API for seamless drop-in.
 */
export function buildGuidingButterfly(): GuidingButterflyHandle {
  const root = new THREE.Group();
  root.name = 'GuidingSilkRibbonSystem';

  const guideCurve = new THREE.CatmullRomCurve3(GUIDE_FLIGHT_POINTS, false, 'catmullrom', 0.45);

  const actor = new THREE.Group();
  actor.name = 'GuidingPetalRibbonActor';
  actor.position.copy(GUIDE_FLIGHT_POINTS[0]);
  root.add(actor);

  const petalTex = createBouquetPetalTexture();
  const glowTex = createDewGlowTexture();

  // =========================================================================
  // 1. HERO SCULPTED BOUQUET PETAL (Porcelain-ivory & moonlit glacier-blue lily petal)
  // =========================================================================
  const heroPetalMat = new THREE.MeshPhysicalMaterial({
    map: petalTex,
    emissiveMap: petalTex,
    emissive: new THREE.Color(0xa6ddff),
    emissiveIntensity: 0.42,
    roughness: 0.34,
    metalness: 0.02,
    sheen: 0.75,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color(0xc8f4ea),
    iridescence: 0.32,
    iridescenceThicknessRange: [140, 320],
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
  });

  const petalPivot = new THREE.Group();
  const heroPetalMesh = new THREE.Mesh(createSculptedPetalGeometry(0.135, 0.056), heroPetalMat);
  petalPivot.add(heroPetalMesh);
  actor.add(petalPivot);

  // Subtle whisper-soft moonlight glow behind the petal so it stays effortlessly readable in blue-hour shadows
  const petalAuraMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xbce8ff,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const petalAura = new THREE.Sprite(petalAuraMat);
  petalAura.scale.setScalar(0.46);
  actor.add(petalAura);

  // =========================================================================
  // 2. FIVE STAGGERED COMPANION BOUQUET PETALS DANCING IN THE BREEZE WAKE
  // =========================================================================
  const makeCompanionMat = (tintHex: number, emissiveHex: number, emissiveInt: number) => {
    const m = heroPetalMat.clone();
    m.color.setHex(tintHex);
    m.emissive.setHex(emissiveHex);
    m.emissiveIntensity = emissiveInt;
    return m;
  };

  const companionPetals = [
    { mesh: new THREE.Mesh(createSculptedPetalGeometry(0.108, 0.042), makeCompanionMat(0xdbf0ff, 0x86cfff, 0.34)), histIdx: 7, offsetAngle: 0.6, offsetRad: 0.12, spinSpeed: 1.45, liftPhase: 0.4 },
    { mesh: new THREE.Mesh(createSculptedPetalGeometry(0.092, 0.036), makeCompanionMat(0xd9f5e3, 0x98ebc8, 0.32)), histIdx: 15, offsetAngle: 2.1, offsetRad: 0.15, spinSpeed: -1.18, liftPhase: 1.8 },
    { mesh: new THREE.Mesh(createSculptedPetalGeometry(0.082, 0.032), makeCompanionMat(0xf5f7ec, 0xcbe8ff, 0.30)), histIdx: 24, offsetAngle: 3.7, offsetRad: 0.18, spinSpeed: 1.05, liftPhase: 3.1 },
    { mesh: new THREE.Mesh(createSculptedPetalGeometry(0.072, 0.029), makeCompanionMat(0xd4f6ee, 0x8ce5d4, 0.32)), histIdx: 34, offsetAngle: 5.0, offsetRad: 0.14, spinSpeed: -1.35, liftPhase: 4.5 },
    { mesh: new THREE.Mesh(createSculptedPetalGeometry(0.098, 0.038), makeCompanionMat(0xe0eeff, 0x9ac8f8, 0.30)), histIdx: 44, offsetAngle: 4.2, offsetRad: 0.20, spinSpeed: 0.88, liftPhase: 5.6 },
  ];
  companionPetals.forEach((cp) => {
    cp.mesh.position.copy(GUIDE_FLIGHT_POINTS[0]);
    root.add(cp.mesh);
  });

  // =========================================================================
  // 3. FLOWING 3D SATIN-SILK BOUQUET RIBBON + WHISPER BREEZE FILAMENT
  // =========================================================================
  const RIBBON_SEGMENTS = 56;
  const breezeFilament = createBreezeFilament(RIBBON_SEGMENTS);
  const breezeFilamentB = createBreezeFilament(RIBBON_SEGMENTS);
  root.add(breezeFilament.mesh, breezeFilamentB.mesh);

  // Generous invisible hit sphere for effortless desktop & mobile tapping
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.56, 12, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.userData.interactiveId = 'butterfly';
  hitMesh.userData.isHitPad = true;
  actor.add(hitMesh);

  // =========================================================================
  // 4. RESTRAINED MOONLIT DEW & POLLEN MOTES SHEDDING OFF THE SILK RIBBON
  // =========================================================================
  const TRAIL_COUNT = 28;
  const trailPos = new Float32Array(TRAIL_COUNT * 3);
  const trailCol = new Float32Array(TRAIL_COUNT * 4);
  const trailAge = new Float32Array(TRAIL_COUNT);
  const trailLife = new Float32Array(TRAIL_COUNT);
  const trailVel = Array.from({ length: TRAIL_COUNT }, () => new THREE.Vector3());
  for (let i = 0; i < TRAIL_COUNT; i++) {
    trailPos[i * 3 + 1] = -999;
    trailAge[i] = 99;
    trailLife[i] = 1.6;
  }

  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
  const trailColAttr = new THREE.BufferAttribute(trailCol, 4);
  trailGeo.setAttribute('color', trailColAttr);

  const trailMat = new THREE.PointsMaterial({
    size: 0.056,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  trailMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <logdepthbuf_vertex>',
      'gl_PointSize = min(gl_PointSize, 5.5);\n#include <logdepthbuf_vertex>',
    );
  };
  const trailPoints = new THREE.Points(trailGeo, trailMat);
  trailPoints.frustumCulled = false;
  root.add(trailPoints);

  let trailCursor = 0;
  let trailAccum = 0;
  let ribbonAccum = 0;
  let hovered = false;
  let hoverBlend = 0;
  let inspectFade = 1;
  let flowBlend = 0;
  const flowerTarget = new THREE.Vector3();
  let hasFlowerTarget = false;
  let lastStage: SceneStage = 'outside';

  const desiredPos = new THREE.Vector3().copy(GUIDE_FLIGHT_POINTS[0]);
  const prevPos = new THREE.Vector3().copy(GUIDE_FLIGHT_POINTS[0]);
  const moveDir = new THREE.Vector3(0, 0, -1);
  const lookMatrix = new THREE.Matrix4();
  const targetQuat = new THREE.Quaternion();
  const upRef = new THREE.Vector3(0, 1, 0);
  const zeroVec = new THREE.Vector3();

  const tangentVec = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const trailPalette = [new THREE.Color(0xfff1cc), new THREE.Color(0xbceeff), new THREE.Color(0xc5f5df)];

  const breezeHistory = Array.from({ length: RIBBON_SEGMENTS }, (_, i) =>
    new THREE.Vector3(GUIDE_FLIGHT_POINTS[0].x, GUIDE_FLIGHT_POINTS[0].y, GUIDE_FLIGHT_POINTS[0].z + i * 0.025),
  );
  const resetRibbonHistory = (origin: THREE.Vector3) => {
    for (let i = 0; i < breezeHistory.length; i++) {
      breezeHistory[i].set(origin.x, origin.y - i * 0.003, origin.z + i * 0.028);
    }
  };
  resetRibbonHistory(GUIDE_FLIGHT_POINTS[0]);
  const updateSilkRibbons = (headPos: THREE.Vector3, elapsed: number, dt: number, isMovingFast: boolean, pushStep: boolean) => {
    if (pushStep) for (let i = breezeHistory.length - 1; i > 0; i--) breezeHistory[i].copy(breezeHistory[i - 1]);
    breezeHistory[0].copy(headPos);
    const positions = breezeFilament.posAttr.array as Float32Array;
    const positionsB = breezeFilamentB.posAttr.array as Float32Array;
    const count = breezeHistory.length;
    const drift = isMovingFast ? 0.12 : 0.34;
    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const point = breezeHistory[i];
      if (i > 0) {
        point.x += Math.sin(elapsed * 1.5 - u * 5.1) * drift * u * dt;
        point.y += Math.cos(elapsed * 1.7 - u * 4.3) * drift * u * dt;
      }
      const previous = breezeHistory[Math.max(0, i - 1)];
      const next = breezeHistory[Math.min(count - 1, i + 1)];
      tangentVec.subVectors(previous, next);
      if (tangentVec.lengthSq() < 1e-6) tangentVec.set(0, 0, -1);
      else tangentVec.normalize();
      sideVec.set(-tangentVec.z, 0, tangentVec.x);
      if (sideVec.lengthSq() < 1e-6) sideVec.set(1, 0, 0);
      else sideVec.normalize();
      const halfWidth = 0.011 * (1 - u * 0.80) * (1 + flowBlend * 0.55);
      // Offset the two sheer wind wisps slightly outward in a lazy spiral so neither glues onto the petal
      const spiralA = u * 5.2 - elapsed * 1.9;
      const offA = 0.055 * Math.sin(Math.min(1, u * 1.15) * Math.PI);
      const ax = point.x + sideVec.x * Math.cos(spiralA) * offA;
      const ay = point.y + Math.sin(spiralA) * offA * 0.55;
      const az = point.z + sideVec.z * Math.cos(spiralA) * offA;
      const offset = i * 6;
      positions[offset] = ax - sideVec.x * halfWidth;
      positions[offset + 1] = ay - sideVec.y * halfWidth;
      positions[offset + 2] = az - sideVec.z * halfWidth;
      positions[offset + 3] = ax + sideVec.x * halfWidth;
      positions[offset + 4] = ay + sideVec.y * halfWidth;
      positions[offset + 5] = az + sideVec.z * halfWidth;

      const spiralB = u * 4.6 - elapsed * 1.6 + 2.4;
      const offB = 0.082 * Math.sin(Math.min(1, u * 1.1) * Math.PI);
      const bx = point.x + sideVec.x * Math.cos(spiralB) * offB;
      const by = point.y + 0.022 + Math.sin(spiralB) * offB * 0.62;
      const bz = point.z + sideVec.z * Math.cos(spiralB) * offB;
      const halfWidthB = halfWidth * 0.88;
      positionsB[offset] = bx - sideVec.x * halfWidthB;
      positionsB[offset + 1] = by - sideVec.y * halfWidthB;
      positionsB[offset + 2] = bz - sideVec.z * halfWidthB;
      positionsB[offset + 3] = bx + sideVec.x * halfWidthB;
      positionsB[offset + 4] = by + sideVec.y * halfWidthB;
      positionsB[offset + 5] = bz + sideVec.z * halfWidthB;
    }
    breezeFilament.posAttr.needsUpdate = true;
    breezeFilamentB.posAttr.needsUpdate = true;
    breezeFilament.uniforms.uTime.value = elapsed;
    breezeFilament.uniforms.uHover.value = hoverBlend;
    breezeFilament.uniforms.uFlow.value = flowBlend * inspectFade;
    breezeFilamentB.uniforms.uTime.value = elapsed + 0.7;
    breezeFilamentB.uniforms.uHover.value = hoverBlend;
    breezeFilamentB.uniforms.uFlow.value = flowBlend * inspectFade;
    for (let i = 0; i < companionPetals.length; i++) {
      const petal = companionPetals[i];
      const anchor = breezeHistory[Math.min(count - 1, petal.histIdx)];
      const angle = elapsed * petal.spinSpeed + petal.offsetAngle;
      const dispersion = THREE.MathUtils.lerp(1.32, 0.78, flowBlend);
      const thermalLift = Math.sin(elapsed * 0.95 + petal.liftPhase) * 0.045;
      petal.mesh.position.set(
        anchor.x + Math.cos(angle) * petal.offsetRad * dispersion,
        anchor.y + Math.sin(angle * 1.25 + i) * petal.offsetRad * 0.58 + thermalLift,
        anchor.z + Math.sin(angle) * petal.offsetRad * dispersion,
      );
      petal.mesh.rotation.set(
        Math.sin(elapsed * 1.65 + petal.liftPhase) * 0.58,
        elapsed * petal.spinSpeed * 0.82 + i,
        Math.cos(elapsed * 1.95 + petal.liftPhase) * 0.52,
      );
    }
  };

  const spawnTrailMote = (origin: THREE.Vector3) => {
    const idx = trailCursor % TRAIL_COUNT;
    trailCursor++;
    trailAge[idx] = 0;
    trailLife[idx] = 1.3 + Math.random() * 0.9;
    trailPos[idx * 3] = origin.x + (Math.random() - 0.5) * 0.14;
    trailPos[idx * 3 + 1] = origin.y + (Math.random() - 0.5) * 0.10;
    trailPos[idx * 3 + 2] = origin.z + (Math.random() - 0.5) * 0.14;
    trailVel[idx].set(
      (Math.random() - 0.5) * 0.14,
      0.06 + Math.random() * 0.12,
      (Math.random() - 0.5) * 0.14,
    );
    const c = trailPalette[idx % trailPalette.length];
    trailColAttr.setXYZW(idx, c.r, c.g, c.b, 1);
  };

  return {
    root,
    hitMesh,
    setHovered(val: boolean) {
      hovered = val;
    },
    setFlowerTarget(worldPos: THREE.Vector3 | null) {
      hasFlowerTarget = worldPos !== null;
      if (worldPos) flowerTarget.copy(worldPos);
    },
    getWorldPosition(target: THREE.Vector3) {
      return actor.getWorldPosition(target);
    },
    update(elapsed, dt, stage, journeyProgress, litRatio) {
      hoverBlend = THREE.MathUtils.damp(hoverBlend, hovered ? 1 : 0, 7, dt);
      prevPos.copy(actor.position);

      // Reset ribbon history cleanly when replaying journey so no stretch crosses the garden
      if (stage === 'entering' && lastStage !== 'outside' && lastStage !== 'entering') {
        actor.position.copy(GUIDE_FLIGHT_POINTS[0]);
        resetRibbonHistory(actor.position);
      }
      lastStage = stage;

      let moveDamp = 4.0;

      if (stage === 'outside') {
        // Graceful wind-vortex dance in front of the archway, beckoning gently inward
        const cycle = (elapsed * 0.44) % (Math.PI * 2);
        const beckon = 0.5 - 0.5 * Math.cos(cycle);
        desiredPos.set(
          -4.76 + Math.sin(elapsed * 1.18) * 0.44 + beckon * 0.24,
          1.70 + Math.sin(elapsed * 1.85) * 0.16 + beckon * 0.14 + hoverBlend * 0.08,
          10.60 - beckon * 0.90 + Math.cos(elapsed * 0.92) * 0.22,
        );
        moveDamp = 5.0;
      } else if (stage === 'entering') {
        // Sweep gracefully ahead of the camera along the S-curve path, trailing a light petal slipstream.
        const leadU = THREE.MathUtils.clamp(journeyProgress * 0.92 + 0.08, 0, 1);
        guideCurve.getPoint(leadU, desiredPos);
        const weaveFade = 1 - THREE.MathUtils.smoothstep(journeyProgress, 0.82, 1.0);
        desiredPos.x += Math.sin(elapsed * 2.55) * 0.24 * weaveFade;
        desiredPos.y += Math.cos(elapsed * 3.1) * 0.12 * weaveFade;
        moveDamp = 7.4;
      } else if (hasFlowerTarget) {
        // Drift softly beside whichever memory flower is hovered or inspected
        desiredPos.set(
          flowerTarget.x + Math.cos(elapsed * 1.32) * 0.34,
          flowerTarget.y + 0.22 + Math.sin(elapsed * 2.1) * 0.08,
          flowerTarget.z + 0.20 + Math.sin(elapsed * 1.32) * 0.26,
        );
        moveDamp = 3.8;
      } else {
        // Serene silk-breeze orbit circling the revealed bouquet inside the glasshouse pavilion
        const radius = stage === 'finale' ? 1.36 : 1.10;
        const speed = stage === 'finale' ? 0.56 : 0.40;
        const ang = elapsed * speed + 0.6;
        desiredPos.set(
          Math.cos(ang) * radius,
          2.14 + Math.sin(elapsed * 1.35) * 0.22,
          Math.sin(ang) * radius,
        );
        moveDamp = 2.8;
      }
      if (stage === 'inspecting') desiredPos.y += 0.55;

      const blend = THREE.MathUtils.damp(0, 1, moveDamp, dt);
      actor.position.lerp(desiredPos, blend);

      // Align the floating petal gracefully along its breeze trajectory
      moveDir.subVectors(actor.position, prevPos);
      const speed = moveDir.length() / Math.max(dt, 0.001);
      if (speed > 0.03) {
        moveDir.normalize();
        lookMatrix.lookAt(moveDir, zeroVec, upRef);
        targetQuat.setFromRotationMatrix(lookMatrix);
        actor.quaternion.slerp(targetQuat, THREE.MathUtils.damp(0, 1, 6.5, dt));
      }

      // Delicate aerodynamic petal sway, roll & subtle moonlight luminescence
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.4);
      inspectFade = THREE.MathUtils.damp(inspectFade, stage === 'inspecting' ? 0.24 : 1.0, 4.5, dt);
      flowBlend = THREE.MathUtils.damp(flowBlend, stage === 'entering' ? 1.0 : 0.0, 3.6, dt);
      petalPivot.rotation.set(
        0.18 + Math.sin(elapsed * 2.2) * 0.22,
        Math.sin(elapsed * 1.4) * 0.18,
        Math.cos(elapsed * 1.95) * 0.34,
      );
      petalPivot.scale.setScalar(1.0 + hoverBlend * 0.16 + pulse * 0.04);
      heroPetalMat.opacity = 0.96 * inspectFade;
      // Keep the petal aura whisper-faint so the floating petals never look clustered around a glowing orb
      petalAuraMat.opacity = (0.055 + hoverBlend * 0.08 + pulse * 0.02) * inspectFade;
      heroPetalMat.emissiveIntensity = Math.min(0.42, 0.30 + hoverBlend * 0.10 + litRatio * 0.06 + pulse * 0.03) * inspectFade;
      petalAura.scale.setScalar(0.22 + hoverBlend * 0.08 + pulse * 0.02);

      // Update the feathered breeze current and companion petals at a stable sampling cadence.
      ribbonAccum += dt;
      const pushRibbon = ribbonAccum >= 0.024;
      if (pushRibbon) ribbonAccum %= 0.024;
      updateSilkRibbons(actor.position, elapsed, dt, stage === 'entering', pushRibbon);
      for (const cp of companionPetals) {
        const mat = cp.mesh.material as THREE.MeshPhysicalMaterial;
        mat.opacity = inspectFade;
      }

      // Spawn subtle moonlit dew motes shedding softly off the petal slipstream.
      const spawnInterval = stage === 'entering' ? 0.085 : 0.14;
      trailAccum += dt;
      while (trailAccum >= spawnInterval) {
        trailAccum -= spawnInterval;
        spawnTrailMote(actor.position);
      }

      const posAttr = trailGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < TRAIL_COUNT; i++) {
        if (trailAge[i] < trailLife[i]) {
          trailAge[i] += dt;
          const t = trailAge[i] / trailLife[i];
          if (t >= 1) {
            trailPos[i * 3 + 1] = -999;
            trailColAttr.setW(i, 0);
          } else {
            trailPos[i * 3] += trailVel[i].x * dt;
            trailPos[i * 3 + 1] += trailVel[i].y * dt;
            trailPos[i * 3 + 2] += trailVel[i].z * dt;
            trailVel[i].multiplyScalar(Math.exp(-1.4 * dt));
            trailColAttr.setW(i, (1 - t) * (1 - t));
          }
        }
      }
      posAttr.needsUpdate = true;
      trailColAttr.needsUpdate = true;
    },
  };
}
