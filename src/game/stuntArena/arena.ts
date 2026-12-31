export type FoundrySector = 'yard' | 'mid' | 'sky';

export type FoundrySurfaceKind =
  | 'ground'
  | 'bank'
  | 'road'
  | 'ramp'
  | 'bonus'
  | 'catch';

export interface FoundrySurface {
  id: string;
  sector: FoundrySector;
  x: number;
  z: number;
  w: number;
  d: number;
  y: number;
  sx: number;
  sz: number;
  kind: FoundrySurfaceKind;
}

export interface FoundryRing {
  id: string;
  x: number;
  y: number;
  z: number;
  r: number;
  isGold?: boolean;
}

export interface FoundryProp {
  id: number;
  x: number;
  y: number;
  z: number;
  /** 0 = cone, 1 = foam barrier, 2 = hazard sign */
  kind: 0 | 1 | 2;
}

export interface FoundrySpawn {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface FoundryTruckPose {
  x: number;
  z: number;
  yaw: number;
}

export interface FoundrySurfaceQuery {
  surface: FoundrySurface | undefined;
  h: number;
}

export interface FoundrySectorMeta {
  id: FoundrySector;
  index: string;
  name: string;
  subtitle: string;
  tip: string;
}

export interface FoundryBoxObstacle {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  minY: number;
  maxY: number;
  rotY?: number;
}

export interface FoundryCollisionResult {
  x: number;
  z: number;
  hit: boolean;
  nx: number;
  nz: number;
  id?: string;
}

export const FOUNDRY_YARD_HALF_X = 126;
export const FOUNDRY_YARD_HALF_Z = 122;

/**
 * Single source of truth for the 5 elliptical yard traffic loops.
 * Positioned strictly inside the wide column-free & ramp-free eastern yard corridor
 * (east of column x=-5.5 and west of east-bowl x=80) so trucks never intersect anything.
 */
export const FOUNDRY_LANE_CENTERS_X = [6, 22, 38, 54, 70] as const;
export const FOUNDRY_LANE_RADIUS_X = 5.5;
export const FOUNDRY_LANE_RADIUS_Z = 40;
export const FOUNDRY_LANE_CENTER_Z = -8;
export const FOUNDRY_LANE_COUNT = FOUNDRY_LANE_CENTERS_X.length;
export const FOUNDRY_TRUCK_COUNT = 10;

function makeSurface(
  id: string,
  sector: FoundrySector,
  x: number,
  z: number,
  w: number,
  d: number,
  y: number,
  sx = 0,
  sz = 0,
  kind: FoundrySurfaceKind = 'road'
): FoundrySurface {
  return { id, sector, x, z, w, d, y, sx, sz, kind };
}

export function buildFoundryYardSurfaces(): FoundrySurface[] {
  return [
    makeSurface('yard', 'yard', 0, 0, FOUNDRY_YARD_HALF_X * 2, FOUNDRY_YARD_HALF_Z * 2, 0, 0, 0, 'ground'),
    makeSurface('freestyle-launch', 'yard', -105, -42, 12, 20, 3, 0, 0.3, 'ramp'),
    makeSurface('freestyle-landing', 'yard', -105, -10, 14, 20, 3, 0, -0.3, 'ramp'),
    makeSurface('north-launch', 'yard', 24, 66, 16, 18, 3.6, 0, 0.4, 'ramp'),
    makeSurface('north-landing', 'yard', 24, 98, 20, 20, 3.6, 0, -0.36, 'ramp'),
    makeSurface('precision-launch', 'yard', 72, 67, 8, 14, 2.8, 0, 0.4, 'ramp'),
    makeSurface('precision-landing', 'yard', 72, 94, 10, 18, 2.8, 0, -2.8/9, 'ramp'),
    // West & east banks sit flush against yard outer lanes with clear margin
    makeSurface('west-bowl', 'yard', -86, -18, 12, 72, 2, -0.32, 0, 'bank'),
    makeSurface('east-bowl', 'yard', 86, -18, 12, 72, 2, 0.32, 0, 'bank'),
    // South bank trimmed east of mid-access (x=-64..-52) to eliminate overlap/clipping
    makeSurface('south-bank', 'yard', 4, -94, 104, 12, 2, 0, -0.32, 'bank'),
    // Seamless climb from yard (z=-89, y=0) to mid-arrival (z=-21, y=18)
    makeSurface('mid-access', 'yard', -58, -55, 12, 68, 9, 0, 18 / 68, 'ramp'),
  ];
}

export function buildFoundryMidSurfaces(): FoundrySurface[] {
  return [
    // Arrival deck: x=[-66,-50], z=[-21,-1], y=18
    makeSurface('mid-arrival', 'mid', -58, -11, 16, 20, 18),
    // Catwalk A seamlessly joins mid-arrival at z=-1: z=[-1,24], y=18
    makeSurface('catwalk-a', 'mid', -58, 11.5, 11, 25, 18),
    // Gap kicker: z=[24,28], y=18 -> 20.4
    makeSurface('gap-kicker', 'mid', -58, 26, 11, 4, 19.2, 0, 0.6, 'ramp'),
    // Catwalk B landing deck: x=[-65.5,-50.5], z=[31,47], y=20
    makeSurface('catwalk-b', 'mid', -58, 39, 15, 16, 20),
    // Mid-east connector flush between catwalk-b (x=-50.5) and mid-loop-east (x=-17.5): zero Z-fighting
    makeSurface('mid-east', 'mid', -34, 39, 33, 14, 20),
    // East bypass loop road: x=[-17.5,-4.5], z=[-18,46], y=20 (spans both corners cleanly)
    makeSurface('mid-loop-east', 'mid', -11, 14, 13, 64, 20),
    // Mid-loop-south connector flush between loop-join (x=-44) and mid-loop-east (x=-17.5)
    makeSurface('mid-loop-south', 'mid', -30.75, -11, 26.5, 14, 20),
    // Loop-join ramp flush between mid-arrival (x=-50, y=18) and mid-loop-south (x=-44, y=20)
    makeSurface('loop-join', 'mid', -47, -11, 6, 14, 19, 2 / 6, 0, 'ramp'),
    // Sky ascent ramp: z=[47,83], y=20 -> 42
    makeSurface('sky-access', 'mid', -58, 65, 12, 36, 31, 0, 22 / 36, 'ramp'),
  ];
}

export function buildFoundrySkySurfaces(): FoundrySurface[] {
  return [
    makeSurface('sky-start', 'sky', -58, 95, 20, 24, 42),
    makeSurface('runway', 'sky', -18, 95, 60, 20, 42),
    makeSurface('mega-kicker', 'sky', 20, 95, 16, 20, 46, 0.5, 0, 'ramp'),
    makeSurface('high-deck', 'sky', 60, 95, 24, 7, 54, 0, 0, 'bonus'),
    // High-deck exit flush from x=72 (y=54) to drop-entry x=82 (y=45)
    makeSurface('high-deck-exit', 'sky', 77, 95, 10, 7, 49.5, -0.9, 0, 'ramp'),
    // Safe apron sits below high-deck (x=[42,82], y=45) with zero overlap with drop-entry
    makeSurface('safe-apron', 'sky', 62, 95, 40, 30, 45),
    // Magnetic catch trough under launch gap (x=[19,44], y=38)
    makeSurface('magnetic-trough', 'sky', 31.5, 95, 25, 32, 38, 0, 0, 'catch'),
    makeSurface('catch-north', 'sky', 31.5, 112, 25, 2, 39, 0, 0.65, 'catch'),
    makeSurface('catch-south', 'sky', 31.5, 78, 25, 2, 39, 0, -0.65, 'catch'),
    // Drop entry (x=[82,86], y=45), chute (x=[86,116], y=45->0), runout (x=[116,124], y=0)
    makeSurface('drop-entry', 'sky', 84, 95, 4, 16, 45),
    makeSurface('drop-chute', 'sky', 101, 95, 30, 16, 22.5, -1.5, 0, 'ramp'),
    makeSurface('drop-runout', 'yard', 120, 95, 8, 16, 0),
  ];
}

export const FOUNDRY_SURFACES: FoundrySurface[] = [
  ...buildFoundryYardSurfaces(),
  ...buildFoundryMidSurfaces(),
  ...buildFoundrySkySurfaces(),
];

export const FOUNDRY_SPAWNS: Record<FoundrySector, FoundrySpawn> = {
  yard: { x: 0, y: 0, z: -78, yaw: 0 },
  mid: { x: -58, y: 18, z: -12, yaw: 0 },
  sky: { x: -55, y: 42, z: 95, yaw: Math.PI / 2 },
};

export const FOUNDRY_RINGS: FoundryRing[] = [
  { id: 'sky-ring-1', x: 36, y: 55, z: 95, r: 5.8, isGold: false },
  { id: 'sky-ring-2', x: 47, y: 58, z: 95, r: 5.5, isGold: true },
];

/**
 * 15 breakable mid-tier props strictly centered on drivable decks with >= 2.5m edge margin.
 * Indices 0..8 sit on mid-loop-east (x=[-17.5,-4.5], z=[-18,46], y=20).
 * Indices 9..14 sit on mid-east (x=[-50.5,-17.5], z=[32,46], y=20).
 */
export const FOUNDRY_PROPS: FoundryProp[] = Array.from({ length: 15 }, (_, i) => ({
  id: i,
  x: i < 9 ? -14.2 + (i % 3) * 3.2 : -39 + (i % 3) * 3.5,
  y: 20,
  z: i < 9 ? 28 - Math.floor(i / 3) * 12 : 37.5 + (i % 2) * 3,
  kind: (i % 3) as 0 | 1 | 2,
}));

/**
 * Solid structural obstacles (single source of truth for both track visuals and physics collision).
 */
export const FOUNDRY_STATIC_OBSTACLES: FoundryBoxObstacle[] = [
  // 2 gateway arch footings at x=±16.5, z=-64
  { id: 'arch-w', x: -16.5, z: -64, halfW: 1.5, halfD: 2.3, minY: 0, maxY: 6 },
  { id: 'arch-e', x: 16.5, z: -64, halfW: 1.5, halfD: 2.3, minY: 0, maxY: 6 },
  // 4 corner cargo containers strictly along perimeter walls
  { id: 'cont-nw', x: -112, z: -114, halfW: 4.9, halfD: 2.0, minY: 0, maxY: 3.6, rotY: 0.08 },
  { id: 'cont-se', x: 112, z: 114, halfW: 4.9, halfD: 2.0, minY: 0, maxY: 3.6, rotY: -0.06 },
  { id: 'cont-sw', x: -116, z: 108, halfW: 2.0, halfD: 4.9, minY: 0, maxY: 3.6, rotY: Math.PI * 0.48 },
  { id: 'cont-ne', x: 116, z: -104, halfW: 2.0, halfD: 4.9, minY: 0, maxY: 3.6, rotY: Math.PI * 0.52 },
  // 4 corner floodlight mast bases
  { id: 'lamp-nw', x: -122, z: -118, halfW: 0.9, halfD: 0.9, minY: 0, maxY: 22 },
  { id: 'lamp-ne', x: 122, z: -118, halfW: 0.9, halfD: 0.9, minY: 0, maxY: 22 },
  { id: 'lamp-sw', x: -122, z: 118, halfW: 0.9, halfD: 0.9, minY: 0, maxY: 22 },
  { id: 'lamp-se', x: 122, z: 118, halfW: 0.9, halfD: 0.9, minY: 0, maxY: 22 },
];

export interface FoundryColumnPlacement {
  x: number;
  z: number;
  baseY: number;
  h: number;
}

export function getFoundryColumnPlacements(): FoundryColumnPlacement[] {
  const cols: FoundryColumnPlacement[] = [];
  for (const s of FOUNDRY_SURFACES) {
    if (s.kind === 'ground') continue;
    if (s.y >= 5 && s.kind !== 'catch' && s.sx === 0 && s.sz === 0) {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const cx = s.x + sx * (s.w / 2 - 1);
          const cz = s.z + sz * (s.d / 2 - 1);
          const topY = s.y - 0.72;
          // Rest column on the highest flat lower deck beneath it so columns never pierce decks
          let baseY = 0;
          for (const lower of FOUNDRY_SURFACES) {
            if (lower.id === s.id || lower.kind === 'ground' || lower.sx !== 0 || lower.sz !== 0) {
              continue;
            }
            if (
              lower.y < topY - 1 &&
              Math.abs(cx - lower.x) <= lower.w / 2 &&
              Math.abs(cz - lower.z) <= lower.d / 2
            ) {
              if (lower.y > baseY) baseY = lower.y;
            }
          }
          if (topY - baseY > 0.5) {
            cols.push({
              x: cx,
              z: cz,
              baseY,
              h: topY - baseY,
            });
          }
        }
      }
    }
  }
  return cols;
}

