// Thin wrapper around the CrazyGames SDK v3.
// Every call is guarded so the game also runs locally / on other sites.

const getSDK = () => (typeof window !== 'undefined' ? window.CrazyGames?.SDK : undefined);

let ready = false;

export async function initSDK() {
  try {
    const sdk = getSDK();
    if (sdk) {
      await sdk.init();
      ready = true;
    }
  } catch (e) {
    console.warn('CrazyGames SDK init failed (fine for local dev):', e);
  }
}

export const loadingStart = () => { try { getSDK()?.game.loadingStart(); } catch {} };
export const loadingStop = () => { try { getSDK()?.game.loadingStop(); } catch {} };
export const gameplayStart = () => { try { getSDK()?.game.gameplayStart(); } catch {} };
export const gameplayStop = () => { try { getSDK()?.game.gameplayStop(); } catch {} };
export const happytime = () => { try { getSDK()?.game.happytime(); } catch {} };

/**
 * Request an ad. type = 'midgame' | 'rewarded'.
 * onStart: mute audio + pause. onDone(success): resume. For rewarded, success = player watched it.
 * When no SDK is present (local dev) rewarded ads resolve as success so you can test the flow.
 */
export function requestAd(type, { onStart, onDone }) {
  const sdk = getSDK();
  if (!sdk || !ready) {
    onDone?.(type === 'rewarded');
    return;
  }
  try {
    sdk.ad.requestAd(type, {
      adStarted: () => onStart?.(),
      adFinished: () => onDone?.(true),
      adError: () => onDone?.(false),
    });
  } catch {
    onDone?.(false);
  }
}

// Saved data: CrazyGames cloud data when available, localStorage otherwise.
export function loadNumber(key, fallback = 0) {
  try {
    const sdk = getSDK();
    const v = sdk && ready ? sdk.data.getItem(key) : localStorage.getItem(key);
    const n = parseInt(v, 10);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

export function saveNumber(key, value) {
  try {
    const sdk = getSDK();
    if (sdk && ready) sdk.data.setItem(key, String(value));
    else localStorage.setItem(key, String(value));
  } catch {}
}
