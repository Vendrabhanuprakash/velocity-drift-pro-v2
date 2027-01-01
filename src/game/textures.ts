import * as THREE from 'three';

export interface ProceduralTextures {
  asphaltMap: THREE.CanvasTexture;
  asphaltNormalMap: THREE.CanvasTexture;
  asphaltRoughnessMap: THREE.CanvasTexture;
  curbMap: THREE.CanvasTexture;
  chevronSignRightMap: THREE.CanvasTexture;
  chevronSignLeftMap: THREE.CanvasTexture;
  checkeredMap: THREE.CanvasTexture;
  grassDirtMap: THREE.CanvasTexture;
  shoulderMap: THREE.CanvasTexture;
  carbonMap: THREE.CanvasTexture;
  meshGrilleMap: THREE.CanvasTexture;
  guardrailMap: THREE.CanvasTexture;
  skidMarkMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  smokeParticleMap: THREE.CanvasTexture;
  exhaustFlameMap: THREE.CanvasTexture;
  sparkParticleMap: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  steelGrateMap: THREE.CanvasTexture;
  launchChevronMap: THREE.CanvasTexture;
  foundryAsphaltRoughnessMap: THREE.CanvasTexture;
  brakeRotorMap: THREE.CanvasTexture;
  tireTreadMap: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(
  tex: THREE.CanvasTexture,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

// Fast deterministic integer hash returning [0, 1]
function hash2(x: number, y: number, seed = 1337): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

// Seamless periodic value noise for tileable textures
function periodicNoise(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const ix0 = ((x0 % period) + period) % period;
  const iy0 = ((y0 % period) + period) % period;
  const ix1 = (ix0 + 1) % period;
  const iy1 = (iy0 + 1) % period;
  const n00 = hash2(ix0, iy0, seed);
  const n10 = hash2(ix1, iy0, seed);
  const n01 = hash2(ix0, iy1, seed);
  const n11 = hash2(ix1, iy1, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

function periodicFbm(u: number, v: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let p = basePeriod;
  for (let i = 0; i < octaves; i++) {
    sum += periodicNoise(u, v, p, seed + i * 31) * amp;
    norm += amp;
    amp *= 0.5;
    p *= 2;
  }
  return sum / norm;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextures {
  const anisotropy = Math.max(1, Math.min(maxAnisotropy, 16));

  // 1. Crisp 1024x1024 Procedural Asphalt Albedo + Roughness + Subtle Normal Map
  const A = 1024;
  const asphaltCanvas = document.createElement('canvas');
  asphaltCanvas.width = A;
  asphaltCanvas.height = A;
  const actx = asphaltCanvas.getContext('2d')!;
  const aImg = actx.createImageData(A, A);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = A;
  roughCanvas.height = A;
  const rctx = roughCanvas.getContext('2d')!;
  const rImg = rctx.createImageData(A, A);

  const normCanvas = document.createElement('canvas');
  normCanvas.width = A;
  normCanvas.height = A;
  const nctx = normCanvas.getContext('2d')!;
  const nImg = nctx.createImageData(A, A);

  // Height buffer for crisp Sobel normal calculation (fast integer noise)
  const heights = new Float32Array(A * A);

  // Precompute lane rubber wear profile across U [0..1] (smooth longitudinal racing-line tracks)
  const rubberWear = new Float32Array(A);
  for (let x = 0; x < A; x++) {
    const u = x / A;
    // Four realistic wheel tracks (left lane outer/inner, right lane inner/outer)
    const g = (c: number, w: number) => {
      const d = (u - c) / w;
      return Math.exp(-d * d);
    };
    const track =
      g(0.18, 0.055) * 0.55 +
      g(0.35, 0.055) * 0.55 +
      g(0.65, 0.055) * 0.55 +
      g(0.82, 0.055) * 0.55 +
      g(0.265, 0.14) * 0.18 +
      g(0.735, 0.14) * 0.18;
    const edgeWeather = (g(0.0, 0.045) + g(1.0, 0.045)) * 0.35;
    rubberWear[x] = Math.min(1, track + edgeWeather);
  }

  for (let y = 0; y < A; y++) {
    const v = y / A;
    // Subtle longitudinal variation along the tarmac pour
    const vWave = Math.sin(v * Math.PI * 2) * 0.5 + 0.5;
    const rowOff = y * A;
    for (let x = 0; x < A; x++) {
      const wear = rubberWear[x];
      const fine = hash2(x, y, 71);
      // 2x2 medium aggregate grain (cheap & crisp)
      const med = hash2(x >> 1, y >> 1, 193);
      // 8x8 weathered tarmac patch blotches
      const patch = hash2(x >> 4, y >> 4, 311);
      const streak = hash2(x, y >> 5, 509) * wear * 0.35;

      // Subtle dark weathered tarmac base (#25282e = rgb(37, 40, 46))
      const grainDelta = (fine - 0.5) * 14 + (med - 0.5) * 10 + (patch - 0.5) * 7;
      const darkRubber = wear * (10 + streak * 14 + vWave * 2.5);
      const mineralSpeck = fine > 0.965 ? 18 : fine < 0.04 ? -8 : 0;

      const idx = (rowOff + x) * 4;
      const r = Math.max(14, Math.min(82, 37 + grainDelta + mineralSpeck - darkRubber));
      const g = Math.max(16, Math.min(86, 40 + grainDelta + mineralSpeck - darkRubber));
      const b = Math.max(20, Math.min(92, 46 + grainDelta + mineralSpeck - darkRubber * 0.95));

      aImg.data[idx] = r;
      aImg.data[idx + 1] = g;
      aImg.data[idx + 2] = b;
      aImg.data[idx + 3] = 255;

      // Roughness: mineral aggregate ~0.82 (210), rubber-polished wheel tracks ~0.58 (148)
      const rVal = Math.max(122, Math.min(242, 206 + (fine - 0.5) * 34 + (med - 0.5) * 18 - wear * 46 - streak * 18));
      rImg.data[idx] = rVal;
      rImg.data[idx + 1] = rVal;
      rImg.data[idx + 2] = rVal;
      rImg.data[idx + 3] = 255;

      heights[rowOff + x] = fine * 0.52 + med * 0.34 + patch * 0.14 - wear * 0.08;
    }
  }
  actx.putImageData(aImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);

  // Subtle dark tar crack seam & faint longitudinal rubber skid streaks baked onto albedo
  actx.strokeStyle = 'rgba(18, 20, 24, 0.36)';
  actx.lineWidth = 2;
  actx.beginPath();
  actx.moveTo(148, 0);
  for (let y = 0; y <= A; y += 64) {
    actx.lineTo(148 + (hash2(y, 1, 901) - 0.5) * 14, y);
  }
  actx.stroke();

  actx.fillStyle = 'rgba(12, 14, 18, 0.14)';
  for (const lx of [186, 224, 344, 382, 638, 676, 800, 838]) {
    actx.fillRect(lx, 0, 12, A);
  }

  // Clean painted off-white edge lines (calibrated slightly below white to avoid bloom)
  actx.fillStyle = 'rgba(218, 224, 232, 0.92)';
  actx.fillRect(36, 0, 20, A);
  actx.fillRect(A - 56, 0, 20, A);

  // Crisp subtle weathered double-broken / dashed golden yellow center lines
  actx.fillStyle = 'rgba(226, 174, 44, 0.90)';
  for (let y = 30; y < A; y += 256) {
    actx.fillRect(A / 2 - 9, y, 18, 136);
  }

  // Edge lines slightly smoother on roughness map
  rctx.fillStyle = 'rgb(168, 168, 168)';
  rctx.fillRect(36, 0, 20, A);
  rctx.fillRect(A - 56, 0, 20, A);
  for (let y = 30; y < A; y += 256) {
    rctx.fillRect(A / 2 - 9, y, 18, 136);
  }

  // Compute crisp tileable normal map from height buffer
  const normStrength = 1.05;
  for (let y = 0; y < A; y++) {
    const ym = ((y - 1) & (A - 1)) * A;
    const yp = ((y + 1) & (A - 1)) * A;
    const yc = y * A;
    for (let x = 0; x < A; x++) {
      const xm = (x - 1) & (A - 1);
      const xp = (x + 1) & (A - 1);
      const dx = (heights[yc + xp] - heights[yc + xm]) * normStrength;
      const dy = (heights[yp + x] - heights[ym + x]) * normStrength;
      const invLen = 1.0 / Math.sqrt(dx * dx + dy * dy + 1.0);
      const idx = (yc + x) * 4;
      nImg.data[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);

  const asphaltMap = configureTexture(new THREE.CanvasTexture(asphaltCanvas), anisotropy, true, 1, 1);
  const asphaltNormalMap = configureTexture(new THREE.CanvasTexture(normCanvas), anisotropy, false, 1, 1);
  const asphaltRoughnessMap = configureTexture(new THREE.CanvasTexture(roughCanvas), anisotropy, false, 1, 1);

  // 2. Crisp Red-and-White Painted Concrete Apex Curb Texture
  const curbCanvas = document.createElement('canvas');
  curbCanvas.width = 128;
  curbCanvas.height = 256;
  const cctx = curbCanvas.getContext('2d')!;
  cctx.fillStyle = '#b82925';
  cctx.fillRect(0, 0, 128, 128);
  cctx.fillStyle = '#d6dbe2';
  cctx.fillRect(0, 128, 128, 128);
  for (let i = 0; i < 800; i++) {
    cctx.fillStyle = i % 2 === 0 ? 'rgba(20, 22, 28, 0.14)' : 'rgba(255, 255, 255, 0.06)';
    cctx.fillRect((i * 41) % 128, (i * 89) % 256, 3, 2);
  }
  cctx.fillStyle = 'rgba(18, 20, 24, 0.16)';
  cctx.fillRect(10, 0, 24, 256);
  const curbMap = configureTexture(new THREE.CanvasTexture(curbCanvas), anisotropy, true, 1, 1);

  // 3. Clean Black & Yellow Turn Chevron Signs (zero outer neon border!)
  const buildChevronTex = (dir: 'left' | 'right') => {
    const chevCanvas = document.createElement('canvas');
    chevCanvas.width = 256;
    chevCanvas.height = 128;
    const chctx = chevCanvas.getContext('2d')!;
    chctx.fillStyle = '#10141b';
    chctx.fillRect(0, 0, 256, 128);
    chctx.fillStyle = '#eab308';
    for (const offsetX of [36, 134]) {
      chctx.beginPath();
      if (dir === 'right') {
        chctx.moveTo(offsetX, 18);
        chctx.lineTo(offsetX + 46, 18);
        chctx.lineTo(offsetX + 90, 64);
        chctx.lineTo(offsetX + 46, 110);
        chctx.lineTo(offsetX, 110);
        chctx.lineTo(offsetX + 44, 64);
      } else {
        chctx.moveTo(offsetX + 90, 18);
        chctx.lineTo(offsetX + 44, 18);
        chctx.lineTo(offsetX, 64);
        chctx.lineTo(offsetX + 44, 110);
        chctx.lineTo(offsetX + 90, 110);
        chctx.lineTo(offsetX + 46, 64);
      }
      chctx.closePath();
      chctx.fill();
    }
    const tex = configureTexture(new THREE.CanvasTexture(chevCanvas), anisotropy, true, 1, 1);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    return tex;
  };
  const chevronSignRightMap = buildChevronTex('right');
  const chevronSignLeftMap = buildChevronTex('left');

  // 4. Checkered Start/Finish Line
  const chkCanvas = document.createElement('canvas');
  chkCanvas.width = 512;
  chkCanvas.height = 128;
  const kctx = chkCanvas.getContext('2d')!;
  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      kctx.fillStyle = (r + c) % 2 === 0 ? '#d2dae4' : '#181e29';
      kctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const checkeredMap = configureTexture(new THREE.CanvasTexture(chkCanvas), anisotropy, true, 1, 1);

  // 5. Mottled Coastal Hills Terrain Texture (olive grass #48593a, dry scrub #6e6a49, grey-brown rock #66615a)
  const T = 512;
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = T;
  grassCanvas.height = T;
  const gctx = grassCanvas.getContext('2d')!;
  const gImg = gctx.createImageData(T, T);
  for (let y = 0; y < T; y++) {
    const v = y / T;
    for (let x = 0; x < T; x++) {
      const u = x / T;
      const nMacro = periodicFbm(u, v, 4, 4, 17);
      const nRock = periodicFbm(u, v, 6, 3, 211);
      const nFine = hash2(x, y, 419);

      // Base olive grass (72, 89, 58) blended with dry coastal scrub (110, 106, 73)
      const scrubW = Math.max(0, Math.min(1, (nMacro - 0.34) * 2.1));
      let r = 72 + (110 - 72) * scrubW;
      let g = 89 + (106 - 89) * scrubW;
      let b = 58 + (73 - 58) * scrubW;

      // Exposed grey-brown coastal rock (102, 97, 90)
      const rockW = Math.max(0, Math.min(1, (nRock - 0.56) * 2.8));
      r = r + (102 - r) * rockW;
      g = g + (97 - g) * rockW;
      b = b + (90 - b) * rockW;

      // Subtle mineral & grass-blade micro-variation (bright enough to multiply cleanly with vertexColors)
      const mult = 1.48 + (nFine - 0.5) * 0.24 + (nMacro - 0.5) * 0.16;
      const idx = (y * T + x) * 4;
      gImg.data[idx] = Math.max(20, Math.min(238, Math.round(r * mult)));
      gImg.data[idx + 1] = Math.max(20, Math.min(238, Math.round(g * mult)));
      gImg.data[idx + 2] = Math.max(20, Math.min(238, Math.round(b * mult)));
      gImg.data[idx + 3] = 255;
    }
  }
  gctx.putImageData(gImg, 0, 0);
  const grassDirtMap = configureTexture(new THREE.CanvasTexture(grassCanvas), anisotropy, true, 38, 38);

  // 6. Gravel / Dirt Shoulder Texture
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 256;
  shCanvas.height = 256;
  const sctx = shCanvas.getContext('2d')!;
  sctx.fillStyle = '#6c5c48';
  sctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8000; i++) {
    const x = (i * 67) % 256;
    const y = (i * 151) % 256;
    const tone = 82 + (i % 44);
    sctx.fillStyle = `rgb(${tone + 15}, ${tone + 6}, ${tone - 8})`;
    sctx.fillRect(x, y, 2, 2);
  }
  const shoulderMap = configureTexture(new THREE.CanvasTexture(shCanvas), anisotropy, true, 1, 1);

  // 7. Carbon Fiber Weave (sleek dark matte twill)
  const carbCanvas = document.createElement('canvas');
  carbCanvas.width = 64;
  carbCanvas.height = 64;
  const cbctx = carbCanvas.getContext('2d')!;
  cbctx.fillStyle = '#121417';
  cbctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      cbctx.fillStyle = (x + y) % 16 === 0 ? '#1f232b' : '#0e1013';
      cbctx.fillRect(x, y, 4, 4);
      cbctx.fillRect(x + 4, y + 4, 4, 4);
    }
  }
  const carbonMap = configureTexture(new THREE.CanvasTexture(carbCanvas), anisotropy, true, 8, 8);

  // 7b. Dark Honeycomb Mesh Grille
  const meshCanvas = document.createElement('canvas');
  meshCanvas.width = 128;
  meshCanvas.height = 128;
  const mctx = meshCanvas.getContext('2d')!;
  mctx.fillStyle = '#080a0f';
  mctx.fillRect(0, 0, 128, 128);
  mctx.strokeStyle = '#242c38';
  mctx.lineWidth = 2.2;
  const stepX = 16;
  const stepY = 14;
  for (let row = -1; row < 11; row++) {
    for (let col = -1; col < 10; col++) {
      const cx = col * stepX + (row % 2 === 0 ? 0 : stepX * 0.5);
      const cy = row * stepY;
      mctx.beginPath();
      mctx.moveTo(cx, cy - 6);
      mctx.lineTo(cx + 6.5, cy - 2);
      mctx.lineTo(cx + 6.5, cy + 4);
      mctx.lineTo(cx, cy + 8);
      mctx.lineTo(cx - 6.5, cy + 4);
      mctx.lineTo(cx - 6.5, cy - 2);
      mctx.closePath();
      mctx.stroke();
    }
  }
  const meshGrilleMap = configureTexture(new THREE.CanvasTexture(meshCanvas), anisotropy, true, 4, 2);

  // 7c. Brushed Galvanized Corrugated W-Beam Steel Guardrail Texture
  const grCanvas = document.createElement('canvas');
  grCanvas.width = 256;
  grCanvas.height = 128;
  const grCtx = grCanvas.getContext('2d')!;
  const grGrad = grCtx.createLinearGradient(0, 0, 0, 128);
  grGrad.addColorStop(0.0, '#7c8590');
  grGrad.addColorStop(0.16, '#cfd7e0');
  grGrad.addColorStop(0.32, '#8b95a2');
  grGrad.addColorStop(0.50, '#58616c');
  grGrad.addColorStop(0.68, '#8b95a2');
  grGrad.addColorStop(0.84, '#cfd7e0');
  grGrad.addColorStop(1.0, '#69727e');
  grCtx.fillStyle = grGrad;
  grCtx.fillRect(0, 0, 256, 128);
  for (let i = 0; i < 360; i++) {
    const y = (i * 37) % 128;
    grCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.065)' : 'rgba(20,25,30,0.075)';
    grCtx.fillRect(0, y, 256, 1);
  }
  grCtx.fillStyle = 'rgba(40, 48, 56, 0.30)';
  grCtx.fillRect(126, 0, 2, 128);
  for (const bx of [118, 136]) {
    for (const by of [28, 100]) {
      grCtx.fillStyle = '#454e58';
      grCtx.beginPath();
      grCtx.arc(bx, by, 3.2, 0, Math.PI * 2);
      grCtx.fill();
      grCtx.fillStyle = '#b4bdc7';
      grCtx.beginPath();
      grCtx.arc(bx - 0.8, by - 0.8, 1.4, 0, Math.PI * 2);
      grCtx.fill();
    }
  }
  const guardrailMap = configureTexture(new THREE.CanvasTexture(grCanvas), anisotropy, true, 1, 1);

  // 7d. Soft Feathered Tire Skid Mark Ribbon Texture (dual tread ridges, zero sharp borders)
  const skidCanvas = document.createElement('canvas');
  skidCanvas.width = 128;
  skidCanvas.height = 64;
  const skCtx = skidCanvas.getContext('2d')!;
  skCtx.clearRect(0, 0, 128, 64);
  const skGrad = skCtx.createLinearGradient(0, 0, 128, 0);
  skGrad.addColorStop(0.0, 'rgba(8, 10, 14, 0.0)');
  skGrad.addColorStop(0.16, 'rgba(8, 10, 14, 0.56)');
  skGrad.addColorStop(0.28, 'rgba(12, 14, 18, 0.32)');
  skGrad.addColorStop(0.42, 'rgba(8, 10, 14, 0.72)');
  skGrad.addColorStop(0.58, 'rgba(8, 10, 14, 0.72)');
  skGrad.addColorStop(0.72, 'rgba(12, 14, 18, 0.32)');
  skGrad.addColorStop(0.84, 'rgba(8, 10, 14, 0.56)');
  skGrad.addColorStop(1.0, 'rgba(8, 10, 14, 0.0)');
  skCtx.fillStyle = skGrad;
  skCtx.fillRect(0, 0, 128, 64);
  const skidMarkMap = configureTexture(new THREE.CanvasTexture(skidCanvas), anisotropy, true, 1, 1);
  skidMarkMap.wrapS = THREE.ClampToEdgeWrapping;
  skidMarkMap.wrapT = THREE.RepeatWrapping;

  // 8. Soft Radial Contact Shadow
  const shadCanvas = document.createElement('canvas');
  shadCanvas.width = 256;
  shadCanvas.height = 256;
  const shdCtx = shadCanvas.getContext('2d')!;
  const radGrad = shdCtx.createRadialGradient(128, 128, 22, 128, 128, 124);
  radGrad.addColorStop(0, 'rgba(0, 0, 0, 0.84)');
  radGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0.44)');
  radGrad.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
  shdCtx.fillStyle = radGrad;
  shdCtx.fillRect(0, 0, 256, 256);
  const contactShadowMap = configureTexture(new THREE.CanvasTexture(shadCanvas), 1, true, 1, 1);
  contactShadowMap.wrapS = THREE.ClampToEdgeWrapping;
  contactShadowMap.wrapT = THREE.ClampToEdgeWrapping;

  // 9. Multi-Octave FBM Radial Cloud Smoke Sprite (256x256, zero square edges or ring stamps)
  const S = 256;
  const smkCanvas = document.createElement('canvas');
  smkCanvas.width = S;
  smkCanvas.height = S;
  const smCtx = smkCanvas.getContext('2d')!;
  const smImg = smCtx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    const dy = (y / S - 0.5) * 2.0;
    for (let x = 0; x < S; x++) {
      const dx = (x / S - 0.5) * 2.0;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= 0.96) continue;
      // Smooth cubic radial envelope reaching strict 0 well before canvas edges
      const rad = Math.max(0, 1 - dist / 0.95);
      const radialFalloff = rad * rad * (3 - 2 * rad);
      // Multi-octave billowy turbulence
      const cloud = periodicFbm(x / S, y / S, 4, 4, 709);
      const detail = periodicFbm(x / S + 0.31, y / S + 0.17, 7, 3, 919);
      const density = Math.max(0, (cloud * 0.72 + detail * 0.38 - 0.24) * 1.45);
      const alpha = Math.max(0, Math.min(1, radialFalloff * density));
      // Warm sunlit cloud highlight near upper-left of puff
      const shade = Math.round(234 + (0.5 - dy * 0.28 + cloud * 0.22) * 21);
      const idx = (y * S + x) * 4;
      smImg.data[idx] = Math.min(255, shade + 2);
      smImg.data[idx + 1] = Math.min(255, shade);
      smImg.data[idx + 2] = Math.min(255, shade - 4);
      smImg.data[idx + 3] = Math.round(alpha * 255);
    }
  }
  smCtx.putImageData(smImg, 0, 0);
  const smokeParticleMap = configureTexture(new THREE.CanvasTexture(smkCanvas), 1, true, 1, 1);
  smokeParticleMap.wrapS = THREE.ClampToEdgeWrapping;
  smokeParticleMap.wrapT = THREE.ClampToEdgeWrapping;

