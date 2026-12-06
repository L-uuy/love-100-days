import * as THREE from 'three';
import type { BouquetHandle, FlowerAnchor, FlowerId } from '../types';

/**
 * 细腻柔彩花瓣贴图（支持纵纹脉络、渐变过渡与手绘边线）
 */
function createBotanicalPetalTexture(options: {
  stops: Array<[number, string]>;
  veinColor?: string;
  rim?: { color: string; fadeColor: string; width: number; topBoost?: number };
}): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, size, 0, 0);
  options.stops.forEach(([pos, col]) => grad.addColorStop(pos, col));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Delicate organic petal striations / veins
  if (options.veinColor) {
    ctx.strokeStyle = options.veinColor;
    ctx.lineWidth = 2;
    for (let i = -4; i <= 4; i++) {
      ctx.beginPath();
      ctx.moveTo(size * 0.5 + i * 6, size);
      ctx.quadraticCurveTo(
        size * 0.5 + i * 18,
        size * 0.52,
        size * 0.5 + i * 26,
        size * 0.08,
      );
      ctx.stroke();
    }
  }

  // Painted edge rim (e.g., vivid porcelain-blue edge on the hero double lily!)
  if (options.rim) {
    const { color, fadeColor, width, topBoost = 1.25 } = options.rim;
    const paintBand = (g: CanvasGradient, x: number, y: number, w: number, h: number) => {
      g.addColorStop(0, color);
      g.addColorStop(0.45, fadeColor);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, y, w, h);
    };
    paintBand(ctx.createLinearGradient(0, 0, width, 0), 0, 0, width, size);
    paintBand(ctx.createLinearGradient(size, 0, size - width, 0), size - width, 0, width, size);
    paintBand(ctx.createLinearGradient(0, 0, 0, width * topBoost), 0, 0, size, width * topBoost);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * 仿手工浮雕纤维花艺包装纸贴图（奶白和纸压纹 / 橄榄抹茶压纹纸）
 */
function createEmbossedPaperTexture(base: string, fiber: string, highlight: string): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  // Soft swirling embossed botanical relief lines (matches the real cream & olive embossed wrap!)
  ctx.strokeStyle = highlight;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 36; i++) {
    const cx = (Math.sin(i * 41.7) * 0.5 + 0.5) * size;
    const cy = (Math.cos(i * 73.1) * 0.5 + 0.5) * size;
    const r = 14 + (i % 5) * 8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, (i % 4) * 1.1, (i % 4) * 1.1 + 2.4);
    ctx.stroke();
  }

  // Delicate mulberry paper fibers
  ctx.strokeStyle = fiber;
  ctx.lineWidth = 1;
  for (let i = 0; i < 65; i++) {
    const x1 = (Math.sin(i * 19.3) * 0.5 + 0.5) * size;
    const y1 = (Math.cos(i * 53.9) * 0.5 + 0.5) * size;
    const ang = (i * 1.7) % (Math.PI * 2);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + Math.cos(ang) * 18, y1 + Math.sin(ang) * 18);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/**
 * 吊牌上的精致 "100" 贴图（严格水平正向显示）
 */
function createCharmTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#faf5ea';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#92b28e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(64, 64, 54, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#436454';
  ctx.font = '600 40px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(64, 64);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText('100', 0, 2);
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 有机粘土厚花瓣构建器：
 * 支持勺形宽圆瓣（郁金香/玫瑰）、波浪褶边瓣（蓝边百合/剑兰）与柔顺尖瓣（星形百合/绿叶），
 * 带真实圆润倒角厚度与规范化 UV。
 */
function createOrganicClayPetal(options: {
  length: number;
  width: number;
  thickness?: number;
  curl?: number;
  cup?: number;
  ruffle?: number;
  broadTip?: number; // 0.35 = pointy lily/leaf, 0.78 = wide rounded spoon tulip/rose
}): THREE.BufferGeometry {
  const {
    length,
    width,
    thickness = 0.016,
    curl = 0.08,
    cup = 0.06,
    ruffle = 0,
    broadTip = 0.55,
  } = options;
  const hw = width * 0.5;
  const shape = new THREE.Shape();

  if (broadTip > 0.65) {
    // Broad rounded spoon/cup petal (perfect for open tulips, roses, gladiolus!)
    shape.moveTo(0, 0);
    shape.bezierCurveTo(hw * 0.55, length * 0.14, hw * 1.12, length * 0.52, hw * 0.72, length * 0.88);
    shape.quadraticCurveTo(hw * 0.35, length * 1.04, 0, length);
    shape.quadraticCurveTo(-hw * 0.35, length * 1.04, -hw * 0.72, length * 0.88);
    shape.bezierCurveTo(-hw * 1.12, length * 0.52, -hw * 0.55, length * 0.14, 0, 0);
  } else {
    // Graceful boat/pointed botanical petal (perfect for blue-rimmed lily, sky star, ruscus leaves!)
    shape.moveTo(0, 0);
    shape.bezierCurveTo(hw * 0.92, length * 0.2, hw * 1.06, length * (0.55 + broadTip * 0.25), 0, length);
    shape.bezierCurveTo(-hw * 1.06, length * (0.55 + broadTip * 0.25), -hw * 0.92, length * 0.2, 0, 0);
  }

  const bevel = Math.min(thickness * 0.45, width * 0.06);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 14,
    steps: 4,
  });
  geo.translate(0, 0, -thickness * 0.5);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    const v = Math.max(0, Math.min(1, y / length));
    const uNorm = hw > 0 ? Math.max(-1.1, Math.min(1.1, x / hw)) : 0;

    // Cup across width + graceful outward curl + optional organic wavy ruffle along edges
    const cupZ = uNorm * uNorm * cup * Math.sin(v * Math.PI);
    const curlZ = -Math.pow(v, 1.95) * curl;
    const edgeWeight = Math.min(1, Math.abs(uNorm)) * Math.sin(v * Math.PI);
    const ruffleZ = ruffle > 0 ? Math.sin(v * Math.PI * 5 + uNorm * 2.2) * ruffle * edgeWeight : 0;

    pos.setXYZ(i, x, y, z + cupZ + curlZ + ruffleZ);
    uv.setXY(i, Math.max(0, Math.min(1, uNorm * 0.5 + 0.5)), v);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * 构造真实连续的花束锥形包装层（从束腰 y=0.38 完整收束，向上自然张开成扇形花艺褶皱！
 * 彻底杜绝背后悬浮平板、穿模与空洞！）
 */
