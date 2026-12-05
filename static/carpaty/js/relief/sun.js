// Is it dark in Zakarpattia now? Sun altitude for Uzhhorod (simplified NOAA formula, ±1 min).
const LAT = 48.62, LNG = 22.3;
const rad = Math.PI / 180;

export function sunAltitude(date = new Date()) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const day = (date.getTime() - start) / 864e5;
  const g = (2 * Math.PI / 365) * (day - 1 + (date.getUTCHours() - 12) / 24);
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
    + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const minutes = date.getUTCHours() * 60 + date.getUTCMinutes() + date.getUTCSeconds() / 60;
  const ha = ((minutes + eqt + 4 * LNG) / 4 - 180) * rad;
  const cos = Math.sin(LAT * rad) * Math.sin(decl) + Math.cos(LAT * rad) * Math.cos(decl) * Math.cos(ha);
  return Math.asin(cos) / rad;
}

// Night look when the sun is below the horizon in the region (civil dusk, -3°) or the device uses a dark theme.
export function autoLook() {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  const night = sunAltitude() < -3;
  return { key: night || dark ? 'night' : 'topo', why: night ? 'в Ужгороді вже темно' : dark ? 'темна тема пристрою' : 'в Ужгороді день' };
}
