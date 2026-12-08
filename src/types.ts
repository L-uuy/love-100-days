import type * as THREE from 'three';

export type FlowerId =
  | 'blue-lily'
  | 'sky-star'
  | 'mint-tulip'
  | 'mint-scabiosa'
  | 'ice-rose'
  | 'delphinium'
  | 'green-stock';

export type PropId = 'watering-can' | 'music-box';

export type InteractiveId = FlowerId | 'ribbon' | 'door' | 'butterfly' | 'keepsake-card' | PropId;

export type SceneStage = 'outside' | 'entering' | 'inside' | 'inspecting' | 'finale';
export type BouquetStatus = 'loading' | 'ready' | 'error';

export interface MemoryItem {
  id: FlowerId;
  dayLabel: string;
  flowerName: string;
  latinSubtitle: string;
  accentColor: string;
  glowColor: string;
  title: string;
  subtitle: string;
  story: string;
  whisper: string;
  photo?: string;
  /** Normalized [x, y] focal point (0..1) so landscape/portrait photos frame subjects cleanly */
  photoFocus?: [number, number];
  /** Optional paired second photo rendered as a staggered dual-polaroid diptych on the 3D card */
  secondaryPhoto?: string;
  secondaryPhotoFocus?: [number, number];
  secondaryPhotoLabel?: string;
  photoCaption: string;
  /** Audio pitch index (0..6) in the conservatory pentatonic chime scale */
  noteIndex: number;
}

export interface CoupleConfig {
  anniversaryDay: number;
  startDate: string;
  herName: string;
  myName: string;
  conservatoryTitle: string;
  outsidePrompt: string;
  revealWhisper: string;
  finaleQuote: string;
  finaleLetterTitle: string;
  finaleLetterParagraphs: string[];
  finaleSignature: string;
  finalePhoto?: string;
}

export interface FlowerAnchor {
  id: FlowerId | 'ribbon';
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  /** World-space position of the blossom center */
  getWorldPosition: (target: THREE.Vector3) => THREE.Vector3;
  /** Preferred camera direction offset when focusing on this flower */
  focusOffset: THREE.Vector3;
  accentHex: number;
  setVisualState: (hovered: boolean, lit: boolean, selected: boolean) => void;
}

export interface BouquetHandle {
  root: THREE.Group;
  anchors: Map<FlowerId | 'ribbon', FlowerAnchor>;
  hitMeshes: THREE.Object3D[];
  startLoading?: () => void;
  update: (elapsed: number, dt: number, litRatio: number) => void;
}

export interface ConservatoryHandle {
  root: THREE.Group;
  doorHitMeshes: THREE.Object3D[];
  propHitMeshes: THREE.Object3D[];
  setDoorOpen: (progress: number) => void;
  setDoorHover: (hovered: boolean) => void;
  triggerProp: (prop: PropId) => THREE.Vector3;
  updateLighting: (litRatio: number, elapsed: number, dt: number, isFinale: boolean) => void;
}

export interface ParticlesHandle {
  root: THREE.Group;
  burstAt: (worldPos: THREE.Vector3, colorHex: number) => void;
  update: (elapsed: number, dt: number, litRatio: number, isFinale: boolean) => void;
}
