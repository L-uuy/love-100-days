import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { twilightEnvironment } from './nightSanctuary';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { buildMonetGarden } from './buildMonetGarden';
import { buildGuidingButterfly } from './buildButterfly';
import { buildMemoryKeepsake } from './buildMemoryKeepsake';
import { buildBlenderBouquet } from './loadBlenderBouquet';
import { buildParticles } from './buildParticles';
import { createCameraRig } from '../engine/cameraRig';
import { createInteractionController } from '../engine/interaction';
import { createConservatoryAudio } from '../engine/audio';
import { COUPLE_CONFIG, MEMORIES, MEMORY_MAP } from '../data/memories';
import type { BouquetStatus, FlowerId, InteractiveId, SceneStage } from '../types';

export interface ConservatoryController {
  enterConservatory: () => void;
  replayJourney: () => void;
  retryBouquet: () => void;
  focusFlower: (id: FlowerId) => void;
  resetView: () => void;
  enterFinaleView: () => void;
  flipKeepsake: () => void;
}

interface ConservatoryCanvasProps {
  stage: SceneStage;
  selectedFlower: FlowerId | null;
  litFlowers: Set<FlowerId>;
  muted: boolean;
  controllerRef: React.MutableRefObject<ConservatoryController | null>;
  onStageChange: (stage: SceneStage) => void;
  onRevealArrived: () => void;
  onHoverChange: (id: InteractiveId | null) => void;
  onSelectInteractive: (id: InteractiveId) => void;
  onLoadProgress?: (progress: number, ready: boolean) => void;
  onEntranceError: () => void;
  onBouquetStatus: (status: BouquetStatus) => void;
  onKeepsakeFlipChange?: (flipped: boolean) => void;
}

