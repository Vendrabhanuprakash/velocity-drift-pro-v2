import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeUpgradeMultipliers,
  evaluateDriftMedal,
  getDailyObjectiveForDate,
  getUpgradeCost,
  getWeekKey,
  getWeeklyChallengeForWeek,
  pickBetterMedal,
} from './missions.ts';
import {
  evaluateProDriftMedal,
  ProfessionalDriftScorer,
} from './driftSystem.ts';
import {
  computeNextCheckpointM,
  describeHorizonChunk,
  getDroneSpec,
  getHorizonRegionAtDistance,
  HORIZON_DRONES,
  HORIZON_REGIONS,
} from './horizonHighway.ts';
import { getLevelsForMode } from './levels.ts';
import {
  canShowInterstitialNow,
  DEFAULT_SAVE_DATA,
  INTERSTITIAL_COOLDOWN_MS,
  INTERSTITIAL_MIN_SESSION_MS,
  sanitizeSaveData,
  setFirstRunCompletedFlag,
} from '../playgama.ts';

test('legacy v1 save migrates cleanly with safe V3 defaults', () => {
  const legacy = {
    unlockedLevels: [1, 2, 4],
    coins: 450,
    bestScore: 3200,
    muted: false,
    equippedCar: 'veloce_s7',
    unlockedCars: ['veloce_s7'],
    firstRunDone: true,
  };
  const migrated = sanitizeSaveData(legacy);
  assert.equal(migrated.coins, 450);
  assert.equal(migrated.bestScore, 3200);
  assert.deepEqual(migrated.unlockedLevels, [1, 2, 4, 5, 6, 7, 8, 9]);
  assert.equal(migrated.lastMode, DEFAULT_SAVE_DATA.lastMode);
  assert.equal(migrated.controlLayout, 'casual');
  assert.equal(migrated.steeringSensitivity, 1.0);
  assert.equal(migrated.reducedShake, false);
  assert.deepEqual(migrated.upgrades, {
    engine: 0,
    tires: 0,
    handling: 0,
    nitro: 0,
    durability: 0,
    recovery: 0,
  });
  assert.equal(migrated.totalLaps, 3);
  assert.equal(migrated.driftAssist, true);
  assert.equal(migrated.equippedDrone, 'none');
  assert.equal(migrated.horizonBestDistanceM, 0);
  assert.equal(migrated.trafficBestDistanceM, 0);
  assert.deepEqual(migrated.driftChallengeMedals, {});
  assert.equal(migrated.dailyObjectiveClaimed, false);
  assert.equal(migrated.weeklyChallengeClaimed, false);
});

test('sanitizeSaveData clamps invalid sensitivity and upgrade levels', () => {
  const dirty = {
    steeringSensitivity: 9.9,
    upgrades: { engine: 99, tires: -5, handling: 2.8, nitro: 'bad', durability: 2, recovery: 9 },
    controlLayout: 'advanced',
    reducedShake: true,
    totalLaps: 7,
    equippedDrone: 'invalid_drone',
    driftChallengeMedals: { '1': 'gold', '2': 'platinum' },
  };
  const clean = sanitizeSaveData(dirty);
  assert.equal(clean.steeringSensitivity, 1.5);
  assert.equal(clean.controlLayout, 'advanced');
  assert.equal(clean.reducedShake, true);
  assert.equal(clean.totalLaps, 3);
  assert.equal(clean.equippedDrone, 'none');
  assert.deepEqual(clean.upgrades, {
    engine: 3,
    tires: 0,
    handling: 2,
    nitro: 0,
    durability: 2,
    recovery: 3,
  });
  assert.deepEqual(clean.driftChallengeMedals, { '1': 'gold' });
});

test('interstitial guard blocks first run and enforces engagement window', () => {
  setFirstRunCompletedFlag(false);
  assert.equal(canShowInterstitialNow(Date.now() + INTERSTITIAL_COOLDOWN_MS * 2), false);
  setFirstRunCompletedFlag(true);
  // Immediately at session start (elapsed ~0ms < 45s min engagement)
  assert.equal(canShowInterstitialNow(Date.now()), false);
  // After min engagement window has passed
  assert.equal(canShowInterstitialNow(Date.now() + INTERSTITIAL_MIN_SESSION_MS + 1000), true);
  assert.ok(INTERSTITIAL_COOLDOWN_MS >= 120_000);
});