export const FOUNDRY_SECTOR_META: FoundrySectorMeta[] = [
  {
    id: 'yard',
    index: '01',
    name: 'Traffic & Drift Yard',
    subtitle: '0 m · 5 traffic loops',
    tip: 'Drift past the five truck loops or take the west ramp to the catwalks.',
  },
  {
    id: 'mid',
    index: '02',
    name: 'Suspended Catwalks',
    subtitle: '18–20 m · gap jumps',
    tip: 'Hold momentum across the catwalk gap or carve the east bypass loop.',
  },
  {
    id: 'sky',
    index: '03',
    name: 'Sky Foundry',
    subtitle: '38–62 m · ring route',
    tip: 'Hold throttle on the amber kicker to thread the twin cyan rings.',
  },
];

export function sampleFoundrySurfaceHeight(
  surface: FoundrySurface,
  x: number,
  z: number
): number {
  return surface.y + (x - surface.x) * surface.sx + (z - surface.z) * surface.sz;
}

export function queryFoundrySurface(
  x: number,
  z: number,
  maxCeilingY: number
): FoundrySurfaceQuery {
  let surface: FoundrySurface | undefined;
  let h = -Infinity;
  for (let i = 0; i < FOUNDRY_SURFACES.length; i++) {
    const candidate = FOUNDRY_SURFACES[i];
    if (
      Math.abs(x - candidate.x) > candidate.w / 2 + 1e-4 ||
      Math.abs(z - candidate.z) > candidate.d / 2 + 1e-4
    ) {
      continue;
    }
    const candidateY = sampleFoundrySurfaceHeight(candidate, x, z);
    if (candidateY <= maxCeilingY && candidateY > h) {
      surface = candidate;
      h = candidateY;
    }
  }
  return { surface, h };
}

