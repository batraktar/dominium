// The land beyond the detailed model: a coarse relief of the whole Carpathian region, laid just under
// the model and dimmed like the neighbours, so the landscape runs on and melts into the fog at the horizon.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js';
import { load } from '../core.js';
import { WX, ZK } from './data.js';
import { bakeTexture } from './texture.js';
import { searchUrl as routeSearch, objUrl, asset } from '../routes.js';

function heightsOf(src) {
  return new Promise((ok, fail) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, img.width, img.height).data, n = img.width * img.height, out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = px[i * 4] * 256 + px[i * 4 + 1];
      ok(out);
    };
    img.onerror = () => fail(new Error('relief-far.png'));
    img.src = src;
  });
}

export async function buildFar(R, { mobile, look }) {
  const [meta, heights] = await Promise.all([load('relief-far'), heightsOf(asset('data/relief-far.png'))]);
  const { w, h } = meta;
  const [la0, la1, lo0, lo1] = meta.bbox, [na0, na1, no0, no1] = R.meta.bbox;
  const F = { w, h, heights, mask: null, meta: { ...meta, hmin: R.meta.hmin, hmax: R.meta.hmax, boundary: [] } };
  // same scene units as the detailed model: linear in degrees, centred on the model's frame
  const sx = WX / (no1 - no0), sz = R.WZ / (na1 - na0);
  const width = (lo1 - lo0) * sx, depth = (la1 - la0) * sz;
  const step = mobile ? 3 : 2, cx = Math.floor((w - 1) / step), cz = Math.floor((h - 1) / step);
  const geo = new THREE.PlaneGeometry(width, depth, cx, cz);
  geo.rotateX(-Math.PI / 2);
  const p = geo.attributes.position;
  for (let r = 0; r <= cz; r++) for (let c = 0; c <= cx; c++) {
    const x = Math.round((c / cx) * (w - 1)), y = Math.round((r / cz) * (h - 1));
    p.setY(r * (cx + 1) + c, heights[y * w + x] * ZK - 0.006);
  }
  geo.computeVertexNormals();
  const bake = (k) => bakeTexture(F, k, { id: 'far', feather: 0.28, border: false });
  const tex = new THREE.CanvasTexture(bake(look));
  tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.01, roughness: 0.95 }));
  mesh.position.set((((lo0 + lo1) / 2 - no0) / (no1 - no0) - 0.5) * WX, 0, ((na1 - (la0 + la1) / 2) / (na1 - na0) - 0.5) * R.WZ);
  mesh.renderOrder = -1;
  return { mesh, setStyle: (k) => { tex.image = bake(k); tex.needsUpdate = true; } };
}
