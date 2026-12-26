import React from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Flag,
  Gift,
  Globe,
  Lock,
  MapPin,
  Moon,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Rotate3d,
  ShieldAlert,
  Sparkles,
  Star,
  Sun,
  Target,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  CarId,
  GameMode,
  GarageFocusPart,
  HudTelemetry,
  InputState,
  LanguageCode,
  LevelDifficulty,
  LevelId,
  PaintFinishId,
  RimFinishId,
  SpoilerStyleId,
  TimeOfDay,
  UnderglowId,
} from '../types/racing';
import { LEVEL_LIST } from '../game/levels';
import {
  CAR_ROSTER,
  computeCarStats,
  getCarSpec,
  PAINT_FINISHES,
  RIM_FINISHES,
  SPOILER_STYLES,
  UNDERGLOW_COLORS,
} from '../game/garage';
import { getModeLabel, LANGUAGE_LABELS, TRANSLATIONS } from '../game/i18n';
import { getDailyCrateReward, getMissionByIndex, getTodayKey } from '../game/missions';
import { FOUNDRY_SECTOR_META, type FoundrySector } from '../game/stuntArena/arena';
import { Minimap, MinimapHandle } from './Minimap';
import { GameSaveData } from '../playgama';

const GAME_MODES: GameMode[] = ['race', 'time_trial', 'trick', 'traffic', 'free_drive'];

interface HudOverlayProps {
  telemetry: HudTelemetry;
  inputState: InputState;
  saveData: GameSaveData;
  lastRaceCoins: number;
  lastRaceScore: number;
  leaderboardStatus: 'idle' | 'submitted' | 'unavailable' | 'failed';
  rewardAdClaimed: boolean;
  rewardAdLoading: boolean;
  rewardedAdsSupported: boolean;
  startNitroReady: boolean;
  trialLabel: string | null;
  touchControlsEnabled: boolean;
  trackOutline: {
    points: Array<{ x: number; z: number }>;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    finishLine: { x: number; z: number; heading: number };
  } | null;
  minimapRef: React.RefObject<MinimapHandle | null>;
  onSelectLevel: (levelId: LevelId) => void;
  onUnlockLevelWithCoins: (levelId: LevelId) => void;
  onSelectOrBuyCar: (id: CarId) => void;
  onSelectOrBuyPaint: (id: PaintFinishId) => void;
  onSelectOrBuySpoiler: (id: SpoilerStyleId) => void;
  onSelectOrBuyRim: (id: RimFinishId) => void;
  onSelectOrBuyUnderglow: (id: UnderglowId) => void;
  onPreviewCar: (id: CarId) => void;
  onPreviewPaint: (id: PaintFinishId) => void;
  onPreviewSpoiler: (id: SpoilerStyleId) => void;
  onPreviewRim: (id: RimFinishId) => void;
  onPreviewUnderglow: (id: UnderglowId) => void;
  onRevertPreview: () => void;
  onGarageFocus: (part: GarageFocusPart) => void;
  onTrialGarageItem: (kind: 'car' | 'paint' | 'spoiler' | 'rim' | 'underglow', id: string) => void;
  onGarageToggle: (open: boolean) => void;
  onFinishArena: () => void;
  onStartRace: () => void;
  onNextLevel: () => void;
  onReturnToMenu: () => void;
  onTogglePause: () => void;
  onToggleTouchMode: () => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onSetTimeOfDay: (timeOfDay: TimeOfDay) => void;
  onSetGameMode: (mode: GameMode) => void;
  onSetLanguage: (lang: LanguageCode) => void;
  onClaimDailyCrate: () => void;
  onWatchStartNitroAd: () => void;
  onWatchReviveAd: () => void;
  onDismissRevive: () => void;
  onInstantReset: () => void;
  onSelectFoundrySector?: (sector: FoundrySector) => void;
  onSlowMoHold: (active: boolean) => void;
  onWatchRewardedAd: () => void;
  onInputChange: (partial: Partial<InputState>) => void;
}

export const LEVEL_UNLOCK_COST: Record<LevelId, number> = {
  1: 0,
  2: 150,
  3: 300,
  4: 0,
};

