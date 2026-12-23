import * as THREE from 'three';

export function createSkyDome(skyColor: number): THREE.Mesh {
  const vertexShader = `
    varying vec3 vWorldPosition;
    void main() {
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPosition.xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;

  const fragmentShader = `
    uniform vec3 topColor;
    uniform vec3 bottomColor;
    uniform float offset;
    uniform float exponent;
    varying vec3 vWorldPosition;
    void main() {
      float h = normalize(vWorldPosition + offset).y;
      gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), exponent), 0.0)), 1.0);
    }
  `;

  const topColor = new THREE.Color(skyColor);
  const bottomColor = new THREE.Color(skyColor).lerp(new THREE.Color(0xffffff), 0.4);

  const uniforms = {
    topColor: { value: topColor },
    bottomColor: { value: bottomColor },
    offset: { value: 400 },
    exponent: { value: 0.6 }
  };

  const geometry = new THREE.SphereGeometry(1500, 32, 15);
  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    side: THREE.BackSide
  });

  return new THREE.Mesh(geometry, material);
}