  // 9b. Soft Exhaust / Nitro Billboard Sprite Texture
  const exfCanvas = document.createElement('canvas');
  exfCanvas.width = 128;
  exfCanvas.height = 128;
  const exCtx = exfCanvas.getContext('2d')!;
  const exGrad = exCtx.createRadialGradient(64, 64, 4, 64, 64, 58);
  exGrad.addColorStop(0.0, 'rgba(235, 250, 255, 0.95)');
  exGrad.addColorStop(0.28, 'rgba(56, 189, 248, 0.72)');
  exGrad.addColorStop(0.62, 'rgba(14, 165, 233, 0.24)');
  exGrad.addColorStop(1.0, 'rgba(14, 165, 233, 0.0)');
  exCtx.fillStyle = exGrad;
  exCtx.fillRect(0, 0, 128, 128);
  const exhaustFlameMap = configureTexture(new THREE.CanvasTexture(exfCanvas), 1, true, 1, 1);
  exhaustFlameMap.wrapS = THREE.ClampToEdgeWrapping;
  exhaustFlameMap.wrapT = THREE.ClampToEdgeWrapping;

  // 10. Spark Star Texture
  const spkCanvas = document.createElement('canvas');
  spkCanvas.width = 64;
  spkCanvas.height = 64;
  const spCtx = spkCanvas.getContext('2d')!;
  const spGrad = spCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  spGrad.addColorStop(0, 'rgba(255, 255, 240, 1)');
  spGrad.addColorStop(0.35, 'rgba(255, 190, 50, 0.85)');
  spGrad.addColorStop(1, 'rgba(255, 90, 0, 0.0)');
  spCtx.fillStyle = spGrad;
  spCtx.fillRect(0, 0, 64, 64);
  const sparkParticleMap = configureTexture(new THREE.CanvasTexture(spkCanvas), 1, true, 1, 1);
  sparkParticleMap.wrapS = THREE.ClampToEdgeWrapping;
  sparkParticleMap.wrapT = THREE.ClampToEdgeWrapping;

