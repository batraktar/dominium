// Phone-first zoom for the relief: pinch with two fingers, drag with one finger once zoomed in,
// and +/−/reset buttons. At the starting view one finger still scrolls the page.
const LIMIT = 6; // how far the camera target may wander from the oblast centre

export function mountZoom(node, rig, home) {
  const s = rig.s;
  const min = 3, max = () => home.dist * 1.5;
  const pts = new Map();
  let pinch = null, pan = null;

  const sync = () => {
    const z = rig.zoomed();
    node.classList.toggle('zoomed', z);
    node.style.touchAction = z ? 'none' : 'pan-y';
    reset.hidden = !z && Math.abs(s.tx - home.tx) < 0.05 && Math.abs(s.tz - home.tz) < 0.05;
  };
  const setDist = (d) => { s.dist = Math.min(max(), Math.max(min, d)); rig.apply(); sync(); };
  const clamp = () => { s.tx = Math.max(-LIMIT, Math.min(LIMIT, s.tx)); s.tz = Math.max(-LIMIT, Math.min(LIMIT, s.tz)); };
  const gap = () => { const [a, b] = [...pts.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };

  node.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || e.target.closest('button,a')) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { rig.stop(); rig.busy = true; pan = null; pinch = { d0: gap(), dist: s.dist }; }
    else if (pts.size === 1 && rig.zoomed()) pan = { x: e.clientX, y: e.clientY, tx: s.tx, tz: s.tz };
  });
  addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size === 2) { setDist(pinch.dist * pinch.d0 / Math.max(10, gap())); return; }
    if (!pan) return;
    rig.stop();
    const k = s.dist * 0.0016, dx = e.clientX - pan.x, dy = e.clientY - pan.y;
    const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw);
    s.tx = pan.tx - cy * dx * k - sy * dy * k;
    s.tz = pan.tz + sy * dx * k - cy * dy * k;
    clamp(); rig.apply(); sync();
  });
  const up = (e) => {
    if (!pts.delete(e.pointerId)) return;
    if (pts.size < 2) { pinch = null; rig.busy = false; }
    if (pts.size === 0) pan = null;
  };
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);

  const bar = document.createElement('div');
  bar.className = 'rz';
  bar.innerHTML = '<button type="button" data-z="in" aria-label="Наблизити">+</button>'
    + '<button type="button" data-z="out" aria-label="Віддалити">−</button>'
    + '<button type="button" data-z="home" aria-label="Уся область" hidden>⟲</button>';
  const reset = bar.querySelector('[data-z=home]');
  bar.addEventListener('click', async (e) => {
    const z = e.target.closest('button')?.dataset.z;
    if (!z) return;
    if (z === 'home') await rig.flyTo({ ...home, yaw: s.yaw, tilt: s.tilt }, 0.9);
    else await rig.flyTo({ dist: Math.min(max(), Math.max(min, s.dist * (z === 'in' ? 0.62 : 1.6))) }, 0.5);
    sync();
  });
  node.append(bar);

  const hint = document.createElement('p');
  hint.className = 'rz-hint';
  hint.textContent = 'Два пальці — наблизити';
  node.append(hint);
  const hide = () => hint.classList.add('off');
  node.addEventListener('pointerdown', hide, { once: true });
  setTimeout(hide, 6000);
  sync();
  return { sync };
}
