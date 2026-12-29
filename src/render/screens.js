// The two screens in the map room: the big map and the camera monitor.
import * as THREE from 'three';
import { hedgeInfo, HALF, CAMERAS } from '../sim/town.js';
import { U } from './gfx.js';

const VERT = 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', W = 768;
export class MapTable {
  constructor() {
    this.c = document.createElement('canvas'); this.c.width = this.c.height = W; this.g = this.c.getContext('2d'); this.back = document.createElement('canvas'); this.back.width = this.back.height = W;
    this.tex = new THREE.CanvasTexture(this.c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.wait = 0; this.trail = []; this.age = 0;
    this.mat = new THREE.ShaderMaterial({ uniforms: { t: { value: this.tex }, k: { value: 0 }, room: { value: 1 }, uTime: U.uTime }, vertexShader: VERT,
      fragmentShader: 'uniform sampler2D t; uniform float k, room, uTime; varying vec2 v; void main(){ vec3 c = texture2D(t, v).rgb; float e = smoothstep(0.0, 0.09, min(min(v.x, 1.0 - v.x), min(v.y, 1.0 - v.y))); gl_FragColor = vec4(c * (k * (0.62 + 0.38 * e) * (0.96 + 0.04 * sin(uTime * 50.0)) + room * 0.10), 1.0); }' });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.26, 2.26), this.mat);
  }
  setTown(town) { this.town = town; this.trail = []; this.redraw = true; }
  paper(live) {   // the part that hardly changes
    const g = this.back.getContext('2d'), t = this.town; g.fillStyle = '#241a0e'; g.fillRect(0, 0, W, W);
    g.strokeStyle = 'rgba(150,110,50,.13)'; g.lineWidth = 1; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 96, 0); g.lineTo(i * 96, W); g.moveTo(0, i * 96); g.lineTo(W, i * 96); g.stroke(); }
    if (live) for (const [id, style] of t.hedges) { const h = hedgeInfo(id); g.strokeStyle = style === 1 ? '#7c813a' : '#8f7042'; g.lineWidth = style === 1 ? 4.5 : 2.5; g.setLineDash(style === 1 ? [] : [6, 4]); g.beginPath(); if (h.axis === 'x') { g.moveTo(px(h.x0), px(h.z)); g.lineTo(px(h.x1), px(h.z)); } else { g.moveTo(px(h.x), px(h.z0)); g.lineTo(px(h.x), px(h.z1)); } g.stroke(); }
    g.setLineDash([]); g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const h of t.houses) { g.fillStyle = '#a5773a'; g.fillRect(px(h.x0) - 4, px(h.z0) - 4, px(h.x1) - px(h.x0) + 8, px(h.z1) - px(h.z0) + 8); g.fillStyle = '#170f06'; g.font = '900 24px "Arial Narrow", Arial'; g.fillText(h.number, px(h.cx), px(h.cz) + 1.5); }
    // The one that opens late, ringed in red pen.
    if (live && t.houses[t.haulHouse]) { const h = t.houses[t.haulHouse], x = px(h.cx), y = px(h.cz), R = Math.max(px(h.x1) - px(h.x0), px(h.z1) - px(h.z0)) * 0.5 + 17; g.strokeStyle = '#e0301c'; g.lineWidth = 4.5; g.beginPath(); for (let i = 0; i <= 34; i++) { const a = -2.2 + i * 0.2, q = R + i * 0.16 + Math.sin(a * 2 + 1) * 2; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.94); } g.stroke(); }
    g.fillStyle = '#e0bc78'; g.fillRect(px(-7) - 4, px(-6) - 4, px(7) - px(-7) + 8, px(6) - px(-6) + 8); g.fillStyle = '#170f06'; g.beginPath(); g.moveTo(px(-7), px(0)); g.lineTo(px(0), px(-6)); g.lineTo(px(7), px(0)); g.fill(); g.fillRect(px(-4.5), px(0), px(4.5) - px(-4.5), px(6) - px(0));
  }
  update(dt, cab, inside) {
    const live = !!(cab.on?.map && cab.lit !== 0 && cab.dots), u = this.mat.uniforms; u.room.value = cab.lit === 0 ? 0.25 : 1; u.k.value += ((live ? 1.15 : 0) - u.k.value) * Math.min(1, dt * 7);
    this.wait -= dt; if (!inside || this.wait > 0 || !this.town) return; this.wait = 0.25; const g = this.g; this.age++;
    if (this.redraw || live !== this.was || this.age % 6 === 0) { this.paper(live); this.redraw = false; this.was = live; }
    g.drawImage(this.back, 0, 0); if (!live) this.trail = []; else { this.trail.push(cab.dots); if (this.trail.length > 7) this.trail.shift(); }
    this.trail.forEach((dots, i) => { const last = i === this.trail.length - 1; for (const d of dots) { const x = px(d[0]), y = px(d[1]);
      if (last) { const q = g.createRadialGradient(x, y, 1, x, y, 17); q.addColorStop(0, 'rgba(255,150,50,.75)'); q.addColorStop(1, 'rgba(255,90,20,0)'); g.fillStyle = q; g.fillRect(x - 17, y - 17, 34, 34); g.fillStyle = '#ffe2ae'; } else g.fillStyle = `rgba(230,120,40,${0.04 + i * 0.045})`; g.beginPath(); g.arc(x, y, last ? 5.5 : 3, 0, 7); g.fill(); } });
    this.tex.needsUpdate = true;
  }
}
const px = v => (v + HALF) / (2 * HALF) * W;

