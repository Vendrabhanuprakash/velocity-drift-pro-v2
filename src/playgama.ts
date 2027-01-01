import { version } from '../package.json';
import {
  CarId,
  CarUpgrades,
  ControlLayout,
  DriftMedal,
  DroneId,
  GameMode,
  GraphicsQuality,
  LanguageCode,
  LapCountOption,
  LevelId,
  PaintFinishId,
  RimFinishId,
  SpoilerStyleId,
  TimeOfDay,
  UnderglowId,
} from './types/racing';
import { CAR_ROSTER, PAINT_FINISHES, RIM_FINISHES, SPOILER_STYLES, UNDERGLOW_COLORS } from './game/garage';
import { DEFAULT_UPGRADES } from './game/missions';
import { emitTelemetry, markGameReadyLoadMs, type TelemetryEventName } from './game/telemetry';

export interface GameSaveData {
  unlockedLevels: LevelId[];
  coins: number;
  bestScore: number;
  muted: boolean;
  oneHanded: boolean;
  unlockedCars: CarId[];
  equippedCar: CarId;
  unlockedPaints: PaintFinishId[];
  equippedPaint: PaintFinishId;
  unlockedSpoilers: SpoilerStyleId[];
  equippedSpoiler: SpoilerStyleId;
  unlockedRims: RimFinishId[];
  equippedRim: RimFinishId;
  unlockedUnderglows: UnderglowId[];
  equippedUnderglow: UnderglowId;
  bestDriftCombo: number;
  bestAirScore: number;
  timeOfDay: TimeOfDay;
  language: LanguageCode;
  collectedStarIds: string[];
  missionIndex: number;
  missionProgress: number;
  dailyStreak: number;
  lastLoginDay: string;
  firstRunDone: boolean;
  starRewardUnlocked: boolean;
  nearMissBest: number;
  lastMode: GameMode;
  graphicsQuality?: GraphicsQuality;
  controlLayout: ControlLayout;
  steeringSensitivity: number;
  reducedShake: boolean;
  upgrades: CarUpgrades;
  trafficBestDistanceM: number;
  driftChallengeMedals: Record<string, DriftMedal>;
  dailyObjectiveDate: string;
  dailyObjectiveProgress: number;
  dailyObjectiveClaimed: boolean;
  firstRewardGranted: boolean;
  totalLaps: LapCountOption;
  driftAssist: boolean;
  equippedDrone: DroneId;
  unlockedDrones: DroneId[];
  horizonBestDistanceM: number;
  weeklyChallengeKey: string;
  weeklyChallengeProgress: number;
  weeklyChallengeClaimed: boolean;
}

export const DEFAULT_SAVE_DATA: GameSaveData = {
  unlockedLevels: [1, 4, 5, 6, 7, 8, 9],
  coins: 0,
  bestScore: 0,
  muted: false,
  oneHanded: false,
  unlockedCars: ['veloce_s7'],
  equippedCar: 'veloce_s7',
  unlockedPaints: ['liquid_silver', 'midnight_blue'],
  equippedPaint: 'midnight_blue',
  unlockedSpoilers: ['gt_wing'],
  equippedSpoiler: 'gt_wing',
  unlockedRims: ['gunmetal'],
  equippedRim: 'gunmetal',
  unlockedUnderglows: ['none'],
  equippedUnderglow: 'none',
  bestDriftCombo: 0,
  bestAirScore: 0,
  timeOfDay: 'day',
  language: 'en',
  collectedStarIds: [],
  missionIndex: 0,
  missionProgress: 0,
  dailyStreak: 0,
  lastLoginDay: '',
  firstRunDone: false,
  starRewardUnlocked: false,
  nearMissBest: 0,
  lastMode: 'race',
  controlLayout: 'casual',
  steeringSensitivity: 1.0,
  reducedShake: false,
  upgrades: { ...DEFAULT_UPGRADES },
  trafficBestDistanceM: 0,
  driftChallengeMedals: {},
  dailyObjectiveDate: '',
  dailyObjectiveProgress: 0,
  dailyObjectiveClaimed: false,
  firstRewardGranted: false,
  totalLaps: 3,
  driftAssist: true,
  equippedDrone: 'none',
  unlockedDrones: ['none'],
  horizonBestDistanceM: 0,
  weeklyChallengeKey: '',
  weeklyChallengeProgress: 0,
  weeklyChallengeClaimed: false,
};

