import * as THREE from 'three';

export type FoundryDriftSectionId = 'outer' | 'figure_eight' | 's_bend' | 'skidpad' | 'connector';

export type FoundryDriftEventId =
  | 'drift_school'
  | 'skidpad_master'
  | 'figure_eight'
  | 'technical_transition'
  | 'foundry_grand_prix'
  | 'free_practice';

export interface FoundryDriftEventSpec {
  id: FoundryDriftEventId;
  name: string;
  objective: string;
  durationMs: number; // 0 = unlimited (Free Practice)
  bronzeScore: number;
  silverScore: number;
  goldScore: number;
  spawnSection: FoundryDriftSectionId;
  preferredSections: FoundryDriftSectionId[];
}

export const FOUNDRY_DRIFT_EVENTS: FoundryDriftEventSpec[] = [
  {
    id: 'drift_school',
    name: 'Drift School',
    objective: 'Learn controlled drifting on wide sweepers',
    durationMs: 60_000,
    bronzeScore: 900,
    silverScore: 2200,
    goldScore: 4200,
    spawnSection: 'outer',
    preferredSections: ['outer', 'skidpad'],
  },
  {
    id: 'skidpad_master',
    name: 'Skidpad Master',
    objective: 'Maintain a sustained circular drift',
    durationMs: 60_000,
    bronzeScore: 1400,
    silverScore: 3200,
    goldScore: 5800,
    spawnSection: 'skidpad',
    preferredSections: ['skidpad'],
  },
  {
    id: 'figure_eight',
    name: 'Figure Eight',
    objective: 'Connect alternating left/right drift directions',
    durationMs: 75_000,
    bronzeScore: 1600,
    silverScore: 3800,
    goldScore: 6800,
    spawnSection: 'figure_eight',
    preferredSections: ['figure_eight'],
  },
  {
    id: 'technical_transition',
    name: 'Technical Transition',
    objective: 'Link all three S-bend direction changes',
    durationMs: 75_000,
    bronzeScore: 1500,
    silverScore: 3600,
    goldScore: 6400,
    spawnSection: 's_bend',
    preferredSections: ['s_bend', 'connector'],
  },
  {
    id: 'foundry_grand_prix',
    name: 'Foundry Grand Prix',
    objective: 'Complete a high-scoring outer drift circuit',
    durationMs: 90_000,
    bronzeScore: 2500,
    silverScore: 5800,
    goldScore: 10500,
    spawnSection: 'outer',
    preferredSections: ['outer', 'connector', 's_bend', 'figure_eight', 'skidpad'],
  },
  {
    id: 'free_practice',
    name: 'Free Practice',
    objective: 'Drive all four sections with no timer',
    durationMs: 0,
    bronzeScore: 0,
    silverScore: 0,
    goldScore: 0,
    spawnSection: 'outer',
    preferredSections: ['outer', 'figure_eight', 's_bend', 'skidpad', 'connector'],
  },
];

export function getFoundryDriftEvent(id?: FoundryDriftEventId): FoundryDriftEventSpec {
  if (!id) return FOUNDRY_DRIFT_EVENTS[4];
  return FOUNDRY_DRIFT_EVENTS.find((e) => e.id === id) ?? FOUNDRY_DRIFT_EVENTS[4];
}

export interface SampledPathPoint {
  x: number;
  y: number;
  z: number;
  tx: number; // unit tangent x
  tz: number; // unit tangent z
  rx: number; // unit right x (cross(tangent, up))
  rz: number; // unit right z
  arc: number; // accumulated arc length in meters
  heading: number; // atan2(tx, tz)
  curvature: number; // signed rad/m (+ right turn, - left turn)
  halfWidth: number;
  bankRad: number; // subtle corner banking
}

export interface BarrierSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  height: number;
  isOrange: boolean;
  section: FoundryDriftSectionId | 'perimeter';
}

export interface ClippingGate {
  x: number;
  y: number;
  z: number;
  heading: number;
  section: FoundryDriftSectionId;
  radius: number;
  kind: 'outer_clip' | 'inner_apex' | 'crossover' | 'skidpad_ring';
}

