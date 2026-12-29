// The last step: grain, dark edges, brightness, flashes, the dead's cold sight and
// the bent glass of the peephole.
import * as THREE from 'three';

export class Post {
  constructor() {
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.breath = [new THREE.Vector4(), new THREE.Vector4()];
    this.u = { t: { value: null }, time: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, bright: { value: 1 }, flash: { value: new THREE.Vector4() }, ghost: { value: 0 }, hurt: { value: 0 }, peep: { value: 0 }, day: { value: 0 }, dark: { value: 0 }, b: { value: this.breath } };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const m = new THREE.ShaderMaterial({ uniforms: this.u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `
      uniform sampler2D t; uniform float time, bright, ghost, hurt, peep, day, dark; uniform vec2 res; uniform vec4 flash, b[2]; varying vec2 v;
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float sn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 q = v - 0.5, a = vec2(res.x / res.y, 1.0); vec3 c; float ring = 1.0;
        if (peep > 0.5) {
          vec2 p = q * a / 0.47; float r = length(p), k = r * r; ring = smoothstep(1.0, 0.94, r);
          vec2 s = p * (0.50 + 0.30 * k + 0.24 * k * k) * 0.47 / a; float ab = 0.004 * k; c = vec3(texture2D(t, 0.5 + s * (1.0 + ab)).r, texture2D(t, 0.5 + s).g, texture2D(t, 0.5 + s * (1.0 - ab)).b);
          for (int i = 0; i < 2; i++) if (b[i].z > 0.001) {
            vec2 d = p - b[i].xy; float e = length(d * vec2(1.0, 1.15)) / b[i].w + (sn(p * 6.0 + float(i) * 9.0) - 0.5) * 0.2 + (sn(p * 15.0 + 3.0) - 0.5) * 0.08, m = smoothstep(1.05, 0.1, e) * b[i].z;
            vec3 bl = vec3(0.0); for (int j = 0; j < 8; j++) { float w = float(j) * 0.785; bl += texture2D(t, 0.5 + s + vec2(cos(w), sin(w)) * 0.022 / a).rgb; }
            c = mix(c, bl / 8.0 * 0.75 + vec3(0.088, 0.093, 0.095) * (0.8 + 0.4 * sn(p * 60.0)), m * 0.96);
          }
          c *= 0.88 + 0.24 * sn(p * 3.0); c *= ring; c += vec3(0.05, 0.036, 0.016) * smoothstep(0.03, 0.0, abs(r - 1.02)) * 0.5;
        } else c = texture2D(t, v).rgb;
        if (ghost > 0.0) { float l = dot(c, vec3(0.3, 0.5, 0.2)); vec3 g = vec3(0.62, 0.84, 1.05) * pow(l * 1.5, 0.78) * 0.62; float w = sn(v * 5.0 + vec2(time * 0.12, time * 0.2)); c = mix(c, mix(g, c * vec3(0.7, 0.9, 1.1), 0.22) * (0.86 + 0.28 * w), ghost); }
        c = mix(c, vec3(dot(c, vec3(0.35, 0.45, 0.2))), 0.16 + 0.12 * hurt);
        c *= 1.55 * mix(1.0, bright, 0.8);
        c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); c = clamp(c, 0.0, 1.0);
        c = pow(c, vec3(1.0 / 2.2 / mix(1.0, bright, 0.35)));
        float vg = dot(q * vec2(0.92, 1.0), q * vec2(0.92, 1.0)); if (peep < 0.5) c *= 1.0 - smoothstep(0.08, 0.62, vg) * mix(0.72, 0.42, day);
        if (hurt > 0.0) c = mix(c, vec3(0.16, 0.012, 0.01), hurt * smoothstep(0.10, 0.46, vg + 0.03 * sn(v * 9.0)) * (0.55 + 0.12 * sin(time * 4.4)));
        c = mix(c, flash.rgb, flash.a); c *= 1.0 - dark;
        vec2 px = floor(v * res / 1.35); float n = h(px + fract(time * 7.13) * 611.0) - 0.5, n2 = h(floor(px * 0.5) + fract(time * 3.7) * 300.0) - 0.5, l = dot(c, vec3(0.33));
        c += (n * 0.036 + n2 * 0.022) * (0.55 + 0.75 * (1.0 - l)) * mix(1.0, 0.7, day) * (peep > 0.5 ? ring : 1.0);
        gl_FragColor = vec4(c, 1.0);
      }` });
    const q = new THREE.Mesh(g, m); q.frustumCulled = false; this.scene.add(q);
  }
  draw(renderer, tex) { this.u.t.value = tex; renderer.setRenderTarget(null); renderer.render(this.scene, this.cam); }
}
