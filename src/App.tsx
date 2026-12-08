import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConservatoryCanvas, type ConservatoryController } from './scene/ConservatoryCanvas';
import { FinaleLetter } from './components/FinaleLetter';
import { COUPLE_CONFIG, MEMORIES, MEMORY_MAP } from './data/memories';
import type { BouquetStatus, FlowerId, InteractiveId, SceneStage } from './types';

export const App: React.FC = () => {
  const [stage, setStage] = useState<SceneStage>('outside');
  const [selectedFlower, setSelectedFlower] = useState<FlowerId | null>(null);
  const [hoveredId, setHoveredId] = useState<InteractiveId | null>(null);
  const [litFlowers, setLitFlowers] = useState<Set<FlowerId>>(() => new Set());
  const [finaleOpen, setFinaleOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [propToast, setPropToast] = useState<string | null>(null);
  const [revealBanner, setRevealBanner] = useState(false);
  const [loadProgress, setLoadProgress] = useState(0);
  const [sceneReady, setSceneReady] = useState(false);
  const [entranceFailed, setEntranceFailed] = useState(false);
  const [bouquetStatus, setBouquetStatus] = useState<BouquetStatus>('loading');
  const [keepsakeFlipped, setKeepsakeFlipped] = useState(false);

  const handleLoadProgress = useCallback((progress: number, ready: boolean) => {
    setLoadProgress(progress);
    if (ready) setSceneReady(true);
  }, []);

  const controllerRef = useRef<ConservatoryController | null>(null);
  const stageRef = useRef<SceneStage>(stage);
  const toastTimerRef = useRef<number | null>(null);
  const revealTimerRef = useRef<number | null>(null);
  stageRef.current = stage;

  const allLit = litFlowers.size >= MEMORIES.length;
  const canInspectBouquet = stage === 'inside' || stage === 'inspecting';

  const showToast = useCallback((text: string) => {
    setPropToast(text);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setPropToast(null), 2600);
  }, []);

  const handleRevealArrived = useCallback(() => {
    setRevealBanner(true);
    if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current);
    revealTimerRef.current = window.setTimeout(() => setRevealBanner(false), 4200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (revealTimerRef.current) window.clearTimeout(revealTimerRef.current);
    };
  }, []);

  const openFlower = useCallback((id: FlowerId) => {
    const cur = stageRef.current;
    if (cur !== 'inside' && cur !== 'inspecting') return;
    setRevealBanner(false);
    setSelectedFlower(id);
    setStage('inspecting');
    setFinaleOpen(false);
    setLitFlowers((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
    controllerRef.current?.focusFlower(id);
  }, []);

  const closeFlower = useCallback(() => {
    if (stageRef.current !== 'inspecting') return;
    setSelectedFlower(null);
    setStage('inside');
    controllerRef.current?.resetView();
  }, []);

  const openFinale = useCallback(() => {
    const cur = stageRef.current;
    if (cur !== 'inside' && cur !== 'inspecting') return;
    setRevealBanner(false);
    setSelectedFlower(null);
    setStage('finale');
    setFinaleOpen(true);
    controllerRef.current?.enterFinaleView();
  }, []);

  const closeFinale = useCallback(() => {
    setFinaleOpen(false);
    setStage('inside');
    controllerRef.current?.resetView();
  }, []);

  const handleReplayJourney = useCallback(() => {
    setSelectedFlower(null);
    setFinaleOpen(false);
    setRevealBanner(false);
    controllerRef.current?.replayJourney();
  }, []);

  const handleSelectInteractive = useCallback(
    (id: InteractiveId) => {
      const cur = stageRef.current;
      if (id === 'door' || id === 'butterfly') {
        if (cur === 'outside') controllerRef.current?.enterConservatory();
        return;
      }
      if (id === 'keepsake-card') return;
      if (cur !== 'inside' && cur !== 'inspecting') return;
      if (id === 'watering-can') {
        showToast('轻洒星露 · 愿这束花永远新鲜如初');
        return;
      }
      if (id === 'music-box') {
        showToast('发条轻转 · 奏响属于第 100 天的旋律');
        return;
      }
      if (id === 'ribbon') {
        openFinale();
        return;
      }
      openFlower(id);
    },
    [openFinale, openFlower, showToast],
  );

  const handleNavigateFlower = useCallback(
    (delta: -1 | 1) => {
      if (stageRef.current !== 'inspecting') return;
      const idx = selectedFlower ? MEMORIES.findIndex((m) => m.id === selectedFlower) : 0;
      const nextIdx = (idx + delta + MEMORIES.length) % MEMORIES.length;
      openFlower(MEMORIES[nextIdx].id);
    },
    [selectedFlower, openFlower],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (stageRef.current === 'inspecting' && (e.code === 'Space' || e.key === 'Enter')) {
        if (e.target instanceof Element && e.target.closest('button')) return;
        e.preventDefault(); controllerRef.current?.flipKeepsake(); return;
      }
      if (stageRef.current === 'inspecting' && e.key === 'ArrowLeft') { handleNavigateFlower(-1); return; }
      if (stageRef.current === 'inspecting' && e.key === 'ArrowRight') { handleNavigateFlower(1); return; }
      if (e.key === 'Escape') {
        if (finaleOpen) closeFinale();
        else if (selectedFlower) closeFlower();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finaleOpen, selectedFlower, closeFinale, closeFlower, handleNavigateFlower]);

  const activeMemory = selectedFlower ? MEMORY_MAP[selectedFlower] ?? null : null;

  const hoverLabel = useMemo(() => {
    if (!hoveredId || finaleOpen) return null;
    if (stage === 'outside') {
      if (hoveredId === 'butterfly') {
        return { name: '微风花瓣', sub: '循着花香，寻觅藏在深处的花' };
      }
      if (hoveredId === 'door') {
        return { name: '繁花拱门', sub: '循着弯曲花径走进去' };
      }
      return null;
    }
    if (!canInspectBouquet) return null;
    if (hoveredId === 'ribbon') {
      return {
        name: '奶白丝带蝴蝶结',
        sub: allLit ? '轻触拆开第 100 天长信' : '轻触可提前拆开第 100 天长信',
      };
    }
    if (hoveredId === 'keepsake-card') {
      return { name: keepsakeFlipped ? '轻触翻回相片正面' : '轻触翻看背面手写回忆', sub: activeMemory ? `${activeMemory.dayLabel} · ${activeMemory.flowerName}` : '' };
    }
    if (hoveredId === 'watering-can') {
      return { name: '青瓷陶土洒水壶', sub: '轻触为这束花洒下微光星露' };
    }
    if (hoveredId === 'music-box') {
      return { name: '冰蓝陶瓷八音盒', sub: '轻触拨动黄铜发条听旋律' };
    }
    const m = MEMORY_MAP[hoveredId];
    if (!m) return null;
    return {
      name: m.flowerName,
      sub: `${m.dayLabel} · ${litFlowers.has(m.id) ? '已点亮' : '轻触点亮回忆'}`,
    };
  }, [hoveredId, stage, canInspectBouquet, finaleOpen, allLit, litFlowers, keepsakeFlipped, activeMemory]);
  const showReveal = stage === 'inside' && !hoverLabel && !propToast && (revealBanner || bouquetStatus !== 'ready');

  return (
    <main className="app-root">
      <ConservatoryCanvas
        stage={stage}
        selectedFlower={selectedFlower}
        litFlowers={litFlowers}
        muted={muted}
        controllerRef={controllerRef}
        onStageChange={setStage}
        onRevealArrived={handleRevealArrived}
        onHoverChange={setHoveredId}
        onSelectInteractive={handleSelectInteractive}
        onLoadProgress={handleLoadProgress}
        onEntranceError={() => setEntranceFailed(true)}
        onBouquetStatus={setBouquetStatus}
        onKeepsakeFlipChange={setKeepsakeFlipped}
      />

      <div className={`scene-loader ${sceneReady ? 'done' : ''}`} aria-hidden={sceneReady}>
        <div className="scene-loader-inner">
          <div className="scene-loader-mark">✦</div>
          <div className="scene-loader-title">{COUPLE_CONFIG.conservatoryTitle}</div>
          <div className="scene-loader-bar">
            <div
              className="scene-loader-fill"
              style={{ width: `${Math.max(6, Math.round(loadProgress * 100))}%` }}
            />
          </div>
          <div className="scene-loader-sub" role="status">
            {entranceFailed ? '花径加载中断了' : loadProgress >= 0.8 ? '正在布置花径…' : '正在点亮月光花径…'}
          </div>
          {entranceFailed && <button className="ghost-action" onClick={() => window.location.reload()}>重新加载</button>}
        </div>
      </div>

      <div className="vignette" />

      {canInspectBouquet && !finaleOpen && (
        <button
          className="replay-toggle"
          onClick={handleReplayJourney}
          aria-label="重走花海寻花路线"
        >
          ↺ 重走花径
        </button>
      )}

      <button
        className="sound-toggle"
        onClick={() => setMuted((m) => !m)}
        aria-label={muted ? '开启声音' : '静音'}
      >
        {muted ? '声景 · 关' : '声景 · 开'}
      </button>

      {/* Act 1: Whisper-quiet Monet meadow entrance overlay */}
      <div
        className={`outside-whisper ${stage !== 'outside' ? 'hidden' : ''}`}
        aria-hidden={stage !== 'outside'}
      >
        <h1 className="outside-title">{COUPLE_CONFIG.conservatoryTitle}</h1>
        <button
          className="outside-cta"
          disabled={!sceneReady || stage !== 'outside'}
          tabIndex={sceneReady && stage === 'outside' ? 0 : -1}
          onClick={() => controllerRef.current?.enterConservatory()}
        >
          ✦ {COUPLE_CONFIG.outsidePrompt}
        </button>
        <p className="outside-subhint">点触飘动的微风花瓣、繁花拱门，或轻滚鼠标沿着花径探寻</p>
      </div>

      {/* Act 2: Poetic whisper while gliding behind the drifting ribbon & petal around the floral bend */}
      <div
        className={`journey-whisper ${stage === 'entering' ? 'visible' : ''}`}
        aria-hidden={stage !== 'entering'}
      >
        循着微风花瓣与花香，穿过花海深处…
      </div>

      {/* Act 3: Brief poetic reveal whisper the moment the hidden bouquet appears in the sunbeams */}
      <div
        className={`reveal-banner ${showReveal ? 'visible' : ''}`}
        aria-hidden={!showReveal}
      >
        {bouquetStatus === 'error' ? (
          showReveal && <button className="bouquet-retry" onClick={() => controllerRef.current?.retryBouquet()}>
            重新加载花束
          </button>
        ) : bouquetStatus === 'loading' ? '花束正在月光中缓缓绽放…' : `“${COUPLE_CONFIG.revealWhisper}”`}
      </div>

      {/* Subtle hover blossom / butterfly / prop label or prop toast floating at top */}
      <div className={`hover-whisper ${hoverLabel || propToast ? 'visible' : ''}`}>
        {hoverLabel ? (
          <>
            <div className="hover-whisper-name">{hoverLabel.name}</div>
            <div className="hover-whisper-sub">{hoverLabel.sub}</div>
          </>
        ) : propToast ? (
          <div className="hover-whisper-name">{propToast}</div>
        ) : null}
      </div>

      {/* Bottom minimalist 7-flower progress constellation */}
      <div
        className={`constellation-bar ${canInspectBouquet ? '' : 'hidden'} ${
          selectedFlower ? 'inspecting' : ''
        }`}
        aria-hidden={!canInspectBouquet}
      >
        {!selectedFlower && (allLit ? (
          <button
            className="finale-trigger-link"
            disabled={!canInspectBouquet}
            tabIndex={canInspectBouquet ? 0 : -1}
            onClick={openFinale}
          >
            ✦ 七朵花已全部点亮 · 拆开第 100 天的信 ✦
          </button>
        ) : (
          <div className="constellation-hint">
            拖动环绕欣赏花束 · 轻触花朵点亮回忆（{litFlowers.size} / {MEMORIES.length}）
          </div>
        ))}
        <div className="petal-dots" aria-label="点亮进度">
          {MEMORIES.map((m) => {
            const isLit = litFlowers.has(m.id);
            const isActive = selectedFlower === m.id;
            return (
              <button
                key={m.id}
                className={`petal-dot ${isLit ? 'lit' : ''} ${isActive ? 'active' : ''}`}
                style={{ '--dot-color': m.accentColor } as React.CSSProperties}
                title={`${m.dayLabel} · ${m.flowerName}`}
                disabled={!canInspectBouquet}
                tabIndex={canInspectBouquet ? 0 : -1}
                onClick={() => openFlower(m.id)}
                aria-label={m.flowerName}
              />
            );
          })}
        </div>
      </div>

      {stage === 'inspecting' && selectedFlower && (
        <div className="keepsake-controls">
          <button onClick={() => handleNavigateFlower(-1)}>← 上一朵</button><span>·</span>
          <button onClick={() => controllerRef.current?.flipKeepsake()}>
            {keepsakeFlipped ? '轻触相片翻回正面' : '轻触相片翻转背面'}
          </button><span>·</span><button onClick={() => handleNavigateFlower(1)}>下一朵 →</button><span>·</span>
          <button onClick={closeFlower}>收起</button>
        </div>
      )}

      <FinaleLetter open={finaleOpen} onClose={closeFinale} />
    </main>
  );
};