export interface RespawnPose {
  section: FoundryDriftSectionId;
  label: string;
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface SurfaceQuery {
  onAsphalt: boolean;
  inScoringZone: boolean;
  section: FoundryDriftSectionId;
  distFromCenter: number;
  heading: number;
  nearestX: number;
  nearestZ: number;
  nearestArc: number;
  curvature: number;
  surfaceY: number;
  bankRad: number;
  signedOffset: number;
}

export interface BuildingPlacement {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  rotY: number;
  hasOrangeDoor: boolean;
  kind: 'warehouse' | 'pit_garage';
}

export interface ContainerPlacement {
  x: number;
  y: number;
  z: number;
  rotY: number;
  colorHex: number;
}

export interface FloodlightPlacement {
  x: number;
  z: number;
  rotY: number;
}

export interface TireStackPlacement {
  x: number;
  z: number;
  layers: number;
}

export const FOUNDRY_FACILITY_HALF_X = 210; // 420m total width
export const FOUNDRY_FACILITY_HALF_Z = 140; // 280m total depth
export const FOUNDRY_BARRIER_HEIGHT = 1.05;
export const FOUNDRY_KERB_WIDTH = 0.75;

export const FOUNDRY_SKIDPAD = {
  cx: 88,
  cz: -10,
  outerRadius: 38, // 76m diameter (matches ~75m reference spec)
  innerMarkRadius: 12.5,
  skidMarkInnerR: 18,
  skidMarkOuterR: 32.5,
  westGateZ: -10,
  westGateHalfSpan: 11.0, // wide unobstructed entry/exit opening
};

export const FOUNDRY_CROSSOVER = {
  x: -68,
  z: -22,
};

export const FOUNDRY_START_FINISH = {
  x: -14,
  z: 102,
  heading: -Math.PI / 2, // facing West (-X), matching TOP VIEW arrow
};

function samplePolylineCurve(
  points: THREE.Vector3[],
  closed: boolean,
  sampleCount: number,
  halfWidth: number,
  tension = 0.42,
  maxBankRad = 0
): SampledPathPoint[] {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal', tension);
  const totalLen = curve.getLength();
  const out: SampledPathPoint[] = [];

  for (let i = 0; i < sampleCount; i++) {
    const t = closed ? i / sampleCount : i / Math.max(1, sampleCount - 1);
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    const flatLen = Math.hypot(tan.x, tan.z) || 1;
    const tx = tan.x / flatLen;
    const tz = tan.z / flatLen;
    // right = cross(forward, up) -> (-tz, tx) in XZ
    const rx = -tz;
    const rz = tx;
    const heading = Math.atan2(tx, tz);
    out.push({
      x: p.x,
      y: p.y,
      z: p.z,
      tx,
      tz,
      rx,
      rz,
      arc: t * totalLen,
      heading,
      curvature: 0,
      halfWidth,
      bankRad: 0,
    });
  }

  // Signed curvature via windowed tangent change
  const win = Math.max(2, Math.min(8, Math.floor(sampleCount / 40)));
  for (let i = 0; i < sampleCount; i++) {
    const iPrev = closed ? (i - win + sampleCount) % sampleCount : Math.max(0, i - win);
    const iNext = closed ? (i + win) % sampleCount : Math.min(sampleCount - 1, i + win);
    const prev = out[iPrev];
    const next = out[iNext];
    let dHeading = next.heading - prev.heading;
    while (dHeading > Math.PI) dHeading -= Math.PI * 2;
    while (dHeading < -Math.PI) dHeading += Math.PI * 2;
    const crossY = prev.tz * next.tx - prev.tx * next.tz;
    const sign = crossY >= 0 ? -1 : 1;
    const arcSpan = Math.max(
      1,
      closed
        ? ((iNext - iPrev + sampleCount) % sampleCount) * (totalLen / sampleCount)
        : (iNext - iPrev) * (totalLen / Math.max(1, sampleCount - 1))
    );
    const curv = (sign * Math.abs(dHeading)) / arcSpan;
    out[i].curvature = curv;
    if (maxBankRad > 0) {
      const bank = Math.max(-maxBankRad, Math.min(maxBankRad, curv * 3.0));
      out[i].bankRad = bank;
    }
  }

  return out;
}

function pointToSegmentDistSq(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) {
    const ex = px - x1;
    const ez = pz - z1;
    return ex * ex + ez * ez;
  }
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / lenSq));
  const cx = x1 + t * dx;
  const cz = z1 + t * dz;
  const ex = px - cx;
  const ez = pz - cz;
  return ex * ex + ez * ez;
}

