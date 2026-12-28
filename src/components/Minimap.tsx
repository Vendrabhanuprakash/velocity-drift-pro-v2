import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import {
  FOUNDRY_LANE_CENTERS_X,
  FOUNDRY_LANE_CENTER_Z,
  FOUNDRY_LANE_RADIUS_X,
  FOUNDRY_LANE_RADIUS_Z,
  FOUNDRY_RINGS,
  FOUNDRY_STATIC_OBSTACLES,
  FOUNDRY_SURFACES,
  FOUNDRY_YARD_HALF_X,
  FOUNDRY_YARD_HALF_Z,
} from '../game/stuntArena/arena';
import { MinimapRacerPoint } from '../types/racing';

export interface MinimapHandle {
  drawRacers: (
    points: MinimapRacerPoint[],
    extraTrucks?: Array<{ x: number; z: number; yaw: number }>
  ) => void;
}

interface MinimapProps {
  trackOutline: {
    points: Array<{ x: number; z: number }>;
    extraPaths?: Array<Array<{ x: number; z: number }>>;
    bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    finishLine: { x: number; z: number; heading: number };
  } | null;
  trackLengthKm?: number;
  isArena?: boolean;
  foundrySector?: 'yard' | 'mid' | 'sky';
}

export const Minimap = forwardRef<MinimapHandle, MinimapProps>(
  ({ trackOutline, trackLengthKm = 2.1, isArena = false, foundrySector = 'yard' }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const lastRacersRef = useRef<MinimapRacerPoint[]>([]);
    const lastTrucksRef = useRef<Array<{ x: number; z: number; yaw: number }>>([]);

    const mapTransform = (x: number, z: number, width: number, height: number) => {
      if (isArena) {
        const pad = 10;
        const minX = -FOUNDRY_YARD_HALF_X;
        const maxX = FOUNDRY_YARD_HALF_X;
        const minZ = -FOUNDRY_YARD_HALF_Z;
        const maxZ = FOUNDRY_YARD_HALF_Z;
        const spanX = maxX - minX;
        const spanZ = maxZ - minZ;
        const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanZ);
        const offsetX = (width - spanX * scale) * 0.5;
        const offsetY = (height - spanZ * scale) * 0.5;
        return {
          px: offsetX + (x - minX) * scale,
          // Flip Z so +Z (North) points up on the radar
          py: offsetY + (maxZ - z) * scale,
          scale,
        };
      }
      if (!trackOutline) return { px: 0, py: 0, scale: 1 };
      const { minX, maxX, minZ, maxZ } = trackOutline.bounds;
      const pad = 16;
      const spanX = Math.max(1, maxX - minX);
      const spanZ = Math.max(1, maxZ - minZ);
      const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanZ);
      const offsetX = (width - spanX * scale) * 0.5;
      const offsetY = (height - spanZ * scale) * 0.5;
      return {
        px: offsetX + (x - minX) * scale,
        py: offsetY + (z - minZ) * scale,
        scale,
      };
    };

    const drawArenaBlueprint = (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      racers: MinimapRacerPoint[],
      trucks: Array<{ x: number; z: number; yaw: number }>
    ) => {
      // Yard perimeter boundary
      const tl = mapTransform(-FOUNDRY_YARD_HALF_X, FOUNDRY_YARD_HALF_Z, w, h);
      const br = mapTransform(FOUNDRY_YARD_HALF_X, -FOUNDRY_YARD_HALF_Z, w, h);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(tl.px, tl.py, br.px - tl.px, br.py - tl.py);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.48)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(tl.px, tl.py, br.px - tl.px, br.py - tl.py);

      // 5 elliptical traffic routes in the yard
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      for (const cx of foundrySector === 'yard' ? FOUNDRY_LANE_CENTERS_X : []) {
        const c = mapTransform(cx, FOUNDRY_LANE_CENTER_Z, w, h);
        ctx.beginPath();
        ctx.ellipse(
          c.px,
          c.py,
          FOUNDRY_LANE_RADIUS_X * c.scale,
          FOUNDRY_LANE_RADIUS_Z * c.scale,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }
      ctx.restore();

      // Render every real Foundry surface layered by elevation
      const sorted = [...FOUNDRY_SURFACES]
        .filter((s) => s.kind !== 'ground' && s.sector === foundrySector)
        .sort((a, b) => a.y - b.y);

      for (const s of sorted) {
        const p0 = mapTransform(s.x - s.w / 2, s.z + s.d / 2, w, h);
        const p1 = mapTransform(s.x + s.w / 2, s.z - s.d / 2, w, h);
        const rw = Math.max(1.5, p1.px - p0.px);
        const rh = Math.max(1.5, p1.py - p0.py);

        if (s.kind === 'bank') {
          ctx.fillStyle = 'rgba(100, 116, 139, 0.55)';
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.45)';
        } else if (s.kind === 'ramp') {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.65)';
          ctx.strokeStyle = 'rgba(253, 230, 138, 0.75)';
        } else if (s.kind === 'bonus') {
          ctx.fillStyle = 'rgba(234, 179, 8, 0.85)';
          ctx.strokeStyle = '#fef08a';
        } else if (s.kind === 'catch') {
          ctx.fillStyle = 'rgba(14, 165, 233, 0.42)';
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
        } else if (s.sector === 'sky') {
          ctx.fillStyle = 'rgba(125, 211, 252, 0.58)';
          ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
        } else {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
          ctx.strokeStyle = 'rgba(125, 211, 252, 0.58)';
        }
        ctx.fillRect(p0.px, p0.py, rw, rh);
        ctx.lineWidth = 0.7;
        ctx.strokeRect(p0.px, p0.py, rw, rh);
      }

      // Ground obstacles are useful only when the player is in the yard.
      if (foundrySector === 'yard') {
        ctx.fillStyle = 'rgba(248, 113, 113, 0.86)';
        for (const obstacle of FOUNDRY_STATIC_OBSTACLES) {
          const p = mapTransform(obstacle.x, obstacle.z, w, h);
          ctx.save();
          ctx.translate(p.px, p.py);
          ctx.rotate(obstacle.rotY ?? 0);
          const ow = Math.max(2, obstacle.halfW * p.scale);
          const oh = Math.max(2, obstacle.halfD * p.scale);
          ctx.fillRect(-ow, -oh, ow * 2, oh * 2);
          ctx.restore();
        }
      }

      // Exactly one active tier is shown, so stacked decks do not obscure the route.
      for (const ring of foundrySector === 'sky' ? FOUNDRY_RINGS : []) {
        const rp = mapTransform(ring.x, ring.z, w, h);
        ctx.beginPath();
        ctx.arc(rp.px, rp.py, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = ring.isGold ? '#facc15' : '#22d3ee';
        ctx.fill();
      }

      // Keep a single next-route marker legible even on the compact mobile map.
      const marker = foundrySector === 'yard'
        ? { x: -58, z: -89, text: 'UP' }
        : foundrySector === 'mid'
          ? { x: -58, z: 48, text: 'UP' }
          : { x: 101, z: 95, text: 'EXIT' };
      const mp = mapTransform(marker.x, marker.z, w, h);
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#0b0f15';
      ctx.lineWidth = 3;
      ctx.strokeText(marker.text, mp.px, mp.py + 3);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(marker.text, mp.px, mp.py + 3);

      // Moving yard box trucks
      for (const tr of foundrySector === 'yard' ? trucks : []) {
        const tp = mapTransform(tr.x, tr.z, w, h);
        ctx.save();
        ctx.translate(tp.px, tp.py);
        ctx.rotate(tr.yaw);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(-1.4, -2.5, 2.8, 5.0);
        ctx.restore();
      }

      // Player heading arrow
      for (const r of racers) {
        if (!r.isPlayer) continue;
        const { px, py } = mapTransform(r.x, r.z, w, h);
        ctx.save();
        ctx.translate(px, py);
        // Flip Z coordinate means +Z north is angle 0 pointing up (0, -1)
        ctx.rotate(r.heading);
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 8;
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(4.6, 5.0);
        ctx.lineTo(0, 2.2);
        ctx.lineTo(-4.6, 5.0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    };

    const renderFrame = (
      racers: MinimapRacerPoint[],
      trucks: Array<{ x: number; z: number; yaw: number }> = []
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (isArena) {
        drawArenaBlueprint(ctx, w, h, racers, trucks);
        return;
      }

      if (!trackOutline) return;

      // Draw closed circuit track outline
      const pts = trackOutline.points;
      if (pts.length > 2) {
        ctx.save();
        ctx.beginPath();
        pts.forEach((pt, idx) => {
          const { px, py } = mapTransform(pt.x, pt.z, w, h);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.closePath();

        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.95)';
        ctx.lineWidth = 10;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 6;
        ctx.stroke();

        ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Draw connected interior routes (e.g. Foundry Drift Park figure-8, S-bend, skidpad, connector)
        if (trackOutline.extraPaths && trackOutline.extraPaths.length > 0) {
          for (const ep of trackOutline.extraPaths) {
            if (ep.length < 2) continue;
            ctx.beginPath();
            ep.forEach((pt, idx) => {
              const { px, py } = mapTransform(pt.x, pt.z, w, h);
              if (idx === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            });
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
            ctx.lineWidth = 4.2;
            ctx.stroke();
            ctx.strokeStyle = 'rgba(241, 245, 249, 0.72)';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Checkered finish line marker
      const sf = mapTransform(trackOutline.finishLine.x, trackOutline.finishLine.z, w, h);
      ctx.save();
      ctx.translate(sf.px, sf.py);
      ctx.rotate(-trackOutline.finishLine.heading);
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 4; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
          ctx.fillRect(-6 + c * 3, -3 + r * 3, 3, 3);
        }
      }
      ctx.restore();

      const ordered = [...racers].sort((a, b) => (a.isPlayer ? 1 : b.isPlayer ? -1 : 0));
      for (const r of ordered) {
        const { px, py } = mapTransform(r.x, r.z, w, h);
        if (r.isPlayer) {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(-r.heading + Math.PI);
          ctx.shadowColor = 'rgba(255, 190, 11, 0.7)';
          ctx.shadowBlur = 8;
          ctx.fillStyle = '#FFBE0B';
          ctx.strokeStyle = '#080B10';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(0, -7);
          ctx.lineTo(5.2, 5.5);
          ctx.lineTo(0, 2.5);
          ctx.lineTo(-5.2, 5.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.save();
          ctx.beginPath();
          ctx.arc(px, py, 4.0, 0, Math.PI * 2);
          ctx.fillStyle = r.colorHex;
          ctx.fill();
          ctx.lineWidth = 1.25;
          ctx.strokeStyle = r.colorHex === '#18181b' ? '#cbd5e1' : '#f0f2f5';
          ctx.stroke();
          ctx.restore();
        }
      }
    };

    useImperativeHandle(ref, () => ({
      drawRacers: (points, extraTrucks) => {
        lastRacersRef.current = points;
        if (extraTrucks) lastTrucksRef.current = extraTrucks;
        renderFrame(points, lastTrucksRef.current);
      },
    }));

    useEffect(() => {
      renderFrame(lastRacersRef.current, lastTrucksRef.current);
    }, [trackOutline, isArena, foundrySector]);

    const tierLabel =
      foundrySector === 'sky' ? 'SKY 38–54m' : foundrySector === 'mid' ? 'MID 18–42m' : 'YARD 0m';

    return (
      <div className="vdp-hud-panel p-1.5 sm:p-2 max-w-full">
        <div className="flex items-center justify-between gap-2 px-0.5 sm:px-1 pb-1 text-[9px] sm:text-[10px] font-display font-bold uppercase tracking-wider text-[#A2ACBA] whitespace-nowrap">
          <span>{isArena ? 'Arena Map' : 'Course Map'}</span>
          <span className="text-[#00B8D9] font-mono-hud">
            {isArena ? tierLabel : `${trackLengthKm.toFixed(1)} KM`}
          </span>
        </div>
        <canvas
          ref={canvasRef}
          width={176}
          height={138}
          className="block rounded-[2px] bg-[#0B0F15] border border-white/8 w-[108px] h-[85px] min-[420px]:w-[126px] min-[420px]:h-[99px] sm:w-[176px] sm:h-[138px]"
        />
      </div>
    );
  }
);

Minimap.displayName = 'Minimap';
