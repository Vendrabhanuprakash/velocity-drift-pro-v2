import type { DriftMedal } from '../types/racing';

export interface DriftScoringInput {
  dt: number;
  speedKmh: number;
  slipAngleRad: number;
  signedDirection: number; // -1 left, +1 right, 0 straight
  isAirborne: boolean;
  isOffTrack: boolean;
  wallContact: boolean;
  collisionRecent: boolean;
  inValidZone: boolean;
  nearClippingPoint: boolean;
  reverseDriving: boolean;
}

export interface DriftStepResult {
  pointsAdded: number;
  event:
    | 'transition'
    | 'clip'
    | 'bank'
    | 'invalid'
    | 'good_drift'
    | 'great_drift'
    | null;
  active: boolean;
}

export const DRIFT_EVENT_DURATION_MS = 90_000;
export const DRIFT_MIN_SPEED_KMH = 25;
export const DRIFT_MIN_SLIP_RAD = (15 * Math.PI) / 180; // ~15 deg
export const DRIFT_MAX_SLIP_RAD = (60 * Math.PI) / 180; // ~60 deg (above = uncontrolled spin)
export const DRIFT_MIN_DURATION_SEC = 0.3;
export const DRIFT_TRANSITION_GRACE_SEC = 0.5;
export const DRIFT_MAX_COMBO = 10;
export const DRIFT_COMBO_DECAY_SEC = 3.2;

export const DRIFT_TRACK_MEDALS: Record<number, { bronze: number; silver: number; gold: number }> = {
  1: { bronze: 1800, silver: 4000, gold: 7000 },
  2: { bronze: 2200, silver: 5000, gold: 8500 },
  3: { bronze: 2600, silver: 6000, gold: 10000 },
  4: { bronze: 3000, silver: 7000, gold: 12000 },
  5: { bronze: 2500, silver: 5800, gold: 10500 },
  6: { bronze: 3500, silver: 7800, gold: 13500 },
  7: { bronze: 3800, silver: 8600, gold: 14500 },
  8: { bronze: 4000, silver: 9000, gold: 15500 },
};

export function evaluateProDriftMedal(levelId: number, totalScore: number): DriftMedal {
  const t = DRIFT_TRACK_MEDALS[levelId] ?? DRIFT_TRACK_MEDALS[5];
  if (totalScore >= t.gold) return 'gold';
  if (totalScore >= t.silver) return 'silver';
  if (totalScore >= t.bronze) return 'bronze';
  return 'none';
}

/**
 * Pure, anti-farming professional drifting scorer.
 * Rejects stationary wheel spin, wall rubbing, collisions, low-speed donuts,
 * uncontrolled over-rotation (>60 deg), off-track drifting, and reverse driving.
 */
export class ProfessionalDriftScorer {
  public bankedScore = 0;
  public activeChainScore = 0;
  public combo = 1;
  public bestCombo = 1;
  public comboTimer = 0;
  public driftDistanceM = 0;
  public driftDurationSec = 0;
  public sustainedSec = 0;
  public transitionGraceTimer = 0;
  public feedbackStage: 0 | 1 | 2 = 0;
  public transitions = 0;
  public clipHits = 0;
  public collisions = 0;
  public lastDir = 0;
  public lastValidDir = 0;
  public clipCooldown = 0;
  public transitionCooldown = 0;
  public isCleanRun = true;
  public lastInvalidReason: string | null = null;
  public isActive = false;

  public reset(): void {
    this.bankedScore = 0;
    this.activeChainScore = 0;
    this.combo = 1;
    this.bestCombo = 1;
    this.comboTimer = 0;
    this.driftDistanceM = 0;
    this.driftDurationSec = 0;
    this.sustainedSec = 0;
    this.transitionGraceTimer = 0;
    this.feedbackStage = 0;
    this.transitions = 0;
    this.clipHits = 0;
    this.collisions = 0;
    this.lastDir = 0;
    this.lastValidDir = 0;
    this.clipCooldown = 0;
    this.transitionCooldown = 0;
    this.isCleanRun = true;
    this.lastInvalidReason = null;
    this.isActive = false;
  }

  public get totalScore(): number {
    return Math.round(this.bankedScore + this.activeChainScore);
  }

  public registerCollision(): void {
    this.collisions++;
    this.isCleanRun = false;
    this.activeChainScore = 0;
    this.combo = 1;
    this.comboTimer = 0;
    this.sustainedSec = 0;
    this.feedbackStage = 0;
    this.isActive = false;
    this.lastInvalidReason = 'collision';
  }

  public bankPendingChain(): number {
    if (this.activeChainScore <= 0) return 0;
    const banked = Math.round(this.activeChainScore * this.combo);
    this.bankedScore += banked;
    this.activeChainScore = 0;
    this.comboTimer = 0;
    this.combo = 1;
    this.sustainedSec = 0;
    this.feedbackStage = 0;
    this.isActive = false;
    return banked;
  }