  // 11. Weathered Cast Concrete Slab Texture (panel seams, tie-rod holes, subtle grit)
  const C = 512;
  const concCanvas = document.createElement('canvas');
  concCanvas.width = C;
  concCanvas.height = C;
  const cnCtx = concCanvas.getContext('2d')!;
  const cnImg = cnCtx.createImageData(C, C);
  for (let y = 0; y < C; y++) {
    const v = y / C;
    for (let x = 0; x < C; x++) {
      const u = x / C;
      const macro = periodicFbm(u, v, 4, 3, 607);
      const grit = hash2(x >> 1, y >> 1, 821);
      const fine = hash2(x, y, 977);
      const streak = periodicNoise(u, v * 0.25, 8, 1213) * 0.14;
      const base = 92 + (macro - 0.5) * 28 + (grit - 0.5) * 14 + (fine - 0.5) * 10 - streak * 26;
      const idx = (y * C + x) * 4;
      cnImg.data[idx] = Math.max(42, Math.min(158, Math.round(base + 2)));
      cnImg.data[idx + 1] = Math.max(44, Math.min(160, Math.round(base + 1)));
      cnImg.data[idx + 2] = Math.max(48, Math.min(166, Math.round(base - 2)));
      cnImg.data[idx + 3] = 255;
    }
  }
  cnCtx.putImageData(cnImg, 0, 0);
  // Subtle cast panel seams & tie-rod pinholes
  cnCtx.strokeStyle = 'rgba(22, 26, 32, 0.42)';
  cnCtx.lineWidth = 3;
  for (const s of [0, 256]) {
    cnCtx.beginPath();
    cnCtx.moveTo(s, 0);
    cnCtx.lineTo(s, C);
    cnCtx.stroke();
    cnCtx.beginPath();
    cnCtx.moveTo(0, s);
    cnCtx.lineTo(C, s);
    cnCtx.stroke();
  }
  cnCtx.fillStyle = 'rgba(24, 28, 34, 0.48)';
  for (const px of [36, 220, 292, 476]) {
    for (const py of [36, 220, 292, 476]) {
      cnCtx.beginPath();
      cnCtx.arc(px, py, 3.2, 0, Math.PI * 2);
      cnCtx.fill();
    }
  }
  const concreteMap = configureTexture(new THREE.CanvasTexture(concCanvas), anisotropy, true, 1, 1);

