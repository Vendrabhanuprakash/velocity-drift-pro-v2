export type FoundryStuntKind =
  | 'drift'
  | 'air'
  | 'ring'
  | 'nearMiss'
  | 'landing'
  | 'breakable';

export interface FoundryStuntEvent {
  kind: FoundryStuntKind;
  points: number;
  label: string;
  multiplier: number;
  chain: number;
}

export const FOUNDRY_COMBO_DURATION = 4.0;
export const FOUNDRY_MAX_MULTIPLIER = 5.0;

/**
 * Pure combo scoring tracker adapted from Skyline Foundry.
 * Total score intentionally survives sector resets.
 */
export class FoundryCombo {
  public score = 0;
  public chain = 0;
  public timer = 0;
  public drift = 0;
  public air = 0;
  public rings = 0;
  public near = 0;
  public landings = 0;
  public breakables = 0;
  public last = 'READY';
  public cooldown = 0;
  public onEvent?: (event: FoundryStuntEvent) => void;

  public get multiplier(): number {
    return Math.min(FOUNDRY_MAX_MULTIPLIER, 1 + Math.floor(this.chain / 3) * 0.5);
  }

  public add(kind: FoundryStuntKind, basePoints: number, label: string): number {
    this.chain++;
    this.timer = FOUNDRY_COMBO_DURATION;
    const mult = this.multiplier;
    const points = Math.round(basePoints * mult);
    this.score += points;
    this.last = `${label} +${points}`;
    this.cooldown = 2.5;

    if (kind === 'ring') this.rings++;
    else if (kind === 'nearMiss') this.near++;
    else if (kind === 'landing') this.landings++;
    else if (kind === 'breakable') this.breakables++;

    this.onEvent?.({
      kind,
      points,
      label,
      multiplier: mult,
      chain: this.chain,
    });
    return points;
  }

  public update(dt: number): void {
    this.timer = Math.max(0, this.timer - dt);
    if (this.timer === 0) {
      this.chain = 0;
    }
    this.cooldown = Math.max(0, this.cooldown - dt);
  }

  /**
   * Resets active combo chain and timers while preserving total score.
   */
  public resetRun(): void {
    this.chain = 0;
    this.timer = 0;
    this.drift = 0;
    this.air = 0;
    this.last = 'SECTOR RESET';
    this.cooldown = 2.0;
  }

  /**
   * Full session reset for a brand new stunt run.
   */
  public resetAll(): void {
    this.score = 0;
    this.chain = 0;
    this.timer = 0;
    this.drift = 0;
    this.air = 0;
    this.rings = 0;
    this.near = 0;
    this.landings = 0;
    this.breakables = 0;
    this.last = 'READY';
    this.cooldown = 0;
  }
}
