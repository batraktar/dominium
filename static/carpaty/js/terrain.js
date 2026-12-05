// Idea 3 / concept B: low-poly 3D relief of Zakarpattia (real elevations) with every object as a dot
// and the biggest towns as columns with counts. Drag to turn; it also turns slowly by itself.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js';
import { load, reduced, num } from './core.js';

const BOX = { la0: 47.85, la1: 48.75, lo0: 22.1, lo1: 24.65 };
const W = 10, H = W * ((BOX.la1 - BOX.la0) / ((BOX.lo1 - BOX.lo0) * Math.cos(0.843)));
const ZK = 0.00045; // metres → scene units, about 2× exaggerated so the Carpathians read on a phone

export async function mountTerrain(node, { labels = 7, shift = 0, onReady } = {}) {
  const [terrain, market] = await Promise.all([load('terrain'), load('market')]);
  const { nx, ny, z } = terrain;
  const elev = (lat, lng) => {
    const gx = Math.min(nx - 1.001, Math.max(0, ((lng - BOX.lo0) / (BOX.lo1 - BOX.lo0)) * (nx - 1)));
    const gy = Math.min(ny - 1.001, Math.max(0, ((BOX.la1 - lat) / (BOX.la1 - BOX.la0)) * (ny - 1)));
    const x0 = Math.floor(gx), y0 = Math.floor(gy), fx = gx - x0, fy = gy - y0;
    const at = (x, y) => z[y * nx + x];
    return (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy;
  };
  const pos = (lat, lng, lift = 0) => new THREE.Vector3(
    ((lng - BOX.lo0) / (BOX.lo1 - BOX.lo0) - 0.5) * W, elev(lat, lng) * ZK + lift, -((lat - BOX.la0) / (BOX.la1 - BOX.la0) - 0.5) * H);

  node.classList.add('t3d');
  node.innerHTML = '<canvas aria-label="3D-рельєф Закарпаття з обʼєктами"></canvas><div class="t3d-labels" aria-hidden="true"></div>';
  const canvas = node.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);

  // terrain mesh, faceted on purpose
  const geo = new THREE.PlaneGeometry(W, H, nx - 1, ny - 1);
  geo.rotateX(-Math.PI / 2);
  const colors = [];
  const low = new THREE.Color('#9fb3a6'), mid = new THREE.Color('#4f7372'), top = new THREE.Color('#E7E0CE');
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const h = z[i];
    p.setY(i, h * ZK);
    const c = h < 700 ? low.clone().lerp(mid, h / 700) : mid.clone().lerp(top, Math.min(1, (h - 700) / 900));
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const land = geo.toNonIndexed();
  land.computeVertexNormals();
  const world = new THREE.Group();
  world.add(new THREE.Mesh(land, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9 })));
  const base = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, H), new THREE.MeshStandardMaterial({ color: '#0d2d31' }));
  base.position.y = -0.06;
  world.add(base);

  // every object as a small dot on the surface
  const dot = new THREE.InstancedMesh(new THREE.SphereGeometry(0.028, 8, 6), new THREE.MeshBasicMaterial({ color: '#CAA988' }), market.points.length);
  const m = new THREE.Matrix4();
  market.points.forEach((pt, i) => { m.setPosition(pos(pt[0], pt[1], 0.03)); dot.setMatrixAt(i, m); });
  world.add(dot);

  // towns: columns with counts
  const tags = node.querySelector('.t3d-labels');
  const towns = market.cities.slice(0, labels).map((c) => {
    const h = 0.25 + Math.sqrt(c.n) * 0.09;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, h, 16), new THREE.MeshStandardMaterial({ color: '#CAA988', emissive: '#5a4026' }));
    const at = pos(c.lat, c.lng);
    col.position.copy(at).add(new THREE.Vector3(0, h / 2, 0));
    world.add(col);
    const tag = document.createElement('span');
    tag.innerHTML = `${c.name}<b>${num(c.n)}</b>`;
    tags.append(tag);
    return { tip: at.clone().add(new THREE.Vector3(0, h + 0.05, 0)), tag };
  });
  scene.add(world);
  scene.add(new THREE.HemisphereLight('#f3efe4', '#0d2d31', 1.4));
  const sun = new THREE.DirectionalLight('#fff3dc', 2.2);
  sun.position.set(-4, 6, 3);
  scene.add(sun);

  // camera: orbit around the centre; drag changes the angle, scroll can tilt via setTilt()
  const view = { yaw: -0.35, tilt: 0.62, dist: 11.5 };
  const place = () => {
    camera.position.set(Math.sin(view.yaw) * view.dist * Math.cos(view.tilt), view.dist * Math.sin(view.tilt), Math.cos(view.yaw) * view.dist * Math.cos(view.tilt));
    camera.lookAt(0, 0.1, 0);
  };
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, tilt: view.tilt }; });
  addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    view.yaw = drag.yaw - (e.clientX - drag.x) * 0.006;
    view.tilt = Math.min(1.25, Math.max(0.3, drag.tilt + (e.clientY - drag.y) * 0.004));
  });

  const size = () => {
    const w = node.clientWidth, h = node.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    view.dist = w < 600 ? 19 : 11.5;
    // on wide screens the relief moves right so the headline on the left stays clear
    if (shift && w > 860) camera.setViewOffset(w, h, -w * shift, 0, w, h); else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(size).observe(node);
  size();

  let visible = true;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; }).observe(node);
  const v = new THREE.Vector3();
  const frame = () => {
    requestAnimationFrame(frame);
    if (!visible) return;
    if (!drag && !reduced) view.yaw += 0.0012;
    place();
    renderer.render(scene, camera);
    const w = node.clientWidth, h = node.clientHeight;
    const placed = [];
    towns.forEach(({ tip, tag }) => {
      v.copy(tip).project(camera);
      let y = ((1 - v.y) / 2) * h;
      const tw = tag.offsetWidth, th = tag.offsetHeight + 4;
      const x = Math.min(w - tw / 2 - 6, Math.max(tw / 2 + 6, ((v.x + 1) / 2) * w)); // keep the tag inside the frame
      for (const o of placed) if (Math.abs(o.x - x) < (o.w + tw) / 2 && Math.abs(o.y - y) < th) y = o.y - th;
      placed.push({ x, y, w: tw });
      tag.style.transform = `translate(${x}px,${y}px) translate(-50%,-110%)`;
    });
  };
  frame();
  onReady?.();
  return { setTilt: (t) => { view.tilt = t; }, setDist: (d) => { view.dist = d; } };
}