  // 12. Bolted Industrial Steel Deck / Diamond-Plate Texture
  const G = 256;
  const grtCanvas = document.createElement('canvas');
  grtCanvas.width = G;
  grtCanvas.height = G;
  const gtCtx = grtCanvas.getContext('2d')!;
  gtCtx.fillStyle = '#2d3540';
  gtCtx.fillRect(0, 0, G, G);
  // Brushed metallic steel bands
  for (let y = 0; y < G; y += 2) {
    const tone = 38 + Math.round((hash2(y, 13, 307) - 0.5) * 14);
    gtCtx.fillStyle = `rgb(${tone}, ${tone + 7}, ${tone + 14})`;
    gtCtx.fillRect(0, y, G, 2);
  }
  // Subtle deck panel joints
  gtCtx.strokeStyle = 'rgba(12, 16, 22, 0.62)';
  gtCtx.lineWidth = 3;
  gtCtx.strokeRect(2, 2, G - 4, G - 4);
  gtCtx.beginPath();
  gtCtx.moveTo(G / 2, 0);
  gtCtx.lineTo(G / 2, G);
  gtCtx.stroke();
  // Diagonal diamond treads
  gtCtx.fillStyle = 'rgba(148, 163, 184, 0.16)';
  for (let y = 16; y < G; y += 24) {
    for (let x = 16; x < G; x += 24) {
      gtCtx.save();
      gtCtx.translate(x, y);
      gtCtx.rotate(((x + y) / 24) % 2 === 0 ? Math.PI / 4 : -Math.PI / 4);
      gtCtx.fillRect(-5, -1.6, 10, 3.2);
      gtCtx.restore();
    }
  }
  // Corner hex bolts
  gtCtx.fillStyle = '#64748b';
  for (const bx of [14, 114, 142, 242]) {
    for (const by of [14, 242]) {
      gtCtx.beginPath();
      gtCtx.arc(bx, by, 3.5, 0, Math.PI * 2);
      gtCtx.fill();
    }
  }
  const steelGrateMap = configureTexture(new THREE.CanvasTexture(grtCanvas), anisotropy, true, 1, 1);

