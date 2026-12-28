import * as THREE from 'three';

export type TrafficVehicleKind = 'sedan' | 'suv' | 'van' | 'box_truck' | 'pickup';

export interface SharedTrafficAssets {
  wheelGeo: THREE.CylinderGeometry;
  wheelMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  darkTrimMat: THREE.MeshStandardMaterial;
  headMat: THREE.MeshStandardMaterial;
  tailMat: THREE.MeshStandardMaterial;
  cargoWhiteMat: THREE.MeshStandardMaterial;
  disposables: Array<{ dispose: () => void }>;
}

export function createSharedTrafficAssets(isNight: boolean): SharedTrafficAssets {
  const wheelGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.24, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9, metalness: 0.1 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.14, metalness: 0.85 });
  const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.72, metalness: 0.2 });
  const headMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xe0f2fe,
    emissiveIntensity: isNight ? 3.2 : 1.0,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xff2222,
    emissive: 0xff1111,
    emissiveIntensity: isNight ? 2.8 : 1.1,
  });
  const cargoWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55, metalness: 0.15 });

  return {
    wheelGeo,
    wheelMat,
    glassMat,
    darkTrimMat,
    headMat,
    tailMat,
    cargoWhiteMat,
    disposables: [wheelGeo, wheelMat, glassMat, darkTrimMat, headMat, tailMat, cargoWhiteMat],
  };
}

/**
 * Builds recognizable, lightweight multi-part traffic vehicle silhouettes
 * (Sedan, SUV, Van, Box Truck, Pickup) reusing shared materials & wheel geometries.
 */
export function buildTrafficVehicleMesh(
  kind: TrafficVehicleKind,
  colorHex: number,
  assets: SharedTrafficAssets
): { group: THREE.Group; disposables: Array<{ dispose: () => void }>; halfLength: number } {
  const g = new THREE.Group();
  const localDisposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    localDisposables.push(item);
    return item;
  };

  const paintMat = track(
    new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.36,
      metalness: 0.42,
    })
  );

  const addBox = (
    w: number,
    h: number,
    l: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material
  ) => {
    const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, l)), mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };

  const addWheels = (halfTrack: number, frontZ: number, rearZ: number, scale = 1) => {
    for (const [wx, wz] of [
      [-halfTrack, frontZ],
      [halfTrack, frontZ],
      [-halfTrack, rearZ],
      [halfTrack, rearZ],
    ]) {
      const w = new THREE.Mesh(assets.wheelGeo, assets.wheelMat);
      w.position.set(wx, 0.34 * scale, wz);
      w.scale.setScalar(scale);
      g.add(w);
    }
  };

  const addLamps = (halfWidth: number, frontZ: number, rearZ: number, h: number) => {
    for (const side of [-halfWidth, halfWidth]) {
      addBox(0.34, 0.14, 0.08, side, h, frontZ, assets.headMat);
      addBox(0.36, 0.14, 0.08, side, h + 0.04, rearZ, assets.tailMat);
    }
  };

  let halfLength = 2.15;

  if (kind === 'sedan') {
    // Lower chassis, sculpted hood/trunk, sloped greenhouse, bumpers
    addBox(1.88, 0.52, 4.25, 0, 0.56, 0, paintMat);
    addBox(1.92, 0.16, 4.35, 0, 0.34, 0, assets.darkTrimMat);
    addBox(1.62, 0.50, 2.05, 0, 1.05, -0.1, paintMat);
    addBox(1.66, 0.38, 1.72, 0, 1.06, -0.1, assets.glassMat);
    // Side mirrors
    addBox(0.18, 0.11, 0.14, -1.0, 0.92, 0.62, paintMat);
    addBox(0.18, 0.11, 0.14, 1.0, 0.92, 0.62, paintMat);
    addWheels(0.92, 1.32, -1.32, 0.95);
    addLamps(0.66, 2.14, -2.14, 0.60);
    halfLength = 2.18;
  } else if (kind === 'suv') {
    addBox(1.98, 0.66, 4.55, 0, 0.72, 0, paintMat);
    addBox(2.02, 0.18, 4.65, 0, 0.40, 0, assets.darkTrimMat);
    addBox(1.78, 0.68, 3.05, 0, 1.36, -0.45, paintMat);
    addBox(1.82, 0.46, 2.65, 0, 1.38, -0.45, assets.glassMat);
    // Roof rails
    addBox(0.08, 0.06, 2.55, -0.72, 1.73, -0.5, assets.darkTrimMat);
    addBox(0.08, 0.06, 2.55, 0.72, 1.73, -0.5, assets.darkTrimMat);
    addWheels(0.98, 1.42, -1.42, 1.12);
    addLamps(0.72, 2.30, -2.30, 0.76);
    halfLength = 2.34;
  } else if (kind === 'van') {
    addBox(2.02, 1.46, 4.85, 0, 1.16, -0.1, paintMat);
    addBox(2.06, 0.2, 4.95, 0, 0.40, -0.05, assets.darkTrimMat);
    // Sloped front nose & windshield
    addBox(1.98, 0.68, 0.85, 0, 0.78, 2.45, paintMat);
    addBox(1.78, 0.56, 0.12, 0, 1.42, 2.34, assets.glassMat);
    // Side windows
    addBox(2.06, 0.46, 1.05, 0, 1.42, 1.55, assets.glassMat);
    addWheels(1.0, 1.65, -1.55, 1.08);
    addLamps(0.72, 2.88, -2.54, 0.68);
    halfLength = 2.75;
  } else if (kind === 'box_truck') {
    // Cab
    addBox(2.12, 1.52, 1.95, 0, 1.24, 2.25, paintMat);
    addBox(2.18, 0.22, 6.2, 0, 0.52, -0.1, assets.darkTrimMat);
    addBox(1.92, 0.62, 0.12, 0, 1.55, 3.24, assets.glassMat);
    // Tall cargo box
    addBox(2.38, 2.48, 4.65, 0, 2.04, -0.95, assets.cargoWhiteMat);
    addBox(2.42, 0.12, 4.7, 0, 3.28, -0.95, assets.darkTrimMat);
    addWheels(1.06, 2.15, -1.95, 1.26);
    addLamps(0.82, 3.24, -3.28, 0.72);
    halfLength = 3.35;
  } else {
    // Pickup truck
    addBox(1.98, 0.62, 4.95, 0, 0.70, 0, paintMat);
    addBox(2.02, 0.18, 5.05, 0, 0.40, 0, assets.darkTrimMat);
    // Front crew cab
    addBox(1.78, 0.68, 1.92, 0, 1.32, 0.45, paintMat);
    addBox(1.82, 0.46, 1.55, 0, 1.34, 0.48, assets.glassMat);
    // Open dark bed liner in rear
    addBox(1.72, 0.18, 2.05, 0, 1.00, -1.35, assets.darkTrimMat);
    addWheels(0.98, 1.62, -1.55, 1.12);
    addLamps(0.72, 2.50, -2.50, 0.74);
    halfLength = 2.55;
  }

  return { group: g, disposables: localDisposables, halfLength };
}
