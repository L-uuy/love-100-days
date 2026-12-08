import type * as THREE from 'three';
import { Raycaster, Vector2 } from 'three';
import type { InteractiveId, SceneStage } from '../types';

export interface InteractionOptions {
  camera: THREE.PerspectiveCamera;
  domElement: HTMLElement;
  getStage: () => SceneStage;
  getDoorMeshes: () => THREE.Object3D[];
  getBouquetMeshes: () => THREE.Object3D[];
  getPropMeshes: () => THREE.Object3D[];
  getKeepsakeMeshes?: () => THREE.Object3D[];
  onPointerNdc?: (x: number, y: number) => void;
  onHoverChange: (id: InteractiveId | null) => void;
  onSelect: (id: InteractiveId) => void;
}

interface Press {
  x: number;
  y: number;
  travel: number;
  started: number;
  stage: SceneStage;
  cancelled: boolean;
}

const TAP_TRAVEL = 10;
const TAP_DURATION = 480;

export function createInteractionController(options: InteractionOptions): { dispose(): void } {
  const { camera, domElement, getStage, getDoorMeshes, getBouquetMeshes, getPropMeshes, onHoverChange, onSelect } =
    options;
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const presses = new Map<number, Press>();
  const previousCursor = domElement.style.cursor;
  let hovered: InteractiveId | null = null;
  let lastHoverPick = -Infinity;

  function isBouquetStage(stage: SceneStage): boolean {
    return stage === 'inside' || stage === 'inspecting' || stage === 'finale';
  }

  function pick(event: PointerEvent, stage: SceneStage): InteractiveId | null {
    if (stage !== 'outside' && !isBouquetStage(stage)) return null;
    const bounds = domElement.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return null;
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    pointer.set(x * 2 - 1, 1 - y * 2);
    camera.updateWorldMatrix(true, false);
    raycaster.setFromCamera(pointer, camera);

    if (stage === 'inspecting' && options.getKeepsakeMeshes) {
      const keepsakeMeshes = options.getKeepsakeMeshes();
      for (const mesh of keepsakeMeshes) mesh.updateWorldMatrix(true, true);
      const cardHit = raycaster.intersectObjects(keepsakeMeshes, true)[0];
      if (cardHit) return 'keepsake-card';
    }

    const roots = stage === 'outside' ? getDoorMeshes() : [...getBouquetMeshes(), ...getPropMeshes()];
    for (const root of roots) root.updateWorldMatrix(true, true);
    const hits = raycaster.intersectObjects(roots, true);

    if (stage === 'outside') {
      for (const hit of hits) {
        for (let object: THREE.Object3D | null = hit.object; object; object = object.parent) {
          const found = object.userData.interactiveId as InteractiveId | undefined;
          if (found === 'butterfly' || found === 'door') return found;
        }
      }
      return null;
    }

    let fallbackPad: InteractiveId | null = null;
    for (const hit of hits) {
      let id: InteractiveId | undefined;
      for (let object: THREE.Object3D | null = hit.object; object; object = object.parent) {
        const found = object.userData.interactiveId as InteractiveId | undefined;
        if (found && found !== 'door' && found !== 'butterfly') {
          id = found;
          break;
        }
      }
      if (!id) continue;
      if (!hit.object.userData.isHitPad) return id;
      if (!fallbackPad) fallbackPad = id;
    }
    return fallbackPad;
  }

  function showHover(id: InteractiveId | null, dragging = false): void {
    domElement.style.cursor = dragging ? 'grabbing' : id ? 'pointer' : isBouquetStage(getStage()) ? 'grab' : '';
    if (hovered === id) return;
    hovered = id;
    onHoverChange(id);
  }

  function trackTravel(press: Press, event: PointerEvent): void {
    for (const sample of [...(event.getCoalescedEvents?.() ?? []), event]) {
      press.travel += Math.hypot(sample.clientX - press.x, sample.clientY - press.y);
      press.x = sample.clientX;
      press.y = sample.clientY;
    }
  }

  function onDown(event: PointerEvent): void {
    if (event.button !== 0) return;
    presses.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
      travel: 0,
      started: event.timeStamp,
      stage: getStage(),
      cancelled: false,
    });
    if (presses.size > 1) {
      for (const press of presses.values()) press.cancelled = true;
      showHover(null, getStage() === 'inside');
    }
  }

  function onMove(event: PointerEvent): void {
    const stage = getStage();
    const press = presses.get(event.pointerId);
    if (press) trackTravel(press, event);
    if (press && (press.cancelled || press.travel >= TAP_TRAVEL)) {
      showHover(null, stage === 'inside');
    } else if (event.pointerType !== 'touch') {
      const now = performance.now();
      if (now - lastHoverPick >= 32) {
        lastHoverPick = now;
        const picked = pick(event, stage);
        if (picked === 'keepsake-card') options.onPointerNdc?.(pointer.x, pointer.y);
        showHover(picked);
      }
    }
  }

  function onUp(event: PointerEvent): void {
    const press = presses.get(event.pointerId);
    presses.delete(event.pointerId);
    if (!press) return;
    trackTravel(press, event);
    const stage = getStage();
    const clicked =
      !press.cancelled &&
      press.stage === stage &&
      press.travel < TAP_TRAVEL &&
      event.timeStamp - press.started < TAP_DURATION;
    const id = clicked || event.pointerType !== 'touch' ? pick(event, stage) : null;
    if (clicked && id) onSelect(id);
    showHover(event.pointerType !== 'touch' && getStage() === stage ? id : null);
  }

  function onCancel(event: PointerEvent): void {
    presses.delete(event.pointerId);
    showHover(null);
  }

  function onLostCapture(event: PointerEvent): void {
    if (presses.has(event.pointerId)) onCancel(event);
  }

  domElement.addEventListener('pointerdown', onDown);
  domElement.addEventListener('pointermove', onMove);
  domElement.addEventListener('pointerup', onUp);
  domElement.addEventListener('pointercancel', onCancel);
  domElement.addEventListener('pointerleave', onCancel);
  domElement.addEventListener('lostpointercapture', onLostCapture);

  return {
    dispose() {
      domElement.removeEventListener('pointerdown', onDown);
      domElement.removeEventListener('pointermove', onMove);
      domElement.removeEventListener('pointerup', onUp);
      domElement.removeEventListener('pointercancel', onCancel);
      domElement.removeEventListener('pointerleave', onCancel);
      domElement.removeEventListener('lostpointercapture', onLostCapture);
      presses.clear();
      domElement.style.cursor = previousCursor;
      if (hovered !== null) {
        hovered = null;
        onHoverChange(null);
      }
    },
  };
}