  // 13. Painted Industrial Chevron Launch-Lip Safety Texture
  const L = 512;
  const chvCanvas = document.createElement('canvas');
  chvCanvas.width = L;
  chvCanvas.height = 128;
  const chvCtx = chvCanvas.getContext('2d')!;
  chvCtx.fillStyle = '#181c24';
  chvCtx.fillRect(0, 0, L, 128);
  chvCtx.fillStyle = '#f59e0b';
  const stripeW = 48;
  for (let x = -128; x < L + 128; x += stripeW * 2) {
    chvCtx.beginPath();
    chvCtx.moveTo(x, 0);
    chvCtx.lineTo(x + stripeW, 0);
    chvCtx.lineTo(x + stripeW + 64, 128);
    chvCtx.lineTo(x + 64, 128);
    chvCtx.closePath();
    chvCtx.fill();
  }
  // Scuffed tire grime & subtle wear across hazard paint
  for (let i = 0; i < 1400; i++) {
    const px = hash2(i, 7, 443) * L;
    const py = hash2(i, 19, 613) * 128;
    chvCtx.fillStyle = i % 3 === 0 ? 'rgba(18, 22, 28, 0.24)' : 'rgba(255, 255, 255, 0.08)';
    chvCtx.fillRect(px, py, 3, 2);
  }
  const launchChevronMap = configureTexture(new THREE.CanvasTexture(chvCanvas), anisotropy, true, 2, 1);

