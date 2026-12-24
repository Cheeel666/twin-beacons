'use strict';
/* =====================================================================
   Final image effects on the graphics card (WebGL): glow, shock waves, old film colors, film grain.
   The game is drawn on a normal 2D canvas. This file takes that picture and shows a better one on top.
   If WebGL is not available, the 2D canvas is shown as it is.
   ===================================================================== */
const post = { gl: null, ok: false, on: false, canvas: null };

const VERT = 'attribute vec2 p; varying vec2 uv; void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }';
const FRAG = {
  // keeps only the bright parts
  bright: `precision mediump float; varying vec2 uv; uniform sampler2D t; uniform vec2 px;
    void main() {
      vec3 c = (texture2D(t, uv + px * vec2(-1.0, -1.0)).rgb + texture2D(t, uv + px * vec2(1.0, -1.0)).rgb + texture2D(t, uv + px * vec2(-1.0, 1.0)).rgb + texture2D(t, uv + px * vec2(1.0, 1.0)).rgb) * 0.25;
      float m = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * smoothstep(0.42, 0.95, m), 1.0);
    }`,
  blur: `precision mediump float; varying vec2 uv; uniform sampler2D t; uniform vec2 px;
    void main() {
      vec3 c = texture2D(t, uv).rgb * 0.227;
      c += (texture2D(t, uv + px * 1.385).rgb + texture2D(t, uv - px * 1.385).rgb) * 0.316;
      c += (texture2D(t, uv + px * 3.231).rgb + texture2D(t, uv - px * 3.231).rgb) * 0.0703;
      gl_FragColor = vec4(c, 1.0);
    }`,
  final: `precision highp float; varying vec2 uv; uniform sampler2D t, b1, b2;
    uniform vec2 res; uniform float time, hurt, low, gray, glitch, split, glow, rush, heat; uniform vec4 shock[4];
    float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 q = uv, asp = vec2(res.x / res.y, 1.0);
      float extra = 0.0;
      for (int i = 0; i < 4; i++) {
        vec4 s = shock[i];
        if (s.w <= 0.0) continue;
        vec2 d = (uv - s.xy) * asp;
        float len = length(d), w = 0.05 + s.z * 0.1, k = 1.0 - clamp(abs(len - s.z) / w, 0.0, 1.0);
        k = k * k * s.w;
        q -= d / max(len, 0.001) / asp * k * 0.045;
        extra += k;
      }
      if (glitch > 0.0) {
        q.x += sin(uv.y * 17.0 + time * 11.0) * 0.007 * glitch;          // the picture moves like a film that slips
        q.y += (rnd(vec2(floor(time * 18.0), 3.0)) - 0.5) * 0.014 * glitch;
      }
      vec2 c = q - 0.5;
      float a = split * (0.0002 + 0.0009 * dot(c, c)) + hurt * 0.0012 + extra * 0.0012 + glitch * 0.0012;
      vec3 col = vec3(texture2D(t, q + c * a * 2.0).r, texture2D(t, q).g, texture2D(t, q - c * a * 2.0).b);
      if (hurt > 0.02) col = mix(col, texture2D(t, q + vec2(0.012, 0.007) * hurt).rgb, 0.4 * min(1.0, hurt * 1.6));      // you see double for a moment
      if (rush > 0.01) {              // speed lines from the middle in slow moments
        vec3 sum = col;
        for (int i = 1; i < 6; i++) sum += texture2D(t, q - c * rush * 0.022 * float(i)).rgb;
        col = mix(col, sum / 6.0, smoothstep(0.02, 0.22, dot(c, c)) * min(1.0, rush * 1.4));
      }
      col += (texture2D(b1, q).rgb * 0.42 + texture2D(b2, q).rgb * 0.62) * glow;
      // a warm, soft light around strong lights, like on old film
      col += (texture2D(b2, q + vec2(0.07, 0.0)).rgb + texture2D(b2, q - vec2(0.07, 0.0)).rgb + texture2D(b2, q + vec2(0.14, 0.0)).rgb * 0.6 + texture2D(b2, q - vec2(0.14, 0.0)).rgb * 0.6) * vec3(0.10, 0.06, 0.03) * glow;
      col = mix(vec3(dot(col, vec3(0.3, 0.55, 0.15))), col, 1.0 + heat * 0.22);
      float top = max(col.r, max(col.g, col.b));      // too bright: keep the color, do not turn white at once
      if (top > 1.0) col = mix(col / top, vec3(1.0), clamp((top - 1.0) * 0.22, 0.0, 0.5));
      float v = dot(c, c), l = dot(col, vec3(0.3, 0.55, 0.15));
      col = mix(col, mix(vec3(0.05, 0.075, 0.085), vec3(1.05, 0.97, 0.80), l) * (0.25 + l * 0.95), 0.2);      // old film: cold shadows, warm lights
      col *= 1.0 - v * 0.98;
      col = mix(col, vec3(dot(col, vec3(0.3, 0.55, 0.15))) * vec3(1.0, 0.94, 0.82), gray);
      col += vec3(0.72, 0.05, 0.04) * smoothstep(0.1, 0.55, v) * (hurt * 0.9 + low * (0.42 + 0.22 * sin(time * 5.0)));
      col = col * (1.06 + 0.1 * col) - 0.008;
      col *= 0.992 + 0.008 * sin(time * 23.0) * split;                       // the light of an old projector is not steady
      col += (rnd(uv + fract(floor(time * 24.0) * 0.137)) - 0.5) * 0.05;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

function initPost(canvas) {
  post.canvas = canvas;
  try {
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) return;
    const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const vs = compile(gl.VERTEX_SHADER, VERT);
    post.prog = {};
    for (const name in FRAG) {
      const p = gl.createProgram();
      gl.attachShader(p, vs); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, FRAG[name]));
      gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); }
      post.prog[name] = { p, u };
    }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    post.gl = gl; post.ok = true; post.scene = makeTexture(gl); post.w = 0;
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); post.ok = false; showPost(false); });
  } catch (e) { post.ok = false; console.warn('Glow effects are off:', e.message); }
}
function makeTexture(gl) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}
function makeTarget(gl, w, h) {
  const tex = makeTexture(gl), fb = gl.createFramebuffer();
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, w, h, 0, gl.RGB, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fb, w, h };
}
function showPost(on) {
  post.on = on && post.ok;
  if (post.canvas) post.canvas.style.display = post.on ? 'block' : 'none';
}
function sizePost(w, h) {
  if (!post.ok || (post.w === w && post.h === h)) return;
  const gl = post.gl;
  post.w = w; post.h = h; post.canvas.width = w; post.canvas.height = h;
  for (const k of ['a1', 'a2', 'b1', 'b2']) if (post[k]) { gl.deleteTexture(post[k].tex); gl.deleteFramebuffer(post[k].fb); }
  const w1 = Math.max(2, w >> 2), h1 = Math.max(2, h >> 2), w2 = Math.max(2, w >> 4), h2 = Math.max(2, h >> 4);
  post.a1 = makeTarget(gl, w1, h1); post.a2 = makeTarget(gl, w1, h1); post.b1 = makeTarget(gl, w2, h2); post.b2 = makeTarget(gl, w2, h2);
}
function pass(name, target, tex, sx, sy) {
  const gl = post.gl, { p, u } = post.prog[name];
  gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
  gl.viewport(0, 0, target ? target.w : post.w, target ? target.h : post.h);
  gl.useProgram(p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(u.t, 0);
  if (u.px) gl.uniform2f(u.px, sx, sy);
  return u;
}
// o: { time, hurt, low, gray, glitch, split, glow, shocks: [[x, y, radius, power]] } - places are 0..1 from the bottom left
function renderPost(source, o) {
  const gl = post.gl, draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3);
  sizePost(source.width, source.height);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, post.scene);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
  const { a1, a2, b1, b2 } = post;
  pass('bright', a1, post.scene, 1 / post.w, 1 / post.h); draw();
  pass('blur', a2, a1.tex, 1 / a1.w, 0); draw();
  pass('blur', a1, a2.tex, 0, 1 / a1.h); draw();
  pass('blur', b1, a1.tex, 1.4 / b1.w, 0); draw();
  pass('blur', b2, b1.tex, 0, 1.4 / b1.h); draw();
  pass('blur', b1, b2.tex, 2.6 / b1.w, 0); draw();
  pass('blur', b2, b1.tex, 0, 2.6 / b1.h); draw();
  const u = pass('final', null, post.scene);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, a1.tex); gl.uniform1i(u.b1, 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, b2.tex); gl.uniform1i(u.b2, 2);
  gl.uniform2f(u.res, post.w, post.h);
  for (const k of ['time', 'hurt', 'low', 'gray', 'glitch', 'split', 'glow', 'rush', 'heat']) gl.uniform1f(u[k], o[k] || 0);
  const s = new Float32Array(16);
  o.shocks.slice(-4).forEach((v, i) => s.set(v, i * 4));
  gl.uniform4fv(u.shock, s);
  draw();
}