const SAVE_KEY = 'velocity_drift_pro_save_v1';
const VALID_CARS = new Set<CarId>(CAR_ROSTER.map((c) => c.id));
const VALID_PAINTS = new Set<PaintFinishId>(PAINT_FINISHES.map((p) => p.id));
const VALID_SPOILERS = new Set<SpoilerStyleId>(SPOILER_STYLES.map((s) => s.id));
const VALID_RIMS = new Set<RimFinishId>(RIM_FINISHES.map((r) => r.id));
const VALID_UNDERGLOWS = new Set<UnderglowId>(UNDERGLOW_COLORS.map((u) => u.id));
const VALID_LANGS = new Set<LanguageCode>(['en', 'es', 'pt', 'ru', 'tr', 'de', 'id']);
const VALID_MODES = new Set<GameMode>(['race', 'time_trial', 'drift', 'adventure', 'trick', 'traffic', 'free_drive']);
const VALID_QUALITY = new Set<GraphicsQuality>(['low', 'medium', 'high', 'ultra']);
const VALID_MEDALS = new Set<DriftMedal>(['none', 'bronze', 'silver', 'gold']);
const VALID_DRONES = new Set<DroneId>(['none', 'scout', 'slipstream', 'magnet']);
const VALID_LEVELS = new Set<number>([1, 2, 3, 4, 5, 6, 7, 8, 9]);
const ALWAYS_UNLOCKED_LEVELS: LevelId[] = [1, 4, 5, 6, 7, 8, 9];
export const INTERSTITIAL_COOLDOWN_MS = 120_000;
export const INTERSTITIAL_MIN_SESSION_MS = 45_000;

