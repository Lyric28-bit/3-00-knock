// Kept in this browser only.
const KEY = 'three-knock-settings';
export const KEYS = { forward: 'KeyW', back: 'KeyS', left: 'KeyA', right: 'KeyD', sprint: 'ShiftLeft', crouch: 'KeyC', use: 'KeyE', torch: 'KeyF', drop: 'KeyG', flare: 'KeyQ', radio: 'KeyT', crew: 'Tab', wave: 'KeyV', talk: 'KeyB', up: 'Space' };
export const KEY_NAMES = { forward: 'Forward', back: 'Back', left: 'Left', right: 'Right', sprint: 'Run', crouch: 'Crouch', use: 'Use, or hold to work', torch: 'Torch', drop: 'Drop', flare: 'Flare (hold to throw)', radio: 'Talk on the radio', talk: 'Push to talk', crew: 'Watch, bag and crew', wave: 'Wave', up: 'Float up, when dead' };
export const settings = { name: '', volume: 0.8, mic: 1, mouse: 1, brightness: 1, shake: 1, noFlash: false, ptt: false, keys: { ...KEYS } };
try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in settings) if (typeof s[k] === typeof settings[k]) settings[k] = k === 'keys' ? { ...KEYS, ...s.keys } : s[k]; } catch { /* start fresh */ }
export function saveSettings() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private window */ } }
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private window */ } }
};
export const keyName = code => ({ ShiftLeft: 'Shift', ShiftRight: 'Right Shift', Space: 'Space', Tab: 'Tab', AltLeft: 'Alt' }[code] || code.replace(/^Key|^Digit/, '').replace('Arrow', '') );