export const ConservatoryCanvas: React.FC<ConservatoryCanvasProps> = ({
  stage,
  selectedFlower,
  litFlowers,
  muted,
  controllerRef,
  onStageChange,
  onRevealArrived,
  onHoverChange,
  onSelectInteractive,
  onLoadProgress,
  onEntranceError,
  onBouquetStatus,
  onKeepsakeFlipChange,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);

  const stageRef = useRef<SceneStage>(stage);
  const selectedRef = useRef<FlowerId | null>(selectedFlower);
  const litRef = useRef<Set<FlowerId>>(litFlowers);
  const hoveredRef = useRef<InteractiveId | null>(null);
  const callbacksRef = useRef({
    onStageChange,
    onRevealArrived,
    onHoverChange,
    onSelectInteractive,
    onLoadProgress,
    onEntranceError,
    onBouquetStatus,
    onKeepsakeFlipChange,
  });

  stageRef.current = stage;
  selectedRef.current = selectedFlower;
  litRef.current = litFlowers;
  callbacksRef.current = {
    onStageChange,
    onRevealArrived,
    onHoverChange,
    onSelectInteractive,
    onLoadProgress,
    onEntranceError,
    onBouquetStatus,
    onKeepsakeFlipChange,
  };

  const audioRef = useRef<ReturnType<typeof createConservatoryAudio> | null>(null);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const width = host.clientWidth || window.innerWidth;
    const height = host.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const fogMorning = new THREE.Color(0x1d3b5c);
    const fogTwilight = new THREE.Color(0x17314f);
    const fogNight = new THREE.Color(0x122640);
    const fog = new THREE.FogExp2(fogMorning.clone(), 0.020);
    scene.fog = fog;
    scene.background = fogMorning.clone();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 120);

    // Phones use the antialiased drawing buffer directly, including in landscape.
    const isCompact = width < 768 || (Math.min(width, height) < 768 && matchMedia('(pointer: coarse)').matches);
    const useComposer = !isCompact;
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    const maxDpr = 1.75;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isCompact ? 1.02 : 0.97;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = isCompact ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    // Static moonlight shadows: bake once as each GLB finishes loading instead of re-drawing 1M+ tris every frame!
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;

    const lifetime = new AbortController();
    const envRenderTarget = twilightEnvironment(renderer);
    scene.environment = envRenderTarget.texture;
    scene.environmentIntensity = .78;
    host.appendChild(renderer.domElement);

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let grade: ShaderPass | null = null;
    let outputPass: OutputPass | null = null;
    let composerTarget: THREE.WebGLRenderTarget | null = null;

    if (useComposer) {
      composerTarget = new THREE.WebGLRenderTarget(width, height, {
        type: THREE.HalfFloatType,
        samples: 4,
      });
      composer = new EffectComposer(renderer, composerTarget);
      composer.addPass(new RenderPass(scene, camera));
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, Math.floor(width / 2)), Math.max(1, Math.floor(height / 2))),
        0.19,
        0.42,
        0.88,
      );
      outputPass = new OutputPass();
      composer.addPass(bloomPass);
      // Subtle cool twilight edge vignette ONLY (zero radial pixel blur so the 3D keepsake card stays razor-sharp!)
      grade = new ShaderPass({
        uniforms: { tDiffuse: { value: null } },
        vertexShader: 'varying vec2 uv0; void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `uniform sampler2D tDiffuse; varying vec2 uv0;
        void main(){
          vec2 v = uv0 - 0.5;
          float edge = smoothstep(0.36, 0.74, length(v));
          vec3 c = texture2D(tDiffuse, uv0).rgb;
          gl_FragColor = vec4(c * mix(vec3(1.0), vec3(0.92, 0.95, 0.99), edge), 1.0);
        }`,
      });
      composer.addPass(grade);
      composer.addPass(outputPass);
    }

    const requestShadowBake = () => {
      if (!lifetime.signal.aborted) {
        renderer.shadowMap.needsUpdate = true;
      }
    };

    // On phones only the arch/path and flower beds block entry.
    const entranceWeights = isCompact
      ? { sanctuary: 214856, flora: 265532, trees: 0 }
      : { sanctuary: 1224380, flora: 519168, trees: 387120 };
    const assetState = { sanctuary: 0, flora: 0, trees: 0 };
    const entranceTotal = entranceWeights.sanctuary + entranceWeights.flora + entranceWeights.trees;
    let lastReportedPct = -1;
    let reportedReady = false;
    let entranceAttached = false;
    let bouquetLoaded = false;
    let memoriesPreloaded = false;
    const preloadMemories = () => {
      if (!reportedReady || !bouquetLoaded || memoriesPreloaded || lifetime.signal.aborted) return;
      memoriesPreloaded = true;
      keepsake.preloadMemories(MEMORIES, COUPLE_CONFIG.finalePhoto);
    };
    const reportAsset = (key: keyof typeof assetState, ratio: number) => {
      if (lifetime.signal.aborted || reportedReady) return;
      assetState[key] = Math.max(assetState[key], Math.min(1, ratio));
      const weighted =
        (assetState.sanctuary * entranceWeights.sanctuary +
          assetState.flora * entranceWeights.flora +
          assetState.trees * entranceWeights.trees) /
        entranceTotal;
      const pct = Math.round(weighted * 95);
      entranceAttached =
        assetState.sanctuary >= 1 &&
        assetState.flora >= 1 &&
        (isCompact || assetState.trees >= 1);
      if (pct !== lastReportedPct) {
        lastReportedPct = pct;
        callbacksRef.current.onLoadProgress?.(pct / 100, false);
      }
    };

    // === Monet Secret Garden + Luminous Guiding Petal Flock + Hero Blender Bouquet + Particles ===
    let bouquetPrewarmFrames = 0;
    const garden = buildMonetGarden(lifetime.signal, fog.color, isCompact, requestShadowBake, reportAsset, key => {
      if (entranceWeights[key] > 0) callbacksRef.current.onEntranceError();
    });
    const butterfly = buildGuidingButterfly();
    const keepsake = buildMemoryKeepsake(renderer.capabilities.getMaxAnisotropy());
    scene.add(keepsake.root);
    void document.fonts?.ready.then(() => {
      if (!lifetime.signal.aborted) keepsake.refreshFonts();
    });
    const bouquetUrl = isCompact ? './models/bouquet.mobile.glb' : './models/bouquet.opt.glb';
    const bouquet = buildBlenderBouquet(
      bouquetUrl,
      lifetime.signal,
      status => {
        if (lifetime.signal.aborted) return;
        callbacksRef.current.onBouquetStatus(status);
        if (status !== 'ready') return;
        bouquetLoaded = true;
        preloadMemories();
        // Pre-warm shaders & upload VBO/IBO buffers silently (bouquet.castShadow is false so ZERO shadow re-bake needed!)
        bouquetPrewarmFrames = 1;
      },
      isCompact,
    );
    bouquet.root.position.set(0, 0.95, 0);
    bouquet.root.traverse((object) => {
      if (object instanceof THREE.Mesh && !object.userData.isHitPad) {
        object.castShadow = false;
        object.receiveShadow = true;
      }
    });
    const particles = buildParticles(isCompact);
    scene.add(garden.root, butterfly.root, bouquet.root, particles.root);

    const audio = createConservatoryAudio();
    audioRef.current = audio;
    audio.setMuted(muted);

    const focusVec = new THREE.Vector3();
    const butterflyVec = new THREE.Vector3();

    let cameraRig: ReturnType<typeof createCameraRig>;

    const doEnterConservatory = () => {
      if (!reportedReady || stageRef.current !== 'outside') return;
      audio.unlock();
      audio.playDoorEnter();
      callbacksRef.current.onStageChange('entering');
      cameraRig.startEntering(() => {
        keepsake.dismiss();
        callbacksRef.current.onStageChange('inside');
        callbacksRef.current.onRevealArrived();
      });
    };

    const doReplayJourney = () => {
      audio.unlock();
      audio.playDoorEnter();
      keepsake.dismiss();
      callbacksRef.current.onKeepsakeFlipChange?.(false);
      callbacksRef.current.onStageChange('entering');
      cameraRig.replayFromMeadow(() => {
        callbacksRef.current.onStageChange('inside');
        callbacksRef.current.onRevealArrived();
      });
    };

    cameraRig = createCameraRig(camera, renderer.domElement, doEnterConservatory);

    const syncAnchorStates = () => {
      const hovered = hoveredRef.current;
      const selected = selectedRef.current;
      const lit = litRef.current;

      const entranceHover = hovered === 'door' || hovered === 'butterfly';
      garden.setDoorHover(entranceHover);
      butterfly.setHovered(entranceHover);

      for (const [id, anchor] of bouquet.anchors.entries()) {
        const isLit = id === 'ribbon' ? lit.size >= 7 : lit.has(id);
        anchor.setVisualState(hovered === id, isLit, selected === id);
      }

      // Guide the butterfly gently toward whichever flower is currently inspected or hovered!
      if (selected && bouquet.anchors.has(selected)) {
        const pos = bouquet.anchors.get(selected)!.getWorldPosition(focusVec);
        butterfly.setFlowerTarget(pos);
      } else if (
        hovered &&
        hovered !== 'door' &&
        hovered !== 'butterfly' &&
        hovered !== 'watering-can' &&
        hovered !== 'music-box' &&
        hovered !== 'keepsake-card' &&
        bouquet.anchors.has(hovered)
      ) {
        const pos = bouquet.anchors.get(hovered)!.getWorldPosition(focusVec);
        butterfly.setFlowerTarget(pos);
      } else {
        butterfly.setFlowerTarget(null);
      }
    };
    let lastSyncedHover: InteractiveId | null = null;
    let lastSyncedSelected: FlowerId | null = null;
    let lastSyncedLitCount = -1;
    const syncAnchorStatesIfChanged = () => {
      if (lastSyncedHover === hoveredRef.current && lastSyncedSelected === selectedRef.current && lastSyncedLitCount === litRef.current.size) return;
      lastSyncedHover = hoveredRef.current;
      lastSyncedSelected = selectedRef.current;
      lastSyncedLitCount = litRef.current.size;
      syncAnchorStates();
    };

    const doFocusFlower = (id: FlowerId) => {
      audio.unlock();
      const anchor = bouquet.anchors.get(id);
      if (!anchor) return;
      const pos = anchor.getWorldPosition(focusVec);
      const mem = MEMORY_MAP[id];
      if (mem) keepsake.openMemory(mem, pos);
      callbacksRef.current.onKeepsakeFlipChange?.(false);
      cameraRig.focusAnchor(pos, anchor.focusOffset);
      particles.burstAt(pos, anchor.accentHex);
      audio.playFlowerBloom(mem ? mem.noteIndex : 0);
    };

    const doResetView = () => {
      keepsake.dismiss();
      callbacksRef.current.onKeepsakeFlipChange?.(false);
      cameraRig.resetToBouquet();
    };

    const doEnterFinale = () => {
      keepsake.dismiss();
      callbacksRef.current.onKeepsakeFlipChange?.(false);
      audio.unlock();
      audio.playFinaleChord();
      cameraRig.setStage('finale');
      const ribbonAnchor = bouquet.anchors.get('ribbon');
      if (ribbonAnchor) {
        const pos = ribbonAnchor.getWorldPosition(focusVec);
        particles.burstAt(pos, 0x9cf0cf);
      }
    };

    controllerRef.current = {
      enterConservatory: doEnterConservatory,
      replayJourney: doReplayJourney,
      retryBouquet: () => bouquet.startLoading?.(),
      focusFlower: doFocusFlower,
      resetView: doResetView,
      enterFinaleView: doEnterFinale,
      flipKeepsake: () => {
        audio.unlock();
        const flipped = keepsake.toggleFlip();
        audio.playCardFlip();
        callbacksRef.current.onKeepsakeFlipChange?.(flipped);
      },
    };

    const interaction = createInteractionController({
      camera,
      domElement: renderer.domElement,
      getStage: () => stageRef.current,
      getDoorMeshes: () => [butterfly.hitMesh, ...garden.doorHitMeshes],
      getBouquetMeshes: () => bouquet.hitMeshes,
      getPropMeshes: () => garden.propHitMeshes,
      getKeepsakeMeshes: () => keepsake.root.visible ? keepsake.hitMeshes : [],
      onPointerNdc: (x, y) => keepsake.setCardHover(true, x, y),
      onHoverChange: (id) => {
        keepsake.setCardHover(id === 'keepsake-card');
        hoveredRef.current = id;
        syncAnchorStatesIfChanged();
        callbacksRef.current.onHoverChange(id);
        if (
          id &&
          id !== 'door' &&
          id !== 'butterfly' &&
          id !== 'ribbon' &&
          id !== 'watering-can' &&
          id !== 'music-box'
        ) {
          const mem = MEMORY_MAP[id];
          if (mem) audio.playFlowerHover(mem.noteIndex);
        }
      },
      onSelect: (id) => {
        audio.unlock();
        if (id === 'keepsake-card') {
          const flipped = keepsake.toggleFlip();
          audio.playCardFlip();
          callbacksRef.current.onKeepsakeFlipChange?.(flipped);
          return;
        }
        if (id === 'door' || id === 'butterfly') {
          doEnterConservatory();
          return;
        }
        if (id === 'watering-can' || id === 'music-box') {
          const position = garden.triggerProp(id);
          particles.burstAt(position, id === 'watering-can' ? 0xc0ead4 : 0xffe5ad);
          if (id === 'watering-can') audio.playFlowerBloom(MEMORY_MAP['mint-tulip'].noteIndex);
          else audio.playFinaleChord();
          callbacksRef.current.onSelectInteractive(id);
          return;
        }
        callbacksRef.current.onSelectInteractive(id);
      },
    });

    const handleResize = () => {
      const w = host.clientWidth || window.innerWidth;
      const h = host.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      const pixelRatio = Math.min(window.devicePixelRatio || 1, maxDpr);
      const ratioChanged = renderer.getPixelRatio() !== pixelRatio;
      if (ratioChanged) renderer.setPixelRatio(pixelRatio);
      renderer.setSize(w, h);
      if (composer && bloomPass) {
        composer.setSize(w, h);
        if (ratioChanged) composer.setPixelRatio(pixelRatio);
        bloomPass.resolution.set(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
      }
    };
    window.addEventListener('resize', handleResize);

    // === Main 60fps Loop ===
    const clock = new THREE.Clock();
    let rafId = 0;
    let smoothLitRatio = 0;

    let lastFrameTime = -Infinity;
    const animate = (now = performance.now()) => {
      rafId = requestAnimationFrame(animate);
      if (!entranceAttached) return;
      const isFinale = stageRef.current === 'finale';
      // The letter scrolls in the DOM. Its slowly orbiting backdrop only
      // needs occasional frames while the user is reading on a phone.
      if (isCompact && isFinale && now - lastFrameTime < 1000 / 15) return;
      lastFrameTime = now;
      const frameSeconds = clock.getDelta();
      const dt = Math.min(frameSeconds, isFinale ? 0.1 : 0.05);
      const elapsed = clock.elapsedTime;

      const targetLitRatio = Math.min(1, litRef.current.size / 7);
      smoothLitRatio += (targetLitRatio - smoothLitRatio) * Math.min(1, dt * 2.2);

      // Atmospheric perspective haze matching the Monet sky dome across morning -> twilight -> night
      if (smoothLitRatio < 0.5) {
        fog.color.lerpColors(fogMorning, fogTwilight, smoothLitRatio * 2);
      } else {
        fog.color.lerpColors(fogTwilight, fogNight, (smoothLitRatio - 0.5) * 2);
      }
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(fog.color);
      }
      fog.density = THREE.MathUtils.lerp(0.020, 0.025, smoothLitRatio);

      if (bloomPass) {
        const bloomTarget = THREE.MathUtils.lerp(0.11, 0.20, isFinale ? 1 : smoothLitRatio);
        bloomPass.strength = THREE.MathUtils.damp(bloomPass.strength, bloomTarget, 3, dt);
      }

      // Update butterfly first so cameraRig can softly track its live world position!
      const jProgress = cameraRig.getJourneyProgress();
      if (bouquetPrewarmFrames > 0) {
        bouquetPrewarmFrames--;
        bouquet.root.visible = true;
        bouquet.root.scale.setScalar(0.0001);
      } else {
        if (bouquet.root.scale.x !== 1) bouquet.root.scale.setScalar(1);
        bouquet.root.visible = stageRef.current !== 'outside' && (stageRef.current !== 'entering' || jProgress > 0.42);
      }
      butterfly.update(elapsed, dt, stageRef.current, jProgress, smoothLitRatio);
      butterfly.getWorldPosition(butterflyVec);

      // Follow the journey timeline even when a phone renders below 20 fps.
      // Limit the jump after a suspended tab without slowing ordinary walking.
      const cameraStep = stageRef.current === 'entering' ? Math.min(frameSeconds, 0.25) : dt;
      cameraRig.update(cameraStep, elapsed, butterflyVec);
      keepsake.update(elapsed, dt, camera);
      garden.setDoorOpen(jProgress);
      garden.updateLighting(smoothLitRatio, elapsed, dt, isFinale);
      syncAnchorStatesIfChanged();
      bouquet.update(elapsed, dt, smoothLitRatio);
      particles.update(elapsed, dt, smoothLitRatio, isFinale);

      if (composer) composer.render();
      else renderer.render(scene, camera);
      if (entranceAttached && !reportedReady) {
        reportedReady = true;
        callbacksRef.current.onLoadProgress?.(1, true);
        if (isCompact) {
          bouquet.startLoading?.();
          garden.loadPavilion();
        }
        preloadMemories();
      }
    };
    animate();

    return () => {
      lifetime.abort();
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      interaction.dispose();
      cameraRig.dispose();
      audio.dispose();
      keepsake.dispose();
      controllerRef.current = null;
      const disposedGeos = new Set<THREE.BufferGeometry>();
      const disposedMats = new Set<THREE.Material>();
      const disposedTex = new Set<THREE.Texture>();
      scene.traverse((obj) => {
        if(obj instanceof THREE.InstancedMesh) obj.dispose();
        if (obj instanceof THREE.DirectionalLight || obj instanceof THREE.PointLight || obj instanceof THREE.SpotLight) {
          obj.shadow.dispose();
        }
        if ('geometry' in obj && obj.geometry instanceof THREE.BufferGeometry && !disposedGeos.has(obj.geometry)) {
          disposedGeos.add(obj.geometry);
          obj.geometry.dispose();
        }
        if ('material' in obj && obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (mat instanceof THREE.Material && !disposedMats.has(mat)) {
              disposedMats.add(mat);
              for (const val of Object.values(mat)) {
                if (val instanceof THREE.Texture && !disposedTex.has(val)) {
                  disposedTex.add(val);
                  val.dispose();
                }
              }
              mat.dispose();
            }
          }
        }
      });
      scene.environment = null;
      envRenderTarget.dispose();
      grade?.dispose();
      bloomPass?.dispose();
      outputPass?.dispose();
      composer?.dispose();
      composerTarget?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <div className="canvas-host" ref={hostRef} />;
};
