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
import { getCarSpec, getPaintFinish, getRimFinish, getSpoilerStyle, getUnderglowSpec } from './game/garage';
import { getDroneSpec } from './game/horizonHighway';
import { detectInitialLanguage } from './game/i18n';
import { getLevelsForMode } from './game/levels';
import type { FoundryDriftEventId, FoundryDriftSectionId } from './game/foundryDriftPark/layout';
import {
  getDailyCrateReward,
  getDailyObjectiveForDate,
  getMissionByIndex,
  getTodayKey,
  getUpgradeCost,
  getWeekKey,
  getWeeklyChallengeForWeek,
  evaluateDriftMedal,
  pickBetterMedal,
} from './game/missions';
import { emitTelemetry, emitTelemetryOnce, setTelemetryContext } from './game/telemetry';
import { preloadRacingDriver } from './game/racingDriver';
import loadingSunsetBg from './assets/images/loading_sunset_city_1798818511819.jpg';
import {
  CarId,
  ControlLayout,
  DroneId,
  GameMode,
  GarageFocusPart,
  GraphicsQuality,
  HudTelemetry,
  InputState,
  LanguageCode,
  LapCountOption,
  LevelId,
  MinimapRacerPoint,
  PaintFinishId,
  RimFinishId,
  ScreenTagProjection,
  SpoilerStyleId,
  TimeOfDay,
  UnderglowId,
  UpgradeKey,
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
  nextRingAngle: null,
  nextRingDist: null,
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
    extraPaths?: Array<Array<{ x: number; z: number }>>;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    finishLine: { x: number; z: number; heading: number };
  } | null>(null);

  const [saveData, setSaveData] = useState<GameSaveData>(DEFAULT_SAVE_DATA);
  const saveDataRef = useRef<GameSaveData>(DEFAULT_SAVE_DATA);
  const [saveLoaded, setSaveLoaded] = useState(false);
  const saveLoadedRef = useRef(false);
  const [firstFrameReady, setFirstFrameReady] = useState(false);
  const [engineReady, setEngineReady] = useState(false);
  const [driverReady, setDriverReady] = useState(false);
  const [initialLoadComplete, setInitialLoadComplete] = useState(false);
  const [loadingExiting, setLoadingExiting] = useState(false);
  const touchControlsEnabled = isTouchDevice();
  const rewardedAdsSupported = bridge.advertisement.isRewardedSupported;

  const [lastRaceCoins, setLastRaceCoins] = useState(0);
  const [lastRaceScore, setLastRaceScore] = useState(0);
  const [leaderboardStatus, setLeaderboardStatus] = useState<'idle' | 'submitted' | 'unavailable' | 'failed'>('idle');
  const [rewardAdClaimed, setRewardAdClaimed] = useState(false);
  const [rewardAdLoading, setRewardAdLoading] = useState(false);
  const [startNitroReady, setStartNitroReady] = useState(false);
  const [trialItem, setTrialItem] = useState<{ kind: 'car' | 'paint' | 'spoiler' | 'rim' | 'underglow'; id: string; label: string } | null>(null);
  const [garageOpen, setGarageOpen] = useState(false);
  const raceFinishHandledRef = useRef(false);
  const previousPhaseRef = useRef(INITIAL_TELEMETRY.phase);
  const missionAwardLockRef = useRef<number>(-1);
  const maxAirTimeThisRunRef = useRef(0);
  const maxSpeedThisRunRef = useRef(0);
  const sessionStartMsRef = useRef(Date.now());
  const runDistanceAccumRef = useRef(0);
  const [ftueHintFlags, setFtueHintFlags] = useState({ steered: false, drifted: false, boosted: false });
  const [lastEarnedMedal, setLastEarnedMedal] = useState<'none' | 'bronze' | 'silver' | 'gold'>('none');
  const [newBestBadge, setNewBestBadge] = useState<string | null>(null);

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

  const handleSelectLevel = useCallback((levelId: LevelId, modeOverride?: GameMode) => {
    if (!saveDataRef.current.unlockedLevels.includes(levelId)) return;
    const engine = engineRef.current;
    if (!engine) return;
    engine.setLevel(levelId, modeOverride);
    if (modeOverride) {
      setTelemetryContext({ gameMode: modeOverride });
      const cur = saveDataRef.current;
      if (cur.lastMode !== modeOverride) {
        updateSaveData({ ...cur, lastMode: modeOverride }, true);
      }
    }
    setTrackOutline(engine.getTrackOutline());
  }, [updateSaveData]);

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

  const buildCustomization = useCallback(
    (
      cur: GameSaveData,
      overrides?: Partial<{
        carId: CarId;
        paintId: PaintFinishId;
        spoilerId: SpoilerStyleId;
        rimId: RimFinishId;
        underglowId: UnderglowId;
      }>
    ) => ({
      carId: overrides?.carId ?? (trialItem?.kind === 'car' ? (trialItem.id as CarId) : cur.equippedCar),
      paintId: overrides?.paintId ?? (trialItem?.kind === 'paint' ? (trialItem.id as PaintFinishId) : cur.equippedPaint),
      spoilerId: overrides?.spoilerId ?? (trialItem?.kind === 'spoiler' ? (trialItem.id as SpoilerStyleId) : cur.equippedSpoiler),
      rimId: overrides?.rimId ?? (trialItem?.kind === 'rim' ? (trialItem.id as RimFinishId) : cur.equippedRim),
      underglowId: overrides?.underglowId ?? (trialItem?.kind === 'underglow' ? (trialItem.id as UnderglowId) : cur.equippedUnderglow),
    }),
    [trialItem]
  );

  const handleSelectOrBuyCar = useCallback(
    (id: CarId) => {
      const current = saveDataRef.current;
      const unlockedCars = current.unlockedCars || ['veloce_s7'];
      const unlocked = unlockedCars.includes(id);
      if (!unlocked) {
        const cost = getCarSpec(id).cost;
        if (current.coins < cost) return;
        const nextSave: GameSaveData = {
          ...current,
          coins: current.coins - cost,
          unlockedCars: [...unlockedCars, id],
          equippedCar: id,
        };
        if (trialItem?.kind === 'car') setTrialItem(null);
        updateSaveData(nextSave, true);
        engineRef.current?.applyCustomization(buildCustomization(nextSave, { carId: id }));
        engineRef.current?.playBoltOnClick('car');
        return;
      }
      if (trialItem?.kind === 'car') setTrialItem(null);
      const nextSave: GameSaveData = { ...current, equippedCar: id };
      updateSaveData(nextSave, true);
      engineRef.current?.applyCustomization(buildCustomization(nextSave, { carId: id }));
      engineRef.current?.playBoltOnClick('car');
    },
    [buildCustomization, trialItem, updateSaveData]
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
      engineRef.current?.applyCustomization(buildCustomization(nextSave, { paintId: id }));
      engineRef.current?.playBoltOnClick('paint');
    },
    [buildCustomization, updateSaveData]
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
        engineRef.current?.applyCustomization(buildCustomization(nextSave, { spoilerId: id }));
        engineRef.current?.playBoltOnClick('spoiler');
        return;
      }
      if (trialItem?.kind === 'spoiler') setTrialItem(null);
      const nextSave: GameSaveData = { ...current, equippedSpoiler: id };
      updateSaveData(nextSave, true);
      engineRef.current?.applyCustomization(buildCustomization(nextSave, { spoilerId: id }));
      engineRef.current?.playBoltOnClick('spoiler');
    },
    [buildCustomization, trialItem, updateSaveData]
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
        engineRef.current?.applyCustomization(buildCustomization(nextSave, { rimId: id }));
        engineRef.current?.playBoltOnClick('rim');
        return;
      }
      if (trialItem?.kind === 'rim') setTrialItem(null);
      const nextSave: GameSaveData = { ...current, equippedRim: id };
      updateSaveData(nextSave, true);
      engineRef.current?.applyCustomization(buildCustomization(nextSave, { rimId: id }));
      engineRef.current?.playBoltOnClick('rim');
    },
    [buildCustomization, trialItem, updateSaveData]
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
        engineRef.current?.applyCustomization(buildCustomization(nextSave, { underglowId: id }));
        engineRef.current?.playBoltOnClick('underglow');
        return;
      }
      if (trialItem?.kind === 'underglow') setTrialItem(null);
      const nextSave: GameSaveData = { ...current, equippedUnderglow: id };
      updateSaveData(nextSave, true);
      engineRef.current?.applyCustomization(buildCustomization(nextSave, { underglowId: id }));
      engineRef.current?.playBoltOnClick('underglow');
    },
    [buildCustomization, trialItem, updateSaveData]
  );

  const handlePreviewCar = useCallback(
    (id: CarId) => {
      engineRef.current?.applyCustomization(buildCustomization(saveDataRef.current, { carId: id }));
      engineRef.current?.playBoltOnClick('car');
    },
    [buildCustomization]
  );

  const handlePreviewPaint = useCallback(
    (id: PaintFinishId) => {
      engineRef.current?.applyCustomization(buildCustomization(saveDataRef.current, { paintId: id }));
      engineRef.current?.playBoltOnClick('paint');
    },
    [buildCustomization]
  );

  const handlePreviewSpoiler = useCallback(
    (id: SpoilerStyleId) => {
      engineRef.current?.applyCustomization(buildCustomization(saveDataRef.current, { spoilerId: id }));
      engineRef.current?.playBoltOnClick('spoiler');
    },
    [buildCustomization]
  );

  const handlePreviewRim = useCallback(
    (id: RimFinishId) => {
      engineRef.current?.applyCustomization(buildCustomization(saveDataRef.current, { rimId: id }));
      engineRef.current?.playBoltOnClick('rim');
    },
    [buildCustomization]
  );

  const handlePreviewUnderglow = useCallback(
    (id: UnderglowId) => {
      engineRef.current?.applyCustomization(buildCustomization(saveDataRef.current, { underglowId: id }));
      engineRef.current?.playBoltOnClick('underglow');
    },
    [buildCustomization]
  );

  const handleRevertPreview = useCallback(() => {
    engineRef.current?.applyCustomization(buildCustomization(saveDataRef.current));
  }, [buildCustomization]);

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
    const engine = engineRef.current;
    if (engine) {
      const compatible = getLevelsForMode(mode);
      const currentOk = compatible.some((l) => l.id === telemetry.levelId);
      if (!currentOk) {
        const nextLevel = compatible.find((l) => saveDataRef.current.unlockedLevels.includes(l.id)) ?? compatible[0];
        if (nextLevel) {
          engine.setLevel(nextLevel.id, mode);
          setTrackOutline(engine.getTrackOutline());
        } else {
          engine.setGameMode(mode);
        }
      } else {
        engine.setGameMode(mode);
        setTrackOutline(engine.getTrackOutline());
      }
    }
    setTelemetryContext({ gameMode: mode });
    trackAnalyticsEvent('mode_selected', { mode });
    const cur = saveDataRef.current;
    if (cur.lastMode !== mode) {
      updateSaveData({ ...cur, lastMode: mode }, true);
    }
  }, [telemetry.levelId, updateSaveData]);

  const handleSetFoundryDriftEvent = useCallback((eventId: FoundryDriftEventId) => {
    engineRef.current?.setFoundryDriftEvent(eventId);
  }, []);

  const handleSelectFoundryDriftSection = useCallback((section: FoundryDriftSectionId) => {
    engineRef.current?.respawnFoundryDriftSection(section);
  }, []);

  const handleSetControlLayout = useCallback((layout: ControlLayout) => {
    applyInput(INITIAL_INPUT);
    engineRef.current?.setControlLayout(layout);
    updateSaveData({ ...saveDataRef.current, controlLayout: layout }, true);
  }, [applyInput, updateSaveData]);

  const handleSetSteeringSensitivity = useCallback((value: number) => {
    const clamped = Math.max(0.6, Math.min(1.5, Number(value.toFixed(2))));
    engineRef.current?.setSteeringSensitivity(clamped);
    updateSaveData({ ...saveDataRef.current, steeringSensitivity: clamped }, true);
  }, [updateSaveData]);

  const handleSetReducedShake = useCallback((enabled: boolean) => {
    engineRef.current?.setReducedShake(enabled);
    updateSaveData({ ...saveDataRef.current, reducedShake: enabled }, true);
  }, [updateSaveData]);

  const handleSetGraphicsQuality = useCallback((preset: GraphicsQuality) => {
    engineRef.current?.setGraphicsQuality(preset);
    setTelemetryContext({ graphicsPreset: preset });
    trackAnalyticsEvent('graphics_quality_changed', { preset, source: 'user' });
    updateSaveData({ ...saveDataRef.current, graphicsQuality: preset }, true);
  }, [updateSaveData]);

  const handleBuyUpgrade = useCallback((key: UpgradeKey) => {
    const cur = saveDataRef.current;
    const currentLevel = cur.upgrades[key] ?? 0;
    const cost = getUpgradeCost(key, currentLevel);
    if (cost === null || cur.coins < cost) return;
    const nextUpgrades = { ...cur.upgrades, [key]: currentLevel + 1 };
    const nextSave: GameSaveData = {
      ...cur,
      coins: cur.coins - cost,
      upgrades: nextUpgrades,
    };
    updateSaveData(nextSave, true);
    engineRef.current?.setUpgrades(nextUpgrades);
    engineRef.current?.playBoltOnClick('car');
    trackAnalyticsEvent('vehicle_upgraded', { upgrade: key, level: currentLevel + 1, cost });
  }, [updateSaveData]);

  const handleClaimDailyObjective = useCallback(() => {
    const cur = saveDataRef.current;
    const today = getTodayKey();
    const spec = getDailyObjectiveForDate(today);
    if (cur.dailyObjectiveDate === today && cur.dailyObjectiveClaimed) return;
    const progress = cur.dailyObjectiveDate === today ? cur.dailyObjectiveProgress : 0;
    if (progress < spec.target) return;
    updateSaveData(
      {
        ...cur,
        coins: cur.coins + spec.rewardCredits,
        dailyObjectiveDate: today,
        dailyObjectiveClaimed: true,
      },
      true
    );
    engineRef.current?.playGarageRev();
    trackAnalyticsEvent('daily_objective_claimed', { objective: spec.id, reward: spec.rewardCredits });
  }, [updateSaveData]);

  const handleSetTotalLaps = useCallback((laps: LapCountOption) => {
    engineRef.current?.setTotalLaps(laps);
    updateSaveData({ ...saveDataRef.current, totalLaps: laps }, true);
  }, [updateSaveData]);

  const handleSetDriftAssist = useCallback((enabled: boolean) => {
    engineRef.current?.setDriftAssist(enabled);
    updateSaveData({ ...saveDataRef.current, driftAssist: enabled }, true);
  }, [updateSaveData]);

  const handleSelectOrBuyDrone = useCallback((id: DroneId) => {
    const cur = saveDataRef.current;
    const unlocked = cur.unlockedDrones || ['none'];
    if (!unlocked.includes(id)) {
      const cost = getDroneSpec(id).cost;
      if (cur.coins < cost) return;
      const nextSave: GameSaveData = {
        ...cur,
        coins: cur.coins - cost,
        unlockedDrones: [...unlocked, id],
        equippedDrone: id,
      };
      updateSaveData(nextSave, true);
      engineRef.current?.setEquippedDrone(id);
      engineRef.current?.playBoltOnClick('car');
      trackAnalyticsEvent('drone_unlocked', { drone: id, cost });
      return;
    }
    updateSaveData({ ...cur, equippedDrone: id }, true);
    engineRef.current?.setEquippedDrone(id);
    engineRef.current?.playBoltOnClick('spoiler');
  }, [updateSaveData]);

  const handleRepairVehicle = useCallback(() => {
    engineRef.current?.repairVehicle();
    engineRef.current?.playBoltOnClick('rim');
  }, []);

  const handleClaimWeeklyChallenge = useCallback(() => {
    const cur = saveDataRef.current;
    const week = getWeekKey();
    const spec = getWeeklyChallengeForWeek(week);
    if (cur.weeklyChallengeKey === week && cur.weeklyChallengeClaimed) return;
    const progress = cur.weeklyChallengeKey === week ? (cur.weeklyChallengeProgress ?? 0) : 0;
    if (progress < spec.target) return;
    updateSaveData(
      {
        ...cur,
        coins: cur.coins + spec.rewardCredits,
        weeklyChallengeKey: week,
        weeklyChallengeClaimed: true,
      },
      true
    );
    engineRef.current?.playGarageRev();
    trackAnalyticsEvent('weekly_challenge_claimed', { challenge: spec.id, reward: spec.rewardCredits });
  }, [updateSaveData]);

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
    async (kind: 'car' | 'paint' | 'spoiler' | 'rim' | 'underglow', id: string) => {
      if (rewardAdLoading) return;
      setRewardAdLoading(true);
      try {
        const watched = await requestRewardedAd('garage_trial_1race', makeAdCallbacks());
        if (watched) {
          const cur = saveDataRef.current;
          const label =
            kind === 'car'
              ? getCarSpec(id as CarId).name
              : kind === 'paint'
                ? getPaintFinish(id as PaintFinishId).name
                : kind === 'spoiler'
                  ? getSpoilerStyle(id as SpoilerStyleId).name
                  : kind === 'rim'
                    ? getRimFinish(id as RimFinishId).name
                    : `${getUnderglowSpec(id as UnderglowId).name} Glow`;
          setTrialItem({ kind, id, label });
          engineRef.current?.applyCustomization({
            carId: kind === 'car' ? (id as CarId) : cur.equippedCar,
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
    setLastEarnedMedal('none');
    setNewBestBadge(null);
    setGarageOpen(false);
    engineRef.current?.setGaragePreview(false);
    // Apply trial item override for this race if active
    engineRef.current?.applyCustomization(buildCustomization(saveDataRef.current));
    engineRef.current?.startRace();
    setTelemetryContext({ gameMode: telemetry.gameMode });
    trackAnalyticsEvent('race_started', { level: telemetry.levelId, mode: telemetry.gameMode });
  }, [applyInput, buildCustomization, telemetry.gameMode, telemetry.levelId, touchControlsEnabled]);

  const handleNextLevel = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const compatible = getLevelsForMode(telemetry.gameMode).filter((l) =>
      saveDataRef.current.unlockedLevels.includes(l.id)
    );
    if (compatible.length === 0) return;
    const idx = compatible.findIndex((l) => l.id === telemetry.levelId);
    const next = compatible[(idx + 1) % compatible.length];
    raceFinishHandledRef.current = false;
    setLeaderboardStatus('idle');
    setRewardAdClaimed(false);
    setRewardAdLoading(false);
    engine.setLevel(next.id, telemetry.gameMode);
    setTrackOutline(engine.getTrackOutline());
    engine.startRace(next.id);
  }, [telemetry.gameMode, telemetry.levelId]);

  const handleReturnToMenu = useCallback(() => {
    if (previousPhaseRef.current === 'racing' || previousPhaseRef.current === 'paused') {
      trackAnalyticsEvent('race_abandoned', { level: telemetry.levelId, mode: telemetry.gameMode });
    }
    raceFinishHandledRef.current = false;
    setLeaderboardStatus('idle');
    setRewardAdClaimed(false);
    setRewardAdLoading(false);
    setStartNitroReady(false);
    setTrialItem(null);
    engineRef.current?.setStartWithFullNitro(false);
    const cur = saveDataRef.current;
    engineRef.current?.applyCustomization({
      carId: cur.equippedCar,
      paintId: cur.equippedPaint,
      spoilerId: cur.equippedSpoiler,
      rimId: cur.equippedRim,
      underglowId: cur.equippedUnderglow,
    });
    engineRef.current?.returnToMenu();
  }, [telemetry.gameMode, telemetry.levelId]);

  const handleWatchRewardedAd = useCallback(async () => {
    if (rewardAdClaimed || rewardAdLoading || lastRaceCoins <= 0) return;
    setRewardAdLoading(true);
    try {
      const watched = await requestRewardedAd('double_coins_reward', makeAdCallbacks());
      if (watched) {
        const current = saveDataRef.current;
        const firstReward = !current.firstRewardGranted;
        const nextSave: GameSaveData = {
          ...current,
          coins: current.coins + lastRaceCoins,
          firstRewardGranted: true,
        };
        updateSaveData(nextSave, true);
        if (firstReward) {
          emitTelemetryOnce('first_reward', { placement: 'double_coins_reward' });
        }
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
      touchDevice: touchControlsEnabled,
      onRaceFrame: createRacePerformanceSampler(),
      maxPixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
      onFirstFrame: () => {
        setFirstFrameReady(true);
      },
      onQualityAutoScaled: (preset) => {
        setTelemetryContext({ graphicsPreset: preset });
        trackAnalyticsEvent('graphics_quality_changed', { preset, source: 'auto_scale' });
        updateSaveData({ ...saveDataRef.current, graphicsQuality: preset }, true);
      },
      onMilestone: (kind) => {
        emitTelemetryOnce(kind);
        if (kind === 'first_input') {
          emitTelemetryOnce('first_drive');
          setFtueHintFlags((prev) => ({ ...prev, steered: true }));
        } else if (kind === 'first_drift') {
          setFtueHintFlags((prev) => ({ ...prev, drifted: true }));
        } else if (kind === 'first_nitro') {
          setFtueHintFlags((prev) => ({ ...prev, boosted: true }));
        }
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
        const trucks = engineRef.current?.getFoundryMinimapTrucks();
        minimapRef.current?.drawRacers(pts, trucks);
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
    setEngineReady(true);
    setTrackOutline(engine.getTrackOutline());
    void preloadRacingDriver()
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setDriverReady(true);
      });
    void checkAdBlockStatus();

    void loadSaveData().then((loaded) => {
      if (cancelled) return;
      const detectedLang = loaded.language || detectInitialLanguage(getBridgeLanguage());
      const normalized: GameSaveData = { ...loaded, language: detectedLang };
      setFirstRunCompletedFlag(Boolean(normalized.firstRunDone));
      engine.setUserMuted(normalized.muted);
      engine.setTimeOfDay(normalized.timeOfDay || 'day');
      engine.setControlLayout(normalized.controlLayout || 'casual');
      engine.setSteeringSensitivity(normalized.steeringSensitivity ?? 1.0);
      engine.setReducedShake(Boolean(normalized.reducedShake));
      engine.setUpgrades(normalized.upgrades);
      engine.setTotalLaps(normalized.totalLaps ?? 3);
      engine.setDriftAssist(normalized.driftAssist ?? true);
      engine.setEquippedDrone(normalized.equippedDrone ?? 'none');
      if (normalized.graphicsQuality) {
        engine.setGraphicsQuality(normalized.graphicsQuality);
        setTelemetryContext({ graphicsPreset: normalized.graphicsQuality });
      }
      // Restore preferred mode and ensure starting track matches mode
      const preferredMode: GameMode = normalized.lastMode || 'race';
      const compatible = getLevelsForMode(preferredMode);
      const startTrack = compatible.find((l) => normalized.unlockedLevels.includes(l.id)) ?? compatible[0];
      if (startTrack) {
        engine.setLevel(startTrack.id, preferredMode);
        setTrackOutline(engine.getTrackOutline());
      } else {
        engine.setGameMode(preferredMode);
      }
      setTelemetryContext({ gameMode: preferredMode });
      engine.syncCollectedStars(normalized.collectedStarIds || []);
      engine.applyCustomization({
        carId: normalized.equippedCar || 'veloce_s7',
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
      const sessionSec = Math.round((Date.now() - sessionStartMsRef.current) / 1000);
      if (sessionSec > 3) {
        emitTelemetry('session_duration', { seconds: sessionSec });
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, [applyInput, touchControlsEnabled, updateSaveData]);

  // Signal readiness only when the loaded menu is visible and interactive.
  useEffect(() => {
    if (firstFrameReady && saveLoaded && telemetry.phase === 'menu') {
      notifyGameReady();
    }
  }, [firstFrameReady, saveLoaded, telemetry.phase]);

  // Smooth one-shot exit transition from initial cinematic loading screen.
  // Never triggers again when returning home from a race or mode.
  const allInitialMilestonesReady = saveLoaded && engineReady && driverReady && firstFrameReady;
  useEffect(() => {
    if (!allInitialMilestonesReady || initialLoadComplete) return;
    setLoadingExiting(true);
    const timer = window.setTimeout(() => {
      setInitialLoadComplete(true);
    }, 440);
    return () => window.clearTimeout(timer);
  }, [allInitialMilestonesReady, initialLoadComplete]);

  // Safety ceiling so a slow driver GLB fetch never traps the player on loading screen
  useEffect(() => {
    if (driverReady) return;
    const fallback = window.setTimeout(() => setDriverReady(true), 4500);
    return () => window.clearTimeout(fallback);
  }, [driverReady]);

  useEffect(() => {
    const previousPhase = previousPhaseRef.current;
    if (telemetry.phase === 'countdown') {
      sendLifecycleMessage('level_started', telemetry.levelId);
    } else if (telemetry.phase === 'racing' && previousPhase !== 'racing') {
      sendLifecycleMessage('gameplay_started', telemetry.levelId);
      if (previousPhase === 'paused') {
        sendLifecycleMessage('level_resumed', telemetry.levelId);
      }
    } else if (telemetry.phase === 'paused') {
      sendLifecycleMessage('gameplay_stopped', telemetry.levelId);
      sendLifecycleMessage('level_paused', telemetry.levelId);
    } else if (telemetry.phase === 'finished') {
      sendLifecycleMessage('gameplay_stopped', telemetry.levelId);
      sendLifecycleMessage('level_completed', telemetry.levelId);
    } else if (telemetry.phase === 'menu' && (previousPhase === 'racing' || previousPhase === 'paused')) {
      sendLifecycleMessage('gameplay_stopped', telemetry.levelId);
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
      telemetry.gameMode === 'drift' ||
      telemetry.gameMode === 'adventure' ||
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

    const runDistM = Math.max(0, Math.round(telemetry.distanceM ?? 0));
    runDistanceAccumRef.current += runDistM;

    const current = saveDataRef.current;
    const todayKey = getTodayKey();
    const dailySpec = getDailyObjectiveForDate(todayKey);
    const prevDailyProgress = current.dailyObjectiveDate === todayKey ? current.dailyObjectiveProgress : 0;
    const prevDailyClaimed = current.dailyObjectiveDate === todayKey ? current.dailyObjectiveClaimed : false;
    let nextDailyProgress = prevDailyProgress;
    if (dailySpec.id === 'near_miss') {
      nextDailyProgress = Math.max(prevDailyProgress, telemetry.nearMissCount);
    } else if (dailySpec.id === 'drift_m') {
      nextDailyProgress = Math.max(prevDailyProgress, telemetry.driftDistanceM);
    } else if (dailySpec.id === 'distance_m') {
      nextDailyProgress = Math.max(prevDailyProgress, runDistanceAccumRef.current);
    } else if (dailySpec.id === 'drift_score') {
      nextDailyProgress = Math.max(prevDailyProgress, telemetry.driftScore);
    }

    const weekKey = getWeekKey();
    const weeklySpec = getWeeklyChallengeForWeek(weekKey);
    const prevWeeklyProgress = current.weeklyChallengeKey === weekKey ? (current.weeklyChallengeProgress ?? 0) : 0;
    const prevWeeklyClaimed = current.weeklyChallengeKey === weekKey ? Boolean(current.weeklyChallengeClaimed) : false;
    let nextWeeklyProgress = prevWeeklyProgress;
    if (weeklySpec.id === 'distance_m') {
      nextWeeklyProgress = prevWeeklyProgress + runDistM;
    } else if (weeklySpec.id === 'drift_score') {
      nextWeeklyProgress = prevWeeklyProgress + telemetry.driftScore;
    } else if (weeklySpec.id === 'near_miss') {
      nextWeeklyProgress = prevWeeklyProgress + telemetry.nearMissCount;
    }

    const nextUnlockedSet = new Set<LevelId>(current.unlockedLevels);
    nextUnlockedSet.add(4);
    if (!telemetry.isArena && telemetry.levelId < 3) {
      nextUnlockedSet.add((telemetry.levelId + 1) as LevelId);
    }
    const unlockedLevels = Array.from(nextUnlockedSet).sort((a, b) => a - b) as LevelId[];

    // Track Drift Challenge medal (pro drift & trick modes)
    const earnedMedal =
      telemetry.gameMode === 'trick' || telemetry.gameMode === 'drift'
        ? evaluateDriftMedal(telemetry.levelId, telemetry.gameMode === 'drift' ? telemetry.driftScore : totalScore)
        : 'none';
    setLastEarnedMedal(earnedMedal);
    const medalKey = String(telemetry.levelId);
    const prevMedal = current.driftChallengeMedals?.[medalKey] ?? 'none';
    const nextMedals = {
      ...(current.driftChallengeMedals ?? {}),
      [medalKey]: pickBetterMedal(prevMedal, earnedMedal),
    };

    const nextTrafficBest =
      telemetry.gameMode === 'traffic'
        ? Math.max(current.trafficBestDistanceM ?? 0, runDistM)
        : current.trafficBestDistanceM ?? 0;

    const nextHorizonBest =
      telemetry.gameMode === 'adventure'
        ? Math.max(current.horizonBestDistanceM ?? 0, runDistM)
        : current.horizonBestDistanceM ?? 0;

    let bestLabel: string | null = null;
    if (telemetry.gameMode === 'traffic' && runDistM > (current.trafficBestDistanceM ?? 0) && runDistM >= 50) {
      bestLabel = `New Distance Record: ${runDistM.toLocaleString()}m`;
    } else if (
      telemetry.gameMode === 'adventure' &&
      runDistM > (current.horizonBestDistanceM ?? 0) &&
      runDistM >= 100
    ) {
      bestLabel = `New Horizon Record: ${runDistM.toLocaleString()}m`;
    } else if (totalScore > current.bestScore && totalScore > 0) {
      bestLabel = 'New Personal Best Score!';
    }
    setNewBestBadge(bestLabel);

    const nextSave: GameSaveData = {
      ...current,
      unlockedLevels,
      coins: current.coins + Math.max(25, earnedCoins),
      bestScore: Math.max(current.bestScore, totalScore),
      bestDriftCombo: Math.max(current.bestDriftCombo, telemetry.bestDriftCombo),
      bestAirScore: Math.max(current.bestAirScore, telemetry.airScore),
      nearMissBest: Math.max(current.nearMissBest ?? 0, telemetry.nearMissCount),
      trafficBestDistanceM: nextTrafficBest,
      horizonBestDistanceM: nextHorizonBest,
      driftChallengeMedals: nextMedals,
      dailyObjectiveDate: todayKey,
      dailyObjectiveProgress: nextDailyProgress,
      dailyObjectiveClaimed: prevDailyClaimed,
      weeklyChallengeKey: weekKey,
      weeklyChallengeProgress: nextWeeklyProgress,
      weeklyChallengeClaimed: prevWeeklyClaimed,
      firstRunDone: true,
    };

    updateSaveData(nextSave, true);
    setFirstRunCompletedFlag(true);
    trackAnalyticsEvent('race_completed', {
      level: telemetry.levelId,
      mode: telemetry.gameMode,
      score: totalScore,
      distance_m: runDistM,
      near_misses: telemetry.nearMissCount,
    });
    trackAnalyticsEvent('race_finished', {
      level: telemetry.levelId,
      mode: telemetry.gameMode,
      score: totalScore,
      nearMisses: telemetry.nearMissCount,
    });
    void submitLeaderboardScore(totalScore).then((status) => {
      setLeaderboardStatus(status);
    });
    requestInterstitialAd('race_finished');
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
    telemetry.distanceM,
    telemetry.driftDistanceM,
    telemetry.driftCleanRun,
    telemetry.damageStage,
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
      } else if (telemetry.isArena && telemetry.phase === 'racing' && e.code === 'Digit1') {
        engineRef.current?.respawnFoundrySector('yard');
      } else if (telemetry.isArena && telemetry.phase === 'racing' && e.code === 'Digit2') {
        engineRef.current?.respawnFoundrySector('mid');
      } else if (telemetry.isArena && telemetry.phase === 'racing' && e.code === 'Digit3') {
        engineRef.current?.respawnFoundrySector('sky');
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
  }, [applyInput, handleWatchReviveAd, telemetry.isArena, telemetry.phase, telemetry.reviveAvailable, telemetry.showReviveCard]);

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

      {saveLoaded && firstFrameReady && (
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
          onSelectOrBuyCar={handleSelectOrBuyCar}
          onSelectOrBuyPaint={handleSelectOrBuyPaint}
          onSelectOrBuySpoiler={handleSelectOrBuySpoiler}
          onSelectOrBuyRim={handleSelectOrBuyRim}
          onSelectOrBuyUnderglow={handleSelectOrBuyUnderglow}
          onPreviewCar={handlePreviewCar}
          onPreviewPaint={handlePreviewPaint}
          onPreviewSpoiler={handlePreviewSpoiler}
          onPreviewRim={handlePreviewRim}
          onPreviewUnderglow={handlePreviewUnderglow}
          onRevertPreview={handleRevertPreview}
          onGarageFocus={handleGarageFocus}
          onTrialGarageItem={handleTrialGarageItem}
          onGarageToggle={handleGarageToggle}
          onShowroomMode={(mode) => engineRef.current?.setShowroomMode(mode)}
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
          onSelectFoundrySector={(sector) => engineRef.current?.respawnFoundrySector(sector)}
          onSetFoundryDriftEvent={handleSetFoundryDriftEvent}
          onSelectFoundryDriftSection={handleSelectFoundryDriftSection}
          onShowroomPreset={(preset) => engineRef.current?.setShowroomCameraPreset(preset)}
          onSetGraphicsQuality={handleSetGraphicsQuality}
          onSetControlLayout={handleSetControlLayout}
          onSetSteeringSensitivity={handleSetSteeringSensitivity}
          onSetReducedShake={handleSetReducedShake}
          onBuyUpgrade={handleBuyUpgrade}
          onClaimDailyObjective={handleClaimDailyObjective}
          onSetTotalLaps={handleSetTotalLaps}
          onSetDriftAssist={handleSetDriftAssist}
          onSelectOrBuyDrone={handleSelectOrBuyDrone}
          onRepairVehicle={handleRepairVehicle}
          onClaimWeeklyChallenge={handleClaimWeeklyChallenge}
          ftueHintFlags={ftueHintFlags}
          lastEarnedMedal={lastEarnedMedal}
          newBestBadge={newBestBadge}
          onSlowMoHold={(active) => engineRef.current?.setManualSlowMo(active)}
          onWatchRewardedAd={handleWatchRewardedAd}
          onInputChange={applyInput}
        />
      )}

      {!initialLoadComplete && (() => {
        const realProgress =
          (saveLoaded ? 28 : 10) +
          (engineReady ? 26 : 0) +
          (driverReady ? 24 : 0) +
          (firstFrameReady ? 22 : 0);
        const statusLabel = !saveLoaded
          ? 'Loading driver profile'
          : !engineReady
            ? 'Building sunset garage'
            : !driverReady
              ? 'Loading racing driver'
              : !firstFrameReady
                ? 'Rendering first frame'
                : 'Ready to drive';
        return (
          <div
            className={`fixed inset-0 z-50 flex flex-col justify-between overflow-hidden bg-[#080B10] text-[#F0F2F5] ${
              loadingExiting ? 'vdp-load-exit' : ''
            }`}
            role="status"
            aria-label={`Loading Velocity Drift Pro, ${realProgress}%`}
          >
            {/* Full-bleed cinematic sunset city artwork with subtle Ken Burns motion */}
            <img
              src={loadingSunsetBg}
              alt=""
              className="vdp-load-bg pointer-events-none absolute inset-0 w-full h-full object-cover object-center"
            />
            {/* Measured atmospheric scrim for razor-sharp branding & golden progress bar */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#080b10]/70 via-[#080b10]/18 to-[#080b10]/90"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#080b10]/75 via-transparent to-[#080b10]/45"
            />

            {/* Top-left motorsport brand lockup */}
            <div className="relative z-10 p-6 sm:p-10 md:p-12">
              <div className="inline-flex items-center gap-3">
                <span className="inline-block w-1.5 h-10 sm:h-12 bg-[#FFBE0B] -skew-x-12 shadow-[0_0_20px_rgba(255,190,11,0.55)]" aria-hidden="true" />
                <div>
                  <h1 className="font-display italic font-black uppercase tracking-[0.06em] text-3xl sm:text-5xl md:text-6xl leading-none text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.65)]">
                    Velocity <span className="text-[#FFBE0B]">Drift</span> Pro
                  </h1>
                  <div className="mt-1.5 text-[11px] sm:text-xs font-display font-bold uppercase tracking-[0.32em] text-slate-200/90 drop-shadow">
                    Street &amp; Track Motorsport
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom sleek golden loading bar driven strictly by real initialization progress */}
            <div className="relative z-10 px-6 sm:px-10 md:px-12 pb-8 sm:pb-11 max-w-2xl w-full mx-auto">
              <div className="flex items-end justify-between gap-4 mb-2.5">
                <span className="font-display italic font-bold uppercase tracking-[0.18em] text-xs sm:text-sm text-slate-200 drop-shadow">
                  {statusLabel}
                </span>
                <span className="font-mono-hud font-bold text-sm sm:text-base text-[#FFBE0B] tabular-nums drop-shadow">
                  {realProgress}%
                </span>
              </div>
              <div className="h-[5px] w-full rounded-full bg-white/15 overflow-hidden border border-white/15 shadow-[0_0_20px_rgba(0,0,0,0.65)]">
                <div
                  className="h-full w-full origin-left bg-gradient-to-r from-[#ff8800] via-[#ffbe0b] to-[#ffe680] shadow-[0_0_18px_rgba(255,190,11,0.85)] transition-transform duration-300 ease-out"
                  style={{ transform: `scaleX(${realProgress / 100})` }}
                />
              </div>
            </div>
          </div>
        );
      })()}
    </main>
  );
}