let gameReadySent = false;
let rewardedRequestActive = false;
let skipNextInterstitial = false;
let firstRunCompleted = false;
let lastBannerShowMs = 0;
let lastInterstitialShowMs = 0;
let sessionStartMs = Date.now();
let adBlockDetected = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function sanitizeSaveData(value: unknown): GameSaveData {
  if (!isRecord(value)) return { ...DEFAULT_SAVE_DATA, upgrades: { ...DEFAULT_UPGRADES }, driftChallengeMedals: {} };

  const unlockedLevels: LevelId[] = Array.isArray(value.unlockedLevels)
    ? Array.from(
        new Set(
          value.unlockedLevels.filter(
            (level): level is LevelId => typeof level === 'number' && VALID_LEVELS.has(level)
          )
        )
      )
    : [...ALWAYS_UNLOCKED_LEVELS];

  for (const id of ALWAYS_UNLOCKED_LEVELS) {
    if (!unlockedLevels.includes(id)) unlockedLevels.push(id);
  }
  unlockedLevels.sort((a, b) => a - b);

  const unlockedPaints: PaintFinishId[] = Array.isArray(value.unlockedPaints)
    ? Array.from(
        new Set(
          value.unlockedPaints.filter((id): id is PaintFinishId =>
            typeof id === 'string' && VALID_PAINTS.has(id as PaintFinishId)
          )
        )
      )
    : ['liquid_silver', 'midnight_blue'];
  if (!unlockedPaints.includes('liquid_silver')) unlockedPaints.unshift('liquid_silver');
  if (!unlockedPaints.includes('midnight_blue')) unlockedPaints.push('midnight_blue');

  const equippedPaint: PaintFinishId =
    typeof value.equippedPaint === 'string' &&
    VALID_PAINTS.has(value.equippedPaint as PaintFinishId) &&
    unlockedPaints.includes(value.equippedPaint as PaintFinishId)
      ? (value.equippedPaint as PaintFinishId)
      : 'liquid_silver';

  const unlockedSpoilers: SpoilerStyleId[] = Array.isArray(value.unlockedSpoilers)
    ? Array.from(
        new Set(
          value.unlockedSpoilers.filter((id): id is SpoilerStyleId =>
            typeof id === 'string' && VALID_SPOILERS.has(id as SpoilerStyleId)
          )
        )
      )
    : ['gt_wing'];
  if (!unlockedSpoilers.includes('gt_wing')) unlockedSpoilers.unshift('gt_wing');

  const equippedSpoiler: SpoilerStyleId =
    typeof value.equippedSpoiler === 'string' &&
    VALID_SPOILERS.has(value.equippedSpoiler as SpoilerStyleId) &&
    unlockedSpoilers.includes(value.equippedSpoiler as SpoilerStyleId)
      ? (value.equippedSpoiler as SpoilerStyleId)
      : 'gt_wing';

  const unlockedRims: RimFinishId[] = Array.isArray(value.unlockedRims)
    ? Array.from(
        new Set(
          value.unlockedRims.filter((id): id is RimFinishId =>
            typeof id === 'string' && VALID_RIMS.has(id as RimFinishId)
          )
        )
      )
    : ['gunmetal'];
  if (!unlockedRims.includes('gunmetal')) unlockedRims.unshift('gunmetal');

  const equippedRim: RimFinishId =
    typeof value.equippedRim === 'string' &&
    VALID_RIMS.has(value.equippedRim as RimFinishId) &&
    unlockedRims.includes(value.equippedRim as RimFinishId)
      ? (value.equippedRim as RimFinishId)
      : 'gunmetal';

  const unlockedUnderglows: UnderglowId[] = Array.isArray(value.unlockedUnderglows)
    ? Array.from(
        new Set(
          value.unlockedUnderglows.filter((id): id is UnderglowId =>
            typeof id === 'string' && VALID_UNDERGLOWS.has(id as UnderglowId)
          )
        )
      )
    : ['none'];
  if (!unlockedUnderglows.includes('none')) unlockedUnderglows.unshift('none');

  const equippedUnderglow: UnderglowId =
    typeof value.equippedUnderglow === 'string' &&
    VALID_UNDERGLOWS.has(value.equippedUnderglow as UnderglowId) &&
    unlockedUnderglows.includes(value.equippedUnderglow as UnderglowId)
      ? (value.equippedUnderglow as UnderglowId)
      : 'none';

  const unlockedCars: CarId[] = Array.isArray(value.unlockedCars)
    ? Array.from(
        new Set(
          value.unlockedCars.filter((id): id is CarId =>
            typeof id === 'string' && VALID_CARS.has(id as CarId)
          )
        )
      )
    : ['veloce_s7'];
  if (!unlockedCars.includes('veloce_s7')) unlockedCars.unshift('veloce_s7');

  const equippedCar: CarId =
    typeof value.equippedCar === 'string' &&
    VALID_CARS.has(value.equippedCar as CarId) &&
    unlockedCars.includes(value.equippedCar as CarId)
      ? (value.equippedCar as CarId)
      : 'veloce_s7';

  return {
    unlockedLevels,
    muted: value.muted === true,
    oneHanded: typeof value.oneHanded === 'boolean' ? value.oneHanded : DEFAULT_SAVE_DATA.oneHanded,
    coins:
      typeof value.coins === 'number' && Number.isFinite(value.coins)
        ? Math.max(0, Math.floor(value.coins))
        : 0,
    bestScore:
      typeof value.bestScore === 'number' && Number.isFinite(value.bestScore)
        ? Math.max(0, Math.floor(value.bestScore))
        : 0,
    unlockedCars,
    equippedCar,
    unlockedPaints,
    equippedPaint,
    unlockedSpoilers,
    equippedSpoiler,
    unlockedRims,
    equippedRim,
    unlockedUnderglows,
    equippedUnderglow,
    bestDriftCombo:
      typeof value.bestDriftCombo === 'number' && Number.isFinite(value.bestDriftCombo)
        ? Math.max(0, Math.floor(value.bestDriftCombo))
        : 0,
    bestAirScore:
      typeof value.bestAirScore === 'number' && Number.isFinite(value.bestAirScore)
        ? Math.max(0, Math.floor(value.bestAirScore))
        : 0,
    timeOfDay: value.timeOfDay === 'night' ? 'night' : 'day',
    language:
      typeof value.language === 'string' && VALID_LANGS.has(value.language as LanguageCode)
        ? (value.language as LanguageCode)
        : 'en',
    collectedStarIds: Array.isArray(value.collectedStarIds)
      ? Array.from(
          new Set(value.collectedStarIds.filter((s): s is string => typeof s === 'string'))
        )
      : [],
    missionIndex:
      typeof value.missionIndex === 'number' && Number.isFinite(value.missionIndex)
        ? Math.max(0, Math.floor(value.missionIndex))
        : 0,
    missionProgress:
      typeof value.missionProgress === 'number' && Number.isFinite(value.missionProgress)
        ? Math.max(0, value.missionProgress)
        : 0,
    dailyStreak:
      typeof value.dailyStreak === 'number' && Number.isFinite(value.dailyStreak)
        ? Math.max(0, Math.floor(value.dailyStreak))
        : 0,
    lastLoginDay: typeof value.lastLoginDay === 'string' ? value.lastLoginDay : '',
    firstRunDone: value.firstRunDone === true,
    starRewardUnlocked: value.starRewardUnlocked === true,
    nearMissBest:
      typeof value.nearMissBest === 'number' && Number.isFinite(value.nearMissBest)
        ? Math.max(0, Math.floor(value.nearMissBest))
        : 0,
    lastMode:
      typeof value.lastMode === 'string' && VALID_MODES.has(value.lastMode as GameMode)
        ? (value.lastMode as GameMode)
        : DEFAULT_SAVE_DATA.lastMode,
    graphicsQuality:
      typeof value.graphicsQuality === 'string' && VALID_QUALITY.has(value.graphicsQuality as GraphicsQuality)
        ? (value.graphicsQuality as GraphicsQuality)
        : undefined,
    controlLayout: value.controlLayout === 'advanced' ? 'advanced' : 'casual',
    steeringSensitivity:
      typeof value.steeringSensitivity === 'number' && Number.isFinite(value.steeringSensitivity)
        ? Math.max(0.6, Math.min(1.5, value.steeringSensitivity))
        : 1.0,
    reducedShake: value.reducedShake === true,
    upgrades: (() => {
      const raw = isRecord(value.upgrades) ? value.upgrades : {};
      const lvl = (k: keyof CarUpgrades): number => {
        const v = raw[k];
        return typeof v === 'number' && Number.isFinite(v)
          ? Math.max(0, Math.min(3, Math.floor(v)))
          : 0;
      };
      return {
        engine: lvl('engine'),
        tires: lvl('tires'),
        handling: lvl('handling'),
        nitro: lvl('nitro'),
        durability: lvl('durability'),
        recovery: lvl('recovery'),
      };
    })(),
    trafficBestDistanceM:
      typeof value.trafficBestDistanceM === 'number' && Number.isFinite(value.trafficBestDistanceM)
        ? Math.max(0, Math.floor(value.trafficBestDistanceM))
        : 0,
    driftChallengeMedals: (() => {
      const out: Record<string, DriftMedal> = {};
      if (isRecord(value.driftChallengeMedals)) {
        for (const [k, v] of Object.entries(value.driftChallengeMedals)) {
          if (typeof v === 'string' && VALID_MEDALS.has(v as DriftMedal)) {
            out[k] = v as DriftMedal;
          }
        }
      }
      return out;
    })(),
    dailyObjectiveDate: typeof value.dailyObjectiveDate === 'string' ? value.dailyObjectiveDate : '',
    dailyObjectiveProgress:
      typeof value.dailyObjectiveProgress === 'number' && Number.isFinite(value.dailyObjectiveProgress)
        ? Math.max(0, value.dailyObjectiveProgress)
        : 0,
    dailyObjectiveClaimed: value.dailyObjectiveClaimed === true,
    firstRewardGranted: value.firstRewardGranted === true,
    totalLaps: value.totalLaps === 1 || value.totalLaps === 5 ? value.totalLaps : 3,
    driftAssist: typeof value.driftAssist === 'boolean' ? value.driftAssist : true,
    unlockedDrones: (() => {
      const out: DroneId[] = Array.isArray(value.unlockedDrones)
        ? Array.from(
            new Set(
              value.unlockedDrones.filter(
                (id): id is DroneId => typeof id === 'string' && VALID_DRONES.has(id as DroneId)
              )
            )
          )
        : ['none'];
      if (!out.includes('none')) out.unshift('none');
      return out;
    })(),
    equippedDrone: (() => {
      const raw = typeof value.equippedDrone === 'string' && VALID_DRONES.has(value.equippedDrone as DroneId)
        ? (value.equippedDrone as DroneId)
        : 'none';
      const unlocked = Array.isArray(value.unlockedDrones) ? value.unlockedDrones : ['none'];
      return raw === 'none' || unlocked.includes(raw) ? raw : 'none';
    })(),
    horizonBestDistanceM:
      typeof value.horizonBestDistanceM === 'number' && Number.isFinite(value.horizonBestDistanceM)
        ? Math.max(0, Math.floor(value.horizonBestDistanceM))
        : 0,
    weeklyChallengeKey: typeof value.weeklyChallengeKey === 'string' ? value.weeklyChallengeKey : '',
    weeklyChallengeProgress:
      typeof value.weeklyChallengeProgress === 'number' && Number.isFinite(value.weeklyChallengeProgress)
        ? Math.max(0, value.weeklyChallengeProgress)
        : 0,
    weeklyChallengeClaimed: value.weeklyChallengeClaimed === true,
  };
}