function nearestOnPath(
  path: SampledPathPoint[],
  px: number,
  pz: number,
  stride = 1
): { idx: number; dist: number; signedOffset: number } {
  let bestIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < path.length; i += stride) {
    const pt = path[i];
    const dx = px - pt.x;
    const dz = pz - pt.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestIdx = i;
    }
  }
  if (stride > 1) {
    const start = Math.max(0, bestIdx - stride);
    const end = Math.min(path.length - 1, bestIdx + stride);
    for (let i = start; i <= end; i++) {
      const pt = path[i];
      const dx = px - pt.x;
      const dz = pz - pt.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = i;
      }
    }
  }
  const best = path[bestIdx];
  const signedOffset = (px - best.x) * best.rx + (pz - best.z) * best.rz;
  return { idx: bestIdx, dist: Math.sqrt(bestDistSq), signedOffset };
}

export class FoundryDriftParkLayout {
  public readonly outerCircuit: SampledPathPoint[];
  public readonly figureEight: SampledPathPoint[];
  public readonly sBend: SampledPathPoint[];
  public readonly northConnector: SampledPathPoint[];
  public readonly barrierSegments: BarrierSegment[] = [];
  public readonly clippingPoints: ClippingGate[] = [];
  public readonly respawnPoints: RespawnPose[] = [];
  public readonly buildings: BuildingPlacement[] = [];
  public readonly containers: ContainerPlacement[] = [];
  public readonly floodlights: FloodlightPlacement[] = [];
  public readonly tireStacks: TireStackPlacement[] = [];
  public readonly outerTotalLength: number;
  public readonly startFinishIdx: number;

  private readonly allPaths: Array<{ section: FoundryDriftSectionId; pts: SampledPathPoint[] }>;

