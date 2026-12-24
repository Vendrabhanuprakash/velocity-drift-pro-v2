import { useCallback, useEffect, useRef, useState } from 'react';
import { RACER_CONFIGS, RacingEngine } from './game/engine';
import { HudOverlay, LEVEL_UNLOCK_COST } from './components/HudOverlay';
import { MinimapHandle } from './components/Minimap';
import {
  createRacePerformanceSampler,
  DEFAULT_SAVE_DATA,
  getInitialAudioEnabled,
  isTouchDevice,
  loadSaveData,
  notifyGameReady,
  GameSaveData,
  requestInterstitialAd,
  requestRewardedAd,
  saveGameData,
  sendLifecycleMessage,
  submitLeaderboardScore,
} from './playgama';
import { getPaintFinish, getRimFinish, getSpoilerStyle } from './game/garage';
import {
  HudTelemetry,
  InputState,
  LevelId,
  MinimapRacerPoint,
  PaintFinishId,
  RimFinishId,
  ScreenTagProjection,
  SpoilerStyleId,
} from './types/racing';

const INITIAL_TELEMETRY: HudTelemetry = {
  levelId: 1,
  levelName: 'Coastal Breeze',
  levelDifficulty: 'Easy',
  trackLengthKm: 1.9,
  speedKmh: 0,
  gear: 1,
  rpmRatio: 0.15,
  nitro: 75,
  isBoosting: false,
  isDrifting: false,
  driftScore: 0,
  airScore: 0,
  bestDriftCombo: 1,
  currentCombo: 1,
  isAirborne: false,
  airTime: 0,
  ringsCollected: 0,
  stuntBanner: null,
  isArena: false,
  arenaTimeRemainingMs: 120000,
  isOffTrack: false,
  isRespawning: false,
  respawnTimer: 0,
  sharpTurnAlert: null,
  lap: 1,
  totalLaps: 3,
  position: 6,
  totalRacers: 6,
  lapTimeMs: 0,
  bestLapMs: null,
  totalTimeMs: 0,
  countdownValue: 3,
  phase: 'menu',
  cameraMode: 'chase',
  audioMuted: false,
  standings: [],
};

const INITIAL_INPUT: InputState = {
  accelerate: false,
  brake: false,
  steerLeft: false,
  steerRight: false,
  nitro: false,
};

