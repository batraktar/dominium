// Orbit camera around the model: yaw, tilt, distance and a target point.
// Drag turns the model (horizontal only on touch, so the page still scrolls), flyTo glides with GSAP.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.165.0/build/three.module.js';

export function createRig(camera, dom, home) {
  const s = { ...home };
  const target = new THREE.Vector3();
  const apply = () => {
    s.tilt = Math.min(1.5, Math.max(0.28, s.tilt));
    target.set(s.tx, s.ty, s.tz);
    const ct = Math.cos(s.tilt);
    camera.position.set(s.tx + s.dist * Math.sin(s.yaw) * ct, s.ty + s.dist * Math.sin(s.tilt), s.tz + s.dist * Math.cos(s.yaw) * ct);
    camera.lookAt(target);
  };
  let tween = null;
  const stop = () => { tween?.kill(); tween = null; };
  const flyTo = (to, dur = 1.4) => {
    stop();
    const gsap = window.gsap;
    if (!gsap || dur === 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      Object.assign(s, to); apply(); return Promise.resolve();
    }
    // shortest way round for yaw
    if (to.yaw !== undefined) to = { ...to, yaw: s.yaw + Math.atan2(Math.sin(to.yaw - s.yaw), Math.cos(to.yaw - s.yaw)) };
    return new Promise((done) => { tween = gsap.to(s, { ...to, duration: dur, ease: 'power3.inOut', onUpdate: apply, onComplete: done }); });
  };

  // dragging
  let drag = null;
  dom.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button,a')) return;
    drag = { x: e.clientX, y: e.clientY, yaw: s.yaw, tilt: s.tilt, touch: e.pointerType !== 'mouse', moved: false };
  });
  addEventListener('pointermove', (e) => {
    if (!drag || rig.busy || (drag.touch && rig.zoomed())) return; // pinch and zoomed-in panning live in zoom.js
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved) { stop(); drag.moved = true; }
    s.yaw = drag.yaw - dx * 0.006;
    if (!drag.touch) s.tilt = drag.tilt + dy * 0.004;
    apply();
  });
  addEventListener('pointerup', () => { drag = null; });
  addEventListener('pointercancel', () => { drag = null; });
  dom.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return; // plain wheel scrolls the page
    e.preventDefault();
    stop();
    s.dist = Math.min(home.dist * 1.5, Math.max(3, s.dist * (1 + e.deltaY * 0.002)));
    apply();
  }, { passive: false });

  apply();
  const rig = { s, apply, flyTo, stop, busy: false, zoomed: () => s.dist < home.dist * 0.92 };
  return rig;
}