test('upgrade costs and stat multipliers scale monotonically and stay bounded', () => {
  assert.equal(getUpgradeCost('engine', 0), 180);
  assert.equal(getUpgradeCost('engine', 1), 420);
  assert.equal(getUpgradeCost('engine', 2), 820);
  assert.equal(getUpgradeCost('engine', 3), null);

  const base = computeUpgradeMultipliers({ engine: 0, tires: 0, handling: 0, nitro: 0, durability: 0, recovery: 0 });
  const max = computeUpgradeMultipliers({ engine: 3, tires: 3, handling: 3, nitro: 3, durability: 3, recovery: 3 });
  assert.equal(base.topSpeedMult, 1);
  assert.ok(max.topSpeedMult > base.topSpeedMult && max.topSpeedMult <= 1.15);
  assert.ok(max.accelMult > base.accelMult && max.accelMult <= 1.2);
  assert.ok(max.gripMult > base.gripMult && max.gripMult <= 1.2);
  assert.ok(max.turnMult > base.turnMult && max.turnMult >= 1.0 && max.turnMult <= 1.2);
  assert.ok(max.nitroDrainMult < base.nitroDrainMult && max.nitroDrainMult >= 0.7);
  assert.ok(max.maxDamageStage > base.maxDamageStage);
  assert.ok(max.passiveNitroRegen > base.passiveNitroRegen);
});

test('daily objective and weekly challenge rotation are deterministic', () => {
  const a1 = getDailyObjectiveForDate('2026-12-28');
  const a2 = getDailyObjectiveForDate('2026-12-28');
  assert.deepEqual(a1, a2);
  assert.ok(a1.target > 0 && a1.rewardCredits >= 200);

  const wk = getWeekKey(new Date('2026-12-28T00:00:00Z'));
  const w1 = getWeeklyChallengeForWeek(wk);
  const w2 = getWeeklyChallengeForWeek(wk);
  assert.deepEqual(w1, w2);
  assert.ok(w1.target > 0 && w1.rewardCredits >= 500);
});

test('drift challenge medals evaluate accurately and never downgrade', () => {
  assert.equal(evaluateDriftMedal(1, 500), 'none');
  assert.equal(evaluateDriftMedal(1, 1800), 'bronze');
  assert.equal(evaluateDriftMedal(1, 4000), 'silver');
  assert.equal(evaluateDriftMedal(1, 7000), 'gold');
  assert.equal(evaluateProDriftMedal(5, 13000), 'gold');
  assert.equal(pickBetterMedal('gold', 'bronze'), 'gold');
  assert.equal(pickBetterMedal('bronze', 'silver'), 'silver');
  assert.equal(pickBetterMedal('none', 'bronze'), 'bronze');
});

