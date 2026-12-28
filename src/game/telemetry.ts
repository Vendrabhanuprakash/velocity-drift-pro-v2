import { version } from '../../package.json';
import type { GameMode, GraphicsQuality } from '../types/racing';

export type TelemetryEventName =
  | 'game_launch'
  | 'sdk_initialized'
  | 'game_ready'
  | 'first_input'
  | 'first_drive'
  | 'first_drift'
  | 'first_near_miss'
  | 'first_nitro'
  | 'first_reward'
  | 'mode_selected'
  | 'race_started'
  | 'race_completed'
  | 'race_finished'
  | 'race_abandoned'
  | 'mission_completed'
  | 'daily_objective_claimed'
  | 'vehicle_upgraded'
  | 'ad_requested'
  | 'ad_shown'
  | 'ad_failed'
  | 'ad_completed'
  | 'rewarded_ad_clicked'
  | 'rewarded_ad_completed'
  | 'reward_granted'
  | 'graphics_quality_changed'
  | 'session_duration';

export interface TelemetryContext {
  device_category: 'mobile' | 'tablet' | 'desktop';
  graphics_preset: GraphicsQuality;
  viewport: string;
  game_mode?: GameMode;
  load_ms?: number;
  build_version: string;
}

type TelemetryPayload = Record<string, string | number | boolean>;

let launchTimestampMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
let currentGraphicsPreset: GraphicsQuality = 'high';
let currentGameMode: GameMode | undefined;
let measuredLoadMs: number | undefined;
const onceEvents = new Set<TelemetryEventName>();

export function markLaunchStart(): void {
  launchTimestampMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export function getElapsedSinceLaunchMs(): number {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return Math.max(0, Math.round(now - launchTimestampMs));
}

export function markGameReadyLoadMs(): number {
  if (measuredLoadMs === undefined) {
    measuredLoadMs = getElapsedSinceLaunchMs();
  }
  return measuredLoadMs;
}

export function setTelemetryContext(partial: {
  graphicsPreset?: GraphicsQuality;
  gameMode?: GameMode;
}): void {
  if (partial.graphicsPreset) currentGraphicsPreset = partial.graphicsPreset;
  if (partial.gameMode) currentGameMode = partial.gameMode;
}

function detectDeviceCategory(): 'mobile' | 'tablet' | 'desktop' {
  try {
    const b = (globalThis as unknown as { bridge?: { device?: { type?: string } } }).bridge;
    if (b?.device?.type === 'mobile' || b?.device?.type === 'tablet' || b?.device?.type === 'desktop') {
      return b.device.type;
    }
  } catch {
    // Ignore host inspection failures.
  }
  if (typeof window !== 'undefined') {
    const minDim = Math.min(window.innerWidth || 1024, window.innerHeight || 768);
    const hasTouch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
    if (hasTouch && minDim <= 640) return 'mobile';
    if (hasTouch && minDim <= 1024) return 'tablet';
  }
  return 'desktop';
}

function getViewportBucket(): string {
  if (typeof window === 'undefined') return 'unknown';
  const w = Math.max(1, Math.round(window.innerWidth || 0));
  const h = Math.max(1, Math.round(window.innerHeight || 0));
  return `${w}x${h}`;
}

export function buildTelemetryContext(): TelemetryContext {
  const ctx: TelemetryContext = {
    device_category: detectDeviceCategory(),
    graphics_preset: currentGraphicsPreset,
    viewport: getViewportBucket(),
    build_version: version,
  };
  if (currentGameMode) ctx.game_mode = currentGameMode;
  if (measuredLoadMs !== undefined) ctx.load_ms = measuredLoadMs;
  return ctx;
}

export function emitTelemetry(
  eventName: TelemetryEventName,
  payload?: TelemetryPayload
): void {
  try {
    const bridgeGlobal = (globalThis as unknown as {
      bridge?: {
        analytics?: { send?: (name: string, data?: Record<string, unknown>) => void };
      };
    }).bridge;
    const send = bridgeGlobal?.analytics?.send;
    if (typeof send !== 'function') return;

    const merged: Record<string, unknown> = {
      ...buildTelemetryContext(),
      ...(payload ?? {}),
      game_version: version,
    };
    send(eventName, merged);
  } catch {
    // Telemetry must never interrupt gameplay.
  }
}

export function emitTelemetryOnce(
  eventName: TelemetryEventName,
  payload?: TelemetryPayload
): boolean {
  if (onceEvents.has(eventName)) return false;
  onceEvents.add(eventName);
  emitTelemetry(eventName, payload);
  return true;
}

export function resetTelemetrySession(): void {
  onceEvents.clear();
}
