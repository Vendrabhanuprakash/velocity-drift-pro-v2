import * as THREE from 'three';

export function createSkyDome(
  skyColor = 0x5c89b8,
  horizonColor = 0xe6d8c3,
  groundColor = 0x625f57,
  radius = 1650,
  sunDirection = new THREE.Vector3(0.55, 0.26, 0.79)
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
    varying vec3 vDir;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
      } else {
        // Blend cleanly below the horizon into the matched fog color so seams never show
        col = mix(hazeColor, groundColor, pow(clamp(-h, 0.0, 1.0), 0.5));
      }

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  const top = new THREE.Color(skyColor);
  const horizon = new THREE.Color(horizonColor);
  const haze = new THREE.Color(0xdcd4c6);
  const mid = horizon.clone().lerp(top, 0.44);
  const ground = new THREE.Color(groundColor);

  const uniforms = {
    topColor: { value: top },
    midColor: { value: mid },
    horizonColor: { value: horizon },
    hazeColor: { value: haze },
    groundColor: { value: ground },
    sunDir: { value: sunDirection.clone().normalize() },
    sunColor: { value: new THREE.Color(0xffe4b5) },
    exponent: { value: 0.64 },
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