const AI_RACERS = RACER_CONFIGS.filter((r) => !r.isPlayer);

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RacingEngine | null>(null);
  const minimapRef = useRef<MinimapHandle | null>(null);

  const tagElRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const tagRankRefs = useRef<Record<string, HTMLSpanElement | null>>({});

  const [telemetry, setTelemetry] = useState<HudTelemetry>(INITIAL_TELEMETRY);
  const [inputState, setInputState] = useState<InputState>(INITIAL_INPUT);
  const [trackOutline, setTrackOutline] = useState<{
    points: Array<{ x: number; z: number }>;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    finishLine: { x: number; z: number; heading: number };
  } | null>(null);

  const [saveData, setSaveData] = useState<GameSaveData>(DEFAULT_SAVE_DATA);
  const saveDataRef = useRef<GameSaveData>(DEFAULT_SAVE_DATA);
  const [saveLoaded, setSaveLoaded] = useState(false);
  const saveLoadedRef = useRef(false);
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const touchControlsEnabled = isTouchDevice();
  const rewardedAdsSupported = bridge.advertisement.isRewardedSupported;

  const [lastRaceCoins, setLastRaceCoins] = useState(0);
  const [lastRaceScore, setLastRaceScore] = useState(0);
  const [leaderboardStatus, setLeaderboardStatus] = useState<'idle' | 'submitted' | 'unavailable' | 'failed'>('idle');
  const [rewardAdClaimed, setRewardAdClaimed] = useState(false);
  const [rewardAdLoading, setRewardAdLoading] = useState(false);
  const raceFinishHandledRef = useRef(false);
  const previousPhaseRef = useRef(INITIAL_TELEMETRY.phase);

  const inputRef = useRef<InputState>({ ...INITIAL_INPUT });

  const updateSaveData = useCallback((next: GameSaveData, persist = true) => {
    saveDataRef.current = next;
    setSaveData(next);
    if (persist && saveLoadedRef.current) {
      void saveGameData(next);
    }
  }, []);

  const applyInput = useCallback((partial: Partial<InputState>) => {
    const next = { ...inputRef.current, ...partial };
    inputRef.current = next;
    setInputState(next);
    engineRef.current?.setInput(partial);
  }, []);

  const handleSelectLevel = useCallback((levelId: LevelId) => {
    if (!saveDataRef.current.unlockedLevels.includes(levelId)) return;
    const engine = engineRef.current;
    if (!engine) return;
    engine.setLevel(levelId);
    setTrackOutline(engine.getTrackOutline());
  }, []);

  const handleUnlockLevelWithCoins = useCallback(
    (levelId: LevelId) => {
      const current = saveDataRef.current;
      if (current.unlockedLevels.includes(levelId)) return;
      const cost = LEVEL_UNLOCK_COST[levelId];
      if (current.coins < cost) return;

      const nextSave: GameSaveData = {
        ...current,
        coins: current.coins - cost,
        unlockedLevels: [...current.unlockedLevels, levelId].sort((a, b) => a - b) as LevelId[],
      };
      updateSaveData(nextSave, true);

      const engine = engineRef.current;
      if (engine) {
        engine.setLevel(levelId);
        setTrackOutline(engine.getTrackOutline());
      }
    },
    [updateSaveData]
  );

  const handleSelectOrBuyPaint = useCallback(
    (id: PaintFinishId) => {
      const current = saveDataRef.current;
      const unlocked = current.unlockedPaints.includes(id);
      if (!unlocked) {
        const cost = getPaintFinish(id).cost;
        if (current.coins < cost) return;
        const nextSave: GameSaveData = {
          ...current,
          coins: current.coins - cost,
          unlockedPaints: [...current.unlockedPaints, id],
          equippedPaint: id,
        };
        updateSaveData(nextSave, true);
        engineRef.current?.applyCustomization({
          paintId: nextSave.equippedPaint,
          spoilerId: nextSave.equippedSpoiler,
          rimId: nextSave.equippedRim,
        });
        return;
      }
      const nextSave: GameSaveData = { ...current, equippedPaint: id };
      updateSaveData(nextSave, true);
      engineRef.current?.applyCustomization({
        paintId: nextSave.equippedPaint,
        spoilerId: nextSave.equippedSpoiler,
        rimId: nextSave.equippedRim,
      });
    },
    [updateSaveData]
  );

  const handleSelectOrBuySpoiler = useCallback(
    (id: SpoilerStyleId) => {
      const current = saveDataRef.current;
      const unlocked = current.unlockedSpoilers.includes(id);
      if (!unlocked) {
        const cost = getSpoilerStyle(id).cost;
        if (current.coins < cost) return;
        const nextSave: GameSaveData = {
          ...current,
          coins: current.coins - cost,
          unlockedSpoilers: [...current.unlockedSpoilers, id],
          equippedSpoiler: id,
        };
        updateSaveData(nextSave, true);
        engineRef.current?.applyCustomization({
          paintId: nextSave.equippedPaint,
          spoilerId: nextSave.equippedSpoiler,
          rimId: nextSave.equippedRim,
        });
        return;
      }
      const nextSave: GameSaveData = { ...current, equippedSpoiler: id };
      updateSaveData(nextSave, true);
      engineRef.current?.applyCustomization({
        paintId: nextSave.equippedPaint,
        spoilerId: nextSave.equippedSpoiler,
        rimId: nextSave.equippedRim,
      });
    },
    [updateSaveData]
  );

  const handleSelectOrBuyRim = useCallback(
    (id: RimFinishId) => {
      const current = saveDataRef.current;
      const unlocked = current.unlockedRims.includes(id);
      if (!unlocked) {
        const cost = getRimFinish(id).cost;
        if (current.coins < cost) return;
        const nextSave: GameSaveData = {
          ...current,
          coins: current.coins - cost,
          unlockedRims: [...current.unlockedRims, id],
          equippedRim: id,
        };
        updateSaveData(nextSave, true);
        engineRef.current?.applyCustomization({
          paintId: nextSave.equippedPaint,
          spoilerId: nextSave.equippedSpoiler,
          rimId: nextSave.equippedRim,
        });
        return;
      }
      const nextSave: GameSaveData = { ...current, equippedRim: id };
      updateSaveData(nextSave, true);
      engineRef.current?.applyCustomization({
        paintId: nextSave.equippedPaint,
        spoilerId: nextSave.equippedSpoiler,
        rimId: nextSave.equippedRim,
      });
    },
    [updateSaveData]
  );

  const handleGarageToggle = useCallback((open: boolean) => {
    engineRef.current?.setGaragePreview(open);
  }, []);

  const handleFinishArena = useCallback(() => {
    engineRef.current?.finishStuntSession();
  }, []);

  const handleStartRace = useCallback(() => {
    if (touchControlsEnabled && document.fullscreenEnabled && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
    applyInput(INITIAL_INPUT);
    raceFinishHandledRef.current = false;
    setLeaderboardStatus('idle');
    setRewardAdClaimed(false);
    setRewardAdLoading(false);
    engineRef.current?.setGaragePreview(false);
    engineRef.current?.startRace();
  }, [applyInput, touchControlsEnabled]);

  const handleNextLevel = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const nextId = Math.min(4, telemetry.levelId + 1) as LevelId;
    if (!saveDataRef.current.unlockedLevels.includes(nextId)) return;
    raceFinishHandledRef.current = false;
    setLeaderboardStatus('idle');
    setRewardAdClaimed(false);
    setRewardAdLoading(false);
    engine.setLevel(nextId);
    setTrackOutline(engine.getTrackOutline());
    engine.startRace(nextId);
  }, [telemetry.levelId]);

  const handleReturnToMenu = useCallback(() => {
    raceFinishHandledRef.current = false;
    setLeaderboardStatus('idle');
    setRewardAdClaimed(false);
    setRewardAdLoading(false);
    engineRef.current?.returnToMenu();
  }, []);

  const handleWatchRewardedAd = useCallback(async () => {
    if (rewardAdClaimed || rewardAdLoading || lastRaceCoins <= 0) return;
    setRewardAdLoading(true);
    try {
      const watched = await requestRewardedAd('double_coins_reward');
      if (watched) {
        const current = saveDataRef.current;
        const nextSave: GameSaveData = {
          ...current,
          coins: current.coins + lastRaceCoins,
        };
        updateSaveData(nextSave, true);
        setRewardAdClaimed(true);
      }
    } finally {
      setRewardAdLoading(false);
    }
  }, [lastRaceCoins, rewardAdClaimed, rewardAdLoading, updateSaveData]);

  // Load progress before exposing the menu and apply the host's initial audio state.
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    let cancelled = false;
    const initialMuted = !getInitialAudioEnabled();

    const engine = new RacingEngine(container, {
      initialMuted,
      onRaceFrame: createRacePerformanceSampler(),
      maxPixelRatio: isTouchDevice() ? 1.5 : 2,
      onFirstFrame: () => {
        setFirstFrameReady(true);
      },
      onTelemetry: (t) => setTelemetry(t),
      onMinimap: (pts: MinimapRacerPoint[]) => {
        minimapRef.current?.drawRacers(pts);
      },
      onTags: (tags: ScreenTagProjection[]) => {
        for (const tag of tags) {
          const el = tagElRefs.current[tag.id];
          if (!el) continue;
          if (!tag.visible) {
            el.style.opacity = '0';
            continue;
          }
          const scale = Math.max(0.75, Math.min(1.05, 1.12 - tag.distance / 180));
          el.style.opacity = '1';
          el.style.transform = `translate3d(${tag.screenX}px, ${tag.screenY}px, 0) translate(-50%, -100%) scale(${scale.toFixed(3)})`;
          const rankSpan = tagRankRefs.current[tag.id];
          if (rankSpan) {
            rankSpan.textContent = `#${tag.rank}`;
          }
        }
      },
    });

    engineRef.current = engine;
    setTrackOutline(engine.getTrackOutline());

    void loadSaveData().then((loaded) => {
      if (cancelled) return;
      engine.setUserMuted(loaded.muted);
      engine.applyCustomization({
        paintId: loaded.equippedPaint,
        spoilerId: loaded.equippedSpoiler,
        rimId: loaded.equippedRim,
      });
      saveDataRef.current = loaded;
      saveLoadedRef.current = true;
      setSaveData(loaded);
      setSaveLoaded(true);
    });

    const onAudioStateChanged = (enabled: unknown) => {
      if (typeof enabled === 'boolean') {
        engineRef.current?.setSystemMuted(!enabled);
      }
    };
    const pauseForInterruption = () => {
      applyInput(INITIAL_INPUT);
      engine.pauseFromSystem();
    };
    const onPauseStateChanged = (paused: unknown) => {
      if (paused === true) {
        pauseForInterruption();
      } else if (paused === false && !document.hidden) {
        engineRef.current?.resumeFromSystem();
      }
    };
    const onVisibilityChange = () => {
      if (document.hidden) {
        pauseForInterruption();
      } else if (!bridge.platform.isPaused) {
        engineRef.current?.resumeFromSystem();
      }
    };
    const onWindowBlur = () => {
      pauseForInterruption();
    };
    const onWindowFocus = () => {
      if (!document.hidden && !bridge.platform.isPaused) {
        engineRef.current?.resumeFromSystem();
      }
    };

    bridge.platform.on(bridge.EVENT_NAME.AUDIO_STATE_CHANGED, onAudioStateChanged);
    bridge.platform.on(bridge.EVENT_NAME.PAUSE_STATE_CHANGED, onPauseStateChanged);
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('focus', onWindowFocus);
    if (bridge.platform.isPaused || document.hidden) {
      engine.pauseFromSystem();
    }

    return () => {
      cancelled = true;
      bridge.platform.off(bridge.EVENT_NAME.AUDIO_STATE_CHANGED, onAudioStateChanged);
      bridge.platform.off(bridge.EVENT_NAME.PAUSE_STATE_CHANGED, onPauseStateChanged);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('focus', onWindowFocus);
      engine.dispose();
      engineRef.current = null;
    };
  }, [applyInput]);

  // Signal readiness only when the loaded menu is visible and interactive.
  useEffect(() => {
    if (firstFrameReady && saveLoaded && telemetry.phase === 'menu') {
      notifyGameReady();
    }
  }, [firstFrameReady, saveLoaded, telemetry.phase]);

  useEffect(() => {
    const previousPhase = previousPhaseRef.current;
    if (telemetry.phase === 'countdown') {
      sendLifecycleMessage('level_started', telemetry.levelId);
    } else if (telemetry.phase === 'paused') {
      sendLifecycleMessage('level_paused', telemetry.levelId);
    } else if (telemetry.phase === 'finished') {
      sendLifecycleMessage('level_completed', telemetry.levelId);
    } else if (telemetry.phase === 'racing' && previousPhase === 'paused') {
      sendLifecycleMessage('level_resumed', telemetry.levelId);
    }
    previousPhaseRef.current = telemetry.phase;
  }, [telemetry.phase, telemetry.levelId]);

  // Award race progress and request an interstitial at the results screen.
  useEffect(() => {
    if (telemetry.phase !== 'finished') {
      if (telemetry.phase === 'racing' || telemetry.phase === 'countdown') {
        raceFinishHandledRef.current = false;
      }
      return;
    }

    if (raceFinishHandledRef.current) return;
    raceFinishHandledRef.current = true;

    const raceBonus = telemetry.isArena ? 0 : Math.max(1, 7 - telemetry.position) * 50;
    const earnedCoins =
      raceBonus +
      Math.round(telemetry.driftScore * 0.15) +
      Math.round(telemetry.airScore * 0.18) +
      telemetry.ringsCollected * 25;
    const timeBonus = telemetry.isArena
      ? 0
      : Math.max(0, Math.round((180000 - telemetry.totalTimeMs) / 50));
    const positionScore = telemetry.isArena ? 0 : Math.max(1, 7 - telemetry.position) * 500;
    const totalScore = positionScore + telemetry.driftScore + telemetry.airScore + timeBonus;

    setLastRaceCoins(Math.max(25, earnedCoins));
    setLastRaceScore(totalScore);
    setRewardAdClaimed(false);

    const current = saveDataRef.current;
    const nextUnlockedSet = new Set<LevelId>(current.unlockedLevels);
    nextUnlockedSet.add(4);
    if (!telemetry.isArena && telemetry.levelId < 3) {
      nextUnlockedSet.add((telemetry.levelId + 1) as LevelId);
    }
    const unlockedLevels = Array.from(nextUnlockedSet).sort((a, b) => a - b) as LevelId[];

    const nextSave: GameSaveData = {
      ...current,
      unlockedLevels,
      coins: current.coins + Math.max(25, earnedCoins),
      bestScore: Math.max(current.bestScore, totalScore),
      bestDriftCombo: Math.max(current.bestDriftCombo, telemetry.bestDriftCombo),
      bestAirScore: Math.max(current.bestAirScore, telemetry.airScore),
    };

    updateSaveData(nextSave, true);
    void submitLeaderboardScore(totalScore).then((status) => {
      setLeaderboardStatus(status);
    });
    requestInterstitialAd();
  }, [
    telemetry.phase,
    telemetry.position,
    telemetry.driftScore,
    telemetry.airScore,
    telemetry.bestDriftCombo,
    telemetry.ringsCollected,
    telemetry.isArena,
    telemetry.totalTimeMs,
    telemetry.levelId,
    updateSaveData,
  ]);

  useEffect(() => {
    const mapKeyToInput = (code: string, key: string): keyof InputState | null => {
      if (code === 'KeyW' || code === 'ArrowUp' || key === 'w' || key === 'W') return 'accelerate';
      if (code === 'KeyS' || code === 'ArrowDown' || key === 's' || key === 'S') return 'brake';
      if (code === 'KeyA' || code === 'ArrowLeft' || key === 'a' || key === 'A') return 'steerLeft';
      if (code === 'KeyD' || code === 'ArrowRight' || key === 'd' || key === 'D') return 'steerRight';
      if (code === 'Space') return 'nitro';
      return null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement &&
        !document.querySelector('.race-controls')) return;
      const mapped = mapKeyToInput(e.code, e.key);
      if (mapped) {
        e.preventDefault();
        if (!inputRef.current[mapped]) {
          applyInput({ [mapped]: true });
        }
        return;
      }

      if (e.repeat) return;

      if (e.code === 'KeyC' || e.key === 'c' || e.key === 'C') {
        engineRef.current?.toggleCameraMode();
      } else if (e.code === 'KeyP') {
        applyInput(INITIAL_INPUT);
        engineRef.current?.togglePause();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && e.target instanceof HTMLButtonElement && !inputRef.current.nitro) return;
      const mapped = mapKeyToInput(e.code, e.key);
      if (mapped) {
        e.preventDefault();
        if (inputRef.current[mapped]) {
          applyInput({ [mapped]: false });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [applyInput]);

  return (
    <main onContextMenu={(event) => event.preventDefault()} className="relative w-full h-full overflow-hidden bg-slate-950">
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {telemetry.phase !== 'menu' && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {AI_RACERS.map((ai) => (
            <div
              key={ai.id}
              ref={(el) => {
                tagElRefs.current[ai.id] = el;
              }}
              style={{ opacity: 0, left: 0, top: 0 }}
              className="absolute flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-950/80 border border-white/20 text-[11px] font-semibold text-white shadow-md whitespace-nowrap"
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                style={{ backgroundColor: ai.colorHex }}
              />
              <span
                ref={(el) => {
                  tagRankRefs.current[ai.id] = el;
                }}
                className="font-mono-hud text-amber-300 font-bold"
              >
                #1
              </span>
              <span>{ai.name}</span>
            </div>
          ))}
        </div>
      )}

      {saveLoaded && firstFrameReady ? (
        <HudOverlay
          telemetry={telemetry}
          inputState={inputState}
          saveData={saveData}
          lastRaceCoins={lastRaceCoins}
          lastRaceScore={lastRaceScore}
          leaderboardStatus={leaderboardStatus}
          rewardAdClaimed={rewardAdClaimed}
          rewardAdLoading={rewardAdLoading}
          rewardedAdsSupported={rewardedAdsSupported}
          touchControlsEnabled={touchControlsEnabled}
          trackOutline={trackOutline}
          minimapRef={minimapRef}
          onSelectLevel={handleSelectLevel}
          onUnlockLevelWithCoins={handleUnlockLevelWithCoins}
          onSelectOrBuyPaint={handleSelectOrBuyPaint}
          onSelectOrBuySpoiler={handleSelectOrBuySpoiler}
          onSelectOrBuyRim={handleSelectOrBuyRim}
          onGarageToggle={handleGarageToggle}
          onFinishArena={handleFinishArena}
          onStartRace={handleStartRace}
          onNextLevel={handleNextLevel}
          onReturnToMenu={handleReturnToMenu}
          onTogglePause={() => {
            applyInput(INITIAL_INPUT);
            engineRef.current?.togglePause();
          }}
          onToggleTouchMode={() => {
            applyInput(INITIAL_INPUT);
            const current = saveDataRef.current;
            updateSaveData({ ...current, oneHanded: !current.oneHanded });
          }}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
          onToggleMute={() => {
            const current = saveDataRef.current;
            engineRef.current?.setUserMuted(!current.muted, true);
            updateSaveData({ ...current, muted: !current.muted });
          }}
          onWatchRewardedAd={handleWatchRewardedAd}
          onInputChange={applyInput}
        />
      ) : (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-slate-950 text-white">
          <h1 className="font-display text-3xl font-bold tracking-wide">Velocity Drift Pro</h1>
          <p className="text-sm text-slate-300">Preparing your circuits...</p>
        </div>
      )}
    </main>
  );
}