export async function loadSaveData(): Promise<GameSaveData> {
  try {
    const stored = await bridge.storage.get([SAVE_KEY]);
    if (!Array.isArray(stored)) {
      throw new TypeError('Playgama Storage returned an invalid save response.');
    }

    const value = stored[0];
    // Some Bridge adapters return JSON as an already decoded object.
    if (typeof value === 'string' && value.trim()) return sanitizeSaveData(JSON.parse(value));
    if (value !== null && value !== undefined) return sanitizeSaveData(value);
  } catch (error) {
    console.error('Unable to load saved game progress from Playgama Storage.', error);
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const localRaw = localStorage.getItem(SAVE_KEY);
      if (localRaw && localRaw.trim()) {
        return sanitizeSaveData(JSON.parse(localRaw));
      }
    }
  } catch {
    // Ignore localStorage failures in restricted iframes.
  }

  return { ...DEFAULT_SAVE_DATA };
}

let pendingSave = Promise.resolve();

export function saveGameData(data: GameSaveData): Promise<void> {
  const snapshot = JSON.stringify(sanitizeSaveData(data));
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SAVE_KEY, snapshot);
    }
  } catch {
    // Ignore localStorage quota/restriction errors.
  }
  // Serialize meaningful updates so a slower previous write cannot replace newer progress.
  pendingSave = pendingSave.then(async () => {
    await bridge.storage.set([SAVE_KEY], [snapshot]);
  }).catch((error: unknown) => {
    console.error('Unable to save game progress through Playgama Storage.', error);
  });
  return pendingSave;
}