  constructor() {
    // A. Outer Drift Circuit (~420 x 280m industrial perimeter, clockwise: top -> right -> bottom -> left)
    // Width = 16.4m (halfWidth = 8.2m). Subtle corner banking up to 2.5 deg (0.044 rad).
    const outerWaypoints = [
      // Bottom straight (Westbound, Start/Finish near x=-14, z=+102)
      new THREE.Vector3(124, 0, 102),
      new THREE.Vector3(52, 0, 102),
      new THREE.Vector3(-14, 0, 102),
      new THREE.Vector3(-82, 0, 102),
      new THREE.Vector3(-130, 0, 100),
      // West sweeping hairpin (turns North)
      new THREE.Vector3(-174, 0, 74),
      new THREE.Vector3(-188, 0, 26),
      new THREE.Vector3(-188, 0, -24),
      new THREE.Vector3(-174, 0, -74),
      new THREE.Vector3(-130, 0, -100),
      // Top straight (Eastbound with gentle dip chicane matching reference TOP VIEW)
      new THREE.Vector3(-74, 0, -100),
      new THREE.Vector3(-18, 0, -86),
      new THREE.Vector3(36, 0, -86),
      new THREE.Vector3(92, 0, -100),
      new THREE.Vector3(132, 0, -100),
      // East sweeping hairpin (turns South)
      new THREE.Vector3(174, 0, -74),
      new THREE.Vector3(188, 0, -24),
      new THREE.Vector3(188, 0, 26),
      new THREE.Vector3(174, 0, 74),
    ];
    this.outerCircuit = samplePolylineCurve(outerWaypoints, true, 420, 8.2, 0.42, 0.042);
    this.outerTotalLength = this.outerCircuit[this.outerCircuit.length - 1].arc;

    // B. Figure-Eight Drift Course (two distinct ~52m diameter lobes crossing flat at (-68, -22))
    // Width = 12.4m (halfWidth = 6.2m).
    const fig8Pts: THREE.Vector3[] = [];
    const cx = FOUNDRY_CROSSOVER.x;
    const cz = FOUNDRY_CROSSOVER.z;
    const fig8A = 64; // half span X -> total width ~128m
    const fig8B = 34; // lobe amplitude Z -> smooth round lobes
    for (let i = 0; i < 64; i++) {
      const th = (i / 64) * Math.PI * 2;
      // Lemniscate-style smooth figure eight (sin(th), sin(2*th)/2) slightly squared at ends
      const px = cx + Math.sin(th) * fig8A;
      const pz = cz + Math.sin(th * 2) * fig8B * 0.88;
      fig8Pts.push(new THREE.Vector3(px, 0, pz));
    }
    this.figureEight = samplePolylineCurve(fig8Pts, true, 240, 6.2, 0.5, 0);

    // C. Technical S-Bend Section (3 linked direction changes connecting West outer/fig-8 to Skidpad junction)
    // Width = 12.8m (halfWidth = 6.4m).
    const sBendWaypoints = [
      new THREE.Vector3(-124, 0, 96), // Seamless entry off bottom-left straight
      new THREE.Vector3(-148, 0, 72),
      new THREE.Vector3(-146, 0, 36), // Sweeps up past west lobe bottom
      new THREE.Vector3(-118, 0, 56), // Change 1 (Right/South dip)
      new THREE.Vector3(-82, 0, 66),
      new THREE.Vector3(-42, 0, 40),  // Change 2 (Left/North crest)
      new THREE.Vector3(4, 0, 60),    // Change 3 (Right/South dip)
      new THREE.Vector3(26, 0, 32),   // Sweeps North into North Connector & Skidpad neck
      new THREE.Vector3(26, 0, -10),
    ];
    this.sBend = samplePolylineCurve(sBendWaypoints, false, 180, 6.4, 0.48, 0);

    // D. North Connector Lane (links Top Outer Straight straight down past Skidpad West Gate into S-Bend)
    // Width = 13.0m (halfWidth = 6.5m).
    const connWaypoints = [
      new THREE.Vector3(26, 0, -86), // Seamless tee into Top Straight
      new THREE.Vector3(26, 0, -52),
      new THREE.Vector3(26, 0, -10), // Skidpad West Gate junction
      new THREE.Vector3(26, 0, 26),  // S-Bend East merge
      new THREE.Vector3(56, 0, 72),  // Optional sweep exiting onto Bottom Straight
      new THREE.Vector3(96, 0, 102),
    ];
    this.northConnector = samplePolylineCurve(connWaypoints, false, 140, 6.5, 0.42, 0);

    this.allPaths = [
      { section: 'outer', pts: this.outerCircuit },
      { section: 'figure_eight', pts: this.figureEight },
      { section: 's_bend', pts: this.sBend },
      { section: 'connector', pts: this.northConnector },
    ];

    // Locate Start/Finish index closest to FOUNDRY_START_FINISH
    let bestSfIdx = 0;
    let bestSfD = Infinity;
    for (let i = 0; i < this.outerCircuit.length; i++) {
      const pt = this.outerCircuit[i];
      const d = (pt.x - FOUNDRY_START_FINISH.x) ** 2 + (pt.z - FOUNDRY_START_FINISH.z) ** 2;
      if (d < bestSfD) {
        bestSfD = d;
        bestSfIdx = i;
      }
    }
    this.startFinishIdx = bestSfIdx;

    this.buildBarriers();
    this.buildClippingPoints();
    this.buildRespawnPoints();
    this.buildScenery();
  }

