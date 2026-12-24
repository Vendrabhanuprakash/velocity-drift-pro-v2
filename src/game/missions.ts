export interface MissionSpec {
  id: string;
  label: string;
  target: number;
  unit: string;
  rewardCredits: number;
}

export const SEQUENTIAL_MISSIONS: MissionSpec[] = [
  { id: 'drift_300m', label: 'Drift 300m', target: 300, unit: 'm', rewardCredits: 220 },
  { id: 'speed_280', label: 'Hit 280 KM/H', target: 280, unit: 'km/h', rewardCredits: 240 },
  { id: 'near_miss_3', label: '3 Traffic Near-Misses', target: 3, unit: '', rewardCredits: 320 },
  { id: 'air_time_2', label: '2.0s Mega Ramp Air Time', target: 2.0, unit: 's', rewardCredits: 350 },
  { id: 'win_race', label: 'Win a Race (1st Place)', target: 1, unit: '', rewardCredits: 500 },
];

export function getMissionByIndex(index: number): MissionSpec | null {
  if (index < 0 || index >= SEQUENTIAL_MISSIONS.length) return null;
  return SEQUENTIAL_MISSIONS[index];
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyCrateReward(streak: number): number {
  const dayIndex = Math.max(1, Math.min(7, streak));
  return 100 + dayIndex * 60;
}
