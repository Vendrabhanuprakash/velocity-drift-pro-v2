import { version } from '../package.json';
import { LevelId, PaintFinishId, RimFinishId, SpoilerStyleId } from './types/racing';
import { PAINT_FINISHES, RIM_FINISHES, SPOILER_STYLES } from './game/garage';

export interface GameSaveData {
  unlockedLevels: LevelId[];
  coins: number;
  bestScore: number;
  muted: boolean;
  oneHanded: boolean;
  unlockedPaints: PaintFinishId[];
  equippedPaint: PaintFinishId;
  unlockedSpoilers: SpoilerStyleId[];
  equippedSpoiler: SpoilerStyleId;
  unlockedRims: RimFinishId[];
  equippedRim: RimFinishId;
  bestDriftCombo: number;
  bestAirScore: number;
}

export const DEFAULT_SAVE_DATA: GameSaveData = {
  unlockedLevels: [1, 4],
  coins: 0,
  bestScore: 0,
  muted: false,
  oneHanded: false,
  unlockedPaints: ['midnight_blue'],
  equippedPaint: 'midnight_blue',
  unlockedSpoilers: ['gt_wing'],
  equippedSpoiler: 'gt_wing',
  unlockedRims: ['gunmetal'],
  equippedRim: 'gunmetal',
  bestDriftCombo: 0,
  bestAirScore: 0,
};

const SAVE_KEY = 'velocity_drift_pro_save_v1';
const VALID_PAINTS = new Set<PaintFinishId>(PAINT_FINISHES.map((p) => p.id));
const VALID_SPOILERS = new Set<SpoilerStyleId>(SPOILER_STYLES.map((s) => s.id));
const VALID_RIMS = new Set<RimFinishId>(RIM_FINISHES.map((r) => r.id));
let gameReadySent = false;
let rewardedRequestActive = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function sanitizeSaveData(value: unknown): GameSaveData {
  if (!isRecord(value)) return { ...DEFAULT_SAVE_DATA };

  const unlockedLevels: LevelId[] = Array.isArray(value.unlockedLevels)
    ? Array.from(
        new Set(
          value.unlockedLevels.filter(
            (level): level is LevelId => level === 1 || level === 2 || level === 3 || level === 4
          )
        )
      )
    : [1, 4];

  if (!unlockedLevels.includes(1)) unlockedLevels.unshift(1);
  if (!unlockedLevels.includes(4)) unlockedLevels.push(4);
  unlockedLevels.sort((a, b) => a - b);

  const unlockedPaints: PaintFinishId[] = Array.isArray(value.unlockedPaints)
    ? Array.from(
        new Set(
          value.unlockedPaints.filter((id): id is PaintFinishId =>
            typeof id === 'string' && VALID_PAINTS.has(id as PaintFinishId)
          )
        )
      )
    : ['midnight_blue'];
  if (!unlockedPaints.includes('midnight_blue')) unlockedPaints.unshift('midnight_blue');

  const equippedPaint: PaintFinishId =
    typeof value.equippedPaint === 'string' &&
    VALID_PAINTS.has(value.equippedPaint as PaintFinishId) &&
    unlockedPaints.includes(value.equippedPaint as PaintFinishId)
      ? (value.equippedPaint as PaintFinishId)
      : 'midnight_blue';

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
    unlockedPaints,
    equippedPaint,
    unlockedSpoilers,
    equippedSpoiler,
    unlockedRims,
    equippedRim,
    bestDriftCombo:
      typeof value.bestDriftCombo === 'number' && Number.isFinite(value.bestDriftCombo)
        ? Math.max(0, Math.floor(value.bestDriftCombo))
        : 0,
    bestAirScore:
      typeof value.bestAirScore === 'number' && Number.isFinite(value.bestAirScore)
        ? Math.max(0, Math.floor(value.bestAirScore))
        : 0,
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
  bridge.setGameLoadingProgress(100);
  sendLifecycleMessage('game_ready');
}

export function requestInterstitialAd(): void {
  if (!bridge.advertisement.isInterstitialSupported) return;
  try {
    bridge.advertisement.showInterstitial('race_finished');
  } catch (error) {
    console.error('Unable to show the Playgama interstitial ad.', error);
  }
}

export function requestRewardedAd(placement: string): Promise<boolean> {
  const ads = bridge.advertisement;
  const busy = (state: string) => state === 'loading' || state === 'opened';
  if (!ads.isRewardedSupported || rewardedRequestActive ||
    busy(ads.interstitialState) || busy(ads.rewardedState)) {
    return Promise.resolve(false);
  }

  rewardedRequestActive = true;

  return new Promise((resolve) => {
    const finish = (watched: boolean) => {
      rewardedRequestActive = false;
      ads.off(bridge.EVENT_NAME.REWARDED_STATE_CHANGED, onState);
      resolve(watched);
    };

    const onState = (state: unknown) => {
      if (state === 'rewarded') finish(true);
      else if (state === 'closed' || state === 'failed') finish(false);
    };

    ads.on(bridge.EVENT_NAME.REWARDED_STATE_CHANGED, onState);

    try {
      ads.showRewarded(placement);
      // Bridge can ignore a request when another full-screen ad is already in progress.
      if (rewardedRequestActive && !busy(ads.rewardedState) && ads.rewardedState !== 'rewarded') {
        finish(false);
      }
    } catch (error) {
      console.error('Unable to show the Playgama rewarded ad.', error);
      finish(false);
    }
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

