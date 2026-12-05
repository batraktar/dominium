// The relief model: Zakarpattia with its neighbours (dimmed, edges fading out), a glowing border,
// a soft shadow on the "table", every object as a dot and the main towns as light beams.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js';
import { WX, ZK } from './data.js';
import { STYLES } from './styles.js';
import { bakeTexture } from './texture.js';

const BASE = 0.26; // depth of the model below sea level, scene units

function terrainGeometry(R, step) {
  const sx = Math.floor((R.w - 1) / step), sz = Math.floor((R.h - 1) / step);
  const geo = new THREE.PlaneGeometry(WX, R.WZ, sx, sz);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let r = 0; r <= sz; r++) for (let c = 0; c <= sx; c++) {
    const x = Math.round((c / sx) * (R.w - 1)), y = Math.round((r / sz) * (R.h - 1));
    p.setY(r * (sx + 1) + c, R.heights[y * R.w + x] * ZK);
  }
  geo.computeVertexNormals();
  return geo;
}

function dotSprite(soft) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(soft ? 0.25 : 0.55, 'rgba(255,255,255,1)');
  grd.addColorStop(soft ? 1 : 0.7, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildScene(R, { mobile, look = 'topo' }) {
  const scene = new THREE.Scene();
  const model = new THREE.Group();
  scene.add(model);

  const tex = new THREE.CanvasTexture(bakeTexture(R, look));
  tex.colorSpace = THREE.SRGBColorSpace;
  const landMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.01, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const land = new THREE.Mesh(terrainGeometry(R, mobile ? 3 : 2), landMat);
  land.castShadow = land.receiveShadow = true;
  land.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
  model.add(land);


  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: STYLES[look].ground }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -BASE - 0.002;
  ground.receiveShadow = true;
  ground.visible = false; // the wide relief is a landscape, not an object on a table
  scene.add(ground);

  const hemi = new THREE.HemisphereLight('#f6f1e4', '#0d2d31', 1.1);
  const sun = new THREE.DirectionalLight('#fff4de', 2.4);
  sun.position.set(-6, 8, -5); // north-west, like the baked hillshade
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  scene.add(hemi, sun);

  // every object as a dot just above the surface
  const pos = new Float32Array(R.points.length * 3);
  R.points.forEach((p, i) => pos.set(R.place(p[0], p[1], 0.02), i * 3));
  const dotsGeo = new THREE.BufferGeometry();
  dotsGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sprites = { hard: dotSprite(false), soft: dotSprite(true) };
  const dotMat = new THREE.PointsMaterial({ map: sprites.hard, transparent: true, depthWrite: false, sizeAttenuation: false });
  model.add(new THREE.Points(dotsGeo, dotMat));

  // towns: a thin beam of light and a ring on the ground
  const beamMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false });
  const ringMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  const towns = R.cities.slice(0, mobile ? 7 : 12).map((c) => {
    const at = new THREE.Vector3(...R.place(c.lat, c.lng));
    const hgt = 0.18 + Math.sqrt(c.n) * 0.06;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.014, hgt, 10, 1, true), beamMat);
    beam.position.copy(at).add(new THREE.Vector3(0, hgt / 2, 0));
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.05, 0.065, 40), ringMat.clone());
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(at).add(new THREE.Vector3(0, 0.012, 0));
    model.add(beam, ring);
    return { city: c, at, tip: at.clone().add(new THREE.Vector3(0, hgt + 0.04, 0)), ring };
  });

  const setStyle = (key) => {
    const s = STYLES[key];
    tex.image = bakeTexture(R, key);
    tex.needsUpdate = true;
    ground.material.opacity = s.ground;
    hemi.intensity = s.hemi;
    sun.intensity = s.sun;
    dotMat.color.set(s.dot);
    dotMat.size = s.dotSize;
    dotMat.map = s.glow ? sprites.soft : sprites.hard;
    dotMat.blending = s.glow ? THREE.AdditiveBlending : THREE.NormalBlending;
    dotMat.needsUpdate = true;
    beamMat.color.set(s.beam);
    beamMat.blending = s.glow ? THREE.AdditiveBlending : THREE.NormalBlending;
    beamMat.needsUpdate = true;
    for (const t of towns) {
      t.ring.material.color.set(s.beam);
      t.ring.material.blending = beamMat.blending;
      t.ring.material.needsUpdate = true;
    }
    scene.fog = new THREE.Fog(s.fog, 14, 32);
  };
  setStyle(look);
  return { scene, towns, setStyle };
}
