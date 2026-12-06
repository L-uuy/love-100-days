import * as THREE from 'three';
import type { SceneStage } from '../types';

export interface CameraRig {
  startEntering(onArrived?: () => void): void;
  replayFromMeadow(onArrived?: () => void): void;
  focusAnchor(worldPos: THREE.Vector3, focusOffset: THREE.Vector3): void;
  resetToBouquet(): void;
  setStage(stage: SceneStage): void;
  getDoorOpenProgress(): number;
  getJourneyProgress(): number;
  update(dt: number, elapsed: number, butterflyWorldPos?: THREE.Vector3): void;
  dispose(): void;
}

const OUTSIDE_POSITION = new THREE.Vector3(-5.75, 2.08, 13.0);
const OUTSIDE_TARGET = new THREE.Vector3(-4.05, 1.62, 7.6);
const INSIDE_POSITION = new THREE.Vector3(0.0, 2.08, 3.04);
const BOUQUET_TARGET = new THREE.Vector3(0.0, 1.80, 0.04);
const FINALE_TARGET = new THREE.Vector3(0.0, 1.90, 0.0);
const DEFAULT_ORBIT = new THREE.Spherical().setFromVector3(INSIDE_POSITION.clone().sub(BOUQUET_TARGET));

// S-curve discovery spline: Meadow Entrance -> Flower Archway -> Lush Hydrangea Bend -> Sunlit Pavilion Reveal
const PATH_WAYPOINTS = [
  new THREE.Vector3(-5.75, 2.08, 13.0),
  new THREE.Vector3(-4.82, 1.98, 10.55),
  new THREE.Vector3(-4.42, 1.90, 8.45),
  new THREE.Vector3(-4.35, 1.76, 5.90),
  new THREE.Vector3(-2.90, 1.82, 3.98),
  new THREE.Vector3(-1.05, 1.96, 3.22),
  new THREE.Vector3(0.0, 2.08, 3.04),
];

const LOOK_WAYPOINTS = [
  new THREE.Vector3(-4.05, 1.62, 7.6),
  new THREE.Vector3(-4.42, 1.86, 8.2),
  new THREE.Vector3(-4.45, 1.68, 5.6),
  new THREE.Vector3(-3.15, 1.72, 3.85),
  new THREE.Vector3(-1.25, 1.82, 2.15),
  new THREE.Vector3(-0.18, 1.82, 0.45),
  new THREE.Vector3(0.0, 1.80, 0.04),
];

const { clamp, damp, smoothstep } = THREE.MathUtils;
const ENTER_DURATION = 5.6;
const MIN_ORBIT_RADIUS = 1.65;
const MAX_ORBIT_RADIUS = 3.55;

function easeInOutSineCubic(t: number): number {
  const s = 0.5 - 0.5 * Math.cos(Math.PI * t);
  const c = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
  return THREE.MathUtils.lerp(s, c, 0.35);
}