export function sampleFoundryTruck(index: number, elapsedTime: number): FoundryTruckPose {
  const lane = index % FOUNDRY_LANE_COUNT;
  const cx = FOUNDRY_LANE_CENTERS_X[lane];
  const phase = elapsedTime * (0.17 + lane * 0.012) + index * 1.61;
  const x = cx + FOUNDRY_LANE_RADIUS_X * Math.cos(phase);
  const z = FOUNDRY_LANE_CENTER_Z + FOUNDRY_LANE_RADIUS_Z * Math.sin(phase);
  const yaw = Math.atan2(
    -FOUNDRY_LANE_RADIUS_X * Math.sin(phase),
    FOUNDRY_LANE_RADIUS_Z * Math.cos(phase)
  );
  return { x, z, yaw };
}

/**
 * Push-out collision resolver against solid ramp under-bodies, support columns,
 * arch footings, cargo containers, and floodlight masts so cars never pass through geometry.
 */
export function resolveFoundrySolidCollisions(
  x: number,
  y: number,
  z: number,
  radius = 1.45
): FoundryCollisionResult {
  let cx = x;
  let cz = z;
  let hit = false;
  let nx = 0;
  let nz = 0;
  let hitId: string | undefined;

  const pushOutAABB = (
    id: string,
    bx: number,
    bz: number,
    hw: number,
    hd: number,
    minY: number,
    maxY: number
  ) => {
    if (y + 1.1 < minY || y + 0.15 > maxY) return;
    const dx = cx - bx;
    const dz = cz - bz;
    const px = hw + radius - Math.abs(dx);
    const pz = hd + radius - Math.abs(dz);
    if (px > 0 && pz > 0) {
      hit = true;
      hitId = id;
      if (px < pz) {
        const s = dx >= 0 ? 1 : -1;
        cx += s * px;
        nx = s;
        nz = 0;
      } else {
        const s = dz >= 0 ? 1 : -1;
        cz += s * pz;
        nx = 0;
        nz = s;
      }
    }
  };

  // 1. Solid static obstacles (arch footings, containers, floodlight poles)
  for (let i = 0; i < FOUNDRY_STATIC_OBSTACLES.length; i++) {
    const o = FOUNDRY_STATIC_OBSTACLES[i];
    pushOutAABB(o.id, o.x, o.z, o.halfW, o.halfD, o.minY, o.maxY);
  }

  // 2. Elevated deck support columns (respecting baseY so upper columns never block yard)
  const cols = getFoundryColumnPlacements();
  for (let i = 0; i < cols.length; i++) {
    const c = cols[i];
    pushOutAABB(`col-${i}`, c.x, c.z, 0.42, 0.42, c.baseY, c.baseY + c.h);
  }

  // 3. Solid side/back walls under sloped ramps & banks
  // Prevents cars driving underneath/through the solid wedge from the side or rear
  // while leaving smooth climbs from the low edge completely unobstructed.
  for (const s of FOUNDRY_SURFACES) {
    if (s.kind !== 'ramp' && s.kind !== 'bank') continue;
    // Skip thin elevated kickers that cars launch cleanly off
    if (s.id === 'gap-kicker' || s.id === 'mega-kicker' || s.id === 'loop-join' || s.id === 'high-deck-exit') {
      continue;
    }
    const clampedX = Math.max(s.x - s.w / 2, Math.min(s.x + s.w / 2, cx));
    const clampedZ = Math.max(s.z - s.d / 2, Math.min(s.z + s.d / 2, cz));
    const topY = sampleFoundrySurfaceHeight(s, clampedX, clampedZ);
    const minDeckY = Math.min(
      sampleFoundrySurfaceHeight(s, s.x - s.w / 2, s.z - s.d / 2),
      sampleFoundrySurfaceHeight(s, s.x + s.w / 2, s.z + s.d / 2),
      sampleFoundrySurfaceHeight(s, s.x - s.w / 2, s.z + s.d / 2),
      sampleFoundrySurfaceHeight(s, s.x + s.w / 2, s.z - s.d / 2)
    );
    const supportBottomY = s.id === 'sky-access' ? 20 : Math.min(0, minDeckY);
    // Generous 2.0m top clearance ensures steep high-speed climbs (e.g. drop-chute) never snag
    if (y >= supportBottomY - 0.5 && y < topY - 2.0) {
      pushOutAABB(s.id, s.x, s.z, s.w / 2, s.d / 2, supportBottomY, topY - 2.0);
    }
  }

  return { x: cx, z: cz, hit, nx, nz, id: hitId };
}
