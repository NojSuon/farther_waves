// Device detection + quality presets. Everything that costs GPU/CPU scales from here.
const KEY = 'brassbait.quality';

export const PRESETS = {
  low:    { maxPR: 1.0, minPR: 0.5,  view: 480, oceanSeg: 40, rain: 350,  clouds: 7,  terrainStep: 2, smokePer: 3, aa: false, boatLight: false, airships: 1 },
  medium: { maxPR: 1.5, minPR: 0.6,  view: 680, oceanSeg: 64, rain: 800,  clouds: 12, terrainStep: 1, smokePer: 5, aa: false, boatLight: false, airships: 2 },
  high:   { maxPR: 2.0, minPR: 0.75, view: 920, oceanSeg: 96, rain: 1500, clouds: 20, terrainStep: 1, smokePer: 7, aa: true,  boatLight: true,  airships: 3 },
};

export function isTouch() {
  return (navigator.maxTouchPoints || 0) > 0 || 'ontouchstart' in window;
}

export function detectQuality() {
  const ua = navigator.userAgent || '';
  const mobile = /Mobi|Android|iPhone|iPod/.test(ua);
  const tablet = /iPad/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1);
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  if (mobile) return cores >= 8 && mem >= 6 ? 'medium' : 'low';
  if (tablet) return 'medium';
  if (cores <= 4 || mem <= 4) return 'low';
  if (cores >= 8 && mem >= 8) return 'high';
  return 'medium';
}

export function getQualitySetting() {
  try { return localStorage.getItem(KEY) || 'auto'; } catch (_) { return 'auto'; }
}
export function setQualitySetting(v) {
  try { localStorage.setItem(KEY, v); } catch (_) { /* ignore */ }
}
export function resolveQuality() {
  const s = getQualitySetting();
  const name = s === 'auto' ? detectQuality() : s;
  return { name, setting: s, ...PRESETS[name] };
}