export function getInitialAudioEnabled(): boolean {
  return bridge.platform.isAudioEnabled;
}

export function isTouchDevice(): boolean {
  const type = bridge.device.type;
  return (
    type === 'mobile' ||
    type === 'tablet' ||
    (bridge.platform.id === bridge.PLATFORM_ID.MOCK &&
      typeof navigator !== 'undefined' &&
      navigator.maxTouchPoints > 0)
  );
}

export function sendLifecycleMessage(
  message: string,
  levelId?: LevelId
): void {
  const options =
    levelId === undefined
      ? undefined
      : { world: 'velocity_drift_pro', level: String(levelId) };

  void bridge.platform.sendMessage(message, options).catch((error: unknown) => {
    console.error(`Unable to send Playgama lifecycle message "${message}".`, error);
  });
}

export function notifyGameReady(): void {
  if (gameReadySent) return;
  gameReadySent = true;
  sessionStartMs = Date.now();
  const loadMs = markGameReadyLoadMs();
  bridge.setGameLoadingProgress(100);
  sendLifecycleMessage('game_ready');
  emitTelemetry('game_ready', { load_ms: loadMs });
}

export function setFirstRunCompletedFlag(done: boolean): void {
  firstRunCompleted = done;
}

export function canShowInterstitialNow(nowMs = Date.now()): boolean {
  if (!firstRunCompleted) return false;
  if (skipNextInterstitial) return false;
  if (nowMs - sessionStartMs < INTERSTITIAL_MIN_SESSION_MS) return false;
  if (lastInterstitialShowMs > 0 && nowMs - lastInterstitialShowMs < INTERSTITIAL_COOLDOWN_MS) {
    return false;
  }
  return true;
}

// An iframe fullscreen element can cover the host's advertisement controls.
// Let the host own fullscreen during ads; never request it back automatically.
async function leaveGameFullscreenForAd(): Promise<void> {
  if (typeof document === 'undefined' || !document.fullscreenElement) return;
  await document.exitFullscreen();
}