export function createCameraRig(
  camera: THREE.PerspectiveCamera,
  domElement: HTMLElement,
  onWheelEnter?: () => void,
): CameraRig {
  let stage: SceneStage = 'outside';
  let entryTime = 0;
  let journeyProgress = 0;
  let arrival: (() => void) | undefined;
  let finaleTheta = 0;

  const lookTarget = OUTSIDE_TARGET.clone();
  const goalPosition = OUTSIDE_POSITION.clone();
  const goalTarget = OUTSIDE_TARGET.clone();
  const entryPosition = OUTSIDE_POSITION.clone();
  const entryStartTarget = OUTSIDE_TARGET.clone();

  const basePath = new THREE.CatmullRomCurve3(PATH_WAYPOINTS, false, 'catmullrom', 0.48);
  const lookPath = new THREE.CatmullRomCurve3(LOOK_WAYPOINTS, false, 'catmullrom', 0.48);
  const dynamicStartOffset = new THREE.Vector3();
  const splinePoint = new THREE.Vector3();
  const splineLook = new THREE.Vector3();

  const insideFov = camera.fov;
  const anchor = BOUQUET_TARGET.clone();
  const focusPosition = INSIDE_POSITION.clone();
  const focusOrbit = new THREE.Spherical();
  const inspectOrbit = new THREE.Spherical();
  const screenRight = new THREE.Vector3();
  const bouquetLookBase = new THREE.Vector3();
  const parallax = new THREE.Vector2();
  const orbit = DEFAULT_ORBIT.clone();
  const currentOrbit = DEFAULT_ORBIT.clone();
  const finaleOrbit = new THREE.Spherical(3.22, 1.26, 0);
  const pointers = new Map<number, THREE.Vector2>();
  const previousTouchAction = domElement.style.touchAction;

  function updateFov(entryBlend: number): void {
    const horizontalHalfFov = THREE.MathUtils.degToRad(44);
    const fitFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(horizontalHalfFov) / Math.max(camera.aspect, 0.45)));
    const outsideFov = clamp(Math.max(insideFov + 4, fitFov), insideFov + 2, 66);
    const fov = THREE.MathUtils.lerp(outsideFov, insideFov, entryBlend);
    if (Math.abs(camera.fov - fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  updateFov(0);
  camera.position.copy(OUTSIDE_POSITION);
  camera.lookAt(lookTarget);
  domElement.style.touchAction = 'none';

  function clearPointers(): void {
    for (const id of pointers.keys()) {
      if (domElement.hasPointerCapture(id)) domElement.releasePointerCapture(id);
    }
    pointers.clear();
  }

  function zoom(factor: number): void {
    orbit.radius = clamp(orbit.radius * factor, MIN_ORBIT_RADIUS, MAX_ORBIT_RADIUS);
  }

  function onDown(event: PointerEvent): void {
    if (event.button !== 0 || (stage !== 'inside' && !(stage === 'outside' && event.pointerType === 'touch'))) return;
    if (pointers.size >= 2 || (pointers.size && event.pointerType !== 'touch')) return;
    pointers.set(event.pointerId, new THREE.Vector2(event.clientX, event.clientY));
    domElement.setPointerCapture(event.pointerId);
  }

  function onMove(event: PointerEvent): void {
    if (stage === 'outside') {
      const start=pointers.get(event.pointerId);
      if(start && Math.abs(start.y-event.clientY)>28){
        pointers.delete(event.pointerId);
        onWheelEnter?.();
        return;
      }
      const bounds = domElement.getBoundingClientRect();
      if (bounds.width && bounds.height) {
        parallax.set(
          clamp(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -1, 1),
          clamp(((event.clientY - bounds.top) / bounds.height) * 2 - 1, -1, 1),
        );
      }
      return;
    }

    const pointer = pointers.get(event.pointerId);
    if (stage !== 'inside' || !pointer) return;
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((point) => point !== pointer);
      if (other) {
        const before = pointer.distanceTo(other);
        const after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
        if (before > 0 && after > 0) zoom(before / after);
      }
    } else {
      orbit.theta -= (event.clientX - pointer.x) * 0.007;
      orbit.phi = clamp(orbit.phi - (event.clientY - pointer.y) * 0.006, 0.94, 1.66);
    }
    pointer.set(event.clientX, event.clientY);
  }

  function onEnd(event: PointerEvent): void {
    pointers.delete(event.pointerId);
    if (stage === 'outside' && event.pointerType === 'touch') parallax.set(0, 0);
  }

  function onLeave(): void {
    parallax.set(0, 0);
  }

  function onWheel(event: WheelEvent): void {
    if (stage === 'outside') {
      if (Math.abs(event.deltaY) > 6) {
        event.preventDefault();
        onWheelEnter?.();
      }
      return;
    }
    if (stage !== 'inside') return;
    event.preventDefault();
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? domElement.clientHeight : 1;
    zoom(Math.exp(clamp(event.deltaY * units * 0.0014, -1, 1)));
  }

  function startEntering(onArrived?: () => void): void {
    if (stage === 'entering') {
      if (onArrived) arrival = onArrived;
      return;
    }
    if (stage !== 'outside') return;
    entryPosition.copy(camera.position);
    dynamicStartOffset.subVectors(entryPosition, OUTSIDE_POSITION);
    entryStartTarget.copy(lookTarget);
    entryTime = 0;
    journeyProgress = 0;
    arrival = onArrived;
    stage = 'entering';
    orbit.copy(DEFAULT_ORBIT);
  }

  function replayFromMeadow(onArrived?: () => void): void {
    clearPointers();
    parallax.set(0, 0);
    camera.position.copy(OUTSIDE_POSITION);
    lookTarget.copy(OUTSIDE_TARGET);
    camera.lookAt(lookTarget);
    updateFov(0);
    stage = 'outside';
    journeyProgress = 0;
    startEntering(onArrived);
  }

  function setStage(next: SceneStage): void {
    if (stage === next) return;
    if (next === 'entering') {
      startEntering();
      return;
    }
    clearPointers();
    stage = next;
    if (next === 'inside') {
      currentOrbit.setFromVector3(goalPosition.copy(camera.position).sub(BOUQUET_TARGET));
    }
    arrival = undefined;
    journeyProgress = next === 'outside' ? 0 : 1;
    if (next === 'outside') {
      parallax.set(0, 0);
    }
    if (next === 'finale') finaleTheta = Math.atan2(camera.position.x, camera.position.z);
  }

  domElement.addEventListener('pointerdown', onDown);
  domElement.addEventListener('pointermove', onMove);
  domElement.addEventListener('pointerup', onEnd);
  domElement.addEventListener('pointercancel', onEnd);
  domElement.addEventListener('lostpointercapture', onEnd);
  domElement.addEventListener('pointerleave', onLeave);
  domElement.addEventListener('wheel', onWheel, { passive: false });

  return {
    startEntering,
    replayFromMeadow,
    setStage,
    focusAnchor(worldPos, focusOffset) {
      anchor.copy(worldPos);
      focusPosition.copy(worldPos).add(focusOffset);
      inspectOrbit.setFromVector3(goalPosition.copy(camera.position).sub(BOUQUET_TARGET));
      focusOrbit.setFromVector3(goalTarget.copy(focusPosition).sub(BOUQUET_TARGET));
      if (camera.aspect >= 1.05) {
        focusOrbit.radius = THREE.MathUtils.clamp(focusOrbit.radius, 2.26, 2.42);
      } else {
        focusOrbit.radius = THREE.MathUtils.clamp(focusOrbit.radius, 2.55, 2.74);
      }
      focusOrbit.phi = THREE.MathUtils.clamp(focusOrbit.phi, 1.18, 1.48);
      setStage('inspecting');
    },
    resetToBouquet() {
      orbit.copy(DEFAULT_ORBIT);
      setStage('inside');
    },
    getDoorOpenProgress: () => journeyProgress,
    getJourneyProgress: () => journeyProgress,
    update(dt, elapsed, butterflyWorldPos) {
      if (stage === 'entering') {
        entryTime = Math.min(entryTime + dt, ENTER_DURATION);
        const linearT = entryTime / ENTER_DURATION;
        const eased = easeInOutSineCubic(linearT);
        journeyProgress = eased;

        // Smooth camera flight along the S-curve garden path (blending out initial parallax cleanly)
        basePath.getPoint(eased, splinePoint);
        const startFade = 1 - smoothstep(linearT, 0, 0.25);
        splinePoint.addScaledVector(dynamicStartOffset, startFade);
        // Subtle gentle walking-breeze vertical cadence
        const stepBob = Math.sin(linearT * Math.PI * 6) * 0.024 * Math.sin(linearT * Math.PI);
        splinePoint.y += stepBob;
        camera.position.copy(splinePoint);

        updateFov(smoothstep(eased, 0.15, 0.92));

        // Sightline guidance: follow the curving path & butterfly first, then sweep naturally onto the revealed bouquet!
        lookPath.getPoint(eased, splineLook);
        if (butterflyWorldPos) {
          // Track butterfly strongly through the arch and bend, then hand focus seamlessly to the bouquet at reveal
          const trackWeight = 0.58 * Math.sin(clamp(linearT / 0.78, 0, 1) * Math.PI);
          splineLook.lerp(butterflyWorldPos, trackWeight);
        }
        const revealLock = smoothstep(eased, 0.66, 0.96);
        splineLook.lerp(BOUQUET_TARGET, revealLock);

        const initTargetFade = 1 - smoothstep(linearT, 0, 0.16);
        splineLook.lerp(entryStartTarget, initTargetFade);

        lookTarget.lerp(splineLook, damp(0, 1, 9.5, dt));
        camera.lookAt(lookTarget);

        if (linearT >= 1) {
          const onArrived = arrival;
          setStage('inside');
          onArrived?.();
        }
        return;
      }

      updateFov(stage === 'outside' ? 0 : 1);
      let damping = 5.5;
      switch (stage) {
        case 'outside':
          goalPosition.copy(OUTSIDE_POSITION);
          goalPosition.x += parallax.x * 0.42 + Math.sin(elapsed * 0.45) * 0.08;
          goalPosition.y -= parallax.y * 0.18 - Math.cos(elapsed * 0.6) * 0.04;
          goalTarget.copy(OUTSIDE_TARGET);
          if (butterflyWorldPos) {
            // Very gentle organic gaze pull toward the beckoning butterfly
            goalTarget.lerp(butterflyWorldPos, 0.14);
          }
          break;
        case 'inside': {
          const angle = orbit.theta - currentOrbit.theta;
          const blend = damp(0, 1, 10, dt);
          currentOrbit.theta += Math.atan2(Math.sin(angle), Math.cos(angle)) * blend;
          currentOrbit.phi = damp(currentOrbit.phi, orbit.phi, 10, dt);
          currentOrbit.radius = damp(currentOrbit.radius, orbit.radius, 10, dt);
          camera.position.setFromSpherical(currentOrbit).add(BOUQUET_TARGET);
          lookTarget.lerp(BOUQUET_TARGET, blend);
          camera.lookAt(lookTarget);
          return;
        }
        case 'inspecting': {
          const blend = damp(0, 1, 6.5, dt);
          const dTheta = Math.atan2(
            Math.sin(focusOrbit.theta - inspectOrbit.theta),
            Math.cos(focusOrbit.theta - inspectOrbit.theta),
          );
          const swinging = Math.abs(dTheta) > 0.55;
          const safeRadius = swinging ? Math.max(focusOrbit.radius, 2.55) : focusOrbit.radius;
          if (!swinging || inspectOrbit.radius >= 2.2) {
            inspectOrbit.theta += dTheta * blend;
            inspectOrbit.phi = damp(inspectOrbit.phi, focusOrbit.phi, 6.5, dt);
          }
          inspectOrbit.radius = damp(inspectOrbit.radius, safeRadius, 6.5, dt);
          camera.position.setFromSpherical(inspectOrbit).add(BOUQUET_TARGET);

          // Frame intact bouquet gracefully in lower-left (desktop) / lower half (mobile portrait)
          // leaving clean open moonlit twilight sky for the floating 3D keepsake photo card!
          bouquetLookBase.copy(BOUQUET_TARGET).lerp(anchor, camera.aspect >= 1.05 ? 0.30 : 0.24);
          goalTarget.copy(bouquetLookBase);
          const actualDist = inspectOrbit.radius;
          if (camera.aspect >= 1.05) {
            screenRight.subVectors(bouquetLookBase, camera.position).cross(camera.up);
            if (screenRight.lengthSq() > 1e-6) screenRight.normalize();
            else screenRight.set(1, 0, 0);
            goalTarget.addScaledVector(screenRight, 0.27 * actualDist);
            goalTarget.y += 0.055 * actualDist;
          } else {
            goalTarget.y += 0.23 * actualDist;
          }
          lookTarget.lerp(goalTarget, blend);
          camera.lookAt(lookTarget);
          return;
        }
        case 'finale':
          finaleTheta += dt * 0.14;
          finaleOrbit.theta = finaleTheta;
          goalPosition.setFromSpherical(finaleOrbit).add(FINALE_TARGET);
          goalTarget.copy(FINALE_TARGET);
          damping = 3.5;
          break;
      }

      const blend = damp(0, 1, damping, dt);
      camera.position.lerp(goalPosition, blend);
      lookTarget.lerp(goalTarget, blend);
      camera.lookAt(lookTarget);
    },
    dispose() {
      arrival = undefined;
      clearPointers();
      domElement.removeEventListener('pointerdown', onDown);
      domElement.removeEventListener('pointermove', onMove);
      domElement.removeEventListener('pointerup', onEnd);
      domElement.removeEventListener('pointercancel', onEnd);
      domElement.removeEventListener('lostpointercapture', onEnd);
      domElement.removeEventListener('pointerleave', onLeave);
      domElement.removeEventListener('wheel', onWheel);
      domElement.style.touchAction = previousTouchAction;
    },
  };
}
