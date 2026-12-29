// The last 200 log lines, for the Copy report button. Never holds voices.
import { VERSION } from './version.js';
const lines = [], began = performance.now();
export function log(line) { lines.push(((performance.now() - began) / 1000).toFixed(1) + ' ' + String(line).slice(0, 240)); if (lines.length > 200) lines.shift(); }
addEventListener('error', e => log('ERROR ' + e.message + ' ' + (e.filename || '').split('/').pop() + ':' + e.lineno));
addEventListener('unhandledrejection', e => log('ERROR ' + (e.reason?.message || e.reason)));
export function report(info) {
  return ['3:00 Knock ' + VERSION, navigator.userAgent, ...Object.entries(info).map(([k, v]) => k + ': ' + v), '', ...lines].join('\n');
}