  // 14. Wet/Scuffed Foundry Asphalt Roughness Map (linear data map: dark = glossy wet patch, bright = dry grit)
  const W = 512;
  const wrCanvas = document.createElement('canvas');
  wrCanvas.width = W;
  wrCanvas.height = W;
  const wrCtx = wrCanvas.getContext('2d')!;
  const wrImg = wrCtx.createImageData(W, W);
  for (let y = 0; y < W; y++) {
    const v = y / W;
    for (let x = 0; x < W; x++) {
      const u = x / W;
      const puddle = periodicFbm(u, v, 3, 4, 1019);
      const scuff = periodicFbm(u * 2, v * 0.5, 4, 3, 1301);
      const grit = hash2(x, y, 1511);
      // Dry base ~0.82 (210), wet mirror-like patches drop smoothly to ~0.22 (56)
      const wetFactor = Math.max(0, Math.min(1, (puddle - 0.54) * 4.2));
      const rVal = Math.max(46, Math.min(242, Math.round(212 - wetFactor * 154 - (scuff - 0.5) * 32 + (grit - 0.5) * 18)));
      const idx = (y * W + x) * 4;
      wrImg.data[idx] = rVal;
      wrImg.data[idx + 1] = rVal;
      wrImg.data[idx + 2] = rVal;
      wrImg.data[idx + 3] = 255;
    }
  }
  wrCtx.putImageData(wrImg, 0, 0);
  const foundryAsphaltRoughnessMap = configureTexture(new THREE.CanvasTexture(wrCanvas), anisotropy, false, 6, 6);

