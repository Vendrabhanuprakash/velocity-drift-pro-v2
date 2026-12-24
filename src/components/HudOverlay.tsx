import React from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Coins,
  Flag,
  Lock,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Tv,
  Volume2,
  VolumeX,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  HudTelemetry,
  InputState,
  LevelDifficulty,
  LevelId,
  PaintFinishId,
  RimFinishId,
  SpoilerStyleId,
} from '../types/racing';
import { LEVEL_LIST } from '../game/levels';
import { PAINT_FINISHES, RIM_FINISHES, SPOILER_STYLES } from '../game/garage';
import { Minimap, MinimapHandle } from './Minimap';
import { GameSaveData } from '../playgama';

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
  touchControlsEnabled: boolean;
  trackOutline: {
    points: Array<{ x: number; z: number }>;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    finishLine: { x: number; z: number; heading: number };
  } | null;
  minimapRef: React.RefObject<MinimapHandle | null>;
  onSelectLevel: (levelId: LevelId) => void;
  onUnlockLevelWithCoins: (levelId: LevelId) => void;
  onSelectOrBuyPaint: (id: PaintFinishId) => void;
  onSelectOrBuySpoiler: (id: SpoilerStyleId) => void;
  onSelectOrBuyRim: (id: RimFinishId) => void;
  onGarageToggle: (open: boolean) => void;
  onFinishArena: () => void;
  onStartRace: () => void;
  onNextLevel: () => void;
  onReturnToMenu: () => void;
  onTogglePause: () => void;
  onToggleTouchMode: () => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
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
  touchControlsEnabled,
  trackOutline,
  minimapRef,
  onSelectLevel,
  onUnlockLevelWithCoins,
  onSelectOrBuyPaint,
  onSelectOrBuySpoiler,
  onSelectOrBuyRim,
  onGarageToggle,
  onFinishArena,
  onStartRace,
  onNextLevel,
  onReturnToMenu,
  onTogglePause,
  onToggleTouchMode,
  onToggleCamera,
  onToggleMute,
  onWatchRewardedAd,
  onInputChange,
}) => {
  const isPlaying = telemetry.phase === 'racing' || telemetry.phase === 'countdown';

  const oneHanded = touchControlsEnabled && saveData.oneHanded;
  const thumbPointer = React.useRef<number | null>(null);
  const [showDrivingTip, setShowDrivingTip] = React.useState(true);
  const [menuTab, setMenuTab] = React.useState<'circuits' | 'garage'>('circuits');

  const switchMenuTab = (next: 'circuits' | 'garage') => {
    setMenuTab(next);
    onGarageToggle(next === 'garage');
  };

  React.useEffect(() => {
    if (telemetry.phase !== 'menu' && menuTab === 'garage') {
      setMenuTab('circuits');
      onGarageToggle(false);
    }
  }, [telemetry.phase, menuTab, onGarageToggle]);

  React.useEffect(() => {
    if (!isPlaying) thumbPointer.current = null;
    if (!isPlaying || !showDrivingTip) return;
    const timer = window.setTimeout(() => setShowDrivingTip(false), 8500);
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

  const utilityButtons = (
    <div className="flex items-center gap-1 sm:gap-1.5">
      <button
        type="button"
        onClick={onToggleCamera}
        className="flex items-center gap-1 sm:gap-1.5 px-2 py-1.5 sm:px-3 sm:py-2 rounded-lg bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-[11px] sm:text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        title={touchControlsEnabled ? 'Toggle Chase / Cockpit View' : 'Toggle Chase / Cockpit View (C)'}
      >
        <Camera className="w-3.5 h-3.5 text-sky-400" />
        <span>
          {telemetry.cameraMode === 'chase' ? 'Chase' : 'Cockpit'}
          {!touchControlsEnabled && ' [C]'}
        </span>
      </button>

      <button
        type="button"
        onClick={onToggleMute}
        className="flex items-center justify-center p-1.5 sm:p-2 rounded-lg bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-white transition-colors cursor-pointer"
        aria-label={telemetry.audioMuted ? 'Unmute Audio' : 'Mute Audio'}
        title={telemetry.audioMuted ? 'Unmute Audio' : 'Mute Audio'}
      >
        {telemetry.audioMuted ? (
          <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-rose-400" />
        ) : (
          <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
        )}
      </button>

      {telemetry.phase !== 'menu' && telemetry.phase !== 'finished' && (
        <button
          type="button"
          onClick={onTogglePause}
          className="flex items-center justify-center p-1.5 sm:p-2 rounded-lg bg-slate-950/85 hover:bg-slate-900 border border-white/15 text-white transition-colors cursor-pointer"
          aria-label={telemetry.phase === 'paused' ? 'Resume Race' : 'Pause Race'}
          title={touchControlsEnabled ? 'Pause / Resume' : 'Pause / Resume (P)'}
        >
          {telemetry.phase === 'paused' ? (
            <Play className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400" />
          ) : (
            <Pause className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
          )}
        </button>
      )}
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between game-hud">
      {/* Nitro Speed-Lines Overlay */}
      {telemetry.isBoosting && telemetry.phase === 'racing' && (
        <div className="pointer-events-none fixed inset-0 z-0 nitro-speed-lines opacity-90" />
      )}

      {/* Top Wrapper: Standings/Lap + Circuit Radar/Utilities, with Dynamic Alerts flowing cleanly below */}
      <div className="relative z-10 flex w-full min-w-0 flex-col gap-1.5 sm:gap-2 pt-[max(0.875rem,calc(env(safe-area-inset-top,0px)+0.5rem))] sm:pt-0">
        {telemetry.phase !== 'menu' && (
        <div className="race-header relative flex w-full min-w-0 items-start justify-between gap-2 sm:gap-4">
            {/* Top-Left: Position/Lap (or Arena Stunt Clock & Live Combos) */}
            <div className="race-stats flex min-w-0 flex-1 sm:flex-initial flex-col gap-1 sm:gap-2 scale-[0.84] min-[420px]:scale-[0.9] sm:scale-100 origin-top-left">
              {telemetry.isArena ? (
                <div className="flex items-stretch gap-1.5 sm:gap-3">
                  <div className="bg-slate-950/85 border border-cyan-400/40 rounded-xl px-2.5 py-1 sm:px-4 sm:py-2 shadow-lg flex flex-col justify-center shrink-0">
                    <span className="text-[9px] sm:text-[10px] font-bold tracking-wider text-cyan-400">
                      STUNT RUN
                    </span>
                    <span className="font-display text-lg sm:text-3xl font-bold text-white leading-none font-mono-hud">
                      {formatClock(telemetry.arenaTimeRemainingMs)}
                    </span>
                  </div>
                  <div className="bg-slate-950/85 border border-white/15 rounded-xl px-2.5 py-1 sm:px-4 sm:py-2 shadow-lg flex flex-col justify-center min-w-0">
                    <span className="text-[9px] sm:text-[11px] font-medium text-slate-400 truncate max-w-[116px] sm:max-w-none">
                      Air + Drift
                    </span>
                    <span className="font-display text-base sm:text-2xl font-bold text-amber-300 leading-none font-mono-hud">
                      {(telemetry.airScore + telemetry.driftScore).toLocaleString()}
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
                {!telemetry.isArena && (
                  <div className="whitespace-nowrap">
                    <span className="text-slate-400 mr-1 sm:mr-1.5">Time</span>
                    <span className="text-white font-bold">{formatMs(telemetry.lapTimeMs)}</span>
                  </div>
                )}
                {telemetry.bestLapMs !== null && !telemetry.isArena && (
                  <div className="whitespace-nowrap">
                    <span className="text-slate-400 mr-1 sm:mr-1.5">Best</span>
                    <span className="text-emerald-400 font-bold">{formatMs(telemetry.bestLapMs)}</span>
                  </div>
                )}
                {telemetry.driftScore > 0 && (
                  <div className="whitespace-nowrap">
                    <span className="text-slate-400 mr-1 sm:mr-1.5">Drift</span>
                    <span className="text-amber-400 font-bold">{telemetry.driftScore}</span>
                  </div>
                )}
                {telemetry.airScore > 0 && (
                  <div className="whitespace-nowrap">
                    <span className="text-slate-400 mr-1 sm:mr-1.5">Air</span>
                    <span className="text-cyan-400 font-bold">{telemetry.airScore}</span>
                  </div>
                )}
                {telemetry.currentCombo > 1 && (
                  <div className="whitespace-nowrap">
                    <span className="text-amber-300 font-bold">x{telemetry.currentCombo}</span>
                  </div>
                )}
                {telemetry.isArena && (
                  <div className="whitespace-nowrap">
                    <span className="text-slate-400 mr-1">Rings</span>
                    <span className="text-cyan-300 font-bold">{telemetry.ringsCollected}</span>
                  </div>
                )}
              </div>
              {telemetry.isArena && telemetry.phase === 'racing' && (
                <button
                  type="button"
                  onClick={onFinishArena}
                  className="pointer-events-auto self-start rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-[11px] sm:text-xs px-3 py-1 transition-colors cursor-pointer shadow-md"
                >
                  Finish & Bank Score
                </button>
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
        </div>
      </div>

      {/* Menu Overlay: 4-Map Selector + Live 3D Supercar Garage Customizer */}
      {telemetry.phase === 'menu' && (
        <div
          className={`pointer-events-auto fixed inset-0 z-0 flex menu-shell p-3 sm:p-4 ${
            menuTab === 'garage'
              ? 'items-end justify-center bg-transparent'
              : 'items-center justify-center bg-slate-950/40'
          }`}
        >
          <div
            className={`game-panel w-full overflow-y-auto overscroll-contain bg-slate-950/92 border border-white/15 rounded-2xl p-4 sm:p-6 shadow-2xl ${
              menuTab === 'garage'
                ? 'max-w-3xl max-h-[54dvh]'
                : 'max-w-4xl max-h-[calc(100dvh-2rem)]'
            }`}
          >
            <div className="flex items-start justify-between gap-3 mb-2">
              <div className="flex items-center gap-2">
                <h1 className="text-xs font-semibold tracking-wider text-sky-400">Velocity Drift Pro</h1>
                <span className="text-slate-600">·</span>
                <div className="flex items-center gap-1 text-xs font-mono-hud text-amber-300 font-bold">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  <span>{saveData.coins.toLocaleString()} CR</span>
                </div>
              </div>
              {utilityButtons}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
              <div className="flex items-center gap-1.5 bg-slate-900/90 border border-white/10 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => switchMenuTab('circuits')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    menuTab === 'circuits'
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Tracks & Stunt Arena
                </button>
                <button
                  type="button"
                  onClick={() => switchMenuTab('garage')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer ${
                    menuTab === 'garage'
                      ? 'bg-amber-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>Garage</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono-hud text-slate-200">
                <div className="flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5 text-sky-400" />
                  <span className="text-slate-400">Best</span>
                  <span className="font-bold text-white">{saveData.bestScore.toLocaleString()}</span>
                </div>
                {saveData.bestDriftCombo > 1 && (
                  <div className="text-amber-300 font-bold">
                    Combo x{saveData.bestDriftCombo}
                  </div>
                )}
              </div>
            </div>

            {menuTab === 'circuits' ? (
              <>
                <button
                  type="button"
                  onClick={onStartRace}
                  className="mb-4 w-full py-3.5 px-6 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-lg font-bold tracking-wide transition-colors cursor-pointer shadow-lg"
                >
                  {telemetry.levelId === 4
                    ? `Launch Stunt Arena: ${telemetry.levelName}`
                    : `Start Level ${telemetry.levelId}: ${telemetry.levelName}`}
                </button>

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
              </>
            ) : (
              <div className="space-y-4">
                {/* 8 Paint Finishes */}
                <div>
                  <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
                    Paint Finishes
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {PAINT_FINISHES.map((p) => {
                      const unlocked = saveData.unlockedPaints.includes(p.id);
                      const equipped = saveData.equippedPaint === p.id;
                      const canBuy = !unlocked && saveData.coins >= p.cost;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => onSelectOrBuyPaint(p.id)}
                          disabled={!unlocked && !canBuy}
                          className={`rounded-xl px-2.5 py-2 border text-left flex items-center gap-2 transition-colors ${
                            equipped
                              ? 'bg-sky-950/80 border-sky-400 text-white cursor-pointer'
                              : unlocked
                              ? 'bg-slate-900/80 border-white/15 text-slate-200 hover:border-white/35 cursor-pointer'
                              : canBuy
                              ? 'bg-slate-900/70 border-amber-400/50 text-amber-200 hover:bg-amber-950/40 cursor-pointer'
                              : 'bg-slate-900/40 border-white/10 text-slate-500 cursor-default'
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-full border border-white/35 shrink-0"
                            style={{ backgroundColor: p.swatchHex }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-semibold truncate">{p.name}</div>
                            <div className="text-[10px] font-mono-hud flex items-center gap-1">
                              {equipped ? (
                                <span className="text-sky-300 flex items-center gap-0.5"><Check className="w-3 h-3" /> Equipped</span>
                              ) : unlocked ? (
                                <span className="text-slate-400">Owned</span>
                              ) : (
                                <span className={canBuy ? 'text-amber-300' : 'text-slate-500'}>{p.cost} CR</span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3 Rear Spoiler Styles + 3 Alloy Rim Finishes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
                      Rear Spoiler
                    </div>
                    <div className="space-y-1.5">
                      {SPOILER_STYLES.map((s) => {
                        const unlocked = saveData.unlockedSpoilers.includes(s.id);
                        const equipped = saveData.equippedSpoiler === s.id;
                        const canBuy = !unlocked && saveData.coins >= s.cost;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => onSelectOrBuySpoiler(s.id)}
                            disabled={!unlocked && !canBuy}
                            className={`w-full rounded-xl px-3 py-2 border flex items-center justify-between text-left transition-colors ${
                              equipped
                                ? 'bg-sky-950/80 border-sky-400 text-white cursor-pointer'
                                : unlocked
                                ? 'bg-slate-900/80 border-white/15 text-slate-200 hover:border-white/35 cursor-pointer'
                                : canBuy
                                ? 'bg-slate-900/70 border-amber-400/50 text-amber-200 hover:bg-amber-950/40 cursor-pointer'
                                : 'bg-slate-900/40 border-white/10 text-slate-500 cursor-default'
                            }`}
                          >
                            <div>
                              <div className="text-xs font-semibold">{s.name}</div>
                              <div className="text-[10px] text-slate-400">{s.subtitle}</div>
                            </div>
                            <span className="text-[10px] font-mono-hud font-bold shrink-0">
                              {equipped ? 'Equipped' : unlocked ? 'Owned' : `${s.cost} CR`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-2">
                      Alloy Rims
                    </div>
                    <div className="space-y-1.5">
                      {RIM_FINISHES.map((r) => {
                        const unlocked = saveData.unlockedRims.includes(r.id);
                        const equipped = saveData.equippedRim === r.id;
                        const canBuy = !unlocked && saveData.coins >= r.cost;
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => onSelectOrBuyRim(r.id)}
                            disabled={!unlocked && !canBuy}
                            className={`w-full rounded-xl px-3 py-2 border flex items-center justify-between text-left transition-colors ${
                              equipped
                                ? 'bg-sky-950/80 border-sky-400 text-white cursor-pointer'
                                : unlocked
                                ? 'bg-slate-900/80 border-white/15 text-slate-200 hover:border-white/35 cursor-pointer'
                                : canBuy
                                ? 'bg-slate-900/70 border-amber-400/50 text-amber-200 hover:bg-amber-950/40 cursor-pointer'
                                : 'bg-slate-900/40 border-white/10 text-slate-500 cursor-default'
                            }`}
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-5 h-5 rounded-full border border-white/40 shrink-0"
                                style={{ backgroundColor: r.swatchHex }}
                              />
                              <span className="text-xs font-semibold">{r.name}</span>
                            </div>
                            <span className="text-[10px] font-mono-hud font-bold shrink-0">
                              {equipped ? 'Equipped' : unlocked ? 'Owned' : `${r.cost} CR`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onStartRace}
                  className="w-full py-3 px-6 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-base font-bold tracking-wide transition-colors cursor-pointer"
                >
                  Drive {telemetry.levelName}
                </button>
              </div>
            )}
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
                <span className="text-xs text-slate-400">Credits</span>
                <span className="font-mono-hud text-sm font-bold text-amber-300 flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-amber-400" />
                  +{rewardAdClaimed ? lastRaceCoins * 2 : lastRaceCoins}
                </span>
              </div>
              <div className="bg-slate-900/80 border border-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between">
                <span className="text-xs text-slate-400">Total Score</span>
                <span className="font-mono-hud text-sm font-bold text-sky-300">
                  {lastRaceScore.toLocaleString()}
                </span>
              </div>
              <div className="bg-slate-900/80 border border-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between">
                <span className="text-xs text-slate-400">Best Combo</span>
                <span className="font-mono-hud text-sm font-bold text-amber-300">
                  x{Math.max(1, telemetry.bestDriftCombo)}
                </span>
              </div>
              <div className="bg-slate-900/80 border border-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between">
                <span className="text-xs text-slate-400">Air Stunts</span>
                <span className="font-mono-hud text-sm font-bold text-cyan-300">
                  {telemetry.airScore.toLocaleString()}
                </span>
              </div>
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
        <div className="race-controls relative z-10 grid items-end gap-2">
          {showDrivingTip && (
            <p className="pointer-events-none absolute bottom-full left-1/2 mb-3 w-max max-w-full -translate-x-1/2 rounded-lg bg-slate-950/90 px-3 py-2 text-center text-xs text-white">
              {oneHanded ? 'Hold to drive · Slide left/right to steer, down to drift, up to boost'
                : touchControlsEnabled ? 'Hold Accelerate · Steer and brake to drift'
                : 'Hold W to drive · Steer with A/D and tap S to drift'}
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

          {/* Bottom-Right: Speedometer + Nitro Bar + Accelerate [W] & Nitro [SPACE] */}
          <div className={`race-speed pointer-events-auto flex min-w-0 flex-col items-end gap-2 ${touchControlsEnabled && !oneHanded ? 'mb-6 sm:mb-7' : ''}`}>
            <div className="bg-slate-950/85 border border-white/15 rounded-xl px-4 py-2.5 shadow-lg w-full min-w-0 sm:w-[230px]">
              <div className="flex items-baseline justify-between gap-4">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-4xl font-bold italic text-white leading-none font-mono-hud">
                    {String(telemetry.speedKmh).padStart(3, '0')}
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400">KM/H</span>
                </div>
                <div className="font-display text-lg font-bold text-amber-400 font-mono-hud">
                  G{telemetry.gear}
                </div>
              </div>

              <div className="mt-2 h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-transform duration-75 origin-left"
                  style={{ transform: `scaleX(${Math.max(0.05, telemetry.rpmRatio)})` }}
                />
              </div>

              <div className="mt-2 flex items-center gap-2">
                <span className="text-[10px] font-bold tracking-wide text-sky-400">Nitro</span>
                <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-transform duration-75 origin-left ${
                      telemetry.isBoosting ? 'bg-cyan-300' : 'bg-sky-500'
                    }`}
                    style={{ transform: `scaleX(${Math.max(0, telemetry.nitro / 100)})` }}
                  />
                </div>
                <span className="text-[10px] font-mono-hud text-slate-300 w-8 text-right">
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