function formatMs(ms: number): string {
  const totalSec = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(hundredths).padStart(2, '0')}`;
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function ordinal(n: number): string {
  if (n === 1) return 'ST';
  if (n === 2) return 'ND';
  if (n === 3) return 'RD';
  return 'TH';
}

const DIFFICULTY_TEXT_COLOR: Record<LevelDifficulty, string> = {
  Easy: 'text-emerald-400',
  Medium: 'text-amber-400',
  Hard: 'text-rose-400',
  Stunt: 'text-cyan-400',
};

export const HudOverlay: React.FC<HudOverlayProps> = ({
  telemetry,
  inputState,
  saveData,
  lastRaceCoins,
  lastRaceScore,
  leaderboardStatus,
  rewardAdClaimed,
  rewardAdLoading,
  rewardedAdsSupported,
  startNitroReady,
  trialLabel,
  touchControlsEnabled,
  trackOutline,
  minimapRef,
  onSelectLevel,
  onUnlockLevelWithCoins,
  onSelectOrBuyCar,
  onSelectOrBuyPaint,
  onSelectOrBuySpoiler,
  onSelectOrBuyRim,
  onSelectOrBuyUnderglow,
  onPreviewCar,
  onPreviewPaint,
  onPreviewSpoiler,
  onPreviewRim,
  onPreviewUnderglow,
  onRevertPreview,
  onGarageFocus,
  onTrialGarageItem,
  onGarageToggle,
  onFinishArena,
  onStartRace,
  onNextLevel,
  onReturnToMenu,
  onTogglePause,
  onToggleTouchMode,
  onToggleCamera,
  onToggleMute,
  onSetTimeOfDay,
  onSetGameMode,
  onSetLanguage,
  onClaimDailyCrate,
  onWatchStartNitroAd,
  onWatchReviveAd,
  onDismissRevive,
  onInstantReset,
  onSelectFoundrySector,
  onSlowMoHold,
  onWatchRewardedAd,
  onInputChange,
}) => {
  const isPlaying = telemetry.phase === 'racing' || telemetry.phase === 'countdown';
  const t = TRANSLATIONS[saveData.language || 'en'];
  const activeMission = getMissionByIndex(saveData.missionIndex ?? 0);
  const todayKey = getTodayKey();
  const canClaimDaily = saveData.lastLoginDay !== todayKey;
  const nextCrateReward = getDailyCrateReward(canClaimDaily ? (saveData.dailyStreak ?? 0) + 1 : saveData.dailyStreak ?? 1);
  const canFinishAnytime =
    telemetry.isArena ||
    telemetry.gameMode === 'free_drive' ||
    telemetry.gameMode === 'traffic' ||
    telemetry.gameMode === 'trick';
  const isSoloHud =
    telemetry.isArena ||
    telemetry.gameMode === 'time_trial' ||
    telemetry.gameMode === 'trick' ||
    telemetry.gameMode === 'traffic' ||
    telemetry.gameMode === 'free_drive';

  const oneHanded = touchControlsEnabled && saveData.oneHanded;
  const thumbPointer = React.useRef<number | null>(null);
  const [showDrivingTip, setShowDrivingTip] = React.useState(true);
  const [menuTab, setMenuTab] = React.useState<'circuits' | 'garage'>('circuits');
  const [garageFocus, setGarageFocus] = React.useState<GarageFocusPart>('hero');
  const [garagePartTab, setGaragePartTab] = React.useState<'car' | 'paint' | 'spoiler' | 'rim' | 'underglow'>('car');
  const [previewedItem, setPreviewedItem] = React.useState<{
    kind: 'car' | 'paint' | 'spoiler' | 'rim' | 'underglow';
    id: string;
    name: string;
    cost: number;
  } | null>(null);

  const focusPart = (part: GarageFocusPart) => {
    setGarageFocus(part);
    onGarageFocus(part);
  };

  const switchGaragePartTab = (tab: 'car' | 'paint' | 'spoiler' | 'rim' | 'underglow') => {
    if (previewedItem && previewedItem.kind !== tab) {
      setPreviewedItem(null);
      onRevertPreview();
    }
    setGaragePartTab(tab);
    focusPart(tab === 'car' ? 'hero' : tab);
  };

  const switchMenuTab = (next: 'circuits' | 'garage') => {
    setMenuTab(next);
    if (previewedItem) {
      setPreviewedItem(null);
      onRevertPreview();
    }
    setGaragePartTab('car');
    setGarageFocus('hero');
    onGarageToggle(next === 'garage');
  };

  const unlockedCars = saveData.unlockedCars || ['veloce_s7'];
  const equippedCar: CarId = saveData.equippedCar || 'veloce_s7';
  const activeCarId: CarId =
    previewedItem?.kind === 'car' ? (previewedItem.id as CarId) : equippedCar;
  const activeCarSpec = getCarSpec(activeCarId);
  const activeSpoilerId: SpoilerStyleId =
    previewedItem?.kind === 'spoiler' ? (previewedItem.id as SpoilerStyleId) : saveData.equippedSpoiler;
  const activeRimId: RimFinishId =
    previewedItem?.kind === 'rim' ? (previewedItem.id as RimFinishId) : saveData.equippedRim;
  const carStats = computeCarStats(activeSpoilerId, activeRimId, activeCarId);
  const unlockedUnderglows = saveData.unlockedUnderglows || ['none'];
  const equippedUnderglow: UnderglowId = saveData.equippedUnderglow || 'none';

  React.useEffect(() => {
    if (telemetry.phase !== 'menu' && menuTab === 'garage') {
      setMenuTab('circuits');
      setPreviewedItem(null);
      onGarageToggle(false);
    }
  }, [telemetry.phase, menuTab, onGarageToggle]);

  React.useEffect(() => {
    if (trialLabel) {
      setPreviewedItem(null);
    }
  }, [trialLabel]);

  React.useEffect(() => {
    if (!isPlaying) {
      thumbPointer.current = null;
      return;
    }
    if (
      inputState.accelerate ||
      inputState.brake ||
      inputState.steerLeft ||
      inputState.steerRight ||
      inputState.nitro
    ) {
      setShowDrivingTip(false);
    }
  }, [isPlaying, inputState.accelerate, inputState.brake, inputState.steerLeft, inputState.steerRight, inputState.nitro]);

  React.useEffect(() => {
    if (!isPlaying || !showDrivingTip) return;
    const timer = window.setTimeout(() => setShowDrivingTip(false), 10000);
    return () => window.clearTimeout(timer);
  }, [isPlaying, showDrivingTip]);

  function applyThumb(event: React.PointerEvent<HTMLButtonElement>): void {
    if (thumbPointer.current !== event.pointerId) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    const brake = y > 0.72;
    onInputChange({ steerLeft: x < 0.38, steerRight: x > 0.62, accelerate: !brake, brake, nitro: y < 0.28 });
  }

  function releaseThumb(event: React.PointerEvent<HTMLButtonElement>): void {
    if (thumbPointer.current !== event.pointerId) return;
    thumbPointer.current = null;
    onInputChange({ steerLeft: false, steerRight: false, accelerate: false, brake: false, nitro: false });
  }

  const holdHandlers = (field: keyof InputState) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onInputChange({ [field]: true });
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onInputChange({ [field]: false });
    },
    onLostPointerCapture: () => onInputChange({ [field]: false }),
    onPointerCancel: () => onInputChange({ [field]: false }),
  });

  const cameraLabel =
    telemetry.cameraMode === 'chase'
      ? 'Chase'
      : telemetry.cameraMode === 'hood' || telemetry.cameraMode === 'cockpit'
        ? 'Hood'
        : 'Far';

  const utilityButtons = (
    <div className="flex items-center gap-1 sm:gap-1.5">
      {telemetry.phase === 'racing' &&
        (telemetry.isAirborne || telemetry.isDrifting || telemetry.slowMoActive) && (
          <button
            type="button"
            onPointerDown={() => onSlowMoHold(true)}
            onPointerUp={() => onSlowMoHold(false)}
            onPointerLeave={() => onSlowMoHold(false)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              telemetry.slowMoActive
                ? 'bg-cyan-400 border-cyan-200 text-slate-950'
                : 'bg-slate-950/72 border-cyan-400/35 text-cyan-300'
            }`}
            title="Slow-Mo (B)"
          >
            <Clock className="w-3 h-3" />
            <span>{touchControlsEnabled ? 'Slow' : 'B'}</span>
          </button>
        )}

      {/* Unified compact one-click Respawn [R] + Camera [C] pill */}
      <div className="flex items-center rounded-full bg-slate-950/72 border border-white/12 p-0.5 shadow-lg">
        {telemetry.phase === 'racing' && (
          <>
            <button
              type="button"
              onClick={onInstantReset}
              className="flex items-center gap-1 px-2 py-1 rounded-full hover:bg-white/10 text-[11px] font-semibold text-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Respawn Car (R)"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="font-mono-hud">{!touchControlsEnabled ? 'R' : 'Reset'}</span>
            </button>
            <span className="h-3.5 w-px bg-white/15 shrink-0" />
          </>
        )}
        <button
          type="button"
          onClick={onToggleCamera}
          className="flex items-center gap-1 px-2.5 py-1 rounded-full hover:bg-white/10 text-[11px] font-semibold text-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title={touchControlsEnabled ? 'Cycle Camera View' : 'Cycle Camera View (C)'}
        >
          <Camera className="w-3 h-3 text-sky-400" />
          <span>
            {cameraLabel}
            {!touchControlsEnabled && <span className="text-slate-400 ml-1 font-mono-hud">C</span>}
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleMute}
        className="flex items-center justify-center p-1.5 sm:p-2 rounded-full bg-slate-950/72 hover:bg-slate-900/90 border border-white/12 text-white transition-colors cursor-pointer"
        aria-label={telemetry.audioMuted ? 'Unmute Audio' : 'Mute Audio'}
        title={telemetry.audioMuted ? 'Unmute Audio' : 'Mute Audio'}
      >
        {telemetry.audioMuted ? (
          <VolumeX className="w-3.5 h-3.5 text-rose-400" />
        ) : (
          <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
        )}
      </button>

      {telemetry.phase !== 'menu' && telemetry.phase !== 'finished' && (
        <button
          type="button"
          onClick={onTogglePause}
          className="flex items-center justify-center p-1.5 sm:p-2 rounded-full bg-slate-950/72 hover:bg-slate-900/90 border border-white/12 text-white transition-colors cursor-pointer"
          aria-label={telemetry.phase === 'paused' ? 'Resume Race' : 'Pause Race'}
          title={touchControlsEnabled ? 'Pause / Resume' : 'Pause / Resume (P)'}
        >
          {telemetry.phase === 'paused' ? (
            <Play className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <Pause className="w-3.5 h-3.5 text-white" />
          )}
        </button>
      )}
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between game-hud">
      {/* High-Speed Radial Edge Lines (>250 KM/H or Nitro Boost) */}
      {(telemetry.isBoosting || telemetry.speedKmh > 250) && telemetry.phase === 'racing' && (
        <div
          className={`pointer-events-none fixed inset-0 z-0 nitro-speed-lines ${
            telemetry.isBoosting ? 'opacity-95' : 'opacity-60'
          }`}
        />
      )}

      {/* Top Wrapper: Standings/Lap + Circuit Radar/Utilities, with Dynamic Alerts flowing cleanly below */}
      <div className="relative z-10 flex w-full min-w-0 flex-col gap-1.5 sm:gap-2 pt-[max(0.875rem,calc(env(safe-area-inset-top,0px)+0.5rem))] sm:pt-0">
        {telemetry.phase !== 'menu' && (
        <div className="race-header relative flex w-full min-w-0 items-start justify-between gap-2 sm:gap-4">
            {/* Top-Left: Position/Lap (or Arena Stunt Clock & Live Combos) */}
            <div className="race-stats flex min-w-0 flex-1 sm:flex-initial flex-col gap-1 sm:gap-2 scale-[0.84] min-[420px]:scale-[0.9] sm:scale-100 origin-top-left">
              {telemetry.isArena || telemetry.gameMode === 'trick' ? (
                <div className="flex items-stretch gap-1.5 sm:gap-2">
                  <div className="bg-slate-950/72 border border-white/12 border-l-2 border-l-cyan-400 rounded-lg px-2.5 py-1 sm:px-3.5 sm:py-1.5 shadow-lg flex flex-col justify-center shrink-0">
                    <span className="text-[9px] font-bold tracking-widest text-cyan-300/90 uppercase">
                      {telemetry.gameMode === 'trick' ? 'Trick' : 'Stunt'}
                    </span>
                    <span className="font-display text-lg sm:text-2xl font-bold italic text-white leading-none font-mono-hud">
                      {formatClock(telemetry.arenaTimeRemainingMs)}
                    </span>
                  </div>
                  <div className="bg-slate-950/72 border border-white/12 border-l-2 border-l-amber-400 rounded-lg px-2.5 py-1 sm:px-3.5 sm:py-1.5 shadow-lg flex flex-col justify-center min-w-0">
                    <span className="text-[9px] font-semibold tracking-wider text-slate-400 uppercase truncate max-w-[104px] sm:max-w-none">
                      {telemetry.gameMode === 'trick'
                        ? `Goal ${telemetry.trickTargetScore.toLocaleString()}`
                        : 'Score'}
                    </span>
                    <span className="font-display text-base sm:text-2xl font-bold italic text-amber-300 leading-none font-mono-hud">
                      {(telemetry.airScore + telemetry.driftScore + telemetry.nearMissScore).toLocaleString()}
                    </span>
                  </div>
                </div>
              ) : isSoloHud ? (
                <div className="flex items-stretch gap-1.5 sm:gap-3">
                  <div className="bg-slate-950/85 border border-amber-400/40 rounded-xl px-2.5 py-1 sm:px-4 sm:py-2 shadow-lg flex flex-col justify-center shrink-0">
                    <span className="text-[9px] sm:text-[10px] font-bold tracking-wider text-amber-300 uppercase">
                      {getModeLabel(telemetry.gameMode, t)}
                    </span>
                    <span className="font-display text-base sm:text-2xl font-bold text-white leading-none font-mono-hud">
                      {telemetry.gameMode === 'traffic'
                        ? `${telemetry.nearMissCount} Miss`
                        : `${formatMs(telemetry.totalTimeMs)}`}
                    </span>
                  </div>
                  <div className="bg-slate-950/85 border border-white/15 rounded-xl px-2.5 py-1 sm:px-4 sm:py-2 shadow-lg flex flex-col justify-center min-w-0">
                    <span className="text-[9px] sm:text-[11px] font-medium text-slate-400 truncate max-w-[104px] sm:max-w-none">
                      {telemetry.levelName}
                    </span>
                    <span className="font-display text-base sm:text-2xl font-bold text-sky-300 leading-none font-mono-hud">
                      {(telemetry.driftScore + telemetry.airScore + telemetry.nearMissScore).toLocaleString()}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex items-stretch gap-1.5 sm:gap-3">
                  <div className="bg-slate-950/85 border border-white/15 rounded-xl px-2 py-1 sm:px-4 sm:py-2.5 shadow-lg flex items-baseline gap-0.5 sm:gap-1.5 shrink-0">
                    <span className="font-display text-xl sm:text-4xl font-bold italic text-sky-400 leading-none font-mono-hud">
                      {telemetry.position}
                    </span>
                    <span className="font-display text-[10px] sm:text-sm font-bold text-slate-300">
                      {ordinal(telemetry.position)}
                    </span>
                    <span className="text-[10px] sm:text-xs text-slate-400 font-mono-hud ml-0.5 sm:ml-1">
                      / {telemetry.totalRacers}
                    </span>
                  </div>

                  <div className="bg-slate-950/85 border border-white/15 rounded-xl px-2 py-1 sm:px-4 sm:py-2.5 shadow-lg flex flex-col justify-center min-w-0">
                    <span className="text-[9px] sm:text-[11px] font-medium text-slate-400 truncate max-w-[104px] sm:max-w-none">
                      {telemetry.levelName} · Lap
                    </span>
                    <span className="font-display text-base sm:text-2xl font-bold text-white leading-none font-mono-hud">
                      {telemetry.lap}
                      <span className="text-slate-400 text-[11px] sm:text-base"> / {telemetry.totalLaps}</span>
                    </span>
                  </div>
                </div>
              )}

              <div className="bg-slate-950/80 border border-white/10 rounded-xl px-2 py-1 sm:px-3.5 sm:py-2 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 sm:gap-4 text-[10px] sm:text-xs text-slate-300 font-mono-hud max-w-full">
                {!telemetry.isArena && telemetry.gameMode !== 'trick' && (
                  <div className="whitespace-nowrap">
                    <span className="text-slate-400 mr-1 sm:mr-1.5">Time</span>
                    <span className="text-white font-bold">{formatMs(telemetry.lapTimeMs)}</span>
                  </div>
                )}
                {telemetry.bestLapMs !== null && !isSoloHud && (
                  <div className="whitespace-nowrap">
                    <span className="text-slate-400 mr-1 sm:mr-1.5">Best</span>
                    <span className="text-emerald-400 font-bold">{formatMs(telemetry.bestLapMs)}</span>
                  </div>
                )}
                {telemetry.driftScore > 0 && (
                  <div className="whitespace-nowrap">
                    <span className="text-slate-400 mr-1">Drift</span>
                    <span className="text-amber-400 font-bold">{telemetry.driftScore}</span>
                  </div>
                )}
                {telemetry.airScore > 0 && (
                  <div className="whitespace-nowrap">
                    <span className="text-slate-400 mr-1">Air</span>
                    <span className="text-cyan-400 font-bold">{telemetry.airScore}</span>
                  </div>
                )}
                {telemetry.nearMissCount > 0 && (
                  <div className="whitespace-nowrap">
                    <span className="text-slate-400 mr-1">{t.nearMisses}</span>
                    <span className="text-emerald-300 font-bold">{telemetry.nearMissCount}</span>
                  </div>
                )}
                {telemetry.isArena && (
                  <div className="whitespace-nowrap flex items-center gap-1 text-amber-300 font-bold">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    <span>{telemetry.starsCollected}/{telemetry.totalStars}</span>
                  </div>
                )}
                {telemetry.damageStage > 0 && (
                  <div className={`whitespace-nowrap font-bold ${telemetry.damageStage >= 2 ? 'text-rose-400' : 'text-amber-300'}`}>
                    DMG {telemetry.damageStage}/3
                  </div>
                )}
              </div>

              {/* Sleek cornered x1→x10 Combo Badge with hairline gradient decay bar */}
              {telemetry.currentCombo > 1 && telemetry.comboTimerRatio > 0 && (
                <div className="self-start bg-slate-950/76 border border-white/12 border-l-2 border-l-amber-400 rounded-md px-2.5 py-1 shadow-md min-w-[92px] sm:min-w-[118px]">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[9px] font-bold uppercase tracking-widest text-amber-300/80">
                      Combo
                    </span>
                    <span className="font-display text-sm sm:text-base font-bold italic text-amber-300 font-mono-hud leading-none">
                      x{telemetry.currentCombo}
                    </span>
                  </div>
                  <div className="mt-1 w-full h-1 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 origin-left"
                      style={{ transform: `scaleX(${telemetry.comboTimerRatio})` }}
                    />
                  </div>
                </div>
              )}

              {/* Compact Active Mission Badge */}
              {activeMission && telemetry.phase === 'racing' && (
                <div className="self-start bg-slate-950/80 border border-sky-400/35 rounded-lg px-2.5 py-1 flex items-center gap-2 text-[10px] sm:text-[11px]">
                  <Target className="w-3 h-3 text-sky-400 shrink-0" />
                  <span className="text-slate-200 font-semibold truncate max-w-[165px]">
                    {activeMission.label}
                  </span>
                  <span className="font-mono-hud text-amber-300 font-bold shrink-0">
                    +{activeMission.rewardCredits} CR
                  </span>
                </div>
              )}

              {canFinishAnytime && telemetry.phase === 'racing' && (
                <button
                  type="button"
                  onClick={onFinishArena}
                  className="pointer-events-auto self-start rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-[11px] sm:text-xs px-3 py-1 transition-colors cursor-pointer shadow-md"
                >
                  {t.bankAndExit}
                </button>
              )}

              {telemetry.isArena && telemetry.phase === 'racing' && (
                <div className="pointer-events-auto self-start flex flex-col gap-1">
                  <div className="stunt-arena-sectors" role="group" aria-label="Sector Select">
                    {FOUNDRY_SECTOR_META.map((sec) => {
                      const active = (telemetry.foundrySector ?? 'yard') === sec.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => onSelectFoundrySector?.(sec.id)}
                          className={`stunt-arena-sector-btn ${active ? 'is-active' : ''}`}
                          title={sec.tip}
                        >
                          <span className="stunt-arena-sector-idx">{sec.index}</span>
                          <span>{sec.id.toUpperCase()}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2 px-1.5 text-[10px] font-mono-hud">
                    <span className="stunt-arena-contact">
                      {[0, 1, 2, 3].map((idx) => (
                        <span
                          key={idx}
                          className={`stunt-arena-wheel-pip ${idx < (telemetry.foundryGrounded ?? 4) ? 'is-on' : ''}`}
                        />
                      ))}
                      <span>{telemetry.foundryAltitudeM ?? 0}m</span>
                    </span>
                    {telemetry.foundryEvent && (
                      <span className="stunt-arena-event">{telemetry.foundryEvent}</span>
                    )}
                  </div>
                </div>
              )}
            </div>

          {/* Top-Right: Live Circuit Minimap + Camera [C], (Browser Audio), & Pause stacked neatly below */}
          <div className="race-tools pointer-events-auto flex shrink-0 flex-col items-end gap-1.5 sm:gap-2 scale-[0.84] min-[420px]:scale-[0.9] sm:scale-100 origin-top-right">
            <Minimap
              ref={minimapRef}
              trackOutline={trackOutline}
              trackLengthKm={telemetry.trackLengthKm}
            />

            {utilityButtons}
          </div>
        </div>
        )}

        {/* Center Dynamic Alerts — strictly separated below top cards & Chase [C] button on every viewport */}
        <div className="pointer-events-none flex w-full flex-col items-center gap-1.5 px-2 mt-1 sm:mt-2 pt-0.5">
          {/* Subtle translucent Arena Ring Direction Pointer */}
          {telemetry.phase === 'racing' &&
            telemetry.isArena &&
            !telemetry.isRespawning &&
            telemetry.nextRingAngle != null &&
            telemetry.nextRingDist != null && (
              <div className="flex items-center gap-1.5 rounded-full bg-slate-950/68 border border-white/12 px-2.5 py-0.5 shadow-md text-[10px] sm:text-[11px] font-mono-hud">
                <Navigation
                  className="w-3 h-3 text-cyan-300 transition-transform duration-75"
                  style={{ transform: `rotate(${(-telemetry.nextRingAngle * 180) / Math.PI}deg)` }}
                />
                <span className="text-cyan-200/90 font-semibold tracking-wider uppercase">Ring</span>
                <span className="text-white font-bold">{telemetry.nextRingDist}m</span>
              </div>
            )}

          {telemetry.phase === 'countdown' && (
            <div className="mt-4 sm:mt-8 bg-slate-950/90 border border-sky-400/50 rounded-2xl px-8 sm:px-10 py-4 sm:py-5 shadow-2xl text-center">
              <div className="text-xs font-medium tracking-widest text-sky-300 mb-1">
                Level {telemetry.levelId} · {telemetry.levelName}
              </div>
              <div className="font-display text-6xl sm:text-7xl font-bold italic text-white leading-none font-mono-hud">
                {telemetry.countdownValue > 0 ? telemetry.countdownValue : 'GO!'}
              </div>
            </div>
          )}

          {telemetry.phase === 'racing' && telemetry.isRespawning && (
            <div className="bg-rose-950/90 border border-rose-500/70 rounded-xl px-4 sm:px-5 py-2 text-center shadow-xl">
              <div className="font-display text-sm sm:text-lg font-bold text-rose-200">
                Crash Impact · Respawning onto Track ({telemetry.respawnTimer.toFixed(1)}s)
              </div>
            </div>
          )}

          {telemetry.phase === 'racing' && !telemetry.isRespawning && telemetry.isOffTrack && (
            <div className="bg-amber-950/90 border border-amber-500/70 rounded-xl px-3.5 py-1.5 text-[11px] sm:text-xs font-semibold text-amber-200 shadow-lg">
              Off-Track Dirt · Speed Reduced -45%
            </div>
          )}

          {telemetry.phase === 'racing' &&
            !telemetry.isRespawning &&
            telemetry.sharpTurnAlert && (
              <div className="bg-slate-950/90 border border-amber-400/80 rounded-xl px-3.5 py-1.5 flex items-center gap-1.5 shadow-lg">
                {telemetry.sharpTurnAlert === 'left' ? (
                  <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
                ) : null}
                <span className="font-display text-xs sm:text-sm font-bold tracking-wider text-amber-300">
                  {telemetry.sharpTurnAlert === 'left' ? 'Sharp Left Ahead' : 'Sharp Right Ahead'}
                </span>
                {telemetry.sharpTurnAlert === 'right' ? (
                  <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
                ) : null}
              </div>
            )}

          {telemetry.phase === 'racing' && telemetry.isAirborne && (
            <div className="bg-cyan-950/90 border border-cyan-400/70 rounded-xl px-4 py-1.5 text-[11px] sm:text-xs font-bold tracking-wide text-cyan-200 shadow-lg flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
              <span>AIR TIME {telemetry.airTime.toFixed(1)}s{telemetry.currentCombo > 1 ? ` · x${telemetry.currentCombo}` : ''}</span>
            </div>
          )}

          {telemetry.phase === 'racing' && !telemetry.isAirborne && telemetry.stuntBanner && (
            <div className="bg-slate-950/90 border border-amber-400/75 rounded-xl px-4 py-1.5 text-xs sm:text-sm font-display font-bold tracking-wide text-amber-300 shadow-xl">
              {telemetry.stuntBanner}
            </div>
          )}

          {telemetry.phase === 'racing' && telemetry.isDrifting && !telemetry.isAirborne && (
            <div className="bg-sky-950/85 border border-sky-400/60 rounded-xl px-3.5 py-1.5 text-[11px] sm:text-xs font-bold tracking-wide text-sky-200 shadow-lg">
              Powerslide Drift{telemetry.currentCombo > 1 ? ` x${telemetry.currentCombo}` : ''} · Charging Nitro
            </div>
          )}

          {/* Optional Once-Per-Run Repair & Keep Combo Card */}
          {telemetry.phase === 'racing' && telemetry.showReviveCard && telemetry.reviveAvailable && (
            <div className="pointer-events-auto fixed bottom-32 left-1/2 -translate-x-1/2 z-[70] bg-slate-950/95 border border-rose-500/75 rounded-2xl px-5 py-3.5 shadow-2xl flex flex-col items-center gap-2.5">
              <div className="flex items-center gap-2 text-rose-400 font-display text-base font-bold">
                <ShieldAlert className="w-5 h-5" />
                <span>{t.repairTitle}</span>
              </div>
              <div className="flex items-center gap-2">
                {rewardedAdsSupported && (
                  <button
                    type="button"
                    disabled={rewardAdLoading}
                    onClick={onWatchReviveAd}
                    className="rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-xs sm:text-sm px-4 py-2 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Tv className="w-4 h-4" />
                    <span>{t.repairBtn}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onDismissRevive}
                  className="rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs px-3 py-2 cursor-pointer"
                >
                  {t.skipBtn}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Menu Overlay: 4-Map Selector OR Unobstructed 3D Car Showroom Garage */}
      {telemetry.phase === 'menu' && menuTab === 'garage' && (
        <div className="pointer-events-none fixed inset-0 z-0 flex flex-col justify-end lg:flex-row lg:items-stretch lg:justify-end">
          {/* Unobstructed Left/Top Showroom Area: Header, Orbit Hint & Live Stat Bars */}
          <div className="garage-showroom pointer-events-none fixed left-0 top-0 right-0 lg:right-[364px] bottom-[42dvh] lg:bottom-0 flex flex-col justify-between p-3 sm:p-4 lg:p-5">
            {/* Top-left floating compact showroom header */}
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl bg-slate-950/88 border border-white/15 px-3 py-2 shadow-xl">
                <button
                  type="button"
                  onClick={() => switchMenuTab('circuits')}
                  className="flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 px-2.5 py-1 text-[11px] font-bold text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>{t.tracksTab}</span>
                </button>
                <span className="font-display text-sm font-bold tracking-wide text-white hidden sm:inline">
                  Velocity Drift Pro
                </span>
                <div className="flex items-center gap-1 text-xs font-mono-hud text-amber-300 font-bold whitespace-nowrap">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  <span>{saveData.coins.toLocaleString()} CR</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSetTimeOfDay(telemetry.timeOfDay === 'day' ? 'night' : 'day')}
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    telemetry.timeOfDay === 'night'
                      ? 'bg-indigo-950/90 border-indigo-400/70 text-indigo-200'
                      : 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                  }`}
                >
                  {telemetry.timeOfDay === 'night' ? (
                    <Moon className="w-3 h-3 text-indigo-300" />
                  ) : (
                    <Sun className="w-3 h-3 text-amber-300" />
                  )}
                  <span>{telemetry.timeOfDay === 'night' ? t.night : t.day}</span>
                </button>
              </div>

              {/* Compact showroom camera angle helper / drag hint */}
              <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl bg-slate-950/82 border border-white/12 px-2.5 py-1.5 text-[11px] text-slate-300 shadow-lg">
                <Rotate3d className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                <span className="hidden sm:inline whitespace-nowrap">Drag to orbit</span>
                <button
                  type="button"
                  onClick={() => focusPart('hero')}
                  className={`ml-0.5 rounded-md px-2 py-0.5 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    garageFocus === 'hero'
                      ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50'
                      : 'bg-slate-800/80 text-slate-300 hover:text-white border border-white/10'
                  }`}
                >
                  Reset View
                </button>
              </div>
            </div>

            {/* Bottom-left (desktop vertical card) / compact horizontal 3-col strip (portrait) */}
            <div className="pointer-events-none flex items-end justify-between gap-2">
              <div className="garage-specs w-full max-w-full sm:max-w-[340px] lg:max-w-[235px] rounded-xl bg-slate-950/88 border border-white/15 px-3 py-2 lg:py-2.5 shadow-xl">
                <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                  <span className="text-white truncate">{activeCarSpec.name}</span>
                  <span className="text-cyan-300 shrink-0">
                    {previewedItem ? 'Preview' : activeCarSpec.carClass}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-1 lg:gap-2">
                  {(
                    [
                      { label: 'Top Speed', value: carStats.topSpeed, barClass: 'bg-sky-400' },
                      { label: 'Drift Grip', value: carStats.driftGrip, barClass: 'bg-amber-400' },
                      { label: 'Nitro Boost', value: carStats.nitroBoost, barClass: 'bg-cyan-300' },
                    ] as const
                  ).map((stat) => (
                    <div key={stat.label} className="space-y-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 text-[10px] lg:text-[11px] leading-none">
                        <span className="font-semibold text-slate-200 truncate">{stat.label}</span>
                        <span className="font-mono-hud tabular-nums font-bold text-white shrink-0">{stat.value}</span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full w-full origin-left transition-transform duration-300 ease-out ${stat.barClass}`}
                          style={{ transform: `scaleX(${Math.max(0.05, stat.value / 100)})` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              {trialLabel && (
                <div className="hidden sm:flex items-center gap-1.5 rounded-xl bg-cyan-950/90 border border-cyan-400/50 px-3 py-1.5 text-[11px] font-bold text-cyan-200 shadow-lg whitespace-nowrap">
                  <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                  <span>1-Race Trial: {trialLabel}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right-Docked Desktop Customization Panel / Compact Portrait Bottom Drawer */}
          <aside className="garage-aside pointer-events-auto flex w-full max-h-[42dvh] flex-col rounded-t-2xl border border-b-0 border-white/15 bg-slate-950/92 shadow-2xl lg:h-full lg:max-h-full lg:w-[364px] lg:rounded-none lg:rounded-l-2xl lg:border-y-0 lg:border-r-0">
            {/* Compact drawer header & camera focus tabs */}
            <div className="shrink-0 border-b border-white/10 px-3.5 pt-2.5 pb-2.5 lg:px-4 lg:pt-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 bg-slate-900/90 border border-white/10 rounded-xl p-0.5">
                  <button
                    type="button"
                    onClick={() => switchMenuTab('circuits')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {t.tracksTab}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMenuTab('garage')}
                    className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-400 text-slate-950 flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Wrench className="w-3 h-3" />
                    <span>{t.garageTab}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="flex items-center justify-center p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-white transition-colors cursor-pointer"
                  aria-label={telemetry.audioMuted ? 'Unmute Audio' : 'Mute Audio'}
                >
                  {telemetry.audioMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                </button>
              </div>

              {/* Clean Build-A-Car Style Part-Tab Bar (CARS, PAINT, WING, RIMS, GLOW) */}
              <div className="grid grid-cols-5 gap-1" role="tablist" aria-label="Garage part categories">
                {(
                  [
                    { id: 'car', label: 'CARS' },
                    { id: 'paint', label: 'PAINT' },
                    { id: 'spoiler', label: 'WING' },
                    { id: 'rim', label: 'RIMS' },
                    { id: 'underglow', label: 'GLOW' },
                  ] as const
                ).map((tab) => {
                  const active = garagePartTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => switchGaragePartTab(tab.id)}
                      className={`rounded-xl py-2 text-[10px] font-black tracking-wider border transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-amber-400 border-amber-300 text-slate-950 shadow-md'
                          : 'bg-slate-900/85 border-white/12 text-slate-300 hover:text-white hover:border-white/30'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Category Items (zero clutter, immediate 3D bolt-on swap) */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 py-3 space-y-3 lg:px-4">
              {/* Try-Before-You-Buy Live Preview Action Card for locked WING / RIMS / GLOW */}
              {previewedItem && previewedItem.kind !== 'paint' && (
                <div className="flex flex-col gap-2 bg-cyan-950/80 border border-cyan-400/55 rounded-xl px-3 py-2.5 text-xs shadow-lg">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[9px] font-bold uppercase tracking-wider text-cyan-300">
                        Live Preview
                      </div>
                      <div className="text-white font-bold truncate">
                        {previewedItem.name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewedItem(null);
                        onRevertPreview();
                      }}
                      className="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-900/90 border border-white/15 text-slate-300 hover:text-white cursor-pointer shrink-0"
                    >
                      Revert
                    </button>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      disabled={saveData.coins < previewedItem.cost}
                      onClick={() => {
                        if (previewedItem.kind === 'car') onSelectOrBuyCar(previewedItem.id as CarId);
                        else if (previewedItem.kind === 'spoiler') onSelectOrBuySpoiler(previewedItem.id as SpoilerStyleId);
                        else if (previewedItem.kind === 'rim') onSelectOrBuyRim(previewedItem.id as RimFinishId);
                        else onSelectOrBuyUnderglow(previewedItem.id as UnderglowId);
                        setPreviewedItem(null);
                      }}
                      className={`w-full px-3 py-2 rounded-lg font-extrabold text-[11px] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        saveData.coins >= previewedItem.cost
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 cursor-pointer'
                          : 'bg-slate-800/80 border border-white/10 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <Lock className="w-3 h-3 shrink-0" />
                      <span>Unlock — {previewedItem.cost} CR</span>
                    </button>
                    {rewardedAdsSupported && (
                      <button
                        type="button"
                        disabled={rewardAdLoading}
                        onClick={() => onTrialGarageItem(previewedItem.kind, previewedItem.id)}
                        className="w-full px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-extrabold text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Tv className="w-3.5 h-3.5 shrink-0" />
                        <span>Watch Ad — Free 1-Race Trial</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* CARS Tab — Selectable 8-Car Roster with live 3D showroom swap */}
              {garagePartTab === 'car' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold tracking-wider text-slate-300 uppercase">
                      8-Car Roster
                    </span>
                    <span className="text-[10px] text-slate-400">Tap to inspect</span>
                  </div>
                  <div className="space-y-2">
                    {CAR_ROSTER.map((car) => {
                      const unlocked = unlockedCars.includes(car.id);
                      const equipped = equippedCar === car.id;
                      const isPreview = previewedItem?.kind === 'car' && previewedItem.id === car.id;
                      const canBuy = !unlocked && saveData.coins >= car.cost;
                      return (
                        <button
                          key={car.id}
                          type="button"
                          onClick={() => {
                            focusPart('hero');
                            if (unlocked) {
                              setPreviewedItem(null);
                              onSelectOrBuyCar(car.id);
                            } else {
                              onPreviewCar(car.id);
                              setPreviewedItem({ kind: 'car', id: car.id, name: car.name, cost: car.cost });
                            }
                          }}
                          className={`w-full rounded-xl px-3 py-2.5 border text-left transition-all active:scale-[0.98] cursor-pointer ${
                            isPreview
                              ? 'bg-cyan-950/90 border-cyan-400 text-cyan-100 shadow-md'
                              : equipped && !previewedItem
                              ? 'bg-sky-950/90 border-sky-400 text-white'
                              : unlocked
                              ? 'bg-slate-900/80 border-white/15 text-slate-200 hover:border-white/40'
                              : canBuy
                              ? 'bg-slate-900/75 border-amber-400/50 text-amber-100 hover:bg-amber-950/40'
                              : 'bg-slate-900/55 border-white/10 text-slate-300 hover:border-cyan-400/45'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-extrabold truncate">{car.name}</span>
                                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                                  {car.carClass}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">{car.subtitle}</div>
                            </div>
                            <span className="text-[10px] font-mono-hud font-bold shrink-0">
                              {isPreview ? (
                                <span className="text-cyan-300">Preview</span>
                              ) : equipped ? (
                                <span className="text-sky-300 flex items-center gap-0.5"><Check className="w-3 h-3" /> {t.equipped}</span>
                              ) : unlocked ? (
                                <span className="text-slate-400">{t.owned}</span>
                              ) : (
                                <span className={canBuy ? 'text-amber-300' : 'text-slate-400'}>{car.cost.toLocaleString()} CR</span>
                              )}
                            </span>
                          </div>
                          <div className="mt-1.5 grid grid-cols-3 gap-1.5 text-[9px] font-mono-hud text-slate-400">
                            <span>SPD <strong className="text-sky-300">{car.baseStats.topSpeed}</strong></span>
                            <span>DRF <strong className="text-amber-300">{car.baseStats.driftGrip}</strong></span>
                            <span>NTR <strong className="text-cyan-300">{car.baseStats.nitroBoost}</strong></span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* PAINT Tab — Always free to equip immediately */}
              {garagePartTab === 'paint' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold tracking-wider text-slate-300 uppercase">
                      Body Paint
                    </span>
                    <span className="text-[10px] font-bold text-emerald-400">
                      All Free
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PAINT_FINISHES.map((p) => {
                      const equipped = saveData.equippedPaint === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            focusPart('paint');
                            setPreviewedItem(null);
                            onSelectOrBuyPaint(p.id);
                          }}
                          className={`rounded-xl px-2.5 py-2.5 border text-left flex items-center gap-2 transition-all active:scale-[0.97] cursor-pointer ${
                            equipped
                              ? 'bg-sky-950/90 border-sky-400 text-white shadow-md'
                              : 'bg-slate-900/80 border-white/15 text-slate-200 hover:border-white/40'
                          }`}
                        >
                          <span
                            className="w-6 h-6 rounded-full border border-white/45 shrink-0 shadow-inner"
                            style={{ backgroundColor: p.swatchHex }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-semibold truncate">{p.name}</div>
                            <div className="text-[10px] font-mono-hud flex items-center gap-1">
                              {equipped ? (
                                <span className="text-sky-300 flex items-center gap-0.5"><Check className="w-3 h-3" /> {t.equipped}</span>
                              ) : (
                                <span className="text-emerald-400">Free</span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* WING Tab — Rear Spoiler Styles with live try-before-you-buy swap */}
              {garagePartTab === 'spoiler' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold tracking-wider text-slate-300 uppercase">
                      Rear Spoiler
                    </span>
                    <span className="text-[10px] text-slate-400">Tap to try live</span>
                  </div>
                  <div className="space-y-2">
                    {SPOILER_STYLES.map((s) => {
                      const unlocked = saveData.unlockedSpoilers.includes(s.id);
                      const equipped = saveData.equippedSpoiler === s.id;
                      const isPreview = previewedItem?.kind === 'spoiler' && previewedItem.id === s.id;
                      const canBuy = !unlocked && saveData.coins >= s.cost;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            focusPart('spoiler');
                            if (unlocked) {
                              setPreviewedItem(null);
                              onSelectOrBuySpoiler(s.id);
                            } else {
                              onPreviewSpoiler(s.id);
                              setPreviewedItem({ kind: 'spoiler', id: s.id, name: s.name, cost: s.cost });
                            }
                          }}
                          className={`w-full rounded-xl px-3 py-2.5 border flex items-center justify-between text-left transition-all active:scale-[0.98] cursor-pointer ${
                            isPreview
                              ? 'bg-cyan-950/90 border-cyan-400 text-cyan-100 shadow-md'
                              : equipped && !previewedItem
                              ? 'bg-sky-950/90 border-sky-400 text-white'
                              : unlocked
                              ? 'bg-slate-900/80 border-white/15 text-slate-200 hover:border-white/40'
                              : canBuy
                              ? 'bg-slate-900/75 border-amber-400/50 text-amber-100 hover:bg-amber-950/40'
                              : 'bg-slate-900/55 border-white/10 text-slate-300 hover:border-cyan-400/45'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="text-xs font-bold truncate">{s.name}</div>
                            <div className="text-[10px] text-slate-400 truncate">{s.subtitle}</div>
                          </div>
                          <span className="text-[10px] font-mono-hud font-bold shrink-0 flex items-center gap-1">
                            {isPreview ? (
                              <span className="text-cyan-300">Preview</span>
                            ) : equipped ? (
                              <span className="text-sky-300 flex items-center gap-0.5"><Check className="w-3 h-3" /> {t.equipped}</span>
                            ) : unlocked ? (
                              <span className="text-slate-400">{t.owned}</span>
                            ) : (
                              <span className={canBuy ? 'text-amber-300' : 'text-slate-400'}>{s.cost} CR</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* RIMS Tab — Alloy Rims with live try-before-you-buy swap */}
              {garagePartTab === 'rim' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold tracking-wider text-slate-300 uppercase">
                      Alloy Rims
                    </span>
                    <span className="text-[10px] text-slate-400">Tap to try live</span>
                  </div>
                  <div className="space-y-2">
                    {RIM_FINISHES.map((r) => {
                      const unlocked = saveData.unlockedRims.includes(r.id);
                      const equipped = saveData.equippedRim === r.id;
                      const isPreview = previewedItem?.kind === 'rim' && previewedItem.id === r.id;
                      const canBuy = !unlocked && saveData.coins >= r.cost;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => {
                            focusPart('rim');
                            if (unlocked) {
                              setPreviewedItem(null);
                              onSelectOrBuyRim(r.id);
                            } else {
                              onPreviewRim(r.id);
                              setPreviewedItem({ kind: 'rim', id: r.id, name: r.name, cost: r.cost });
                            }
                          }}
                          className={`w-full rounded-xl px-3 py-2.5 border flex items-center justify-between text-left transition-all active:scale-[0.98] cursor-pointer ${
                            isPreview
                              ? 'bg-cyan-950/90 border-cyan-400 text-cyan-100 shadow-md'
                              : equipped && !previewedItem
                              ? 'bg-sky-950/90 border-sky-400 text-white'
                              : unlocked
                              ? 'bg-slate-900/80 border-white/15 text-slate-200 hover:border-white/40'
                              : canBuy
                              ? 'bg-slate-900/75 border-amber-400/50 text-amber-100 hover:bg-amber-950/40'
                              : 'bg-slate-900/55 border-white/10 text-slate-300 hover:border-cyan-400/45'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-6 h-6 rounded-full border border-white/45 shrink-0"
                              style={{ backgroundColor: r.swatchHex }}
                            />
                            <span className="text-xs font-bold truncate">{r.name}</span>
                          </div>
                          <span className="text-[10px] font-mono-hud font-bold shrink-0">
                            {isPreview ? (
                              <span className="text-cyan-300">Preview</span>
                            ) : equipped ? (
                              <span className="text-sky-300 flex items-center gap-0.5"><Check className="w-3 h-3" /> {t.equipped}</span>
                            ) : unlocked ? (
                              <span className="text-slate-400">{t.owned}</span>
                            ) : (
                              <span className={canBuy ? 'text-amber-300' : 'text-slate-400'}>{r.cost} CR</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* GLOW Tab — Neon Underglow with live try-before-you-buy swap */}
              {garagePartTab === 'underglow' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-bold tracking-wider text-slate-300 uppercase flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3 text-cyan-400" />
                      <span>Neon Underglow</span>
                    </span>
                    <span className="text-[10px] text-slate-400">Tap to try live</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {UNDERGLOW_COLORS.map((u) => {
                      const unlocked = u.id === 'none' || unlockedUnderglows.includes(u.id);
                      const equipped = equippedUnderglow === u.id;
                      const isPreview = previewedItem?.kind === 'underglow' && previewedItem.id === u.id;
                      const canBuy = !unlocked && saveData.coins >= u.cost;
                      return (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => {
                            focusPart('underglow');
                            if (unlocked) {
                              setPreviewedItem(null);
                              onSelectOrBuyUnderglow(u.id);
                            } else {
                              onPreviewUnderglow(u.id);
                              setPreviewedItem({ kind: 'underglow', id: u.id, name: `${u.name} Glow`, cost: u.cost });
                            }
                          }}
                          className={`rounded-xl px-2.5 py-2.5 border text-left flex items-center gap-2 transition-all active:scale-[0.97] cursor-pointer ${
                            isPreview
                              ? 'bg-cyan-950/90 border-cyan-400 text-cyan-100 shadow-md'
                              : equipped && !previewedItem
                              ? 'bg-sky-950/90 border-sky-400 text-white'
                              : unlocked
                              ? 'bg-slate-900/80 border-white/15 text-slate-200 hover:border-white/40'
                              : canBuy
                              ? 'bg-slate-900/75 border-amber-400/50 text-amber-100 hover:bg-amber-950/40'
                              : 'bg-slate-900/55 border-white/10 text-slate-300 hover:border-cyan-400/45'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full border border-white/45 shrink-0"
                            style={{
                              backgroundColor: u.swatchHex,
                              boxShadow: u.id === 'none' ? undefined : `0 0 10px ${u.swatchHex}`,
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-semibold truncate">{u.name}</div>
                            <div className="text-[10px] font-mono-hud flex items-center gap-1">
                              {isPreview ? (
                                <span className="text-cyan-300">Preview</span>
                              ) : equipped ? (
                                <span className="text-sky-300 flex items-center gap-0.5"><Check className="w-3 h-3" /> {t.equipped}</span>
                              ) : unlocked ? (
                                <span className="text-slate-400">{u.cost === 0 ? 'Free' : t.owned}</span>
                              ) : (
                                <span className={canBuy ? 'text-amber-300' : 'text-slate-400'}>{u.cost} CR</span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Pinned high-contrast DRIVE! CTA */}
            <div className="shrink-0 border-t border-white/10 p-3 lg:p-4">
              <button
                type="button"
                onClick={() => {
                  setPreviewedItem(null);
                  onStartRace();
                }}
                className="w-full py-3 lg:py-3.5 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 active:scale-[0.99] text-slate-950 font-display text-lg font-black tracking-wider transition-all cursor-pointer shadow-xl flex items-center justify-center gap-2"
              >
                <Zap className="w-5 h-5 fill-slate-950" />
                <span>DRIVE!</span>
              </button>
              <div className="mt-1 text-center text-[10px] font-semibold text-slate-400 truncate">
                {telemetry.levelName}
              </div>
            </div>
          </aside>
        </div>
      )}

      {telemetry.phase === 'menu' && menuTab === 'circuits' && (
        <div className="pointer-events-auto fixed inset-0 z-0 flex menu-shell p-3 sm:p-4 items-center justify-center bg-slate-950/40">
          <div className="game-panel w-full overflow-y-auto overscroll-contain bg-slate-950/92 border border-white/15 rounded-2xl p-4 sm:p-6 shadow-2xl max-w-4xl max-h-[calc(100dvh-2rem)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xs font-semibold tracking-wider text-sky-400">Velocity Drift Pro</h1>
                <span className="text-slate-600">·</span>
                <div className="flex items-center gap-1 text-xs font-mono-hud text-amber-300 font-bold">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  <span>{saveData.coins.toLocaleString()} CR</span>
                </div>
                <span className="text-slate-600">·</span>
                {/* Compact DAY / NIGHT toggle pill */}
                <button
                  type="button"
                  onClick={() => onSetTimeOfDay(telemetry.timeOfDay === 'day' ? 'night' : 'day')}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                    telemetry.timeOfDay === 'night'
                      ? 'bg-indigo-950/90 border-indigo-400/70 text-indigo-200'
                      : 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                  }`}
                >
                  {telemetry.timeOfDay === 'night' ? (
                    <Moon className="w-3 h-3 text-indigo-300" />
                  ) : (
                    <Sun className="w-3 h-3 text-amber-300" />
                  )}
                  <span>{telemetry.timeOfDay === 'night' ? t.night : t.day}</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Compact 7-language toggle */}
                <div className="flex items-center gap-0.5 bg-slate-900/90 border border-white/10 rounded-lg px-1 py-0.5">
                  <Globe className="w-3 h-3 text-slate-400 mr-0.5" />
                  {LANGUAGE_LABELS.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => onSetLanguage(l.code)}
                      className={`px-1 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                        (saveData.language || 'en') === l.code
                          ? 'bg-sky-500 text-slate-950'
                          : 'text-slate-400 hover:text-white'
                      }`}
                      title={l.label}
                    >
                      {l.flag}
                    </button>
                  ))}
                </div>
                {utilityButtons}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
              <div className="flex items-center gap-1.5 bg-slate-900/90 border border-white/10 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => switchMenuTab('circuits')}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer bg-sky-500 text-slate-950 whitespace-nowrap"
                >
                  {t.tracksTab}
                </button>
                <button
                  type="button"
                  onClick={() => switchMenuTab('garage')}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer text-slate-300 hover:text-white whitespace-nowrap"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>{t.garageTab}</span>
                </button>
              </div>

              <div className="flex items-center gap-2.5 text-xs font-mono-hud text-slate-200 flex-wrap">
                <button
                  type="button"
                  disabled={!canClaimDaily}
                  onClick={onClaimDailyCrate}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold flex items-center gap-1 transition-colors ${
                    canClaimDaily
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200 hover:bg-emerald-500/30 cursor-pointer'
                      : 'bg-slate-900/60 border-white/10 text-slate-400 cursor-default'
                  }`}
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>{canClaimDaily ? `${t.dailyCrate} +${nextCrateReward}` : t.dailyClaimed}</span>
                </button>
                <div className="flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5 text-sky-400" />
                  <span className="font-bold text-white">{saveData.bestScore.toLocaleString()}</span>
                </div>
                {saveData.bestDriftCombo > 1 && (
                  <div className="text-amber-300 font-bold">
                    x{saveData.bestDriftCombo}
                  </div>
                )}
              </div>
            </div>

            {/* 5 Selectable Game Mode Pills reusing all 4 maps */}
            <div className="flex flex-wrap items-center gap-1.5 mb-3">
              {GAME_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onSetGameMode(m)}
                  className={`px-3 py-1 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                    telemetry.gameMode === m
                      ? 'bg-amber-400 border-amber-200 text-slate-950'
                      : 'bg-slate-900/80 border-white/10 text-slate-300 hover:border-white/30'
                  }`}
                >
                  {getModeLabel(m, t)}
                </button>
              ))}
              {trialLabel && (
                <span className="text-[11px] font-bold text-cyan-300 ml-auto">
                  Trial: {trialLabel}
                </span>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-2 mb-3.5">
              <button
                type="button"
                onClick={onStartRace}
                className="flex-1 py-3 px-6 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-lg font-bold tracking-wide transition-colors cursor-pointer shadow-lg"
              >
                {telemetry.levelId === 4
                  ? `${t.launchArena}: ${telemetry.levelName}`
                  : `${t.startRace} · ${getModeLabel(telemetry.gameMode, t)}: ${telemetry.levelName}`}
              </button>
              {rewardedAdsSupported && (
                <button
                  type="button"
                  disabled={startNitroReady || rewardAdLoading}
                  onClick={onWatchStartNitroAd}
                  className={`py-3 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors shrink-0 ${
                    startNitroReady
                      ? 'bg-emerald-950/80 border border-emerald-400/50 text-emerald-300 cursor-default'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                  }`}
                >
                  <Zap className="w-4 h-4" />
                  <span>{startNitroReady ? t.nitroBoosted : t.startNitroAd}</span>
                </button>
              )}
            </div>

            {/* 4 Selectable Map Cards (3 Circuits + Skyline Mega Ramp Arena) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
              {LEVEL_LIST.map((lvl) => {
                const isUnlocked = saveData.unlockedLevels.includes(lvl.id);
                const selected = telemetry.levelId === lvl.id && isUnlocked;
                const unlockCost = LEVEL_UNLOCK_COST[lvl.id];
                const canAffordUnlock = !isUnlocked && saveData.coins >= unlockCost;

                return (
                  <div
                    key={lvl.id}
                    className={`rounded-xl p-3.5 border transition-colors flex flex-col justify-between ${
                      selected
                        ? lvl.isArena
                          ? 'bg-cyan-950/70 border-cyan-400 text-white shadow-md'
                          : 'bg-sky-950/65 border-sky-400 text-white shadow-md'
                        : isUnlocked
                        ? 'bg-slate-900/75 border-white/10 text-slate-300 hover:bg-slate-900 hover:border-white/25'
                        : 'bg-slate-900/50 border-white/10 text-slate-400'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!isUnlocked}
                      onClick={() => isUnlocked && onSelectLevel(lvl.id)}
                      className={`text-left w-full flex-1 flex flex-col justify-between ${
                        isUnlocked ? 'cursor-pointer' : 'cursor-default'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                          <span className="font-mono-hud text-slate-400 flex items-center gap-1">
                            {!isUnlocked && <Lock className="w-3 h-3 text-amber-400" />}
                            {lvl.isArena ? 'Arena' : `Level ${lvl.id}`}
                          </span>
                          <span className={`font-semibold ${DIFFICULTY_TEXT_COLOR[lvl.difficulty]}`}>
                            {lvl.difficulty}
                          </span>
                        </div>
                        <div className="font-display text-base font-bold text-white leading-snug mb-1">
                          {lvl.name}
                        </div>
                        <div className="text-[11px] font-medium text-sky-300 mb-1.5">
                          {lvl.subtitle}
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        {lvl.description}
                      </p>
                    </button>

                    {!isUnlocked && (
                      <div className="mt-2.5 pt-2 border-t border-white/10">
                        {canAffordUnlock ? (
                          <button
                            type="button"
                            onClick={() => onUnlockLevelWithCoins(lvl.id)}
                            className="w-full py-1.5 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Coins className="w-3.5 h-3.5" />
                            <span>Unlock ({unlockCost} CR)</span>
                          </button>
                        ) : (
                          <div className="text-[11px] text-slate-400 font-medium text-center">
                            Finish Level {lvl.id - 1} or {unlockCost} CR
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-slate-300 bg-slate-900/80 border border-white/10 rounded-xl p-3 mb-4">
              <div>
                <span className="text-slate-400 block mb-0.5">Steer</span>
                <span className="font-semibold text-white">
                  {oneHanded ? 'Slide left or right' : touchControlsEnabled ? 'Left / right buttons' : 'A / D or arrows'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5">
                  {touchControlsEnabled ? 'Accelerate / brake' : 'Gas / brake'}
                </span>
                <span className="font-semibold text-white">
                  {oneHanded ? 'Hold to drive, slide down to brake' : touchControlsEnabled ? 'Hold the pedals' : 'W / S or up / down'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5">Drift / Stunts</span>
                <span className="font-semibold text-white">
                  {oneHanded ? 'Slide down and steer' : 'Steer + brake · Hit ramps!'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5">
                  {touchControlsEnabled ? 'Nitro' : 'Nitro / camera'}
                </span>
                <span className="font-semibold text-white">
                  {oneHanded ? 'Slide up' : touchControlsEnabled ? 'Hold Nitro' : 'Spacebar / C'}
                </span>
              </div>
            </div>

            {touchControlsEnabled && (
              <button type="button" onClick={onToggleTouchMode}
                className="mb-3 rounded-lg border border-white/20 px-3 py-2 text-xs text-slate-200">
                Controls · {oneHanded ? 'One thumb' : 'Separate buttons'}
              </button>
            )}
            <details className="text-xs text-slate-300">
              <summary className="cursor-pointer">Credits and licences</summary>
              <p className="mt-2">Cipher by Kevin MacLeod (incompetech.com), Creative Commons Attribution 4.0 (creativecommons.org/licenses/by/4.0/).</p>
              <p>Engine by domasx2, tire by Tom Haigh (audible-edge), loop edited by qubodup (CC BY 3.0), and effects by Kenney. See the bundled audio credits for sources.</p>
              <p className="mt-1">Uses Playgama Bridge 2.5.2 under LGPL-3.0-or-later.</p>
              <a download href={import.meta.env.BASE_URL + 'LICENSES/Playgama-Bridge-NOTICE.txt'}
                className="underline">Bridge licence and replacement instructions</a>
              <a download href={import.meta.env.BASE_URL + 'LICENSES/Playgama-Bridge-2.5.2-source.zip'}
                className="ml-2 underline">Bridge source ZIP</a>
            </details>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {telemetry.phase === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center overflow-y-auto bg-slate-950/65 p-3">
          <div className="game-panel max-h-full overflow-y-auto max-w-sm w-full bg-slate-950/95 border border-white/15 rounded-2xl p-6 shadow-2xl text-center">
            <h2 className="font-display text-3xl font-bold text-white mb-2">Race Paused</h2>
            <p className="text-xs text-slate-400 mb-6">
              Level {telemetry.levelId}: {telemetry.levelName} · Lap {telemetry.lap} / {telemetry.totalLaps}
            </p>
            <div className="flex flex-col gap-3">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full py-3 px-4 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-base transition-colors cursor-pointer"
              >
                Resume Race
              </button>
              <button
                type="button"
                onClick={onStartRace}
                className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart Race</span>
              </button>
              <button
                type="button"
                onClick={onReturnToMenu}
                className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-200 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <MapPin className="w-4 h-4" />
                <span>Level Select</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Post-Race / Post-Run Summary Card */}
      {telemetry.phase === 'finished' && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center overflow-y-auto bg-slate-950/70 p-3">
          <div className="game-panel max-h-full overflow-y-auto max-w-md w-full bg-slate-950/95 border border-white/15 rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold">
                <Flag className="w-4 h-4" />
                <span>{telemetry.isArena ? 'Stunt Arena' : `Level ${telemetry.levelId}`} · {telemetry.levelName}</span>
              </div>
              {leaderboardStatus === 'submitted' && (
                <span className="text-[10px] font-bold text-emerald-300 bg-emerald-950/80 border border-emerald-500/40 rounded-md px-2 py-0.5">
                  Leaderboard Updated
                </span>
              )}
            </div>
            <h2 className="font-display text-3xl font-bold text-white mb-1">
              {telemetry.isArena
                ? 'Stunt Run Complete'
                : `Finished ${telemetry.position}${ordinal(telemetry.position)} Place`}
            </h2>
            <p className="text-xs text-slate-400 font-mono-hud mb-3">
              Total Time: {formatMs(telemetry.totalTimeMs)}
              {telemetry.bestLapMs && !telemetry.isArena ? ` · Best Lap: ${formatMs(telemetry.bestLapMs)}` : ''}
            </p>

            {/* Race / Stunt Rewards Summary */}
            <div className="grid grid-cols-2 gap-2.5 mb-3">
              <div className="bg-slate-900/80 border border-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between">
                <span className="text-xs text-slate-400">{t.credits}</span>
                <span className="font-mono-hud text-sm font-bold text-amber-300 flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  +{rewardAdClaimed ? lastRaceCoins * 2 : lastRaceCoins}
                </span>
              </div>
              <div className="bg-slate-900/80 border border-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between">
                <span className="text-xs text-slate-400">{t.totalScore}</span>
                <span className="font-mono-hud text-sm font-bold text-sky-300">
                  {lastRaceScore.toLocaleString()}
                </span>
              </div>
              <div className="bg-slate-900/80 border border-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between">
                <span className="text-xs text-slate-400">{t.bestCombo}</span>
                <span className="font-mono-hud text-sm font-bold text-amber-300">
                  x{Math.max(1, telemetry.bestDriftCombo)}
                </span>
              </div>
              <div className="bg-slate-900/80 border border-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between">
                <span className="text-xs text-slate-400">{t.airStunts}</span>
                <span className="font-mono-hud text-sm font-bold text-cyan-300">
                  {telemetry.airScore.toLocaleString()}
                </span>
              </div>
              {telemetry.nearMissCount > 0 && (
                <div className="bg-slate-900/80 border border-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between">
                  <span className="text-xs text-slate-400">{t.nearMisses}</span>
                  <span className="font-mono-hud text-sm font-bold text-emerald-300">
                    {telemetry.nearMissCount} (+{telemetry.nearMissScore})
                  </span>
                </div>
              )}
              {telemetry.isArena && (
                <div className="bg-slate-900/80 border border-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between">
                  <span className="text-xs text-slate-400">Stars</span>
                  <span className="font-mono-hud text-sm font-bold text-amber-300">
                    ★ {telemetry.starsCollected}/{telemetry.totalStars}
                  </span>
                </div>
              )}
            </div>

            {!telemetry.isArena && (
              <div className="space-y-1.5 mb-4">
                {telemetry.standings.map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between px-3.5 py-2 rounded-xl border text-sm ${
                      s.isPlayer
                        ? 'bg-sky-950/60 border-sky-400/50 text-white font-bold'
                        : 'bg-slate-900/70 border-white/10 text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono-hud w-5 text-slate-400">#{s.rank}</span>
                      <span
                        className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                        style={{ backgroundColor: s.colorHex }}
                      />
                      <span>{s.name}</span>
                    </div>
                    <span className="font-mono-hud text-xs text-slate-400">
                      {s.finishTimeMs ? formatMs(s.finishTimeMs) : `Lap ${s.lap}`}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-2.5">
              {/* Optional Rewarded Ad Button: 2x Credits */}
              {rewardedAdsSupported && lastRaceCoins > 0 && (
                <button
                  type="button"
                  disabled={rewardAdClaimed || rewardAdLoading}
                  onClick={onWatchRewardedAd}
                  className={`w-full py-3 px-4 rounded-xl font-display font-bold text-sm tracking-wide transition-colors flex items-center justify-center gap-2 ${
                    rewardAdClaimed
                      ? 'bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 cursor-default'
                      : rewardAdLoading
                      ? 'bg-amber-900/60 border border-amber-400/30 text-amber-200 cursor-wait'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer shadow-md'
                  }`}
                >
                  <Tv className="w-4 h-4" />
                  <span>
                    {rewardAdClaimed
                      ? `2x Credits Claimed (+${lastRaceCoins} Bonus)`
                      : rewardAdLoading
                      ? 'Loading Ad...'
                      : `Watch an ad to double credits (+${lastRaceCoins})`}
                  </span>
                </button>
              )}

              {telemetry.levelId < 4 && (
                <button
                  type="button"
                  onClick={onNextLevel}
                  className="w-full py-3.5 px-5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-lg font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>{telemetry.levelId === 3 ? 'Try Stunt Arena' : 'Next Track'}</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onStartRace}
                  className={`py-3 px-4 rounded-xl font-semibold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2 ${
                    telemetry.levelId === 4
                      ? 'col-span-1 bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-base'
                      : 'bg-slate-800 hover:bg-slate-700 text-white'
                  }`}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Play Again</span>
                </button>

                <button
                  type="button"
                  onClick={onReturnToMenu}
                  className="py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/15 text-slate-200 font-semibold text-sm transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <MapPin className="w-4 h-4" />
                  <span>Tracks & Garage</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Controls & Speedometer Row */}
      {isPlaying && (
        <div className="race-controls fixed bottom-[12px] left-[12px] right-[12px] z-60 grid items-end gap-2">
          {showDrivingTip && (
            <p className="pointer-events-none absolute bottom-full left-1/2 mb-3 w-max max-w-full -translate-x-1/2 rounded-lg bg-slate-950/90 px-3 py-2 text-center text-xs text-white">
              {oneHanded ? 'Hold to drive · Slide left/right to steer, down to drift, up to boost'
                : touchControlsEnabled ? 'Hold Accelerate · Steer and brake to drift · Reset / Slow-Mo above'
                : 'WASD / Arrows to drive · Shift / Space Nitro · R Reset · B Slow-Mo · C Camera'}
            </p>
          )}
          {oneHanded && (
            <button type="button" aria-label="One-thumb driving pad"
              className="thumb-pad pointer-events-auto touch-none rounded-xl border border-sky-400/60 bg-slate-950/85 px-3 text-sm font-bold text-sky-200"
              onPointerDown={(event) => {
                if (thumbPointer.current !== null) return;
                thumbPointer.current = event.pointerId;
                event.currentTarget.setPointerCapture(event.pointerId);
                applyThumb(event);
              }}
              onPointerMove={applyThumb} onPointerUp={releaseThumb}
              onPointerCancel={releaseThumb} onLostPointerCapture={releaseThumb}>
              <span className="block text-xs">Nitro ↑</span>
              <span className="my-2 block">‹ Steer ›</span>
              <span className="block text-xs">Brake ↓</span>
            </button>
          )}
          {/* Bottom-Left: Touch Steering Pads + Brake [S] Pedal */}
          {touchControlsEnabled && !oneHanded && (
          <div className="steering-pedals pointer-events-auto flex items-end gap-[9px] sm:gap-[15px] mb-6 sm:mb-7 ml-[10px]">
            <button
              type="button"
              {...holdHandlers('steerLeft')}
              className={`h-14 w-14 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                inputState.steerLeft
                  ? 'bg-sky-500 border-sky-300 text-slate-950'
                  : 'bg-slate-950/80 border-white/15 text-slate-200 hover:bg-slate-900'
              }`}
              aria-label="Steer Left"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <button
              type="button"
              {...holdHandlers('steerRight')}
              className={`h-14 w-14 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                inputState.steerRight
                  ? 'bg-sky-500 border-sky-300 text-slate-950'
                  : 'bg-slate-950/80 border-white/15 text-slate-200 hover:bg-slate-900'
              }`}
              aria-label="Steer Right"
            >
              <ChevronRight className="w-6 h-6" />
            </button>

            <button
              type="button"
              {...holdHandlers('brake')}
              className={`h-14 px-5 rounded-xl border font-display font-bold text-sm tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                inputState.brake
                  ? 'bg-rose-600 border-rose-300 text-white'
                  : 'bg-slate-950/85 border-rose-500/40 text-rose-300 hover:bg-slate-900'
              }`}
            >
              Brake
            </button>
          </div>
          )}

          {/* Bottom-Right: Translucent Racing Telemetry (Speed / Gear / RPM / Nitro) */}
          <div className={`race-speed pointer-events-auto flex min-w-0 flex-col items-end gap-2 ${touchControlsEnabled && !oneHanded ? 'mb-6 sm:mb-7' : ''}`}>
            <div
              className={`rounded-xl border px-3.5 py-2 shadow-xl w-full min-w-0 sm:w-[218px] transition-colors ${
                telemetry.isBoosting
                  ? 'bg-slate-950/78 border-cyan-400/50'
                  : 'bg-slate-950/72 border-white/12'
              }`}
            >
              <div className="flex items-end justify-between gap-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-4xl sm:text-[42px] font-bold italic tracking-tight text-white leading-none font-mono-hud">
                    {String(telemetry.speedKmh).padStart(3, '0')}
                  </span>
                  <span className="text-[10px] font-semibold tracking-wider text-slate-400">KM/H</span>
                </div>
                <div className="flex flex-col items-end leading-none pb-0.5">
                  <span className="text-[8px] font-bold tracking-widest text-slate-400 uppercase">Gear</span>
                  <span className="font-display text-xl font-bold italic text-amber-400 font-mono-hud">
                    {telemetry.gear}
                  </span>
                </div>
              </div>

              <div className="mt-1.5 h-1 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-transform duration-75 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.05, telemetry.rpmRatio)})` }}
                />
              </div>

              <div className="mt-1.5 flex items-center gap-2">
                <span className="text-[9px] font-bold tracking-widest uppercase text-sky-400">N2O</span>
                <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full transition-transform duration-75 origin-left ${
                      telemetry.isBoosting ? 'bg-cyan-300' : 'bg-sky-500'
                    }`}
                    style={{ transform: `scaleX(${Math.max(0, telemetry.nitro / 100)})` }}
                  />
                </div>
                <span className="text-[10px] font-mono-hud font-semibold text-slate-300 w-7 text-right">
                  {Math.round(telemetry.nitro)}%
                </span>
              </div>
            </div>

            {touchControlsEnabled && !oneHanded && (
            <div className="drive-pedals flex items-center gap-1 sm:gap-2.5">
              <button
                type="button"
                {...holdHandlers('nitro')}
                className={`h-14 px-4 rounded-xl border font-display font-bold text-sm tracking-wide flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  telemetry.isBoosting || inputState.nitro
                    ? 'bg-sky-400 border-white text-slate-950'
                    : 'bg-slate-950/85 border-sky-400/50 text-sky-300 hover:bg-slate-900'
                }`}
              >
                <Zap className="w-4 h-4" />
                <span>Nitro</span>
              </button>

              <button
                type="button"
                {...holdHandlers('accelerate')}
                className={`h-14 px-5 rounded-xl border font-display font-bold text-sm tracking-wide transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  inputState.accelerate
                    ? 'bg-emerald-500 border-emerald-200 text-slate-950'
                    : 'bg-slate-950/85 border-emerald-500/45 text-emerald-300 hover:bg-slate-900'
                }`}
              >
                Accelerate
              </button>
            </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
