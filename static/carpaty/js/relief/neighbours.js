// Names of the lands around Zakarpattia on the wide relief: quiet labels that only give a sense of place.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js';

const LANDS = [
  ['Польща', 49.43, 22.25], ['Словаччина', 48.92, 21.78], ['Угорщина', 47.78, 21.98],
  ['Румунія', 47.66, 23.95], ['Львівщина', 49.36, 23.75], ['Івано-Франківщина', 48.72, 24.88],
];

export function mountNeighbours(layer, R) {
  const items = LANDS.map(([name, lat, lng]) => {
    const s = document.createElement('span');
    s.className = 'r-land';
    s.textContent = name;
    layer.append(s);
    return { s, at: new THREE.Vector3(...R.place(lat, lng, 0.05)) };
  });
  const v = new THREE.Vector3();
  return (camera, w, h, top = 0) => {
    for (const { s, at } of items) {
      v.copy(at).project(camera);
      const x = (v.x * 0.5 + 0.5) * w - s.offsetWidth / 2, y = (-v.y * 0.5 + 0.5) * h - s.offsetHeight / 2;
      const out = v.z > 1 || x < 8 || y < top + 8 || x + s.offsetWidth > w - 8 || y + s.offsetHeight > h - 8;
      s.style.transform = `translate(${x}px,${y}px)`;
      s.classList.toggle('off', out);
    }
  };
}