  public finalizeWithCleanBonus(): { total: number; cleanBonus: number } {
    this.bankPendingChain();
    const cleanBonus = this.isCleanRun && this.bankedScore >= 1000 ? Math.round(this.bankedScore * 0.15) : 0;
    this.bankedScore += cleanBonus;
    return { total: this.totalScore, cleanBonus };
  }

  public step(input: DriftScoringInput): DriftStepResult {
    const dt = Math.max(0, Math.min(0.1, input.dt));
    if (this.clipCooldown > 0) this.clipCooldown = Math.max(0, this.clipCooldown - dt);
    if (this.transitionCooldown > 0) this.transitionCooldown = Math.max(0, this.transitionCooldown - dt);

    const absSlip = Math.abs(input.slipAngleRad);
    const overRotated = absSlip > DRIFT_MAX_SLIP_RAD;
    const valid =
      !input.isAirborne &&
      !input.isOffTrack &&
      !input.wallContact &&
      !input.collisionRecent &&
      !input.reverseDriving &&
      !overRotated &&
      input.inValidZone &&
      input.speedKmh >= DRIFT_MIN_SPEED_KMH &&
      absSlip >= DRIFT_MIN_SLIP_RAD;

    if (input.wallContact || input.collisionRecent) {
      if (this.activeChainScore > 0) {
        this.registerCollision();
        return { pointsAdded: 0, event: 'invalid', active: false };
      }
      this.sustainedSec = 0;
      this.lastInvalidReason = input.wallContact ? 'wall_rub' : 'collision';
      return { pointsAdded: 0, event: null, active: false };
    }

    if (overRotated) {
      this.isActive = false;
      this.sustainedSec = 0;
      this.lastInvalidReason = 'spin_out';
      return { pointsAdded: 0, event: null, active: false };
    }

    if (!valid) {
      this.isActive = false;
      // Short transition grace period (~0.5s) preserves direction switch chains
      if (this.transitionGraceTimer > 0) {
        this.transitionGraceTimer = Math.max(0, this.transitionGraceTimer - dt);
      } else {
        this.sustainedSec = 0;
      }
      if (this.comboTimer > 0) {
        this.comboTimer = Math.max(0, this.comboTimer - dt);
        if (this.comboTimer === 0 && this.activeChainScore > 0) {
          this.bankPendingChain();
          return { pointsAdded: 0, event: 'bank', active: false };
        }
      }
      return { pointsAdded: 0, event: null, active: false };
    }

    this.lastInvalidReason = null;
    this.transitionGraceTimer = DRIFT_TRANSITION_GRACE_SEC;
    this.sustainedSec += dt;

    const dir = input.signedDirection === 0 ? Math.sign(input.slipAngleRad) : Math.sign(input.signedDirection);

    // Require minimum 0.3s sustained slip before awarding drift points (unless continuing a combo chain)
    if (this.sustainedSec < DRIFT_MIN_DURATION_SEC && this.activeChainScore <= 0) {
      if (dir !== 0) this.lastDir = dir;
      return { pointsAdded: 0, event: null, active: false };
    }

    this.isActive = true;
    this.comboTimer = DRIFT_COMBO_DECAY_SEC;

    // Score scales smoothly with slip angle (peak efficiency around 30-45 deg), speed, and duration
    const optimalSlip = Math.min(2.1, absSlip / 0.42);
    const speedFactor = Math.min(2.2, input.speedKmh / 95);
    const baseRate = 95;
    const pts = baseRate * optimalSlip * speedFactor * dt;

    this.activeChainScore += pts;
    this.driftDurationSec += dt;
    this.driftDistanceM += (input.speedKmh / 3.6) * dt;

    let event: DriftStepResult['event'] = null;

    if (this.feedbackStage === 0 && this.activeChainScore >= 320) {
      this.feedbackStage = 1;
      event = 'good_drift';
    } else if (this.feedbackStage === 1 && this.activeChainScore >= 900) {
      this.feedbackStage = 2;
      event = 'great_drift';
    }

    // Smooth drift transition bonus (switching drift direction cleanly within grace window)
    if (
      dir !== 0 &&
      this.lastValidDir !== 0 &&
      dir !== this.lastValidDir &&
      this.transitionCooldown <= 0
    ) {
      this.transitions++;
      this.combo = Math.min(DRIFT_MAX_COMBO, this.combo + 1);
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.activeChainScore += 180;
      this.transitionCooldown = 0.75;
      event = 'transition';
    }

    // Perfect corner clipping-point bonus
    if (input.nearClippingPoint && this.clipCooldown <= 0) {
      this.clipHits++;
      this.combo = Math.min(DRIFT_MAX_COMBO, this.combo + 1);
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      this.activeChainScore += 250;
      this.clipCooldown = 2.0;
      event = 'clip';
    }

    if (dir !== 0) {
      this.lastValidDir = dir;
      this.lastDir = dir;
    }

    return { pointsAdded: pts, event, active: true };
  }
}
