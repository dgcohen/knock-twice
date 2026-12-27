// What the game says to the phone app around it (see app/App.js). In a browser
// there is no app, and all of this quietly does nothing.

export const app = globalThis.ReactNativeWebView ?? null;
export const tellApp = (message) => app?.postMessage(JSON.stringify(message));

// HAPTICS: which tap in the hand goes with an event, if any. Only things that hit
// something solid, or that matter. A phone that buzzes all the time says nothing.
export function hapticFor(e) {
  switch (e.type) {
    case 'bounce': return e.speed > 380 ? 'heavy' : e.speed > 220 ? 'medium' : e.speed > 110 ? 'light' : null;
    case 'open': return 'light';
    case 'push': return 'medium';
    case 'break': return e.what === 'glass' ? 'light' : 'heavy';
    case 'fill': return 'heavy';
    case 'match': case 'won': return 'success';
    case 'die': return 'error';
    default: return null;
  }
}

let last = 0;
export function buzz(event, now = performance.now()) {
  if (!app) return;
  const kind = hapticFor(event);
  // The motor needs time to stop. Taps closer than this run into one long hum.
  if (!kind || now - last < 70) return;
  last = now;
  tellApp({ type: 'haptic', kind });
}

// IS THE DEVICE KEEPING UP? Look at the MEDIAN frame time: sort them and take the
// middle one. An average would be ruined by a single long pause, such as a
// message popping up, and would lower the quality for no good reason.
export function tooSlow(frameTimes, limit = 1 / 42) {
  const sorted = [...frameTimes].sort((a, b) => a - b);
  return sorted[sorted.length >> 1] > limit;
}