  private buildBarriers(): void {
    // 1. OUTER BOUNDARY of the Outer Drift Circuit (continuous solid safety wall)
    const outerN = this.outerCircuit.length;
    const outerWallOffset = 10.0; // roadHalfWidth (8.2) + 1.8m shoulder/runoff
    const step = 6;
    for (let i = 0; i < outerN; i += step) {
      const a = this.outerCircuit[i];
      const b = this.outerCircuit[(i + step) % outerN];
      // Outside of clockwise loop is LEFT (-right)
      const x1 = a.x - a.rx * outerWallOffset;
      const z1 = a.z - a.rz * outerWallOffset;
      const x2 = b.x - b.rx * outerWallOffset;
      const z2 = b.z - b.rz * outerWallOffset;
      // Alternating weathered concrete & safety-orange accent blocks matching CORNER DETAIL
      const isOrange = Math.floor(i / step) % 5 === 0;
      this.barrierSegments.push({
        x1,
        z1,
        x2,
        z2,
        height: FOUNDRY_BARRIER_HEIGHT,
        isOrange,
        section: 'outer',
      });
    }

    // 2. INNER BOUNDARY of Outer Circuit — automatically open wherever an interior lane or junction connects!
    const innerWallOffset = 10.0;
    for (let i = 0; i < outerN; i += step) {
      const a = this.outerCircuit[i];
      const b = this.outerCircuit[(i + step) % outerN];
      const x1 = a.x + a.rx * innerWallOffset;
      const z1 = a.z + a.rz * innerWallOffset;
      const x2 = b.x + b.rx * innerWallOffset;
      const z2 = b.z + b.rz * innerWallOffset;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      // Leave clean open access where Figure-Eight, S-Bend, or North Connector meet the Outer Circuit!
      if (this.isPointInsideAnyInteriorRoad(mx, mz, 3.8)) continue;
      if (this.isPointInsideSkidpad(mx, mz, 3.0)) continue;
      const isOrange = Math.floor(i / step) % 6 === 2;
      this.barrierSegments.push({
        x1,
        z1,
        x2,
        z2,
        height: FOUNDRY_BARRIER_HEIGHT,
        isOrange,
        section: 'outer',
      });
    }

    // 3. SKIDPAD OUTER RING BARRIER (leaves wide West Gate opening for entry/exit!)
    const segs = 40;
    const padR = FOUNDRY_SKIDPAD.outerRadius + 1.0;
    for (let i = 0; i < segs; i++) {
      const a1 = (i / segs) * Math.PI * 2;
      const a2 = ((i + 1) / segs) * Math.PI * 2;
      const x1 = FOUNDRY_SKIDPAD.cx + Math.cos(a1) * padR;
      const z1 = FOUNDRY_SKIDPAD.cz + Math.sin(a1) * padR;
      const x2 = FOUNDRY_SKIDPAD.cx + Math.cos(a2) * padR;
      const z2 = FOUNDRY_SKIDPAD.cz + Math.sin(a2) * padR;
      const mx = (x1 + x2) * 0.5;
      const mz = (z1 + z2) * 0.5;
      // Wide West Gate opening into North Connector & S-Bend junction
      if (mx < FOUNDRY_SKIDPAD.cx - padR * 0.72 && Math.abs(mz - FOUNDRY_SKIDPAD.westGateZ) < FOUNDRY_SKIDPAD.westGateHalfSpan) {
        continue;
      }
      if (this.isPointInsideAnyInteriorRoad(mx, mz, 2.2)) continue;
      this.barrierSegments.push({
        x1,
        z1,
        x2,
        z2,
        height: FOUNDRY_BARRIER_HEIGHT,
        isOrange: i % 8 === 0,
        section: 'skidpad',
      });
    }
  }

  private isPointInsideAnyInteriorRoad(x: number, z: number, pad: number): boolean {
    const interior = [this.figureEight, this.sBend, this.northConnector];
    for (const path of interior) {
      const hit = nearestOnPath(path, x, z, 3);
      if (hit.dist <= path[hit.idx].halfWidth + pad) return true;
    }
    return false;
  }

  private isPointInsideSkidpad(x: number, z: number, pad: number): boolean {
    const d = Math.hypot(x - FOUNDRY_SKIDPAD.cx, z - FOUNDRY_SKIDPAD.cz);
    return d <= FOUNDRY_SKIDPAD.outerRadius + pad;
  }

