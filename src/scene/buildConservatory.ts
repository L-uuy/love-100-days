import * as THREE from 'three';
import type { ConservatoryHandle, PropId } from '../types';

/**
 * 构建法式微缩粘土花房（灵感源自参考图：暖砖奶白外墙、鼠尾草绿与雾霾蓝百叶窗、条纹遮阳篷、
 * 木制手推花车、石板露台与熟铁栏杆、推门可见温馨阳光花艺工作室与 7 串逐级点亮的暖光灯串）。
 * 全程采用温润哑光粘土/陶瓷质感（roughness 0.72~0.88），配合真实软阴影，绝不单调也不刺眼。
 */
export function buildConservatory(): ConservatoryHandle {
  const root = new THREE.Group();
  root.name = 'ClayFlowerShopDiorama';

  // === Handcrafted Matte Polymer-Clay Materials ===
  const clayMat = (hex: number, roughness = 0.82, metalness = 0.03) =>
    new THREE.MeshStandardMaterial({ color: hex, roughness, metalness });

  // Hand-painted soft clay brick & cream stone textures for Parisian dollhouse depth
  const makeBrickTexture = (baseHex: string, mortarHex: string, altHex: string) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = mortarHex;
    ctx.fillRect(0, 0, 256, 256);
    const rows = 8;
    const cols = 4;
    const rh = 256 / rows;
    const cw = 256 / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let col = -1; col <= cols; col++) {
        ctx.fillStyle = (r * 3 + col) % 3 === 0 ? altHex : baseHex;
        ctx.fillRect(col * cw + offset + 3, r * rh + 3, cw - 6, rh - 6);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    return tex;
  };

  const creamPlasterMat = new THREE.MeshStandardMaterial({
    map: makeBrickTexture('#f0e9dd', '#ded5c5', '#eae2d4'),
    roughness: 0.86,
    metalness: 0.02,
  });
  const warmBrickMat = new THREE.MeshStandardMaterial({
    map: makeBrickTexture('#8e5648', '#b89f8d', '#7f4c40'),
    roughness: 0.88,
    metalness: 0.02,
  });
  const sageShutterMat = clayMat(0x638772, 0.78); // her favorite green!
  const mintTrimMat = clayMat(0x9bc4ab, 0.76);
  const blueShutterMat = clayMat(0x6f96b4, 0.78); // her second favorite blue!
  const skyAccentMat = clayMat(0x98bdd9, 0.76);
  const darkIronMat = clayMat(0x3a3736, 0.56, 0.35);
  const oakWoodMat = clayMat(0x8c6244, 0.76);
  const lightOakMat = clayMat(0xb88b63, 0.74);
  const darkWoodMat = clayMat(0x5b4031, 0.78);
  const cobbleMat = clayMat(0x9b968c, 0.9);
  const stoneWallMat = clayMat(0x868176, 0.9);
  const terracottaMat = clayMat(0xc47a5b, 0.8);
  const celadonPotMat = clayMat(0x9bc7b8, 0.65);
  const creamWhiteMat = clayMat(0xf8f4ec, 0.75);
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd9b87a,
    roughness: 0.36,
    metalness: 0.65,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xd9eef5,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // Striped sage-and-cream awning canvas texture
  const makeStripedTexture = (c1: string, c2: string) => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const stripes = 12;
    const w = c.width / stripes;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? c1 : c2;
      ctx.fillRect(i * w, 0, w, c.height);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };

  // Cream-and-sage checkerboard floor texture
  const makeTileTexture = () => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    const n = 4;
    const s = 256 / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#ebe4d6' : '#d4dfd5';
        ctx.fillRect(x * s, y * s, s, s);
      }
    }
    ctx.strokeStyle = 'rgba(120, 114, 102, 0.22)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath();
      ctx.moveTo(i * s, 0);
      ctx.lineTo(i * s, 256);
      ctx.moveTo(0, i * s);
      ctx.lineTo(256, i * s);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.5, 3.5);
    return tex;
  };

  // Hand-painted chalkboard "100 DAYS" sign texture
  const makeSignTexture = () => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 320;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#2d4039';
    ctx.fillRect(0, 0, 256, 320);
    ctx.strokeStyle = '#d9ccb2';
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, 228, 292);
    ctx.fillStyle = '#f5eee0';
    ctx.font = '600 58px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('100', 128, 128);
    ctx.font = '400 22px Georgia, serif';
    ctx.fillStyle = '#a8dec4';
    ctx.fillText('DAYS', 128, 166);
    ctx.font = '400 18px "Songti SC", serif';
    ctx.fillStyle = '#e7dfd0';
    ctx.fillText('永不凋谢的花房', 128, 224);
    ctx.fillStyle = '#92c8f0';
    ctx.fillText('✦ OPEN ✦', 128, 266);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const shadowify = <T extends THREE.Object3D>(obj: T, cast = true, receive = true): T => {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = cast;
        child.receiveShadow = receive;
      }
    });
    return obj;
  };

  // =========================================================================
  // 1. MINIATURE DIORAMA TERRACE BASE & COBBLESTONE STREET
  // =========================================================================
  // Lush soft diorama ground base extending smoothly into distance
  const lawn = new THREE.Mesh(new THREE.CircleGeometry(36, 48), clayMat(0x526e5c, 0.95));
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.58;
  lawn.receiveShadow = true;
  root.add(lawn);

  // Raised diorama stone terrace platform (like Image 2!)
  const terraceBase = shadowify(new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.6, 12.2), stoneWallMat), false, true);
  terraceBase.position.set(0, -0.3, 1.4);
  root.add(terraceBase);

  // Front cobblestone walkway strip outside the shop
  const walkway = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.08, 3.0), cobbleMat);
  walkway.position.set(0, 0.0, 5.9);
  walkway.receiveShadow = true;
  root.add(walkway);

  // Checkerboard cream-and-sage tile floor inside the flower shop
  const floorTileMat = new THREE.MeshStandardMaterial({
    map: makeTileTexture(),
    roughness: 0.78,
    metalness: 0.02,
  });
  const shopFloor = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.08, 8.8), floorTileMat);
  shopFloor.position.set(0, 0.0, 0);
  shopFloor.receiveShadow = true;
  root.add(shopFloor);

  // Wrought-iron balustrade railing along front edge of the stone terrace (z = 7.25)
  const railGroup = new THREE.Group();
  const railZ = 7.25;
  // Leave central entry opening [-1.45, +1.45] so path flows cleanly into shop doors
  [-1, 1].forEach((side) => {
    const startX = side * 1.45;
    const endX = side * 5.4;
    const len = Math.abs(endX - startX);
    const midX = (startX + endX) / 2;

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.07, 0.07), darkIronMat);
    topRail.position.set(midX, 0.88, railZ);
    const botRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.06, 0.06), darkIronMat);
    botRail.position.set(midX, 0.16, railZ);
    railGroup.add(topRail, botRail);

    const posts = 9;
    for (let i = 0; i <= posts; i++) {
      const px = startX + (endX - startX) * (i / posts);
      const isEnd = i === 0 || i === posts;
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(isEnd ? 0.055 : 0.022, isEnd ? 0.065 : 0.022, isEnd ? 0.96 : 0.74, 8),
        darkIronMat,
      );
      post.position.set(px, isEnd ? 0.48 : 0.52, railZ);
      railGroup.add(post);
      if (isEnd) {
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), darkIronMat);
        cap.position.set(px, 0.98, railZ);
        railGroup.add(cap);
      }
    }
  });
  // Two cute front steps leading onto the terrace at x = 0, z = 7.55
  const step1 = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.24, 0.65), cobbleMat);
  step1.position.set(0, -0.14, 7.6);
  const step2 = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.24, 0.65), cobbleMat);
  step2.position.set(0, -0.38, 8.2);
  railGroup.add(step1, step2);
  root.add(shadowify(railGroup));

  // =========================================================================
  // 2. PARISIAN CLAY FLOWER SHOP ARCHITECTURE (z = +4.4 facade, 2 stories!)
  // =========================================================================
  const frontZ = 4.4;
  const backZ = -4.4;
  const sideX = 4.6;
  const firstH = 3.55;
  const secondH = 2.65;

  // Helper: Clay miniature window with sage/blue louvered shutters & overflowing flower box!
  const buildShutteredWindow = (
    x: number,
    y: number,
    z: number,
    rotY: number,
    shutterMat: THREE.Material,
    w = 1.28,
    h = 1.52,
  ) => {
    const win = new THREE.Group();
    win.position.set(x, y, z);
    win.rotation.y = rotY;

    // Cream frame surround
    const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(w + 0.14, h + 0.14, 0.12), creamWhiteMat);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, h - 0.04), glassMat);
    pane.position.z = 0.04;
    // Warm cozy interior glow behind upper windows
    const backGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(w - 0.08, h - 0.08),
      new THREE.MeshStandardMaterial({
        color: 0xf4e4c8,
        emissive: 0xdca96a,
        emissiveIntensity: 0.22,
        roughness: 0.9,
      }),
    );
    backGlow.position.z = -0.02;
    win.add(frameOuter, backGlow, pane);

    // Mullion crossbars
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, h, 0.08), creamWhiteMat);
    vBar.position.z = 0.05;
    const hBar1 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.08), creamWhiteMat);
    hBar1.position.set(0, h * 0.18, 0.05);
    const hBar2 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.08), creamWhiteMat);
    hBar2.position.set(0, -h * 0.18, 0.05);
    win.add(vBar, hBar1, hBar2);

    // Paired louvered wooden shutters (sage green or powder blue!)
    [-1, 1].forEach((s) => {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.46, h + 0.06, 0.07), shutterMat);
      sh.position.set(s * (w / 2 + 0.28), 0, 0.08);
      win.add(sh);
    });

    // Window sill flower box bursting with tiny clay greenery & blue/white blossoms
    const box = new THREE.Mesh(new THREE.BoxGeometry(w + 0.26, 0.26, 0.34), creamWhiteMat);
    box.position.set(0, -h / 2 - 0.12, 0.18);
    win.add(box);
    for (let k = 0; k < 7; k++) {
      const fx = -w * 0.45 + (k / 6) * w * 0.9;
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(0.14 + (k % 2) * 0.04, 10, 10),
        k % 2 === 0 ? sageShutterMat : mintTrimMat,
      );
      bush.position.set(fx, -h / 2 + 0.04, 0.18 + (k % 2) * 0.04);
      win.add(bush);
      const bud = new THREE.Mesh(
        new THREE.SphereGeometry(0.065, 8, 8),
        k % 3 === 0 ? skyAccentMat : creamWhiteMat,
      );
      bud.position.set(fx + 0.02, -h / 2 + 0.16, 0.22);
      win.add(bud);
    }

    return shadowify(win);
  };

  // --- Front Wall Lower Story (Warm Brick left & right of central French doors) ---
  const doorHalfW = 1.05;
  const doorH = 2.95;
  const wingW = sideX - doorHalfW; // 3.55

  [-1, 1].forEach((side) => {
    const wx = side * (doorHalfW + wingW / 2);
    const brickWall = new THREE.Mesh(new THREE.BoxGeometry(wingW, firstH, 0.32), warmBrickMat);
    brickWall.position.set(wx, firstH / 2, frontZ);
    root.add(shadowify(brickWall));

    // Charming framed storefront showcase windows with warm sunlit flower display behind mullions!
    const winX = side * 2.62;
    const sw = 1.72;
    const sh = 1.98;
    const winGroup = new THREE.Group();
    winGroup.position.set(winX, 1.74, frontZ + 0.16);

    // Warm sunlit shop showcase interior backing
    const showcaseBg = new THREE.Mesh(
      new THREE.PlaneGeometry(sw - 0.14, sh - 0.14),
      new THREE.MeshStandardMaterial({
        color: 0xe6d7be,
        emissive: 0xd9a86c,
        emissiveIntensity: 0.24,
        roughness: 0.9,
      }),
    );
    showcaseBg.position.z = 0.01;
    winGroup.add(showcaseBg);

    // Cute miniature clay flower pots peeking from the storefront window sill!
    [-0.44, 0, 0.44].forEach((px, pIdx) => {
      const pot = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.08, 0.18, 10),
        pIdx === 1 ? celadonPotMat : terracottaMat,
      );
      pot.position.set(px, -sh / 2 + 0.22, 0.06);
      const bush = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 10, 10),
        pIdx === 0 ? sageShutterMat : pIdx === 1 ? skyAccentMat : mintTrimMat,
      );
      bush.position.set(px, -sh / 2 + 0.38, 0.06);
      winGroup.add(pot, bush);
    });

    // Hollow 4-side white wooden frame + delicate 3x3 French mullions
    const topF = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.1, 0.12), creamWhiteMat);
    topF.position.set(0, sh / 2 - 0.05, 0.05);
    const botF = new THREE.Mesh(new THREE.BoxGeometry(sw + 0.14, 0.14, 0.22), creamWhiteMat);
    botF.position.set(0, -sh / 2 + 0.05, 0.08);
    const leftF = new THREE.Mesh(new THREE.BoxGeometry(0.1, sh, 0.12), creamWhiteMat);
    leftF.position.set(-sw / 2 + 0.05, 0, 0.05);
    const rightF = new THREE.Mesh(new THREE.BoxGeometry(0.1, sh, 0.12), creamWhiteMat);
    rightF.position.set(sw / 2 - 0.05, 0, 0.05);
    winGroup.add(topF, botF, leftF, rightF);

    [-0.28, 0.28].forEach((mx) => {
      const vMul = new THREE.Mesh(new THREE.BoxGeometry(0.04, sh - 0.16, 0.06), creamWhiteMat);
      vMul.position.set(mx, 0, 0.08);
      winGroup.add(vMul);
    });
    [-0.32, 0.32].forEach((my) => {
      const hMul = new THREE.Mesh(new THREE.BoxGeometry(sw - 0.16, 0.04, 0.06), creamWhiteMat);
      hMul.position.set(0, my, 0.08);
      winGroup.add(hMul);
    });

    const shopWinGlass = new THREE.Mesh(new THREE.PlaneGeometry(sw - 0.14, sh - 0.14), glassMat);
    shopWinGlass.position.z = 0.095;
    winGroup.add(shopWinGlass);
    root.add(shadowify(winGroup));
  });

  // Lintel above central doors
  const doorLintel = new THREE.Mesh(new THREE.BoxGeometry(doorHalfW * 2 + 0.2, firstH - doorH, 0.34), warmBrickMat);
  doorLintel.position.set(0, doorH + (firstH - doorH) / 2, frontZ);
  root.add(shadowify(doorLintel));

  // Decorative cream stone molding cornice dividing 1st and 2nd story
  const midCornice = new THREE.Mesh(new THREE.BoxGeometry(sideX * 2 + 0.45, 0.22, 0.52), creamWhiteMat);
  midCornice.position.set(0, firstH + 0.06, frontZ + 0.08);
  root.add(shadowify(midCornice));

  // --- Front Wall Upper Story (Cream Plaster + Powder-Blue & Sage-Green Shutters!) ---
  const upperFront = new THREE.Mesh(new THREE.BoxGeometry(sideX * 2 + 0.16, secondH, 0.3), creamPlasterMat);
  upperFront.position.set(0, firstH + secondH / 2, frontZ);
  root.add(shadowify(upperFront));

  // 3 charming upper windows alternating sage-green & powder-blue shutters!
  root.add(
    buildShutteredWindow(-2.85, firstH + 1.32, frontZ + 0.16, 0, sageShutterMat),
    buildShutteredWindow(0.0, firstH + 1.32, frontZ + 0.16, 0, blueShutterMat),
    buildShutteredWindow(2.85, firstH + 1.32, frontZ + 0.16, 0, sageShutterMat),
  );

  // Roof cornice & pitched cozy slate-blue clay roof overhang
  const roofCornice = new THREE.Mesh(new THREE.BoxGeometry(sideX * 2 + 0.55, 0.26, 0.62), creamWhiteMat);
  roofCornice.position.set(0, firstH + secondH + 0.08, frontZ + 0.12);
  root.add(shadowify(roofCornice));

  // --- Scalloped Sage-and-Cream Striped Awning (Iconic Image 2 feature!) ---
  const awningMat = new THREE.MeshStandardMaterial({
    map: makeStripedTexture('#6d917b', '#f6f1e6'),
    roughness: 0.8,
    side: THREE.DoubleSide,
  });
  const awningGroup = new THREE.Group();
  const awningSlope = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.08, 1.35), awningMat);
  awningSlope.position.set(0, 3.22, frontZ + 0.66);
  awningSlope.rotation.x = 0.34;
  awningGroup.add(awningSlope);
  // Clean alternating sage & cream clay scallop tabs matching the awning stripes!
  for (let s = 0; s < 12; s++) {
    const sx = -3.94 + s * (7.88 / 11);
    const sc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 0.06, 14, 1, false, 0, Math.PI),
      s % 2 === 0 ? sageShutterMat : creamWhiteMat,
    );
    sc.rotation.z = Math.PI / 2;
    sc.rotation.y = Math.PI / 2;
    sc.position.set(sx, 2.94, frontZ + 1.28);
    awningGroup.add(sc);
  }
  root.add(shadowify(awningGroup));

  // --- Side Walls (Warm Cream Studio Inside + Brick/Plaster Outside) & Arched Glass Back Conservatory Wall ---
  [-1, 1].forEach((side) => {
    const sx = side * sideX;
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.3, firstH + secondH, 8.8), creamPlasterMat);
    wall.position.set(sx, (firstH + secondH) / 2, 0);
    root.add(shadowify(wall));

    // Side decorative exterior window
    root.add(buildShutteredWindow(sx + side * 0.16, firstH + 1.32, 1.6, side * Math.PI / 2, blueShutterMat, 1.15, 1.4));
  });

  // Back Conservatory Wall (z = -4.4): Tall arched glass skylight bays looking out to the evolving sky & stars!
  const backLowWall = new THREE.Mesh(new THREE.BoxGeometry(sideX * 2, 1.05, 0.28), creamPlasterMat);
  backLowWall.position.set(0, 0.525, backZ);
  root.add(shadowify(backLowWall));

  for (let i = -2; i <= 2; i++) {
    const px = i * 2.25;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.7, 0.22), sageShutterMat);
    pillar.position.set(px, 2.8, backZ);
    root.add(shadowify(pillar));
  }
  const backGlass = new THREE.Mesh(new THREE.PlaneGeometry(sideX * 2 - 0.3, 4.1), glassMat);
  backGlass.position.set(0, 3.1, backZ);
  root.add(backGlass);
  const backTopBeam = new THREE.Mesh(new THREE.BoxGeometry(sideX * 2 + 0.2, 0.35, 0.35), sageShutterMat);
  backTopBeam.position.set(0, 5.2, backZ);
  root.add(shadowify(backTopBeam));

  // Skylight conservatory timber rafters overhead (keeps interior bright & sunlit while cozy!)
  for (let rz = -3.4; rz <= 3.4; rz += 1.7) {
    const rafter = new THREE.Mesh(new THREE.BoxGeometry(sideX * 2, 0.16, 0.16), lightOakMat);
    rafter.position.set(0, 5.25, rz);
    root.add(shadowify(rafter));
  }
  const glassCeiling = new THREE.Mesh(new THREE.PlaneGeometry(sideX * 2, 8.8), glassMat);
  glassCeiling.rotation.x = Math.PI / 2;
  glassCeiling.position.set(0, 5.38, 0);
  root.add(glassCeiling);

  // =========================================================================
  // 3. DOUBLE FRENCH WHITE-AND-GLASS SHOP DOORS (Swinging Cleanly Inward!)
  // =========================================================================
  const doorGlassMat = new THREE.MeshStandardMaterial({
    color: 0xdff4ef,
    emissive: 0x6ba898,
    emissiveIntensity: 0.12,
    roughness: 0.18,
    transparent: true,
    opacity: 0.36,
    side: THREE.DoubleSide,
  });

  const buildFrenchDoor = (side: -1 | 1): { pivot: THREE.Group; hit: THREE.Mesh } => {
    const pivot = new THREE.Group();
    pivot.position.set(side * doorHalfW, 0, frontZ);

    const leafW = doorHalfW - 0.03;
    const leaf = new THREE.Group();
    leaf.position.x = -side * (leafW / 2);

    const stiles = [
      new THREE.Mesh(new THREE.BoxGeometry(0.11, doorH, 0.1), creamWhiteMat),
      new THREE.Mesh(new THREE.BoxGeometry(0.11, doorH, 0.1), creamWhiteMat),
    ];
    stiles[0].position.set(-leafW / 2 + 0.055, doorH / 2, 0);
    stiles[1].position.set(leafW / 2 - 0.055, doorH / 2, 0);

    const topRail = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.14, 0.1), creamWhiteMat);
    topRail.position.y = doorH - 0.07;
    const kickPanel = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.68, 0.1), sageShutterMat);
    kickPanel.position.y = 0.34;
    const midBar1 = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.05, 0.08), creamWhiteMat);
    midBar1.position.y = 1.45;
    const midBar2 = new THREE.Mesh(new THREE.BoxGeometry(leafW, 0.05, 0.08), creamWhiteMat);
    midBar2.position.y = 2.18;

    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 12), brassMat);
    handle.position.set(-side * (leafW / 2 - 0.16), 1.32, 0.09);

    const pane = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.12, doorH - 0.72, 0.05), doorGlassMat);
    pane.position.y = 0.68 + (doorH - 0.72) / 2;
    pane.userData.interactiveId = 'door';

    leaf.add(...stiles, topRail, kickPanel, midBar1, midBar2, handle, pane);
    pivot.add(shadowify(leaf));
    root.add(pivot);
    return { pivot, hit: pane };
  };

  const leftDoor = buildFrenchDoor(-1);
  const rightDoor = buildFrenchDoor(1);

  // Climbing clay ivy vine with soft blue & mint blooms arching over the doorway
  const vineGroup = new THREE.Group();
  for (let v = 0; v < 28; v++) {
    const t = v / 27;
    let vx: number;
    let vy: number;
    if (t < 0.35) {
      vx = -1.2;
      vy = 0.4 + (t / 0.35) * 2.55;
    } else if (t < 0.65) {
      const u = (t - 0.35) / 0.3;
      vx = -1.2 + u * 2.4;
      vy = 2.98 + Math.sin(u * Math.PI) * 0.22;
    } else {
      const u = (t - 0.65) / 0.35;
      vx = 1.2;
      vy = 2.95 - u * 2.55;
    }
    const lf = new THREE.Mesh(new THREE.SphereGeometry(0.12 + (v % 2) * 0.04, 8, 8), v % 2 === 0 ? sageShutterMat : mintTrimMat);
    lf.position.set(vx + Math.sin(v * 2) * 0.07, vy, frontZ + 0.22);
    vineGroup.add(lf);
    if (v % 3 === 0) {
      const fl = new THREE.Mesh(
        new THREE.SphereGeometry(0.075, 8, 8),
        v % 6 === 0 ? skyAccentMat : creamWhiteMat,
      );
      fl.position.set(vx + Math.cos(v * 3) * 0.09, vy + 0.03, frontZ + 0.3);
      vineGroup.add(fl);
    }
  }
  root.add(shadowify(vineGroup));

  // =========================================================================
  // 4. EXTERIOR DIORAMA PROPS (Wooden Flower Cart, A-Frame Sign, Streetlamp!)
  // =========================================================================
  // Handcrafted Wooden Flower Cart on the left of the doorway (just like Image 2!)
  const cart = new THREE.Group();
  cart.position.set(-2.55, 0.04, 5.55);
  cart.rotation.y = 0.22;
  const cartBed = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.36, 0.82), oakWoodMat);
  cartBed.position.y = 0.68;
  cart.add(cartBed);
  // Two charming spoked wooden wheels
  [-0.55, 0.55].forEach((wx, idx) => {
    const r = idx === 0 ? 0.42 : 0.28;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(r, 0.045, 8, 18), darkWoodMat);
    wheel.position.set(wx, r, 0.44);
    cart.add(wheel);
    for (let sp = 0; sp < 4; sp++) {
      const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, r * 2, 6), oakWoodMat);
      spoke.position.set(wx, r, 0.44);
      spoke.rotation.z = (sp / 4) * Math.PI;
      cart.add(spoke);
    }
  });
  // Cart overflowing with plump clay buckets of green, blue & cream flowers
  [-0.42, 0.0, 0.42].forEach((bx, idx) => {
    const bkt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.16, 0.34, 12),
      idx === 1 ? celadonPotMat : terracottaMat,
    );
    bkt.position.set(bx, 0.96, 0);
    cart.add(bkt);
    for (let p = 0; p < 5; p++) {
      const a = (p / 5) * Math.PI * 2;
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 10, 10),
        p % 2 === 0 ? (idx === 2 ? skyAccentMat : mintTrimMat) : creamWhiteMat,
      );
      puff.position.set(bx + Math.cos(a) * 0.12, 1.18 + (p % 2) * 0.08, Math.sin(a) * 0.12);
      cart.add(puff);
    }
  });
  root.add(shadowify(cart));

  // Cute A-Frame Chalkboard Sign ("100 DAYS") on right of door
  const easel = new THREE.Group();
  easel.position.set(1.85, 0.04, 5.25);
  easel.rotation.y = -0.35;
  const boardF = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.86, 0.05), oakWoodMat);
  boardF.position.set(0, 0.46, 0.12);
  boardF.rotation.x = -0.18;
  const chalkFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.74),
    new THREE.MeshStandardMaterial({ map: makeSignTexture(), roughness: 0.9 }),
  );
  chalkFace.position.set(0, 0.46, 0.155);
  chalkFace.rotation.x = -0.18;
  const boardB = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.86, 0.05), oakWoodMat);
  boardB.position.set(0, 0.46, -0.12);
  boardB.rotation.x = 0.18;
  easel.add(boardF, chalkFace, boardB);
  root.add(shadowify(easel));

  // Vintage Cream-White Miniature Streetlamp (front left & right)
  const streetLampLights: THREE.PointLight[] = [];
  const streetLampBulbMats: THREE.MeshStandardMaterial[] = [];
  [
    [-4.1, 6.45],
    [4.1, 6.45],
  ].forEach(([lx, lz]) => {
    const lamp = new THREE.Group();
    lamp.position.set(lx, 0.04, lz);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.45, 10), creamWhiteMat);
    base.position.y = 0.225;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 2.35, 10), creamWhiteMat);
    pole.position.y = 1.55;
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xfff5db,
      emissive: 0xffd28a,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    });
    streetLampBulbMats.push(bulbMat);
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.36, 6), bulbMat);
    lantern.position.y = 2.86;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 6), creamWhiteMat);
    cap.position.y = 3.15;
    lamp.add(base, pole, lantern, cap);
    root.add(shadowify(lamp));

    const pt = new THREE.PointLight(0xffdfb0, 0.75, 6.5, 1.8);
    pt.position.set(lx, 2.85, lz);
    root.add(pt);
    streetLampLights.push(pt);
  });

  // =========================================================================
  // 5. COZY CLAY INTERIOR STUDIO (Workbench, Shelves, Interactive Mini-Props!)
  // =========================================================================
  // Central Chunky Rounded-Edge Oak Flower Workbench
  const desk = new THREE.Group();
  const topSlab = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.12, 1.55), lightOakMat);
  topSlab.position.y = 0.88;
  const apron = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.18, 1.32), oakWoodMat);
  apron.position.y = 0.74;
  desk.add(topSlab, apron);
  [
    [-1.12, -0.58],
    [1.12, -0.58],
    [-1.12, 0.58],
    [1.12, 0.58],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.84, 12), oakWoodMat);
    leg.position.set(lx, 0.42, lz);
    desk.add(leg);
  });
  // Soft cream woven lace doily resting beneath the bouquet
  const doily = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.66, 0.015, 28), creamWhiteMat);
  doily.position.set(0, 0.948, 0);
  desk.add(doily);
  root.add(shadowify(desk));

  // --- Interactive Prop 1: Plump Mint-Clay Watering Can (left of bouquet!) ---
  const wateringCan = new THREE.Group();
  wateringCan.position.set(-0.98, 0.94, 0.18);
  wateringCan.rotation.y = 0.45;
  wateringCan.userData.interactiveId = 'watering-can';

  const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.30, 16), celadonPotMat);
  canBody.position.y = 0.15;
  const canSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.042, 0.28, 10), celadonPotMat);
  canSpout.position.set(0.18, 0.18, 0);
  canSpout.rotation.z = -0.82;
  const canRose = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.025, 0.05, 12), brassMat);
  canRose.position.set(0.28, 0.28, 0);
  canRose.rotation.z = -0.82;
  const canHandle = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.022, 8, 18, Math.PI * 1.25), celadonPotMat);
  canHandle.position.set(-0.14, 0.19, 0);
  canHandle.rotation.z = Math.PI * 0.4;
  wateringCan.add(canBody, canSpout, canRose, canHandle);
  root.add(shadowify(wateringCan));

  // --- Interactive Prop 2: Cozy Clay Music Box with Spinning Brass Key (right of bouquet!) ---
  const musicBox = new THREE.Group();
  musicBox.position.set(0.96, 0.94, 0.22);
  musicBox.rotation.y = -0.32;
  musicBox.userData.interactiveId = 'music-box';

  const mbBase = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.26), blueShutterMat);
  mbBase.position.y = 0.08;
  const mbLid = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.28), creamWhiteMat);
  mbLid.position.y = 0.175;
  const mbKeyPivot = new THREE.Group();
  mbKeyPivot.position.set(0, 0.20, 0);
  const mbStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 8), brassMat);
  mbStem.position.y = 0.06;
  const mbBow = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 8, 14), brassMat);
  mbBow.position.y = 0.14;
  mbKeyPivot.add(mbStem, mbBow);
  musicBox.add(mbBase, mbLid, mbKeyPivot);
  root.add(shadowify(musicBox));

  // Cozy miniature clay props along left & right interior walls (shelves, potted plants, books, frames)
  const buildPlantShelf = (x: number, z: number, rotY: number) => {
    const sh = new THREE.Group();
    sh.position.set(x, 0, z);
    sh.rotation.y = rotY;
    [
      [-0.75, -0.22],
      [0.75, -0.22],
      [-0.75, 0.22],
      [0.75, 0.22],
    ].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.35, 0.07), oakWoodMat);
      post.position.set(px, 1.175, pz);
      sh.add(post);
    });
    [0.55, 1.25, 1.95].forEach((sy, tier) => {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.07, 0.54), lightOakMat);
      plank.position.y = sy;
      sh.add(plank);
      // Plump clay pots & stacked books on each shelf
      for (let i = -1; i <= 1; i++) {
        if ((tier + i) % 3 === 0) {
          // Stacked colorful hardcover clay books
          const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.24), sageShutterMat);
          b1.position.set(i * 0.48, sy + 0.08, 0);
          const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.22), blueShutterMat);
          b2.position.set(i * 0.48 + 0.02, sy + 0.16, 0.01);
          b2.rotation.y = 0.18;
          sh.add(b1, b2);
        } else {
          const pot = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.10, 0.22, 12),
            i === 0 ? celadonPotMat : terracottaMat,
          );
          pot.position.set(i * 0.48, sy + 0.14, 0);
          sh.add(pot);
          const plant = new THREE.Mesh(
            new THREE.SphereGeometry(0.16, 10, 10),
            i === -1 ? sageShutterMat : mintTrimMat,
          );
          plant.position.set(i * 0.48, sy + 0.32, 0);
          sh.add(plant);
        }
      }
    });
    return shadowify(sh);
  };

  root.add(
    buildPlantShelf(-4.05, -0.6, Math.PI / 2),
    buildPlantShelf(4.05, -0.6, -Math.PI / 2),
  );

  // Two charming hanging clay trailing-ivy planters framing the sunlit conservatory interior
  [-2.45, 2.45].forEach((hx, idx) => {
    const planter = new THREE.Group();
    planter.position.set(hx, 3.65, -2.1);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1.6, 6), oakWoodMat);
    cord.position.y = 0.85;
    const pot = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55),
      idx === 0 ? celadonPotMat : terracottaMat,
    );
    planter.add(cord, pot);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const trail = new THREE.Mesh(
        new THREE.SphereGeometry(0.085, 8, 8),
        k % 2 === 0 ? sageShutterMat : mintTrimMat,
      );
      trail.position.set(Math.cos(a) * 0.22, -0.02 - (k % 3) * 0.14, Math.sin(a) * 0.22);
      planter.add(trail);
    }
    root.add(shadowify(planter));
  });

  // Lush miniature clay garden trees & pastel flowering bushes outside the back conservatory glass!
  const backGarden = new THREE.Group();
  const gardenTrees: Array<[number, number, number, number]> = [
    [-3.4, -6.2, 1.05, 0x5c856b],
    [-1.4, -6.8, 0.88, 0x739e82],
    [1.6, -6.6, 0.96, 0x587f68],
    [3.5, -6.0, 1.12, 0x6c967c],
    [0.0, -7.8, 1.25, 0x4f7560],
  ];
  gardenTrees.forEach(([tx, tz, s, leafHex], idx) => {
    const tree = new THREE.Group();
    tree.position.set(tx, -0.25, tz);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.17 * s, 1.6 * s, 8), oakWoodMat);
    trunk.position.y = 0.8 * s;
    const crownMat = clayMat(leafHex, 0.86);
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.85 * s, 12, 12), crownMat);
    c1.position.set(0, 1.9 * s, 0);
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.62 * s, 10, 10), crownMat);
    c2.position.set(0.45 * s, 1.65 * s, 0.2 * s);
    const c3 = new THREE.Mesh(new THREE.SphereGeometry(0.58 * s, 10, 10), crownMat);
    c3.position.set(-0.42 * s, 1.72 * s, -0.1 * s);
    tree.add(trunk, c1, c2, c3);
    // Tiny pastel sky-blue & cream clay blossoms scattered on the garden foliage
    for (let b = 0; b < 5; b++) {
      const ba = (b / 5) * Math.PI * 2 + idx;
      const bl = new THREE.Mesh(
        new THREE.SphereGeometry(0.11 * s, 8, 8),
        b % 2 === 0 ? skyAccentMat : creamWhiteMat,
      );
      bl.position.set(Math.cos(ba) * 0.65 * s, (1.85 + (b % 2) * 0.35) * s, Math.sin(ba) * 0.55 * s);
      tree.add(bl);
    }
    backGarden.add(tree);
  });
  root.add(shadowify(backGarden, false, true));

  // Warm hanging brass pendant lamps & 7 overhead fairy-light bulbs (light up 1-by-1 as flowers are lit!)
  const fairyBulbMats: THREE.MeshStandardMaterial[] = [];
  const fairyLights: THREE.PointLight[] = [];
  const bulbCount = 7;
  for (let i = 0; i < bulbCount; i++) {
    const t = i / (bulbCount - 1);
    const bx = -3.0 + t * 6.0;
    const by = 4.25 - Math.sin(t * Math.PI) * 0.55;
    const bz = -1.8 + Math.cos(t * Math.PI * 2) * 0.45;

    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 5.25 - by, 6), darkIronMat);
    cord.position.set(bx, by + (5.25 - by) / 2, bz);
    root.add(cord);

    const bMat = new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? 0xfef4d8 : 0xdff7ef,
      emissive: i % 2 === 0 ? 0xffd27d : 0x8ce5c8,
      emissiveIntensity: 0.18,
      roughness: 0.25,
    });
    fairyBulbMats.push(bMat);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 12, 12), bMat);
    bulb.position.set(bx, by, bz);
    root.add(bulb);

    if (i === 1 || i === 3 || i === 5) {
      const fl = new THREE.PointLight(i === 3 ? 0xffe6b8 : 0xb2eadc, 0.25, 7, 1.8);
      fl.position.set(bx, by - 0.15, bz);
      root.add(fl);
      fairyLights.push(fl);
    }
  }

  // =========================================================================
  // 6. BALANCED, SOFT-SHADOW STUDIO LIGHTING (Afternoon -> Dusk -> Starry Night)
  //    Strictly calibrated so matte clay NEVER blows out white!
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight(0xdff2fa, 0x4c5f52, 0.82);
  root.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1dc, 1.35);
  sunLight.position.set(5.5, 9.2, 6.8);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 1;
  sunLight.shadow.camera.far = 26;
  sunLight.shadow.camera.left = -8;
  sunLight.shadow.camera.right = 8;
  sunLight.shadow.camera.top = 8;
  sunLight.shadow.camera.bottom = -8;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.02;
  root.add(sunLight);

  // Soft cool cerulean rim from back glass windows (gives gorgeous pastel separation)
  const skyFill = new THREE.DirectionalLight(0x98ccf5, 0.45);
  skyFill.position.set(-3.5, 4.8, -6.2);
  root.add(skyFill);

  // Gentle warm indoor workbench fill (low intensity so bouquet stays velvety & rich!)
  const studioLamp = new THREE.PointLight(0xffe7c2, 0.55, 7.5, 1.8);
  studioLamp.position.set(0.4, 3.15, 1.55);
  root.add(studioLamp);

  let doorHoverBoost = 0;
  let canAnim = 0; // 0..1 playful tip animation
  let musicSpin = 0; // remaining spin seconds

  const sunDayColor = new THREE.Color(0xfff1dc);
  const sunDuskColor = new THREE.Color(0xf7c89e);
  const sunNightColor = new THREE.Color(0x8bbde8);
  const hemiDaySky = new THREE.Color(0xdff2fa);
  const hemiNightSky = new THREE.Color(0x3a6484);

  return {
    root,
    doorHitMeshes: [leftDoor.hit, rightDoor.hit],
    propHitMeshes: [wateringCan, musicBox],
    setDoorOpen(progress: number) {
      const clamped = Math.max(0, Math.min(1, progress));
      leftDoor.pivot.rotation.y = clamped * 1.48;
      rightDoor.pivot.rotation.y = -clamped * 1.48;
    },
    setDoorHover(hovered: boolean) {
      doorHoverBoost = hovered ? 1 : 0;
    },
    triggerProp(prop: PropId) {
      const out = new THREE.Vector3();
      if (prop === 'watering-can') {
        canAnim = 1;
        wateringCan.updateWorldMatrix(true, false);
        out.set(0.28, 0.32, 0).applyMatrix4(wateringCan.matrixWorld);
      } else {
        musicSpin = 4.5;
        musicBox.updateWorldMatrix(true, false);
        out.set(0, 0.32, 0).applyMatrix4(musicBox.matrixWorld);
      }
      return out;
    },
    updateLighting(litRatio: number, elapsed: number, dt: number, isFinale: boolean) {
      const r = Math.max(0, Math.min(1, litRatio));
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.5);

      // Progressive mood shift: warm sunlit clay afternoon (0) -> dreamy dusk (0.5) -> cozy lantern starry evening (1)
      if (r < 0.5) {
        const u = r * 2;
        sunLight.color.lerpColors(sunDayColor, sunDuskColor, u);
        sunLight.intensity = 1.32 - u * 0.35;
      } else {
        const u = (r - 0.5) * 2;
        sunLight.color.lerpColors(sunDuskColor, sunNightColor, u);
        sunLight.intensity = 0.97 - u * 0.32;
      }
      hemiLight.color.lerpColors(hemiDaySky, hemiNightSky, r);
      hemiLight.intensity = 0.82 - r * 0.24 + (isFinale ? 0.1 : 0);
      skyFill.intensity = 0.42 + r * 0.42;
      studioLamp.intensity = 0.45 + r * 0.65 + (isFinale ? 0.2 : 0);

      // 7 overhead fairy bulbs light up sequentially as she lights flowers 1..7!
      const litBulbs = Math.round(r * bulbCount);
      fairyBulbMats.forEach((mat, idx) => {
        const on = idx < litBulbs || isFinale;
        mat.emissiveIntensity = on ? 0.72 + pulse * 0.18 : 0.12;
      });
      fairyLights.forEach((fl) => {
        fl.intensity = 0.18 + r * 0.85 + (isFinale ? 0.28 : 0);
      });

      // Streetlamps warm up gracefully toward evening
      streetLampLights.forEach((sl) => {
        sl.intensity = 0.55 + r * 0.95 + doorHoverBoost * 0.35;
      });
      streetLampBulbMats.forEach((bm) => {
        bm.emissiveIntensity = 0.42 + r * 0.55 + doorHoverBoost * 0.2;
      });

      doorGlassMat.emissiveIntensity = 0.10 + doorHoverBoost * 0.28 + pulse * 0.04;

      // Playful watering-can tip animation
      if (canAnim > 0) {
        canAnim = Math.max(0, canAnim - dt * 1.1);
        const swing = Math.sin(canAnim * Math.PI);
        wateringCan.rotation.z = -swing * 0.58;
        wateringCan.position.y = 0.94 + swing * 0.14;
      } else {
        wateringCan.rotation.z = 0;
        wateringCan.position.y = 0.94;
      }

      // Playful music-box key spin
      if (musicSpin > 0) {
        musicSpin = Math.max(0, musicSpin - dt);
        mbKeyPivot.rotation.y += dt * 4.2;
      } else {
        mbKeyPivot.rotation.y += dt * 0.25;
      }
    },
  };
}