export function requestInterstitialAd(placement = 'race_finished'): boolean {
  // First-run grace period, minimum engagement window, cooldown, and never stack after a rewarded video.
  if (!firstRunCompleted) return false;
  if (skipNextInterstitial) {
    skipNextInterstitial = false;
    return false;
  }
  const now = Date.now();
  if (!canShowInterstitialNow(now)) return false;
  if (!bridge.advertisement.isInterstitialSupported) return false;
  const busy = (state: string) => state === 'loading' || state === 'opened';
  if (busy(bridge.advertisement.interstitialState) || busy(bridge.advertisement.rewardedState)) {
    return false;
  }
  lastInterstitialShowMs = now;
  emitTelemetry('ad_requested', { ad_type: 'interstitial', placement });
  try {
    void leaveGameFullscreenForAd().then(() => {
      if (busy(bridge.advertisement.interstitialState) || busy(bridge.advertisement.rewardedState)) return;
      bridge.advertisement.showInterstitial(placement);
      emitTelemetry('ad_shown', { ad_type: 'interstitial', placement });
    }).catch((error: unknown) => {
      emitTelemetry('ad_failed', { ad_type: 'interstitial', placement });
      console.error('Unable to prepare or show interstitial.', error);
    });
    return true;
  } catch (error) {
    emitTelemetry('ad_failed', { ad_type: 'interstitial', placement });
    console.error('Unable to show the Playgama interstitial ad.', error);
    return false;
  }
}

export function trackAnalyticsEvent(
  eventName: string,
  payload?: Record<string, string | number | boolean>
): void {
  emitTelemetry(eventName as TelemetryEventName, payload);
}

export async function checkAdBlockStatus(): Promise<boolean> {
  try {
    const ads = bridge.advertisement as unknown as {
      checkAdBlock?: () => Promise<boolean>;
    };
    if (typeof ads.checkAdBlock === 'function') {
      adBlockDetected = Boolean(await ads.checkAdBlock());
      return adBlockDetected;
    }
  } catch {
    // Ignore errors in unsupported hosts.
  }
  return adBlockDetected;
}

export function showBannerSafe(position: 'top' | 'bottom' = 'bottom'): void {
  const ads = bridge.advertisement as unknown as {
    isBannerSupported?: boolean;
    showBanner?: (pos?: string, placement?: string) => void;
  };
  if (!ads.isBannerSupported || typeof ads.showBanner !== 'function') return;
  const now = Date.now();
  if (now - lastBannerShowMs < 90000 && lastBannerShowMs !== 0) return;
  lastBannerShowMs = now;
  try {
    ads.showBanner(position, 'menu_banner');
  } catch {
    // Safe ignore.
  }
}

export function hideBannerSafe(): void {
  const ads = bridge.advertisement as unknown as {
    isBannerSupported?: boolean;
    hideBanner?: () => void;
  };
  if (!ads.isBannerSupported || typeof ads.hideBanner !== 'function') return;
  try {
    ads.hideBanner();
  } catch {
    // Safe ignore.
  }
}

export function getBridgeLanguage(): string | undefined {
  try {
    return (bridge.platform as unknown as { language?: string }).language;
  } catch {
    return undefined;
  }
}

export function requestRewardedAd(
  placement: string,
  callbacks?: { onOpened?: () => void; onClosed?: () => void }
): Promise<boolean> {
  const ads = bridge.advertisement;
  const busy = (state: string) => state === 'loading' || state === 'opened';
  if (
    !ads.isRewardedSupported ||
    rewardedRequestActive ||
    busy(ads.interstitialState) ||
    busy(ads.rewardedState)
  ) {
    return Promise.resolve(false);
  }

  rewardedRequestActive = true;
  emitTelemetry('ad_requested', { ad_type: 'rewarded', placement });
  trackAnalyticsEvent('rewarded_ad_clicked', { placement });

  return new Promise((resolve) => {
    let openedNotified = false;
    const finish = (watched: boolean, reason: 'rewarded' | 'closed' | 'failed') => {
      if (!rewardedRequestActive) return;
      rewardedRequestActive = false;
      ads.off(bridge.EVENT_NAME.REWARDED_STATE_CHANGED, onState);
      if (openedNotified) callbacks?.onClosed?.();
      if (watched) {
        skipNextInterstitial = true;
        emitTelemetry('ad_completed', { ad_type: 'rewarded', placement });
        emitTelemetry('reward_granted', { placement });
        trackAnalyticsEvent('rewarded_ad_completed', { placement });
      } else if (reason === 'failed') {
        emitTelemetry('ad_failed', { ad_type: 'rewarded', placement });
      }
      resolve(watched);
    };

    const onState = (state: unknown) => {
      if (state === 'opened' && !openedNotified) {
        openedNotified = true;
        emitTelemetry('ad_shown', { ad_type: 'rewarded', placement });
        callbacks?.onOpened?.();
      } else if (state === 'rewarded') {
        finish(true, 'rewarded');
      } else if (state === 'closed') {
        finish(false, 'closed');
      } else if (state === 'failed') {
        finish(false, 'failed');
      }
    };

    ads.on(bridge.EVENT_NAME.REWARDED_STATE_CHANGED, onState);

    void leaveGameFullscreenForAd().then(() => {
      if (!rewardedRequestActive) return;
      ads.showRewarded(placement);
      // Bridge can ignore a request when another full-screen ad is already in progress.
      if (rewardedRequestActive && !busy(ads.rewardedState) && ads.rewardedState !== 'rewarded') {
        finish(false, 'failed');
      }
    }).catch((error: unknown) => {
      console.error('Unable to show the Playgama rewarded ad.', error);
      finish(false, 'failed');
    });
  });
}