  // 15. Procedural Cross-Drilled Brushed Steel Brake Rotor Texture (radial anisotropy + cooling slots)
  const R = 256;
  const rotCanvas = document.createElement('canvas');
  rotCanvas.width = R;
  rotCanvas.height = R;
  const rtCtx = rotCanvas.getContext('2d')!;
  const rc = R / 2;
  rtCtx.fillStyle = '#5c6674';
  rtCtx.fillRect(0, 0, R, R);
  // Concentric brushed steel rotor face rings
  for (let rad = 32; rad < rc; rad += 1.5) {
    const shade = 112 + Math.round(Math.sin(rad * 1.1) * 14 + (hash2(Math.round(rad), 9, 271) - 0.5) * 18);
    rtCtx.strokeStyle = `rgb(${shade}, ${shade + 4}, ${shade + 10})`;
    rtCtx.lineWidth = 1.6;
    rtCtx.beginPath();
    rtCtx.arc(rc, rc, rad, 0, Math.PI * 2);
    rtCtx.stroke();
  }
  // Dark center hat
  const hatGrad = rtCtx.createRadialGradient(rc, rc, 8, rc, rc, 58);
  hatGrad.addColorStop(0, '#1e2229');
  hatGrad.addColorStop(0.82, '#2a303a');
  hatGrad.addColorStop(1, '#485261');
  rtCtx.fillStyle = hatGrad;
  rtCtx.beginPath();
  rtCtx.arc(rc, rc, 58, 0, Math.PI * 2);
  rtCtx.fill();
  // Cross-drilled ventilation holes along 12 curved vanes
  rtCtx.fillStyle = '#0f1318';
  for (let a = 0; a < 12; a++) {
    const baseAngle = (a * Math.PI * 2) / 12;
    for (let h = 0; h < 4; h++) {
      const dist = 68 + h * 13.5;
      const ang = baseAngle + h * 0.085;
      const hx = rc + Math.cos(ang) * dist;
      const hy = rc + Math.sin(ang) * dist;
      rtCtx.beginPath();
      rtCtx.arc(hx, hy, 2.7, 0, Math.PI * 2);
      rtCtx.fill();
    }
  }
  const brakeRotorMap = configureTexture(new THREE.CanvasTexture(rotCanvas), anisotropy, true, 1, 1);
  brakeRotorMap.wrapS = THREE.ClampToEdgeWrapping;
  brakeRotorMap.wrapT = THREE.ClampToEdgeWrapping;