  private buildClippingPoints(): void {
    // 1. Outer circuit sweeping apex clipping zones
    for (let i = 0; i < this.outerCircuit.length; i += 28) {
      const pt = this.outerCircuit[i];
      if (Math.abs(pt.curvature) < 0.0085) continue;
      const outerSign = pt.curvature > 0 ? -1 : 1;
      const offset = outerSign * (pt.halfWidth - 2.6);
      this.clippingPoints.push({
        x: pt.x + pt.rx * offset,
        y: pt.y,
        z: pt.z + pt.rz * offset,
        heading: pt.heading,
        section: 'outer',
        radius: 6.5,
        kind: 'outer_clip',
      });
    }

    // 2. Figure-eight crossover & lobe apex clipping gates
    this.clippingPoints.push({
      x: FOUNDRY_CROSSOVER.x,
      y: 0,
      z: FOUNDRY_CROSSOVER.z,
      heading: 0,
      section: 'figure_eight',
      radius: 7.5,
      kind: 'crossover',
    });
    for (const frac of [0.22, 0.28, 0.72, 0.78]) {
      const pt = this.figureEight[Math.floor(frac * this.figureEight.length)];
      this.clippingPoints.push({
        x: pt.x,
        y: 0,
        z: pt.z,
        heading: pt.heading,
        section: 'figure_eight',
        radius: 6.5,
        kind: 'inner_apex',
      });
    }

    // 3. Technical S-bend apex gates
    for (const frac of [0.28, 0.52, 0.74]) {
      const pt = this.sBend[Math.floor(frac * this.sBend.length)];
      this.clippingPoints.push({
        x: pt.x,
        y: 0,
        z: pt.z,
        heading: pt.heading,
        section: 's_bend',
        radius: 6.5,
        kind: 'inner_apex',
      });
    }

    // 4. Skidpad reference ring clipping markers (4 quadrants around r=26m)
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2;
      this.clippingPoints.push({
        x: FOUNDRY_SKIDPAD.cx + Math.cos(ang) * 26,
        y: 0,
        z: FOUNDRY_SKIDPAD.cz + Math.sin(ang) * 26,
        heading: ang + Math.PI / 2,
        section: 'skidpad',
        radius: 7.0,
        kind: 'skidpad_ring',
      });
    }
  }

  private buildRespawnPoints(): void {
    const sf = this.outerCircuit[this.startFinishIdx];
    const figStart = this.figureEight[8];
    const sStart = this.sBend[8];
    const connStart = this.northConnector[6];

    this.respawnPoints.push(
      {
        section: 'outer',
        label: 'Outer Circuit',
        x: sf.x,
        y: 0,
        z: sf.z,
        heading: sf.heading,
      },
      {
        section: 'figure_eight',
        label: 'Figure Eight',
        x: figStart.x,
        y: 0,
        z: figStart.z,
        heading: figStart.heading,
      },
      {
        section: 's_bend',
        label: 'S-Bend',
        x: sStart.x,
        y: 0,
        z: sStart.z,
        heading: sStart.heading,
      },
      {
        section: 'skidpad',
        label: 'Skidpad',
        x: FOUNDRY_SKIDPAD.cx - 24,
        y: 0,
        z: FOUNDRY_SKIDPAD.cz,
        heading: 0, // facing South to sweep around counterclockwise/clockwise
      },
      {
        section: 'connector',
        label: 'North Link',
        x: connStart.x,
        y: 0,
        z: connStart.z,
        heading: connStart.heading,
      }
    );
  }

  public getRespawnPose(section: FoundryDriftSectionId): RespawnPose {
    return this.respawnPoints.find((r) => r.section === section) ?? this.respawnPoints[0];
  }

  private buildScenery(): void {
    // Warehouses & pit garages strictly OUTSIDE the perimeter outer boundary (z < -122, z > +122, x > +208, x < -208)
    this.buildings.push(
      // North perimeter warehouses (visible in TOP VIEW, AERIAL, and DRIVER VIEW)
      { x: -112, z: -134, w: 66, d: 24, h: 13.5, rotY: 0, hasOrangeDoor: true, kind: 'warehouse' },
      { x: -12, z: -136, w: 54, d: 22, h: 12.5, rotY: 0, hasOrangeDoor: true, kind: 'pit_garage' },
      { x: 96, z: -135, w: 62, d: 24, h: 14.0, rotY: 0, hasOrangeDoor: true, kind: 'warehouse' },
      // South perimeter workshops / paddock buildings
      { x: 52, z: 136, w: 58, d: 22, h: 12.0, rotY: Math.PI, hasOrangeDoor: true, kind: 'pit_garage' },
      { x: -102, z: 138, w: 46, d: 20, h: 11.5, rotY: Math.PI, hasOrangeDoor: false, kind: 'warehouse' },
      // East industrial workshop building
      { x: 224, z: -28, w: 24, d: 64, h: 14.5, rotY: Math.PI / 2, hasOrangeDoor: true, kind: 'warehouse' },
      // West service depot
      { x: -224, z: 18, w: 24, d: 52, h: 12.5, rotY: -Math.PI / 2, hasOrangeDoor: true, kind: 'warehouse' }
    );

    // Modular shipping containers (weathered orange & slate blue-grey clusters matching reference sheet)
    const orange = 0xc25b28;
    const slate = 0x3b4958;
    const steel = 0x5c6875;
    const clusters: Array<{ x: number; z: number; rotY: number; stacked?: boolean }> = [
      // South-west yard (prominent in AERIAL reference view)
      { x: -168, z: 124, rotY: 0.08, stacked: true },
      { x: -155, z: 126, rotY: -0.05 },
      { x: -142, z: 125, rotY: 0.03, stacked: true },
      // North staging yard between warehouses
      { x: -64, z: -126, rotY: 0.0, stacked: true },
      { x: -50, z: -126, rotY: 0.0 },
      { x: 36, z: -125, rotY: 0.04, stacked: true },
      { x: 50, z: -126, rotY: -0.02 },
      // North-east & east dock yard
      { x: 154, z: -124, rotY: 0.25 },
      { x: 168, z: -122, rotY: 0.15, stacked: true },
      { x: 214, z: 34, rotY: Math.PI / 2 },
      { x: 214, z: 50, rotY: Math.PI / 2, stacked: true },
      // South-east yard
      { x: 144, z: 125, rotY: -0.1 },
      { x: 158, z: 125, rotY: 0.0 },
      // West perimeter
      { x: -212, z: -48, rotY: Math.PI / 2, stacked: true },
      { x: -212, z: -32, rotY: Math.PI / 2 },
    ];
    clusters.forEach((c, idx) => {
      const col = idx % 2 === 0 ? orange : idx % 3 === 0 ? steel : slate;
      this.containers.push({ x: c.x, y: 1.35, z: c.z, rotY: c.rotY, colorHex: col });
      if (c.stacked) {
        this.containers.push({
          x: c.x,
          y: 4.08,
          z: c.z,
          rotY: c.rotY + 0.02,
          colorHex: idx % 2 === 0 ? slate : orange,
        });
      }
    });

    // Industrial floodlight masts ringing the outer perimeter (outside barriers)
    const mastCoords: Array<[number, number]> = [
      [-155, -118],
      [-45, -116],
      [62, -116],
      [158, -116],
      [206, -42],
      [206, 48],
      [156, 118],
      [58, 118],
      [-56, 118],
      [-156, 118],
      [-206, 44],
      [-206, -44],
    ];
    for (const [mx, mz] of mastCoords) {
      this.floodlights.push({
        x: mx,
        z: mz,
        rotY: Math.atan2(-mx, -mz),
      });
    }

    // Tire stacks tucked behind apex kerbs / high-energy outer walls (never blocking lanes)
    for (let i = 0; i < this.outerCircuit.length; i += 35) {
      const pt = this.outerCircuit[i];
      if (Math.abs(pt.curvature) < 0.01) continue;
      const sx = pt.x - pt.rx * 11.4;
      const sz = pt.z - pt.rz * 11.4;
      this.tireStacks.push({ x: sx, z: sz, layers: 2 + (i % 2) });
    }
  }

  /**
   * Authoritative multi-section surface query used by physics, drift scoring,
   * recovery, and minimap tracking.
   */
  public querySurface(x: number, z: number): SurfaceQuery {
    // 1. Check circular skidpad directly (exact analytical distance)
    const skDx = x - FOUNDRY_SKIDPAD.cx;
    const skDz = z - FOUNDRY_SKIDPAD.cz;
    const skR = Math.hypot(skDx, skDz);
    if (skR <= FOUNDRY_SKIDPAD.outerRadius + 0.5) {
      const heading = Math.atan2(-skDz, skDx);
      return {
        onAsphalt: true,
        inScoringZone: skR >= 5.0 && skR <= FOUNDRY_SKIDPAD.outerRadius - 0.8,
        section: 'skidpad',
        distFromCenter: skR,
        heading,
        nearestX: FOUNDRY_SKIDPAD.cx + (skDx / Math.max(1e-4, skR)) * Math.min(skR, 26),
        nearestZ: FOUNDRY_SKIDPAD.cz + (skDz / Math.max(1e-4, skR)) * Math.min(skR, 26),
        nearestArc: Math.atan2(skDz, skDx) * 26,
        curvature: skR > 1 ? 1 / skR : 0.04,
        surfaceY: 0,
        bankRad: 0,
        signedOffset: skR - 26,
      };
    }

    // 2. Check all spline paths (outer, figure-eight, S-bend, north connector)
    let bestSection: FoundryDriftSectionId = 'outer';
    let bestPoint = this.outerCircuit[0];
    let bestDist = Infinity;
    let bestSignedOffset = 0;
    let insideAny = false;

    for (const entry of this.allPaths) {
      const hit = nearestOnPath(entry.pts, x, z, 2);
      const pt = entry.pts[hit.idx];
      const onRoad = hit.dist <= pt.halfWidth + 0.75;
      if (onRoad && !insideAny) {
        insideAny = true;
        bestSection = entry.section;
        bestPoint = pt;
        bestDist = hit.dist;
        bestSignedOffset = hit.signedOffset;
      } else if ((onRoad && insideAny && hit.dist < bestDist) || (!insideAny && hit.dist < bestDist)) {
        bestSection = entry.section;
        bestPoint = pt;
        bestDist = hit.dist;
        bestSignedOffset = hit.signedOffset;
      }
    }

    // Check smooth concrete apron around facility (driveable runoff inside perimeter)
    const insideApron =
      Math.abs(x) <= FOUNDRY_FACILITY_HALF_X - 6 && Math.abs(z) <= FOUNDRY_FACILITY_HALF_Z - 6;

    return {
      onAsphalt: insideAny || insideApron,
      inScoringZone: insideAny,
      section: bestSection,
      distFromCenter: bestDist,
      heading: bestPoint.heading,
      nearestX: bestPoint.x,
      nearestZ: bestPoint.z,
      nearestArc: bestPoint.arc,
      curvature: bestPoint.curvature,
      surfaceY: bestPoint.y,
      bankRad: insideAny ? bestPoint.bankRad : 0,
      signedOffset: bestSignedOffset,
    };
  }

  /**
   * Resolves smooth circle-vs-segment collision against the authoritative
   * concrete/orange Jersey barriers generated in buildBarriers().
   */
  public resolveBarrierCollision(
    x: number,
    z: number,
    radius: number
  ): { x: number; z: number; hit: boolean; nx: number; nz: number } {
    let cx = x;
    let cz = z;
    let hitAny = false;
    let outNx = 0;
    let outNz = 0;

    for (let i = 0; i < this.barrierSegments.length; i++) {
      const s = this.barrierSegments[i];
      const dx = s.x2 - s.x1;
      const dz = s.z2 - s.z1;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 1e-6) continue;
      const t = Math.max(0, Math.min(1, ((cx - s.x1) * dx + (cz - s.z1) * dz) / lenSq));
      const px = s.x1 + t * dx;
      const pz = s.z1 + t * dz;
      const ex = cx - px;
      const ez = cz - pz;
      const d2 = ex * ex + ez * ez;
      if (d2 < radius * radius) {
        const d = Math.sqrt(d2) || 0.0001;
        const nx = ex / d;
        const nz = ez / d;
        const push = radius - d + 0.04;
        cx += nx * push;
        cz += nz * push;
        outNx = nx;
        outNz = nz;
        hitAny = true;
      }
    }

    // Outer hard facility perimeter fence fallback (prevents escaping world)
    const maxX = FOUNDRY_FACILITY_HALF_X - 4;
    const maxZ = FOUNDRY_FACILITY_HALF_Z - 4;
    if (cx > maxX) {
      cx = maxX;
      outNx = -1;
      outNz = 0;
      hitAny = true;
    } else if (cx < -maxX) {
      cx = -maxX;
      outNx = 1;
      outNz = 0;
      hitAny = true;
    }
    if (cz > maxZ) {
      cz = maxZ;
      outNx = 0;
      outNz = -1;
      hitAny = true;
    } else if (cz < -maxZ) {
      cz = -maxZ;
      outNx = 0;
      outNz = 1;
      hitAny = true;
    }

    return { x: cx, z: cz, hit: hitAny, nx: outNx, nz: outNz };
  }

  public getSegmentDistanceSqToAnyBarrier(x: number, z: number): number {
    let best = Infinity;
    for (let i = 0; i < this.barrierSegments.length; i++) {
      const s = this.barrierSegments[i];
      const d2 = pointToSegmentDistSq(x, z, s.x1, s.z1, s.x2, s.z2);
      if (d2 < best) best = d2;
    }
    return best;
  }

  public getMinimapPaths(): Array<Array<{ x: number; z: number }>> {
    const sample = (pts: SampledPathPoint[], step: number) => {
      const arr: Array<{ x: number; z: number }> = [];
      for (let i = 0; i < pts.length; i += step) {
        arr.push({ x: pts[i].x, z: pts[i].z });
      }
      return arr;
    };
    const skidCircle: Array<{ x: number; z: number }> = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      skidCircle.push({
        x: FOUNDRY_SKIDPAD.cx + Math.cos(a) * FOUNDRY_SKIDPAD.outerRadius,
        z: FOUNDRY_SKIDPAD.cz + Math.sin(a) * FOUNDRY_SKIDPAD.outerRadius,
      });
    }
    return [
      sample(this.outerCircuit, 4),
      sample(this.figureEight, 4),
      sample(this.sBend, 4),
      sample(this.northConnector, 4),
      skidCircle,
    ];
  }
}