export function createRacePerformanceSampler(): (timestamp: number, active: boolean) => void {
  const platform = bridge.platform.id;
  if (platform !== bridge.PLATFORM_ID.PLAYGAMA && platform !== bridge.PLATFORM_ID.PLAYGAMA_SANDBOX) {
    return () => {};
  }
  let first = 0;
  let previous = 0;
  let activeMs = 0;
  let durations: number[] = [];

  return (timestamp, active) => {
    if (!active) {
      previous = 0;
      return;
    }
    if (!first) first = timestamp;
    if (previous) {
      const duration = timestamp - previous;
      durations.push(duration);
      activeMs += duration;
    }
    previous = timestamp;
    if (timestamp - first < 30000 || durations.length < 2) return;

    const sorted = durations.sort((a, b) => a - b);
    const percentile = (fraction: number) => sorted[Math.ceil(sorted.length * fraction) - 1];
    const over = (ms: number) => sorted.filter((duration) => duration > ms).length;
    try {
      bridge.analytics.send('performance_sample', {
        target_fps: 60,
        window_ms: Math.round(timestamp - first),
        active_ms: Math.round(activeMs),
        frame_count: sorted.length,
        fps_avg: 1000 * sorted.length / activeMs,
        fps_p10: 1000 / percentile(0.9),
        frame_time_p50_ms: percentile(0.5),
        frame_time_p95_ms: percentile(0.95),
        frame_time_p99_ms: percentile(0.99),
        frame_time_max_ms: sorted[sorted.length - 1],
        frames_over_50ms: over(50),
        frames_over_100ms: over(100),
        frames_over_250ms: over(250),
        frames_over_500ms: over(500),
        frames_over_1000ms: over(1000),
        game_version: version,
      });
    } catch (error) {
      console.warn('Unable to send race performance sample.', error);
    }
    first = timestamp;
    activeMs = 0;
    durations = [];
  };
}

export async function submitLeaderboardScore(
  score: number,
  leaderboardName = 'velocity_drift_high_score'
): Promise<'submitted' | 'unavailable' | 'failed'> {
  const cleanScore = Math.max(0, Math.round(score));
  if (cleanScore <= 0) return 'unavailable';

  try {
    const bridgeAny = bridge as unknown as {
      leaderboards?: {
        isSupported?: boolean;
        setScore?: (idOrOptions: unknown, maybeScore?: number) => Promise<unknown>;
      };
      leaderboard?: {
        isSupported?: boolean;
        setScore?: (options: unknown) => Promise<unknown>;
      };
    };

    const api = bridgeAny.leaderboards;
    if (api && typeof api.setScore === 'function') {
      if (api.isSupported === false) return 'unavailable';
      await api.setScore(leaderboardName, cleanScore);
      return 'submitted';
    }

    const legacyApi = bridgeAny.leaderboard;
    if (legacyApi && typeof legacyApi.setScore === 'function') {
      if (legacyApi.isSupported === false) return 'unavailable';
      await legacyApi.setScore({ id: leaderboardName, score: cleanScore });
      return 'submitted';
    }

    return 'unavailable';
  } catch (error) {
    console.warn('Unable to submit Playgama leaderboard score.', error);
    return 'failed';
  }
}