  // 16. Subtle Performance Tire Tread & Sidewall Texture
  const TR = 256;
  const tireCanvas = document.createElement('canvas');
  tireCanvas.width = TR;
  tireCanvas.height = TR;
  const trCtx = tireCanvas.getContext('2d')!;
  trCtx.fillStyle = '#181b21';
  trCtx.fillRect(0, 0, TR, TR);
  // Subtle micro-rubber grain
  for (let i = 0; i < 4200; i++) {
    const px = hash2(i, 3, 911) * TR;
    const py = hash2(i, 17, 353) * TR;
    const v = 18 + Math.round(hash2(i, 29, 719) * 18);
    trCtx.fillStyle = `rgb(${v},${v + 1},${v + 3})`;
    trCtx.fillRect(px, py, 2, 2);
  }
  // Circumferential rain grooves across center tread band
  trCtx.fillStyle = '#0a0c10';
  for (const gx of [78, 108, 148, 178]) {
    trCtx.fillRect(gx, 0, 8, TR);
  }
  // Diagonal shoulder sipes
  trCtx.strokeStyle = '#0c0e12';
  trCtx.lineWidth = 4;
  for (let y = -TR; y < TR * 2; y += 22) {
    trCtx.beginPath();
    trCtx.moveTo(0, y);
    trCtx.lineTo(74, y + 18);
    trCtx.moveTo(TR, y);
    trCtx.lineTo(TR - 74, y + 18);
    trCtx.stroke();
  }
  const tireTreadMap = configureTexture(new THREE.CanvasTexture(tireCanvas), anisotropy, true, 1, 6);

  return {
    asphaltMap,
    asphaltNormalMap,
    asphaltRoughnessMap,
    curbMap,
    chevronSignRightMap,
    chevronSignLeftMap,
    checkeredMap,
    grassDirtMap,
    shoulderMap,
    carbonMap,
    meshGrilleMap,
    guardrailMap,
    skidMarkMap,
    contactShadowMap,
    smokeParticleMap,
    exhaustFlameMap,
    sparkParticleMap,
    concreteMap,
    steelGrateMap,
    launchChevronMap,
    foundryAsphaltRoughnessMap,
    brakeRotorMap,
    tireTreadMap,
    dispose: () => {
      asphaltMap.dispose();
      asphaltNormalMap.dispose();
      asphaltRoughnessMap.dispose();
      curbMap.dispose();
      chevronSignRightMap.dispose();
      chevronSignLeftMap.dispose();
      checkeredMap.dispose();
      grassDirtMap.dispose();
      shoulderMap.dispose();
      carbonMap.dispose();
      meshGrilleMap.dispose();
      guardrailMap.dispose();
      skidMarkMap.dispose();
      contactShadowMap.dispose();
      smokeParticleMap.dispose();
      exhaustFlameMap.dispose();
      sparkParticleMap.dispose();
      concreteMap.dispose();
      steelGrateMap.dispose();
      launchChevronMap.dispose();
      foundryAsphaltRoughnessMap.dispose();
      brakeRotorMap.dispose();
      tireTreadMap.dispose();
    },
  };
}
