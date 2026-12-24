import { useCallback, useEffect, useRef, useState } from 'react';
import { RACER_CONFIGS, RacingEngine } from './game/engine';
import { HudOverlay, LEVEL_UNLOCK_COST } from './components/HudOverlay';
import { MinimapHandle } from './components/Minimap';
import {
  checkAdBlockStatus,
  createRacePerformanceSampler,
  DEFAULT_SAVE_DATA,
  getBridgeLanguage,
  getInitialAudioEnabled,
  hideBannerSafe,
  isTouchDevice,
  loadSaveData,
  notifyGameReady,
  GameSaveData,
  requestInterstitialAd,
  requestRewardedAd,
  saveGameData,
  sendLifecycleMessage,
  setFirstRunCompletedFlag,
  showBannerSafe,
  submitLeaderboardScore,
  trackAnalyticsEvent,
} from './playgama';
import { getPaintFinish, getRimFinish, getSpoilerStyle, getUnderglowSpec } from './game/garage';
import { detectInitialLanguage } from './game/i18n';
import { getDailyCrateReward, getMissionByIndex, getTodayKey } from './game/missions';
import {
  GameMode,
  GarageFocusPart,
  HudTelemetry,
  InputState,
  LanguageCode,
  LevelId,
  MinimapRacerPoint,
  PaintFinishId,
  RimFinishId,
  ScreenTagProjection,
  SpoilerStyleId,
  TimeOfDay,
  UnderglowId,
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
  gameMode: 'race',
  timeOfDay: 'day',
  driftDistanceM: 0,
  nearMissCount: 0,
  nearMissScore: 0,
  comboTimerRatio: 0,
  starsCollected: 0,
  totalStars: 12,
  damageStage: 0,
  reviveAvailable: true,
  showReviveCard: false,
  slowMoActive: false,
  trickTargetScore: 8500,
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
  const [startNitroReady, setStartNitroReady] = useState(false);
  const [trialItem, setTrialItem] = useState<{ kind: 'paint' | 'spoiler' | 'rim' | 'underglow'; id: string; label: string } | null>(null);
  const [garageOpen, setGarageOpen] = useState(false);
  const raceFinishHandledRef = useRef(false);
  const previousPhaseRef = useRef(INITIAL_TELEMETRY.phase);
  const missionAwardLockRef = useRef<number>(-1);
  const maxAirTimeThisRunRef = useRef(0);
  const maxSpeedThisRunRef = useRef(0);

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
      // Paint finishes are always free to equip right away
      const nextUnlocked = current.unlockedPaints.includes(id)
        ? current.unlockedPaints
        : [...current.unlockedPaints, id];
      const nextSave: GameSaveData = {
        ...current,
        unlockedPaints: nextUnlocked,
        equippedPaint: id,
      };
      updateSaveData(nextSave, true);
      engineRef.current?.applyCustomization({
        paintId: nextSave.equippedPaint,
        spoilerId: trialItem?.kind === 'spoiler' ? (trialItem.id as SpoilerStyleId) : nextSave.equippedSpoiler,
        rimId: trialItem?.kind === 'rim' ? (trialItem.id as RimFinishId) : nextSave.equippedRim,
        underglowId: trialItem?.kind === 'underglow' ? (trialItem.id as UnderglowId) : nextSave.equippedUnderglow,
      });
      engineRef.current?.playBoltOnClick('paint');
    },
    [trialItem, updateSaveData]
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
        if (trialItem?.kind === 'spoiler') setTrialItem(null);
        updateSaveData(nextSave, true);
        engineRef.current?.applyCustomization({
          paintId: nextSave.equippedPaint,
          spoilerId: nextSave.equippedSpoiler,
          rimId: trialItem?.kind === 'rim' ? (trialItem.id as RimFinishId) : nextSave.equippedRim,
          underglowId: trialItem?.kind === 'underglow' ? (trialItem.id as UnderglowId) : nextSave.equippedUnderglow,
        });
        engineRef.current?.playBoltOnClick('spoiler');
        return;
      }
      if (trialItem?.kind === 'spoiler') setTrialItem(null);
      const nextSave: GameSaveData = { ...current, equippedSpoiler: id };
      updateSaveData(nextSave, true);
      engineRef.current?.applyCustomization({
        paintId: nextSave.equippedPaint,
        spoilerId: nextSave.equippedSpoiler,
        rimId: trialItem?.kind === 'rim' ? (trialItem.id as RimFinishId) : nextSave.equippedRim,
        underglowId: trialItem?.kind === 'underglow' ? (trialItem.id as UnderglowId) : nextSave.equippedUnderglow,
      });
      engineRef.current?.playBoltOnClick('spoiler');
    },
    [trialItem, updateSaveData]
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
        if (trialItem?.kind === 'rim') setTrialItem(null);
        updateSaveData(nextSave, true);
        engineRef.current?.applyCustomization({
          paintId: nextSave.equippedPaint,
          spoilerId: trialItem?.kind === 'spoiler' ? (trialItem.id as SpoilerStyleId) : nextSave.equippedSpoiler,
          rimId: nextSave.equippedRim,
          underglowId: trialItem?.kind === 'underglow' ? (trialItem.id as UnderglowId) : nextSave.equippedUnderglow,
        });
        engineRef.current?.playBoltOnClick('rim');
        return;
      }
      if (trialItem?.kind === 'rim') setTrialItem(null);
      const nextSave: GameSaveData = { ...current, equippedRim: id };
      updateSaveData(nextSave, true);
      engineRef.current?.applyCustomization({
        paintId: nextSave.equippedPaint,
        spoilerId: trialItem?.kind === 'spoiler' ? (trialItem.id as SpoilerStyleId) : nextSave.equippedSpoiler,
        rimId: nextSave.equippedRim,
        underglowId: trialItem?.kind === 'underglow' ? (trialItem.id as UnderglowId) : nextSave.equippedUnderglow,
      });
      engineRef.current?.playBoltOnClick('rim');
    },
    [trialItem, updateSaveData]
  );

  const handleSelectOrBuyUnderglow = useCallback(
    (id: UnderglowId) => {
      const current = saveDataRef.current;
      const unlocked = (current.unlockedUnderglows || ['none']).includes(id);
      if (!unlocked) {
        const cost = getUnderglowSpec(id).cost;
        if (current.coins < cost) return;
        const nextSave: GameSaveData = {
          ...current,
          coins: current.coins - cost,
          unlockedUnderglows: [...(current.unlockedUnderglows || ['none']), id],
          equippedUnderglow: id,
        };
        if (trialItem?.kind === 'underglow') setTrialItem(null);
        updateSaveData(nextSave, true);
        engineRef.current?.applyCustomization({
          paintId: nextSave.equippedPaint,
          spoilerId: trialItem?.kind === 'spoiler' ? (trialItem.id as SpoilerStyleId) : nextSave.equippedSpoiler,
          rimId: trialItem?.kind === 'rim' ? (trialItem.id as RimFinishId) : nextSave.equippedRim,
          underglowId: nextSave.equippedUnderglow,
        });
        engineRef.current?.playBoltOnClick('underglow');
        return;
      }
      if (trialItem?.kind === 'underglow') setTrialItem(null);
      const nextSave: GameSaveData = { ...current, equippedUnderglow: id };
      updateSaveData(nextSave, true);
      engineRef.current?.applyCustomization({
        paintId: nextSave.equippedPaint,
        spoilerId: trialItem?.kind === 'spoiler' ? (trialItem.id as SpoilerStyleId) : nextSave.equippedSpoiler,
        rimId: trialItem?.kind === 'rim' ? (trialItem.id as RimFinishId) : nextSave.equippedRim,
        underglowId: nextSave.equippedUnderglow,
      });
      engineRef.current?.playBoltOnClick('underglow');
    },
    [trialItem, updateSaveData]
  );

  const handlePreviewPaint = useCallback(
    (id: PaintFinishId) => {
      const cur = saveDataRef.current;
      engineRef.current?.applyCustomization({
        paintId: id,
        spoilerId: trialItem?.kind === 'spoiler' ? (trialItem.id as SpoilerStyleId) : cur.equippedSpoiler,
        rimId: trialItem?.kind === 'rim' ? (trialItem.id as RimFinishId) : cur.equippedRim,
        underglowId: trialItem?.kind === 'underglow' ? (trialItem.id as UnderglowId) : cur.equippedUnderglow,
      });
      engineRef.current?.playBoltOnClick('paint');
    },
    [trialItem]
  );

  const handlePreviewSpoiler = useCallback(
    (id: SpoilerStyleId) => {
      const cur = saveDataRef.current;
      engineRef.current?.applyCustomization({
        paintId: cur.equippedPaint,
        spoilerId: id,
        rimId: trialItem?.kind === 'rim' ? (trialItem.id as RimFinishId) : cur.equippedRim,
        underglowId: trialItem?.kind === 'underglow' ? (trialItem.id as UnderglowId) : cur.equippedUnderglow,
      });
      engineRef.current?.playBoltOnClick('spoiler');
    },
    [trialItem]
  );

  const handlePreviewRim = useCallback(
    (id: RimFinishId) => {
      const cur = saveDataRef.current;
      engineRef.current?.applyCustomization({
        paintId: cur.equippedPaint,
        spoilerId: trialItem?.kind === 'spoiler' ? (trialItem.id as SpoilerStyleId) : cur.equippedSpoiler,
        rimId: id,
        underglowId: trialItem?.kind === 'underglow' ? (trialItem.id as UnderglowId) : cur.equippedUnderglow,
      });
      engineRef.current?.playBoltOnClick('rim');
    },
    [trialItem]
  );

  const handlePreviewUnderglow = useCallback(
    (id: UnderglowId) => {
      const cur = saveDataRef.current;
      engineRef.current?.applyCustomization({
        paintId: cur.equippedPaint,
        spoilerId: trialItem?.kind === 'spoiler' ? (trialItem.id as SpoilerStyleId) : cur.equippedSpoiler,
        rimId: trialItem?.kind === 'rim' ? (trialItem.id as RimFinishId) : cur.equippedRim,
        underglowId: id,
      });
      engineRef.current?.playBoltOnClick('underglow');
    },
    [trialItem]
  );

  const handleRevertPreview = useCallback(() => {
    const cur = saveDataRef.current;
    engineRef.current?.applyCustomization({
      paintId: cur.equippedPaint,
      spoilerId: trialItem?.kind === 'spoiler' ? (trialItem.id as SpoilerStyleId) : cur.equippedSpoiler,
      rimId: trialItem?.kind === 'rim' ? (trialItem.id as RimFinishId) : cur.equippedRim,
      underglowId: trialItem?.kind === 'underglow' ? (trialItem.id as UnderglowId) : cur.equippedUnderglow,
    });
  }, [trialItem]);

  const handleGarageFocus = useCallback((part: GarageFocusPart) => {
    engineRef.current?.setGarageFocus(part);
  }, []);

  const makeAdCallbacks = useCallback(
    () => ({
      onOpened: () => {
        engineRef.current?.pauseFromSystem();
        engineRef.current?.setSystemMuted(true);
      },
      onClosed: () => {
        engineRef.current?.setSystemMuted(!getInitialAudioEnabled());
        engineRef.current?.resumeFromSystem();
      },
    }),
    []
  );

  const handleGarageToggle = useCallback(
    (open: boolean) => {
      setGarageOpen(open);
      engineRef.current?.setGaragePreview(open);
      if (!open) {
        handleRevertPreview();
      }
    },
    [handleRevertPreview]
  );

  const handleSetTimeOfDay = useCallback(
    (timeOfDay: TimeOfDay) => {
      engineRef.current?.setTimeOfDay(timeOfDay);
      updateSaveData({ ...saveDataRef.current, timeOfDay }, true);
    },
    [updateSaveData]
  );

  const handleSetGameMode = useCallback((mode: GameMode) => {
    engineRef.current?.setGameMode(mode);
  }, []);

  const handleSetLanguage = useCallback(
    (language: LanguageCode) => {
      updateSaveData({ ...saveDataRef.current, language }, true);
    },
    [updateSaveData]
  );

  const handleClaimDailyCrate = useCallback(() => {
    const current = saveDataRef.current;
    const today = getTodayKey();
    if (current.lastLoginDay === today) return;
    const streak = (current.dailyStreak ?? 0) + 1;
    const reward = getDailyCrateReward(streak);
    updateSaveData(
      {
        ...current,
        coins: current.coins + reward,
        dailyStreak: streak,
        lastLoginDay: today,
      },
      true
    );
    engineRef.current?.playGarageRev();
  }, [updateSaveData]);

  const handleTrialGarageItem = useCallback(
    async (kind: 'paint' | 'spoiler' | 'rim' | 'underglow', id: string) => {
      if (rewardAdLoading) return;
      setRewardAdLoading(true);
      try {
        const watched = await requestRewardedAd('garage_trial_1race', makeAdCallbacks());
        if (watched) {
          const cur = saveDataRef.current;
          const label =
            kind === 'paint'
              ? getPaintFinish(id as PaintFinishId).name
              : kind === 'spoiler'
                ? getSpoilerStyle(id as SpoilerStyleId).name
                : kind === 'rim'
                  ? getRimFinish(id as RimFinishId).name
                  : `${getUnderglowSpec(id as UnderglowId).name} Glow`;
          setTrialItem({ kind, id, label });
          engineRef.current?.applyCustomization({
            paintId: kind === 'paint' ? (id as PaintFinishId) : cur.equippedPaint,
            spoilerId: kind === 'spoiler' ? (id as SpoilerStyleId) : cur.equippedSpoiler,
            rimId: kind === 'rim' ? (id as RimFinishId) : cur.equippedRim,
            underglowId: kind === 'underglow' ? (id as UnderglowId) : cur.equippedUnderglow,
          });
          engineRef.current?.playBoltOnClick(kind);
        }
      } finally {
        setRewardAdLoading(false);
      }
    },
    [makeAdCallbacks, rewardAdLoading]
  );

  const handleWatchStartNitroAd = useCallback(async () => {
    if (startNitroReady || rewardAdLoading) return;
    setRewardAdLoading(true);
    try {
      const watched = await requestRewardedAd('start_full_nitro', makeAdCallbacks());
      if (watched) {
        setStartNitroReady(true);
        engineRef.current?.setStartWithFullNitro(true);
      }
    } finally {
      setRewardAdLoading(false);
    }
  }, [makeAdCallbacks, rewardAdLoading, startNitroReady]);

  const handleWatchReviveAd = useCallback(async () => {
    if (rewardAdLoading) return;
    setRewardAdLoading(true);
    try {
      const watched = await requestRewardedAd('revive_repair_keep_combo', makeAdCallbacks());
      if (watched) {
        engineRef.current?.reviveAndRepair();
      }
    } finally {
      setRewardAdLoading(false);
    }
  }, [makeAdCallbacks, rewardAdLoading]);

  const handleFinishArena = useCallback(() => {
    engineRef.current?.finishCurrentRun();
  }, []);

  const handleStartRace = useCallback(() => {
    if (touchControlsEnabled && document.fullscreenEnabled && !document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
    applyInput(INITIAL_INPUT);
    raceFinishHandledRef.current = false;
    maxAirTimeThisRunRef.current = 0;
    maxSpeedThisRunRef.current = 0;
    setLeaderboardStatus('idle');
    setRewardAdClaimed(false);
    setRewardAdLoading(false);
    setGarageOpen(false);
    engineRef.current?.setGaragePreview(false);
    // Apply trial item override for this race if active
    const cur = saveDataRef.current;
    engineRef.current?.applyCustomization({
      paintId: trialItem?.kind === 'paint' ? (trialItem.id as PaintFinishId) : cur.equippedPaint,
      spoilerId: trialItem?.kind === 'spoiler' ? (trialItem.id as SpoilerStyleId) : cur.equippedSpoiler,
      rimId: trialItem?.kind === 'rim' ? (trialItem.id as RimFinishId) : cur.equippedRim,
      underglowId: trialItem?.kind === 'underglow' ? (trialItem.id as UnderglowId) : cur.equippedUnderglow,
    });
    engineRef.current?.startRace();
    trackAnalyticsEvent('race_started', { level: telemetry.levelId, mode: telemetry.gameMode });
  }, [applyInput, telemetry.gameMode, telemetry.levelId, touchControlsEnabled, trialItem]);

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
    setStartNitroReady(false);
    setTrialItem(null);
    engineRef.current?.setStartWithFullNitro(false);
    const cur = saveDataRef.current;
    engineRef.current?.applyCustomization({
      paintId: cur.equippedPaint,
      spoilerId: cur.equippedSpoiler,
      rimId: cur.equippedRim,
      underglowId: cur.equippedUnderglow,
    });
    engineRef.current?.returnToMenu();
  }, []);

  const handleWatchRewardedAd = useCallback(async () => {
    if (rewardAdClaimed || rewardAdLoading || lastRaceCoins <= 0) return;
    setRewardAdLoading(true);
    try {
      const watched = await requestRewardedAd('double_coins_reward', makeAdCallbacks());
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
  }, [lastRaceCoins, makeAdCallbacks, rewardAdClaimed, rewardAdLoading, updateSaveData]);

  // Load progress before exposing the menu and apply the host's initial audio state.
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    let cancelled = false;
    const initialMuted = !getInitialAudioEnabled();

    const engine = new RacingEngine(container, {
      initialMuted,
      onRaceFrame: createRacePerformanceSampler(),
      maxPixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
      onFirstFrame: () => {
        setFirstFrameReady(true);
      },
      onStarCollected: (starId: string) => {
        const current = saveDataRef.current;
        const set = new Set<string>(current.collectedStarIds || []);
        if (set.has(starId)) return;
        set.add(starId);
        const allFound = set.size >= 12 && !current.starRewardUnlocked;
        const bonusCoins = allFound ? 2150 : 150;
        const unlockedPaints: PaintFinishId[] = allFound && !current.unlockedPaints.includes('emerald_carbon')
          ? [...current.unlockedPaints, 'emerald_carbon']
          : current.unlockedPaints;
        updateSaveData(
          {
            ...current,
            coins: current.coins + bonusCoins,
            collectedStarIds: Array.from(set),
            starRewardUnlocked: current.starRewardUnlocked || allFound,
            unlockedPaints,
          },
          true
        );
      },
      onTelemetry: (t) => {
        if (t.airTime > maxAirTimeThisRunRef.current) maxAirTimeThisRunRef.current = t.airTime;
        if (t.speedKmh > maxSpeedThisRunRef.current) maxSpeedThisRunRef.current = t.speedKmh;
        setTelemetry(t);
      },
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
    void checkAdBlockStatus();

    void loadSaveData().then((loaded) => {
      if (cancelled) return;
      const detectedLang = loaded.language || detectInitialLanguage(getBridgeLanguage());
      const normalized: GameSaveData = { ...loaded, language: detectedLang };
      setFirstRunCompletedFlag(Boolean(normalized.firstRunDone));
      engine.setUserMuted(normalized.muted);
      engine.setTimeOfDay(normalized.timeOfDay || 'day');
      engine.syncCollectedStars(normalized.collectedStarIds || []);
      engine.applyCustomization({
        paintId: normalized.equippedPaint,
        spoilerId: normalized.equippedSpoiler,
        rimId: normalized.equippedRim,
        underglowId: normalized.equippedUnderglow,
      });
      saveDataRef.current = normalized;
      saveLoadedRef.current = true;
      setSaveData(normalized);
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

  // Safe banners ONLY on Pause, Garage, and Results (never overlapping active gameplay)
  useEffect(() => {
    const showOnScreen =
      telemetry.phase === 'paused' ||
      telemetry.phase === 'finished' ||
      (telemetry.phase === 'menu' && garageOpen);
    if (showOnScreen) {
      showBannerSafe();
    } else {
      hideBannerSafe();
    }
  }, [garageOpen, telemetry.phase]);

  // Sequential Missions automatic completion tracker
  useEffect(() => {
    if (!saveLoaded || telemetry.phase !== 'racing' && telemetry.phase !== 'finished') return;
    const idx = saveDataRef.current.missionIndex ?? 0;
    if (missionAwardLockRef.current === idx) return;
    const mission = getMissionByIndex(idx);
    if (!mission) return;

    let done = false;
    if (mission.id === 'drift_300m' && telemetry.driftDistanceM >= 300) done = true;
    else if (mission.id === 'speed_280' && maxSpeedThisRunRef.current >= 280) done = true;
    else if (mission.id === 'near_miss_3' && telemetry.nearMissCount >= 3) done = true;
    else if (mission.id === 'air_time_2' && maxAirTimeThisRunRef.current >= 2.0) done = true;
    else if (
      mission.id === 'win_race' &&
      telemetry.phase === 'finished' &&
      !telemetry.isArena &&
      telemetry.gameMode === 'race' &&
      telemetry.position === 1
    ) {
      done = true;
    }

    if (done) {
      missionAwardLockRef.current = idx;
      const cur = saveDataRef.current;
      updateSaveData(
        {
          ...cur,
          missionIndex: idx + 1,
          missionProgress: 0,
          coins: cur.coins + mission.rewardCredits,
        },
        true
      );
      trackAnalyticsEvent('mission_completed', { mission: mission.id, reward: mission.rewardCredits });
    }
  }, [
    saveLoaded,
    telemetry.phase,
    telemetry.driftDistanceM,
    telemetry.nearMissCount,
    telemetry.isArena,
    telemetry.gameMode,
    telemetry.position,
    updateSaveData,
  ]);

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

    const isSolo =
      telemetry.isArena ||
      telemetry.gameMode === 'time_trial' ||
      telemetry.gameMode === 'trick' ||
      telemetry.gameMode === 'traffic' ||
      telemetry.gameMode === 'free_drive';
    const raceBonus = isSolo ? 0 : Math.max(1, 7 - telemetry.position) * 50;
    const earnedCoins =
      raceBonus +
      Math.round(telemetry.driftScore * 0.15) +
      Math.round(telemetry.airScore * 0.18) +
      Math.round(telemetry.nearMissScore * 0.25) +
      telemetry.ringsCollected * 25;
    const timeBonus = isSolo
      ? 0
      : Math.max(0, Math.round((180000 - telemetry.totalTimeMs) / 50));
    const positionScore = isSolo ? 0 : Math.max(1, 7 - telemetry.position) * 500;
    const totalScore =
      positionScore + telemetry.driftScore + telemetry.airScore + telemetry.nearMissScore + timeBonus;

    setLastRaceCoins(Math.max(25, earnedCoins));
    setLastRaceScore(totalScore);
    setRewardAdClaimed(false);
    setStartNitroReady(false);
    setTrialItem(null);
    engineRef.current?.setStartWithFullNitro(false);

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
      nearMissBest: Math.max(current.nearMissBest ?? 0, telemetry.nearMissCount),
      firstRunDone: true,
    };

    updateSaveData(nextSave, true);
    setFirstRunCompletedFlag(true);
    trackAnalyticsEvent('race_finished', {
      level: telemetry.levelId,
      mode: telemetry.gameMode,
      score: totalScore,
      nearMisses: telemetry.nearMissCount,
    });
    void submitLeaderboardScore(totalScore).then((status) => {
      setLeaderboardStatus(status);
    });
    requestInterstitialAd();
  }, [
    telemetry.phase,
    telemetry.position,
    telemetry.driftScore,
    telemetry.airScore,
    telemetry.nearMissScore,
    telemetry.nearMissCount,
    telemetry.bestDriftCombo,
    telemetry.ringsCollected,
    telemetry.isArena,
    telemetry.gameMode,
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
      if (code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight') return 'nitro';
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

      if (e.code === 'KeyB') {
        engineRef.current?.setManualSlowMo(true);
        return;
      }

      if (e.repeat) return;

      if (e.code === 'KeyC' || e.key === 'c' || e.key === 'C') {
        engineRef.current?.toggleCameraMode();
      } else if (e.code === 'KeyR') {
        engineRef.current?.triggerInstantReset();
      } else if (e.code === 'KeyY' && telemetry.showReviveCard && telemetry.reviveAvailable) {
        void handleWatchReviveAd();
      } else if (e.code === 'KeyP') {
        applyInput(INITIAL_INPUT);
        engineRef.current?.togglePause();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyB') {
        engineRef.current?.setManualSlowMo(false);
        return;
      }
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
  }, [applyInput, handleWatchReviveAd, telemetry.reviveAvailable, telemetry.showReviveCard]);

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
          startNitroReady={startNitroReady}
          trialLabel={trialItem?.label ?? null}
          touchControlsEnabled={touchControlsEnabled}
          trackOutline={trackOutline}
          minimapRef={minimapRef}
          onSelectLevel={handleSelectLevel}
          onUnlockLevelWithCoins={handleUnlockLevelWithCoins}
          onSelectOrBuyPaint={handleSelectOrBuyPaint}
          onSelectOrBuySpoiler={handleSelectOrBuySpoiler}
          onSelectOrBuyRim={handleSelectOrBuyRim}
          onSelectOrBuyUnderglow={handleSelectOrBuyUnderglow}
          onPreviewPaint={handlePreviewPaint}
          onPreviewSpoiler={handlePreviewSpoiler}
          onPreviewRim={handlePreviewRim}
          onPreviewUnderglow={handlePreviewUnderglow}
          onRevertPreview={handleRevertPreview}
          onGarageFocus={handleGarageFocus}
          onTrialGarageItem={handleTrialGarageItem}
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
          onSetTimeOfDay={handleSetTimeOfDay}
          onSetGameMode={handleSetGameMode}
          onSetLanguage={handleSetLanguage}
          onClaimDailyCrate={handleClaimDailyCrate}
          onWatchStartNitroAd={handleWatchStartNitroAd}
          onWatchReviveAd={handleWatchReviveAd}
          onDismissRevive={() => engineRef.current?.dismissReviveCard()}
          onInstantReset={() => engineRef.current?.triggerInstantReset()}
          onSlowMoHold={(active) => engineRef.current?.setManualSlowMo(active)}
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