export class Monitor {
  constructor() {
    this.target = new THREE.WebGLRenderTarget(288, 224, { type: THREE.HalfFloatType }); this.label = document.createElement('canvas'); this.label.width = 256; this.label.height = 32; this.ltex = new THREE.CanvasTexture(this.label); this.index = -9; this.wait = 0; this.noise = 0; this.live = false;
    this.mat = new THREE.ShaderMaterial({ uniforms: { t: { value: this.target.texture }, l: { value: this.ltex }, on: { value: 0 }, bad: { value: 0 }, seed: { value: 0 }, uTime: U.uTime }, vertexShader: VERT,
      fragmentShader: `uniform sampler2D t, l; uniform float on, bad, seed, uTime; varying vec2 v; float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); }
        void main(){ vec2 q = v - 0.5; q *= 1.0 + dot(q, q) * 0.18; q += 0.5; float ln = floor(q.y * 224.0), tear = min(bad, 1.0) * (h(vec2(floor(ln / 9.0), seed)) - 0.5) * 0.35 + (h(vec2(ln, seed)) - 0.5) * 0.006;
          float g = pow(max(dot(texture2D(t, q + vec2(tear, 0.0)).rgb, vec3(0.4, 0.45, 0.15)), 0.0) * 6.0, 0.62); g = g / (0.55 + g);
          float n = h(floor(q * vec2(288.0, 224.0)) + seed); g = mix(g * 0.9 + (n - 0.5) * 0.17, n * 0.75, min(1.0, bad * 0.75)); g *= 0.80 + 0.20 * sin(q.y * 703.0); g *= 1.0 + 0.25 * smoothstep(0.06, 0.0, abs(fract(q.y + uTime * 0.13) - 0.5));
          vec2 lq = (q - vec2(0.05, 0.05)) / vec2(0.62, 0.095); if (all(greaterThan(lq, vec2(0.0))) && all(lessThan(lq, vec2(1.0)))) g = max(g, texture2D(l, lq).r * 0.85);
          if (any(lessThan(q, vec2(0.0))) || any(greaterThan(q, vec2(1.0)))) g = 0.0; gl_FragColor = vec4(vec3(0.62, 0.78, 0.66) * g * (1.0 - dot(v - 0.5, v - 0.5) * 1.3) * on * 0.85 + vec3(0.004, 0.005, 0.005), 1.0); }` });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.5), this.mat);
  }
  // i: a camera, -1 for nothing but static, 5 for this very room.
  update(dt, cab, i) {
    const u = this.mat.uniforms; this.on = !!cab.cams && cab.lit !== 0; this.live = this.on && i >= 0; u.on.value += ((this.on ? 1 : 0) - u.on.value) * Math.min(1, dt * 6);
    this.noise -= dt; if (this.noise < -4 - Math.random() * 6) this.noise = 0.25 + Math.random() * 0.8;
    if (i !== this.index) { this.index = i; this.noise = 0.35; this.wait = 0; const g = this.label.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 32); g.fillStyle = '#fff'; g.font = 'bold 24px "Courier New", monospace'; g.textBaseline = 'middle'; g.fillText(i < 0 ? '' : i === 5 ? 'CABIN' : CAMERAS[i].name, 4, 17); this.ltex.needsUpdate = true; }
    u.bad.value = i < 0 ? 1.4 : this.noise > 0 ? 1 : 0.02; u.seed.value = Math.floor(U.uTime.value * 14) % 997; this.wait -= dt;
  }
}
