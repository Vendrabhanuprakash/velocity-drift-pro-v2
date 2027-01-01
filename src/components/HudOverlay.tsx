import React from 'react';
import {
  ArrowRight,
  BarChart3,
  Bell,
  BellOff,
  Calendar,
  Camera,
  Car,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Flag,
  Gift,
  Globe,
  Home,
  Lock,
  MapPin,
  Maximize2,
  Minimize2,
  Moon,
  Navigation,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Rotate3d,
  Settings,
  Shield,
  Sparkles,
  Star,
  Sun,
  Target,
  Trophy,
  Tv,
  User,
  Volume2,
  VolumeX,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import {
  CarId,
  ControlLayout,
  DriftMedal,
  DroneId,
  GameMode,
  GarageFocusPart,
  GraphicsQuality,
  HudTelemetry,
  InputState,
  LanguageCode,
  LapCountOption,
  LevelDifficulty,
  LevelId,
  PaintFinishId,
  RimFinishId,
  ShowroomPreset,
  SpoilerStyleId,
  TimeOfDay,
  UnderglowId,
  UpgradeKey,
} from '../types/racing';
import { getLevelsForMode, LEVELS } from '../game/levels';
import { DRIFT_TRACK_MEDALS } from '../game/driftSystem';
import {
  FOUNDRY_DRIFT_EVENTS,
  type FoundryDriftEventId,
  type FoundryDriftSectionId,
} from '../game/foundryDriftPark/layout';
import { HORIZON_DRONES } from '../game/horizonHighway';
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
import {
  getDailyCrateReward,
  getDailyObjectiveForDate,
  getMissionByIndex,
  getTodayKey,
  getUpgradeCost,
  getWeekKey,
  getWeeklyChallengeForWeek,
  UPGRADE_SPECS,
} from '../game/missions';
import { FOUNDRY_SECTOR_META, type FoundrySector } from '../game/stuntArena/arena';
import { Minimap, MinimapHandle } from './Minimap';
import { GameSaveData } from '../playgama';
import {
  computePlayerLevel,
  EXPERT_UNLOCK_LEVEL,
  EXTREME_UNLOCK_LEVEL,
  PURSUIT_UNLOCK_LEVEL,
} from '../game/playerLevel';
import modeRacingImg from '../assets/images/mode_card_racing_1798818510767.jpg';
import modeStuntImg from '../assets/images/mode_card_stunt_1798818510021.jpg';
import modeTrafficImg from '../assets/images/mode_card_traffic_1798818511433.jpg';
import modePursuitImg from '../assets/images/mode_card_pursuit_1798818511835.jpg';
import homeSunsetBg from '../assets/images/loading_sunset_city_1798818511819.jpg';

type MenuTab = 'home' | 'modes' | 'tracks' | 'garage';
type PlayModeCardId = 'racing' | 'stunt' | 'traffic' | 'pursuit';
type DifficultyTierId = 'rookie' | 'pro' | 'expert' | 'extreme';

const GAME_MODES: GameMode[] = ['race', 'time_trial', 'drift', 'adventure', 'trick', 'traffic', 'free_drive'];
const LAP_OPTIONS: LapCountOption[] = [1, 3, 5];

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
    extraPaths?: Array<Array<{ x: number; z: number }>>;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    finishLine: { x: number; z: number; heading: number };
  } | null;
  minimapRef: React.RefObject<MinimapHandle | null>;
  onSelectLevel: (levelId: LevelId, modeOverride?: GameMode) => void;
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
  onShowroomMode?: (mode: 'home' | 'garage' | 'modes') => void;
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
  onSetFoundryDriftEvent?: (eventId: FoundryDriftEventId) => void;
  onSelectFoundryDriftSection?: (section: FoundryDriftSectionId) => void;
  onShowroomPreset?: (preset: ShowroomPreset) => void;
  onSetGraphicsQuality?: (preset: GraphicsQuality) => void;
  onSetControlLayout?: (layout: ControlLayout) => void;
  onSetSteeringSensitivity?: (value: number) => void;
  onSetReducedShake?: (enabled: boolean) => void;
  onBuyUpgrade?: (key: UpgradeKey) => void;
  onClaimDailyObjective?: () => void;
  onSetTotalLaps?: (laps: LapCountOption) => void;
  onSetDriftAssist?: (enabled: boolean) => void;
  onSelectOrBuyDrone?: (id: DroneId) => void;
  onRepairVehicle?: () => void;
  onClaimWeeklyChallenge?: () => void;
  ftueHintFlags?: { steered: boolean; drifted: boolean; boosted: boolean };
  lastEarnedMedal?: DriftMedal;
  newBestBadge?: string | null;
  onSlowMoHold: (active: boolean) => void;
  onWatchRewardedAd: () => void;
  onInputChange: (partial: Partial<InputState>) => void;
}

export const LEVEL_UNLOCK_COST: Record<LevelId, number> = {
  1: 0,
  2: 150,
  3: 300,
  4: 0,
  5: 0,
  6: 0,
  7: 0,
  8: 0,
  9: 0,
};

const TRACK_PREVIEW_GRADIENT: Record<number, string> = {
  1: 'linear-gradient(155deg, #1b3146 0%, #101d2b 58%, #0a0f15 100%)', // Coastal Breeze
  2: 'linear-gradient(155deg, #3a2318 0%, #221712 58%, #0b0d11 100%)', // Sunset Canyon
  3: 'linear-gradient(155deg, #1d2a38 0%, #141d27 58%, #090c11 100%)', // Alpine Hairpins
  4: 'linear-gradient(155deg, #27323d 0%, #171e26 58%, #090c10 100%)', // Skyline Foundry
  5: 'linear-gradient(155deg, #2c3138 0%, #1a1f25 58%, #0b0e12 100%)', // Foundry Drift Park (overcast)
  6: 'linear-gradient(155deg, #112236 0%, #0e1724 58%, #080b10 100%)', // Neon Docks
  7: 'linear-gradient(155deg, #1c2c26 0%, #131d1a 58%, #090c0e 100%)', // Serpent Mountain
  8: 'linear-gradient(155deg, #342519 0%, #1e1712 58%, #090b0f 100%)', // Desert Slideway
  9: 'linear-gradient(155deg, #1e2334 0%, #151924 58%, #080b10 100%)', // Horizon Highway
};

