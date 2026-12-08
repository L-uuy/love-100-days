import * as THREE from 'three';
import { currentPhoto, loadPhoto } from './memoryPhotos';
import type { FlowerId, MemoryItem } from '../types';

export interface MemoryKeepsakeHandle {
  root: THREE.Group;
  hitMeshes: THREE.Object3D[];
  openMemory(memory: MemoryItem, flowerWorldPos: THREE.Vector3, index: number, total: number): void;
  preloadMemories(memories: MemoryItem[]): void;
  dismiss(): void;
  toggleFlip(): boolean;
  isFlipped(): boolean;
  setCardHover(hovered: boolean, pointerNdcX?: number, pointerNdcY?: number): void;
  refreshFonts(): void;
  update(elapsed: number, dt: number, camera: THREE.PerspectiveCamera): void;
  dispose(): void;
}

const CARD_W = 840;
const CARD_H = 1080;
const CARD_TEX_SCALE = 1.25; // 1050 x 1350 supersampled canvas for crisp 2x/3x Retina phone typography
const CARD_ASPECT = CARD_W / CARD_H;
const EYELET_PX_X = 56;
const EYELET_PX_Y = 56;
let grainCanvas: HTMLCanvasElement | null = null;

const SERIF_STACK = '"Noto Serif SC", "STSong", "Songti SC", Georgia, serif';
const KAI_STACK = '"KaiTi", "STKaiti", "Kaiti SC", "Noto Serif SC", "Songti SC", serif';

interface FlowerPalette {
  petalEdge: string;
  petalMid: string;
  petalBase: string;
  altPetalEdge?: string;
  altPetalMid?: string;
  ribbonTip: number;
  mistTint: number;
  sealBg: string;
  quoteWash: string;
}

const FLOWER_PALETTES: Record<FlowerId, FlowerPalette> = {
  'blue-lily': {
    petalEdge: '#589cf0',
    petalMid: '#cde4fb',
    petalBase: '#d6eedc',
    ribbonTip: 0x8cc7f8,
    mistTint: 0x9cd2fa,
    sealBg: '#5688bc',
    quoteWash: 'rgba(116, 174, 224, 0.14)',
  },
  'sky-star': {
    petalEdge: '#68b2f8',
    petalMid: '#d5ecff',
    petalBase: '#eef5d8',
    ribbonTip: 0x9ad4ff,
    mistTint: 0xa6dcff,
    sealBg: '#5897d4',
    quoteWash: 'rgba(110, 180, 247, 0.15)',
  },
  'mint-tulip': {
    petalEdge: '#8fd69b',
    petalMid: '#daf4dd',
    petalBase: '#f7f5e8',
    ribbonTip: 0xaee8b8,
    mistTint: 0xb6ecc0,
    sealBg: '#68aa78',
    quoteWash: 'rgba(136, 206, 152, 0.15)',
  },
  'mint-scabiosa': {
    petalEdge: '#80d8c2',
    petalMid: '#d4f6ec',
    petalBase: '#eef8f0',
    ribbonTip: 0xa4ebd8,
    mistTint: 0xb0f0df,
    sealBg: '#5da897',
    quoteWash: 'rgba(128, 212, 192, 0.15)',
  },
  'ice-rose': {
    petalEdge: '#79c2ea',
    petalMid: '#d3eefc',
    petalBase: '#e8f5ec',
    altPetalEdge: '#9ad896',
    altPetalMid: '#dcf5d8',
    ribbonTip: 0x99d8f4,
    mistTint: 0xa8dff8,
    sealBg: '#609ec4',
    quoteWash: 'rgba(125, 196, 232, 0.15)',
  },
  delphinium: {
    petalEdge: '#88bcf2',
    petalMid: '#d9ecff',
    petalBase: '#eef6ee',
    ribbonTip: 0xa8d4fa,
    mistTint: 0xb0d9ff,
    sealBg: '#638fc4',
    quoteWash: 'rgba(144, 194, 242, 0.15)',
  },
  'green-stock': {
    petalEdge: '#89ce7d',
    petalMid: '#dcf4d4',
    petalBase: '#f6f8eb',
    ribbonTip: 0xaee2a4,
    mistTint: 0xbbeab0,
    sealBg: '#68a462',
    quoteWash: 'rgba(142, 209, 130, 0.15)',
  },
};

function mulberryRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function addCottonPaperGrain(ctx: CanvasRenderingContext2D, seed: number): void {
  if (!grainCanvas) {
    grainCanvas = document.createElement('canvas');
    grainCanvas.width = CARD_W;
    grainCanvas.height = CARD_H;
    const grainCtx = grainCanvas.getContext('2d')!;
    const rng = mulberryRng(seed);
    for (let i = 0; i < 6500; i++) {
      const x = rng() * CARD_W;
      const y = rng() * CARD_H;
      const dark = rng() > 0.45;
      grainCtx.fillStyle = dark ? 'rgba(124, 108, 82, 0.045)' : 'rgba(255, 253, 247, 0.065)';
      grainCtx.fillRect(x, y, 1.4, 1.4);
    }
    // Delicate cotton paper fiber flecks
    grainCtx.lineWidth = 0.7;
    for (let i = 0; i < 220; i++) {
      const x = rng() * CARD_W;
      const y = rng() * CARD_H;
      const len = 3 + rng() * 9;
      const ang = rng() * Math.PI * 2;
      grainCtx.strokeStyle = 'rgba(142, 126, 98, 0.05)';
      grainCtx.beginPath();
      grainCtx.moveTo(x, y);
      grainCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      grainCtx.stroke();
    }
  }
  ctx.drawImage(grainCanvas, 0, 0);
}

function wrapCjkLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let current = '';
  for (const ch of Array.from(text)) {
    if (ch === '\n') {
      lines.push(current);
      current = '';
      continue;
    }
    const next = current + ch;
    if (current && ctx.measureText(next).width > maxWidth) {
      lines.push(current);
      current = ch;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Hand-painted porcelain translucent petal texture matched to each bouquet flower species.
 */
function createSpeciesPetalTexture(
  edgeHex: string,
  midHex: string,
  baseHex: string,
): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = edgeHex;
  ctx.fillRect(0, 0, s, s);

  // Translucent ivory-cream heart blooming outward to species-matched porcelain rim
  const grad = ctx.createRadialGradient(s * 0.5, s * 0.56, 20, s * 0.5, s * 0.5, s * 0.52);
  grad.addColorStop(0.0, '#fbf9f2');
  grad.addColorStop(0.46, '#f6f4ec');
  grad.addColorStop(0.74, midHex);
  grad.addColorStop(0.94, edgeHex);
  grad.addColorStop(1.0, edgeHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Tender celadon/ivory base blush
  const baseGrad = ctx.createRadialGradient(s * 0.5, s * 0.92, 10, s * 0.5, s * 0.88, s * 0.36);
  baseGrad.addColorStop(0.0, baseHex);
  baseGrad.addColorStop(1.0, 'rgba(240, 248, 240, 0)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, s, s);

  // Delicate botanical parallel-arching veins
  ctx.lineCap = 'round';
  for (let i = -5; i <= 5; i++) {
    ctx.strokeStyle = i === 0 ? 'rgba(122, 174, 214, 0.32)' : 'rgba(136, 186, 218, 0.18)';
    ctx.lineWidth = i === 0 ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(s * 0.5 + i * 7, s * 0.96);
    ctx.bezierCurveTo(
      s * 0.5 + i * 38,
      s * 0.58,
      s * 0.5 + i * 34,
      s * 0.28,
      s * 0.5 + i * 18,
      s * 0.05,
    );
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Museum-grade botanical watercolor & moonlit glasshouse artwork for each of the 7 flowers
 * (displayed inside the front photo window whenever `memory.photo` is empty).
 */
function paintBotanicalArtPlate(
  ctx: CanvasRenderingContext2D,
  memory: MemoryItem,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const rng = mulberryRng(810 + memory.noteIndex * 97);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // 1. Dreamy Monet moonlit blue-hour twilight glasshouse backdrop
  const bg = ctx.createLinearGradient(x, y, x + w * 0.35, y + h);
  bg.addColorStop(0.0, '#17324e');
  bg.addColorStop(0.45, '#254a68');
  bg.addColorStop(0.78, '#1e3e58');
  bg.addColorStop(1.0, '#13273b');
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);

  // Soft moonlight radial glow behind the blossom
  const cx = x + w * 0.5;
  const cy = y + h * 0.44;
  const moonHalo = ctx.createRadialGradient(cx, cy, 18, cx, cy, w * 0.56);
  moonHalo.addColorStop(0.0, 'rgba(235, 246, 255, 0.38)');
  moonHalo.addColorStop(0.36, `${memory.glowColor}33`);
  moonHalo.addColorStop(0.72, 'rgba(72, 132, 178, 0.09)');
  moonHalo.addColorStop(1.0, 'rgba(18, 42, 66, 0)');
  ctx.fillStyle = moonHalo;
  ctx.fillRect(x, y, w, h);

  // Delicate architectural glasshouse cupola ribs in misty silhouette
  ctx.strokeStyle = 'rgba(184, 222, 244, 0.14)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, y + h * 0.28, w * 0.44, Math.PI, 0);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, y + h * 0.28, w * 0.33, Math.PI * 1.05, -0.05);
  ctx.stroke();
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * (w * 0.16), y + h * 0.02);
    ctx.quadraticCurveTo(cx + i * (w * 0.18), y + h * 0.35, cx + i * (w * 0.17), y + h);
    ctx.stroke();
  }

  // Warm lantern & firefly moonlight bokeh orbs in deep background
  for (let i = 0; i < 26; i++) {
    const bx = x + 36 + rng() * (w - 72);
    const by = y + 36 + rng() * (h - 110);
    const br = 4 + rng() * 19;
    const warm = i % 3 === 0;
    const og = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    og.addColorStop(0, warm ? 'rgba(255, 232, 182, 0.46)' : 'rgba(202, 236, 255, 0.38)');
    og.addColorStop(0.55, warm ? 'rgba(255, 214, 146, 0.14)' : 'rgba(154, 214, 252, 0.11)');
    og.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle botanical watercolor wash behind specimen
  const wash = ctx.createRadialGradient(cx, cy + 16, 12, cx, cy + 16, 230);
  wash.addColorStop(0.0, 'rgba(250, 248, 240, 0.18)');
  wash.addColorStop(0.65, 'rgba(182, 224, 214, 0.08)');
  wash.addColorStop(1.0, 'rgba(182, 224, 214, 0)');
  ctx.fillStyle = wash;
  ctx.beginPath();
  ctx.arc(cx, cy + 16, 230, 0, Math.PI * 2);
  ctx.fill();

  // Graceful botanical stem & translucent foliage leaves
  const stemTopY = cy + 18;
  const stemBotY = y + h - 84;
  ctx.strokeStyle = 'rgba(136, 198, 158, 0.85)';
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 10, stemBotY);
  ctx.bezierCurveTo(cx - 20, stemBotY - 90, cx + 14, stemTopY + 70, cx, stemTopY);
  ctx.stroke();

  const drawLeaf = (lx: number, ly: number, len: number, wid: number, angle: number, tint: string) => {
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle);
    const lg = ctx.createLinearGradient(0, 0, len, 0);
    lg.addColorStop(0, '#5f9a78');
    lg.addColorStop(0.65, tint);
    lg.addColorStop(1, '#c8ecd4');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.35, -wid, len * 0.78, -wid * 0.72, len, 0);
    ctx.bezierCurveTo(len * 0.78, wid * 0.72, len * 0.35, wid, 0, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(232, 250, 238, 0.36)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(len * 0.88, 0);
    ctx.stroke();
    ctx.restore();
  };

  drawLeaf(cx - 4, stemBotY - 92, 138, 30, -2.55, '#84be9a');
  drawLeaf(cx + 3, stemBotY - 122, 142, 30, -0.58, '#93cba4');
  drawLeaf(cx - 8, stemBotY - 46, 98, 22, -2.32, '#6ea886');

  // Helper to paint a layered botanical watercolor petal
  const drawPetal = (
    px: number,
    py: number,
    len: number,
    wid: number,
    angle: number,
    innerCol: string,
    outerCol: string,
    rimStroke?: string,
  ) => {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    const pg = ctx.createLinearGradient(0, 0, 0, -len);
    pg.addColorStop(0.0, '#d8f0da');
    pg.addColorStop(0.28, innerCol);
    pg.addColorStop(0.84, outerCol);
    pg.addColorStop(1.0, rimStroke ?? outerCol);
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-wid, -len * 0.28, -wid * 0.92, -len * 0.78, 0, -len);
    ctx.bezierCurveTo(wid * 0.92, -len * 0.78, wid, -len * 0.28, 0, 0);
    ctx.fill();
    if (rimStroke) {
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    // Delicate central midrib highlight
    ctx.strokeStyle = 'rgba(255, 255, 250, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(0, -len * 0.82);
    ctx.stroke();
    ctx.restore();
  };

  // 2. Species-accurate painterly hero blossom
  switch (memory.id) {
    case 'blue-lily': {
      // Back outer 6 porcelain petals + front inner 6 double-lily petals with blue rims
      for (let i = 0; i < 6; i++) {
        drawPetal(cx, cy, 168, 52, (i * Math.PI) / 3 + 0.24, '#f7f7f0', '#b8dafb', '#5596ea');
      }
      for (let i = 0; i < 6; i++) {
        drawPetal(cx, cy, 134, 42, (i * Math.PI) / 3 - 0.06, '#fcfbf6', '#dceeff', '#65a6f5');
      }
      // Tender green heart + delicate golden stamens
      const heart = ctx.createRadialGradient(cx, cy, 2, cx, cy, 26);
      heart.addColorStop(0, '#d4efb8');
      heart.addColorStop(1, 'rgba(212, 239, 184, 0)');
      ctx.fillStyle = heart;
      ctx.beginPath();
      ctx.arc(cx, cy, 26, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3 + 0.15;
        ctx.strokeStyle = 'rgba(232, 244, 210, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a) * 44, cy + Math.sin(a) * 44);
        ctx.stroke();
        ctx.fillStyle = '#f3d986';
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46, 7, 3.6, a, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'sky-star': {
      // Graceful twin cerulean 6-point star blooms
      const drawStar = (sx: number, sy: number, scale: number, rot: number) => {
        for (let i = 0; i < 6; i++) {
          drawPetal(sx, sy, 146 * scale, 34 * scale, rot + (i * Math.PI) / 3, '#eff8ff', '#7ec2fb', '#5ba5f0');
        }
        ctx.fillStyle = '#f8df86';
        ctx.beginPath();
        ctx.arc(sx, sy, 13 * scale, 0, Math.PI * 2);
        ctx.fill();
      };
      drawStar(cx + 92, cy - 64, 0.56, 0.35);
      drawStar(cx - 14, cy + 6, 1.0, 0.08);
      break;
    }
    case 'mint-tulip': {
      // Sculpted layered ivory-mint goblet tulip
      drawPetal(cx - 26, cy + 54, 178, 68, -0.34, '#eef7eb', '#a7dfb0', '#84cc94');
      drawPetal(cx + 26, cy + 54, 178, 68, 0.34, '#eef7eb', '#a7dfb0', '#84cc94');
      drawPetal(cx - 14, cy + 60, 192, 72, -0.15, '#f9fbf4', '#cdeed1', '#9edca8');
      drawPetal(cx + 14, cy + 60, 192, 72, 0.15, '#f9fbf4', '#cdeed1', '#9edca8');
      drawPetal(cx, cy + 64, 198, 76, 0, '#fdfdf8', '#e2f5df', '#b4e4bc');
      break;
    }
    case 'mint-scabiosa': {
      // Airy seafoam-mint ruffled cloud pincushion bloom
      for (let ring = 0; ring < 3; ring++) {
        const count = ring === 0 ? 14 : ring === 1 ? 11 : 8;
        const rDist = ring === 0 ? 84 : ring === 1 ? 48 : 20;
        const pLen = ring === 0 ? 74 : ring === 1 ? 56 : 38;
        const pWid = ring === 0 ? 34 : ring === 1 ? 26 : 20;
        for (let i = 0; i < count; i++) {
          const a = (i / count) * Math.PI * 2 + ring * 0.25;
          drawPetal(
            cx + Math.cos(a) * rDist * 0.35,
            cy + Math.sin(a) * rDist * 0.35,
            pLen,
            pWid,
            a + Math.PI / 2,
            '#ebfaf5',
            ring === 0 ? '#96e2cf' : '#bcefe1',
            '#7ad2bc',
          );
        }
      }
      // Pearlescent stamen pins
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const r = 14 + (i % 3) * 14;
        ctx.fillStyle = '#fff9e6';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'ice-rose': {
      // Twin roses: frost-ice blue rose + celadon-lime rose nestled together
      const drawRose = (rx: number, ry: number, rad: number, outer: string, mid: string, inner: string) => {
        for (let layer = 0; layer < 4; layer++) {
          const count = 7 - layer;
          const dist = rad * (0.48 - layer * 0.11);
          const pLen = rad * (0.82 - layer * 0.14);
          const pWid = pLen * 0.62;
          for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2 + layer * 0.55;
            drawPetal(
              rx + Math.cos(a) * dist * 0.4,
              ry + Math.sin(a) * dist * 0.4,
              pLen,
              pWid,
              a + Math.PI / 2,
              layer > 1 ? inner : mid,
              layer === 0 ? outer : mid,
              outer,
            );
          }
        }
      };
      drawRose(cx - 64, cy - 12, 118, '#6bb8e8', '#b4e1fa', '#eef9ff');
      drawRose(cx + 68, cy + 22, 108, '#87cf84', '#c5ecc0', '#f3fce8');
      break;
    }
    case 'delphinium': {
      // Ascending airy sky-blue & ivory delphinium spire
      const nodes: Array<[number, number, number]> = [
        [cx - 4, cy - 154, 0.54],
        [cx + 16, cy - 102, 0.68],
        [cx - 22, cy - 52, 0.80],
        [cx + 22, cy + 4, 0.88],
        [cx - 18, cy + 62, 0.92],
        [cx + 12, cy + 114, 0.84],
      ];
      ctx.strokeStyle = 'rgba(136, 198, 158, 0.72)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(cx - 2, cy - 178);
      ctx.quadraticCurveTo(cx + 8, cy, cx - 2, cy + 185);
      ctx.stroke();
      for (const [nx, ny, sc] of nodes) {
        for (let i = 0; i < 5; i++) {
          drawPetal(nx, ny, 56 * sc, 24 * sc, (i * Math.PI * 2) / 5 + 0.2, '#f5fbff', '#8bc2f5', '#6aa6ea');
        }
        ctx.fillStyle = '#faf8ee';
        ctx.beginPath();
        ctx.arc(nx, ny, 7 * sc, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'green-stock': {
      // Lush spring-emerald & ivory matthiola spire cluster
      const florets: Array<[number, number, number, boolean]> = [
        [cx, cy - 134, 0.62, true],
        [cx - 32, cy - 86, 0.76, false],
        [cx + 30, cy - 68, 0.78, true],
        [cx - 38, cy - 18, 0.88, true],
        [cx + 28, cy - 2, 0.90, false],
        [cx - 14, cy + 46, 0.92, false],
        [cx + 36, cy + 56, 0.82, true],
        [cx - 28, cy + 96, 0.80, true],
      ];
      for (const [fx, fy, sc, ivory] of florets) {
        for (let i = 0; i < 4; i++) {
          drawPetal(
            fx,
            fy,
            52 * sc,
            26 * sc,
            (i * Math.PI) / 2 + 0.35,
            ivory ? '#fcfdf7' : '#e4f7de',
            ivory ? '#cfeec6' : '#8ed482',
            '#76be6c',
          );
        }
      }
      break;
    }
  }

  // Soft archival parchment inner vignette & fine corner framing ticks
  const vig = ctx.createRadialGradient(x + w / 2, y + h / 2, w * 0.32, x + w / 2, y + h / 2, w * 0.76);
  vig.addColorStop(0.0, 'rgba(255, 250, 238, 0.0)');
  vig.addColorStop(0.82, 'rgba(18, 36, 54, 0.14)');
  vig.addColorStop(1.0, 'rgba(12, 26, 40, 0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = 'rgba(224, 198, 144, 0.42)';
  ctx.lineWidth = 1.4;
  const m = 20;
  const tick = 16;
  const corners: Array<[number, number, number, number]> = [
    [x + m, y + m, 1, 1],
    [x + w - m, y + m, -1, 1],
    [x + m, y + h - m, 1, -1],
    [x + w - m, y + h - m, -1, -1],
  ];
  for (const [kx, ky, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(kx + dx * tick, ky);
    ctx.lineTo(kx, ky);
    ctx.lineTo(kx, ky + dy * tick);
    ctx.stroke();
  }

  // Subtle archival plate caption along inner bottom edge
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(232, 244, 248, 0.78)';
  ctx.font = `17px ${SERIF_STACK}`;
  ctx.fillText(memory.photoCaption, cx, y + h - 30);

  ctx.restore();
}

function drawBrassEyelet(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  const rimGrad = ctx.createLinearGradient(cx - 15, cy - 15, cx + 15, cy + 15);
  rimGrad.addColorStop(0, '#d8b672');
  rimGrad.addColorStop(0.5, '#ba9658');
  rimGrad.addColorStop(1, '#8d6c38');
  ctx.fillStyle = rimGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, 15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#142234';
  ctx.beginPath();
  ctx.arc(cx, cy, 7.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  fx = 0.5,
  fy = 0.45,
): void {
  const scale = Math.max(dw / img.width, dh / img.height);
  const sw = dw / scale;
  const sh = dh / scale;
  const sx = THREE.MathUtils.clamp(img.width * fx - sw * 0.5, 0, Math.max(0, img.width - sw));
  const sy = THREE.MathUtils.clamp(img.height * fy - sh * 0.5, 0, Math.max(0, img.height - sh));
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
}

function drawPolaroidPrint(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cx: number,
  cy: number,
  frameW: number,
  frameH: number,
  angleRad: number,
  fx: number,
  fy: number,
  caption: string,
): void {
  const pad = 12;
  const bottomLip = 46;
  const imgW = frameW - pad * 2;
  const imgH = frameH - pad - bottomLip;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angleRad);

  // Soft archival drop shadow
  ctx.save();
  ctx.shadowColor = 'rgba(10, 20, 32, 0.36)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 9;
  const paperGrad = ctx.createLinearGradient(-frameW / 2, -frameH / 2, frameW / 2, frameH / 2);
  paperGrad.addColorStop(0, '#fcfaf4');
  paperGrad.addColorStop(1, '#f1eadc');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(-frameW / 2, -frameH / 2, frameW, frameH);
  ctx.restore();

  // Photo inset clipped cleanly inside the polaroid mat
  ctx.save();
  ctx.beginPath();
  ctx.rect(-frameW / 2 + pad, -frameH / 2 + pad, imgW, imgH);
  ctx.clip();
  drawCoverImage(ctx, img, -frameW / 2 + pad, -frameH / 2 + pad, imgW, imgH, fx, fy);
  ctx.restore();

  // Hairline inner photo edge & subtle gold outer border
  ctx.strokeStyle = 'rgba(164, 138, 92, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-frameW / 2 + pad, -frameH / 2 + pad, imgW, imgH);
  ctx.strokeStyle = 'rgba(188, 158, 108, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-frameW / 2, -frameH / 2, frameW, frameH);

  // Delicate handwritten polaroid lip caption
  if (caption) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#4e606e';
    ctx.font = `17px ${KAI_STACK}`;
    ctx.fillText(caption, 0, frameH / 2 - bottomLip * 0.52);
  }

  ctx.restore();
}

function createFrontCardTexture(
  memory: MemoryItem,
  maxAnisotropy: number,
  isAlive: () => boolean,
) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(CARD_W * CARD_TEX_SCALE);
  canvas.height = Math.round(CARD_H * CARD_TEX_SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(CARD_TEX_SCALE, CARD_TEX_SCALE);

  const bg = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  bg.addColorStop(0, '#faf7f0');
  bg.addColorStop(1, '#efeade');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  addCottonPaperGrain(ctx, 301 + memory.noteIndex * 19);

  // Outer antique gold hairline
  ctx.strokeStyle = 'rgba(188, 154, 94, 0.58)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, CARD_W - 52, CARD_H - 52);

  // Gallery photo window matching tex_p3_front.png
  const px = 54;
  const py = 56;
  const pw = CARD_W - 108;
  const ph = 768;

  if (memory.photo) {
    const linen = ctx.createLinearGradient(px, py, px + pw, py + ph);
    linen.addColorStop(0, '#eee4d2');
    linen.addColorStop(0.52, '#f8f1e4');
    linen.addColorStop(1, '#e4dccb');
    ctx.fillStyle = linen;
    ctx.fillRect(px, py, pw, ph);
    const moon = ctx.createRadialGradient(px + pw * .52, py + ph * .38, 8, px + pw * .52, py + ph * .38, pw * .56);
    moon.addColorStop(0, 'rgba(255,255,255,.28)');
    moon.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = moon;
    ctx.fillRect(px, py, pw, ph);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(116, 102, 80, .48)';
    ctx.font = `21px ${SERIF_STACK}`;
    ctx.fillText('回忆显影中…', px + pw / 2, py + ph * .82);
  } else {
    paintBotanicalArtPlate(ctx, memory, px, py, pw, ph);
  }

  ctx.strokeStyle = 'rgba(190, 158, 100, 0.68)';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, pw, ph);

  // Top-right antique brass eyelet
  drawBrassEyelet(ctx, CARD_W - EYELET_PX_X, EYELET_PX_Y);

  // Refined footer typography (high-contrast archival ink for razor-sharp mobile readability)
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#84622b';
  ctx.font = `500 22px ${SERIF_STACK}`;
  ctx.fillText(`${memory.dayLabel}  ·  ${memory.flowerName}`, CARD_W / 2, 876);

  ctx.fillStyle = '#1b2c39';
  ctx.font = `600 36px ${SERIF_STACK}`;
  ctx.fillText(memory.title, CARD_W / 2, 932);

  ctx.fillStyle = '#485d6c';
  ctx.font = `21px ${KAI_STACK}`;
  ctx.fillText('轻触翻看背面手写回忆', CARD_W / 2, 994);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;

  let refreshPhotos = () => {};
  if (memory.photo && memory.secondaryPhoto) {
    const primaryUrl = memory.photo;
    const secondaryUrl = memory.secondaryPhoto;
    let primaryImg = currentPhoto(primaryUrl);
    let secondaryImg = currentPhoto(secondaryUrl);
    const renderDiptych = () => {
      if (!isAlive()) return;
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, pw, ph);
      ctx.clip();

      // Dreamy moonlit blue-slate archival mat behind the two tilted polaroid prints
      const matBg = ctx.createLinearGradient(px, py, px + pw, py + ph);
      matBg.addColorStop(0.0, '#1b344d');
      matBg.addColorStop(0.5, '#274966');
      matBg.addColorStop(1.0, '#182f46');
      ctx.fillStyle = matBg;
      ctx.fillRect(px, py, pw, ph);

      // Soft warm candlelight & moonlight bokeh accents behind the prints
      const rng = mulberryRng(7849);
      for (let i = 0; i < 18; i++) {
        const bx = px + 30 + rng() * (pw - 60);
        const by = py + 30 + rng() * (ph - 60);
        const br = 8 + rng() * 24;
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, br);
        const warm = i % 2 === 0;
        g.addColorStop(0, warm ? 'rgba(255, 232, 184, 0.32)' : 'rgba(184, 228, 255, 0.28)');
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }

      const [fx1, fy1] = memory.photoFocus ?? [0.5, 0.42];
      const [fx2, fy2] = memory.secondaryPhotoFocus ?? [0.5, 0.46];
      // Staggered non-blocking editorial layout: both portraits, bouquet & cake stay 100% clear!
      if (primaryImg) {
        drawPolaroidPrint(
          ctx,
          primaryImg,
          px + 196,
          py + 258,
          362,
          456,
          -0.045,
          fx1,
          fy1,
          memory.photoCaption,
        );
      }
      if (secondaryImg) {
        drawPolaroidPrint(
          ctx,
          secondaryImg,
          px + 536,
          py + 510,
          362,
          456,
          0.049,
          fx2,
          fy2,
          memory.secondaryPhotoLabel ?? '生日快乐',
        );
      }
      ctx.restore();

      ctx.strokeStyle = 'rgba(190, 158, 100, 0.68)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px, py, pw, ph);
      drawBrassEyelet(ctx, CARD_W - EYELET_PX_X, EYELET_PX_Y);
      tex.needsUpdate = true;
    };

    if (primaryImg || secondaryImg) renderDiptych();
    refreshPhotos = () => {
      const upgrade = () => {
        if (!isAlive()) return;
        const first = currentPhoto(primaryUrl);
        const second = currentPhoto(secondaryUrl);
        if (first === primaryImg && second === secondaryImg) return;
        primaryImg = first;
        secondaryImg = second;
        renderDiptych();
      };
      void loadPhoto(primaryUrl).then(upgrade);
      void loadPhoto(secondaryUrl).then(upgrade);
    };
  } else if (memory.photo) {
    const url = memory.photo;
    let drawn: HTMLImageElement | null = null;
    const drawPhoto = (img: HTMLImageElement | null) => {
      if (!isAlive() || !img || img === drawn) return;
      drawn = img;
      const [fx, fy] = memory.photoFocus ?? [0.5, 0.45];
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, pw, ph);
      ctx.clip();
      drawCoverImage(ctx, img, px, py, pw, ph, fx, fy);
      // Whisper-soft archival parchment corner feather (keeps photo crisp & natural!)
      const vig = ctx.createRadialGradient(px + pw / 2, py + ph / 2, pw * 0.36, px + pw / 2, py + ph / 2, pw * 0.80);
      vig.addColorStop(0, 'rgba(255, 248, 232, 0.0)');
      vig.addColorStop(1, 'rgba(248, 244, 235, 0.18)');
      ctx.fillStyle = vig;
      ctx.fillRect(px, py, pw, ph);
      ctx.restore();
      ctx.strokeStyle = 'rgba(190, 158, 100, 0.68)';
      ctx.lineWidth = 2;
      ctx.strokeRect(px, py, pw, ph);
      drawBrassEyelet(ctx, CARD_W - EYELET_PX_X, EYELET_PX_Y);
      tex.needsUpdate = true;
    };
    drawPhoto(currentPhoto(url));
    refreshPhotos = () => { void loadPhoto(url).then(drawPhoto); };
  }

  return { texture: tex, refreshPhotos };
}

function createBackCardTexture(
  memory: MemoryItem,
  index: number,
  total: number,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const palette = FLOWER_PALETTES[memory.id];
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(CARD_W * CARD_TEX_SCALE);
  canvas.height = Math.round(CARD_H * CARD_TEX_SCALE);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(CARD_TEX_SCALE, CARD_TEX_SCALE);

  const bg = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  bg.addColorStop(0, '#faf6ed');
  bg.addColorStop(1, '#eee7d8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  addCottonPaperGrain(ctx, 502 + memory.noteIndex * 23);

  // Double gold hairline border
  ctx.strokeStyle = 'rgba(188, 154, 94, 0.58)';
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, CARD_W - 52, CARD_H - 52);
  ctx.strokeStyle = 'rgba(178, 146, 88, 0.30)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(40, 40, CARD_W - 80, CARD_H - 80);

  // Top-left brass eyelet (exact physical match to front top-right when flipped 180 deg)
  drawBrassEyelet(ctx, EYELET_PX_X, EYELET_PX_Y);

  // Embossed circular wax-seal date stamp at top-right
  const sx = 692;
  const sy = 154;
  ctx.save();
  ctx.shadowColor = 'rgba(42, 62, 82, 0.16)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = palette.sealBg;
  ctx.beginPath();
  ctx.arc(sx, sy, 55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = 'rgba(244, 234, 212, 0.85)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(sx, sy, 44, 0, Math.PI * 2);
  ctx.stroke();

  const sealTop = memory.dayLabel.toUpperCase().startsWith('NO') ? 'NO.' : 'DAY';
  const dayNum = memory.dayLabel.match(/\d+/)?.[0] ?? '100';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#faf7ee';
  ctx.font = `bold 17px ${SERIF_STACK}`;
  ctx.fillText(sealTop, sx, sy - 12);
  ctx.font = `bold 24px ${SERIF_STACK}`;
  ctx.fillText(dayNum, sx, sy + 14);

  // Header metadata & title (deep crisp archival ink for effortless mobile reading)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#84622b';
  ctx.font = `500 20px ${SERIF_STACK}`;
  const idxStr = String(index + 1).padStart(2, '0');
  const totStr = String(total).padStart(2, '0');
  ctx.fillText(`MEMORY  ·  ${idxStr} / ${totStr}`, 92, 126);

  ctx.fillStyle = '#1a2b38';
  ctx.font = `600 38px ${SERIF_STACK}`;
  ctx.fillText(memory.title, 90, 184, 515);

  ctx.fillStyle = '#465a68';
  ctx.font = `21px ${SERIF_STACK}`;
  ctx.fillText(`${memory.flowerName}  ·  ${memory.subtitle}`, 92, 232, 520);

  // Header divider rule
  ctx.strokeStyle = 'rgba(176, 142, 84, 0.64)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(84, 272);
  ctx.lineTo(CARD_W - 84, 272);
  ctx.stroke();

  // Ruled handmade postcard lines aligned cleanly with Kai calligraphy baselines
  const lineStep = 62;
  const firstRuleY = 354;
  ctx.strokeStyle = 'rgba(154, 130, 92, 0.28)';
  ctx.lineWidth = 1.1;
  for (let row = 0; row < 6; row++) {
    const ry = firstRuleY + row * lineStep;
    ctx.beginPath();
    ctx.moveTo(84, ry);
    ctx.lineTo(CARD_W - 84, ry);
    ctx.stroke();
  }

  // Handwritten story wrapped neatly across the ruled lines (auto-scales slightly if > 6 lines)
  let bodyFontSize = 29;
  ctx.font = `500 ${bodyFontSize}px ${KAI_STACK}`;
  let storyLines = wrapCjkLines(ctx, memory.story, CARD_W - 188);
  if (storyLines.length > 6) {
    bodyFontSize = 26;
    ctx.font = `500 ${bodyFontSize}px ${KAI_STACK}`;
    storyLines = wrapCjkLines(ctx, memory.story, CARD_W - 188);
  }
  ctx.fillStyle = '#1f313f';
  storyLines.slice(0, 6).forEach((line, i) => {
    ctx.fillText(line, 92, firstRuleY - 12 + i * lineStep);
  });

  // Whisper quote callout box with wrapped 1–2 balanced lines (zero horizontal squishing!)
  const qBoxY = 724;
  const qBoxH = 148;
  ctx.fillStyle = palette.quoteWash;
  ctx.fillRect(84, qBoxY, CARD_W - 168, qBoxH);
  ctx.fillStyle = palette.sealBg;
  ctx.fillRect(84, qBoxY, 6, qBoxH);

  ctx.fillStyle = '#1e3242';
  ctx.font = `italic 500 26px ${KAI_STACK}`;
  const quoteLines = wrapCjkLines(ctx, memory.whisper, CARD_W - 224).slice(0, 3);
  const qLineH = 44;
  const qStartY = qBoxY + (qBoxH - (quoteLines.length - 1) * qLineH) * 0.5 + 8;
  quoteLines.forEach((ql, idx) => {
    ctx.fillText(ql, 114, qStartY + idx * qLineH);
  });

  // Footer rule & gentle return cue
  ctx.strokeStyle = 'rgba(176, 142, 84, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(84, 922);
  ctx.lineTo(CARD_W - 84, 922);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#84622b';
  ctx.font = `500 18px ${SERIF_STACK}`;
  ctx.fillText('相爱第 100 天  ·  永不凋谢的花房', CARD_W / 2, 956);

  ctx.fillStyle = '#485d6c';
  ctx.font = `21px ${KAI_STACK}`;
  ctx.fillText('轻触翻回相片正面', CARD_W / 2, 998);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Parametric high-craft 3D sculpted translucent lily/bouquet petal with spoon camber & tip curl.
 */
function createSculptedPetalGeometry(): THREE.BufferGeometry {
  const segU = 14;
  const segV = 8;
  const length = 0.088;
  const maxHalfW = 0.036;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= segU; iu++) {
    const u = iu / segU;
    const widthProfile = Math.sin(Math.pow(u, 0.72) * Math.PI) * (0.94 + 0.12 * Math.sin(u * Math.PI * 2));
    const halfW = maxHalfW * widthProfile;
    const archY = Math.sin(u * Math.PI) * 0.011 - Math.pow(Math.max(0, u - 0.62), 2) * 0.036;
    const zPos = (u - 0.48) * length;

    for (let iv = 0; iv <= segV; iv++) {
      const vFrac = iv / segV;
      const v = vFrac * 2 - 1;
      const x = v * halfW;
      const cup = v * v * 0.010 * Math.sin(u * Math.PI);
      const ruffle = Math.sin(u * Math.PI * 3.0) * v * v * v * v * 0.0028;
      positions.push(x, archY + cup + ruffle, zPos);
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

interface PetalTrack {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  delay: number;
  duration: number;
  scale: number;
  arcSide: number;
  arcLift: number;
  spinRate: number;
  restLocalX: number;
  restLocalY: number;
  restLocalZ: number;
  isCompanion: boolean;
  phase: number;
}

/**
 * Plan 3: "花瓣微风旋舞 · 拂过之处显影相片 & 180° 翻转明信片"
 */
export function buildMemoryKeepsake(maxAnisotropy = 4): MemoryKeepsakeHandle {
  const root = new THREE.Group();
  root.name = 'MemoryKeepsakeRoot';
  root.visible = false;

  // Card stage group follows the camera smoothly; pivot flips 180° inside cardStage
  const cardStage = new THREE.Group();
  cardStage.name = 'KeepsakeCardStage';
  root.add(cardStage);

  const pivot = new THREE.Group();
  pivot.name = 'KeepsakeFlipPivot';
  cardStage.add(pivot);

  // World-space sibling group for swirling bouquet-to-card petals & feathered breeze mist
  // (Kept outside `pivot` so flipping the card NEVER spins the petals rigidly with the cardboard!)
  const swirlGroup = new THREE.Group();
  swirlGroup.name = 'KeepsakeSwirlEffects';
  root.add(swirlGroup);

  // =========================================================================
  // 1. ULTRA-THIN COTTON-PAPER CARD BODY + ZERO-BLEED DARKROOM REVEAL SHADER
  // =========================================================================
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xc9af7e,
    roughness: 0.44,
    metalness: 0.28,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const bodyGeo = new THREE.BoxGeometry(1, 1, 1);
  const bodyMesh = new THREE.Mesh(bodyGeo, rimMat);
  pivot.add(bodyMesh);

  const faceGeo = new THREE.PlaneGeometry(1, 1);
  const makeRevealShaderMat = () =>
    new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: null as THREE.Texture | null },
        uReveal: { value: 0 },
        uGlowColor: { value: new THREE.Color(0x8ec8f8) },
        uTime: { value: 0 },
        uFlipSheen: { value: 0 },
      },
      transparent: true,
      depthWrite: true,
      side: THREE.FrontSide, // Strict FrontSide guarantees ZERO mirrored back-text bleed!
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uReveal;
        uniform vec3 uGlowColor;
        uniform float uTime;
        uniform float uFlipSheen;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float valueNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float amp = 0.52;
          for (int i = 0; i < 3; i++) {
            v += amp * valueNoise(p);
            p = p * 2.06 + vec2(3.1, 1.7);
            amp *= 0.48;
          }
          return v;
        }

        void main() {
          // Soft organic diagonal breeze sweep from lower-left (0,0) toward upper-right (1,1)
          float mistNoise = fbm(vUv * 5.2 + vec2(-uTime * 0.22, uTime * 0.14));
          float diag = vUv.x * 0.56 + vUv.y * 0.44 + (mistNoise - 0.5) * 0.24;
          float frontierPos = mix(-0.22, 1.24, uReveal);
          float mask = 1.0 - smoothstep(frontierPos - 0.16, frontierPos + 0.08, diag);
          float alpha = mask * smoothstep(0.0, 0.12, uReveal);
          if (alpha < 0.015) discard;

          vec3 texCol = texture2D(uMap, vUv).rgb;

          // Subtle directional warm-paper gallery shading + slight sheen while flipping
          float paperShade = 0.94 + 0.04 * sin(vUv.y * 3.14159) + 0.02 * (1.0 - vUv.x);
          float flipSweep = exp(-pow((vUv.x - 0.5) * 3.0, 2.0)) * uFlipSheen * 0.08;
          vec3 col = texCol * paperShade + vec3(flipSweep);

          // Delicate developing-frontier moonlight mist shimmer (vanishes completely when settled)
          float frontierBand = exp(-pow((diag - frontierPos) * 7.5, 2.0)) * (1.0 - smoothstep(0.84, 0.99, uReveal));
          col = mix(col, mix(col, uGlowColor * 0.82 + vec3(0.18), 0.46), frontierBand * 0.72);

          // Keep linear brightness cleanly under desktop bloom threshold (0.88) while matching sRGB direct mobile render
          col = min(col, vec3(0.86));
          gl_FragColor = vec4(col, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });

  const frontMat = makeRevealShaderMat();
  const backMat = makeRevealShaderMat();
  const frontMesh = new THREE.Mesh(faceGeo, frontMat);
  const backMesh = new THREE.Mesh(faceGeo, backMat);
  backMesh.rotation.y = Math.PI;
  pivot.add(frontMesh, backMesh);

  // Generous invisible raycast hit pad inside pivot
  const hitMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.08, 1.08),
    new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }),
  );
  hitMesh.userData.interactiveId = 'keepsake-card';
  hitMesh.userData.isHitPad = true;
  pivot.add(hitMesh);

  // =========================================================================
  // 2. ANTIQUE-BRASS EYELET & 2 FLUTTERING CHAMPAGNE-TO-ACCENT SILK BOOKMARK TAILS
  // =========================================================================
  const eyeletGroup = new THREE.Group();
  pivot.add(eyeletGroup);

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc9a35d,
    metalness: 0.68,
    roughness: 0.32,
    transparent: true,
    opacity: 0,
  });
  const eyeletRingFront = new THREE.Mesh(new THREE.TorusGeometry(1, 0.22, 10, 24), brassMat);
  const eyeletRingBack = new THREE.Mesh(new THREE.TorusGeometry(1, 0.22, 10, 24), brassMat);
  eyeletGroup.add(eyeletRingFront, eyeletRingBack);

  const knotMat = new THREE.MeshStandardMaterial({
    color: 0xf4ede0,
    roughness: 0.45,
    metalness: 0.04,
    transparent: true,
    opacity: 0,
  });
  const silkKnot = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), knotMat);
  silkKnot.scale.set(1.15, 0.82, 0.72);
  eyeletGroup.add(silkKnot);

  // Custom champagne-to-flower-pastel satin silk shader for the 2 bookmark tails
  const RIBBON_SEGS = 16;
  const ribbonLengths = [0.27, 0.175];
  const ribbonWidthFactors = [0.028, 0.022];
  const ribbonUniforms = {
    uTipColor: { value: new THREE.Color(0x8cc7f8) },
    uOpacity: { value: 0 },
    uTime: { value: 0 },
  };
  const ribbonMat = new THREE.ShaderMaterial({
    uniforms: ribbonUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalV;
      void main() {
        vUv = uv;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTipColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vNormalV;

      void main() {
        vec3 N = normalize(vNormalV) * (gl_FrontFacing ? 1.0 : -1.0);
        // Champagne cream silk near eyelet -> delicate pastel flower accent down the tail
        vec3 champagne = vec3(0.94, 0.90, 0.82);
        vec3 baseCol = mix(champagne, mix(champagne, uTipColor, 0.78), smoothstep(0.08, 0.92, vUv.x));

        // Soft satin fold luster & subtle gold-thread selvedge
        float fold = 0.76 + 0.24 * abs(dot(N, normalize(vec3(0.25, 0.45, 0.86))));
        float sheen = pow(max(0.0, abs(N.z)), 6.0) * 0.12;
        float across = abs(vUv.y - 0.5) * 2.0;
        float selvedge = smoothstep(0.80, 0.94, across) * (1.0 - smoothstep(0.96, 1.0, across));
        vec3 col = baseCol * fold + vec3(sheen);
        col = mix(col, vec3(0.86, 0.76, 0.56), selvedge * 0.48);

        // Clean ribbon bevel tip & subtle silk softness (keep below bloom threshold 0.88)
        float tipMask = 1.0 - smoothstep(0.92, 1.0, vUv.x + (1.0 - vUv.y) * 0.08);
        float edgeMask = 1.0 - smoothstep(0.92, 1.0, across);
        float alpha = tipMask * edgeMask * uOpacity * (0.92 - vUv.x * 0.12);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(min(col, vec3(0.84)), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const ribbonAttrs: THREE.BufferAttribute[] = [];
  const ribbonNormalAttrs: THREE.BufferAttribute[] = [];
  const ribbonGeos: THREE.BufferGeometry[] = [];
  for (let r = 0; r < 2; r++) {
    const pos = new Float32Array((RIBBON_SEGS + 1) * 2 * 3);
    const uv = new Float32Array((RIBBON_SEGS + 1) * 2 * 2);
    const indices: number[] = [];
    for (let i = 0; i <= RIBBON_SEGS; i++) {
      const u = i / RIBBON_SEGS;
      uv[i * 4 + 0] = u;
      uv[i * 4 + 1] = 0;
      uv[i * 4 + 2] = u;
      uv[i * 4 + 3] = 1;
      if (i < RIBBON_SEGS) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(pos, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    const normals = new Float32Array(pos.length);
    const normalAttr = new THREE.BufferAttribute(normals, 3);
    normalAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', attr);
    geo.setAttribute('normal', normalAttr);
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, ribbonMat);
    mesh.frustumCulled = false;
    pivot.add(mesh);
    ribbonAttrs.push(attr);
    ribbonNormalAttrs.push(normalAttr);
    ribbonGeos.push(geo);
  }

  // =========================================================================
  // 3. 9 SCULPTED FLOWER-MATCHED TRANSLUCENT PETALS + 2 FEATHERED MIST VEILS
  // =========================================================================
  const petalGeo = createSculptedPetalGeometry();
  const petalTexCache = new Map<string, THREE.CanvasTexture>();
  const getPetalTex = (edgeHex: string, midHex: string, baseHex: string) => {
    const key = `${edgeHex}|${midHex}|${baseHex}`;
    let t = petalTexCache.get(key);
    if (!t) {
      t = createSpeciesPetalTexture(edgeHex, midHex, baseHex);
      petalTexCache.set(key, t);
    }
    return t;
  };

  // Resting positions for the 3 companion petals around the card (matching plan3_2_front.png!)
  // [0]: upper-left above photo, [1]: upper-right beside silk tails, [2]: lower-right below photo
  const companionSlots: Array<[number, number, number]> = [
    [-0.22, 0.57, 0.04],
    [0.64, 0.14, 0.05],
    [0.34, -0.56, 0.03],
  ];

  const petals: PetalTrack[] = [];
  for (let i = 0; i < 9; i++) {
    const isCompanion = i >= 6;
    const slot = isCompanion ? companionSlots[i - 6] : [0, 0, 0];
    const mat = new THREE.MeshStandardMaterial({
      map: getPetalTex(FLOWER_PALETTES['blue-lily'].petalEdge, FLOWER_PALETTES['blue-lily'].petalMid, FLOWER_PALETTES['blue-lily'].petalBase),
      emissiveMap: getPetalTex(FLOWER_PALETTES['blue-lily'].petalEdge, FLOWER_PALETTES['blue-lily'].petalMid, FLOWER_PALETTES['blue-lily'].petalBase),
      color: 0xffffff,
      roughness: 0.36,
      metalness: 0.0,
      emissive: new THREE.Color(0x88c4f4),
      emissiveIntensity: 0.28,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(petalGeo, mat);
    mesh.visible = false;
    swirlGroup.add(mesh);
    petals.push({
      mesh,
      mat,
      delay: isCompanion ? 0.08 + (i - 6) * 0.075 : i * 0.044,
      duration: isCompanion ? 1.24 + (i - 6) * 0.08 : 1.05 + (i % 3) * 0.14,
      scale: isCompanion ? (i === 7 ? 0.92 : 0.84) : 0.72 + (i % 4) * 0.11,
      arcSide: (i % 2 === 0 ? -1 : 1) * (0.14 + (i % 3) * 0.08),
      arcLift: 0.10 + (i % 4) * 0.06,
      spinRate: (i % 2 === 0 ? 1 : -1) * (1.25 + (i % 3) * 0.38),
      restLocalX: slot[0],
      restLocalY: slot[1],
      restLocalZ: slot[2],
      isCompanion,
      phase: i * 1.47,
    });
  }

  // 2 ultra-soft feathered curved moonlight mist veils (sweeping from flower -> card, evaporating cleanly!)
  const MIST_SEGS = 22;
  const mistGeos: THREE.BufferGeometry[] = [];
  const mistAttrs: THREE.BufferAttribute[] = [];
  const mistUniforms = [
    { uTime: { value: 0 }, uOpacity: { value: 0 }, uTint: { value: new THREE.Color(0x9cd2fa) } },
    { uTime: { value: 0 }, uOpacity: { value: 0 }, uTint: { value: new THREE.Color(0xecdcb8) } },
  ];
  const mistMats: THREE.ShaderMaterial[] = [];

  for (let m = 0; m < 2; m++) {
    const pos = new Float32Array((MIST_SEGS + 1) * 2 * 3);
    const uv = new Float32Array((MIST_SEGS + 1) * 2 * 2);
    const indices: number[] = [];
    for (let i = 0; i <= MIST_SEGS; i++) {
      const u = i / MIST_SEGS;
      uv[i * 4 + 0] = u;
      uv[i * 4 + 1] = 0;
      uv[i * 4 + 2] = u;
      uv[i * 4 + 3] = 1;
      if (i < MIST_SEGS) {
        const a = i * 2;
        indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const geo = new THREE.BufferGeometry();
    const attr = new THREE.BufferAttribute(pos, 3);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', attr);
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(indices);

    const mat = new THREE.ShaderMaterial({
      uniforms: mistUniforms[m],
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform vec3 uTint;
        varying vec2 vUv;
        void main() {
          float across = abs(vUv.y - 0.5) * 2.0;
          float crossFeather = pow(max(0.0, 1.0 - across), 2.5);
          float lengthFeather = pow(sin(clamp(vUv.x, 0.0, 1.0) * 3.14159), 1.5);
          float wisp = 0.68 + 0.32 * sin(vUv.x * 13.0 - uTime * 2.4 + vUv.y * 4.0);
          float alpha = crossFeather * lengthFeather * wisp * uOpacity;
          if (alpha < 0.004) discard;
          gl_FragColor = vec4(uTint, alpha);
        }
      `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    swirlGroup.add(mesh);
    mistGeos.push(geo);
    mistAttrs.push(attr);
    mistMats.push(mat);
  }

  // =========================================================================
  // 4. STATE & PRE-ALLOCATED SCRATCH VECTORS (ZERO PER-FRAME ALLOCATIONS!)
  // =========================================================================
  const cardTexCache = new Map<FlowerId, {
    front: ReturnType<typeof createFrontCardTexture>;
    back: THREE.CanvasTexture;
  }>();
  let disposed = false;
  let active = false;
  let dismissing = false;
  let dismissElapsed = 0;
  let openElapsed = 0;
  let openedAt = 0;
  let revealDuration = 0.7;
  let revealProgress = 0;
  let flipped = false;
  let flipAngle = 0;
  let flipTarget = 0;
  let flipVelocity = 0;
  let flipGust = 0;
  let hovered = false;
  let hoverBlend = 0;
  let pointerNdcX = 0;
  let pointerNdcY = 0;
  let currentMemory: MemoryItem | null = null;
  let currentIndex = 0;
  let currentTotal = 7;
  let initializedPos = false;
  let lastCardH = 0.64;

  const flowerOriginWorld = new THREE.Vector3();
  const targetCardPos = new THREE.Vector3();
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camForward = new THREE.Vector3();
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const p3 = new THREE.Vector3();
  const tmpA = new THREE.Vector3();
  const tmpB = new THREE.Vector3();
  const tmpC = new THREE.Vector3();
  const tmpPos = new THREE.Vector3();
  const tmpNext = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpSide = new THREE.Vector3();

  const evalCubicBezier = (
    out: THREE.Vector3,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    t: number,
  ) => {
    const u = 1 - t;
    const uu = u * u;
    const tt = t * t;
    const uuu = uu * u;
    const ttt = tt * t;
    out.set(
      uuu * a.x + 3 * uu * t * b.x + 3 * u * tt * c.x + ttt * d.x,
      uuu * a.y + 3 * uu * t * b.y + 3 * u * tt * c.y + ttt * d.y,
      uuu * a.z + 3 * uu * t * b.z + 3 * u * tt * c.z + ttt * d.z,
    );
  };

  const applyCardTextures = (memory: MemoryItem, index: number, total: number) => {
    let pair = cardTexCache.get(memory.id);
    if (pair) {
      cardTexCache.delete(memory.id);
    } else {
      const oldest = cardTexCache.keys().next().value;
      if (cardTexCache.size >= 2 && oldest !== undefined) {
        const evicted = cardTexCache.get(oldest)!;
        cardTexCache.delete(oldest);
        evicted.front.texture.dispose();
        evicted.back.dispose();
      }
      // The first synchronous draw is valid before registration. Later
      // decodes must still belong to this copy of the card.
      const isAlive = () => !disposed && (!pair || cardTexCache.get(memory.id) === pair);
      pair = {
        front: createFrontCardTexture(memory, maxAnisotropy, isAlive),
        back: createBackCardTexture(memory, index, total, maxAnisotropy),
      };
    }
    cardTexCache.set(memory.id, pair);
    pair.front.refreshPhotos();
    frontMat.uniforms.uMap.value = pair.front.texture;
    backMat.uniforms.uMap.value = pair.back;
    frontMat.uniforms.uGlowColor.value.set(memory.glowColor);
    backMat.uniforms.uGlowColor.value.set(memory.glowColor);
  };

  const applySpeciesStyling = (memory: MemoryItem) => {
    const palette = FLOWER_PALETTES[memory.id];
    const mainTex = getPetalTex(palette.petalEdge, palette.petalMid, palette.petalBase);
    const altTex =
      palette.altPetalEdge && palette.altPetalMid
        ? getPetalTex(palette.altPetalEdge, palette.altPetalMid, palette.petalBase)
        : mainTex;

    for (let i = 0; i < petals.length; i++) {
      const useAlt = i % 2 === 1 && altTex !== mainTex;
      const mat = petals[i].mat;
      mat.map = useAlt ? altTex : mainTex;
      mat.emissiveMap = mat.map;
      mat.emissive.set(useAlt && palette.altPetalEdge ? palette.altPetalEdge : memory.glowColor);
    }

    ribbonUniforms.uTipColor.value.setHex(palette.ribbonTip);
    mistUniforms[0].uTint.value.setHex(palette.mistTint);
  };

  return {
    root,
    hitMeshes: [hitMesh],

    preloadMemories(memories) {
      const urls = [...new Set(memories.flatMap(memory =>
        [memory.photo, memory.secondaryPhoto].filter((url): url is string => Boolean(url))
      ))];
      let next = 0;
      const worker = async () => {
        while (!disposed && next < urls.length) await loadPhoto(urls[next++]);
      };
      void worker();
      void worker();
    },

    openMemory(memory, flowerWorldPos, index, total) {
      revealDuration = active ? 0.32 : 0.7;
      openedAt = performance.now();
      currentMemory = memory;
      currentIndex = index;
      currentTotal = total;
      flowerOriginWorld.copy(flowerWorldPos);

      active = true;
      dismissing = false;
      dismissElapsed = 0;
      openElapsed = 0;
      revealProgress = 0;
      flipped = false;
      flipAngle = 0;
      flipTarget = 0;
      flipVelocity = 0;
      flipGust = 0;
      initializedPos = false;

      root.visible = true;
      hitMesh.visible = true;
      applyCardTextures(memory, index, total);
      applySpeciesStyling(memory);

      for (const p of petals) {
        p.mesh.visible = true;
        p.mat.opacity = 0;
      }
    },

    dismiss() {
      if (!active && !dismissing) return;
      active = false;
      dismissing = true;
      dismissElapsed = 0;
      hovered = false;
      hitMesh.visible = false;
    },

    toggleFlip() {
      if (!active) return flipped;
      flipped = !flipped;
      flipTarget = flipped ? Math.PI : 0;
      flipGust = 1.0;
      return flipped;
    },

    isFlipped() {
      return flipped;
    },

    setCardHover(isHovered, ndcX, ndcY) {
      hovered = isHovered;
      if (typeof ndcX === 'number' && typeof ndcY === 'number') {
        pointerNdcX = THREE.MathUtils.clamp(ndcX, -1, 1);
        pointerNdcY = THREE.MathUtils.clamp(ndcY, -1, 1);
      }
    },

    refreshFonts() {
      for (const pair of cardTexCache.values()) {
        pair.front.texture.dispose();
        pair.back.dispose();
      }
      cardTexCache.clear();
      if (currentMemory) {
        applyCardTextures(currentMemory, currentIndex, currentTotal);
      }
    },

    update(elapsed, dt, camera) {
      if (!root.visible) return;

      // 1. Progress reveal / dismiss envelope
      const DISMISS_DURATION = 0.44;
      if (dismissing) {
        dismissElapsed += dt;
        const dFrac = Math.min(1, dismissElapsed / DISMISS_DURATION);
        const easedOut = 1 - Math.pow(dFrac, 1.45);
        revealProgress = Math.min(revealProgress, easedOut);
        if (dFrac >= 1) {
          dismissing = false;
          root.visible = false;
          for (const p of petals) p.mesh.visible = false;
          return;
        }
      } else if (active) {
        openElapsed = (performance.now() - openedAt) / 1000;
        const rawReveal = Math.min(1, openElapsed / revealDuration);
        revealProgress = rawReveal * rawReveal * (3 - 2 * rawReveal);
      }

      // 2. Compute live camera-anchored 3D keepsake stage (responsive desktop landscape & mobile portrait)
      camera.updateMatrixWorld();
      const dist = 1.46;
      const visH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * dist;
      const visW = visH * camera.aspect;
      const isLandscape = camera.aspect >= 1.05;

      const cardH = isLandscape
        ? visH * 0.56
        : Math.min(visW * 0.74, visH * 0.47 * CARD_ASPECT) / CARD_ASPECT;
      const cardW = cardH * CARD_ASPECT;
      lastCardH = cardH;

      const offsetX = isLandscape ? visW * 0.205 : 0;
      const offsetY = isLandscape ? visH * 0.025 : visH * 0.14;
      targetCardPos.set(offsetX, offsetY, -dist);
      camera.localToWorld(targetCardPos);
      targetCardPos.y += Math.sin(elapsed * 1.08) * 0.0085;
      if (dismissing) {
        targetCardPos.y += (dismissElapsed / DISMISS_DURATION) * 0.07;
      }

      if (!initializedPos) {
        cardStage.position.copy(targetCardPos);
        cardStage.quaternion.copy(camera.quaternion);
        initializedPos = true;
      } else {
        const followBlend = 1 - Math.exp(-dt * 12.0);
        cardStage.position.lerp(targetCardPos, followBlend);
        cardStage.quaternion.slerp(camera.quaternion, followBlend);
      }

      // Extract live camera basis in world space for petals & mist
      camRight.set(1, 0, 0).applyQuaternion(cardStage.quaternion);
      camUp.set(0, 1, 0).applyQuaternion(cardStage.quaternion);
      camForward.set(0, 0, -1).applyQuaternion(cardStage.quaternion);

      // 3. Scale physical thin card meshes cleanly (strict separation -> ZERO z-fighting!)
      const cardDepth = cardH * 0.0046;
      const halfDepth = cardDepth * 0.5;
      bodyMesh.scale.set(cardW, cardH, cardDepth);
      frontMesh.scale.set(cardW, cardH, 1);
      backMesh.scale.set(cardW, cardH, 1);
      frontMesh.position.z = halfDepth + 0.0005;
      backMesh.position.z = -(halfDepth + 0.0005);
      hitMesh.scale.set(cardW, cardH, 1);

      // Fade card gold rim & eyelet in organically right as the card body solidifies out of mist!
      const solidFade = THREE.MathUtils.smoothstep(revealProgress, 0.45, 0.96);
      rimMat.opacity = solidFade * 0.96;
      brassMat.opacity = solidFade;
      knotMat.opacity = solidFade;
      ribbonUniforms.uOpacity.value = THREE.MathUtils.smoothstep(revealProgress, 0.36, 0.92);
      ribbonUniforms.uTime.value = elapsed;

      // 4. Spring-damped 180° flip + subtle cursor-reactive 3D hover parallax
      hoverBlend = THREE.MathUtils.damp(hoverBlend, hovered && active ? 1 : 0, 7.5, dt);
      const prevFlip = flipAngle;
      // Critically-damped smooth spring feel (~0.65s settle)
      const springForce = (flipTarget - flipAngle) * 34.0 - flipVelocity * 9.8;
      flipVelocity += springForce * Math.min(dt, 0.033);
      flipAngle += flipVelocity * Math.min(dt, 0.033);
      if (Math.abs(flipTarget - flipAngle) < 0.001 && Math.abs(flipVelocity) < 0.004) {
        flipAngle = flipTarget;
        flipVelocity = 0;
      }
      const instFlipVel = dt > 0 ? (flipAngle - prevFlip) / dt : 0;
      flipGust = THREE.MathUtils.damp(flipGust, 0, 3.2, dt);

      const flipArc = Math.sin(THREE.MathUtils.clamp(flipAngle, 0, Math.PI));
      const baseYaw = isLandscape ? -0.15 : 0.0;
      const basePitch = isLandscape ? -0.035 : -0.025;
      const tiltX = hoverBlend * (-pointerNdcY * 0.055);
      const tiltY = hoverBlend * (pointerNdcX * 0.065);

      pivot.scale.setScalar(1.0 + hoverBlend * 0.024);
      pivot.position.set(0, flipArc * 0.028, flipArc * 0.045);
      pivot.rotation.set(
        basePitch + tiltX,
        baseYaw + flipAngle + tiltY,
        flipArc * 0.055 + Math.sin(elapsed * 0.85) * 0.011,
      );

      // Update reveal shader uniforms
      const flipSheen = Math.min(1, Math.abs(instFlipVel) * 0.16);
      frontMat.uniforms.uReveal.value = revealProgress;
      backMat.uniforms.uReveal.value = revealProgress;
      frontMat.uniforms.uTime.value = elapsed;
      backMat.uniforms.uTime.value = elapsed;
      frontMat.uniforms.uFlipSheen.value = flipSheen;
      backMat.uniforms.uFlipSheen.value = flipSheen;

      // 5. Update antique-brass eyelet + 2 fluttering silk bookmark ribbon tails
      // Eyelet sits at local top-right (+x, +y). When pivot rotates 180° around Y,
      // local +x naturally swings to screen-left! Keeping tails sweeping outward along +x
      // guarantees they drape cleanly OFF the card on BOTH front (right) and back (left)!
      const ex = cardW * (0.5 - EYELET_PX_X / CARD_W);
      const ey = cardH * (0.5 - EYELET_PX_Y / CARD_H);
      eyeletGroup.position.set(ex, ey, 0);
      const eyeletRad = cardW * (12.5 / CARD_W);
      eyeletRingFront.scale.setScalar(eyeletRad);
      eyeletRingFront.position.z = halfDepth + 0.0012;
      eyeletRingBack.scale.setScalar(eyeletRad);
      eyeletRingBack.position.z = -(halfDepth + 0.0012);
      silkKnot.scale.set(eyeletRad * 0.85, eyeletRad * 0.65, eyeletRad * 0.88);
      silkKnot.position.set(eyeletRad * 0.55, -eyeletRad * 0.15, 0);

      const clampedWhip = THREE.MathUtils.clamp(instFlipVel * 0.016, -0.14, 0.14);
      for (let r = 0; r < 2; r++) {
        const arr = ribbonAttrs[r].array as Float32Array;
        const len = cardH * ribbonLengths[r];
        const halfW = cardW * ribbonWidthFactors[r];
        const flareX = r === 0 ? 0.42 : 0.62; // graceful outward breeze sweep away from card!
        const phaseOff = r * 1.65;

        for (let i = 0; i <= RIBBON_SEGS; i++) {
          const u = i / RIBBON_SEGS;
          const easeU = Math.pow(u, 1.15);
          const wave = Math.sin(elapsed * 2.2 - u * 5.2 + phaseOff) * 0.016 * u;
          const waveZ = Math.cos(elapsed * 1.85 - u * 4.4 + phaseOff) * 0.022 * u;

          // Outward +x and graceful -y fall + real flip angular inertia whip along Z & X!
          const cx = ex + eyeletRad * 0.4 + len * flareX * easeU + wave + Math.abs(clampedWhip) * 0.35 * u;
          const cy = ey - len * (0.94 - r * 0.14) * u + Math.sin(elapsed * 1.6 - u * 3.8 + phaseOff) * 0.008 * u;
          const cz =
            (r === 0 ? 0.009 : -0.007) * u +
            waveZ -
            clampedWhip * u * u * 1.35;

          const taper = halfW * (0.45 + 0.55 * Math.min(1, u * 4.5)) * (1 - 0.35 * u);
          const twist = u * 0.72 + Math.sin(elapsed * 1.4 + phaseOff) * 0.24 * u;
          const ct = Math.cos(twist);
          const st = Math.sin(twist);

          const off = i * 6;
          // Slightly tilted cross-section ribbon width so both satin sides catch moonlight cleanly
          arr[off + 0] = cx - taper * ct * 0.82;
          arr[off + 1] = cy - taper * 0.35;
          arr[off + 2] = cz - taper * st * 0.75;
          arr[off + 3] = cx + taper * ct * 0.82;
          arr[off + 4] = cy + taper * 0.35;
          arr[off + 5] = cz + taper * st * 0.75;
          const normalOff = i * 6;
          const nx = -st, nz = ct;
          const normalArr = ribbonNormalAttrs[r].array as Float32Array;
          normalArr[normalOff] = nx; normalArr[normalOff + 1] = 0; normalArr[normalOff + 2] = nz;
          normalArr[normalOff + 3] = nx; normalArr[normalOff + 4] = 0; normalArr[normalOff + 5] = nz;
        }
        ribbonAttrs[r].needsUpdate = true;
        ribbonNormalAttrs[r].needsUpdate = true;
      }

      // 6. World-space 9 swirling flower-matched petals erupting from the intact bouquet!
      const dismissScale = dismissing ? Math.max(0, 1 - dismissElapsed / DISMISS_DURATION) : 1;
      for (let i = 0; i < petals.length; i++) {
        const pt = petals[i];
        const localT = (openElapsed - pt.delay) / pt.duration;

        if (localT <= 0) {
          pt.mat.opacity = 0;
          continue;
        }

        const clampedT = Math.min(1, localT);
        // Smooth cubic ease-out for arrival
        const eased = 1 - Math.pow(1 - clampedT, 2.4);

        // Start right at the clicked flower inside the intact bouquet
        p0.copy(flowerOriginWorld);

        if (pt.isCompanion) {
          // Resting destination in card-frame world space (outside flipping pivot!)
          const orbitAng = elapsed * (0.52 + (i - 6) * 0.11) + pt.phase;
          const gustPush = flipGust * 0.065;
          const rx =
            pt.restLocalX * cardW +
            Math.cos(orbitAng) * 0.026 +
            (pt.restLocalX >= 0 ? gustPush : -gustPush);
          const ry =
            pt.restLocalY * cardH +
            Math.sin(orbitAng * 1.25) * 0.024 +
            (dismissing ? (dismissElapsed / DISMISS_DURATION) * 0.16 : 0);
          const rz = pt.restLocalZ + Math.sin(orbitAng * 0.8) * 0.022;

          p3.copy(cardStage.position)
            .addScaledVector(camRight, rx)
            .addScaledVector(camUp, ry)
            .addScaledVector(camForward, -rz);

          // Mid control points sweep gracefully upward across the card face
          p1.copy(p0)
            .lerp(p3, 0.34)
            .addScaledVector(camRight, pt.arcSide * 0.65)
            .addScaledVector(camUp, pt.arcLift * 0.95);
          p2.copy(p0)
            .lerp(p3, 0.74)
            .addScaledVector(camRight, -pt.arcSide * 0.38)
            .addScaledVector(camUp, pt.arcLift * 0.55)
            .addScaledVector(camForward, -0.09);

          if (clampedT < 1) {
            evalCubicBezier(tmpPos, p0, p1, p2, p3, eased);
          } else {
            tmpPos.copy(p3);
          }
          pt.mesh.position.copy(tmpPos);

          const fadeIn = THREE.MathUtils.smoothstep(clampedT, 0.0, 0.18);
          pt.mat.opacity = 0.92 * fadeIn * dismissScale;
          pt.mesh.scale.setScalar(pt.scale * (cardH / 0.62));
          pt.mesh.rotation.set(
            Math.sin(elapsed * 1.15 + pt.phase) * 0.45 + flipGust * 0.55,
            elapsed * 0.55 * Math.sign(pt.spinRate) + pt.phase,
            Math.cos(elapsed * 1.35 + pt.phase) * 0.42,
          );
        } else {
          // 6 transition swirl petals sweep diagonally across the developing card & dissolve into the night sky!
          const passX = ((i % 3) - 0.8) * cardW * 0.68 + cardW * 0.55;
          const passY = ((i % 2) * 0.9 - 0.35) * cardH * 0.72 + cardH * 0.28;
          p3.copy(cardStage.position)
            .addScaledVector(camRight, passX)
            .addScaledVector(camUp, passY)
            .addScaledVector(camForward, -0.06);

          p1.copy(p0)
            .lerp(cardStage.position, 0.42)
            .addScaledVector(camRight, pt.arcSide)
            .addScaledVector(camUp, pt.arcLift);
          p2.copy(cardStage.position)
            .addScaledVector(camRight, ((i % 3) - 1) * cardW * 0.32)
            .addScaledVector(camUp, ((i % 2) - 0.5) * cardH * 0.26)
            .addScaledVector(camForward, -0.11);

          evalCubicBezier(tmpPos, p0, p1, p2, p3, eased);
          pt.mesh.position.copy(tmpPos);

          const fadeIn = THREE.MathUtils.smoothstep(clampedT, 0.0, 0.14);
          const fadeOut = 1 - THREE.MathUtils.smoothstep(clampedT, 0.68, 1.0);
          pt.mat.opacity = 0.90 * fadeIn * fadeOut * dismissScale;
          pt.mesh.scale.setScalar(pt.scale * (cardH / 0.62) * (0.85 + 0.25 * Math.sin(clampedT * Math.PI)));
          pt.mesh.rotation.set(
            elapsed * pt.spinRate * 0.9 + pt.phase,
            elapsed * pt.spinRate * 1.15,
            Math.cos(elapsed * 2.1 + pt.phase) * 0.72,
          );
        }
      }

      // 7. World-space 2 feathered moonlight breeze-mist veils curving from bouquet -> across card
      const mistEnv =
        dismissing
          ? 0
          : Math.sin(Math.PI * THREE.MathUtils.clamp(openElapsed / 1.32, 0, 1)) *
            (1 - THREE.MathUtils.smoothstep(openElapsed, 1.02, 1.34));

      for (let m = 0; m < 2; m++) {
        mistUniforms[m].uTime.value = elapsed + m * 1.3;
        mistUniforms[m].uOpacity.value = mistEnv * (m === 0 ? 0.24 : 0.16);
        if (mistEnv <= 0.002) continue;

        const sign = m === 0 ? 1 : -1;
        tmpA.copy(flowerOriginWorld).addScaledVector(camUp, 0.03 * sign);
        tmpB
          .copy(flowerOriginWorld)
          .lerp(cardStage.position, 0.46)
          .addScaledVector(camRight, -0.08 * sign)
          .addScaledVector(camUp, 0.16 + 0.07 * sign);
        tmpC
          .copy(cardStage.position)
          .addScaledVector(camRight, 0.08 * sign)
          .addScaledVector(camUp, 0.04 * sign)
          .addScaledVector(camForward, -0.05);
        p3.copy(cardStage.position)
          .addScaledVector(camRight, cardW * (0.58 + m * 0.14))
          .addScaledVector(camUp, cardH * (0.34 - m * 0.26))
          .addScaledVector(camForward, -0.04);

        const arr = mistAttrs[m].array as Float32Array;
        for (let i = 0; i <= MIST_SEGS; i++) {
          const u = i / MIST_SEGS;
          evalCubicBezier(tmpPos, tmpA, tmpB, tmpC, p3, u);
          evalCubicBezier(tmpNext, tmpA, tmpB, tmpC, p3, Math.min(1, u + 0.03));
          tmpTan.subVectors(tmpNext, tmpPos);
          if (tmpTan.lengthSq() < 1e-6) tmpTan.copy(camRight);
          else tmpTan.normalize();
          tmpSide.crossVectors(tmpTan, camForward);
          if (tmpSide.lengthSq() < 1e-6) tmpSide.copy(camUp);
          else tmpSide.normalize();

          const halfW = (0.045 + Math.sin(u * Math.PI) * 0.11) * (lastCardH / 0.62);
          const off = i * 6;
          arr[off + 0] = tmpPos.x - tmpSide.x * halfW;
          arr[off + 1] = tmpPos.y - tmpSide.y * halfW;
          arr[off + 2] = tmpPos.z - tmpSide.z * halfW;
          arr[off + 3] = tmpPos.x + tmpSide.x * halfW;
          arr[off + 4] = tmpPos.y + tmpSide.y * halfW;
          arr[off + 5] = tmpPos.z + tmpSide.z * halfW;
        }
        mistAttrs[m].needsUpdate = true;
      }
    },

    dispose() {
      disposed = true;
      for (const pair of cardTexCache.values()) {
        pair.front.texture.dispose();
        pair.back.dispose();
      }
      cardTexCache.clear();
      for (const tex of petalTexCache.values()) {
        tex.dispose();
      }
      petalTexCache.clear();
      bodyGeo.dispose();
      rimMat.dispose();
      faceGeo.dispose();
      frontMat.dispose();
      backMat.dispose();
      hitMesh.geometry.dispose();
      (hitMesh.material as THREE.Material).dispose();
      eyeletRingFront.geometry.dispose();
      eyeletRingBack.geometry.dispose();
      brassMat.dispose();
      silkKnot.geometry.dispose();
      knotMat.dispose();
      ribbonMat.dispose();
      for (const g of ribbonGeos) g.dispose();
      petalGeo.dispose();
      for (const p of petals) p.mat.dispose();
      for (const g of mistGeos) g.dispose();
      for (const m of mistMats) m.dispose();
    },
  };
}
