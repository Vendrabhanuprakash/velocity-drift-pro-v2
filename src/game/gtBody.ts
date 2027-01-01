import * as THREE from 'three';

/** Original Veloce S7 GT-R body, in metres; +Z is forward. Wheelbase and
 * attachment points intentionally stay compatible with the game physics rig. */
export interface GtBodyStation {
  z: number;
  halfW: number;
  shoulderY: number;
  centerY: number;
  midW: number;
  midY: number;
  sillW: number;
  underY: number;
  domeLift: number;
}
export const GT_BODY_STATIONS: GtBodyStation[] = [
  { z:-2.22, halfW:.88, shoulderY:.72, centerY:.74, midW:.91, midY:.48, sillW:.83, underY:.23, domeLift:0 },
  { z:-2.02, halfW:1.01, shoulderY:.83, centerY:.80, midW:1.00, midY:.52, sillW:.86, underY:.20, domeLift:.006 },
  { z:-1.70, halfW:1.08, shoulderY:.92, centerY:.84, midW:1.04, midY:.58, sillW:.81, underY:.19, domeLift:.008 },
  { z:-1.30, halfW:1.10, shoulderY:.96, centerY:.84, midW:1.05, midY:.60, sillW:.75, underY:.19, domeLift:.006 },
  { z:-.86, halfW:1.02, shoulderY:.88, centerY:.81, midW:.94, midY:.55, sillW:.84, underY:.18, domeLift:.005 },
  { z:-.44, halfW:.94, shoulderY:.83, centerY:.78, midW:.85, midY:.52, sillW:.89, underY:.17, domeLift:0 },
  { z:.05, halfW:.92, shoulderY:.81, centerY:.77, midW:.84, midY:.49, sillW:.91, underY:.17, domeLift:0 },
  { z:.52, halfW:.97, shoulderY:.81, centerY:.76, midW:.90, midY:.49, sillW:.87, underY:.17, domeLift:.009 },
  { z:.94, halfW:1.04, shoulderY:.84, centerY:.735, midW:.98, midY:.51, sillW:.82, underY:.18, domeLift:.035 },
  { z:1.34, halfW:1.07, shoulderY:.86, centerY:.70, midW:1.03, midY:.52, sillW:.76, underY:.18, domeLift:.040 },
  { z:1.78, halfW:1.03, shoulderY:.73, centerY:.60, midW:1.01, midY:.43, sillW:.88, underY:.18, domeLift:.025 },
  { z:2.10, halfW:.94, shoulderY:.56, centerY:.485, midW:.96, midY:.35, sillW:.85, underY:.18, domeLift:.010 },
  { z:2.29, halfW:.77, shoulderY:.44, centerY:.405, midW:.81, midY:.29, sillW:.76, underY:.18, domeLift:0 },
];

const AXLES = [{ z:1.34, y:.405, radius:.424 }, { z:-1.30, y:.420, radius:.447 }];
export function gtWheelArchHeight(z: number): number {
  let height = 0;
  for (const wheel of AXLES) {
    const dz = z - wheel.z;
    if (Math.abs(dz) < wheel.radius) height = Math.max(height, wheel.y + Math.sqrt(wheel.radius ** 2 - dz ** 2));
  }
  return height;
}

/** Construct the full closed body from compound-curved transverse sections.
 * Unlike a box or a dented solid, lower outer skin follows circular wheel
 * openings; recessed inner sections keep the tyre and suspension clear. */
export function createGtBodyGeometry(): THREE.BufferGeometry {
  const stations = GT_BODY_STATIONS;
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const steps = 100, half = 16, ring = half * 2 + 1;
  const lerp = THREE.MathUtils.lerp;
  const curves = [
    stations.map(s=>new THREE.Vector3(s.halfW,s.shoulderY,s.z)),
    stations.map(s=>new THREE.Vector3(s.midW,s.midY,s.z)),
    stations.map(s=>new THREE.Vector3(s.sillW,s.underY,s.z)),
    stations.map(s=>new THREE.Vector3(s.centerY,s.domeLift,s.z)),
  ].map(points=>new THREE.CatmullRomCurve3(points,false,'centripetal'));
  const [top,mid,bot,center] = curves.map(()=>new THREE.Vector3());

  for(let i=0;i<=steps;i++){
    const t=i/steps;
    curves[0].getPoint(t,top); curves[1].getPoint(t,mid); curves[2].getPoint(t,bot); curves[3].getPoint(t,center);
    const [w,sy,z]=[top.x,top.y,top.z], [mw,my]=[mid.x,mid.y], [sw,uy]=[bot.x,bot.y], [cy,dome]=[center.x,center.y];
    const x=[0,sw*.50,sw*.84,sw*.98,lerp(sw,mw,.36),lerp(sw,mw,.78),mw,lerp(mw,w,.45)+.016,lerp(mw,w,.84)+.022,w,w*.95,w*.84,w*.68,w*.50,w*.30,w*.13,0];
    const y=[uy,uy,uy+.008,uy+.025,lerp(uy+.025,my,.30),lerp(uy+.025,my,.68),my,lerp(my,sy,.34),lerp(my,sy,.66),lerp(my,sy,.88),sy,lerp(sy,cy,.14)+dome*.15,lerp(sy,cy,.38)+dome*.25,lerp(sy,cy,.64)+dome*.55,lerp(sy,cy,.86)+dome*.92,lerp(sy,cy,.97)+dome,cy+dome];
    const arch = gtWheelArchHeight(z);
    if (arch > 0) {
      // Keep the wheel-well ceiling inside the fender and roll the lower skin
      // inboard; the visible opening remains a true arch rather than a bulge.
      const archY=Math.min(sy-.015,arch);
      for(let k=2;k<=9;k++){
        const weight = k===2 ? .5 : 1;
        const oldY=y[k];
        y[k]=lerp(oldY,lerp(archY,sy,Math.max(0,(oldY-uy)/(sy-uy))),weight);
        if(k<=3) x[k]=lerp(x[k],Math.min(x[k],.58+(k-2)*.07),weight);
      }
    }
    const rearCurve=z < -1.8 ? ((-1.8-z)/.42)**2*.12 : 0;
    const frontCurve=z > 1.78 ? ((z-1.78)/.51)**2*.14 : 0;
    for(let j=0;j<ring;j++){
      const left=j<=half, k=left?j:ring-1-j, nx=Math.min(1,x[k]/w);
      positions.push((left?-1:1)*x[k],y[k],z+(rearCurve-frontCurve)*nx*nx);
      uvs.push(j/(ring-1),t);
    }
  }
  for(let i=0;i<steps;i++) for(let j=0;j<ring-1;j++){
    const a=i*ring+j,b=a+ring,c=b+1,d=a+1;
    indices.push(a,b,d,b,c,d);
  }
  // The start and end of each ring are the same underbody centre vertex;
  // endpoints are intentionally duplicated for the UV seam, but the body closes.
  const rear=positions.length/3;
  positions.push(0,.48,stations[0].z-.005); uvs.push(.5,0);
  const front=positions.length/3;
  positions.push(0,.32,stations.at(-1)!.z+.005); uvs.push(.5,1);
  for(let j=0;j<ring-1;j++){
    indices.push(rear,j+1,j,front,steps*ring+j,steps*ring+j+1);
  }
  const mesh=new THREE.BufferGeometry();
  mesh.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  mesh.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
  mesh.setIndex(indices); mesh.computeVertexNormals(); mesh.computeBoundingBox();
  return mesh;
}