function createPinchedWrapCone(options: {
  yBottom: number;
  yTop: number;
  rBottom: number;
  rTopX: number;
  rTopZBack: number;
  rTopZFront: number;
  angleStart: number;
  angleEnd: number;
  frontDip?: number; // front V-cut dip amount
  topWave?: number; // natural organic paper fold wave
  radialSegs?: number;
  heightSegs?: number;
}): THREE.BufferGeometry {
  const {
    yBottom,
    yTop,
    rBottom,
    rTopX,
    rTopZBack,
    rTopZFront,
    angleStart,
    angleEnd,
    frontDip = 0,
    topWave = 0.04,
    radialSegs = 40,
    heightSegs = 16,
  } = options;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= heightSegs; iy++) {
    const v = iy / heightSegs;
    // Slight trumpet-flare curve like real pinched bouquet paper
    const flare = Math.pow(v, 0.88);
    for (let ix = 0; ix <= radialSegs; ix++) {
      const u = ix / radialSegs;
      const theta = angleStart + u * (angleEnd - angleStart);
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta); // +1 = front (+Z), -1 = back (-Z)

      // Smooth elliptical flare: wider horizontally, taller in back, lower V-dip in front
      const targetRx = rTopX;
      const targetRz = cosT >= 0 ? rTopZFront : rTopZBack;
      const rx = THREE.MathUtils.lerp(rBottom, targetRx, flare);
      const rz = THREE.MathUtils.lerp(rBottom, targetRz, flare);

      // Gentle pleated florist paper crinkle
      const pleat = Math.sin(theta * 5.0 + 0.4) * 0.028 * flare;
      const x = sinT * (rx + pleat);
      const z = cosT * (rz + pleat * 0.8);

      // Height profile: tall fan in back (cosT < 0), graceful V-dip in front (cosT > 0)
      const frontFactor = Math.max(0, cosT);
      const localTop =
        yTop -
        frontDip * Math.pow(frontFactor, 1.35) +
        Math.sin(theta * 3.0) * topWave * (1 - frontFactor * 0.7);
      const y = THREE.MathUtils.lerp(yBottom, localTop, v);

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = radialSegs + 1;
  for (let iy = 0; iy < heightSegs; iy++) {
    for (let ix = 0; ix < radialSegs; ix++) {
      const a = iy * stride + ix;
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

/**
 * 按 5 张实拍照片高密度精雕的 360° 无穿模手工粘土生日花束：
 * - 连续收腰花艺锥形包装（抹茶橄榄绿背衬层 + 奶白压纹和纸主层 + 前交叠 V 形纸领 + 胖乎乎奶白缎带蝴蝶结 & 100 吊牌）
 * - 每朵花自带弯曲绿茎收束进花束束腰与花萼托，360° 旋转无悬浮、无穿出纸背
 * - 高密度还原照片里 25+ 枝花材与绿叶，涵盖 7 组可独立点亮的代表花种 + 丝带终幕
 */
export function buildBouquet(): BouquetHandle {
  const root = new THREE.Group();
  root.name = 'FaithfulClayBouquetRoot';
  root.position.set(0, 0.95, 0.02);
  root.rotation.x = -0.09;

  const anchors = new Map<FlowerId | 'ribbon', FlowerAnchor>();
  const hitMeshes: THREE.Object3D[] = [];

  const applyShadows = <T extends THREE.Object3D>(obj: T): T => {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && !child.userData.isHitPad) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    return obj;
  };

  const makeClayMat = (params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({
      roughness: 0.78,
      metalness: 0.02,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
      ...params,
    });

  // Shared botanical clay materials
  const stemMat = makeClayMat({ color: 0x52805b, roughness: 0.82 });
  const calyxMat = makeClayMat({ color: 0x629668, roughness: 0.78 });
  const darkLeafMat = makeClayMat({ color: 0x3b6c4a, roughness: 0.72 });
  const midLeafMat = makeClayMat({ color: 0x5a8e62, roughness: 0.76 });
  const limeLeafMat = makeClayMat({ color: 0x86bc77, roughness: 0.78 });
  const goldAntherMat = makeClayMat({
    color: 0xf2ca5c,
    roughness: 0.62,
    emissive: 0x7a5710,
    emissiveIntensity: 0.06,
  });

  /**
   * Helper: connects any blossom base smoothly down into the pinched ribbon waist (0, 0.44, 0.02)
   * while staying strictly inside the wrap cone (never piercing the back!)
   */
  const addStemToWaist = (parent: THREE.Group, topLocal: THREE.Vector3, radius = 0.014) => {
    const waist = new THREE.Vector3(0, 0.46, 0.02);
    // Route stems cleanly over the inner scoop before descending inside the cone
    const shoulder = new THREE.Vector3(
      topLocal.x * 0.58,
      Math.max(topLocal.y * 0.88, 0.88),
      Math.min(topLocal.z * 0.45, 0.12),
    );
    const mid = new THREE.Vector3(topLocal.x * 0.22, 0.68, 0.03);
    const curve = new THREE.CatmullRomCurve3([waist, mid, shoulder, topLocal]);
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, radius, 6, false), stemMat);
    parent.add(mesh);
  };

  /**
   * Helper: adds a sculpted green calyx cup behind a blossom so side/back angles look completely real
   */
  const addCalyxCup = (head: THREE.Group, scale = 1.0) => {
    const cup = new THREE.Mesh(
      new THREE.ConeGeometry(0.052 * scale, 0.085 * scale, 10),
      calyxMat,
    );
    cup.rotation.x = Math.PI / 2;
    cup.position.z = -0.042 * scale;
    head.add(cup);
  };

  interface AnimatedAnchorState {
    group: THREE.Group;
    materials: THREE.MeshStandardMaterial[];
    baseScale: number;
    basePos: THREE.Vector3;
    baseRot: THREE.Euler;
    phase: number;
    hovered: boolean;
    lit: boolean;
    selected: boolean;
    currentGlow: number;
    currentScale: number;
    currentLift: number;
    bloomLight: THREE.PointLight;
  }
  const animatedStates: AnimatedAnchorState[] = [];

  const registerAnchor = (
    id: FlowerId | 'ribbon',
    group: THREE.Group,
    materials: THREE.MeshStandardMaterial[],
    hitRadius: number,
    hitCenterLocal: THREE.Vector3,
    focusOffset: THREE.Vector3,
    accentHex: number,
    phase: number,
  ) => {
    applyShadows(group);
    group.userData.interactiveId = id;

    const hitGeo = new THREE.SphereGeometry(Math.min(hitRadius, 0.18), 12, 12);
    const hitMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.copy(hitCenterLocal);
    hitMesh.userData.interactiveId = id;
    hitMesh.userData.isHitPad = true;
    group.add(hitMesh);
    hitMeshes.push(group);

    const bloomLight = new THREE.PointLight(accentHex, 0, 1.4, 2.2);
    bloomLight.position.copy(hitCenterLocal).add(new THREE.Vector3(0, 0.06, 0.16));
    group.add(bloomLight);

    const state: AnimatedAnchorState = {
      group,
      materials,
      baseScale: group.scale.x,
      basePos: group.position.clone(),
      baseRot: group.rotation.clone(),
      phase,
      hovered: false,
      lit: false,
      selected: false,
      currentGlow: 0,
      currentScale: group.scale.x,
      currentLift: 0,
      bloomLight,
    };
    animatedStates.push(state);

    anchors.set(id, {
      id,
      group,
      hitMesh,
      focusOffset,
      accentHex,
      getWorldPosition(target: THREE.Vector3) {
        hitMesh.updateWorldMatrix(true, false);
        return target.setFromMatrixPosition(hitMesh.matrixWorld);
      },
      setVisualState(hovered: boolean, lit: boolean, selected: boolean) {
        state.hovered = hovered;
        state.lit = lit;
        state.selected = selected;
      },
    });
  };

  // =========================================================================
  // 0. CONTINUOUS 360° PINCHED FLORIST WRAPPING CONE (Zero Floating Slabs!)
  // =========================================================================
  const wrapGroup = new THREE.Group();
  const olivePaperTex = createEmbossedPaperTexture('#96ae57', 'rgba(120,145,62,0.35)', 'rgba(182,206,118,0.45)');
  const ivoryPaperTex = createEmbossedPaperTexture('#f3ede0', 'rgba(202,190,170,0.38)', 'rgba(255,253,246,0.65)');

  const oliveWrapMat = makeClayMat({
    map: olivePaperTex,
    roughness: 0.84,
    side: THREE.DoubleSide,
  });
  const ivoryWrapMat = makeClayMat({
    map: ivoryPaperTex,
    roughness: 0.85,
    side: THREE.DoubleSide,
  });
  const darkMossCoreMat = makeClayMat({ color: 0x456b4c, roughness: 0.9 });

  // Solid olive-wrapped bouquet handle standing smoothly on the lace doily (y = 0..0.452)
  // Upper rim encloses all 5 wrap cone bottoms cleanly with zero floating lip!
  const handleProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.185, 0.0),
    new THREE.Vector2(0.20, 0.05),
    new THREE.Vector2(0.18, 0.34),
    new THREE.Vector2(0.196, 0.398),
    new THREE.Vector2(0.195, 0.430),
    new THREE.Vector2(0.165, 0.452),
  ];
  wrapGroup.add(new THREE.Mesh(new THREE.LatheGeometry(handleProfile, 28), oliveWrapMat));

  // Layer 1 (Outermost tall back olive-matcha florist fan cone — strictly behind mainIvoryCone with zero shoulder crossing!)
  const outerOliveCone = new THREE.Mesh(
    createPinchedWrapCone({
      yBottom: 0.41,
      yTop: 1.66,
      rBottom: 0.165,
      rTopX: 0.82,
      rTopZBack: 0.42,
      rTopZFront: 0.34,
      angleStart: Math.PI * 0.50,
      angleEnd: Math.PI * 1.50,
      frontDip: 0.35,
      topWave: 0.055,
    }),
    oliveWrapMat,
  );
  wrapGroup.add(outerOliveCone);

  // Layer 2 (Full 360° continuous cream-ivory embossed main florist cone — tall sculptural back fan,
  // graceful open V-front dipping cleanly down to y = 0.70 so all front blossoms nestle naturally!)
  const mainIvoryCone = new THREE.Mesh(
    createPinchedWrapCone({
      yBottom: 0.42,
      yTop: 1.62,
      rBottom: 0.16,
      rTopX: 0.76,
      rTopZBack: 0.36,
      rTopZFront: 0.34,
      angleStart: -Math.PI,
      angleEnd: Math.PI,
      frontDip: 0.90, // tall 1.62 back fan -> graceful 0.72 front scoop!
      topWave: 0.05,
      radialSegs: 48,
    }),
    ivoryWrapMat,
  );
  wrapGroup.add(mainIvoryCone);

  // Layer 3 (Crisp diagonal overlapping front florist folds hugging left & right lower waist,
  // just like the real crossed V-wrap in the photos!)
  const leftCrossFold = new THREE.Mesh(
    createPinchedWrapCone({
      yBottom: 0.40,
      yTop: 1.18,
      rBottom: 0.168,
      rTopX: 0.72,
      rTopZBack: 0.32,
      rTopZFront: 0.41,
      angleStart: -Math.PI * 0.72,
      angleEnd: Math.PI * 0.14,
      frontDip: 0.44,
      topWave: 0.025,
      radialSegs: 28,
    }),
    ivoryWrapMat,
  );
  wrapGroup.add(leftCrossFold);

  const rightCrossFold = new THREE.Mesh(
    createPinchedWrapCone({
      yBottom: 0.40,
      yTop: 1.12,
      rBottom: 0.172,
      rTopX: 0.72,
      rTopZBack: 0.32,
      rTopZFront: 0.43,
      angleStart: -Math.PI * 0.12,
      angleEnd: Math.PI * 0.72,
      frontDip: 0.42,
      topWave: 0.025,
      radialSegs: 28,
    }),
    ivoryWrapMat,
  );
  wrapGroup.add(rightCrossFold);

  // Layer 4 (Subtle olive inner peek on lower-left curve, gently tucked inside mainIvoryCone with zero crossing!)
  const leftOlivePeekGeo = createPinchedWrapCone({
    yBottom: 0.42,
    yTop: 1.16,
    rBottom: 0.155,
    rTopX: 0.68,
    rTopZBack: 0.30,
    rTopZFront: 0.35,
    angleStart: -Math.PI * 0.78,
    angleEnd: -Math.PI * 0.25,
    frontDip: 0.28,
    topWave: 0.03,
    radialSegs: 20,
  });
  const peekPos = leftOlivePeekGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < peekPos.count; i++) {
    const x = peekPos.getX(i);
    const y = peekPos.getY(i);
    const z = peekPos.getZ(i);
    const t = Math.max(0, Math.min(1, (y - 0.42) / 0.20));
    peekPos.setXYZ(i, x * THREE.MathUtils.lerp(1, 0.78, t), y, z * THREE.MathUtils.lerp(1, 0.85, t));
  }
  leftOlivePeekGeo.computeVertexNormals();
  wrapGroup.add(new THREE.Mesh(leftOlivePeekGeo, oliveWrapMat));

  // Soft hidden foliage bed nestled strictly INSIDE all five paper panels (verified zero back/side bulge!)
  const mossBed = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), darkMossCoreMat);
  mossBed.scale.set(0.75, 0.43, 0.49);
  mossBed.position.set(0, 0.74, 0.02);
  wrapGroup.add(mossBed);

  // Satin waist tie band attached solidly to wrapGroup (never detaches or lifts during bow hover!)
  const ribbonMat = makeClayMat({
    color: 0xf8f2e6,
    emissive: 0x6ea68f,
    roughness: 0.52,
  });
  const waistBand = new THREE.Mesh(new THREE.TorusGeometry(0.184, 0.030, 12, 32), ribbonMat);
  waistBand.rotation.x = Math.PI / 2;
  waistBand.position.set(0, 0.43, 0);
  wrapGroup.add(waistBand);

  root.add(applyShadows(wrapGroup));

  // =========================================================================
  // 0B. PLUMP IVORY SATIN RIBBON BOW + CONNECTED UPRIGHT "100" CLAY CHARM
  // =========================================================================
  const ribbonGroup = new THREE.Group();
  ribbonGroup.position.set(0, 0.43, 0.195);

  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 14), ribbonMat);
  knot.scale.set(1.18, 0.92, 0.85);
  ribbonGroup.add(knot);

  [-1, 1].forEach((side) => {
    const loopCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(side * 0.135, 0.075, 0.032),
        new THREE.Vector3(side * 0.21, 0.005, 0.042),
        new THREE.Vector3(side * 0.125, -0.052, 0.022),
        new THREE.Vector3(0, 0, 0),
      ],
      true,
    );
    const loop = new THREE.Mesh(new THREE.TubeGeometry(loopCurve, 22, 0.029, 10, true), ribbonMat);
    loop.scale.set(1, 1, 0.52);
    ribbonGroup.add(loop);

    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.025, -0.02, 0.015),
      new THREE.Vector3(side * 0.08, -0.17, 0.052),
      new THREE.Vector3(side * 0.135, -0.37, 0.035),
    ]);
    const tail = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 14, 0.026, 8, false), ribbonMat);
    tail.scale.set(1.38, 1, 0.34);
    ribbonGroup.add(tail);
  });

  // Delicate sculpted cord connecting the "100" charm directly into the bow knot (zero floating!)
  const charmCordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.028, 0.018),
    new THREE.Vector3(0, -0.052, 0.044),
    new THREE.Vector3(0, -0.068, 0.052),
  ]);
  ribbonGroup.add(new THREE.Mesh(new THREE.TubeGeometry(charmCordCurve, 8, 0.008, 6, false), ribbonMat));

  const charmRimMat = makeClayMat({ color: 0xf7f1e5, roughness: 0.58 });
  const charmFaceMat = makeClayMat({ map: createCharmTexture(), roughness: 0.58 });
  const charm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.064, 0.064, 0.018, 22),
    [charmRimMat, charmFaceMat, charmFaceMat],
  );
  charm.rotation.x = Math.PI / 2;
  charm.position.set(0, -0.125, 0.052);
  ribbonGroup.add(charm);

  root.add(ribbonGroup);
  registerAnchor(
    'ribbon',
    ribbonGroup,
    [ribbonMat],
    0.18,
    new THREE.Vector3(0, -0.05, 0.04),
    new THREE.Vector3(0.0, 0.08, 1.32),
    0xa8e0c8,
    0.4,
  );

  // =========================================================================
  // 1. BLUE-RIMMED DOUBLE LILY + HALF-OPEN BUD (蓝边白重瓣百合 - Center-Left Hero!)
  // =========================================================================
  const lilyGroup = new THREE.Group();
  const blueLilyTex = createBotanicalPetalTexture({
    stops: [
      [0, '#D4EDC2'],
      [0.24, '#F4FAF0'],
      [0.86, '#FFFFFF'],
      [1, '#EAF3FF'],
    ],
    veinColor: 'rgba(176, 214, 174, 0.32)',
    rim: { color: 'rgba(38, 102, 222, 0.96)', fadeColor: 'rgba(92, 156, 242, 0.55)', width: 42, topBoost: 1.2 },
  });
  const blueLilyMat = makeClayMat({ map: blueLilyTex, emissive: 0x3b84f0, roughness: 0.72 });

  const lilyOuterGeo = createOrganicClayPetal({
    length: 0.34,
    width: 0.165,
    thickness: 0.018,
    curl: 0.14,
    cup: 0.07,
    ruffle: 0.022,
    broadTip: 0.48,
  });
  const lilyInnerGeo = createOrganicClayPetal({
    length: 0.27,
    width: 0.135,
    thickness: 0.016,
    curl: 0.09,
    cup: 0.06,
    ruffle: 0.018,
    broadTip: 0.50,
  });

  // Main dramatic blue-rimmed double lily (paper-clear & blossom-clear coordinates!)
  const heroLily = new THREE.Group();
  heroLily.position.set(-0.15, 1.12, 0.28);
  heroLily.rotation.set(0.28, 0.14, 0.08);
  addCalyxCup(heroLily, 1.25);

  for (let i = 0; i < 6; i++) {
    const h = new THREE.Group();
    h.rotation.z = (i / 6) * Math.PI * 2 + 0.18;
    const p = new THREE.Mesh(lilyOuterGeo, blueLilyMat);
    p.rotation.x = 0.86;
    h.add(p);
    heroLily.add(h);
  }
  for (let i = 0; i < 6; i++) {
    const h = new THREE.Group();
    h.rotation.z = (i / 6) * Math.PI * 2 + 0.7;
    const p = new THREE.Mesh(lilyInnerGeo, blueLilyMat);
    p.rotation.x = 0.52;
    p.position.z = 0.026;
    h.add(p);
    heroLily.add(h);
  }
  for (let s = 0; s < 6; s++) {
    const a = (s / 6) * Math.PI * 2;
    const filCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.02),
      new THREE.Vector3(Math.cos(a) * 0.032, Math.sin(a) * 0.032, 0.085),
      new THREE.Vector3(Math.cos(a) * 0.056, Math.sin(a) * 0.056, 0.13),
    ]);
    heroLily.add(new THREE.Mesh(new THREE.TubeGeometry(filCurve, 8, 0.005, 6, false), limeLeafMat));
    const anther = new THREE.Mesh(new THREE.CapsuleGeometry(0.010, 0.018, 6, 8), goldAntherMat);
    anther.position.copy(filCurve.getPoint(1));
    anther.rotation.set(0.4, a, 0.6);
    heroLily.add(anther);
  }
  lilyGroup.add(heroLily);
  addStemToWaist(lilyGroup, new THREE.Vector3(-0.14, 1.06, 0.19), 0.018);

  // Companion second partially-open blue-rimmed lily tucked just above-behind (seen clearly in the photos!)
  const budLily = new THREE.Group();
  budLily.position.set(-0.08, 1.24, 0.10);
  budLily.rotation.set(-0.22, 0.12, -0.18);
  addCalyxCup(budLily, 0.95);
  for (let i = 0; i < 5; i++) {
    const h = new THREE.Group();
    h.rotation.z = (i / 5) * Math.PI * 2;
    const p = new THREE.Mesh(lilyInnerGeo, blueLilyMat);
    p.scale.setScalar(0.85);
    p.rotation.x = 0.42;
    h.add(p);
    budLily.add(h);
  }
  lilyGroup.add(budLily);
  addStemToWaist(lilyGroup, new THREE.Vector3(-0.08, 1.16, 0.06), 0.014);

  root.add(lilyGroup);
  registerAnchor(
    'blue-lily',
    lilyGroup,
    [blueLilyMat],
    0.18,
    new THREE.Vector3(-0.15, 1.12, 0.30),
    new THREE.Vector3(-0.20, 0.14, 1.32),
    0x69b4ff,
    0.0,
  );

  // =========================================================================
  // 2. SKY-BLUE OPEN STAR LILY (冰蓝六瓣星花 - Upper-Center)
  // =========================================================================
  const skyStarGroup = new THREE.Group();
  const skyStarTex = createBotanicalPetalTexture({
    stops: [
      [0, '#F0F7FF'],
      [0.24, '#9BCBF6'],
      [0.68, '#5E9EE8'],
      [1, '#4482D6'],
    ],
    veinColor: 'rgba(225, 240, 255, 0.4)',
  });
  const skyStarMat = makeClayMat({ map: skyStarTex, emissive: 0x4d92ec, roughness: 0.72 });

  const starHead = new THREE.Group();
  starHead.position.set(0.03, 1.29, 0.14);
  starHead.rotation.set(0.20, -0.06, -0.05);
  addCalyxCup(starHead, 0.95);

  const starPetalGeo = createOrganicClayPetal({
    length: 0.25,
    width: 0.13,
    thickness: 0.017,
    curl: 0.08,
    cup: 0.055,
    broadTip: 0.56,
  });
  for (let i = 0; i < 6; i++) {
    const h = new THREE.Group();
    h.rotation.z = (i / 6) * Math.PI * 2;
    const p = new THREE.Mesh(starPetalGeo, skyStarMat);
    p.rotation.x = 0.78 + (i % 2) * 0.10;
    h.add(p);
    starHead.add(h);
  }
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2;
    const fil = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.09, 6), goldAntherMat);
    fil.position.set(Math.cos(a) * 0.022, Math.sin(a) * 0.022, 0.055);
    fil.rotation.x = Math.PI / 2 - 0.15;
    starHead.add(fil);
  }
  skyStarGroup.add(starHead);
  addStemToWaist(skyStarGroup, new THREE.Vector3(0.03, 1.24, 0.08), 0.014);

  root.add(skyStarGroup);
  registerAnchor(
    'sky-star',
    skyStarGroup,
    [skyStarMat],
    0.17,
    new THREE.Vector3(0.03, 1.29, 0.17),
    new THREE.Vector3(0.06, 0.18, 1.28),
    0x78beff,
    1.1,
  );

  // =========================================================================
  // 3. BROAD SPOON-PETAL CREAM-MINT OPEN TULIPS ×2 (奶白浅绿绽放郁金香!)
  // =========================================================================
  const mintTulipGroup = new THREE.Group();
  const mintTulipTex = createBotanicalPetalTexture({
    stops: [
      [0, '#F8F0BE'], // warm sunny yellow-cream base
      [0.26, '#FCFDF7'], // pure creamy ivory body
      [0.74, '#D9F1D4'], // tender mint blush
      [1, '#A6DBA0'], // soft apple-mint rim
    ],
    veinColor: 'rgba(164, 210, 162, 0.35)',
  });
  const mintTulipMat = makeClayMat({ map: mintTulipTex, emissive: 0x7fd69a, roughness: 0.72 });

  // Broad rounded spoon petals (NOT sharp stars — matches the wide translucent tulips in the photos!)
  const tulipOuterGeo = createOrganicClayPetal({
    length: 0.24,
    width: 0.185,
    thickness: 0.019,
    curl: 0.055,
    cup: 0.085,
    broadTip: 0.78,
  });
  const tulipInnerGeo = createOrganicClayPetal({
    length: 0.22,
    width: 0.165,
    thickness: 0.017,
    curl: 0.04,
    cup: 0.075,
    broadTip: 0.78,
  });

  const buildSpoonTulip = (
    pos: [number, number, number],
    rot: [number, number, number],
    scale: number,
  ) => {
    const head = new THREE.Group();
    head.position.set(...pos);
    head.rotation.set(...rot);
    head.scale.setScalar(scale);
    addCalyxCup(head, 0.9);

    for (let i = 0; i < 3; i++) {
      const h = new THREE.Group();
      h.rotation.z = (i / 3) * Math.PI * 2;
      const p = new THREE.Mesh(tulipOuterGeo, mintTulipMat);
      p.rotation.x = 0.82;
      h.add(p);
      head.add(h);
    }
    for (let i = 0; i < 3; i++) {
      const h = new THREE.Group();
      h.rotation.z = (i / 3) * Math.PI * 2 + Math.PI / 3;
      const p = new THREE.Mesh(tulipInnerGeo, mintTulipMat);
      p.rotation.x = 0.64;
      p.position.z = 0.018;
      h.add(p);
      head.add(h);
    }
    // Soft creamy cup bowl in the center so inner petals blend smoothly without hard seam
    const cupBase = new THREE.Mesh(new THREE.SphereGeometry(0.056, 14, 12), makeClayMat({ color: 0xf8f4d4, roughness: 0.72 }));
    cupBase.scale.set(1.15, 1.15, 0.55);
    cupBase.position.z = 0.022;
    head.add(cupBase);

    // Sunny yellow stamen tuft in the heart
    const pistil = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 10), limeLeafMat);
    pistil.position.z = 0.048;
    head.add(pistil);
    for (let s = 0; s < 6; s++) {
      const a = (s / 6) * Math.PI * 2;
      const st = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.024, 6, 6), goldAntherMat);
      st.position.set(Math.cos(a) * 0.032, Math.sin(a) * 0.032, 0.058);
      st.rotation.set(0.3, a, 0.4);
      head.add(st);
    }
    return head;
  };

  mintTulipGroup.add(
    buildSpoonTulip([0.30, 1.22, 0.22], [0.16, -0.22, -0.10], 1.04),
    buildSpoonTulip([0.27, 0.85, 0.49], [0.28, -0.18, 0.08], 0.96),
  );
  addStemToWaist(mintTulipGroup, new THREE.Vector3(0.28, 1.16, 0.15), 0.015);
  addStemToWaist(mintTulipGroup, new THREE.Vector3(0.25, 0.83, 0.40), 0.014);

  root.add(mintTulipGroup);
  registerAnchor(
    'mint-tulip',
    mintTulipGroup,
    [mintTulipMat],
    0.17,
    new THREE.Vector3(0.30, 1.22, 0.24),
    new THREE.Vector3(0.38, 0.12, 1.34),
    0x9ee8b2,
    2.0,
  );

  // =========================================================================
  // 4. LACY SEAFOAM-MINT SCABIOSA POMPOMS ×4 (薄荷绿松虫草绒球)
  // =========================================================================
  const scabiosaGroup = new THREE.Group();
  const scabOuterMat = makeClayMat({ color: 0xb7ead9, emissive: 0x5bc9ac, roughness: 0.78 });
  const scabInnerMat = makeClayMat({ color: 0xdff8ef, emissive: 0x70d8be, roughness: 0.75 });
  const scabFrillGeo = createOrganicClayPetal({
    length: 0.08,
    width: 0.055,
    thickness: 0.010,
    curl: 0.02,
    cup: 0.02,
    broadTip: 0.72,
  });
  const beadGeo = new THREE.SphereGeometry(0.018, 8, 8);

  const buildLacyScabiosa = (pos: [number, number, number], rot: [number, number, number], scale: number) => {
    const pom = new THREE.Group();
    pom.position.set(...pos);
    pom.rotation.set(...rot);
    pom.scale.setScalar(scale);
    addCalyxCup(pom, 0.75);

    // Outer frilly skirt of 12 delicate mint petals
    for (let i = 0; i < 12; i++) {
      const h = new THREE.Group();
      h.rotation.z = (i / 12) * Math.PI * 2;
      const p = new THREE.Mesh(scabFrillGeo, scabOuterMat);
      p.rotation.x = 1.05;
      p.position.y = 0.035;
      h.add(p);
      pom.add(h);
    }
    // Fluffy pincushion dome of 24 micro-beads
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), scabOuterMat);
    dome.scale.set(1, 1, 0.72);
    pom.add(dome);
    for (let k = 0; k < 24; k++) {
      const frac = k / 24;
      const phi = Math.acos(1 - frac * 0.85);
      const theta = k * 2.3999632;
      const b = new THREE.Mesh(beadGeo, k % 2 === 0 ? scabInnerMat : scabOuterMat);
      const r = 0.068 + frac * 0.022;
      b.position.set(
        Math.sin(phi) * Math.cos(theta) * r,
        Math.sin(phi) * Math.sin(theta) * r,
        Math.cos(phi) * r * 0.72 + 0.01,
      );
      pom.add(b);
    }
    return pom;
  };

  scabiosaGroup.add(
    buildLacyScabiosa([-0.26, 1.32, 0.12], [0.16, 0.22, 0], 1.12),
    buildLacyScabiosa([-0.32, 1.17, 0.16], [0.22, 0.26, 0.1], 1.0),
    buildLacyScabiosa([-0.02, 0.72, 0.56], [0.32, 0.04, 0], 1.04),
    buildLacyScabiosa([0.44, 1.16, 0.14], [0.16, -0.34, -0.1], 0.92),
  );
  addStemToWaist(scabiosaGroup, new THREE.Vector3(-0.26, 1.26, 0.08), 0.012);
  addStemToWaist(scabiosaGroup, new THREE.Vector3(-0.02, 0.72, 0.46), 0.012);

  root.add(scabiosaGroup);
  registerAnchor(
    'mint-scabiosa',
    scabiosaGroup,
    [scabOuterMat, scabInnerMat],
    0.16,
    new THREE.Vector3(-0.27, 1.30, 0.15),
    new THREE.Vector3(-0.34, 0.18, 1.30),
    0x8debd4,
    2.9,
  );

  // =========================================================================
  // 5. FROST-BLUE ROSE + MINT ROSE + BLUE CARNATION + WHITE 4-PETAL HYDRANGEA
  // =========================================================================
  const roseDuoGroup = new THREE.Group();
  const iceRoseTex = createBotanicalPetalTexture({
    stops: [
      [0, '#ECF7FF'],
      [0.58, '#A1D3F6'],
      [1, '#58A2E8'],
    ],
    rim: { color: 'rgba(56, 128, 224, 0.72)', fadeColor: 'rgba(116, 180, 245, 0.32)', width: 26 },
  });
  const iceRoseMat = makeClayMat({ map: iceRoseTex, emissive: 0x5aaef2, roughness: 0.72 });

  const greenRoseTex = createBotanicalPetalTexture({
    stops: [
      [0, '#F1FAEC'],
      [0.56, '#B5DFAA'],
      [1, '#79B874'],
    ],
  });
  const greenRoseMat = makeClayMat({ map: greenRoseTex, emissive: 0x6dc786, roughness: 0.74 });

  const blueCarnMat = makeClayMat({ color: 0x8ccaf5, emissive: 0x4f9ae6, roughness: 0.76 });

  const rosePetalGeo = createOrganicClayPetal({
    length: 0.145,
    width: 0.14,
    thickness: 0.016,
    curl: 0.045,
    cup: 0.078,
    ruffle: 0.008,
    broadTip: 0.76,
  });

  const buildLayeredRose = (
    mat: THREE.MeshStandardMaterial,
    pos: [number, number, number],
    rot: [number, number, number],
    scale = 1.0,
  ) => {
    const rose = new THREE.Group();
    rose.position.set(...pos);
    rose.rotation.set(...rot);
    rose.scale.setScalar(scale);
    addCalyxCup(rose, 0.9);

    const bud = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 14), mat);
    bud.scale.set(1, 1, 1.1);
    bud.position.z = 0.028;
    rose.add(bud);

    // 4 tightly nested spiraled tiers (22 plump clay petals!)
    [
      { count: 4, tilt: 0.22, rad: 0.020, sc: 0.56, z: 0.026 },
      { count: 5, tilt: 0.42, rad: 0.038, sc: 0.74, z: 0.018 },
      { count: 6, tilt: 0.66, rad: 0.056, sc: 0.92, z: 0.008 },
      { count: 7, tilt: 0.90, rad: 0.072, sc: 1.06, z: 0.0 },
    ].forEach((tier, tIdx) => {
      for (let i = 0; i < tier.count; i++) {
        const h = new THREE.Group();
        h.rotation.z = (i / tier.count) * Math.PI * 2 + tIdx * 0.62;
        const p = new THREE.Mesh(rosePetalGeo, mat);
        p.scale.setScalar(tier.sc);
        p.position.set(0, tier.rad, tier.z);
        p.rotation.x = tier.tilt;
        h.add(p);
        rose.add(h);
      }
    });
    return rose;
  };

  roseDuoGroup.add(
    buildLayeredRose(iceRoseMat, [0.12, 1.03, 0.42], [0.22, -0.14, 0], 1.02),
    buildLayeredRose(greenRoseMat, [0.40, 1.03, 0.37], [0.20, -0.32, -0.1], 0.96),
    // Soft sky-blue carnation tucked lower-left cleanly in front of left wrap fold!
    buildLayeredRose(blueCarnMat, [-0.23, 0.83, 0.50], [0.30, 0.18, 0.1], 0.84),
  );
  addStemToWaist(roseDuoGroup, new THREE.Vector3(0.12, 0.98, 0.33), 0.015);
  addStemToWaist(roseDuoGroup, new THREE.Vector3(0.38, 0.98, 0.28), 0.014);

  // Iconic pure-white 4-petal matte hydrangea with tiny sky-blue center bead (paper-clear!)
  const whiteHyd = new THREE.Group();
  whiteHyd.position.set(0.43, 0.91, 0.38);
  whiteHyd.rotation.set(0.24, -0.22, 0.14);
  const hydMat = makeClayMat({ color: 0xfbfdf9, emissive: 0x8cc9ec, roughness: 0.72 });
  const hydDotMat = makeClayMat({ color: 0x6eaee8, roughness: 0.68 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const pet = new THREE.Mesh(new THREE.SphereGeometry(0.054, 12, 12), hydMat);
    pet.scale.set(1.06, 0.95, 0.40);
    pet.position.set(Math.cos(a) * 0.048, Math.sin(a) * 0.048, 0);
    whiteHyd.add(pet);
  }
  const hydDot = new THREE.Mesh(new THREE.SphereGeometry(0.020, 10, 10), hydDotMat);
  hydDot.position.z = 0.022;
  whiteHyd.add(hydDot);
  roseDuoGroup.add(whiteHyd);

  // Cute mint-aqua 5-petal blossom with yellow eye nestled below blue lily
  const aquaBlossom = new THREE.Group();
  aquaBlossom.position.set(-0.07, 0.89, 0.40);
  aquaBlossom.rotation.set(0.30, 0.05, 0.1);
  const aquaMat = makeClayMat({ color: 0x9ce3db, emissive: 0x5cc5bc, roughness: 0.72 });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const pet = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 10), aquaMat);
    pet.scale.set(1.0, 0.9, 0.4);
    pet.position.set(Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0);
    aquaBlossom.add(pet);
  }
  const aquaEye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 10, 10), goldAntherMat);
  aquaEye.position.z = 0.018;
  aquaBlossom.add(aquaEye);
  roseDuoGroup.add(aquaBlossom);

  // Soft sky-blue hydrangea cluster peeking along the right edge (paper-clear!)
  const blueHydCluster = new THREE.Group();
  blueHydCluster.position.set(0.55, 0.98, 0.29);
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2;
    const fl = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), blueCarnMat);
    fl.position.set(Math.cos(a) * 0.06, Math.sin(a) * 0.06, (k % 2) * 0.025);
    blueHydCluster.add(fl);
  }
  roseDuoGroup.add(blueHydCluster);

  root.add(roseDuoGroup);
  registerAnchor(
    'ice-rose',
    roseDuoGroup,
    [iceRoseMat, greenRoseMat, hydMat, blueCarnMat, aquaMat],
    0.17,
    new THREE.Vector3(0.13, 1.03, 0.44),
    new THREE.Vector3(0.28, 0.14, 1.30),
    0x85ccf8,
    3.7,
  );

  // =========================================================================
  // 6. ARCHING SKY-BLUE & IVORY DELPHINIUM SPIRES + FEATHERY LIME SPRIGS
  // =========================================================================
  const delphGroup = new THREE.Group();
  const delphBlueMat = makeClayMat({ color: 0xb6daf7, emissive: 0x5ea2eb, roughness: 0.74 });
  const delphIvoryMat = makeClayMat({ color: 0xf4f8ed, emissive: 0x8fd4b2, roughness: 0.75 });
  const delphPetalGeo = new THREE.SphereGeometry(0.034, 10, 10);

  const buildDelphiniumSpire = (points: THREE.Vector3[], florets: number) => {
    const curve = new THREE.CatmullRomCurve3(points);
    const spire = new THREE.Group();
    spire.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.013, 8, false), stemMat));

    for (let i = 0; i < florets; i++) {
      const t = 0.34 + (i / (florets - 1)) * 0.65;
      const pt = curve.getPoint(t);
      const fl = new THREE.Group();
      fl.position.copy(pt);
      const mat = t > 0.74 ? delphIvoryMat : delphBlueMat;
      const sz = 1.08 - (t - 0.34) * 0.55;

      if (t > 0.90) {
        fl.add(new THREE.Mesh(new THREE.SphereGeometry(0.036 * sz, 10, 10), delphIvoryMat));
      } else {
        for (let p = 0; p < 5; p++) {
          const ang = (p / 5) * Math.PI * 2;
          const pet = new THREE.Mesh(delphPetalGeo, mat);
          pet.scale.set(sz, sz, 0.45 * sz);
          pet.position.set(Math.cos(ang) * 0.034 * sz, Math.sin(ang) * 0.034 * sz, 0.014);
          fl.add(pet);
        }
        const ctr = new THREE.Mesh(new THREE.SphereGeometry(0.014 * sz, 8, 8), goldAntherMat);
        ctr.position.z = 0.022;
        fl.add(ctr);
      }
      fl.rotation.set(0.20, (i % 2 === 0 ? 1 : -1) * 0.42, 0);
      spire.add(fl);
    }
    return spire;
  };

  // 4 graceful delphinium spires framing upper-left & upper-right (all rooted smoothly inside waist!)
  delphGroup.add(
    buildDelphiniumSpire(
      [
        new THREE.Vector3(-0.08, 0.52, 0.02),
        new THREE.Vector3(-0.42, 1.30, 0.02),
        new THREE.Vector3(-0.68, 1.72, 0.04),
      ],
      10,
    ),
    buildDelphiniumSpire(
      [
        new THREE.Vector3(-0.05, 0.52, 0.02),
        new THREE.Vector3(-0.30, 1.24, 0.05),
        new THREE.Vector3(-0.48, 1.62, 0.06),
      ],
      8,
    ),
    buildDelphiniumSpire(
      [
        new THREE.Vector3(0.08, 0.52, 0.02),
        new THREE.Vector3(0.40, 1.32, 0.02),
        new THREE.Vector3(0.62, 1.66, 0.03),
      ],
      9,
    ),
    buildDelphiniumSpire(
      [
        new THREE.Vector3(0.05, 0.52, 0.02),
        new THREE.Vector3(0.28, 1.28, 0.04),
        new THREE.Vector3(0.44, 1.56, 0.05),
      ],
      7,
    ),
  );

  // Delicate feathery lime-green filler sprigs rising at top-center (matching the airy green tips in the photo!)
  const sprigBudGeo = new THREE.SphereGeometry(0.015, 7, 7);
  [
    [-0.14, 1.54, 0.02],
    [-0.04, 1.60, 0.0],
    [0.14, 1.56, 0.02],
  ].forEach(([sx, sy, sz]) => {
    const c = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 0.25, 0.78, 0.02),
      new THREE.Vector3(sx * 0.72, 1.26, sz + 0.02),
      new THREE.Vector3(sx, sy, sz + 0.02),
    ]);
    delphGroup.add(new THREE.Mesh(new THREE.TubeGeometry(c, 10, 0.006, 5, false), limeLeafMat));
    for (let k = 0; k < 10; k++) {
      const pt = c.getPoint(0.45 + (k / 10) * 0.55);
      const b = new THREE.Mesh(sprigBudGeo, limeLeafMat);
      b.position.set(pt.x + Math.sin(k * 2.4) * 0.04, pt.y + Math.cos(k * 1.9) * 0.03, pt.z + 0.015);
      delphGroup.add(b);
    }
  });

  root.add(delphGroup);
  registerAnchor(
    'delphinium',
    delphGroup,
    [delphBlueMat, delphIvoryMat],
    0.18,
    new THREE.Vector3(-0.52, 1.54, 0.05),
    new THREE.Vector3(-0.34, 0.22, 1.42),
    0x9bd2ff,
    4.6,
  );

  // =========================================================================
  // 7. CASCADING WHITE GLADIOLUS + APPLE-GREEN STOCK + AIRY GOLDEN GRASS WISPS
  // =========================================================================
  const stockGroup = new THREE.Group();
  const appleGreenMat = makeClayMat({ color: 0xa3df84, emissive: 0x5ab85c, roughness: 0.76 });
  const limeCoreMat = makeClayMat({ color: 0xd8f6c2, roughness: 0.74 });
  const whiteGladMat = makeClayMat({ color: 0xfbfdf7, emissive: 0x9cd8c8, roughness: 0.74 });

  // Lower-left lush cascading apple-green Matthiola Stock florets (all paper-clear!)
  const stockCoords: Array<[number, number, number, number]> = [
    [-0.44, 0.88, 0.38, 1.02],
    [-0.36, 0.80, 0.38, 0.94],
    [-0.50, 0.97, 0.34, 0.96],
    [-0.27, 0.73, 0.42, 0.88],
    [-0.40, 0.74, 0.34, 0.88],
    [-0.47, 0.83, 0.34, 0.86],
    [-0.34, 0.89, 0.34, 0.86],
  ];
  stockCoords.forEach(([x, y, z, s]) => {
    const fl = new THREE.Group();
    fl.position.set(x, y, z);
    fl.scale.setScalar(s);
    for (let p = 0; p < 4; p++) {
      const a = (p / 4) * Math.PI * 2 + x * 4;
      const pet = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 10), appleGreenMat);
      pet.scale.set(1.06, 0.94, 0.52);
      pet.position.set(Math.cos(a) * 0.036, Math.sin(a) * 0.036, 0);
      fl.add(pet);
    }
    const ctr = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), limeCoreMat);
    ctr.position.z = 0.024;
    fl.add(ctr);
    stockGroup.add(fl);
  });
  addStemToWaist(stockGroup, new THREE.Vector3(-0.27, 0.84, 0.14), 0.015);

  // 3 cascading ruffled creamy-white Gladiolus blossoms on the mid-left (paper-clear!)
  const gladPetalGeo = createOrganicClayPetal({
    length: 0.22,
    width: 0.155,
    thickness: 0.017,
    curl: 0.085,
    cup: 0.075,
    ruffle: 0.016,
    broadTip: 0.74,
  });
  [
    [-0.57, 1.13, 0.36, -0.36, 1.0],
    [-0.52, 1.32, 0.31, -0.22, 0.92],
    [-0.53, 0.99, 0.42, -0.45, 0.88],
  ].forEach(([x, y, z, rz, sc]) => {
    const bell = new THREE.Group();
    bell.position.set(x, y, z);
    bell.rotation.set(0.24, 0.44, rz);
    bell.scale.setScalar(sc);
    addCalyxCup(bell, 0.85);
    for (let i = 0; i < 6; i++) {
      const h = new THREE.Group();
      h.rotation.z = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(gladPetalGeo, whiteGladMat);
      p.rotation.x = 0.66 + (i % 2) * 0.1;
      h.add(p);
      bell.add(h);
    }
    stockGroup.add(bell);
  });
  addStemToWaist(stockGroup, new THREE.Vector3(-0.40, 1.10, 0.22), 0.015);

  // 16 airy sweeping sage-green panicum grass strands routed cleanly OVER the right wrap rim (zero piercing!)
  const grassMat = makeClayMat({ color: 0x93ba6a, roughness: 0.78 });
  for (let g = 0; g < 16; g++) {
    const spread = (g / 15 - 0.5) * 0.52;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.22, 1.22, 0.10),
      new THREE.Vector3(0.46, 1.50, 0.12 + spread * 0.08),
      new THREE.Vector3(0.84 + (g % 3) * 0.06, 1.64 + spread * 0.24, 0.12),
    ]);
    stockGroup.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.0045, 5, false), grassMat));
    [0.72, 0.88, 1.0].forEach((u) => {
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.012, 7, 7), goldAntherMat);
      bead.position.copy(curve.getPoint(u));
      stockGroup.add(bead);
    });
  }

  root.add(stockGroup);
  registerAnchor(
    'green-stock',
    stockGroup,
    [appleGreenMat, whiteGladMat, grassMat],
    0.18,
    new THREE.Vector3(-0.50, 1.04, 0.36),
    new THREE.Vector3(-0.42, 0.14, 1.38),
    0x9be88c,
    5.4,
  );

  // =========================================================================
  // 8. LUSH POINTED RUSCUS FOLIAGE (All 10 Leaves Strictly Paper-Clear!)
  // =========================================================================
  const foliageGroup = new THREE.Group();
  const leafGeo = createOrganicClayPetal({
    length: 0.28,
    width: 0.105,
    thickness: 0.015,
    curl: 0.09,
    cup: 0.03,
    broadTip: 0.42,
  });

  const leafSpecs: Array<[number, number, number, number, number, number, THREE.Material]> = [
    [-0.52, 0.76, 0.24, 0.34, 0.36, 1.05, darkLeafMat],
    [-0.46, 0.70, 0.28, 0.42, 0.24, 1.24, midLeafMat],
    [-0.23, 0.86, 0.05, 0.26, 0.40, 0.88, darkLeafMat],
    [0.20, 0.86, 0.05, 0.28, -0.34, -0.96, darkLeafMat],
    [0.52, 0.76, 0.26, 0.36, -0.24, -1.16, midLeafMat],
    [-0.36, 1.24, 0.08, 0.05, 0.20, 0.42, darkLeafMat],
    [0.06, 1.44, 0.04, 0.02, 0.0, -0.06, midLeafMat],
    [0.42, 1.30, 0.06, 0.04, -0.20, -0.40, darkLeafMat],
    [-0.14, 1.38, 0.05, 0.02, 0.12, 0.20, limeLeafMat],
    [0.24, 1.34, 0.05, 0.04, -0.14, -0.24, limeLeafMat],
  ];
  leafSpecs.forEach(([x, y, z, rx, ry, rz, mat]) => {
    const lf = new THREE.Mesh(leafGeo, mat);
    lf.position.set(x, y, z);
    lf.rotation.set(rx, ry, rz);
    foliageGroup.add(lf);
  });
  root.add(applyShadows(foliageGroup));

  // =========================================================================
  // ANIMATION LOOP (Gentle Organic Clay Breath + Tactile Bounce, ZERO Blowout!)
  // =========================================================================
  return {
    root,
    anchors,
    hitMeshes,
    update(elapsed: number, dt: number, _litRatio: number) {
      root.rotation.z = Math.sin(elapsed * 0.68) * 0.010;
      root.position.y = 0.95 + Math.sin(elapsed * 0.95) * 0.004;

      const lerpFactor = Math.min(1, dt * 7.0);

      for (const st of animatedStates) {
        let targetGlow = 0.0;
        let targetScale = st.baseScale;
        let targetLift = 0.0;
        let targetLight = 0.0;

        if (st.lit) {
          targetGlow = 0.05 + Math.sin(elapsed * 1.6 + st.phase) * 0.014;
          targetLight = 0.14;
        }
        if (st.hovered) {
          targetGlow = 0.095;
          targetScale = st.baseScale * 1.055;
          targetLift = 0.020;
          targetLight = 0.22;
        }
        if (st.selected) {
          targetGlow = 0.13;
          targetScale = st.baseScale * 1.065;
          targetLift = 0.025;
          targetLight = 0.26;
        }

        st.currentGlow += (targetGlow - st.currentGlow) * lerpFactor;
        st.currentScale += (targetScale - st.currentScale) * lerpFactor;
        st.currentLift += (targetLift - st.currentLift) * lerpFactor;

        for (const mat of st.materials) {
          mat.emissiveIntensity = st.currentGlow;
        }
        st.group.scale.setScalar(st.currentScale);
        st.group.position.y = st.basePos.y + st.currentLift;
        st.group.rotation.z = st.baseRot.z + Math.sin(elapsed * 1.0 + st.phase) * 0.012;
        st.bloomLight.intensity += (targetLight - st.bloomLight.intensity) * lerpFactor;
      }
    },
  };
}
