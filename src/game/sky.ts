import * as THREE from 'three';

export function createSkyDome(
  skyColor = 0x5c89b8,
  horizonColor = 0xe6d8c3,
  groundColor = 0x625f57,
  radius = 1650,
  sunDirection = new THREE.Vector3(0.55, 0.26, 0.79),
  isNight = false
): THREE.Mesh {
  const vertexShader = `
    varying vec3 vDir;
    void main() {
      vDir = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const fragmentShader = `
    uniform vec3 topColor;
    uniform vec3 midColor;
    uniform vec3 horizonColor;
    uniform vec3 hazeColor;
    uniform vec3 groundColor;
    uniform vec3 sunDir;
    uniform vec3 sunColor;
    uniform float exponent;
    uniform float isNight;
    varying vec3 vDir;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
    }

    float hash3(vec3 p) {
      p = fract(p * 0.3183099 + 0.1);
      p *= 17.0;
      return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
      );
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
      for (int i = 0; i < 5; i++) {
        v += a * noise(p);
        p = rot * p * 2.03 + vec2(13.7, 7.1);
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 dir = normalize(vDir);
      vec3 sDir = normalize(sunDir);
      float h = dir.y;
      vec3 col;

      if (h >= 0.0) {
        if (isNight > 0.5) {
          // Deep midnight indigo/slate sky with subtle horizon glow
          float tBand = smoothstep(0.0, 0.14, h);
          float tLow = smoothstep(0.06, 0.38, h);
          float tHigh = pow(clamp(h, 0.0, 1.0), 0.72);

          col = mix(hazeColor, horizonColor, tBand);
          col = mix(col, midColor, tLow);
          col = mix(col, topColor, tHigh);

          // Soft cool moonlight scattering + crisp moon disc
          float moonAmt = max(dot(dir, sDir), 0.0);
          float moonHalo = pow(moonAmt, 14.0) * 0.18 + pow(moonAmt, 64.0) * 0.28;
          float moonDisc = smoothstep(0.9980, 0.9994, moonAmt) * 0.85;
          col += sunColor * (moonHalo + moonDisc);

          // Crisp procedural starfield above the horizon haze
          if (h > 0.04) {
            vec3 sp = dir * 185.0;
            vec3 cell = floor(sp);
            vec3 local = fract(sp) - 0.5;
            float rnd = hash3(cell);
            if (rnd > 0.962) {
              vec3 jitter = vec3(hash3(cell + 11.3), hash3(cell + 27.1), hash3(cell + 41.7)) - 0.5;
              float dist = length(local - jitter * 0.55);
              float brightness = smoothstep(0.18, 0.02, dist) * smoothstep(0.04, 0.22, h);
              float tint = hash3(cell + 5.7);
              vec3 starCol = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.95, 0.85), tint);
              col += starCol * brightness * (0.45 + 0.55 * fract(rnd * 97.3));
            }
          }

          // Subtle midnight haze clouds catching cool moonlight
          if (h > 0.03) {
            vec2 uvCloud = dir.xz / (h + 0.24) * 1.45;
            float nc = fbm(uvCloud * vec2(0.9, 1.35) + vec2(3.1, -2.2));
            float cloudAlpha = smoothstep(0.54, 0.82, nc) *
                               smoothstep(0.03, 0.18, h) *
                               (1.0 - smoothstep(0.55, 0.95, h)) * 0.22;
            vec3 cCol = mix(vec3(0.06, 0.09, 0.16), vec3(0.18, 0.24, 0.36), pow(moonAmt, 2.0) * 0.7 + 0.2);
            col = mix(col, cCol, cloudAlpha);
          }
        } else {
          // Golden-hour coastal atmosphere: dusty peach-gold haze -> pale coastal mist -> cerulean zenith
          float tBand = smoothstep(0.0, 0.085, h);
          float tLow = smoothstep(0.04, 0.28, h);
          float tHigh = pow(clamp(h, 0.0, 1.0), exponent);

          col = mix(hazeColor, horizonColor, tBand);
          col = mix(col, midColor, tLow);
          col = mix(col, topColor, tHigh);

          // Warm Mie forward-scattering golden glow near the sun & horizon band
          float sunAmt = max(dot(dir, sDir), 0.0);
          float horizonWrap = 1.0 - smoothstep(0.02, 0.55, h);
          float mieWide = pow(sunAmt, 3.5) * 0.28 * horizonWrap;
          float mieMid = pow(sunAmt, 16.0) * 0.22;
          float haloTight = pow(sunAmt, 64.0) * 0.34;
          float sunCore = smoothstep(0.9972, 0.9994, sunAmt) * 0.88;
          col += sunColor * (mieWide + mieMid + haloTight + sunCore);

          // Two-layer wispy golden-hour cirrus & high coastal stratocumulus clouds
          if (h > 0.025) {
            vec2 uvHigh = dir.xz / (h + 0.20) * 1.35;
            float nHigh = fbm(uvHigh * vec2(0.85, 1.55) + vec2(2.4, -1.3));
            float wisps = smoothstep(0.50, 0.80, nHigh) *
                          smoothstep(0.03, 0.18, h) *
                          (1.0 - smoothstep(0.60, 0.96, h));

            vec2 uvLow = dir.xz / (h + 0.14) * 2.15;
            float nLow = fbm(uvLow * vec2(1.2, 0.72) + vec2(-5.2, 3.8));
            float puffs = smoothstep(0.58, 0.86, nLow) *
                          smoothstep(0.025, 0.14, h) *
                          (1.0 - smoothstep(0.32, 0.68, h));

            vec3 cloudShadow = mix(vec3(0.68, 0.72, 0.78), vec3(0.88, 0.82, 0.74), pow(sunAmt, 1.4));
            vec3 cloudLit = mix(vec3(0.95, 0.90, 0.83), vec3(1.0, 0.90, 0.72), pow(sunAmt, 2.2));
            vec3 cloudCol = mix(cloudShadow, cloudLit, smoothstep(0.45, 0.78, nHigh + pow(sunAmt, 2.0) * 0.22));
            col = mix(col, cloudCol, clamp(wisps * 0.36 + puffs * 0.26, 0.0, 0.56));
          }
        }
      } else {
        // Blend cleanly below the horizon into the matched fog color so seams never show
        col = mix(hazeColor, groundColor, pow(clamp(-h, 0.0, 1.0), 0.5));
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const top = new THREE.Color(isNight ? 0x050914 : skyColor);
  const horizon = new THREE.Color(isNight ? 0x152238 : horizonColor);
  const haze = new THREE.Color(isNight ? 0x0c1322 : 0xdcd4c6);
  const mid = horizon.clone().lerp(top, isNight ? 0.55 : 0.44);
  const ground = new THREE.Color(isNight ? 0x080d17 : groundColor);

  const uniforms = {
    topColor: { value: top },
    midColor: { value: mid },
    horizonColor: { value: horizon },
    hazeColor: { value: haze },
    groundColor: { value: ground },
    sunDir: { value: sunDirection.clone().normalize() },
    sunColor: { value: new THREE.Color(isNight ? 0xcad8ff : 0xffe4b5) },
    exponent: { value: 0.64 },
    isNight: { value: isNight ? 1.0 : 0.0 },
  };

  const geometry = new THREE.SphereGeometry(radius, 48, 28);
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
  });

  return new THREE.Mesh(geometry, material);
}