test('ProfessionalDriftScorer rewards genuine drifts and blocks farming', () => {
  const scorer = new ProfessionalDriftScorer();
  // Anti-farming: stationary wheel spin (< 25 km/h)
  const spin = scorer.step({
    dt: 0.05,
    speedKmh: 18,
    slipAngleRad: 0.65,
    signedDirection: 1,
    isAirborne: false,
    isOffTrack: false,
    wallContact: false,
    collisionRecent: false,
    inValidZone: true,
    nearClippingPoint: false,
    reverseDriving: false,
  });
  assert.equal(spin.pointsAdded, 0);
  assert.equal(spin.active, false);

  // Anti-farming: uncontrolled spin-out (> 60 deg)
  const overSpin = scorer.step({
    dt: 0.05,
    speedKmh: 90,
    slipAngleRad: (72 * Math.PI) / 180,
    signedDirection: 1,
    isAirborne: false,
    isOffTrack: false,
    wallContact: false,
    collisionRecent: false,
    inValidZone: true,
    nearClippingPoint: false,
    reverseDriving: false,
  });
  assert.equal(overSpin.pointsAdded, 0);
  assert.equal(overSpin.active, false);
  assert.equal(scorer.lastInvalidReason, 'spin_out');

  // Anti-farming: reverse driving
  const rev = scorer.step({
    dt: 0.05,
    speedKmh: 80,
    slipAngleRad: 0.4,
    signedDirection: 1,
    isAirborne: false,
    isOffTrack: false,
    wallContact: false,
    collisionRecent: false,
    inValidZone: true,
    nearClippingPoint: false,
    reverseDriving: true,
  });
  assert.equal(rev.pointsAdded, 0);

  // Brief twitch (< 0.3s sustained duration) does not immediately award points
  const twitch = scorer.step({
    dt: 0.05,
    speedKmh: 120,
    slipAngleRad: 0.35,
    signedDirection: -1,
    isAirborne: false,
    isOffTrack: false,
    wallContact: false,
    collisionRecent: false,
    inValidZone: true,
    nearClippingPoint: false,
    reverseDriving: false,
  });
  assert.equal(twitch.pointsAdded, 0);
  assert.equal(twitch.active, false);

  // Sustain drift past 0.3s threshold and hit clipping point
  let s1 = twitch;
  for (let i = 0; i < 6; i++) {
    s1 = scorer.step({
      dt: 0.05,
      speedKmh: 120,
      slipAngleRad: 0.35,
      signedDirection: -1,
      isAirborne: false,
      isOffTrack: false,
      wallContact: false,
      collisionRecent: false,
      inValidZone: true,
      nearClippingPoint: i === 5,
      reverseDriving: false,
    });
  }
  assert.equal(s1.active, true);
  assert.ok(s1.pointsAdded > 0);
  assert.equal(scorer.clipHits, 1);

  // Brief straight moment within 0.5s transition grace, then switch to right drift
  scorer.step({
    dt: 0.1,
    speedKmh: 122,
    slipAngleRad: 0.05,
    signedDirection: 0,
    isAirborne: false,
    isOffTrack: false,
    wallContact: false,
    collisionRecent: false,
    inValidZone: true,
    nearClippingPoint: false,
    reverseDriving: false,
  });
  const s2 = scorer.step({
    dt: 0.05,
    speedKmh: 125,
    slipAngleRad: -0.35,
    signedDirection: 1,
    isAirborne: false,
    isOffTrack: false,
    wallContact: false,
    collisionRecent: false,
    inValidZone: true,
    nearClippingPoint: false,
    reverseDriving: false,
  });
  assert.equal(s2.event, 'transition');
  assert.equal(scorer.transitions, 1);
  assert.ok(scorer.combo >= 3);

  // Clean bonus applies when no collisions occur
  const { total, cleanBonus } = scorer.finalizeWithCleanBonus();
  assert.ok(total > 1000);
  assert.ok(cleanBonus > 0);

  // Wall contact invalidates active unbanked chain
  for (let i = 0; i < 7; i++) {
    scorer.step({
      dt: 0.05,
      speedKmh: 120,
      slipAngleRad: 0.4,
      signedDirection: 1,
      isAirborne: false,
      isOffTrack: false,
      wallContact: false,
      collisionRecent: false,
      inValidZone: true,
      nearClippingPoint: false,
      reverseDriving: false,
    });
  }
  const bad = scorer.step({
    dt: 0.05,
    speedKmh: 120,
    slipAngleRad: 0.4,
    signedDirection: 1,
    isAirborne: false,
    isOffTrack: false,
    wallContact: true,
    collisionRecent: false,
    inValidZone: true,
    nearClippingPoint: false,
    reverseDriving: false,
  });
  assert.equal(bad.event, 'invalid');
  assert.equal(scorer.isCleanRun, false);
  assert.equal(scorer.activeChainScore, 0);
});

test('Horizon Highway exposes 5 regions, deterministic chunks, checkpoints, and drones', () => {
  assert.equal(HORIZON_REGIONS.length, 5);
  assert.equal(getHorizonRegionAtDistance(0).id, 'urban');
  assert.equal(getHorizonRegionAtDistance(1500).id, 'industrial');
  assert.equal(getHorizonRegionAtDistance(3000).id, 'desert');
  assert.equal(getHorizonRegionAtDistance(4500).id, 'mountain');
  assert.equal(getHorizonRegionAtDistance(7500).id, 'future');

  const c1 = describeHorizonChunk(7);
  const c2 = describeHorizonChunk(7);
  assert.deepEqual(c1, c2);
  assert.equal(computeNextCheckpointM(0), 500);
  assert.equal(computeNextCheckpointM(520), 1000);
  assert.equal(HORIZON_DRONES.length, 4);
  assert.equal(getDroneSpec('scout').id, 'scout');
  assert.equal(getDroneSpec('missing' as never).id, 'none');
});

test('mode-to-track filtering isolates circuits, pro drift tracks, stunt arena, and Horizon Highway', () => {
  assert.deepEqual(getLevelsForMode('race').map((l) => l.id), [1, 2, 3]);
  assert.deepEqual(getLevelsForMode('time_trial').map((l) => l.id), [1, 2, 3]);
  assert.deepEqual(getLevelsForMode('drift').map((l) => l.id), [5, 6, 7, 8]);
  assert.deepEqual(getLevelsForMode('adventure').map((l) => l.id), [9]);
  assert.ok(getLevelsForMode('trick').some((l) => l.id === 4));
  assert.ok(!getLevelsForMode('race').some((l) => l.id >= 4));
});
