import * as THREE from 'three';
import type { ParticlesHandle } from '../types';

export function createSoftGlowTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.18, 'rgba(255, 255, 255, 0.54)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.085)');
  grad.addColorStop(0.9, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Curved teardrop botanical petal mesh used for gently tumbling windblown garden petals.
 */
function createPetalGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.045);
  shape.bezierCurveTo(0.036, -0.025, 0.042, 0.024, 0.012, 0.048);
  shape.quadraticCurveTo(0, 0.056, -0.012, 0.048);
  shape.bezierCurveTo(-0.042, 0.024, -0.036, -0.025, 0, -0.045);
  const geo = new THREE.ShapeGeometry(shape, 7);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Gentle natural spoon-like curl so tumbling petals catch sunlight
    const curl = (x * x * 5.2) + (y * y * 2.4);
    pos.setZ(i, curl);
  }
  geo.computeVertexNormals();
  return geo;
}

interface BurstParticle {
  vel: THREE.Vector3;
  age: number;
  life: number;
}

interface PetalAgent {
  baseX: number;
  baseY: number;
  baseZ: number;
  driftSpeed: number;
  swirlRadius: number;
  phase: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  scale: number;
}

export function buildParticles(isCompact = false): ParticlesHandle {
  const root = new THREE.Group();
  root.name = 'MonetGardenParticles';
  const glowTex = createSoftGlowTexture();

  // =========================================================================
  // 1. WINDBLOWN 3D BOTANICAL PETALS (Ivory, Ice-Cerulean & Mint drifting on breeze)
  // =========================================================================
  const PETAL_COUNT = isCompact ? 22 : 36;
  const petalGeo = createPetalGeometry();
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.52,
    metalness: 0.0,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.88,
  });
  const petalMesh = new THREE.InstancedMesh(petalGeo, petalMat, PETAL_COUNT);
  petalMesh.frustumCulled = false;

  const petalColors = [
    new THREE.Color(0xf7f5eb), // ivory cream
    new THREE.Color(0xaad8fb), // Monet sky cerulean
    new THREE.Color(0xc5efd6), // tender celadon mint
    new THREE.Color(0xdbeeff), // porcelain ice blue
    new THREE.Color(0xeef6e4), // pale pear blossom
  ];
  const petals: PetalAgent[] = [];
  const dummy = new THREE.Object3D();

  for (let i = 0; i < PETAL_COUNT; i++) {
    // Spread across the meadow entrance, S-curve flower path, and sunlit pavilion
    const inPavilion = i < 16;
    const baseX = inPavilion
      ? (Math.random() - 0.5) * 7.2
      : -6.5 + Math.random() * 4;
    const baseZ = inPavilion
      ? (Math.random() - 0.5) * 7.2
      : 7 + Math.random() * 4;
    const baseY = 0.8 + Math.random() * 4.2;

    petals.push({
      baseX,
      baseY,
      baseZ,
      driftSpeed: 0.13 + Math.random() * 0.14,
      swirlRadius: 0.45 + Math.random() * 0.85,
      phase: Math.random() * Math.PI * 2,
      spinX: (Math.random() - 0.5) * 1.4,
      spinY: (Math.random() - 0.5) * 1.6,
      spinZ: (Math.random() - 0.5) * 1.1,
      scale: 0.43 + Math.random() * 0.37,
    });
    petalMesh.setColorAt(i, petalColors[i % petalColors.length]);
  }
  if (petalMesh.instanceColor) petalMesh.instanceColor.needsUpdate = true;
  root.add(petalMesh);

  // =========================================================================
  // 2. SUNLIT POLLEN MOTES & DUSK GARDEN FIREFLIES (across meadow + pavilion!)
  // =========================================================================
  const MOTE_COUNT = isCompact ? 96 : 168;
  const motePos = new Float32Array(MOTE_COUNT * 3);
  const moteColors = new Float32Array(MOTE_COUNT * 3);
  const moteBase = new Float32Array(MOTE_COUNT * 3);
  const motePhase = new Float32Array(MOTE_COUNT);

  const motePalette = [
    new THREE.Color(0xffcf78), // warm golden sunlight
    new THREE.Color(0xe7af62), // sunlit cream
    new THREE.Color(0x8ae4ff), // celadon mint mist
    new THREE.Color(0xffcf78), // cerulean dew shimmer
  ];

  for (let i = 0; i < MOTE_COUNT; i++) {
    const clusterType = i % 3;
    let x: number;
    let z: number;
    let y: number;
    if (i >= MOTE_COUNT - 32) {
      const angle = Math.random() * Math.PI * 2;
      const overPond = i < MOTE_COUNT - 16;
      const radius = overPond ? Math.sqrt(Math.random()) : 8 + Math.random() * 8;
      x = overPond ? 3.9 + 3.2 * radius * Math.cos(angle) : radius * Math.cos(angle);
      z = overPond ? 8.6 + 2.1 * radius * Math.sin(angle) : radius * Math.sin(angle);
      y = overPond ? .75 + Math.random() * .7 : 2.0 + Math.random() * 1.8;
    } else if (clusterType === 0) {
      // Sunbeam sanctuary & pavilion glow
      const a = Math.random() * Math.PI * 2;
      const r = 0.6 + Math.random() * 4.4;
      x = Math.cos(a) * r;
      z = Math.sin(a) * r;
      y = 0.55 + Math.random() * 3.8;
    } else if (clusterType === 1) {
      // Along the curved garden path & archway
      const u = Math.random();
      x = THREE.MathUtils.lerp(-6.2, 0.5, u) + (Math.random() - 0.5) * 5.2;
      z = THREE.MathUtils.lerp(13.5, 1.8, u) + (Math.random() - 0.5) * 3.6;
      y = 0.5 + Math.random() * 3.1;
    } else {
      // Wide Monet meadow ambient motes
      x = (Math.random() - 0.5) * 24;
      z = -7 + Math.random() * 24;
      y = 0.65 + Math.random() * 3.8;
    }

    moteBase[i * 3] = x;
    moteBase[i * 3 + 1] = y;
    moteBase[i * 3 + 2] = z;
    motePos[i * 3] = x;
    motePos[i * 3 + 1] = y;
    motePos[i * 3 + 2] = z;
    motePhase[i] = Math.random() * Math.PI * 2;

    const col = motePalette[i % motePalette.length];
    moteColors[i * 3] = col.r;
    moteColors[i * 3 + 1] = col.g;
    moteColors[i * 3 + 2] = col.b;
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));

  const moteMat = new THREE.PointsMaterial({
    size: 0.095,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  root.add(motes);

  // =========================================================================
  // 3. OVERHEAD STARFIELD CANOPY (emerges gently as the 7 memories light up)
  // =========================================================================
  const STAR_COUNT = isCompact ? 320 : 520;
  const starPos = new Float32Array(STAR_COUNT * 3);
  const starColors = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(0.18 + Math.random() * 0.82); // upper sky hemisphere
    const r = 48 + Math.random() * 10;
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi);
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const col = new THREE.Color(i % 6 === 0 ? 0xe4dbc2 : 0xb3cef3).multiplyScalar(.5+Math.random()*.5);
    starColors[i * 3] = col.r;
    starColors[i * 3 + 1] = col.g;
    starColors[i * 3 + 2] = col.b;
  }

  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
  const starMat = new THREE.PointsMaterial({
    size: 0.19,
    fog: false,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const siderealTime = {value:0};
  starMat.onBeforeCompile = shader => {
    shader.uniforms.siderealTime = siderealTime;
    shader.vertexShader = 'uniform float siderealTime;\n'+shader.vertexShader.replace(
      '#include <logdepthbuf_vertex>',
      'gl_PointSize = clamp(gl_PointSize*(.85+.32*sin(position.x*89.)+.09*sin(siderealTime*.48+position.y)),1.5,4.5);\n#include <logdepthbuf_vertex>');
  };
  const stars = new THREE.Points(starGeo, starMat);
  root.add(stars);

  // =========================================================================
  // 4. INTERACTIVE SPARKLE BURST POOL (on flower bloom & prop interactions)
  // =========================================================================
  const BURST_CAP = 128;
  const burstPos = new Float32Array(BURST_CAP * 3);
  const burstCol = new Float32Array(BURST_CAP * 4);
  const burstState: BurstParticle[] = [];
  for (let i = 0; i < BURST_CAP; i++) {
    burstPos[i * 3 + 1] = -999;
    burstState.push({ vel: new THREE.Vector3(), age: 99, life: 1 });
  }
  const burstGeo = new THREE.BufferGeometry();
  burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));
  const burstColorAttr = new THREE.BufferAttribute(burstCol, 4);
  burstGeo.setAttribute('color', burstColorAttr);
  const burstMat = new THREE.PointsMaterial({
    size: 0.14,
    map: glowTex,
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  root.add(burstPoints);

  let burstCursor = 0;
  let moteUpdateFrame = 0;

  return {
    root,
    burstAt(worldPos: THREE.Vector3, colorHex: number) {
      const c = new THREE.Color(colorHex);
      const count = 20;
      for (let k = 0; k < count; k++) {
        const idx = burstCursor % BURST_CAP;
        burstCursor++;
        const p = burstState[idx];
        p.age = 0;
        p.life = 0.95 + Math.random() * 0.65;
        const a = Math.random() * Math.PI * 2;
        const spd = 0.25 + Math.random() * 0.72;
        p.vel.set(Math.cos(a) * spd, 0.45 + Math.random() * 0.9, Math.sin(a) * spd);
        burstPos[idx * 3] = worldPos.x;
        burstPos[idx * 3 + 1] = worldPos.y;
        burstPos[idx * 3 + 2] = worldPos.z;
        burstColorAttr.setXYZW(idx, c.r, c.g, c.b, 1);
      }
      burstGeo.attributes.position.needsUpdate = true;
      burstColorAttr.needsUpdate = true;
    },
    update(elapsed: number, dt: number, litRatio: number, isFinale: boolean) {
      const r = Math.max(0, Math.min(1, litRatio));

      // 1. Gently tumbling windblown petals drifting across the Monet garden
      for (let i = 0; i < PETAL_COUNT; i++) {
        const pt = petals[i];
        const cycleY = ((pt.baseY - elapsed * pt.driftSpeed * 0.38) % 4.5 + 4.5) % 4.5 + 0.35;
        const x = pt.baseX + Math.sin(elapsed * pt.driftSpeed + pt.phase) * pt.swirlRadius + Math.cos(elapsed * 0.22 + pt.phase) * 0.35;
        const z = pt.baseZ + Math.cos(elapsed * pt.driftSpeed * 0.8 + pt.phase) * pt.swirlRadius;
        dummy.position.set(x, cycleY, z);
        dummy.rotation.set(
          elapsed * pt.spinX + pt.phase,
          elapsed * pt.spinY + pt.phase * 0.7,
          elapsed * pt.spinZ,
        );
        dummy.scale.setScalar(pt.scale);
        dummy.updateMatrix();
        petalMesh.setMatrixAt(i, dummy.matrix);
      }
      petalMesh.instanceMatrix.needsUpdate = true;

      // 2. Swirling sunlit pollen -> glowing golden-aqua fireflies at dusk/night
      const updateMotes = !isCompact || (moteUpdateFrame++ % 2 === 0);
      const posAttr = moteGeo.attributes.position as THREE.BufferAttribute;
      if (updateMotes) for (let i = 0; i < MOTE_COUNT; i++) {
        const ph = motePhase[i];
        const bx = moteBase[i * 3];
        const by = moteBase[i * 3 + 1];
        const bz = moteBase[i * 3 + 2];
        const speed = 0.38 + (i % 5) * 0.08;
        const intensity = (.24+.76*Math.pow(.5+.5*Math.sin(elapsed*speed*3+ph),3)) * Math.min(1,Math.max(0,1+r*5-(i%6)));
        const tint=motePalette[i%motePalette.length];
        moteGeo.attributes.color.setXYZ(i,tint.r*intensity,tint.g*intensity,tint.b*intensity);
        posAttr.setXYZ(
          i,
          bx + Math.sin(elapsed * speed + ph) * 0.28,
          by - (1-r)*.48 + Math.sin(elapsed * speed * 0.75 + ph * 1.3) * 0.22,
          bz + Math.cos(elapsed * speed * 0.85 + ph) * 0.28,
        );
      }
      if (updateMotes) {
        posAttr.needsUpdate = true;
        moteGeo.attributes.color.needsUpdate = true;
      }
      moteMat.opacity = THREE.MathUtils.lerp(0.68, 0.95, isFinale ? 1 : r);
      moteMat.size = THREE.MathUtils.lerp(0.095, 0.145, isFinale ? 1 : r);
      starMat.opacity = THREE.MathUtils.lerp(0.52, 0.88, THREE.MathUtils.smoothstep(r, 0.22, 1.0));
      siderealTime.value = elapsed;

      // 3. Active burst sparkles
      let anyBurst = false;
      for (let i = 0; i < BURST_CAP; i++) {
        const p = burstState[i];
        if (p.age < p.life) {
          anyBurst = true;
          p.age += dt;
          burstColorAttr.setW(i, 1 - THREE.MathUtils.smoothstep(p.age, 0, p.life));
          if (p.age >= p.life) {
            burstPos[i * 3 + 1] = -999;
          } else {
            p.vel.multiplyScalar(Math.exp(-2.3 * dt));
            p.vel.y += 0.06 * dt;
            burstPos[i * 3] += p.vel.x * dt;
            burstPos[i * 3 + 1] += p.vel.y * dt;
            burstPos[i * 3 + 2] += p.vel.z * dt;
          }
        }
      }
      if (anyBurst) {
        burstColorAttr.needsUpdate = true;
        burstGeo.attributes.position.needsUpdate = true;
      }
    },
  };
}
