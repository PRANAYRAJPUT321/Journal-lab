// Install-as-app support (Android/desktop Chrome & Edge prompt; iOS instructions) + service worker.
let deferred = null;
const listeners = new Set();
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const canPrompt = () => !!deferred;
export const showInstall = () => !isStandalone() && (canPrompt() || isIOS());
export const onInstallChange = (fn) => listeners.add(fn);
const notify = () => listeners.forEach((fn) => fn());

window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; notify(); });
window.addEventListener('appinstalled', () => { deferred = null; notify(); });

export async function promptInstall() {
  if (!deferred) return false;
  deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null; notify();
  return outcome === 'accepted';
}

export function registerSW() {
  if (!('serviceWorker' in navigator) || location.hostname === 'localhost' && location.port === '5173' && !location.search.includes('sw')) return;
  const hadController = !!navigator.serviceWorker.controller;
  let refreshing = false;
  // A new version took over: reload once so the learner sees it (not on first install).
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (refreshing || !hadController) return; refreshing = true; location.reload(); });
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