function TrackSvgPreview({
  levelId,
  selected = false,
}: {
  levelId: LevelId;
  selected?: boolean;
}) {
  const entry = LEVELS[levelId];
  if (!entry || entry.waypoints.length < 2) return null;
  const pts = entry.waypoints;
  const bg = TRACK_PREVIEW_GRADIENT[levelId] ?? TRACK_PREVIEW_GRADIENT[1];
  const strokeMain = selected ? '#FFBE0B' : '#CBD5E1';
  const strokeGlow = selected ? 'rgba(255, 190, 11, 0.25)' : 'rgba(203, 213, 225, 0.14)';

  if (entry.config.isAdventure) {
    return (
      <div
        className="relative w-full h-[76px] overflow-hidden border-b border-white/10"
        style={{ background: bg }}
        aria-hidden="true"
      >
        <svg viewBox="0 0 180 76" className="w-full h-full">
          <line x1="0" y1="38" x2="180" y2="38" stroke="rgba(240,242,245,0.06)" strokeWidth="1" />
          <line x1="60" y1="0" x2="60" y2="76" stroke="rgba(240,242,245,0.05)" strokeWidth="1" />
          <line x1="120" y1="0" x2="120" y2="76" stroke="rgba(240,242,245,0.05)" strokeWidth="1" />
          <path d="M 14 60 C 52 58, 72 18, 114 34 S 150 20, 168 16" fill="none" stroke={strokeGlow} strokeWidth="10" strokeLinecap="round" />
          <path d="M 14 60 C 52 58, 72 18, 114 34 S 150 20, 168 16" fill="none" stroke={strokeMain} strokeWidth="2.8" strokeLinecap="round" strokeDasharray="6 4" />
          <circle cx="14" cy="60" r="3.5" fill="#FFBE0B" stroke="#080B10" strokeWidth="1.2" />
          <circle cx="168" cy="16" r="3.5" fill="#00B8D9" stroke="#080B10" strokeWidth="1.2" />
        </svg>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#171D25] to-transparent" />
      </div>
    );
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const pad = 12;
  const scale = Math.min((180 - pad * 2) / spanX, (76 - pad * 2) / spanZ);
  const ox = (180 - spanX * scale) / 2;
  const oz = (76 - spanZ * scale) / 2;
  const poly = pts
    .map((p) => `${(ox + (p.x - minX) * scale).toFixed(1)},${(oz + (p.z - minZ) * scale).toFixed(1)}`)
    .join(' ');
  const sx = ox + (pts[0].x - minX) * scale;
  const sz = oz + (pts[0].z - minZ) * scale;

  return (
    <div
      className="relative w-full h-[76px] overflow-hidden border-b border-white/10"
      style={{ background: bg }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 180 76" className="w-full h-full">
        <line x1="0" y1="38" x2="180" y2="38" stroke="rgba(240,242,245,0.06)" strokeWidth="1" />
        <line x1="60" y1="0" x2="60" y2="76" stroke="rgba(240,242,245,0.05)" strokeWidth="1" />
        <line x1="120" y1="0" x2="120" y2="76" stroke="rgba(240,242,245,0.05)" strokeWidth="1" />
        <polygon points={poly} fill="none" stroke={strokeGlow} strokeWidth="9" strokeLinejoin="round" />
        <polygon points={poly} fill="none" stroke={strokeMain} strokeWidth="2.6" strokeLinejoin="round" />
        {levelId === 5 && (
          <>
            {/* Inner Foundry Drift Park layout detail: figure-8 + skidpad circle */}
            <circle cx="122" cy="37" r="14" fill="none" stroke={strokeMain} strokeOpacity="0.6" strokeWidth="1.6" />
            <circle cx="122" cy="37" r="4.5" fill="none" stroke={strokeMain} strokeOpacity="0.4" strokeWidth="1" strokeDasharray="2 2" />
            <path d="M 46 37 C 54 24, 68 24, 76 37 C 84 50, 98 50, 102 37 C 98 24, 84 24, 76 37 C 68 50, 54 50, 46 37 Z" fill="none" stroke={strokeMain} strokeOpacity="0.58" strokeWidth="1.5" />
          </>
        )}
        <rect x={sx - 3} y={sz - 3} width="6" height="6" fill="#FFBE0B" stroke="#080B10" strokeWidth="1.2" transform={`rotate(45 ${sx} ${sz})`} />
      </svg>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#171D25] to-transparent" />
    </div>
  );
}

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
  Medium: 'text-[#FFBE0B]',
  Hard: 'text-red-400',
  Stunt: 'text-[#00B8D9]',
  'Pro Drift': 'text-[#FFBE0B]',
  Endless: 'text-[#00B8D9]',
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
  onShowroomMode,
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
  onSetFoundryDriftEvent,
  onSelectFoundryDriftSection,
  onShowroomPreset,
  onSetGraphicsQuality,
  onSetControlLayout,
  onSetSteeringSensitivity,
  onSetReducedShake,
  onBuyUpgrade,
  onClaimDailyObjective,
  onSetTotalLaps,
  onSetDriftAssist,
  onSelectOrBuyDrone,
  onRepairVehicle,
  onClaimWeeklyChallenge,
  ftueHintFlags,
  lastEarnedMedal = 'none',
  newBestBadge = null,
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
  const dailyObjective = getDailyObjectiveForDate(todayKey);
  const dailyObjProgress =
    saveData.dailyObjectiveDate === todayKey ? saveData.dailyObjectiveProgress : 0;
  const dailyObjClaimed =
    saveData.dailyObjectiveDate === todayKey ? saveData.dailyObjectiveClaimed : false;
  const dailyObjReady = !dailyObjClaimed && dailyObjProgress >= dailyObjective.target;
  const weekKey = getWeekKey();
  const weeklyChallenge = getWeeklyChallengeForWeek(weekKey);
  const weeklyProgress =
    saveData.weeklyChallengeKey === weekKey ? (saveData.weeklyChallengeProgress ?? 0) : 0;
  const weeklyClaimed =
    saveData.weeklyChallengeKey === weekKey ? Boolean(saveData.weeklyChallengeClaimed) : false;
  const weeklyReady = !weeklyClaimed && weeklyProgress >= weeklyChallenge.target;
  const canFinishAnytime =
    telemetry.isArena ||
    telemetry.gameMode === 'free_drive' ||
    telemetry.gameMode === 'traffic' ||
    telemetry.gameMode === 'drift' ||
    telemetry.gameMode === 'adventure' ||
    telemetry.gameMode === 'trick';
  const isSoloHud =
    telemetry.isArena ||
    telemetry.gameMode === 'time_trial' ||
    telemetry.gameMode === 'trick' ||
    telemetry.gameMode === 'drift' ||
    telemetry.gameMode === 'adventure' ||
    telemetry.gameMode === 'traffic' ||
    telemetry.gameMode === 'free_drive';
  const maxDamageStage = telemetry.maxDamageStage ?? 3;
  const compatibleTracks = getLevelsForMode(telemetry.gameMode);

  const oneHanded = touchControlsEnabled && saveData.oneHanded;
  const isCasualAutoAccel = touchControlsEnabled && !oneHanded && saveData.controlLayout !== 'advanced';
  const thumbPointer = React.useRef<number | null>(null);
  const [showDrivingTip, setShowDrivingTip] = React.useState(true);
  const [hideResultsCard, setHideResultsCard] = React.useState(false);
  const [menuTab, setMenuTab] = React.useState<MenuTab>('home');
  const [selectedModeCard, setSelectedModeCard] = React.useState<PlayModeCardId>('racing');
  const [selectedDifficulty, setSelectedDifficulty] = React.useState<DifficultyTierId>('rookie');
  const [showProgressionModal, setShowProgressionModal] = React.useState(false);
  const [showSettingsModal, setShowSettingsModal] = React.useState(false);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [garageFocus, setGarageFocus] = React.useState<GarageFocusPart>('hero');
  const [garagePartTab, setGaragePartTab] = React.useState<'car' | 'tune' | 'paint' | 'spoiler' | 'rim' | 'underglow'>('car');
  const playerLevel = React.useMemo(() => computePlayerLevel(saveData), [saveData]);

  React.useEffect(() => {
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', syncFs);
    return () => document.removeEventListener('fullscreenchange', syncFs);
  }, []);

  const handleToggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    } else if (document.fullscreenEnabled) {
      void document.documentElement.requestFullscreen().catch(() => {});
    }
  };

  React.useEffect(() => {
    if (telemetry.phase !== 'finished') {
      setHideResultsCard(false);
    }
  }, [telemetry.phase]);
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

  const switchGaragePartTab = (tab: 'car' | 'tune' | 'paint' | 'spoiler' | 'rim' | 'underglow') => {
    if (previewedItem && previewedItem.kind !== tab) {
      setPreviewedItem(null);
      onRevertPreview();
    }
    setGaragePartTab(tab);
    focusPart(tab === 'car' || tab === 'tune' ? 'hero' : tab);
  };

  const switchMenuTab = (next: MenuTab) => {
    setMenuTab(next);
    if (previewedItem) {
      setPreviewedItem(null);
      onRevertPreview();
    }
    if (next === 'garage') {
      setGaragePartTab('car');
      setGarageFocus('hero');
    }
    onGarageToggle(next === 'garage');
    onShowroomMode?.(next === 'garage' ? 'garage' : next === 'modes' || next === 'tracks' ? 'modes' : 'home');
  };

  const handleLaunchModeCard = () => {
    const lapsForDifficulty: LapCountOption =
      selectedDifficulty === 'extreme' ? 5 : selectedDifficulty === 'expert' ? 3 : selectedDifficulty === 'pro' ? 3 : 1;
    if (selectedModeCard === 'racing') {
      onSetTotalLaps?.(lapsForDifficulty);
      onSetGameMode('race');
      const raceLvl =
        selectedDifficulty === 'extreme' && saveData.unlockedLevels.includes(3)
          ? 3
          : selectedDifficulty === 'expert' && saveData.unlockedLevels.includes(2)
            ? 2
            : 1;
      onSelectLevel(raceLvl as LevelId, 'race');
      onStartRace();
    } else if (selectedModeCard === 'stunt') {
      onSelectLevel(4, 'trick');
      onStartRace();
    } else if (selectedModeCard === 'traffic') {
      onSetTimeOfDay('day');
      onSetGameMode('traffic');
      onSelectLevel(1, 'traffic');
      onStartRace();
    } else if (selectedModeCard === 'pursuit' && playerLevel.isPursuitUnlocked) {
      // Pursuit Mode operates as a high-intensity night traffic chase challenge
      onSetTimeOfDay('night');
      onSetGameMode('traffic');
      onSelectLevel(saveData.unlockedLevels.includes(6) ? 6 : 1, 'traffic');
      onStartRace();
    }
  };

  const handleLaunchDriftEvent = () => {
    onSetFoundryDriftEvent?.('foundry_grand_prix');
    onSelectLevel(5, 'drift');
    onStartRace();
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
    if (telemetry.phase === 'menu' && menuTab === 'home') {
      onShowroomMode?.('home');
    }
  }, [telemetry.phase, menuTab, onShowroomMode]);

  React.useEffect(() => {
    if (telemetry.phase !== 'menu' && menuTab === 'garage') {
      setMenuTab('home');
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
        : telemetry.cameraMode === 'far'
          ? 'Far'
          : telemetry.cameraMode === 'overview'
            ? 'Sky'
            : 'Orbit';

  const utilityButtons = (
    <div className="flex items-center gap-1 sm:gap-1.5">
      {telemetry.phase === 'racing' &&
        (telemetry.isAirborne || telemetry.isDrifting || telemetry.slowMoActive) && (
          <button
            type="button"
            onPointerDown={() => onSlowMoHold(true)}
            onPointerUp={() => onSlowMoHold(false)}
            onPointerLeave={() => onSlowMoHold(false)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-[4px] border text-[11px] font-display font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              telemetry.slowMoActive
                ? 'bg-[#00B8D9] border-[#00B8D9] text-[#080B10]'
                : 'vdp-hud-panel text-[#00B8D9] border-[#00B8D9]/45'
            }`}
            title="Slow-Mo (B)"
          >
            <Clock className="w-3 h-3" />
            <span>{touchControlsEnabled ? 'Slow' : 'B'}</span>
          </button>
        )}

      {/* Unified compact Respawn [R] + Camera [C] toolbar */}
      <div className="vdp-hud-panel flex items-center p-0.5">
        {telemetry.phase === 'racing' && (
          <>
            <button
              type="button"
              onClick={onInstantReset}
              className="flex items-center gap-1 px-2 py-1 rounded-[3px] hover:bg-white/10 text-[11px] font-display font-bold uppercase tracking-wider text-[#FFBE0B] transition-colors cursor-pointer whitespace-nowrap shrink-0"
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
          className="flex items-center gap-1 px-2.5 py-1 rounded-[3px] hover:bg-white/10 text-[11px] font-display font-bold uppercase tracking-wider text-[#F0F2F5] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title={touchControlsEnabled ? 'Cycle Camera View' : 'Cycle Camera View (C)'}
        >
          <Camera className="w-3 h-3 text-[#00B8D9]" />
          <span>
            {cameraLabel}
            {!touchControlsEnabled && <span className="text-[#A2ACBA] ml-1 font-mono-hud">C</span>}
          </span>
        </button>
      </div>

      <button
        type="button"
        onClick={onToggleMute}
        className="vdp-hud-panel flex items-center justify-center p-1.5 sm:p-2 hover:bg-[#222A35] text-[#F0F2F5] transition-colors cursor-pointer"
        aria-label={telemetry.audioMuted ? 'Unmute Audio' : 'Mute Audio'}
        title={telemetry.audioMuted ? 'Unmute Audio' : 'Mute Audio'}
      >
        {telemetry.audioMuted ? (
          <VolumeX className="w-3.5 h-3.5 text-red-400" />
        ) : (
          <Volume2 className="w-3.5 h-3.5 text-[#A2ACBA]" />
        )}
      </button>

      {telemetry.phase !== 'menu' && telemetry.phase !== 'finished' && (
        <button
          type="button"
          onClick={onTogglePause}
          className="vdp-hud-panel flex items-center justify-center p-1.5 sm:p-2 hover:bg-[#222A35] text-[#F0F2F5] transition-colors cursor-pointer"
          aria-label={telemetry.phase === 'paused' ? 'Resume Race' : 'Pause Race'}
          title={touchControlsEnabled ? 'Pause / Resume' : 'Pause / Resume (P)'}
        >
          {telemetry.phase === 'paused' ? (
            <Play className="w-3.5 h-3.5 text-[#FFBE0B]" />
          ) : (
            <Pause className="w-3.5 h-3.5 text-[#F0F2F5]" />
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
              {telemetry.isArena || telemetry.gameMode === 'trick' || telemetry.gameMode === 'drift' ? (
                <div className="flex items-stretch gap-1.5 sm:gap-2">
                  <div className="vdp-hud-panel vdp-hud-accent-cyan px-2.5 py-1 sm:px-3.5 sm:py-1.5 flex flex-col justify-center shrink-0">
                    <span className="text-[9px] font-display font-bold tracking-widest text-[#00B8D9] uppercase truncate max-w-[116px] sm:max-w-none">
                      {telemetry.foundryDriftActive
                        ? telemetry.foundryDriftEventName ?? 'Foundry Drift'
                        : telemetry.gameMode === 'drift'
                          ? 'Drift'
                          : telemetry.gameMode === 'trick'
                            ? 'Trick'
                            : 'Stunt'}
                    </span>
                    <span className="font-display text-lg sm:text-2xl font-extrabold text-[#F0F2F5] leading-none font-mono-hud">
                      {telemetry.foundryDriftActive && telemetry.foundryDriftUnlimited
                        ? 'FREE'
                        : formatClock(telemetry.arenaTimeRemainingMs)}
                    </span>
                  </div>
                  <div className="vdp-hud-panel vdp-hud-accent-gold px-2.5 py-1 sm:px-3.5 sm:py-1.5 flex flex-col justify-center min-w-0">
                    <span className="text-[9px] font-display font-bold tracking-wider text-[#A2ACBA] uppercase truncate max-w-[104px] sm:max-w-none">
                      {telemetry.foundryDriftActive && telemetry.foundryDriftUnlimited
                        ? 'Best ' + (saveData.bestScore ?? 0).toLocaleString()
                        : telemetry.gameMode === 'drift'
                          ? `Gold ${(DRIFT_TRACK_MEDALS[telemetry.levelId]?.gold ?? 10500).toLocaleString()}`
                          : telemetry.gameMode === 'trick'
                            ? `Goal ${telemetry.trickTargetScore.toLocaleString()}`
                            : 'Score'}
                    </span>
                    <span className="font-display text-base sm:text-2xl font-extrabold text-[#FFBE0B] leading-none font-mono-hud">
                      {(telemetry.gameMode === 'drift'
                        ? telemetry.driftScore
                        : telemetry.airScore + telemetry.driftScore + telemetry.nearMissScore
                      ).toLocaleString()}
                    </span>
                  </div>
                </div>
              ) : isSoloHud ? (
                <div className="flex items-stretch gap-1.5 sm:gap-2">
                  <div className="vdp-hud-panel vdp-hud-accent-gold px-2.5 py-1 sm:px-3.5 sm:py-1.5 flex flex-col justify-center shrink-0">
                    <span className="text-[9px] sm:text-[10px] font-display font-bold tracking-widest text-[#FFBE0B] uppercase">
                      {telemetry.gameMode === 'adventure'
                        ? telemetry.horizonRegion || 'Horizon'
                        : getModeLabel(telemetry.gameMode, t)}
                    </span>
                    <span className="font-display text-base sm:text-2xl font-extrabold text-[#F0F2F5] leading-none font-mono-hud">
                      {telemetry.gameMode === 'traffic'
                        ? `${telemetry.nearMissCount} Miss`
                        : telemetry.gameMode === 'adventure'
                          ? `${Math.round(telemetry.distanceM ?? 0).toLocaleString()}m`
                          : `${formatMs(telemetry.totalTimeMs)}`}
                    </span>
                  </div>
                  <div className="vdp-hud-panel px-2.5 py-1 sm:px-3.5 sm:py-1.5 flex flex-col justify-center min-w-0">
                    <span className="text-[9px] sm:text-[10px] font-display font-semibold uppercase tracking-wider text-[#A2ACBA] truncate max-w-[104px] sm:max-w-none">
                      {telemetry.gameMode === 'adventure' && telemetry.horizonCheckpointM
                        ? `Next CP ${telemetry.horizonCheckpointM.toLocaleString()}m`
                        : telemetry.levelName}
                    </span>
                    <span className="font-display text-base sm:text-2xl font-extrabold text-[#00B8D9] leading-none font-mono-hud">
                      {(telemetry.driftScore + telemetry.airScore + telemetry.nearMissScore).toLocaleString()}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="flex items-stretch gap-1.5 sm:gap-2">
                  <div className="vdp-hud-panel vdp-hud-accent-gold px-2.5 py-1 sm:px-4 sm:py-2 flex items-baseline gap-0.5 sm:gap-1 shrink-0">
                    <span className="font-display text-2xl sm:text-4xl font-extrabold text-[#FFBE0B] leading-none font-mono-hud">
                      {telemetry.position}
                    </span>
                    <span className="font-display text-[10px] sm:text-xs font-bold text-[#F0F2F5]">
                      {ordinal(telemetry.position)}
                    </span>
                    <span className="text-[10px] sm:text-xs text-[#A2ACBA] font-mono-hud ml-0.5">
                      / {telemetry.totalRacers}
                    </span>
                  </div>

                  <div className="vdp-hud-panel px-2.5 py-1 sm:px-4 sm:py-2 flex flex-col justify-center min-w-0">
                    <span className="text-[9px] sm:text-[10px] font-display font-semibold uppercase tracking-wider text-[#A2ACBA] truncate max-w-[104px] sm:max-w-none">
                      {telemetry.levelName} · Lap
                    </span>
                    <span className="font-display text-base sm:text-2xl font-extrabold text-[#F0F2F5] leading-none font-mono-hud">
                      {telemetry.lap}
                      <span className="text-[#A2ACBA] text-[11px] sm:text-base"> / {telemetry.totalLaps}</span>
                    </span>
                  </div>
                </div>
              )}

              <div className="vdp-hud-panel px-2.5 py-1 sm:px-3.5 sm:py-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 sm:gap-4 text-[10px] sm:text-xs text-[#A2ACBA] font-mono-hud max-w-full">
                {!telemetry.isArena && telemetry.gameMode !== 'trick' && (
                  <div className="whitespace-nowrap">
                    <span className="mr-1 uppercase text-[9px] tracking-wider">Time</span>
                    <span className="text-[#F0F2F5] font-bold">{formatMs(telemetry.lapTimeMs)}</span>
                  </div>
                )}
                {telemetry.bestLapMs !== null && !isSoloHud && (
                  <div className="whitespace-nowrap">
                    <span className="mr-1 uppercase text-[9px] tracking-wider">Best</span>
                    <span className="text-emerald-400 font-bold">{formatMs(telemetry.bestLapMs)}</span>
                  </div>
                )}
                {telemetry.driftScore > 0 && (
                  <div className="whitespace-nowrap">
                    <span className="mr-1 uppercase text-[9px] tracking-wider">Drift</span>
                    <span className="text-[#FFBE0B] font-bold">{telemetry.driftScore.toLocaleString()}</span>
                  </div>
                )}
                {telemetry.airScore > 0 && (
                  <div className="whitespace-nowrap">
                    <span className="mr-1 uppercase text-[9px] tracking-wider">Air</span>
                    <span className="text-[#00B8D9] font-bold">{telemetry.airScore.toLocaleString()}</span>
                  </div>
                )}
                {telemetry.nearMissCount > 0 && (
                  <div className="whitespace-nowrap">
                    <span className="mr-1 uppercase text-[9px] tracking-wider">{t.nearMisses}</span>
                    <span className="text-emerald-400 font-bold">{telemetry.nearMissCount}</span>
                  </div>
                )}
                {telemetry.isArena && (
                  <div className="whitespace-nowrap flex items-center gap-1 text-[#FFBE0B] font-bold">
                    <Star className="w-3 h-3 fill-[#FFBE0B] text-[#FFBE0B]" />
                    <span>{telemetry.starsCollected}/{telemetry.totalStars}</span>
                  </div>
                )}
                {telemetry.gameMode === 'drift' && (
                  <>
                    <div className="whitespace-nowrap">
                      <span className="mr-1 uppercase text-[9px] tracking-wider">Angle</span>
                      <span className="text-[#F0F2F5] font-bold">{Math.round(telemetry.driftSlipDeg ?? 0)}°</span>
                    </div>
                    {(telemetry.driftActivePoints ?? 0) > 0 && (
                      <div className="whitespace-nowrap">
                        <span className="mr-1 uppercase text-[9px] tracking-wider">Chain</span>
                        <span className="text-[#FFBE0B] font-bold">+{Math.round(telemetry.driftActivePoints ?? 0)}</span>
                      </div>
                    )}
                    <div className="whitespace-nowrap">
                      <span className="mr-1 uppercase text-[9px] tracking-wider">Trn</span>
                      <span className="text-[#00B8D9] font-bold">{telemetry.driftTransitions ?? 0}</span>
                    </div>
                    <div className="whitespace-nowrap">
                      <span className="mr-1 uppercase text-[9px] tracking-wider">Clip</span>
                      <span className="text-emerald-400 font-bold">{telemetry.driftClipHits ?? 0}</span>
                    </div>
                    <div className="whitespace-nowrap">
                      <span className={`font-bold uppercase text-[10px] ${telemetry.driftCleanRun === false ? 'text-red-400' : 'text-emerald-400'}`}>
                        {telemetry.driftCleanRun === false ? 'Dirty' : 'Clean'}
                      </span>
                    </div>
                  </>
                )}
                {telemetry.gameMode === 'adventure' && telemetry.horizonDrone && telemetry.horizonDrone !== 'none' && (
                  <div className="whitespace-nowrap">
                    <span className="mr-1 uppercase text-[9px] tracking-wider">Drone</span>
                    <span className="text-[#00B8D9] font-bold uppercase">{telemetry.horizonDrone}</span>
                  </div>
                )}
                {telemetry.damageStage > 0 && (
                  <div className="whitespace-nowrap flex items-center gap-1" title={`Vehicle Damage ${telemetry.damageStage}/${maxDamageStage}`}>
                    <span className={`text-[9px] font-bold tracking-wider ${telemetry.damageStage >= Math.max(2, maxDamageStage - 1) ? 'text-red-400' : 'text-[#FFBE0B]'}`}>
                      DMG
                    </span>
                    <span className="flex items-center gap-0.5">
                      {Array.from({ length: maxDamageStage }, (_, idx) => idx + 1).map((lvl) => (
                        <span
                          key={lvl}
                          className={`w-2 h-1.5 rounded-[1px] ${
                            lvl <= telemetry.damageStage
                              ? telemetry.damageStage >= maxDamageStage
                                ? 'bg-red-500'
                                : telemetry.damageStage >= 2
                                  ? 'bg-orange-500'
                                  : 'bg-[#FFBE0B]'
                              : 'bg-white/15'
                          }`}
                        />
                      ))}
                    </span>
                  </div>
                )}
              </div>

              {/* Compact Motorsport Combo Counter */}
              {telemetry.currentCombo > 1 && telemetry.comboTimerRatio > 0 && (
                <div className="self-start vdp-hud-panel vdp-hud-accent-gold px-2.5 py-1 min-w-[96px] sm:min-w-[122px]">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[9px] font-display font-bold uppercase tracking-widest text-[#A2ACBA]">
                      Combo
                    </span>
                    <span className="font-display text-sm sm:text-base font-extrabold text-[#FFBE0B] font-mono-hud leading-none">
                      x{telemetry.currentCombo}
                    </span>
                  </div>
                  <div className="mt-1 vdp-meter-track">
                    <div
                      className="vdp-meter-fill bg-[#FFBE0B]"
                      style={{ transform: `scaleX(${telemetry.comboTimerRatio})` }}
                    />
                  </div>
                </div>
              )}

              {/* Compact Active Mission Badge */}
              {activeMission && telemetry.phase === 'racing' && (
                <div className="self-start vdp-hud-panel vdp-hud-accent-cyan px-2.5 py-1 flex items-center gap-2 text-[10px] sm:text-[11px]">
                  <Target className="w-3 h-3 text-[#00B8D9] shrink-0" />
                  <span className="text-[#F0F2F5] font-semibold truncate max-w-[165px]">
                    {activeMission.label}
                  </span>
                  <span className="font-mono-hud text-[#FFBE0B] font-bold shrink-0">
                    +{activeMission.rewardCredits} CR
                  </span>
                </div>
              )}

              {canFinishAnytime && telemetry.phase === 'racing' && (
                <button
                  type="button"
                  onClick={onFinishArena}
                  className="pointer-events-auto self-start vdp-btn-primary text-[11px] sm:text-xs px-3 py-1.5"
                >
                  {t.bankAndExit}
                </button>
              )}

              {telemetry.foundryDriftActive && telemetry.phase === 'racing' && (
                <div className="pointer-events-auto self-start flex flex-col gap-1">
                  {telemetry.foundryDriftObjective && (
                    <div className="vdp-hud-panel text-[10px] text-[#F0F2F5] px-2.5 py-0.5 max-w-[260px] truncate">
                      {telemetry.foundryDriftObjective}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Foundry Drift Sections">
                    {(
                      [
                        { id: 'outer', label: 'Outer' },
                        { id: 'figure_eight', label: 'Fig-8' },
                        { id: 's_bend', label: 'S-Bend' },
                        { id: 'skidpad', label: 'Skidpad' },
                      ] as Array<{ id: FoundryDriftSectionId; label: string }>
                    ).map((sec) => {
                      const active = (telemetry.foundryDriftSection ?? 'outer') === sec.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => onSelectFoundryDriftSection?.(sec.id)}
                          className={`vdp-mode-btn px-2 py-0.5 text-[10px] ${active ? 'is-active' : ''}`}
                        >
                          {sec.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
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
              isArena={telemetry.isArena}
              foundrySector={telemetry.foundrySector}
            />

            {utilityButtons}
          </div>
        </div>
        )}

        {/* Center Dynamic Alerts — strictly separated below top cards & Chase [C] button on every viewport */}
        <div className="pointer-events-none flex w-full flex-col items-center gap-1.5 px-2 mt-1 sm:mt-2 pt-0.5">
          {/* Subtle Arena Ring Direction Pointer */}
          {telemetry.phase === 'racing' &&
            telemetry.isArena &&
            !telemetry.isRespawning &&
            telemetry.nextRingAngle != null &&
            telemetry.nextRingDist != null && (
              <div className="vdp-hud-panel flex items-center gap-1.5 px-2.5 py-0.5 text-[10px] sm:text-[11px] font-mono-hud">
                <Navigation
                  className="w-3 h-3 text-[#00B8D9] transition-transform duration-75"
                  style={{ transform: `rotate(${(-telemetry.nextRingAngle * 180) / Math.PI}deg)` }}
                />
                <span className="text-[#A2ACBA] font-display font-bold tracking-wider uppercase">Ring</span>
                <span className="text-[#F0F2F5] font-bold">{telemetry.nextRingDist}m</span>
              </div>
            )}

          {telemetry.phase === 'countdown' && (
            <div className="vdp-hud-panel vdp-hud-accent-gold mt-4 sm:mt-8 px-10 py-5 text-center vdp-enter">
              <div className="text-[11px] font-display font-bold uppercase tracking-widest text-[#A2ACBA] mb-1">
                {telemetry.levelName}
              </div>
              <div className="font-display text-6xl sm:text-7xl font-extrabold text-[#FFBE0B] leading-none font-mono-hud">
                {telemetry.countdownValue > 0 ? telemetry.countdownValue : 'GO'}
              </div>
            </div>
          )}

          {telemetry.phase === 'racing' && telemetry.isRespawning && (
            <div className="vdp-hud-panel border-red-500/70 px-4 sm:px-5 py-2 text-center vdp-enter">
              <div className="font-display text-sm sm:text-base font-bold uppercase tracking-wider text-red-400">
                Crash Impact · Respawning ({telemetry.respawnTimer.toFixed(1)}s)
              </div>
            </div>
          )}

          {telemetry.phase === 'racing' && !telemetry.isRespawning && telemetry.isOffTrack && (
            <div className="vdp-hud-panel border-[#FFBE0B]/60 px-3.5 py-1 text-[11px] font-display font-bold uppercase tracking-wider text-[#FFBE0B]">
              Off Track · Reduced Speed
            </div>
          )}

          {telemetry.phase === 'racing' &&
            !telemetry.isRespawning &&
            telemetry.sharpTurnAlert && (
              <div className="vdp-hud-panel border-red-500/65 px-3.5 py-1 flex items-center gap-1.5">
                {telemetry.sharpTurnAlert === 'left' ? (
                  <ChevronLeft className="w-4 h-4 text-red-400" />
                ) : null}
                <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-wider text-red-400">
                  {telemetry.sharpTurnAlert === 'left' ? 'Sharp Left' : 'Sharp Right'}
                </span>
                {telemetry.sharpTurnAlert === 'right' ? (
                  <ChevronRight className="w-4 h-4 text-red-400" />
                ) : null}
              </div>
            )}

          {telemetry.phase === 'racing' && telemetry.isAirborne && (
            <div className="vdp-hud-panel border-[#00B8D9]/65 px-4 py-1 text-[11px] sm:text-xs font-display font-bold uppercase tracking-wider text-[#00B8D9]">
              Air Time {telemetry.airTime.toFixed(1)}s{telemetry.currentCombo > 1 ? ` · x${telemetry.currentCombo}` : ''}
            </div>
          )}

          {telemetry.phase === 'racing' && !telemetry.isAirborne && telemetry.stuntBanner && (
            <div className="vdp-hud-panel border-[#FFBE0B]/70 px-4 py-1 text-xs sm:text-sm font-display font-extrabold uppercase tracking-wider text-[#FFBE0B] vdp-enter">
              {telemetry.stuntBanner}
            </div>
          )}

          {telemetry.phase === 'racing' && telemetry.isDrifting && !telemetry.isAirborne && (
            <div className="vdp-hud-panel border-[#00B8D9]/45 px-3.5 py-1 text-[11px] font-display font-bold uppercase tracking-wider text-[#F0F2F5]">
              Drift Active{telemetry.currentCombo > 1 ? ` · x${telemetry.currentCombo}` : ''} · <span className="text-[#00B8D9]">Nitro Charging</span>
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
              <div className="pointer-events-auto vdp-hud-panel flex flex-wrap items-center gap-2.5 px-3 py-2">
                <button
                  type="button"
                  onClick={() => switchMenuTab('home')}
                  className="vdp-btn-secondary flex items-center gap-1 px-2.5 py-1 text-[11px] font-display uppercase tracking-wider whitespace-nowrap"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Home</span>
                </button>
                <span className="vdp-wordmark text-sm hidden sm:inline-flex">
                  <span className="vdp-wordmark-mark" aria-hidden="true" />
                  <span>Velocity Drift Pro</span>
                </span>
                <span className="h-3.5 w-px bg-white/15 hidden sm:inline-block" />
                <div className="flex items-center gap-1 text-xs font-mono-hud text-[#FFBE0B] font-bold whitespace-nowrap">
                  <Coins className="w-3.5 h-3.5 text-[#FFBE0B]" />
                  <span>{saveData.coins.toLocaleString()} CR</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSetTimeOfDay(telemetry.timeOfDay === 'day' ? 'night' : 'day')}
                  className="vdp-btn-secondary flex items-center gap-1 px-2 py-1 text-[11px] font-display uppercase tracking-wider whitespace-nowrap"
                >
                  {telemetry.timeOfDay === 'night' ? (
                    <Moon className="w-3 h-3 text-[#00B8D9]" />
                  ) : (
                    <Sun className="w-3 h-3 text-[#FFBE0B]" />
                  )}
                  <span>{telemetry.timeOfDay === 'night' ? t.night : t.day}</span>
                </button>
              </div>

              {/* Compact showroom camera-control toolbar */}
              <div className="pointer-events-auto vdp-hud-panel flex flex-wrap items-center gap-1 px-2 py-1.5 text-[10px]">
                <Rotate3d className="w-3.5 h-3.5 text-[#00B8D9] shrink-0 mr-0.5" />
                {([
                  ['three_quarter', '3/4'],
                  ['front', 'Front'],
                  ['rear', 'Rear'],
                  ['side', 'Side'],
                  ['top', 'Top'],
                ] as Array<[ShowroomPreset, string]>).map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onShowroomPreset?.(preset)}
                    className="vdp-mode-btn px-2 py-1 text-[10px]"
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => focusPart('hero')}
                  className={`vdp-mode-btn ml-0.5 px-2 py-1 text-[10px] ${garageFocus === 'hero' ? 'is-active' : ''}`}
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Bottom-left Vehicle Specifications Panel */}
            <div className="pointer-events-none flex items-end justify-between gap-2">
              <div className="garage-specs vdp-hud-panel vdp-hud-accent-gold w-full max-w-full sm:max-w-[340px] lg:max-w-[244px] px-3.5 py-2.5">
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <span className="font-display text-sm font-extrabold uppercase tracking-wide text-[#F0F2F5] truncate">
                    {activeCarSpec.name}
                  </span>
                  <span className="font-display text-[10px] font-bold uppercase tracking-wider text-[#00B8D9] shrink-0">
                    {previewedItem ? 'Preview' : activeCarSpec.carClass}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2.5 lg:grid-cols-1 lg:gap-2">
                  {(
                    [
                      { label: 'Top Speed', value: carStats.topSpeed, barClass: 'bg-[#00B8D9]' },
                      { label: 'Drift Grip', value: carStats.driftGrip, barClass: 'bg-[#FFBE0B]' },
                      { label: 'Nitro Boost', value: carStats.nitroBoost, barClass: 'bg-[#F0F2F5]' },
                    ] as const
                  ).map((stat) => (
                    <div key={stat.label} className="space-y-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 text-[10px] lg:text-[11px] leading-none">
                        <span className="font-display font-semibold uppercase tracking-wider text-[#A2ACBA] truncate">
                          {stat.label}
                        </span>
                        <span className="font-mono-hud font-bold text-[#F0F2F5] shrink-0">
                          {stat.value}
                        </span>
                      </div>
                      <div className="vdp-meter-track">
                        <div
                          className={`vdp-meter-fill ${stat.barClass}`}
                          style={{ transform: `scaleX(${Math.max(0.05, stat.value / 100)})` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              {trialLabel && (
                <div className="hidden sm:flex items-center gap-1.5 vdp-hud-panel border-[#00B8D9]/55 px-3 py-1.5 text-[11px] font-display font-bold uppercase tracking-wider text-[#00B8D9] whitespace-nowrap">
                  <span>1-Race Trial: {trialLabel}</span>
                </div>
              )}
            </div>
          </div>

          {/* Right-Docked Desktop Customization Panel / Compact Portrait Bottom Drawer */}
          <aside className="garage-aside pointer-events-auto flex w-full max-h-[42dvh] flex-col bg-[#0E131A]/95 border border-b-0 border-white/12 shadow-2xl lg:h-full lg:max-h-full lg:w-[364px] lg:border-y-0 lg:border-r-0 lg:border-l">
            {/* Compact drawer header & part tabs */}
            <div className="shrink-0 border-b border-white/10 px-3.5 pt-2.5 pb-2.5 lg:px-4 lg:pt-4">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="vdp-tab-group">
                  <button
                    type="button"
                    onClick={() => switchMenuTab('tracks')}
                    className="vdp-tab px-3 py-1 text-[11px]"
                  >
                    {t.tracksTab}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMenuTab('garage')}
                    className="vdp-tab is-active px-3 py-1 text-[11px] flex items-center gap-1"
                  >
                    <Wrench className="w-3 h-3" />
                    <span>{t.garageTab}</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="vdp-btn-secondary flex items-center justify-center p-1.5"
                  aria-label={telemetry.audioMuted ? 'Unmute Audio' : 'Mute Audio'}
                >
                  {telemetry.audioMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-red-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-[#A2ACBA]" />
                  )}
                </button>
              </div>

              {/* Clean Motorsport Part-Tab Bar (CARS, TUNE, PAINT, WING, RIMS, GLOW) */}
              <div className="grid grid-cols-6 gap-1" role="tablist" aria-label="Garage part categories">
                {(
                  [
                    { id: 'car', label: 'CARS' },
                    { id: 'tune', label: 'TUNE' },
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
                      className={`vdp-mode-btn py-2 text-[10px] ${active ? 'is-active' : ''}`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Category Items (zero clutter, immediate 3D bolt-on swap) */}
            <div className="flex-1 overflow-y-auto overscroll-contain px-3.5 py-3 space-y-3 lg:px-4">
              {/* Live Preview Action Panel for locked items */}
              {previewedItem && previewedItem.kind !== 'paint' && (
                <div className="flex flex-col gap-2 bg-[#142430] border border-[#00B8D9]/60 rounded-[4px] px-3 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[9px] font-display font-bold uppercase tracking-widest text-[#00B8D9]">
                        Live Preview
                      </div>
                      <div className="font-display text-sm font-bold text-[#F0F2F5] truncate">
                        {previewedItem.name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPreviewedItem(null);
                        onRevertPreview();
                      }}
                      className="vdp-btn-secondary text-[10px] px-2 py-1 shrink-0"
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
                      className={`w-full px-3 py-2 rounded-[4px] font-display font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        saveData.coins >= previewedItem.cost
                          ? 'bg-[#FFBE0B] hover:bg-[#FFD147] text-[#080B10] cursor-pointer'
                          : 'bg-[#222A35] border border-white/10 text-[#768294] cursor-not-allowed'
                      }`}
                    >
                      <Lock className="w-3 h-3 shrink-0" />
                      <span>Unlock · {previewedItem.cost.toLocaleString()} CR</span>
                    </button>
                    {rewardedAdsSupported && (
                      <button
                        type="button"
                        disabled={rewardAdLoading}
                        onClick={() => onTrialGarageItem(previewedItem.kind, previewedItem.id)}
                        className="vdp-btn-secondary w-full px-3 py-1.5 text-[11px] flex items-center justify-center gap-1.5 whitespace-nowrap"
                      >
                        <Tv className="w-3.5 h-3.5 text-[#00B8D9] shrink-0" />
                        <span>Watch Ad · 1-Race Trial</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* CARS Tab — Premium Vehicle Collection Roster */}
              {garagePartTab === 'car' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-display font-bold tracking-widest text-[#A2ACBA] uppercase">
                      Vehicle Collection ({CAR_ROSTER.length})
                    </span>
                    <span className="text-[10px] text-[#768294]">Select to showcase</span>
                  </div>
                  <div className="space-y-1.5">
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
                          className={`vdp-roster-item w-full px-3 py-2 text-left ${
                            isPreview
                              ? 'is-preview'
                              : equipped && !previewedItem
                                ? 'is-equipped'
                                : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-baseline gap-2">
                                <span className="font-display text-sm font-extrabold tracking-wide text-[#F0F2F5] truncate">
                                  {car.name}
                                </span>
                                <span className="text-[10px] font-display font-semibold uppercase tracking-wider text-[#768294] shrink-0">
                                  {car.carClass}
                                </span>
                              </div>
                            </div>
                            <span className="text-[10px] font-mono-hud font-bold shrink-0">
                              {isPreview ? (
                                <span className="text-[#00B8D9] uppercase">Preview</span>
                              ) : equipped ? (
                                <span className="text-[#FFBE0B] flex items-center gap-0.5 uppercase"><Check className="w-3 h-3" /> {t.equipped}</span>
                              ) : unlocked ? (
                                <span className="text-[#A2ACBA] uppercase">{t.owned}</span>
                              ) : (
                                <span className={canBuy ? 'text-[#FFBE0B]' : 'text-[#768294]'}>{car.cost.toLocaleString()} CR</span>
                              )}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-3 text-[10px] font-mono-hud text-[#768294]">
                            <span>SPD <strong className="text-[#F0F2F5]">{car.baseStats.topSpeed}</strong></span>
                            <span>DRF <strong className="text-[#FFBE0B]">{car.baseStats.driftGrip}</strong></span>
                            <span>NTR <strong className="text-[#00B8D9]">{car.baseStats.nitroBoost}</strong></span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TUNE Tab — Balanced Performance Upgrades */}
              {garagePartTab === 'tune' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-display font-bold tracking-widest text-[#A2ACBA] uppercase">
                      Performance Tuning
                    </span>
                    <span className="text-[10px] font-mono-hud text-[#FFBE0B]">Credits</span>
                  </div>
                  <div className="space-y-1.5">
                    {UPGRADE_SPECS.map((spec) => {
                      const level = saveData.upgrades?.[spec.key] ?? 0;
                      const cost = getUpgradeCost(spec.key, level);
                      const isMax = cost === null;
                      const canAfford = cost !== null && saveData.coins >= cost;
                      return (
                        <div
                          key={spec.key}
                          className="vdp-surface px-3 py-2.5 flex items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display text-sm font-bold text-[#F0F2F5]">{spec.label}</span>
                              <span className="text-[10px] font-mono-hud text-[#A2ACBA]">
                                LV {level}/{spec.maxLevel}
                              </span>
                            </div>
                            <div className="text-[10px] text-[#768294] mb-1.5 truncate">{spec.subtitle}</div>
                            <div className="flex items-center gap-1">
                              {[0, 1, 2].map((pip) => (
                                <span
                                  key={pip}
                                  className={`h-[4px] flex-1 rounded-[1px] ${
                                    pip < level ? 'bg-[#FFBE0B]' : 'bg-white/12'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={isMax || !canAfford}
                            onClick={() => onBuyUpgrade?.(spec.key)}
                            className={`shrink-0 rounded-[4px] px-2.5 py-2 text-[10px] font-mono-hud font-bold transition-colors ${
                              isMax
                                ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-400 cursor-default'
                                : canAfford
                                  ? 'bg-[#FFBE0B] hover:bg-[#FFD147] text-[#080B10] cursor-pointer'
                                  : 'bg-[#222A35] border border-white/10 text-[#768294] cursor-not-allowed'
                            }`}
                          >
                            {isMax ? 'MAX' : `${cost} CR`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* PAINT Tab */}
              {garagePartTab === 'paint' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-display font-bold tracking-widest text-[#A2ACBA] uppercase">
                      Body Paint
                    </span>
                    <span className="text-[10px] font-semibold text-emerald-400">Free</span>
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
                          className={`vdp-roster-item px-2.5 py-2 text-left flex items-center gap-2 ${
                            equipped ? 'is-equipped' : ''
                          }`}
                        >
                          <span
                            className="w-5 h-5 rounded-[3px] border border-white/30 shrink-0"
                            style={{ backgroundColor: p.swatchHex }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-semibold text-[#F0F2F5] truncate">{p.name}</div>
                            <div className="text-[9px] font-mono-hud flex items-center gap-1">
                              {equipped ? (
                                <span className="text-[#FFBE0B] uppercase flex items-center gap-0.5"><Check className="w-2.5 h-2.5" /> {t.equipped}</span>
                              ) : (
                                <span className="text-[#768294]">Free</span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* WING Tab */}
              {garagePartTab === 'spoiler' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-display font-bold tracking-widest text-[#A2ACBA] uppercase">
                      Rear Aero
                    </span>
                    <span className="text-[10px] text-[#768294]">Tap to preview</span>
                  </div>
                  <div className="space-y-1.5">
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
                          className={`vdp-roster-item w-full px-3 py-2 flex items-center justify-between text-left ${
                            isPreview ? 'is-preview' : equipped && !previewedItem ? 'is-equipped' : ''
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="font-display text-sm font-bold text-[#F0F2F5] truncate">{s.name}</div>
                            <div className="text-[10px] text-[#768294] truncate">{s.subtitle}</div>
                          </div>
                          <span className="text-[10px] font-mono-hud font-bold shrink-0">
                            {isPreview ? (
                              <span className="text-[#00B8D9] uppercase">Preview</span>
                            ) : equipped ? (
                              <span className="text-[#FFBE0B] uppercase flex items-center gap-0.5"><Check className="w-3 h-3" /> {t.equipped}</span>
                            ) : unlocked ? (
                              <span className="text-[#A2ACBA] uppercase">{t.owned}</span>
                            ) : (
                              <span className={canBuy ? 'text-[#FFBE0B]' : 'text-[#768294]'}>{s.cost} CR</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* RIMS Tab */}
              {garagePartTab === 'rim' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-display font-bold tracking-widest text-[#A2ACBA] uppercase">
                      Alloy Wheels
                    </span>
                    <span className="text-[10px] text-[#768294]">Tap to preview</span>
                  </div>
                  <div className="space-y-1.5">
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
                          className={`vdp-roster-item w-full px-3 py-2 flex items-center justify-between text-left ${
                            isPreview ? 'is-preview' : equipped && !previewedItem ? 'is-equipped' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-5 h-5 rounded-full border border-white/35 shrink-0"
                              style={{ backgroundColor: r.swatchHex }}
                            />
                            <span className="font-display text-sm font-bold text-[#F0F2F5] truncate">{r.name}</span>
                          </div>
                          <span className="text-[10px] font-mono-hud font-bold shrink-0">
                            {isPreview ? (
                              <span className="text-[#00B8D9] uppercase">Preview</span>
                            ) : equipped ? (
                              <span className="text-[#FFBE0B] uppercase flex items-center gap-0.5"><Check className="w-3 h-3" /> {t.equipped}</span>
                            ) : unlocked ? (
                              <span className="text-[#A2ACBA] uppercase">{t.owned}</span>
                            ) : (
                              <span className={canBuy ? 'text-[#FFBE0B]' : 'text-[#768294]'}>{r.cost} CR</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* GLOW Tab */}
              {garagePartTab === 'underglow' && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[11px] font-display font-bold tracking-widest text-[#A2ACBA] uppercase">
                      Underglow
                    </span>
                    <span className="text-[10px] text-[#768294]">Tap to preview</span>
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
                          className={`vdp-roster-item px-2.5 py-2 text-left flex items-center gap-2 ${
                            isPreview ? 'is-preview' : equipped && !previewedItem ? 'is-equipped' : ''
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-[3px] border border-white/35 shrink-0"
                            style={{
                              backgroundColor: u.swatchHex,
                              boxShadow: u.id === 'none' ? undefined : `0 0 6px ${u.swatchHex}`,
                            }}
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-[11px] font-semibold text-[#F0F2F5] truncate">{u.name}</div>
                            <div className="text-[9px] font-mono-hud flex items-center gap-1">
                              {isPreview ? (
                                <span className="text-[#00B8D9] uppercase">Preview</span>
                              ) : equipped ? (
                                <span className="text-[#FFBE0B] uppercase flex items-center gap-0.5"><Check className="w-2.5 h-2.5" /> {t.equipped}</span>
                              ) : unlocked ? (
                                <span className="text-[#768294]">{u.cost === 0 ? 'Free' : t.owned}</span>
                              ) : (
                                <span className={canBuy ? 'text-[#FFBE0B]' : 'text-[#768294]'}>{u.cost} CR</span>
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

            {/* Pinned Motorsport DRIVE CTA */}
            <div className="shrink-0 border-t border-white/10 p-3 lg:p-4 bg-[#0B0F15]">
              <button
                type="button"
                onClick={() => {
                  setPreviewedItem(null);
                  onStartRace();
                }}
                className="vdp-btn-primary w-full py-3 lg:py-3.5 px-5 text-lg flex items-center justify-center gap-2"
              >
                <span>DRIVE</span>
                <ArrowRight className="w-5 h-5" />
              </button>
              <div className="mt-1.5 text-center text-[10px] font-display font-semibold uppercase tracking-wider text-[#A2ACBA] truncate">
                {telemetry.levelName}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* =====================================================================
          HOMEPAGE — Real Interactive HTML/CSS/SVG Racing Menu Webpage
          Clean UI-free sunset rooftop sports car artwork + live SVG/CSS HUD
          Single currency ONLY: Cash (saveData.coins)
         ===================================================================== */}
      {telemetry.phase === 'menu' && menuTab === 'home' && (
        <div className="pointer-events-auto fixed inset-0 z-10 overflow-hidden bg-[#080B10] flex flex-col justify-between p-4 sm:p-6 md:p-7">
          {/* Clean UI-free photorealistic sunset city rooftop sports car background */}
          <img
            src={homeSunsetBg}
            alt=""
            aria-hidden="true"
            className="vdp-load-bg pointer-events-none fixed inset-0 w-full h-full object-cover object-center select-none -z-20"
            draggable={false}
          />

          {/* Warm sunset amber + cool indigo atmospheric grade matching reference */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 -z-10"
            style={{
              background:
                'radial-gradient(ellipse 60% 50% at 18% 40%, rgba(255,120,24,0.18) 0%, transparent 70%), radial-gradient(ellipse 50% 45% at 42% 76%, rgba(56,189,248,0.14) 0%, transparent 70%), linear-gradient(180deg, rgba(8,10,18,0.52) 0%, rgba(8,10,18,0.08) 38%, rgba(8,10,18,0.18) 72%, rgba(8,10,18,0.62) 100%)',
            }}
          />

          {/* Glowing neon orange double-chevron arrows anchored on the left steel gantry */}
          <svg
            aria-hidden="true"
            viewBox="0 0 220 96"
            className="vdp-chevron-glow pointer-events-none fixed hidden sm:block left-[7.5%] top-[33%] w-[14vw] max-w-[205px] -z-10 opacity-90"
          >
            <defs>
              <linearGradient id="vdpChevGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#ff7300" />
                <stop offset="55%" stopColor="#ffb703" />
                <stop offset="100%" stopColor="#ffe680" />
              </linearGradient>
            </defs>
            <polygon points="8,8 46,8 84,48 46,88 8,88 46,48" fill="none" stroke="url(#vdpChevGrad)" strokeWidth="7" strokeLinejoin="round" />
            <polygon points="86,8 124,8 162,48 124,88 86,88 124,48" fill="none" stroke="url(#vdpChevGrad)" strokeWidth="7" strokeLinejoin="round" />
            <polygon points="18,18 42,18 70,48 42,78 18,78 46,48" fill="rgba(255,168,36,0.22)" />
            <polygon points="96,18 120,18 148,48 120,78 96,78 124,48" fill="rgba(255,168,36,0.22)" />
          </svg>

          {/* Subtle warm orange rim wash behind right menu buttons for contrast */}
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-y-0 right-0 w-[44vw] max-w-[620px] bg-gradient-to-l from-[#080b12]/62 via-[#080b12]/28 to-transparent -z-10"
          />

          {/* TOP BAR: Driver Profile + Live Level/XP (left) | Live Cash + Audio Bell (right) */}
          <header className="relative z-10 flex items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowProgressionModal(true)}
              className="vdp-glass-pill group flex items-center gap-3 sm:gap-3.5 pl-1.5 pr-5 py-1.5 rounded-full hover:border-[#FFBE0B]/65 transition-colors cursor-pointer"
              aria-label={`Driver profile, level ${playerLevel.level}`}
            >
              <div className="w-11 h-11 sm:w-[54px] sm:h-[54px] rounded-full bg-gradient-to-b from-[#33394a] to-[#12151f] border-[2.5px] border-white/85 flex items-center justify-center shrink-0 shadow-inner">
                <User className="w-7 h-7 sm:w-8 sm:h-8 text-slate-200 group-hover:text-white transition-colors" strokeWidth={1.9} />
              </div>
              <div className="text-left min-w-[128px] sm:min-w-[180px]">
                <div className="font-display italic font-bold text-base sm:text-xl text-white leading-tight tracking-wide drop-shadow">
                  Driver
                </div>
                <div className="flex items-center gap-2.5 mt-1">
                  <span className="font-display italic font-bold text-xs sm:text-sm text-slate-200 whitespace-nowrap">
                    Lv {playerLevel.level}
                  </span>
                  <div className="flex-1 h-[7px] sm:h-[8px] rounded-full bg-white/15 overflow-hidden border border-white/10">
                    <div
                      className="h-full w-full origin-left bg-gradient-to-r from-[#ff9e00] via-[#ffbe0b] to-[#ffe066] shadow-[0_0_10px_rgba(255,190,11,0.65)] transition-transform duration-300"
                      style={{ transform: `scaleX(${Math.max(0.06, playerLevel.progress)})` }}
                    />
                  </div>
                </div>
              </div>
            </button>

            <div className="flex items-center gap-2.5 sm:gap-3">
              {/* Single Currency: Cash (live saveData.coins) */}
              <div className="vdp-glass-pill flex items-center gap-2 sm:gap-2.5 pl-2 pr-1.5 py-1.5 rounded-full">
                <span className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-gradient-to-br from-[#ffe680] via-[#ffbe0b] to-[#cc7a00] border border-[#fff2b2]/80 flex items-center justify-center shadow-[0_0_12px_rgba(255,190,11,0.45)] shrink-0">
                  <Coins className="w-4 h-4 text-[#201400]" strokeWidth={2.5} />
                </span>
                <span className="font-display italic font-extrabold text-base sm:text-xl text-white tabular-nums tracking-tight px-0.5">
                  {saveData.coins.toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() => setShowProgressionModal(true)}
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-transparent hover:bg-[#FFBE0B] text-[#FFBE0B] hover:text-[#080B10] flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Daily bonus cash"
                  title="Claim Daily Cash"
                >
                  <Plus className="w-4 h-4 sm:w-[18px] sm:h-[18px]" strokeWidth={2.6} />
                </button>
              </div>

              {/* Bell / Audio Mute Toggle */}
              <button
                type="button"
                onClick={onToggleMute}
                className="vdp-glass-pill w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center text-white hover:border-[#FFBE0B]/65 transition-colors cursor-pointer"
                aria-label={telemetry.audioMuted ? 'Unmute audio' : 'Mute audio'}
                title={telemetry.audioMuted ? 'Audio Muted' : 'Audio On'}
              >
                {telemetry.audioMuted ? (
                  <BellOff className="w-5 h-5 text-slate-300" />
                ) : (
                  <Bell className="w-5 h-5 text-white fill-white" />
                )}
              </button>
            </div>
          </header>

          {/* MIDDLE ROW: Left Vertical Utility Rail | Open Car Focal Zone | Right Slanted Action Stack */}
          <div className="relative z-10 flex items-center justify-between gap-4 my-auto py-4">
            {/* Left Vertical Utility Rail */}
            <aside aria-label="Quick actions" className="flex flex-col gap-3 sm:gap-3.5">
              <button
                type="button"
                onClick={() => setShowProgressionModal(true)}
                className={`vdp-rail-btn relative w-12 h-12 sm:w-[60px] sm:h-[60px] rounded-[16px] flex items-center justify-center ${
                  canClaimDaily ? 'is-gold text-[#FFBE0B]' : 'text-[#FFBE0B]'
                }`}
                aria-label="Daily Bonus Crate"
                title="Daily Bonus Crate"
              >
                <Gift className="w-6 h-6 sm:w-7 sm:h-7 fill-[#FFBE0B]/20" strokeWidth={2.2} />
                {canClaimDaily && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#ff3b30] border-2 border-[#080B10] shadow-[0_0_8px_rgba(255,59,48,0.8)]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowProgressionModal(true)}
                className="vdp-rail-btn relative w-12 h-12 sm:w-[60px] sm:h-[60px] rounded-[16px] flex items-center justify-center text-white"
                aria-label="Daily and Weekly Challenges"
                title="Challenges"
              >
                <Calendar className="w-6 h-6 sm:w-7 sm:h-7" strokeWidth={2.1} />
                {(dailyObjReady || weeklyReady) && (
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#FFBE0B] border-2 border-[#080B10]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowProgressionModal(true)}
                className="vdp-rail-btn w-12 h-12 sm:w-[60px] sm:h-[60px] rounded-[16px] flex items-center justify-center text-white"
                aria-label="Records and Progression"
                title="Records & Unlocks"
              >
                <Trophy className="w-6 h-6 sm:w-7 sm:h-7" strokeWidth={2.1} />
              </button>
            </aside>

            {/* Right Slanted Parallelogram Menu Stack */}
            <nav
              aria-label="Main menu"
              className="flex flex-col items-end gap-3 sm:gap-4 pr-1 sm:pr-3 md:pr-5"
            >
              <button
                type="button"
                onClick={() => switchMenuTab('modes')}
                className="vdp-slant vdp-slant-gold w-[216px] sm:w-[310px] md:w-[368px] lg:w-[404px] h-[58px] sm:h-[78px] md:h-[90px] rounded-[6px] px-5 sm:px-8 flex items-center justify-between"
              >
                <span className="vdp-slant-inner flex items-center gap-3 sm:gap-5">
                  {/* Crisp checkered flag SVG matching reference */}
                  <svg
                    viewBox="0 0 36 36"
                    className="w-7 h-7 sm:w-9 sm:h-9 md:w-11 md:h-11 shrink-0"
                    fill="none"
                    aria-hidden="true"
                  >
                    <path d="M7 5L5 31" stroke="#090b10" strokeWidth="3.2" strokeLinecap="round" />
                    <path d="M8 7C14 4 21 10 29 7L27 21C19 24 13 18 7 21Z" fill="#090b10" />
                    <path d="M12.5 7.2L11.8 13.4L17 14L17.6 8C15.8 7.5 14 7 12.5 7.2Z" fill="#ffbe0b" />
                    <path d="M22.8 8.3L22.2 14.3L27.4 13.5L28 7.6C26.2 8.2 24.5 8.5 22.8 8.3Z" fill="#ffbe0b" />
                    <path d="M7.8 14L7.2 20L11.4 19.6L12 13.4L7.8 14Z" fill="#ffbe0b" />
                    <path d="M17 14L16.4 20.1L21.7 20.4L22.3 14.3L17 14Z" fill="#ffbe0b" />
                  </svg>
                  <span className="font-display italic font-black uppercase tracking-[0.04em] text-3xl sm:text-4xl md:text-[46px] leading-none">
                    Play
                  </span>
                </span>
                <ChevronRight className="vdp-slant-inner w-7 h-7 sm:w-9 sm:h-9 text-[#090b10]" strokeWidth={3.2} />
              </button>

              <button
                type="button"
                onClick={() => switchMenuTab('garage')}
                className="vdp-slant vdp-slant-dark w-[198px] sm:w-[278px] md:w-[326px] lg:w-[356px] h-[46px] sm:h-[58px] md:h-[64px] rounded-[5px] px-5 sm:px-8 flex items-center gap-3.5 sm:gap-5"
              >
                {/* Crisp Garage bay SVG icon matching reference */}
                <svg
                  viewBox="0 0 28 24"
                  className="vdp-slant-inner w-6 h-5 sm:w-7 sm:h-6 text-white shrink-0"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M2 10L14 3l12 7v11h-4v-9H6v9H2V10z" />
                  <rect x="8" y="14" width="12" height="2" rx="0.5" />
                  <rect x="8" y="18" width="12" height="2.2" rx="0.5" />
                </svg>
                <span className="vdp-slant-inner font-display italic font-extrabold uppercase tracking-[0.06em] text-lg sm:text-2xl md:text-[25px] leading-none">
                  Garage
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowProgressionModal(true)}
                className="vdp-slant vdp-slant-dark w-[188px] sm:w-[264px] md:w-[308px] lg:w-[334px] h-[46px] sm:h-[58px] md:h-[64px] rounded-[5px] px-5 sm:px-8 flex items-center gap-3.5 sm:gap-5"
              >
                <BarChart3 className="vdp-slant-inner w-6 h-6 sm:w-7 sm:h-7 text-white shrink-0" strokeWidth={2.5} />
                <span className="vdp-slant-inner font-display italic font-extrabold uppercase tracking-[0.06em] text-lg sm:text-2xl md:text-[25px] leading-none">
                  Progression
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowSettingsModal(true)}
                className="vdp-slant vdp-slant-dark w-[178px] sm:w-[250px] md:w-[290px] lg:w-[314px] h-[46px] sm:h-[58px] md:h-[64px] rounded-[5px] px-5 sm:px-8 flex items-center gap-3.5 sm:gap-5"
              >
                <Settings className="vdp-slant-inner w-6 h-6 sm:w-7 sm:h-7 text-white shrink-0" strokeWidth={2.3} />
                <span className="vdp-slant-inner font-display italic font-extrabold uppercase tracking-[0.06em] text-lg sm:text-2xl md:text-[25px] leading-none">
                  Settings
                </span>
              </button>
            </nav>
          </div>

          {/* BOTTOM BAR: Event Drift Challenge Banner (left) | Fullscreen Toggle (right) */}
          <footer className="relative z-10 flex items-end justify-between gap-3">
            <button
              type="button"
              onClick={handleLaunchDriftEvent}
              className="vdp-event-card group flex items-center gap-3 sm:gap-4 pl-2 pr-4 sm:pr-5 py-2 text-left"
            >
              {/* Angled orange corner accents echoing the reference banner */}
              <span aria-hidden="true" className="pointer-events-none absolute -top-[1px] -left-[1px] w-4 h-4 border-t-2 border-l-2 border-[#ffd166] rounded-tl-[8px]" />
              <span aria-hidden="true" className="pointer-events-none absolute -bottom-[1px] -right-[1px] w-4 h-4 border-b-2 border-r-2 border-[#ffd166] rounded-br-[8px]" />

              <div className="w-[86px] h-[54px] sm:w-[122px] sm:h-[68px] rounded-[5px] overflow-hidden shrink-0 border border-white/15 bg-[#121620]">
                <img
                  src={modeRacingImg}
                  alt=""
                  className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="pr-1">
                <div className="font-display italic font-black uppercase tracking-[0.08em] text-sm sm:text-xl text-[#ff9f1c] leading-none drop-shadow">
                  Event
                </div>
                <div className="flex items-center gap-1.5 mt-1 sm:mt-1.5">
                  <span className="font-display italic font-black uppercase tracking-[0.03em] text-sm sm:text-lg text-white leading-none whitespace-nowrap">
                    Drift Challenge
                  </span>
                  <span className="inline-flex items-center text-[#ff9f1c] group-hover:translate-x-1 transition-transform">
                    <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 -mr-2.5" strokeWidth={3.2} />
                    <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={3.2} />
                  </span>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="vdp-glass-pill w-11 h-11 sm:w-[54px] sm:h-[54px] rounded-[14px] flex items-center justify-center text-white hover:border-[#FFBE0B]/65 transition-colors cursor-pointer"
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2.4} />
              ) : (
                <Maximize2 className="w-5 h-5 sm:w-6 sm:h-6" strokeWidth={2.4} />
              )}
            </button>
          </footer>
        </div>
      )}

      {/* =====================================================================
          PLAY MODES SCREEN (Reference Image 1)
          4 slanted cinematic cards: Racing, Stunt Mode, Traffic Run, Pursuit Mode
          Single currency ONLY: Cash (saveData.coins)
         ===================================================================== */}
      {telemetry.phase === 'menu' && menuTab === 'modes' && (
        <div className="pointer-events-auto fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-6 md:p-7 bg-[#080B10]/58 overflow-y-auto">
          {/* Top Bar: Back + Play Modes Title | Cash + Home */}
          <div className="flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => switchMenuTab('home')}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-[#0d111a]/88 border border-white/20 hover:border-[#FFBE0B]/70 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
                aria-label="Back to Home"
              >
                <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
              </button>
              <h1 className="font-display italic font-black uppercase tracking-[0.04em] text-2xl sm:text-3xl md:text-4xl leading-none drop-shadow-[0_4px_14px_rgba(0,0,0,0.65)]">
                <span className="text-white">Play </span>
                <span className="text-[#FFBE0B]">Modes</span>
              </h1>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5">
              <div className="flex items-center gap-2 pl-2 pr-1 py-1 rounded-full bg-[#0c1018]/86 border border-white/20 shadow-[0_8px_22px_rgba(0,0,0,0.45)]">
                <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-gradient-to-br from-[#ffe066] via-[#ffbe0b] to-[#cc7a00] flex items-center justify-center shrink-0">
                  <Coins className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#1c1300]" strokeWidth={2.5} />
                </span>
                <span className="font-mono-hud font-bold text-sm sm:text-base text-white pr-1">
                  {saveData.coins.toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() => setShowProgressionModal(true)}
                  className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-white/10 hover:bg-[#FFBE0B] text-white hover:text-[#080B10] flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Daily rewards and cash"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2.6} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => switchMenuTab('home')}
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-[#0d111a]/88 border border-white/20 hover:border-[#FFBE0B]/70 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
                aria-label="Home"
                title="Home"
              >
                <Home className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Center: 4 Slanted Cinematic Mode Cards */}
          <div className="my-auto py-4 sm:py-6 w-full max-w-[1380px] mx-auto px-1 sm:px-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 md:gap-6">
              {([
                {
                  id: 'racing' as PlayModeCardId,
                  title: 'Racing',
                  subtitle: 'Beat rivals and finish first',
                  image: modeRacingImg,
                  accent: 'gold',
                  locked: false,
                  lockText: '',
                  icon: <Flag className="w-5 h-5 sm:w-7 sm:h-7 text-white shrink-0" strokeWidth={2.2} />,
                },
                {
                  id: 'stunt' as PlayModeCardId,
                  title: 'Stunt Mode',
                  subtitle: 'Mega ramps, loops & insane stunts',
                  image: modeStuntImg,
                  accent: 'cyan',
                  locked: false,
                  lockText: '',
                  icon: <Zap className="w-5 h-5 sm:w-7 sm:h-7 text-white shrink-0" strokeWidth={2.2} />,
                },
                {
                  id: 'traffic' as PlayModeCardId,
                  title: 'Traffic Run',
                  subtitle: 'Drive through traffic and go as far as you can',
                  image: modeTrafficImg,
                  accent: 'amber',
                  locked: false,
                  lockText: '',
                  icon: <Car className="w-5 h-5 sm:w-7 sm:h-7 text-white shrink-0" strokeWidth={2.2} />,
                },
                {
                  id: 'pursuit' as PlayModeCardId,
                  title: 'Pursuit Mode',
                  subtitle: `High-speed night traffic challenge (Unlock at Lv. ${PURSUIT_UNLOCK_LEVEL})`,
                  image: modePursuitImg,
                  accent: 'slate',
                  locked: !playerLevel.isPursuitUnlocked,
                  lockText: `Unlock at Lv. ${PURSUIT_UNLOCK_LEVEL}`,
                  icon: <Shield className="w-5 h-5 sm:w-7 sm:h-7 text-white shrink-0" strokeWidth={2.2} />,
                },
              ]).map((card) => {
                const isSelected = selectedModeCard === card.id && !card.locked;
                return (
                  <button
                    key={card.id}
                    type="button"
                    data-accent={card.accent}
                    disabled={card.locked}
                    onClick={() => {
                      if (!card.locked) setSelectedModeCard(card.id);
                    }}
                    className={`vdp-mode-card group text-left h-[220px] sm:h-[310px] md:h-[390px] lg:h-[430px] flex flex-col justify-between ${
                      isSelected ? 'is-selected' : ''
                    } ${card.locked ? 'is-locked' : ''}`}
                    aria-pressed={isSelected}
                  >
                    <img
                      src={card.image}
                      alt=""
                      className={`vdp-mode-card-media absolute inset-0 w-full h-full object-cover object-center ${
                        card.locked ? 'grayscale opacity-50' : 'opacity-95'
                      }`}
                    />
                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 ${
                        card.locked
                          ? 'bg-gradient-to-b from-[#0b0e14]/82 via-[#0b0e14]/55 to-[#0b0e14]/88'
                          : 'bg-gradient-to-b from-[#0b0e14]/82 via-[#0b0e14]/15 to-[#0b0e14]/72'
                      }`}
                    />

                    <div className="vdp-mode-card-content relative z-10 p-3.5 sm:p-5 md:p-6">
                      <div className="flex items-center gap-2 sm:gap-2.5">
                        {card.icon}
                        <span className="font-display italic font-black text-lg sm:text-2xl md:text-[26px] text-white leading-none drop-shadow">
                          {card.title}
                        </span>
                      </div>
                      <p className="mt-1.5 sm:mt-2 font-display italic text-[11px] sm:text-sm text-slate-200/95 leading-snug max-w-[92%] drop-shadow">
                        {card.subtitle}
                      </p>
                    </div>

                    {card.locked && (
                      <div className="vdp-mode-card-content relative z-10 my-auto mx-auto flex flex-col items-center gap-2 pb-10 sm:pb-14">
                        <div className="w-14 h-14 sm:w-20 sm:h-20 rounded-full bg-[#0b0e14]/70 border border-white/25 flex items-center justify-center shadow-xl">
                          <Lock className="w-7 h-7 sm:w-9 sm:h-9 text-white" strokeWidth={2.2} />
                        </div>
                        <span className="px-2.5 py-0.5 rounded bg-[#0b0e14]/85 border border-white/20 text-[10px] sm:text-xs font-display font-bold uppercase tracking-wider text-slate-200">
                          {card.lockText} · Lv {playerLevel.level}
                        </span>
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bottom Control Bar: Difficulty Segmented Control + Tracks & Options | Golden Start */}
          <div className="flex flex-wrap items-center justify-between gap-3 shrink-0 w-full max-w-[1380px] mx-auto px-1 sm:px-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5 bg-[#0c1018]/86 border border-white/15 rounded-xl px-2.5 sm:px-3.5 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.48)]">
                <span className="font-display italic font-bold text-xs sm:text-sm text-slate-200 pr-1.5">
                  Difficulty:
                </span>
                {([
                  { id: 'rookie' as DifficultyTierId, label: 'Rookie', unlocked: true, reqLv: 1 },
                  { id: 'pro' as DifficultyTierId, label: 'Pro', unlocked: true, reqLv: 1 },
                  { id: 'expert' as DifficultyTierId, label: 'Expert', unlocked: playerLevel.isExpertUnlocked, reqLv: EXPERT_UNLOCK_LEVEL },
                  { id: 'extreme' as DifficultyTierId, label: 'Extreme', unlocked: playerLevel.isExtremeUnlocked, reqLv: EXTREME_UNLOCK_LEVEL },
                ]).map((diff) => {
                  const active = selectedDifficulty === diff.id && diff.unlocked;
                  return (
                    <button
                      key={diff.id}
                      type="button"
                      disabled={!diff.unlocked}
                      onClick={() => {
                        if (diff.unlocked) setSelectedDifficulty(diff.id);
                      }}
                      title={!diff.unlocked ? `Unlock at Lv. ${diff.reqLv}` : diff.label}
                      className={`px-3 sm:px-5 py-1.5 rounded-md font-display italic font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#2a2210] border border-[#FFBE0B] text-white shadow-[0_0_14px_rgba(255,190,11,0.32)]'
                          : !diff.unlocked
                            ? 'bg-white/5 border border-white/10 text-slate-400 cursor-not-allowed'
                            : 'bg-white/5 border border-white/15 text-slate-200 hover:border-white/40'
                      }`}
                    >
                      <span>{diff.label}</span>
                      {!diff.unlocked && <Lock className="w-3 h-3 opacity-80" />}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => switchMenuTab('tracks')}
                className="vdp-btn-secondary px-3.5 py-2.5 text-xs font-display italic font-bold uppercase tracking-wider flex items-center gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5 text-[#FFBE0B]" />
                <span>Tracks &amp; Options</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleLaunchModeCard}
              className="vdp-slant vdp-slant-gold ml-auto px-8 sm:px-14 h-[52px] sm:h-[60px] rounded-md flex items-center justify-center gap-2.5"
            >
              <span className="vdp-slant-inner font-display italic font-black text-2xl sm:text-3xl tracking-wide leading-none">
                Start
              </span>
              <Play className="vdp-slant-inner w-5 h-5 sm:w-6 sm:h-6 fill-[#0b0e14] text-[#0b0e14]" />
            </button>
          </div>
        </div>
      )}

      {/* Existing Full Tracks & Options Browser (reachable from Play Modes -> Tracks & Options) */}
      {telemetry.phase === 'menu' && menuTab === 'tracks' && (
        <div className="pointer-events-auto fixed inset-0 z-10 flex menu-shell p-3 sm:p-4 items-center justify-center bg-[#080B10]/62">
          <div className="game-panel vdp-panel vdp-enter w-full overflow-y-auto overscroll-contain p-4 sm:p-6 max-w-6xl max-h-[calc(100dvh-2rem)]">
            {/* Header: Back to Play Modes, Wordmark, Cash, Day/Night, Language & Utility */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 mb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  onClick={() => switchMenuTab('modes')}
                  className="vdp-btn-secondary flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-display uppercase tracking-wider"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Play Modes</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchMenuTab('home')}
                  className="vdp-btn-secondary p-1.5"
                  aria-label="Home"
                  title="Home"
                >
                  <Home className="w-3.5 h-3.5" />
                </button>
                <h1 className="vdp-wordmark text-lg sm:text-xl">
                  <span className="vdp-wordmark-mark" aria-hidden="true" />
                  <span>Velocity Drift Pro</span>
                </h1>
                <span className="h-4 w-px bg-white/15 hidden sm:inline-block" />
                <div className="flex items-center gap-1.5 text-xs font-mono-hud text-[#FFBE0B] font-bold">
                  <Coins className="w-3.5 h-3.5 text-[#FFBE0B]" />
                  <span>{saveData.coins.toLocaleString()}</span>
                </div>
                <button
                  type="button"
                  onClick={() => onSetTimeOfDay(telemetry.timeOfDay === 'day' ? 'night' : 'day')}
                  className="vdp-btn-secondary flex items-center gap-1 px-2 py-1 text-[11px] font-display uppercase tracking-wider"
                >
                  {telemetry.timeOfDay === 'night' ? (
                    <Moon className="w-3 h-3 text-[#00B8D9]" />
                  ) : (
                    <Sun className="w-3 h-3 text-[#FFBE0B]" />
                  )}
                  <span>{telemetry.timeOfDay === 'night' ? t.night : t.day}</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <div className="flex items-center gap-0.5 bg-[#080B10] border border-white/10 rounded-[4px] px-1 py-0.5">
                  <Globe className="w-3 h-3 text-[#768294] mr-0.5" />
                  {LANGUAGE_LABELS.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => onSetLanguage(l.code)}
                      className={`px-1 py-0.5 rounded-[2px] text-[10px] font-bold cursor-pointer transition-colors ${
                        (saveData.language || 'en') === l.code
                          ? 'bg-[#FFBE0B] text-[#080B10]'
                          : 'text-[#A2ACBA] hover:text-[#F0F2F5]'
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

            <section className="relative isolate overflow-hidden rounded-xl border border-white/15 mb-4 px-5 py-5 sm:px-8 sm:py-7 bg-gradient-to-br from-[#202c3c] via-[#10151e] to-[#080b10]">
              <div aria-hidden="true" className="absolute inset-y-0 right-0 w-1/2 opacity-20 pointer-events-none" style={{background:'repeating-linear-gradient(125deg, transparent 0px, transparent 24px, #ffbe0b 25px, transparent 27px)'}} />
              <div className="relative flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-[10px] font-bold tracking-[0.3em] uppercase text-[#FFBE0B]">Velocity / V2</div>
                  <h2 className="mt-2 text-3xl sm:text-5xl font-black italic uppercase tracking-tight text-white leading-none">Own the road.</h2>
                  <p className="mt-2 text-xs sm:text-sm text-slate-300">{telemetry.levelName} · {telemetry.levelDifficulty}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={onStartRace} className="vdp-btn-primary px-6 py-3 text-sm">Quick Play</button>
                  <button type="button" onClick={() => switchMenuTab('garage')} className="vdp-btn-secondary px-4 py-3 text-sm">{t.garageTab}</button>
                </div>
              </div>
            </section>

            {/* Primary Navigation Row + Records */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
              <div className="vdp-tab-group">
                <button
                  type="button"
                  onClick={() => switchMenuTab('tracks')}
                  className="vdp-tab is-active px-4 py-1.5 text-xs"
                >
                  {t.tracksTab}
                </button>
                <button
                  type="button"
                  onClick={() => switchMenuTab('garage')}
                  className="vdp-tab px-4 py-1.5 text-xs flex items-center gap-1.5"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>{t.garageTab}</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs font-mono-hud text-[#A2ACBA] flex-wrap">
                <button
                  type="button"
                  disabled={!canClaimDaily}
                  onClick={onClaimDailyCrate}
                  className={`px-2.5 py-1 rounded-[4px] border text-[11px] font-display font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors ${
                    canClaimDaily
                      ? 'bg-emerald-950/70 border-emerald-500/60 text-emerald-300 hover:bg-emerald-900/60 cursor-pointer'
                      : 'bg-[#171D25] border-white/10 text-[#768294] cursor-default'
                  }`}
                >
                  <Gift className="w-3.5 h-3.5" />
                  <span>{canClaimDaily ? `${t.dailyCrate} +${nextCrateReward}` : t.dailyClaimed}</span>
                </button>
                <div className="flex items-center gap-1">
                  <Trophy className="w-3.5 h-3.5 text-[#FFBE0B]" />
                  <span className="font-bold text-[#F0F2F5]">{saveData.bestScore.toLocaleString()}</span>
                </div>
                {saveData.bestDriftCombo > 1 && (
                  <div className="text-[#FFBE0B] font-bold">
                    x{saveData.bestDriftCombo}
                  </div>
                )}
                {(saveData.trafficBestDistanceM ?? 0) > 0 && (
                  <div className="text-[#00B8D9] font-bold" title="Best Traffic Run Distance">
                    {(saveData.trafficBestDistanceM ?? 0).toLocaleString()}m
                  </div>
                )}
              </div>
            </div>

            {/* Daily Objective & Weekly Challenge */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
              <div className="vdp-surface flex items-center justify-between gap-2.5 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                    <span className="font-display font-bold uppercase tracking-wide text-[#F0F2F5] truncate">
                      Daily · {dailyObjective.label}
                    </span>
                    <span className="font-mono-hud text-[#A2ACBA] shrink-0">
                      {Math.min(dailyObjProgress, dailyObjective.target)}/{dailyObjective.target}{dailyObjective.unit}
                    </span>
                  </div>
                  <div className="vdp-meter-track">
                    <div
                      className={`vdp-meter-fill ${dailyObjClaimed || dailyObjReady ? 'bg-emerald-500' : 'bg-[#00B8D9]'}`}
                      style={{ transform: `scaleX(${Math.min(1, dailyObjProgress / Math.max(1, dailyObjective.target))})` }}
                    />
                  </div>
                </div>
                {dailyObjClaimed ? (
                  <span className="shrink-0 text-[10px] font-display font-bold uppercase tracking-wider text-emerald-400">
                    Done
                  </span>
                ) : dailyObjReady ? (
                  <button
                    type="button"
                    onClick={onClaimDailyObjective}
                    className="shrink-0 text-[10px] font-mono-hud font-bold px-2.5 py-1.5 rounded-[3px] bg-emerald-500 hover:bg-emerald-400 text-[#080B10] cursor-pointer"
                  >
                    +{dailyObjective.rewardCredits} CR
                  </button>
                ) : (
                  <span className="shrink-0 text-[10px] font-mono-hud font-bold text-[#FFBE0B]">
                    +{dailyObjective.rewardCredits} CR
                  </span>
                )}
              </div>

              <div className="vdp-surface flex items-center justify-between gap-2.5 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2 text-[11px] mb-1.5">
                    <span className="font-display font-bold uppercase tracking-wide text-[#F0F2F5] truncate">
                      Weekly · {weeklyChallenge.label}
                    </span>
                    <span className="font-mono-hud text-[#A2ACBA] shrink-0">
                      {Math.min(weeklyProgress, weeklyChallenge.target).toLocaleString()}/{weeklyChallenge.target.toLocaleString()}{weeklyChallenge.unit}
                    </span>
                  </div>
                  <div className="vdp-meter-track">
                    <div
                      className={`vdp-meter-fill ${weeklyClaimed || weeklyReady ? 'bg-emerald-500' : 'bg-[#FFBE0B]'}`}
                      style={{ transform: `scaleX(${Math.min(1, weeklyProgress / Math.max(1, weeklyChallenge.target))})` }}
                    />
                  </div>
                </div>
                {weeklyClaimed ? (
                  <span className="shrink-0 text-[10px] font-display font-bold uppercase tracking-wider text-emerald-400">
                    Done
                  </span>
                ) : weeklyReady ? (
                  <button
                    type="button"
                    onClick={onClaimWeeklyChallenge}
                    className="shrink-0 text-[10px] font-mono-hud font-bold px-2.5 py-1.5 rounded-[3px] bg-emerald-500 hover:bg-emerald-400 text-[#080B10] cursor-pointer"
                  >
                    +{weeklyChallenge.rewardCredits} CR
                  </button>
                ) : (
                  <span className="shrink-0 text-[10px] font-mono-hud font-bold text-[#FFBE0B]">
                    +{weeklyChallenge.rewardCredits} CR
                  </span>
                )}
              </div>
            </div>

            {/* Unified Mode Navigation Row */}
            <div className="flex flex-wrap items-center gap-1.5 mb-2.5">
              <button
                type="button"
                onClick={onStartRace}
                className="vdp-btn-primary px-3.5 py-1.5 text-xs"
              >
                Quick Play
              </button>
              {GAME_MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => onSetGameMode(m)}
                  className={`vdp-mode-btn px-2.5 py-1.5 text-xs ${
                    telemetry.gameMode === m ? 'is-active' : ''
                  }`}
                >
                  {getModeLabel(m, t)}
                </button>
              ))}
              <button
                type="button"
                onClick={() => switchMenuTab('garage')}
                className="vdp-btn-secondary px-2.5 py-1.5 text-xs font-display uppercase tracking-wider flex items-center gap-1"
              >
                <Wrench className="w-3 h-3 text-[#FFBE0B]" />
                <span>{t.garageTab}</span>
              </button>
              {trialLabel && (
                <span className="text-[11px] font-display font-bold uppercase tracking-wider text-[#00B8D9] ml-auto">
                  Trial · {trialLabel}
                </span>
              )}
            </div>

            {/* Context-specific Options Strip: Lap Count / Drift Assist / Horizon Drone */}
            {(telemetry.gameMode === 'race' || telemetry.gameMode === 'time_trial') && (
              <div className="flex items-center gap-2 mb-3 text-xs">
                <span className="font-display font-bold uppercase tracking-wider text-[#A2ACBA]">
                  Race Length
                </span>
                <div className="vdp-tab-group">
                  {LAP_OPTIONS.map((laps) => {
                    const active = (saveData.totalLaps ?? 3) === laps;
                    return (
                      <button
                        key={laps}
                        type="button"
                        onClick={() => onSetTotalLaps?.(laps)}
                        className={`vdp-tab px-3 py-1 text-[11px] font-mono-hud ${active ? 'is-active' : ''}`}
                      >
                        {laps} {laps === 1 ? 'Lap' : 'Laps'}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {telemetry.gameMode === 'drift' && (
              <div className="vdp-surface flex flex-wrap items-center justify-between gap-2 mb-3 px-3 py-2 text-xs">
                <span className="text-[#A2ACBA] font-medium">
                  Hit clipping gates, link clean transitions, avoid wall rubs.
                </span>
                <label className="flex items-center gap-2 text-[#F0F2F5] font-display font-bold uppercase tracking-wider cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={saveData.driftAssist ?? true}
                    onChange={(e) => onSetDriftAssist?.(e.target.checked)}
                    className="accent-[#FFBE0B] w-3.5 h-3.5 cursor-pointer"
                  />
                  <span>Drift Assist</span>
                </label>
              </div>
            )}

            {telemetry.gameMode === 'adventure' && (
              <div className="vdp-surface mb-3 p-2.5">
                <div className="flex items-center justify-between text-[11px] mb-1.5">
                  <span className="font-display font-bold uppercase tracking-wider text-[#F0F2F5]">
                    Companion Drone
                  </span>
                  {(saveData.horizonBestDistanceM ?? 0) > 0 && (
                    <span className="font-mono-hud text-[#00B8D9] font-bold">
                      Best: {(saveData.horizonBestDistanceM ?? 0).toLocaleString()}m
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {HORIZON_DRONES.map((drone) => {
                    const unlocked = drone.id === 'none' || (saveData.unlockedDrones || ['none']).includes(drone.id);
                    const equipped = (saveData.equippedDrone ?? 'none') === drone.id;
                    const canBuy = !unlocked && saveData.coins >= drone.cost;
                    return (
                      <button
                        key={drone.id}
                        type="button"
                        disabled={!unlocked && !canBuy}
                        onClick={() => onSelectOrBuyDrone?.(drone.id)}
                        className={`vdp-roster-item px-2.5 py-1.5 text-left ${
                          equipped ? 'is-equipped' : !unlocked && !canBuy ? 'opacity-50 cursor-not-allowed' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[10px] font-bold">
                          <span className="text-[#F0F2F5] truncate">{drone.name}</span>
                          {equipped ? (
                            <span className="text-[#FFBE0B] font-mono-hud">ON</span>
                          ) : !unlocked ? (
                            <span className={canBuy ? 'text-[#FFBE0B] font-mono-hud' : 'text-[#768294] font-mono-hud'}>{drone.cost}</span>
                          ) : null}
                        </div>
                        <div className="text-[9px] text-[#768294] truncate">{drone.ability}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Primary Launch CTA */}
            <div className="flex flex-col sm:flex-row gap-2 mb-3.5">
              <button
                type="button"
                onClick={onStartRace}
                className="vdp-btn-primary flex-1 py-3 px-6 text-lg sm:text-xl flex items-center justify-center gap-2.5"
              >
                <span className="truncate">
                  {telemetry.levelId === 4
                    ? `${t.launchArena}: ${telemetry.levelName}`
                    : `${t.startRace} · ${getModeLabel(telemetry.gameMode, t)} · ${telemetry.levelName}`}
                </span>
                <ArrowRight className="w-5 h-5 shrink-0" />
              </button>
              {rewardedAdsSupported && (
                <button
                  type="button"
                  disabled={startNitroReady || rewardAdLoading}
                  onClick={onWatchStartNitroAd}
                  className={`py-3 px-4 rounded-[4px] border font-display font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-1.5 transition-colors shrink-0 ${
                    startNitroReady
                      ? 'bg-emerald-950/60 border-emerald-500/45 text-emerald-400 cursor-default'
                      : 'vdp-btn-secondary text-[#00B8D9] border-[#00B8D9]/45'
                  }`}
                >
                  <Zap className="w-4 h-4" />
                  <span>{startNitroReady ? t.nitroBoosted : t.startNitroAd}</span>
                </button>
              )}
            </div>

            {/* Cinematic Track Cards */}
            <div className={`grid grid-cols-1 gap-3 mb-4 ${compatibleTracks.length === 1 ? 'sm:grid-cols-1 max-w-md' : compatibleTracks.length === 2 ? 'sm:grid-cols-2' : compatibleTracks.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-4'}`}>
              {compatibleTracks.map((lvl) => {
                const isUnlocked = saveData.unlockedLevels.includes(lvl.id);
                const selected = telemetry.levelId === lvl.id && isUnlocked;
                const unlockCost = LEVEL_UNLOCK_COST[lvl.id];
                const canAffordUnlock = !isUnlocked && saveData.coins >= unlockCost;
                const medal = saveData.driftChallengeMedals?.[String(lvl.id)];

                return (
                  <div
                    key={lvl.id}
                    className={`vdp-track-card flex flex-col justify-between ${selected ? 'is-selected' : ''}`}
                  >
                    <button
                      type="button"
                      disabled={!isUnlocked}
                      onClick={() => isUnlocked && onSelectLevel(lvl.id, telemetry.gameMode)}
                      className={`text-left w-full flex-1 flex flex-col ${isUnlocked ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      <TrackSvgPreview levelId={lvl.id} selected={selected} />
                      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                        <div>
                          <div className="flex items-center justify-between gap-2 text-[10px] font-display uppercase tracking-wider text-[#A2ACBA] mb-1">
                            <span className="flex items-center gap-1">
                              {!isUnlocked && <Lock className="w-3 h-3 text-[#FFBE0B]" />}
                              {lvl.isArena
                                ? 'Stunt Arena'
                                : lvl.isAdventure
                                  ? 'Endless Route'
                                  : lvl.isDriftTrack
                                    ? 'Pro Drift'
                                    : `Circuit ${lvl.id}`}
                            </span>
                            <span className={`font-bold ${DIFFICULTY_TEXT_COLOR[lvl.difficulty]}`}>
                              {lvl.difficulty}
                            </span>
                          </div>
                          <div className="font-display text-lg font-extrabold text-[#F0F2F5] leading-tight">
                            {lvl.name}
                          </div>
                          <div className="text-[11px] text-[#A2ACBA] mt-0.5 line-clamp-1">
                            {lvl.subtitle}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[10px] font-mono-hud pt-1 border-t border-white/8">
                          {medal && medal !== 'none' ? (
                            <span className="text-[#FFBE0B] font-bold uppercase">{medal} Medal</span>
                          ) : lvl.isAdventure && (saveData.horizonBestDistanceM ?? 0) > 0 ? (
                            <span className="text-[#00B8D9] font-bold">Best {(saveData.horizonBestDistanceM ?? 0).toLocaleString()}m</span>
                          ) : lvl.isDriftTrack && DRIFT_TRACK_MEDALS[lvl.id] ? (
                            <span className="text-[#FFBE0B]">Gold {DRIFT_TRACK_MEDALS[lvl.id].gold.toLocaleString()}</span>
                          ) : (
                            <span className="text-[#768294]">{selected ? 'Selected' : 'Available'}</span>
                          )}
                          <span className={isUnlocked ? 'text-[#A2ACBA]' : 'text-[#FFBE0B]'}>
                            {isUnlocked ? (selected ? 'READY' : 'SELECT') : `${unlockCost} CR`}
                          </span>
                        </div>
                      </div>
                    </button>

                    {isUnlocked ? (
                      <div className="px-3 pb-3">
                        <button
                          type="button"
                          onClick={() => {
                            onSelectLevel(lvl.id, telemetry.gameMode);
                            if (selected) onStartRace();
                          }}
                          className={`w-full py-1.5 px-2.5 text-[11px] font-display font-bold uppercase tracking-wider transition-colors ${
                            selected ? 'vdp-btn-primary' : 'vdp-btn-secondary'
                          }`}
                        >
                          {selected ? 'Play Now' : 'Select Track'}
                        </button>
                      </div>
                    ) : (
                      <div className="px-3 pb-3">
                        {canAffordUnlock ? (
                          <button
                            type="button"
                            onClick={() => onUnlockLevelWithCoins(lvl.id)}
                            className="vdp-btn-primary w-full py-1.5 px-2.5 text-xs flex items-center justify-center gap-1.5"
                          >
                            <Coins className="w-3.5 h-3.5" />
                            <span>Unlock ({unlockCost} CR)</span>
                          </button>
                        ) : (
                          <div className="text-[10px] text-[#768294] font-medium text-center py-1">
                            Finish Circuit {lvl.id - 1} or {unlockCost} CR
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {telemetry.levelId === 5 && telemetry.gameMode === 'drift' && (
              <div className="vdp-surface border-[#FFBE0B]/35 p-3 mb-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <div>
                    <div className="text-[10px] font-display font-bold uppercase tracking-widest text-[#FFBE0B]">
                      Professional Drift · Beginner to Advanced
                    </div>
                    <div className="text-xs text-[#A2ACBA]">
                      Master sweeping corners, figure-eight transitions and precision drifting inside an industrial motorsport facility.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSetFoundryDriftEvent?.('free_practice');
                      onSelectLevel(5, 'drift');
                      onStartRace();
                    }}
                    className="vdp-btn-primary px-3 py-1.5 text-[11px] shrink-0"
                  >
                    Free Practice
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                  {FOUNDRY_DRIFT_EVENTS.map((ev) => {
                    const isSelected = (telemetry.foundryDriftEvent ?? 'foundry_grand_prix') === ev.id;
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => onSetFoundryDriftEvent?.(ev.id)}
                        className={`vdp-roster-item text-left px-2.5 py-2 ${isSelected ? 'is-equipped' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-1 text-[11px] font-display font-bold uppercase tracking-wide text-[#F0F2F5]">
                          <span className="truncate">{ev.name}</span>
                          <span className="text-[10px] font-mono-hud text-[#00B8D9] shrink-0">
                            {ev.durationMs === 0 ? '∞' : `${Math.round(ev.durationMs / 1000)}s`}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#768294] line-clamp-1 mt-0.5">{ev.objective}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border-t border-white/10 pt-3 mb-3">
              <div>
                <span className="text-[10px] font-display font-bold uppercase tracking-wider text-[#768294] block mb-0.5">Steer</span>
                <span className="font-semibold text-[#F0F2F5]">
                  {oneHanded ? 'Slide left or right' : touchControlsEnabled ? 'Left / right buttons' : 'A / D or arrows'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-display font-bold uppercase tracking-wider text-[#768294] block mb-0.5">
                  {touchControlsEnabled ? 'Accelerate / brake' : 'Gas / brake'}
                </span>
                <span className="font-semibold text-[#F0F2F5]">
                  {oneHanded ? 'Hold to drive, slide down to brake' : touchControlsEnabled ? 'Hold the pedals' : 'W / S or up / down'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-display font-bold uppercase tracking-wider text-[#768294] block mb-0.5">Drift / Stunts</span>
                <span className="font-semibold text-[#F0F2F5]">
                  {oneHanded ? 'Slide down and steer' : 'Steer + brake · Hit ramps'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-display font-bold uppercase tracking-wider text-[#768294] block mb-0.5">
                  {touchControlsEnabled ? 'Nitro' : 'Nitro / camera'}
                </span>
                <span className="font-semibold text-[#F0F2F5]">
                  {oneHanded ? 'Slide up' : touchControlsEnabled ? 'Hold Nitro' : 'Spacebar / C'}
                </span>
              </div>
            </div>

            {touchControlsEnabled && (
              <button
                type="button"
                onClick={onToggleTouchMode}
                className="vdp-btn-secondary mb-3 px-3 py-2 text-xs"
              >
                Controls · {oneHanded ? 'One thumb' : 'Separate buttons'}
              </button>
            )}
            <details className="text-xs text-[#A2ACBA] border-t border-white/10 pt-2.5">
              <summary className="cursor-pointer font-display uppercase tracking-wider text-[11px] text-[#A2ACBA] hover:text-[#F0F2F5] transition-colors">
                Credits and licences
              </summary>
              <p className="mt-2">Cipher by Kevin MacLeod (incompetech.com), Creative Commons Attribution 4.0 (creativecommons.org/licenses/by/4.0/).</p>
              <p>Engine by domasx2, tire by Tom Haigh (audible-edge), loop edited by qubodup (CC BY 3.0), and effects by Kenney. See the bundled audio credits for sources.</p>
              <p className="mt-1">Uses Playgama Bridge 2.5.2 under LGPL-3.0-or-later.</p>
              <a download href={import.meta.env.BASE_URL + 'LICENSES/Playgama-Bridge-NOTICE.txt'}
                className="underline text-[#00B8D9] hover:text-[#F0F2F5]">Bridge licence and replacement instructions</a>
              <a download href={import.meta.env.BASE_URL + 'LICENSES/Playgama-Bridge-2.5.2-source.zip'}
                className="ml-2 underline text-[#00B8D9] hover:text-[#F0F2F5]">Bridge source ZIP</a>
            </details>
          </div>
        </div>
      )}

      {/* Progression & Challenges Modal (opened from Homepage rail / PROGRESSION button) */}
      {telemetry.phase === 'menu' && showProgressionModal && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#080B10]/76 p-4"
          onClick={() => setShowProgressionModal(false)}
        >
          <div
            className="game-panel vdp-panel vdp-hud-accent-gold vdp-enter w-full max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-white/10">
              <div>
                <h2 className="font-display italic font-black uppercase text-2xl text-white tracking-wide leading-none">
                  Driver <span className="text-[#FFBE0B]">Progression</span>
                </h2>
                <p className="text-xs text-[#A2ACBA] mt-1 font-mono-hud">
                  Lv {playerLevel.level} · {playerLevel.currentXp.toLocaleString()} / {playerLevel.nextLevelXp.toLocaleString()} XP
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowProgressionModal(false)}
                className="vdp-btn-secondary w-9 h-9 flex items-center justify-center"
                aria-label="Close Progression"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="vdp-meter-track h-2 rounded-full mb-5">
              <div
                className="vdp-meter-fill bg-gradient-to-r from-[#ff9500] to-[#ffd23f]"
                style={{ transform: `scaleX(${Math.max(0.03, playerLevel.progress)})` }}
              />
            </div>

            {/* Daily Crate */}
            <div className="vdp-surface p-3.5 mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#FFBE0B]/15 border border-[#FFBE0B]/40 flex items-center justify-center text-[#FFBE0B]">
                  <Gift className="w-5 h-5" />
                </div>
                <div>
                  <div className="font-display font-bold uppercase tracking-wide text-sm text-white">
                    {t.dailyCrate}
                  </div>
                  <div className="text-xs text-[#A2ACBA]">
                    Streak: {saveData.dailyStreak ?? 0} {(saveData.dailyStreak ?? 0) === 1 ? 'day' : 'days'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={!canClaimDaily}
                onClick={onClaimDailyCrate}
                className={`px-4 py-2 text-xs font-display font-bold uppercase tracking-wider rounded-[4px] ${
                  canClaimDaily ? 'vdp-btn-primary' : 'vdp-btn-secondary opacity-60 cursor-default'
                }`}
              >
                {canClaimDaily ? `Claim +${nextCrateReward}` : t.dailyClaimed}
              </button>
            </div>

            {/* Daily & Weekly Challenges */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
              <div className="vdp-surface p-3">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-display font-bold uppercase text-white truncate">
                    Daily · {dailyObjective.label}
                  </span>
                  <span className="font-mono-hud text-[#A2ACBA]">
                    {Math.min(dailyObjProgress, dailyObjective.target)}/{dailyObjective.target}{dailyObjective.unit}
                  </span>
                </div>
                <div className="vdp-meter-track mb-2">
                  <div
                    className={`vdp-meter-fill ${dailyObjClaimed || dailyObjReady ? 'bg-emerald-500' : 'bg-[#00B8D9]'}`}
                    style={{ transform: `scaleX(${Math.min(1, dailyObjProgress / Math.max(1, dailyObjective.target))})` }}
                  />
                </div>
                {dailyObjClaimed ? (
                  <span className="text-[11px] font-display font-bold uppercase text-emerald-400">Completed</span>
                ) : dailyObjReady ? (
                  <button
                    type="button"
                    onClick={onClaimDailyObjective}
                    className="vdp-btn-primary px-3 py-1 text-[11px]"
                  >
                    Claim +{dailyObjective.rewardCredits}
                  </button>
                ) : (
                  <span className="text-[11px] font-mono-hud text-[#FFBE0B]">Reward: +{dailyObjective.rewardCredits}</span>
                )}
              </div>

              <div className="vdp-surface p-3">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-display font-bold uppercase text-white truncate">
                    Weekly · {weeklyChallenge.label}
                  </span>
                  <span className="font-mono-hud text-[#A2ACBA]">
                    {Math.min(weeklyProgress, weeklyChallenge.target).toLocaleString()}/{weeklyChallenge.target.toLocaleString()}{weeklyChallenge.unit}
                  </span>
                </div>
                <div className="vdp-meter-track mb-2">
                  <div
                    className={`vdp-meter-fill ${weeklyClaimed || weeklyReady ? 'bg-emerald-500' : 'bg-[#FFBE0B]'}`}
                    style={{ transform: `scaleX(${Math.min(1, weeklyProgress / Math.max(1, weeklyChallenge.target))})` }}
                  />
                </div>
                {weeklyClaimed ? (
                  <span className="text-[11px] font-display font-bold uppercase text-emerald-400">Completed</span>
                ) : weeklyReady ? (
                  <button
                    type="button"
                    onClick={onClaimWeeklyChallenge}
                    className="vdp-btn-primary px-3 py-1 text-[11px]"
                  >
                    Claim +{weeklyChallenge.rewardCredits}
                  </button>
                ) : (
                  <span className="text-[11px] font-mono-hud text-[#FFBE0B]">Reward: +{weeklyChallenge.rewardCredits}</span>
                )}
              </div>
            </div>

            {/* Personal Records */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
              <div className="vdp-surface p-2.5 text-center">
                <div className="text-[10px] font-display uppercase tracking-wider text-[#768294]">Best Score</div>
                <div className="font-mono-hud font-bold text-base text-[#FFBE0B] mt-0.5">{saveData.bestScore.toLocaleString()}</div>
              </div>
              <div className="vdp-surface p-2.5 text-center">
                <div className="text-[10px] font-display uppercase tracking-wider text-[#768294]">Drift Combo</div>
                <div className="font-mono-hud font-bold text-base text-white mt-0.5">x{Math.max(1, saveData.bestDriftCombo)}</div>
              </div>
              <div className="vdp-surface p-2.5 text-center">
                <div className="text-[10px] font-display uppercase tracking-wider text-[#768294]">Traffic Best</div>
                <div className="font-mono-hud font-bold text-base text-[#00B8D9] mt-0.5">{(saveData.trafficBestDistanceM ?? 0).toLocaleString()}m</div>
              </div>
              <div className="vdp-surface p-2.5 text-center">
                <div className="text-[10px] font-display uppercase tracking-wider text-[#768294]">Stars</div>
                <div className="font-mono-hud font-bold text-base text-white mt-0.5">{saveData.collectedStarIds?.length ?? 0}/12</div>
              </div>
            </div>

            {/* Unlock Roadmap */}
            <div className="border-t border-white/10 pt-3">
              <div className="text-[11px] font-display font-bold uppercase tracking-wider text-[#A2ACBA] mb-2">
                Level Unlocks
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                {[
                  { label: 'Expert Difficulty', req: EXPERT_UNLOCK_LEVEL, ok: playerLevel.isExpertUnlocked },
                  { label: 'Extreme Difficulty', req: EXTREME_UNLOCK_LEVEL, ok: playerLevel.isExtremeUnlocked },
                  { label: 'Pursuit Mode', req: PURSUIT_UNLOCK_LEVEL, ok: playerLevel.isPursuitUnlocked },
                ].map((u) => (
                  <div
                    key={u.label}
                    className={`p-2 rounded border flex flex-col gap-0.5 ${
                      u.ok ? 'bg-emerald-950/35 border-emerald-500/40 text-emerald-300' : 'bg-white/5 border-white/10 text-slate-300'
                    }`}
                  >
                    <span className="font-display font-bold uppercase text-[11px] leading-tight">{u.label}</span>
                    <span className="font-mono-hud text-[10px] opacity-85">
                      {u.ok ? 'Unlocked' : `Lv. ${u.req}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal (opened from Homepage SETTINGS button) */}
      {telemetry.phase === 'menu' && showSettingsModal && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#080B10]/76 p-4"
          onClick={() => setShowSettingsModal(false)}
        >
          <div
            className="game-panel vdp-panel vdp-hud-accent-gold vdp-enter w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-white/10">
              <h2 className="font-display italic font-black uppercase text-2xl text-white tracking-wide leading-none">
                Game <span className="text-[#FFBE0B]">Settings</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowSettingsModal(false)}
                className="vdp-btn-secondary w-9 h-9 flex items-center justify-center"
                aria-label="Close Settings"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between gap-3">
                <span className="font-display font-bold uppercase tracking-wider text-slate-200">Audio</span>
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="vdp-btn-secondary px-3 py-1.5 flex items-center gap-1.5"
                >
                  {telemetry.audioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-[#FFBE0B]" />}
                  <span>{telemetry.audioMuted ? 'Muted' : 'Enabled'}</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="font-display font-bold uppercase tracking-wider text-slate-200">Environment</span>
                <button
                  type="button"
                  onClick={() => onSetTimeOfDay(telemetry.timeOfDay === 'day' ? 'night' : 'day')}
                  className="vdp-btn-secondary px-3 py-1.5 flex items-center gap-1.5"
                >
                  {telemetry.timeOfDay === 'night' ? (
                    <Moon className="w-3.5 h-3.5 text-[#00B8D9]" />
                  ) : (
                    <Sun className="w-3.5 h-3.5 text-[#FFBE0B]" />
                  )}
                  <span>{telemetry.timeOfDay === 'night' ? t.night : t.day}</span>
                </button>
              </div>

              {onSetGraphicsQuality && (
                <div>
                  <span className="font-display font-bold uppercase tracking-wider text-slate-200 block mb-1.5">
                    Graphics Quality
                  </span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onSetGraphicsQuality(preset)}
                        className={`vdp-mode-btn py-1.5 text-[11px] ${
                          (saveData.graphicsQuality || 'high') === preset ? 'is-active' : ''
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <span className="font-display font-bold uppercase tracking-wider text-slate-200 block mb-1.5">
                  Language
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {LANGUAGE_LABELS.map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => onSetLanguage(l.code)}
                      className={`px-2.5 py-1.5 rounded-[4px] border text-[11px] font-bold cursor-pointer transition-colors ${
                        (saveData.language || 'en') === l.code
                          ? 'bg-[#FFBE0B] text-[#080B10] border-[#FFBE0B]'
                          : 'bg-[#171D25] text-slate-200 border-white/15 hover:border-white/40'
                      }`}
                    >
                      {l.flag} {l.label}
                    </button>
                  ))}
                </div>
              </div>

              {onSetSteeringSensitivity && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-display font-bold uppercase tracking-wider text-slate-200">
                      Steering Sensitivity
                    </span>
                    <span className="font-mono-hud text-[#FFBE0B]">
                      {(saveData.steeringSensitivity ?? 1.0).toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.5}
                    step={0.05}
                    value={saveData.steeringSensitivity ?? 1.0}
                    onChange={(e) => onSetSteeringSensitivity(Number(e.target.value))}
                    className="w-full accent-[#FFBE0B] cursor-pointer"
                  />
                </div>
              )}

              {onSetReducedShake && (
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <span className="font-display font-bold uppercase tracking-wider text-slate-200">
                    Reduced Camera Shake
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(saveData.reducedShake)}
                    onChange={(e) => onSetReducedShake(e.target.checked)}
                    className="accent-[#FFBE0B] w-4 h-4 cursor-pointer"
                  />
                </label>
              )}

              {touchControlsEnabled && (
                <div className="flex items-center justify-between gap-3">
                  <span className="font-display font-bold uppercase tracking-wider text-slate-200">
                    Touch Controls
                  </span>
                  <button
                    type="button"
                    onClick={onToggleTouchMode}
                    className="vdp-btn-secondary px-3 py-1.5 text-[11px]"
                  >
                    {oneHanded ? 'One thumb' : 'Separate buttons'}
                  </button>
                </div>
              )}

              <details className="text-[11px] text-[#A2ACBA] border-t border-white/10 pt-3">
                <summary className="cursor-pointer font-display uppercase tracking-wider hover:text-white">
                  Credits &amp; Licences
                </summary>
                <p className="mt-2">Cipher by Kevin MacLeod (incompetech.com), CC BY 4.0.</p>
                <p>Driver character: Quaternius Universal Base Characters (CC0).</p>
                <p>Uses Playgama Bridge 2.5.2 under LGPL-3.0-or-later.</p>
              </details>
            </div>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {telemetry.phase === 'paused' && (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center overflow-y-auto bg-[#080B10]/72 p-3">
          <div className="game-panel vdp-panel vdp-hud-accent-gold vdp-enter max-h-full overflow-y-auto max-w-sm w-full p-6 text-center">
            <h2 className="font-display text-3xl font-extrabold uppercase tracking-wider text-[#F0F2F5] mb-1">
              Race Paused
            </h2>
            <p className="text-xs font-mono-hud text-[#A2ACBA] mb-5">
              {telemetry.levelName} · Lap {telemetry.lap} / {telemetry.totalLaps}
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="vdp-btn-primary w-full py-3 px-4 text-base"
              >
                Resume Race
              </button>
              <button
                type="button"
                onClick={onStartRace}
                className="vdp-btn-secondary w-full py-2.5 px-4 text-sm font-display uppercase tracking-wider flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4 text-[#FFBE0B]" />
                <span>Restart Race</span>
              </button>
              {telemetry.damageStage > 0 && (
                <button
                  type="button"
                  onClick={() => onRepairVehicle?.()}
                  className="vdp-btn-secondary w-full py-2.5 px-4 border-emerald-500/45 text-emerald-400 text-sm font-display uppercase tracking-wider flex items-center justify-center gap-2"
                >
                  <Wrench className="w-4 h-4" />
                  <span>Repair Vehicle ({telemetry.damageStage}/{maxDamageStage} DMG)</span>
                </button>
              )}
              <button
                type="button"
                onClick={onReturnToMenu}
                className="vdp-btn-secondary w-full py-2.5 px-4 text-sm font-display uppercase tracking-wider flex items-center justify-center gap-2"
              >
                <MapPin className="w-4 h-4 text-[#A2ACBA]" />
                <span>Level Select</span>
              </button>
              {onSetGraphicsQuality && (
                <div className="mt-2 pt-3 border-t border-white/10">
                  <div className="flex items-center justify-between text-[10px] font-display font-bold uppercase tracking-widest text-[#A2ACBA] mb-2">
                    <span>Graphics Quality</span>
                    {telemetry.autoScaledQuality && (
                      <span className="text-[#FFBE0B] normal-case tracking-normal">Auto-tuned</span>
                    )}
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(['low', 'medium', 'high', 'ultra'] as GraphicsQuality[]).map((q) => {
                      const active = (telemetry.graphicsQuality ?? 'high') === q;
                      return (
                        <button
                          key={q}
                          type="button"
                          onClick={() => onSetGraphicsQuality(q)}
                          className={`vdp-mode-btn py-1.5 text-[10px] ${active ? 'is-active' : ''}`}
                        >
                          {q === 'medium' ? 'Med' : q}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Controls & Accessibility Settings */}
              <div className="mt-1 pt-3 border-t border-white/10 text-left space-y-2.5">
                {touchControlsEnabled && onSetControlLayout && (
                  <div>
                    <div className="text-[10px] font-display font-bold uppercase tracking-widest text-[#A2ACBA] mb-1.5">
                      Touch Mode
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onSetControlLayout('casual')}
                        className={`vdp-mode-btn py-1.5 text-[10px] ${saveData.controlLayout !== 'advanced' ? 'is-active' : ''}`}
                      >
                        Casual (Auto-Gas)
                      </button>
                      <button
                        type="button"
                        onClick={() => onSetControlLayout('advanced')}
                        className={`vdp-mode-btn py-1.5 text-[10px] ${saveData.controlLayout === 'advanced' ? 'is-active' : ''}`}
                      >
                        Advanced (Manual)
                      </button>
                    </div>
                  </div>
                )}

                {onSetSteeringSensitivity && (
                  <div>
                    <div className="flex items-center justify-between text-[10px] font-display font-bold uppercase tracking-widest text-[#A2ACBA] mb-1">
                      <span>Steering Sensitivity</span>
                      <span className="font-mono-hud text-[#F0F2F5]">
                        {(saveData.steeringSensitivity ?? 1.0).toFixed(2)}×
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.6}
                      max={1.5}
                      step={0.05}
                      value={saveData.steeringSensitivity ?? 1.0}
                      onChange={(e) => onSetSteeringSensitivity(Number(e.target.value))}
                      className="w-full accent-[#FFBE0B] cursor-pointer"
                    />
                  </div>
                )}

                {onSetReducedShake && (
                  <label className="flex items-center justify-between text-xs text-[#A2ACBA] cursor-pointer">
                    <span>Reduced Camera Shake</span>
                    <input
                      type="checkbox"
                      checked={Boolean(saveData.reducedShake)}
                      onChange={(e) => onSetReducedShake(e.target.checked)}
                      className="accent-[#FFBE0B] w-4 h-4 cursor-pointer"
                    />
                  </label>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Post-Race / Post-Run Celebratory Finish Experience */}
      {telemetry.phase === 'finished' && (() => {
        const isVictory =
          telemetry.isArena ||
          telemetry.gameMode === 'adventure' ||
          telemetry.gameMode === 'trick' ||
          telemetry.gameMode === 'traffic' ||
          telemetry.gameMode === 'free_drive' ||
          telemetry.gameMode === 'time_trial' ||
          (telemetry.gameMode === 'drift'
            ? lastEarnedMedal === 'gold' || lastRaceScore >= 1500
            : telemetry.position === 1);
        const isPodium = isVictory || telemetry.position <= 3 || lastEarnedMedal === 'silver';
        const confettiColors = isVictory
          ? ['#FFBE0B', '#FFD147', '#00B8D9', '#F0F2F5', '#22C55E', '#FFBE0B']
          : ['#00B8D9', '#F0F2F5', '#FFBE0B', '#22C55E', '#EF4444'];
        const confettiSpecs = Array.from({ length: 24 }, (_, idx) => {
          const left = ((idx * 19 + 5) % 94) + 3;
          const color = confettiColors[idx % confettiColors.length];
          const delay = ((idx % 8) * 0.11).toFixed(2);
          const dur = (2.8 + (idx % 5) * 0.35).toFixed(2);
          const drift = `${idx % 2 === 0 ? '' : '-'}${18 + (idx % 4) * 14}px`;
          const spin = `${idx % 2 === 0 ? '' : '-'}${420 + (idx % 3) * 180}deg`;
          return { left, color, delay, dur, drift, spin };
        });
        const badgeLabel = isVictory ? 'VICTORY' : isPodium ? 'PODIUM FINISH' : 'CHECKERED FLAG';

        return (
          <div className={`pointer-events-none fixed inset-0 z-20 flex items-center justify-center overflow-y-auto p-3 transition-colors duration-300 ${hideResultsCard ? 'bg-transparent' : 'bg-[#080B10]/45'}`}>
            {/* Lightweight CSS confetti rain flanking the live 3D car orbit & fireworks */}
            <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
              {confettiSpecs.map((c, idx) => (
                <span
                  key={idx}
                  className="vdp-confetti-piece"
                  style={{
                    left: `${c.left}%`,
                    backgroundColor: c.color,
                    ['--fall-delay' as string]: `${c.delay}s`,
                    ['--fall-dur' as string]: `${c.dur}s`,
                    ['--drift-x' as string]: c.drift,
                    ['--spin-deg' as string]: c.spin,
                  }}
                />
              ))}
            </div>

            {/* Brief celebratory top flash banner */}
            <div className="pointer-events-none fixed top-4 left-1/2 -translate-x-1/2 z-30">
              <div className={`vdp-finish-banner px-4 py-1.5 rounded-[4px] border flex items-center gap-2 font-display text-xs font-extrabold uppercase tracking-[0.2em] ${
                isVictory
                  ? 'bg-[#0F141B]/95 border-[#FFBE0B] text-[#FFBE0B]'
                  : isPodium
                    ? 'bg-[#0F141B]/95 border-[#00B8D9] text-[#00B8D9]'
                    : 'bg-[#0F141B]/95 border-white/25 text-[#F0F2F5]'
              }`}>
                {isVictory ? <Trophy className="w-3.5 h-3.5" /> : <Flag className="w-3.5 h-3.5" />}
                <span>{badgeLabel}</span>
              </div>
            </div>

            {/* Toggle button so players can admire their celebrating car & fireworks */}
            <button
              type="button"
              onClick={() => setHideResultsCard((prev) => !prev)}
              className="pointer-events-auto fixed top-3 right-3 z-30 vdp-btn-secondary px-3 py-1.5 text-[11px] font-display uppercase tracking-wider flex items-center gap-1.5"
            >
              {hideResultsCard ? <Trophy className="w-3.5 h-3.5 text-[#FFBE0B]" /> : <Camera className="w-3.5 h-3.5 text-[#00B8D9]" />}
              <span>{hideResultsCard ? 'Show Results' : 'View Car'}</span>
            </button>

            {!hideResultsCard && (
              <div className="pointer-events-auto game-panel vdp-panel vdp-finish-card max-h-full overflow-y-auto max-w-md w-full overflow-hidden">
                <div className="vdp-finish-checkers" aria-hidden="true" />
                <div className="p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`vdp-trophy-pop w-11 h-11 shrink-0 rounded-[5px] border flex items-center justify-center ${
                          isVictory
                            ? 'bg-[#FFBE0B]/15 border-[#FFBE0B]/70 text-[#FFBE0B]'
                            : isPodium
                              ? 'bg-[#00B8D9]/15 border-[#00B8D9]/60 text-[#00B8D9]'
                              : 'bg-white/5 border-white/20 text-[#F0F2F5]'
                        }`}
                      >
                        {isVictory ? (
                          <Trophy className="w-6 h-6" />
                        ) : isPodium ? (
                          <Sparkles className="w-6 h-6" />
                        ) : (
                          <Flag className="w-5 h-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[#FFBE0B] text-[10px] font-display font-bold uppercase tracking-[0.16em]">
                          <span>{badgeLabel}</span>
                          <span className="text-[#768294]">·</span>
                          <span className="text-[#A2ACBA] truncate">{telemetry.isArena ? 'Stunt Arena' : telemetry.levelName}</span>
                        </div>
                        <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-[#F0F2F5] leading-tight">
                          {telemetry.isArena
                            ? 'Stunt Run Complete'
                            : telemetry.gameMode === 'drift'
                              ? 'Drift Event Complete'
                              : telemetry.gameMode === 'adventure'
                                ? 'Horizon Run Complete'
                                : telemetry.gameMode === 'traffic'
                                  ? 'Traffic Run Complete'
                                  : telemetry.gameMode === 'trick'
                                    ? 'Drift Challenge Done'
                                    : `Finished ${telemetry.position}${ordinal(telemetry.position)} Place`}
                        </h2>
                      </div>
                    </div>
                    {leaderboardStatus === 'submitted' && (
                      <span className="shrink-0 text-[10px] font-display font-bold uppercase tracking-wider text-emerald-400">
                        Leaderboard Updated
                      </span>
                    )}
                  </div>
                  {(newBestBadge || (lastEarnedMedal && lastEarnedMedal !== 'none')) && (
                    <div className="flex flex-wrap items-center gap-2 mb-2 text-[11px] font-display font-bold uppercase tracking-wider">
                      {newBestBadge && <span className="text-[#FFBE0B]">{newBestBadge}</span>}
                      {newBestBadge && lastEarnedMedal && lastEarnedMedal !== 'none' && (
                        <span className="text-[#768294]">·</span>
                      )}
                      {lastEarnedMedal && lastEarnedMedal !== 'none' && (
                        <span className={lastEarnedMedal === 'gold' ? 'text-[#FFBE0B]' : lastEarnedMedal === 'silver' ? 'text-[#F0F2F5]' : 'text-orange-400'}>
                          {lastEarnedMedal} Medal
                        </span>
                      )}
                    </div>
                  )}
                  <p className="text-xs text-[#A2ACBA] font-mono-hud mb-3">
                    Time {formatMs(telemetry.totalTimeMs)}
                    {(telemetry.distanceM ?? 0) > 0 ? ` · ${(telemetry.distanceM ?? 0).toLocaleString()}m` : ''}
                    {telemetry.bestLapMs && !telemetry.isArena ? ` · Best ${formatMs(telemetry.bestLapMs)}` : ''}
                  </p>

            {/* Next Car Unlock Progress Bar */}
            {(() => {
              const nextLocked = CAR_ROSTER.find((c) => !(saveData.unlockedCars || ['veloce_s7']).includes(c.id));
              if (!nextLocked) return null;
              const pct = Math.min(1, saveData.coins / Math.max(1, nextLocked.cost));
              return (
                <div className="vdp-surface mb-3 px-3 py-2">
                  <div className="flex items-center justify-between text-[10px] mb-1.5">
                    <span className="font-display font-bold uppercase tracking-wider text-[#F0F2F5]">Next: {nextLocked.name}</span>
                    <span className="font-mono-hud text-[#FFBE0B]">
                      {saveData.coins.toLocaleString()} / {nextLocked.cost.toLocaleString()} CR
                    </span>
                  </div>
                  <div className="vdp-meter-track">
                    <div
                      className="vdp-meter-fill bg-[#FFBE0B]"
                      style={{ transform: `scaleX(${pct})` }}
                    />
                  </div>
                </div>
              );
            })()}

            {/* Race / Stunt Rewards Summary */}
            <div className="grid grid-cols-2 gap-2 mb-3">
              <div className="vdp-surface px-3.5 py-2 flex items-center justify-between">
                <span className="text-[11px] font-display uppercase tracking-wider text-[#A2ACBA]">{t.credits}</span>
                <span className="font-mono-hud text-sm font-bold text-[#FFBE0B] flex items-center gap-1">
                  <Coins className="w-3.5 h-3.5 text-[#FFBE0B]" />
                  +{rewardAdClaimed ? lastRaceCoins * 2 : lastRaceCoins}
                </span>
              </div>
              <div className="vdp-surface px-3.5 py-2 flex items-center justify-between">
                <span className="text-[11px] font-display uppercase tracking-wider text-[#A2ACBA]">{t.totalScore}</span>
                <span className="font-mono-hud text-sm font-bold text-[#F0F2F5]">
                  {lastRaceScore.toLocaleString()}
                </span>
              </div>
              <div className="vdp-surface px-3.5 py-2 flex items-center justify-between">
                <span className="text-[11px] font-display uppercase tracking-wider text-[#A2ACBA]">{t.bestCombo}</span>
                <span className="font-mono-hud text-sm font-bold text-[#FFBE0B]">
                  x{Math.max(1, telemetry.bestDriftCombo)}
                </span>
              </div>
              <div className="vdp-surface px-3.5 py-2 flex items-center justify-between">
                <span className="text-[11px] font-display uppercase tracking-wider text-[#A2ACBA]">{t.airStunts}</span>
                <span className="font-mono-hud text-sm font-bold text-[#00B8D9]">
                  {telemetry.airScore.toLocaleString()}
                </span>
              </div>
              {telemetry.nearMissCount > 0 && (
                <div className="vdp-surface px-3.5 py-2 flex items-center justify-between">
                  <span className="text-[11px] font-display uppercase tracking-wider text-[#A2ACBA]">{t.nearMisses}</span>
                  <span className="font-mono-hud text-sm font-bold text-emerald-400">
                    {telemetry.nearMissCount} (+{telemetry.nearMissScore})
                  </span>
                </div>
              )}
              {telemetry.isArena && (
                <div className="vdp-surface px-3.5 py-2 flex items-center justify-between">
                  <span className="text-[11px] font-display uppercase tracking-wider text-[#A2ACBA]">Stars</span>
                  <span className="font-mono-hud text-sm font-bold text-[#FFBE0B]">
                    {telemetry.starsCollected}/{telemetry.totalStars}
                  </span>
                </div>
              )}
            </div>

            {!telemetry.isArena && (
              <div className="space-y-1 mb-4">
                {telemetry.standings.map((s) => (
                  <div
                    key={s.id}
                    className={`flex items-center justify-between px-3 py-1.5 rounded-[3px] border text-xs ${
                      s.isPlayer
                        ? 'bg-[#202834] border-[#FFBE0B]/70 text-[#F0F2F5] font-bold'
                        : 'bg-[#171D25] border-white/8 text-[#A2ACBA]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-hud w-5 text-[#768294]">#{s.rank}</span>
                      <span
                        className="w-2.5 h-2.5 rounded-[2px] border border-white/30 shrink-0"
                        style={{ backgroundColor: s.colorHex }}
                      />
                      <span>{s.name}</span>
                    </div>
                    <span className="font-mono-hud text-[11px] text-[#A2ACBA]">
                      {s.finishTimeMs ? formatMs(s.finishTimeMs) : `Lap ${s.lap}`}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-2">
              {rewardedAdsSupported && lastRaceCoins > 0 && (
                <button
                  type="button"
                  disabled={rewardAdClaimed || rewardAdLoading}
                  onClick={onWatchRewardedAd}
                  className={`w-full py-2.5 px-4 rounded-[4px] border font-display font-bold uppercase tracking-wider text-xs transition-colors flex items-center justify-center gap-2 ${
                    rewardAdClaimed
                      ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-400 cursor-default'
                      : rewardAdLoading
                        ? 'bg-[#222A35] border-white/10 text-[#A2ACBA] cursor-wait'
                        : 'vdp-btn-secondary text-[#FFBE0B] border-[#FFBE0B]/45'
                  }`}
                >
                  <Tv className="w-4 h-4" />
                  <span>
                    {rewardAdClaimed
                      ? `2x Credits Claimed (+${lastRaceCoins})`
                      : rewardAdLoading
                        ? 'Loading Ad...'
                        : `Watch Ad · Double Credits (+${lastRaceCoins})`}
                  </span>
                </button>
              )}

              {telemetry.damageStage > 0 && (
                <button
                  type="button"
                  onClick={() => onRepairVehicle?.()}
                  className="vdp-btn-secondary w-full py-2.5 px-4 border-emerald-500/45 text-emerald-400 text-xs font-display uppercase tracking-wider flex items-center justify-center gap-2"
                >
                  <Wrench className="w-4 h-4" />
                  <span>Repair Vehicle</span>
                </button>
              )}

              {compatibleTracks.length > 1 && (
                <button
                  type="button"
                  onClick={onNextLevel}
                  className="vdp-btn-primary w-full py-3 px-5 text-lg flex items-center justify-center gap-2"
                >
                  <span>Next Track</span>
                  <ArrowRight className="w-5 h-5" />
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onStartRace}
                  className={`py-2.5 px-4 text-sm flex items-center justify-center gap-2 ${
                    compatibleTracks.length <= 1 ? 'vdp-btn-primary' : 'vdp-btn-secondary font-display uppercase tracking-wider'
                  }`}
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Play Again</span>
                </button>

                <button
                  type="button"
                  onClick={onReturnToMenu}
                  className="vdp-btn-secondary py-2.5 px-4 text-sm font-display uppercase tracking-wider flex items-center justify-center gap-2"
                >
                  <MapPin className="w-4 h-4" />
                  <span>Tracks & Garage</span>
                </button>
              </div>
              </div>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Bottom Controls & Motorsport Telemetry Row */}
      {isPlaying && (
        <div className="race-controls fixed bottom-[12px] left-[12px] right-[12px] z-60 grid items-end gap-2">
          {(showDrivingTip || (telemetry.phase === 'racing' && ftueHintFlags && !ftueHintFlags.drifted)) && (
            <div className="pointer-events-none absolute bottom-full left-1/2 mb-3 w-max max-w-full -translate-x-1/2 vdp-hud-panel px-3 py-1.5 text-center text-[11px] font-medium text-[#F0F2F5]">
              {showDrivingTip
                ? oneHanded
                  ? 'Hold to drive · Slide left/right to steer, down to drift, up to boost'
                  : isCasualAutoAccel
                    ? 'Auto-Gas Active · Tap Left/Right to steer · Hold Nitro for boost'
                    : touchControlsEnabled
                      ? 'Hold Accelerate · Steer and brake to drift · Reset / Slow-Mo above'
                      : 'WASD / Arrows to drive · Shift / Space Nitro · R Reset · C Camera'
                : !ftueHintFlags?.drifted
                  ? touchControlsEnabled
                    ? 'Hold Steer + Brake in turns to Drift & charge Nitro'
                    : 'Hold Turn + S/Down to Drift & charge Nitro'
                  : !ftueHintFlags?.boosted
                    ? touchControlsEnabled
                      ? 'Tap Nitro when charged for top speed'
                      : 'Press Space / Shift for Nitro boost'
                    : null}
            </div>
          )}
          {oneHanded && (
            <button type="button" aria-label="One-thumb driving pad"
              className="thumb-pad pointer-events-auto touch-none vdp-hud-panel border-[#00B8D9]/55 px-3 text-sm font-display font-bold uppercase tracking-wider text-[#F0F2F5]"
              onPointerDown={(event) => {
                if (thumbPointer.current !== null) return;
                thumbPointer.current = event.pointerId;
                event.currentTarget.setPointerCapture(event.pointerId);
                applyThumb(event);
              }}
              onPointerMove={applyThumb} onPointerUp={releaseThumb}
              onPointerCancel={releaseThumb} onLostPointerCapture={releaseThumb}>
              <span className="block text-[11px] text-[#00B8D9]">Nitro ↑</span>
              <span className="my-2 block">‹ Steer ›</span>
              <span className="block text-[11px] text-red-400">Brake ↓</span>
            </button>
          )}
          {/* Bottom-Left: Touch Steering Pads + Brake Pedal */}
          {touchControlsEnabled && !oneHanded && (
          <div className="steering-pedals pointer-events-auto flex items-end gap-[9px] sm:gap-[15px] mb-6 sm:mb-7 ml-[10px]">
            <button
              type="button"
              {...holdHandlers('steerLeft')}
              className={`touch-none h-14 w-14 rounded-[4px] border flex items-center justify-center transition-colors cursor-pointer ${
                inputState.steerLeft
                  ? 'bg-[#FFBE0B] border-[#FFBE0B] text-[#080B10]'
                  : 'vdp-hud-panel text-[#F0F2F5]'
              }`}
              aria-label="Steer Left"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>

            <button
              type="button"
              {...holdHandlers('steerRight')}
              className={`touch-none h-14 w-14 rounded-[4px] border flex items-center justify-center transition-colors cursor-pointer ${
                inputState.steerRight
                  ? 'bg-[#FFBE0B] border-[#FFBE0B] text-[#080B10]'
                  : 'vdp-hud-panel text-[#F0F2F5]'
              }`}
              aria-label="Steer Right"
            >
              <ChevronRight className="w-6 h-6" />
            </button>

            <button
              type="button"
              {...holdHandlers('brake')}
              className={`touch-none h-14 px-5 rounded-[4px] border font-display font-bold uppercase tracking-wider text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                inputState.brake
                  ? 'bg-red-600 border-red-400 text-[#F0F2F5]'
                  : 'vdp-hud-panel border-red-500/45 text-red-400'
              }`}
            >
              Brake
            </button>
          </div>
          )}

          {/* Bottom-Right: Compact Motorsport Instrumentation (Speed / Gear / RPM / Nitro) */}
          <div className={`race-speed pointer-events-auto flex min-w-0 flex-col items-end gap-2 ${touchControlsEnabled && !oneHanded ? 'mb-6 sm:mb-7' : ''}`}>
            <div
              className={`vdp-hud-panel px-3.5 py-2.5 w-full min-w-0 sm:w-[224px] transition-colors ${
                telemetry.isBoosting ? 'border-[#00B8D9]/70 vdp-hud-accent-cyan' : 'vdp-hud-accent-gold'
              }`}
            >
              <div className="flex items-end justify-between gap-3">
                <div className="flex items-baseline gap-1.5">
                  <span className="font-display text-4xl sm:text-[46px] font-extrabold tracking-tight text-[#F0F2F5] leading-none font-mono-hud">
                    {String(telemetry.speedKmh).padStart(3, '0')}
                  </span>
                  <span className="text-[10px] font-display font-bold uppercase tracking-widest text-[#A2ACBA]">KM/H</span>
                </div>
                <div className="flex flex-col items-end leading-none pb-0.5 border-l border-white/12 pl-3">
                  <span className="text-[9px] font-display font-bold tracking-widest text-[#768294] uppercase">Gear</span>
                  <span className="font-display text-2xl font-extrabold text-[#FFBE0B] font-mono-hud">
                    {telemetry.gear}
                  </span>
                </div>
              </div>

              {/* RPM Tachometer Strip */}
              <div className="mt-2 h-[4px] w-full bg-white/10 overflow-hidden">
                <div
                  className={`h-full transition-transform duration-75 origin-left ${
                    telemetry.rpmRatio > 0.86 ? 'bg-red-500' : telemetry.rpmRatio > 0.65 ? 'bg-[#FFBE0B]' : 'bg-[#F0F2F5]'
                  }`}
                  style={{ transform: `scaleX(${Math.max(0.05, telemetry.rpmRatio)})` }}
                />
              </div>

              {/* Telemetry Cyan Nitro Gauge */}
              <div className="mt-2 flex items-center gap-2">
                <span className="text-[9px] font-display font-bold tracking-widest uppercase text-[#00B8D9]">N2O</span>
                <div className="flex-1 vdp-meter-track">
                  <div
                    className={`vdp-meter-fill ${telemetry.isBoosting ? 'bg-[#F0F2F5]' : 'bg-[#00B8D9]'}`}
                    style={{ transform: `scaleX(${Math.max(0, telemetry.nitro / 100)})` }}
                  />
                </div>
                <span className="text-[10px] font-mono-hud font-bold text-[#F0F2F5] w-8 text-right">
                  {Math.round(telemetry.nitro)}%
                </span>
              </div>
            </div>

            {touchControlsEnabled && !oneHanded && (
            <div className="drive-pedals flex items-center gap-1 sm:gap-2.5">
              <button
                type="button"
                {...holdHandlers('nitro')}
                className={`touch-none h-14 px-4 rounded-[4px] border font-display font-bold uppercase tracking-wider text-sm flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  telemetry.isBoosting || inputState.nitro
                    ? 'bg-[#00B8D9] border-[#00B8D9] text-[#080B10]'
                    : 'vdp-hud-panel border-[#00B8D9]/50 text-[#00B8D9]'
                }`}
              >
                <Zap className="w-4 h-4" />
                <span>Nitro</span>
              </button>

              {!isCasualAutoAccel && (
                <button
                  type="button"
                  {...holdHandlers('accelerate')}
                  className={`touch-none h-14 px-5 rounded-[4px] border font-display font-bold uppercase tracking-wider text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    inputState.accelerate
                      ? 'bg-[#FFBE0B] border-[#FFBE0B] text-[#080B10]'
                      : 'vdp-hud-panel border-[#FFBE0B]/50 text-[#FFBE0B]'
                  }`}
                >
                  Accelerate
                </button>
              )}
              {isCasualAutoAccel && (
                <span className="vdp-hud-panel h-14 px-3.5 text-[#A2ACBA] font-display uppercase tracking-wider text-[11px] font-bold flex items-center justify-center whitespace-nowrap">
                  Auto-Gas
                </span>
              )}
            </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
