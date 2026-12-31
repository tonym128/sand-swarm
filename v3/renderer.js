// SANDSTORM 3D — Pure WebGL2 3D Diorama Renderer (Round 2: Optimized + Trails + X-Ray Beacons + Sunlit Desert)

export const FACTION_COLORS = [
  [1.00, 0.74, 0.18], // P1: Solar Gold
  [0.10, 0.80, 1.00], // P2: Cerulean Surge
  [1.00, 0.25, 0.44], // P3: Crimson Ember
  [0.18, 0.92, 0.56], // P4: Jade Mirage
];

export const FACTION_HEX = ['#ffbd2e', '#19ccff', '#ff4070', '#2eeb8f'];
export const FACTION_NAMES = ['Solar Gold', 'Cerulean', 'Crimson', 'Jade'];

// === Minimal Mat4 Math ===
function mat4Perspective(fovY, aspect, near, far) {
  const f = 1.0 / Math.tan(fovY * 0.5);
  const nf = 1.0 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl; zy /= zl; zz /= zl;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  let xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl; xy /= xl; xz /= xl;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
}

function mat4Mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
    o[c * 4 + 0] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
  return o;
}

function mat4Invert(m) {
  const inv = new Float32Array(16);
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10, b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30, b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-8) return null;
  det = 1.0 / det;

  inv[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  inv[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  inv[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  inv[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  inv[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  inv[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  inv[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  inv[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  inv[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  inv[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  inv[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  inv[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  inv[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  inv[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  inv[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  inv[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return inv;
}

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error('Shader compile error: ' + gl.getShaderInfoLog(s));
  }
  return s;
}

function createProgram(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('Program link error: ' + gl.getProgramInfoLog(p));
  }
  return p;
}

// === Geometry Builders ===
function pushQuad(out, a, b, c, d, n, col) {
  const verts = [a, b, c, a, c, d];
  for (const v of verts) {
    out.push(v[0], v[1], v[2], n[0], n[1], n[2], col[0], col[1], col[2]);
  }
}

function pushBox(out, cx, cy, cz, hx, hy, hz, rot, topCol, sideCol, accentCol) {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const xf = (lx, ly, lz) => [
    cx + lx * cos - lz * sin,
    cy + ly,
    cz + lx * sin + lz * cos,
  ];
  const nf = (nx, ny, nz) => [
    nx * cos - nz * sin,
    ny,
    nx * sin + nz * cos,
  ];

  pushQuad(out,
    xf(-hx, hy, -hz), xf(-hx, hy, hz), xf(hx, hy, hz), xf(hx, hy, -hz),
    [0, 1, 0], topCol
  );
  pushQuad(out,
    xf(-hx, -hy, hz), xf(-hx, -hy, -hz), xf(hx, -hy, -hz), xf(hx, -hy, hz),
    [0, -1, 0], sideCol
  );
  pushQuad(out,
    xf(-hx, -hy, hz), xf(hx, -hy, hz), xf(hx, hy, hz), xf(-hx, hy, hz),
    nf(0, 0, 1), sideCol
  );
  pushQuad(out,
    xf(hx, -hy, -hz), xf(-hx, -hy, -hz), xf(-hx, hy, -hz), xf(hx, hy, -hz),
    nf(0, 0, -1), sideCol
  );
  pushQuad(out,
    xf(hx, -hy, hz), xf(hx, -hy, -hz), xf(hx, hy, -hz), xf(hx, hy, hz),
    nf(1, 0, 0), accentCol
  );
  pushQuad(out,
    xf(-hx, -hy, -hz), xf(-hx, -hy, hz), xf(-hx, hy, hz), xf(-hx, hy, -hz),
    nf(-1, 0, 0), accentCol
  );
}

function pushCylinder(out, cx, cz, r, h, segs, topCol, sideCol) {
  const step = (Math.PI * 2) / segs;
  for (let i = 0; i < segs; i++) {
    const a0 = i * step, a1 = (i + 1) * step;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    const am = (a0 + a1) * 0.5;
    const nm = [Math.cos(am), 0, Math.sin(am)];

    pushQuad(out,
      [cx + c0 * r, 0, cz + s0 * r],
      [cx + c1 * r, 0, cz + s1 * r],
      [cx + c1 * r, h, cz + s1 * r],
      [cx + c0 * r, h, cz + s0 * r],
      nm, sideCol
    );
    out.push(
      cx, h, cz, 0, 1, 0, topCol[0], topCol[1], topCol[2],
      cx + c0 * r, h, cz + s0 * r, 0, 1, 0, topCol[0], topCol[1], topCol[2],
      cx + c1 * r, h, cz + s1 * r, 0, 1, 0, topCol[0], topCol[1], topCol[2],
    );
  }
}

// Sleek low-profile 4-triangle 3D dune crystal (CCW outward normals for backface culling + cohesive dunes!)
function buildSandGemMesh() {
  const top = [0, 0.74, 0];
  const p = [
    [1.06, -0.08, 0],
    [0, -0.08, 1.06],
    [-1.06, -0.08, 0],
    [0, -0.08, -1.06],
  ];
  const data = [];
  const pushTri = (a, b, c) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    data.push(
      a[0], a[1], a[2], nx, ny, nz,
      b[0], b[1], b[2], nx, ny, nz,
      c[0], c[1], c[2], nx, ny, nz,
    );
  };
  for (let i = 0; i < 4; i++) {
    const n = (i + 1) % 4;
    pushTri(top, p[n], p[i]);
  }
  return new Float32Array(data);
}

// 2-triangle unit quad on XZ plane (pos3) for soft radial shadows & glowing floor trails!
function buildUnitQuadXZ() {
  return new Float32Array([
    -1, 0, -1,  -1, 0, 1,   1, 0, 1,
    -1, 0, -1,   1, 0, 1,   1, 0, -1,
  ]);
}

// Ring mesh
function buildRingMesh(segs = 32, inner = 0.80) {
  const data = [];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);
    data.push(
      c0 * inner, 0, s0 * inner,
      c0, 0, s0,
      c1, 0, s1,
      c0 * inner, 0, s0 * inner,
      c1, 0, s1,
      c1 * inner, 0, s1 * inner,
    );
  }
  return new Float32Array(data);
}

// Vertical translucent beacon beam (2 crossed vertical quads, y = 0..1)
function buildBeamMesh() {
  const w = 0.42;
  return new Float32Array([
    -w, 0, 0,  w, 0, 0,  w * 0.25, 1, 0,
    -w, 0, 0,  w * 0.25, 1, 0, -w * 0.25, 1, 0,
    0, 0, -w,  0, 0, w,  0, 1, w * 0.25,
    0, 0, -w,  0, 1, w * 0.25, 0, 1, -w * 0.25,
  ]);
}

// === Shaders ===
const SOLID_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec3 aCol;

uniform mat4 uVP;
out vec3 vPos;
out vec3 vNorm;
out vec3 vCol;

void main() {
  vPos = aPos;
  vNorm = aNorm;
  vCol = aCol;
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

const SOLID_FS = `#version 300 es
precision highp float;
in vec3 vPos;
in vec3 vNorm;
in vec3 vCol;

uniform vec3 uCamPos;
uniform float uTime;
out vec4 fragColor;

void main() {
  vec3 N = normalize(vNorm);
  vec3 L = normalize(vec3(0.55, 0.85, 0.40));
  vec3 V = normalize(uCamPos - vPos);
  vec3 H = normalize(L + V);

  float diff = max(dot(N, L), 0.0);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.26;
  float spec = pow(max(dot(N, H), 0.0), 32.0) * 0.16;

  vec3 col = vCol;

  // Warmer sunlit desert sandstone basin floor with wind-carved ripples & tactical inlays
  if (abs(vPos.y) < 0.08 && N.y > 0.9) {
    float gx = abs(fract(vPos.x / 6.0 + 0.5) - 0.5);
    float gz = abs(fract(vPos.z / 6.0 + 0.5) - 0.5);
    float grid = smoothstep(0.025, 0.0, min(gx, gz));
    float ripple1 = sin(vPos.x * 0.45 + sin(vPos.z * 0.24) * 1.6) * 0.035;
    float ripple2 = cos(vPos.z * 0.65 - vPos.x * 0.18) * 0.015;
    col += vec3((ripple1 + ripple2) * 1.25, (ripple1 + ripple2) * 0.95, (ripple1 + ripple2) * 0.55);
    col = mix(col, vec3(0.52, 0.40, 0.28), grid * 0.22);

    // Subtle sunlit warm center glow + edge vignette
    float rad = length(vPos.xz * vec2(1.0, 1.45));
    col += vec3(0.06, 0.04, 0.015) * (1.0 - smoothstep(0.0, 38.0, rad));
    float edge = smoothstep(34.0, 58.0, rad);
    col *= (1.0 - edge * 0.20);
  } else if (vPos.y > 0.15) {
    // Rich sandstone strata bands + carved top rim sheen
    float strata = sin(vPos.y * 2.8 + vPos.x * 0.12) * 0.05;
    col += vec3(strata * 1.1, strata * 0.9, strata * 0.65);
    float topGlow = smoothstep(0.5, 1.0, N.y) * 0.10;
    col += vec3(topGlow * 1.1, topGlow * 0.92, topGlow * 0.62);
  }

  vec3 skyAmb = vec3(0.28, 0.30, 0.38);
  vec3 groundAmb = vec3(0.24, 0.17, 0.12);
  vec3 amb = mix(groundAmb, skyAmb, N.y * 0.5 + 0.5);

  vec3 sunCol = vec3(1.12, 1.00, 0.84);
  vec3 lit = col * (amb * 0.86 + sunCol * diff * 0.95)
    + vec3(1.0, 0.92, 0.74) * spec
    + vec3(1.0, 0.78, 0.46) * rim * max(N.y, 0.0);

  fragColor = vec4(lit, 1.0);
}`;

const SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
uniform mat4 uVP;
void main() {
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

const SHADOW_FS = `#version 300 es
precision highp float;
uniform vec4 uColor;
out vec4 fragColor;
void main() {
  fragColor = uColor;
}`;

// Fast soft-feathered radial contact shadow quad (2 triangles per grain!)
const SAND_SHADOW_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aVert;
layout(location = 1) in vec4 aInst0; // x, y, z, owner
layout(location = 2) in vec4 aInst1; // hp, encircled, speed, scale

uniform mat4 uVP;
out vec2 vLocal;
out float vAlpha;

void main() {
  float h = aInst0.y;
  float r = aInst1.w * (1.28 + h * 0.09);
  vec3 world = vec3(
    aInst0.x - h * 0.42 + aVert.x * r,
    0.045,
    aInst0.z - h * 0.34 + aVert.z * r
  );
  vLocal = aVert.xz;
  vAlpha = clamp(0.38 - h * 0.03, 0.15, 0.38);
  gl_Position = uVP * vec4(world, 1.0);
}`;

const SAND_SHADOW_FS = `#version 300 es
precision highp float;
in vec2 vLocal;
in float vAlpha;
out vec4 fragColor;
void main() {
  float d2 = dot(vLocal, vLocal);
  if (d2 > 1.0) discard;
  float soft = (1.0 - d2) * vAlpha;
  fragColor = vec4(0.06, 0.035, 0.02, soft);
}`;

// Glowing floor sand-flow trails & encirclement ember scorch decals
const TRAIL_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aVert;
layout(location = 1) in vec4 aInst0; // x, z, radius, owner
layout(location = 2) in vec4 aInst1; // life_norm, kind, 0, 0

uniform mat4 uVP;
uniform vec3 uPalette[4];
out vec2 vLocal;
out vec4 vCol;

void main() {
  int owner = clamp(int(aInst0.w + 0.5), 0, 3);
  float life = aInst1.x;
  float kind = aInst1.y; // 0=sand wake, 1=crush scorch
  float r = aInst0.z * (0.75 + 0.35 * (1.0 - life));
  vec3 world = vec3(aInst0.x + aVert.x * r, 0.055, aInst0.y + aVert.z * r);
  vec3 c = mix(uPalette[owner], vec3(1.0, 0.45, 0.18), kind * 0.65);
  float alpha = life * (kind > 0.5 ? 0.52 : 0.24);
  vLocal = aVert.xz;
  vCol = vec4(c, alpha);
  gl_Position = uVP * vec4(world, 1.0);
}`;

const TRAIL_FS = `#version 300 es
precision highp float;
in vec2 vLocal;
in vec4 vCol;
out vec4 fragColor;
void main() {
  float d2 = dot(vLocal, vLocal);
  if (d2 > 1.0) discard;
  float falloff = (1.0 - d2) * (1.0 - d2);
  fragColor = vec4(vCol.rgb, vCol.a * falloff);
}`;

const SAND_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aVert;
layout(location = 1) in vec3 aNorm;
layout(location = 2) in vec4 aInst0; // x, y, z, owner
layout(location = 3) in vec4 aInst1; // hp, encircled, speed, scale

uniform mat4 uVP;
uniform float uTime;
uniform vec3 uPalette[4];

out vec3 vNorm;
out vec3 vCol;
out float vEnc;
out float vHeight;

void main() {
  int owner = clamp(int(aInst0.w + 0.5), 0, 3);
  vec3 baseCol = uPalette[owner];
  float h = aInst0.y;
  float hp = aInst1.x;
  float enc = aInst1.y;
  float spd = aInst1.z;
  float sc = aInst1.w;

  float jitter = enc * sin(uTime * 36.0 + aInst0.x * 2.1 + aInst0.z * 1.7) * 0.24;
  float scale = sc * (1.0 + enc * 0.35);

  vec3 pos = vec3(aInst0.x, h + jitter, aInst0.z) + aVert * scale;

  vec3 col = baseCol * (0.86 + clamp(h * 0.09, 0.0, 0.40) + spd * 0.12);
  col *= (0.74 + 0.26 * hp);
  float pulse = 0.5 + 0.5 * sin(uTime * 22.0 + aInst0.x);
  col = mix(col, mix(vec3(1.0, 0.20, 0.10), vec3(1.0, 0.97, 0.86), pulse), clamp(enc * 0.92, 0.0, 1.0));

  vNorm = aNorm;
  vCol = col;
  vEnc = enc;
  vHeight = h;
  gl_Position = uVP * vec4(pos, 1.0);
}`;

const SAND_FS = `#version 300 es
precision highp float;
in vec3 vNorm;
in vec3 vCol;
in float vEnc;
in float vHeight;

out vec4 fragColor;

void main() {
  vec3 N = normalize(vNorm);
  vec3 L = normalize(vec3(0.55, 0.85, 0.40));
  // Soft wrap diffuse keeps cohesive sunlit dunes without harsh triangular facets
  float diff = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0);
  float lit = 0.48 + diff * 0.66;
  vec3 col = vCol * lit;
  float glint = pow(max(dot(N, normalize(vec3(0.32, 0.90, 0.28))), 0.0), 14.0) * (0.14 + vHeight * 0.032);
  col += vec3(glint) + vec3(0.45, 0.14, 0.05) * vEnc;
  fragColor = vec4(col, 1.0);
}`;

const SPARK_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aVert;
layout(location = 1) in vec4 aInst0; // x, y, z, size
layout(location = 2) in vec4 aInst1; // owner, life_norm, is_encircle, 0

uniform mat4 uVP;
uniform vec3 uPalette[4];
out vec4 vCol;

void main() {
  int owner = clamp(int(aInst1.x + 0.5), 0, 3);
  float life = aInst1.y;
  float isEnc = aInst1.z;
  float sc = aInst0.w * (0.30 + 0.72 * life);
  vec3 pos = aInst0.xyz + aVert * vec3(sc, sc * (1.0 + isEnc * 0.75), sc);
  // Rich plasma-amber & faction ember tint (zero flat-white blowout!)
  vec3 ember = mix(vec3(1.0, 0.52, 0.14), vec3(1.0, 0.88, 0.45), life);
  vec3 c = mix(uPalette[owner], ember, 0.35 + 0.45 * isEnc);
  vCol = vec4(c, life * 0.90);
  gl_Position = uVP * vec4(pos, 1.0);
}`;

const SPARK_FS = `#version 300 es
precision highp float;
in vec4 vCol;
out vec4 fragColor;
void main() {
  fragColor = vCol;
}`;

// GPU-animated drifting 3D desert wind dust motes
const MOTE_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aSeed; // x0, y0, z0
uniform mat4 uVP;
uniform float uTime;
out float vAlpha;

void main() {
  float x = mod(aSeed.x + uTime * 3.8 + 58.0, 116.0) - 58.0;
  float y = aSeed.y + sin(uTime * 1.4 + aSeed.z * 0.3) * 1.4;
  float z = mod(aSeed.z + uTime * 1.1 + 40.0, 80.0) - 40.0;
  vAlpha = 0.22 + 0.18 * sin(uTime * 2.2 + aSeed.x);
  gl_Position = uVP * vec4(x, y, z, 1.0);
  gl_PointSize = 2.6 + fract(aSeed.x * 0.17) * 2.2;
}`;

const MOTE_FS = `#version 300 es
precision highp float;
in float vAlpha;
out vec4 fragColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d);
  if (r2 > 0.25) discard;
  fragColor = vec4(1.0, 0.86, 0.58, vAlpha * (1.0 - r2 * 4.0));
}`;

const RING_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aVert;
layout(location = 1) in vec4 aInst0; // x, y, z, radius
layout(location = 2) in vec4 aInst1; // owner, life_norm, 0, 0

uniform mat4 uVP;
uniform vec3 uPalette[4];
out vec4 vCol;

void main() {
  int owner = clamp(int(aInst1.x + 0.5), 0, 3);
  float life = aInst1.y;
  float r = aInst0.w;
  vec3 pos = vec3(aInst0.x + aVert.x * r, aInst0.y + 0.15, aInst0.z + aVert.z * r);
  vec3 c = mix(uPalette[owner], vec3(1.0, 0.92, 0.65), 0.5);
  vCol = vec4(c, life * 0.88);
  gl_Position = uVP * vec4(pos, 1.0);
}`;

const RING_FS = `#version 300 es
precision highp float;
in vec4 vCol;
out vec4 fragColor;
void main() {
  fragColor = vCol;
}`;

const BEACON_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec3 aVert;
uniform mat4 uVP;
uniform vec3 uCenter;
uniform float uScale;
uniform float uRot;
uniform float uHeightScale;
out float vY;

void main() {
  float c = cos(uRot), s = sin(uRot);
  vec3 p = vec3(
    (aVert.x * c - aVert.z * s) * uScale,
    aVert.y * uHeightScale,
    (aVert.x * s + aVert.z * c) * uScale
  );
  vY = clamp(aVert.y, 0.0, 1.0);
  gl_Position = uVP * vec4(uCenter + p, 1.0);
}`;

const BEACON_FS = `#version 300 es
precision highp float;
in float vY;
uniform vec4 uColor;
uniform float uFadeTop;
out vec4 fragColor;
void main() {
  float fade = uFadeTop > 0.5 ? (1.0 - vY) * (1.0 - vY * 0.4) : 1.0;
  fragColor = vec4(uColor.rgb, uColor.a * fade);
}`;

export class SandstormRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    if (!gl) {
      throw new Error('WebGL2 is required to run SANDSTORM 3D.');
    }
    this.gl = gl;

    this.camPresets = [
      { name: 'Isometric 3D', yaw: 0.0, pitch: 0.78, dist: 96 },
      { name: 'Low Dramatic', yaw: 0.26, pitch: 0.50, dist: 86 },
      { name: 'Tactical High', yaw: 0.0, pitch: 1.18, dist: 98 },
    ];
    this.presetIdx = 0;
    this.camYaw = 0.0;
    this.camPitch = 0.78;
    this.camDist = 96.0;
    this.targetYaw = 0.0;
    this.targetPitch = 0.78;
    this.targetDist = 96.0;

    this.vp = new Float32Array(16);
    this.invVP = null;
    this.camPos = [0, 70, 70];
    this.time = 0;

    this.initPrograms();
    this.initBuffers();
    this.resize();
  }

  initPrograms() {
    const gl = this.gl;
    this.solidProg = createProgram(gl, SOLID_VS, SOLID_FS);
    this.shadowProg = createProgram(gl, SHADOW_VS, SHADOW_FS);
    this.sandShadowProg = createProgram(gl, SAND_SHADOW_VS, SAND_SHADOW_FS);
    this.trailProg = createProgram(gl, TRAIL_VS, TRAIL_FS);
    this.sandProg = createProgram(gl, SAND_VS, SAND_FS);
    this.sparkProg = createProgram(gl, SPARK_VS, SPARK_FS);
    this.ringProg = createProgram(gl, RING_VS, RING_FS);
    this.beaconProg = createProgram(gl, BEACON_VS, BEACON_FS);
    this.moteProg = createProgram(gl, MOTE_VS, MOTE_FS);

    const flatPal = new Float32Array(FACTION_COLORS.flat());
    for (const prog of [this.sandProg, this.sparkProg, this.ringProg, this.trailProg]) {
      gl.useProgram(prog);
      gl.uniform3fv(gl.getUniformLocation(prog, 'uPalette'), flatPal);
    }
  }

  initBuffers() {
    const gl = this.gl;

    this.staticVao = gl.createVertexArray();
    this.staticVbo = gl.createBuffer();
    this.staticVertCount = 0;

    this.obsShadowVao = gl.createVertexArray();
    this.obsShadowVbo = gl.createBuffer();
    this.obsShadowVertCount = 0;

    // 4-tri sand gem mesh (12 verts)
    const gemData = buildSandGemMesh();
    this.gemVertCount = gemData.length / 6;
    this.gemVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.gemVbo);
    gl.bufferData(gl.ARRAY_BUFFER, gemData, gl.STATIC_DRAW);

    // 2-tri XZ quad for soft shadows & trails
    const quadData = buildUnitQuadXZ();
    this.quadVertCount = quadData.length / 3;
    this.quadVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, quadData, gl.STATIC_DRAW);

    // Ring mesh
    const ringData = buildRingMesh(32, 0.80);
    this.ringVertCount = ringData.length / 3;
    this.ringVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ringVbo);
    gl.bufferData(gl.ARRAY_BUFFER, ringData, gl.STATIC_DRAW);

    // Vertical light beam mesh
    const beamData = buildBeamMesh();
    this.beamVertCount = beamData.length / 3;
    this.beamVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.beamVbo);
    gl.bufferData(gl.ARRAY_BUFFER, beamData, gl.STATIC_DRAW);

    // Dynamic instance buffers
    this.particleInstVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleInstVbo);
    gl.bufferData(gl.ARRAY_BUFFER, 4800 * 8 * 4, gl.DYNAMIC_DRAW);

    this.sparkInstVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkInstVbo);
    gl.bufferData(gl.ARRAY_BUFFER, 1024 * 8 * 4, gl.DYNAMIC_DRAW);

    this.ringInstVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ringInstVbo);
    gl.bufferData(gl.ARRAY_BUFFER, 128 * 8 * 4, gl.DYNAMIC_DRAW);

    this.trailInstVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.trailInstVbo);
    gl.bufferData(gl.ARRAY_BUFFER, 512 * 8 * 4, gl.DYNAMIC_DRAW);

    // Sand 3D VAO
    this.sandVao = gl.createVertexArray();
    gl.bindVertexArray(this.sandVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.gemVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleInstVbo);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribDivisor(2, 1);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, 32, 16);
    gl.vertexAttribDivisor(3, 1);

    // Sand shadow VAO (2-tri radial soft shadow!)
    this.sandShadowVao = gl.createVertexArray();
    gl.bindVertexArray(this.sandShadowVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleInstVbo);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.vertexAttribDivisor(2, 1);

    // Floor Trails VAO
    this.trailVao = gl.createVertexArray();
    gl.bindVertexArray(this.trailVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.trailInstVbo);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.vertexAttribDivisor(2, 1);

    // Spark VAO
    this.sparkVao = gl.createVertexArray();
    gl.bindVertexArray(this.sparkVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.gemVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkInstVbo);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.vertexAttribDivisor(2, 1);

    // Shockwave Ring VAO
    this.ringVao = gl.createVertexArray();
    gl.bindVertexArray(this.ringVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ringVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ringInstVbo);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.vertexAttribDivisor(2, 1);

    // Beacon VAOs
    this.beaconRingVao = gl.createVertexArray();
    gl.bindVertexArray(this.beaconRingVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.ringVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);

    this.beaconPinVao = gl.createVertexArray();
    gl.bindVertexArray(this.beaconPinVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.gemVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);

    this.beaconBeamVao = gl.createVertexArray();
    gl.bindVertexArray(this.beaconBeamVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.beamVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);

    // 84 atmospheric desert dust motes
    this.moteCount = 84;
    const motes = new Float32Array(this.moteCount * 3);
    for (let i = 0; i < this.moteCount; i++) {
      motes[i * 3 + 0] = (Math.random() - 0.5) * 112;
      motes[i * 3 + 1] = 3.5 + Math.random() * 14.0;
      motes[i * 3 + 2] = (Math.random() - 0.5) * 76;
    }
    this.moteVao = gl.createVertexArray();
    this.moteVbo = gl.createBuffer();
    gl.bindVertexArray(this.moteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.moteVbo);
    gl.bufferData(gl.ARRAY_BUFFER, motes, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);

    gl.bindVertexArray(null);
  }

  rebuildArenaGeometry(halfW, halfD, obstaclesFloatView, obstacleCount) {
    const gl = this.gl;
    const verts = [];
    const shadows = [];

    // 1. Warmer Sunlit Desert Sandstone Plinth
    const floorTop = [0.33, 0.26, 0.19];
    const plinthSide = [0.12, 0.10, 0.13];
    const plinthAccent = [0.16, 0.13, 0.16];
    pushBox(verts, 0, -2.5, 0, halfW + 1.2, 2.5, halfD + 1.2, 0, floorTop, plinthSide, plinthAccent);

    // 2. Sculpted Sandstone Arena Parapets
    const rimTop = [0.58, 0.46, 0.34];
    const rimSide = [0.34, 0.27, 0.21];
    const rimAcc = [0.42, 0.33, 0.25];
    const rimH = 1.65;
    const rimT = 0.95;
    pushBox(verts, 0, rimH * 0.5, -halfD - rimT * 0.5, halfW + rimT * 1.2, rimH * 0.5, rimT * 0.5, 0, rimTop, rimSide, rimAcc);
    pushBox(verts, 0, rimH * 0.5, halfD + rimT * 0.5, halfW + rimT * 1.2, rimH * 0.5, rimT * 0.5, 0, rimTop, rimSide, rimAcc);
    pushBox(verts, -halfW - rimT * 0.5, rimH * 0.5, 0, rimT * 0.5, rimH * 0.5, halfD, 0, rimTop, rimSide, rimAcc);
    pushBox(verts, halfW + rimT * 0.5, rimH * 0.5, 0, rimT * 0.5, rimH * 0.5, halfD, 0, rimTop, rimSide, rimAcc);

    const sunDx = -0.55 / 0.85;
    const sunDz = -0.40 / 0.85;

    const styles = [
      { top: [0.74, 0.60, 0.44], side: [0.44, 0.34, 0.26], acc: [0.54, 0.42, 0.32] }, // Warm Sandstone Monolith
      { top: [0.52, 0.48, 0.52], side: [0.26, 0.25, 0.30], acc: [0.34, 0.32, 0.38] }, // Obsidian Basalt Pillar
      { top: [0.84, 0.68, 0.42], side: [0.50, 0.38, 0.24], acc: [0.62, 0.48, 0.30] }, // Gilded Sun Ruin
    ];

    for (let i = 0; i < obstacleCount; i++) {
      const b = i * 8;
      const kind = Math.round(obstaclesFloatView[b]);
      const x = obstaclesFloatView[b + 1];
      const z = obstaclesFloatView[b + 2];
      const hx = obstaclesFloatView[b + 3];
      const hz = obstaclesFloatView[b + 4];
      const h = obstaclesFloatView[b + 5];
      const rot = obstaclesFloatView[b + 6];
      const styleIdx = Math.round(obstaclesFloatView[b + 7]) % styles.length;
      const st = styles[styleIdx];

      if (kind === 1) {
        pushCylinder(verts, x, z, hx, h, 16, st.top, st.side);
        pushCylinder(verts, x, z, hx * 0.82, h + 0.55, 16, [st.top[0] + 0.08, st.top[1] + 0.07, st.top[2] + 0.05], st.acc);

        const sx = x + sunDx * h * 0.58;
        const sz = z + sunDz * h * 0.58;
        const sr = hx * 1.12;
        const segs = 14;
        for (let k = 0; k < segs; k++) {
          const a0 = (k / segs) * Math.PI * 2;
          const a1 = ((k + 1) / segs) * Math.PI * 2;
          shadows.push(
            x, 0.03, z,
            sx + Math.cos(a0) * sr, 0.03, sz + Math.sin(a0) * sr,
            sx + Math.cos(a1) * sr, 0.03, sz + Math.sin(a1) * sr,
          );
        }
      } else {
        pushBox(verts, x, h * 0.5, z, hx, h * 0.5, hz, rot, st.top, st.side, st.acc);
        pushBox(verts, x, h + 0.35, z, hx * 0.84, 0.35, hz * 0.84, rot,
          [st.top[0] + 0.08, st.top[1] + 0.07, st.top[2] + 0.05], st.acc, st.side);

        const cos = Math.cos(rot), sin = Math.sin(rot);
        const ox = sunDx * h * 0.62, oz = sunDz * h * 0.62;
        const corner = (lx, lz, off) => [
          x + lx * cos - lz * sin + (off ? ox : 0),
          0.03,
          z + lx * sin + lz * cos + (off ? oz : 0),
        ];
        const c0 = corner(-hx, -hz, true);
        const c1 = corner(hx, -hz, true);
        const c2 = corner(hx, hz, true);
        const c3 = corner(-hx, hz, true);
        shadows.push(...c0, ...c1, ...c2, ...c0, ...c2, ...c3);
        const b0 = corner(-hx, -hz, false);
        const b1 = corner(hx, -hz, false);
        const b2 = corner(hx, hz, false);
        const b3 = corner(-hx, hz, false);
        shadows.push(
          ...b0, ...c0, ...c1, ...b0, ...c1, ...b1,
          ...b1, ...c1, ...c2, ...b1, ...c2, ...b2,
          ...b2, ...c2, ...c3, ...b2, ...c3, ...b3,
          ...b3, ...c3, ...c0, ...b3, ...c0, ...b0,
        );
      }
    }

    gl.bindVertexArray(this.staticVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.staticVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
    this.staticVertCount = verts.length / 9;

    gl.bindVertexArray(this.obsShadowVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.obsShadowVbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shadows), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
    this.obsShadowVertCount = shadows.length / 3;

    gl.bindVertexArray(null);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.gl.viewport(0, 0, w, h);
  }

  cycleCameraPreset() {
    this.presetIdx = (this.presetIdx + 1) % this.camPresets.length;
    const p = this.camPresets[this.presetIdx];
    this.targetYaw = p.yaw;
    this.targetPitch = p.pitch;
    this.targetDist = p.dist;
    return p.name;
  }

  orbitCamera(dyaw, dpitch) {
    this.targetYaw += dyaw;
    this.targetPitch = Math.max(0.32, Math.min(1.42, this.targetPitch + dpitch));
  }

  zoomCamera(delta) {
    this.targetDist = Math.max(58, Math.min(145, this.targetDist + delta));
  }

  screenToFloor(clientX, clientY) {
    if (!this.invVP) return null;
    const rect = this.canvas.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((clientY - rect.top) / rect.height) * 2;

    const unproject = (ndcZ) => {
      const m = this.invVP;
      const x = m[0] * nx + m[4] * ny + m[8] * ndcZ + m[12];
      const y = m[1] * nx + m[5] * ny + m[9] * ndcZ + m[13];
      const z = m[2] * nx + m[6] * ny + m[10] * ndcZ + m[14];
      const w = m[3] * nx + m[7] * ny + m[11] * ndcZ + m[15];
      return [x / w, y / w, z / w];
    };

    const p0 = unproject(-1);
    const p1 = unproject(1);
    const dy = p1[1] - p0[1];
    if (Math.abs(dy) < 1e-5) return null;
    const t = -p0[1] / dy;
    if (t < 0) return null;
    return {
      x: p0[0] + (p1[0] - p0[0]) * t,
      z: p0[2] + (p1[2] - p0[2]) * t,
    };
  }

  render(dt, wasmData) {
    const gl = this.gl;
    this.time += dt;

    const ease = Math.min(1, dt * 8.0);
    this.camYaw += (this.targetYaw - this.camYaw) * ease;
    this.camPitch += (this.targetPitch - this.camPitch) * ease;
    this.camDist += (this.targetDist - this.camDist) * ease;

    const shake = (wasmData.shake || 0) * 0.9;
    const sx = Math.sin(this.time * 67.0) * shake;
    const sy = Math.cos(this.time * 53.0) * shake * 0.6;

    const ex = Math.sin(this.camYaw) * Math.cos(this.camPitch) * this.camDist + sx;
    const ey = Math.sin(this.camPitch) * this.camDist + sy;
    const ez = Math.cos(this.camYaw) * Math.cos(this.camPitch) * this.camDist;
    this.camPos = [ex, ey, ez];

    const aspect = this.canvas.width / Math.max(1, this.canvas.height);
    // Keep the arena's full width in view on narrow screens (phones in portrait):
    // below 16:9, widen the vertical FOV so the horizontal FOV stays at the 16:9 value.
    const DESIGN_ASPECT = 16 / 9;
    const BASE_FOV_Y = 0.68;
    const fovY = aspect >= DESIGN_ASPECT
      ? BASE_FOV_Y
      : Math.min(1.9, 2 * Math.atan(Math.tan(BASE_FOV_Y * 0.5) * DESIGN_ASPECT / aspect));
    const proj = mat4Perspective(fovY, aspect, 1.0, 420.0);
    const view = mat4LookAt(this.camPos, [sx * 0.4, 0, 0], [0, 1, 0]);
    this.vp = mat4Mul(proj, view);
    this.invVP = mat4Invert(this.vp);

    // Warm deep twilight-indigo desert backdrop
    gl.clearColor(0.068, 0.078, 0.118, 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.BLEND);

    // 1. Arena plinth & 3D monoliths
    gl.useProgram(this.solidProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.solidProg, 'uVP'), false, this.vp);
    gl.uniform3fv(gl.getUniformLocation(this.solidProg, 'uCamPos'), this.camPos);
    gl.uniform1f(gl.getUniformLocation(this.solidProg, 'uTime'), this.time);
    gl.bindVertexArray(this.staticVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.staticVertCount);

    // 2. Projected obstacle ground shadows
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.useProgram(this.shadowProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.shadowProg, 'uVP'), false, this.vp);
    gl.uniform4f(gl.getUniformLocation(this.shadowProg, 'uColor'), 0.04, 0.025, 0.015, 0.40);
    gl.bindVertexArray(this.obsShadowVao);
    gl.drawArrays(gl.TRIANGLES, 0, this.obsShadowVertCount);

    // 3. Luminous sand-flow floor trails & encirclement ember scorch decals
    const tCount = wasmData.trailCount;
    if (tCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.trailInstVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, wasmData.trails.subarray(0, tCount * 8));
      gl.useProgram(this.trailProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.trailProg, 'uVP'), false, this.vp);
      gl.bindVertexArray(this.trailVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.quadVertCount, tCount);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }

    // 4. Upload & draw soft contact shadows + 3D faceted sand gems
    const pCount = wasmData.particleCount;
    if (pCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleInstVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, wasmData.particles.subarray(0, pCount * 8));

      gl.useProgram(this.sandShadowProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.sandShadowProg, 'uVP'), false, this.vp);
      gl.bindVertexArray(this.sandShadowVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.quadVertCount, pCount);

      gl.disable(gl.BLEND);
      gl.depthMask(true);
      gl.enable(gl.CULL_FACE);
      gl.useProgram(this.sandProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.sandProg, 'uVP'), false, this.vp);
      gl.uniform1f(gl.getUniformLocation(this.sandProg, 'uTime'), this.time);
      gl.bindVertexArray(this.sandVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.gemVertCount, pCount);
      gl.disable(gl.CULL_FACE);
    } else {
      gl.depthMask(true);
    }

    // 5. Additive FX: 3D Cursor Beacons + Light Spires + Encirclement Vortex Halos + Rings + Sparks
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);

    gl.useProgram(this.beaconProg);
    const uVP = gl.getUniformLocation(this.beaconProg, 'uVP');
    const uCenter = gl.getUniformLocation(this.beaconProg, 'uCenter');
    const uScale = gl.getUniformLocation(this.beaconProg, 'uScale');
    const uRot = gl.getUniformLocation(this.beaconProg, 'uRot');
    const uHeightScale = gl.getUniformLocation(this.beaconProg, 'uHeightScale');
    const uColor = gl.getUniformLocation(this.beaconProg, 'uColor');
    const uFadeTop = gl.getUniformLocation(this.beaconProg, 'uFadeTop');
    gl.uniformMatrix4fv(uVP, false, this.vp);

    const pInfo = wasmData.playerInfo;
    for (let pi = 0; pi < 4; pi++) {
      const b = pi * 20;
      if (pInfo[b] < 0.5 || pInfo[b + 10] < 0.5) continue;
      const cx = pInfo[b + 3];
      const cz = pInfo[b + 4];
      const isAI = pInfo[b + 2] > 0.5;
      const surging = pInfo[b + 16] > 0.5;
      const col = FACTION_COLORS[pi];
      const pulse = 1.0 + Math.sin(this.time * (surging ? 14.0 : 5.0) + pi) * (surging ? 0.16 : 0.10);

      // Ground ring + pull ripple (amplified during Sandstorm Surge!)
      gl.uniform1f(uFadeTop, 0.0);
      gl.bindVertexArray(this.beaconRingVao);
      gl.uniform3f(uCenter, cx, 0.14, cz);
      gl.uniform1f(uScale, (isAI ? 2.6 : 3.3) * pulse * (surging ? 1.28 : 1.0));
      gl.uniform1f(uRot, this.time * (surging ? 4.8 : 1.6));
      gl.uniform1f(uHeightScale, 1.0);
      gl.uniform4f(uColor, surging ? 1.0 : col[0], surging ? 0.92 : col[1], surging ? 0.55 : col[2], isAI ? 0.55 : 0.95);
      gl.drawArrays(gl.TRIANGLES, 0, this.ringVertCount);

      const rippleR = 0.8 + ((this.time * (surging ? 4.0 : 2.2) + pi * 0.5) % 1.0) * (surging ? 5.2 : 3.8);
      const rippleA = (1.0 - (rippleR - 0.8) / (surging ? 5.2 : 3.8)) * (surging ? 0.72 : (isAI ? 0.28 : 0.55));
      gl.uniform1f(uScale, rippleR);
      gl.uniform4f(uColor, col[0], col[1], col[2], rippleA);
      gl.drawArrays(gl.TRIANGLES, 0, this.ringVertCount);

      // Tall translucent vertical beacon spire
      gl.bindVertexArray(this.beaconBeamVao);
      gl.uniform1f(uFadeTop, 1.0);
      gl.uniform3f(uCenter, cx, 0.15, cz);
      gl.uniform1f(uScale, (isAI ? 0.85 : 1.35) * (surging ? 1.45 : 1.0));
      gl.uniform1f(uRot, this.time * (surging ? 3.5 : 1.2) + pi);
      gl.uniform1f(uHeightScale, (isAI ? 9.5 : 14.5) * (surging ? 1.32 : 1.0));
      gl.uniform4f(uColor, surging ? 1.0 : col[0], surging ? 0.90 : col[1], surging ? 0.55 : col[2], surging ? 0.55 : (isAI ? 0.22 : 0.40));
      gl.drawArrays(gl.TRIANGLES, 0, this.beamVertCount);

      // Hovering 3D beacon crystal pin
      gl.bindVertexArray(this.beaconPinVao);
      gl.uniform1f(uFadeTop, 0.0);
      const bob = Math.sin(this.time * 4.2 + pi) * 0.45;
      gl.uniform3f(uCenter, cx, (isAI ? 3.5 : 4.2) + bob, cz);
      gl.uniform1f(uScale, (isAI ? 0.8 : 1.1) * (surging ? 1.25 : 1.0));
      gl.uniform1f(uRot, this.time * (surging ? 6.0 : 2.5));
      gl.uniform1f(uHeightScale, isAI ? 1.5 : 2.1);
      gl.uniform4f(uColor, col[0], col[1], col[2], isAI ? 0.65 : 0.95);
      gl.drawArrays(gl.TRIANGLES, 0, this.gemVertCount);

      // X-Ray silhouette ring for Human cursors
      if (!isAI) {
        gl.disable(gl.DEPTH_TEST);
        gl.bindVertexArray(this.beaconRingVao);
        gl.uniform3f(uCenter, cx, 0.16, cz);
        gl.uniform1f(uScale, 3.0 * pulse);
        gl.uniform1f(uRot, -this.time * 2.0);
        gl.uniform1f(uHeightScale, 1.0);
        gl.uniform4f(uColor, col[0], col[1], col[2], 0.34);
        gl.drawArrays(gl.TRIANGLES, 0, this.ringVertCount);
        gl.enable(gl.DEPTH_TEST);
      }

      // 3D Encirclement Danger Vortex Halo around trapped dunes!
      const encCount = pInfo[b + 11];
      if (encCount > 10) {
        const ecx = pInfo[b + 13];
        const ecy = pInfo[b + 14];
        const ecz = pInfo[b + 15];
        const intensity = Math.min(1.0, encCount / 60.0);
        const haloR = 3.2 + Math.sin(this.time * 12.0) * 0.55 + intensity * 2.2;
        gl.bindVertexArray(this.beaconRingVao);
        gl.uniform3f(uCenter, ecx, ecy + 0.5, ecz);
        gl.uniform1f(uScale, haloR);
        gl.uniform1f(uRot, this.time * 4.5);
        gl.uniform1f(uHeightScale, 1.0);
        gl.uniform4f(uColor, 1.0, 0.25, 0.12, 0.55 + 0.35 * intensity);
        gl.drawArrays(gl.TRIANGLES, 0, this.ringVertCount);
      }
    }

    // Shockwave rings
    const rCount = wasmData.ringCount;
    if (rCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.ringInstVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, wasmData.rings.subarray(0, rCount * 8));
      gl.useProgram(this.ringProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.ringProg, 'uVP'), false, this.vp);
      gl.bindVertexArray(this.ringVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.ringVertCount, rCount);
    }

    // 3D Sparks (standard alpha blend -> crisp plasma embers, ZERO white blowout!)
    const sCount = wasmData.sparkCount;
    if (sCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkInstVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, wasmData.sparks.subarray(0, sCount * 8));
      gl.useProgram(this.sparkProg);
      gl.uniformMatrix4fv(gl.getUniformLocation(this.sparkProg, 'uVP'), false, this.vp);
      gl.bindVertexArray(this.sparkVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, this.gemVertCount, sCount);
    }

    // Atmospheric drifting 3D desert dust motes
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.moteProg);
    gl.uniformMatrix4fv(gl.getUniformLocation(this.moteProg, 'uVP'), false, this.vp);
    gl.uniform1f(gl.getUniformLocation(this.moteProg, 'uTime'), this.time);
    gl.bindVertexArray(this.moteVao);
    gl.drawArrays(gl.POINTS, 0, this.moteCount);

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }
}
