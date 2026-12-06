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
 * Flowing 3D Satin-Silk Cloth Ribbon with real shaded surface normals, ivory-to-celadon-blue
 * silk gradient, anisotropic satin sheen, and subtle gold-thread selvedge borders.
 */
interface SatinSilkRibbon {
  mesh: THREE.Mesh;
  history: THREE.Vector3[];
  posAttr: THREE.BufferAttribute;
  normAttr: THREE.BufferAttribute;
  uniforms: {
    uTime: { value: number };
    uHover: { value: number };
    uLit: { value: number };
  };
  baseHalfWidth: number;
}

function createSatinSilkRibbon(segments: number, origin: THREE.Vector3, baseHalfWidth: number): SatinSilkRibbon {
  // 3 vertices per cross-section (left edge, slightly cambered center spine, right edge) for rich silk folds!
  const cols = 3;
  const vertCount = segments * cols;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i < segments; i++) {
    const u = i / (segments - 1);
    for (let c = 0; c < cols; c++) {
      const idx = i * cols + c;
      uvs[idx * 2 + 0] = u;
      uvs[idx * 2 + 1] = c / (cols - 1);
    }
    if (i < segments - 1) {
      for (let c = 0; c < cols - 1; c++) {
        const a = i * cols + c;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const normAttr = new THREE.BufferAttribute(normals, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  normAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);
  geo.setAttribute('normal', normAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const uniforms = {
    uTime: { value: 0 },
    uHover: { value: 0 },
    uLit: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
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
      uniform float uHover;
      uniform float uLit;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;

      void main() {
        vec3 N = normalize(vNormalW) * (gl_FrontFacing ? 1.0 : -1.0);
        vec3 V = normalize(vViewDir);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

        // Moonlight key & warm garden lantern fill so the satin ribbon reads as real flowing silk!
        vec3 moonDir = normalize(vec3(0.42, 0.65, -0.62));
        vec3 lampDir = normalize(vec3(-0.45, 0.25, 0.85));
        float moonDiff = 0.48 + 0.52 * abs(dot(N, moonDir));
        float lampDiff = 0.25 + 0.75 * max(0.0, dot(N, lampDir));

        // Anisotropic satin-silk sheen highlight catching curved ribbon folds
        vec3 Hmoon = normalize(moonDir + V);
        float satinSheen = pow(max(0.0, abs(dot(N, Hmoon))), 18.0) * 0.65;
        float rimGlow = pow(1.0 - ndotv, 2.2) * 0.58;

        // Couture bouquet ribbon palette: ivory-cream silk -> celadon mint -> moonlit ice cerulean
        vec3 silkIvory = vec3(0.96, 0.94, 0.86);
        vec3 silkMint  = vec3(0.72, 0.93, 0.84);
        vec3 silkBlue  = vec3(0.56, 0.84, 0.99);
        vec3 baseCol = mix(silkIvory, silkMint, smoothstep(0.05, 0.45, vUv.x));
        baseCol = mix(baseCol, silkBlue, smoothstep(0.40, 0.92, vUv.x));

        // Fine woven silk luster + delicate champagne-gold selvedge thread along both ribbon edges!
        float across = abs(vUv.y - 0.5) * 2.0; // 0 at center, 1 at edge
        float selvedge = smoothstep(0.80, 0.93, across) * (1.0 - smoothstep(0.95, 1.0, across));
        float fineWeave = 0.95 + 0.05 * sin(vUv.x * 160.0 + vUv.y * 14.0);
        vec3 goldThread = vec3(1.12, 0.92, 0.62);

        vec3 col = baseCol * fineWeave * (0.52 + 0.42 * moonDiff + 0.24 * lampDiff);
        col += vec3(0.75, 0.92, 1.08) * (satinSheen + rimGlow * 0.75);
        col = mix(col, goldThread, selvedge * 0.72);

        // Gentle luminous moonlight pulse traveling softly down the ribbon
        float shimmer = 0.90 + 0.14 * sin(vUv.x * 12.0 - uTime * 3.1);
        col *= shimmer * (1.0 + uHover * 0.24 + uLit * 0.10);

        // Clean tapered swallowtail ribbon silhouette + soft translucent fade at tail end
        float edgeFeather = 1.0 - smoothstep(0.92, 1.0, across);
        float headFade = smoothstep(0.0, 0.06, vUv.x);
        float tailFade = pow(max(0.0, 1.0 - vUv.x), 1.35);
        float alpha = edgeFeather * headFade * tailFade * (0.82 + uHover * 0.12);

        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  const history = Array.from({ length: segments }, (_, i) =>
    new THREE.Vector3(origin.x, origin.y, origin.z + i * 0.025),
  );

  return { mesh, history, posAttr, normAttr, uniforms, baseHalfWidth };
}

/**
 * Whisper-thin translucent moonlight breeze thread echoing the silk ribbon's wind current.
 */
interface BreezeFilament {
  mesh: THREE.Mesh;
  posAttr: THREE.BufferAttribute;
  uniforms: { uTime: { value: number }; uHover: { value: number } };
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

  const uniforms = { uTime: { value: 0 }, uHover: { value: 0 } };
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
      varying vec2 vUv;
      void main() {
        float across = abs(vUv.y - 0.5) * 2.0;
        float thread = pow(max(0.0, 1.0 - across), 2.4);
        float fade = smoothstep(0.0, 0.12, vUv.x) * pow(max(0.0, 1.0 - vUv.x), 1.8);
        float wave = 0.72 + 0.28 * sin(vUv.x * 18.0 - uTime * 3.6);
        vec3 col = mix(vec3(0.78, 0.95, 1.0), vec3(1.0, 0.88, 0.65), vUv.x) * wave;
        gl_FragColor = vec4(col, thread * fade * (0.30 + uHover * 0.16));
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
  const heroPetalMesh = new THREE.Mesh(createSculptedPetalGeometry(0.22, 0.086), heroPetalMat);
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
  // 2. TWO SMALLER COMPANION BOUQUET PETALS DANCING IN THE RIBBON WAKE
  // =========================================================================
  const compPetalGeo = createSculptedPetalGeometry(0.12, 0.048);
  const compMatMint = heroPetalMat.clone();
  compMatMint.color.setHex(0xd8f5e4);
  compMatMint.emissive.setHex(0x9beed0);
  compMatMint.emissiveIntensity = 0.34;
  const compMatBlue = heroPetalMat.clone();
  compMatBlue.color.setHex(0xdaf0ff);
  compMatBlue.emissive.setHex(0x88d4ff);
  compMatBlue.emissiveIntensity = 0.36;

  const companionPetals = [
    { mesh: new THREE.Mesh(compPetalGeo, compMatMint), histIdx: 13, offsetAngle: 0.6, offsetRad: 0.11, spinSpeed: 1.5 },
    { mesh: new THREE.Mesh(compPetalGeo, compMatBlue), histIdx: 26, offsetAngle: 3.7, offsetRad: 0.14, spinSpeed: -1.25 },
  ];
  companionPetals[1].mesh.scale.setScalar(0.82);
  companionPetals.forEach((cp) => {
    cp.mesh.position.copy(GUIDE_FLIGHT_POINTS[0]);
    root.add(cp.mesh);
  });

  // =========================================================================
  // 3. FLOWING 3D SATIN-SILK BOUQUET RIBBON + WHISPER BREEZE FILAMENT
  // =========================================================================
  const RIBBON_SEGMENTS = 56;
  const satinRibbon = createSatinSilkRibbon(RIBBON_SEGMENTS, GUIDE_FLIGHT_POINTS[0], 0.046);
  const breezeFilament = createBreezeFilament(RIBBON_SEGMENTS);
  root.add(satinRibbon.mesh, breezeFilament.mesh);

  // Generous invisible hit sphere for effortless desktop & mobile tapping
  const hitMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.58, 12, 10),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hitMesh.userData.interactiveId = 'butterfly';
  hitMesh.userData.isHitPad = true;
  actor.add(hitMesh);

  // =========================================================================
  // 4. RESTRAINED MOONLIT DEW & POLLEN MOTES SHEDDING OFF THE SILK RIBBON
  // =========================================================================
  const TRAIL_COUNT = 38;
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
      'gl_PointSize = min(gl_PointSize, 6.5);\n#include <logdepthbuf_vertex>',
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
  let flowerTarget: THREE.Vector3 | null = null;
  let lastStage: SceneStage = 'outside';

  const desiredPos = new THREE.Vector3().copy(GUIDE_FLIGHT_POINTS[0]);
  const prevPos = new THREE.Vector3().copy(GUIDE_FLIGHT_POINTS[0]);
  const moveDir = new THREE.Vector3(0, 0, -1);
  const lookMatrix = new THREE.Matrix4();
  const targetQuat = new THREE.Quaternion();
  const upRef = new THREE.Vector3(0, 1, 0);
  const altRef = new THREE.Vector3(1, 0, 0);
  const zeroVec = new THREE.Vector3();

  const tangentVec = new THREE.Vector3();
  const sideVec = new THREE.Vector3();
  const binormVec = new THREE.Vector3();
  const widthAxis = new THREE.Vector3();
  const normalAxis = new THREE.Vector3();
  const spinePt = new THREE.Vector3();

  const trailPalette = [
    new THREE.Color(0xfff1cc), // warm champagne silk glint
    new THREE.Color(0xbceeff), // moonlight porcelain blue
    new THREE.Color(0xc5f5df), // tender celadon mint
  ];

  const resetRibbonHistory = (origin: THREE.Vector3) => {
    const h = satinRibbon.history;
    for (let i = 0; i < h.length; i++) {
      h[i].set(
        origin.x + Math.sin(i * 0.22) * 0.08,
        origin.y - i * 0.004,
        origin.z + i * 0.028,
      );
    }
  };
  resetRibbonHistory(GUIDE_FLIGHT_POINTS[0]);

  const updateSilkRibbons = (
    headPos: THREE.Vector3,
    elapsed: number,
    dt: number,
    isMovingFast: boolean,
    pushStep: boolean,
  ) => {
    const h = satinRibbon.history;
    const count = h.length;

    if (pushStep) {
      for (let i = count - 1; i > 0; i--) {
        h[i].copy(h[i - 1]);
      }
    }
    h[0].copy(headPos);

    // Gentle night-garden wind current billowing the silk ribbon softly behind the floating petal
    const windDrift = isMovingFast ? 0.14 : 0.48;
    for (let i = 1; i < count; i++) {
      const u = i / (count - 1);
      h[i].x += Math.sin(elapsed * 1.55 - u * 5.2) * windDrift * u * dt;
      h[i].y += (0.06 + 0.18 * Math.cos(elapsed * 1.9 - u * 4.4)) * windDrift * u * dt;
      if (!isMovingFast) {
        h[i].z += 0.34 * u * windDrift * dt;
      }
    }

    const posArr = satinRibbon.posAttr.array as Float32Array;
    const normArr = satinRibbon.normAttr.array as Float32Array;
    const filArr = breezeFilament.posAttr.array as Float32Array;

    for (let i = 0; i < count; i++) {
      const u = i / (count - 1);
      const prev = h[Math.max(0, i - 1)];
      const next = h[Math.min(count - 1, i + 1)];
      tangentVec.subVectors(prev, next);
      if (tangentVec.lengthSq() < 1e-6) {
        tangentVec.set(0, 0, -1);
      } else {
        tangentVec.normalize();
      }

      const ref = Math.abs(tangentVec.y) < 0.92 ? upRef : altRef;
      sideVec.crossVectors(tangentVec, ref).normalize();
      binormVec.crossVectors(tangentVec, sideVec).normalize();

      // Organic S-wave silk billow along the trailing cloth
      const waveAmp = 0.045 * Math.sin(Math.min(1, u * 1.2) * Math.PI);
      const wavePhase = u * 7.2 - elapsed * 2.4;
      spinePt
        .copy(h[i])
        .addScaledVector(sideVec, Math.sin(wavePhase) * waveAmp)
        .addScaledVector(binormVec, Math.cos(wavePhase * 0.85) * waveAmp * 0.55);

      // Slow graceful ribbon twist so both satin surfaces catch moonlight & warm lanterns
      const twist = u * 4.2 - elapsed * 1.15;
      const ct = Math.cos(twist);
      const st = Math.sin(twist);
      widthAxis.set(
        sideVec.x * ct + binormVec.x * st,
        sideVec.y * ct + binormVec.y * st,
        sideVec.z * ct + binormVec.z * st,
      );
      normalAxis.set(
        -sideVec.x * st + binormVec.x * ct,
        -sideVec.y * st + binormVec.y * ct,
        -sideVec.z * st + binormVec.z * ct,
      );

      // Smooth couture ribbon taper (slim attachment behind petal -> full silky waist -> graceful taper at tail)
      const headOpen = 0.28 + 0.72 * Math.min(1, u * 6.5);
      const tailTaper = 1.0 - Math.pow(u, 1.45) * 0.78;
      const halfW = satinRibbon.baseHalfWidth * headOpen * tailTaper;
      const camber = halfW * 0.22; // gentle curved cloth cross-section

      // 3 vertices across ribbon width: left edge (-1), raised cambered spine (0), right edge (+1)
      const baseV = i * 9;
      // Left edge
      posArr[baseV + 0] = spinePt.x - widthAxis.x * halfW;
      posArr[baseV + 1] = spinePt.y - widthAxis.y * halfW;
      posArr[baseV + 2] = spinePt.z - widthAxis.z * halfW;
      normArr[baseV + 0] = normalAxis.x - widthAxis.x * 0.24;
      normArr[baseV + 1] = normalAxis.y - widthAxis.y * 0.24;
      normArr[baseV + 2] = normalAxis.z - widthAxis.z * 0.24;
      // Center spine
      posArr[baseV + 3] = spinePt.x + normalAxis.x * camber;
      posArr[baseV + 4] = spinePt.y + normalAxis.y * camber;
      posArr[baseV + 5] = spinePt.z + normalAxis.z * camber;
      normArr[baseV + 3] = normalAxis.x;
      normArr[baseV + 4] = normalAxis.y;
      normArr[baseV + 5] = normalAxis.z;
      // Right edge
      posArr[baseV + 6] = spinePt.x + widthAxis.x * halfW;
      posArr[baseV + 7] = spinePt.y + widthAxis.y * halfW;
      posArr[baseV + 8] = spinePt.z + widthAxis.z * halfW;
      normArr[baseV + 6] = normalAxis.x + widthAxis.x * 0.24;
      normArr[baseV + 7] = normalAxis.y + widthAxis.y * 0.24;
      normArr[baseV + 8] = normalAxis.z + widthAxis.z * 0.24;

      // Companion gossamer breeze filament offsetting gently around the silk ribbon
      const fPhase = u * 9.0 - elapsed * 2.8 + 1.8;
      const fRad = 0.068 * Math.sin(Math.min(1, u * 1.1) * Math.PI);
      const fx = h[i].x + (sideVec.x * Math.cos(fPhase) + binormVec.x * Math.sin(fPhase)) * fRad;
      const fy = h[i].y + (sideVec.y * Math.cos(fPhase) + binormVec.y * Math.sin(fPhase)) * fRad;
      const fz = h[i].z + (sideVec.z * Math.cos(fPhase) + binormVec.z * Math.sin(fPhase)) * fRad;
      const fw = 0.015 * (1.0 - u * 0.85);
      const fb = i * 6;
      filArr[fb + 0] = fx - widthAxis.x * fw;
      filArr[fb + 1] = fy - widthAxis.y * fw;
      filArr[fb + 2] = fz - widthAxis.z * fw;
      filArr[fb + 3] = fx + widthAxis.x * fw;
      filArr[fb + 4] = fy + widthAxis.y * fw;
      filArr[fb + 5] = fz + widthAxis.z * fw;
    }

    satinRibbon.posAttr.needsUpdate = true;
    satinRibbon.normAttr.needsUpdate = true;
    breezeFilament.posAttr.needsUpdate = true;
    satinRibbon.uniforms.uTime.value = elapsed;
    satinRibbon.uniforms.uHover.value = hoverBlend;
    breezeFilament.uniforms.uTime.value = elapsed;
    breezeFilament.uniforms.uHover.value = hoverBlend;

    // Position the 2 companion sculpted petals dancing lightly in the ribbon's breeze wake
    companionPetals.forEach((cp, idx) => {
      const anchor = h[Math.min(count - 1, cp.histIdx)];
      const ang = elapsed * cp.spinSpeed + cp.offsetAngle;
      cp.mesh.position.set(
        anchor.x + Math.cos(ang) * cp.offsetRad,
        anchor.y + Math.sin(ang * 1.3 + idx) * (cp.offsetRad * 0.65),
        anchor.z + Math.sin(ang) * cp.offsetRad,
      );
      cp.mesh.rotation.set(
        Math.sin(elapsed * 1.8 + idx * 2.1) * 0.65,
        elapsed * cp.spinSpeed * 0.85 + idx,
        Math.cos(elapsed * 2.2 + idx) * 0.55,
      );
    });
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
      flowerTarget = worldPos ? worldPos.clone() : null;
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
        // Sweep gracefully ahead of the camera along the S-curve path, trailing a flowing satin ribbon!
        const leadU = THREE.MathUtils.clamp(journeyProgress * 0.92 + 0.08, 0, 1);
        guideCurve.getPoint(leadU, desiredPos);
        const weaveFade = 1 - THREE.MathUtils.smoothstep(journeyProgress, 0.82, 1.0);
        desiredPos.x += Math.sin(elapsed * 2.55) * 0.24 * weaveFade;
        desiredPos.y += Math.cos(elapsed * 3.1) * 0.12 * weaveFade;
        moveDamp = 7.4;
      } else if (flowerTarget) {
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
      petalPivot.rotation.set(
        0.18 + Math.sin(elapsed * 2.2) * 0.22,
        Math.sin(elapsed * 1.4) * 0.18,
        Math.cos(elapsed * 1.95) * 0.34,
      );
      petalPivot.scale.setScalar(1.0 + hoverBlend * 0.16 + pulse * 0.04);
      heroPetalMat.emissiveIntensity = 0.38 + hoverBlend * 0.24 + litRatio * 0.12 + pulse * 0.06;
      petalAura.scale.setScalar(0.42 + hoverBlend * 0.16 + pulse * 0.05);
      petalAuraMat.opacity = 0.24 + hoverBlend * 0.20 + pulse * 0.05;
      satinRibbon.uniforms.uLit.value = litRatio;

      // Update flowing 3D satin-silk ribbon & companion petals (~40 Hz spine sampling)
      ribbonAccum += dt;
      const pushRibbon = ribbonAccum >= 0.024;
      if (pushRibbon) ribbonAccum %= 0.024;
      updateSilkRibbons(actor.position, elapsed, dt, stage === 'entering', pushRibbon);

      // Spawn subtle moonlit dew motes shedding softly off the ribbon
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
