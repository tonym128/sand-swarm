// PRISM SANDS — WebGL2 2.5D Lit & Shaded Renderer

export const WORLD_W = 1280;
export const WORLD_H = 800;

export const FACTION_COLORS = [
  { name: 'Cyan',    hex: '#29e3ff', rgb: [0.16, 0.89, 1.00] },
  { name: 'Crimson', hex: '#ff4365', rgb: [1.00, 0.26, 0.40] },
  { name: 'Amber',   hex: '#ffc43d', rgb: [1.00, 0.77, 0.24] },
  { name: 'Violet',  hex: '#c77dff', rgb: [0.78, 0.49, 1.00] },
];

const MAX_GRAINS = 4800;
const MAX_SPARKS = 1024;
const MAX_OBSTACLES = 32;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(s);
    gl.deleteShader(s);
    throw new Error('Shader compile error: ' + log);
  }
  return s;
}

function createProgram(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(p);
    gl.deleteProgram(p);
    throw new Error('Program link error: ' + log);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return p;
}

// ---------------------------------------------------------------------------
// 1. Floor + Analytical 2.5D Obstacle Shadows Shader
// ---------------------------------------------------------------------------
const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 v_uv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  v_uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

const FLOOR_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_worldSize;
uniform float u_time;
uniform int u_obsCount;
uniform vec4 u_obsA[${MAX_OBSTACLES}]; // type, x, y, hx
uniform vec4 u_obsB[${MAX_OBSTACLES}]; // hy, angle, height, bevel
uniform sampler2D u_trailTex;
uniform float u_encIntensity;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float sdObs(vec2 p, vec4 a, vec4 b) {
  vec2 d = p - a.yz;
  if (a.x > 0.5) {
    return length(d) - a.w;
  }
  float c = cos(b.y), s = sin(b.y);
  vec2 lp = vec2(d.x * c + d.y * s, -d.x * s + d.y * c);
  vec2 q = abs(lp) - max(vec2(1.0), vec2(a.w, b.x) - vec2(b.w));
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - b.w;
}

void main() {
  // World coordinate (y=0 top, y=800 bottom)
  vec2 wp = vec2(v_uv.x * u_worldSize.x, (1.0 - v_uv.y) * u_worldSize.y);

  // Base volcanic obsidian sand floor with subtle radial vignette & light gradient
  vec2 centerNorm = (wp / u_worldSize) - 0.5;
  float vig = 1.0 - dot(centerNorm, centerNorm) * 0.65;
  float sunGrad = 1.0 - (wp.x / u_worldSize.x * 0.18 + wp.y / u_worldSize.y * 0.22);
  vec3 col = vec3(0.055, 0.075, 0.125) * (0.82 + 0.36 * sunGrad) * vig;

  // Fine sand ripple & grain texture
  float ripple = sin(wp.x * 0.032 + wp.y * 0.022 + sin(wp.y * 0.015) * 1.4) * 0.5 + 0.5;
  float micro = hash21(floor(wp * 0.5));
  col += vec3(0.012, 0.016, 0.024) * ripple + vec3(0.008) * (micro - 0.5);

  // Subtle prism tactical grid
  vec2 grid = abs(fract(wp / 80.0 - 0.5) - 0.5) / fwidth(wp / 80.0);
  float gLine = 1.0 - min(min(grid.x, grid.y), 1.0);
  col += vec3(0.04, 0.09, 0.16) * gLine * 0.38;

  // Center tactical emblem ring
  float dc = length(wp - u_worldSize * 0.5);
  float ring = smoothstep(2.5, 0.0, abs(dc - 160.0)) + smoothstep(2.0, 0.0, abs(dc - 290.0)) * 0.5;
  col += vec3(0.07, 0.16, 0.26) * ring * 0.45;

  // Analytical 2.5D directional sun shadows cast by obstacles (sun from upper-left)
  vec2 sunDir = normalize(vec2(-0.62, -0.78));
  float shadow = 1.0;
  float rimGlow = 0.0;

  for (int i = 0; i < ${MAX_OBSTACLES}; ++i) {
    if (i >= u_obsCount) break;
    vec4 a = u_obsA[i];
    vec4 b = u_obsB[i];
    float h = b.z;
    // Sample shifted along opposite sun direction for projected shadow footprint
    vec2 shadowPos = wp + sunDir * (h * 0.92);
    float dShad = sdObs(shadowPos, a, b);
    float s1 = smoothstep(-6.0, 14.0, dShad);
    // Mid-height sample for solid connected shadow volume
    vec2 midPos = wp + sunDir * (h * 0.45);
    float dMid = sdObs(midPos, a, b);
    float s2 = smoothstep(-4.0, 10.0, dMid);
    shadow = min(shadow, mix(0.32, 1.0, min(s1, s2)));

    // Subtle ambient occlusion + prism floor bounce right around obstacle base
    float dBase = sdObs(wp, a, b);
    if (dBase > 0.0 && dBase < 24.0) {
      float ao = smoothstep(0.0, 14.0, dBase);
      shadow *= mix(0.65, 1.0, ao);
      rimGlow += exp(-dBase * 0.12) * 0.14;
    }
  }

  col *= shadow;
  col += vec3(0.10, 0.26, 0.42) * rimGlow;

  // Composite lush persistent sand trails
  vec4 trail = texture(u_trailTex, v_uv);
  col += trail.rgb * 0.62;

  // Arena inner border frame glow
  float edgeDist = min(min(wp.x, u_worldSize.x - wp.x), min(wp.y, u_worldSize.y - wp.y));
  float borderGlow = smoothstep(18.0, 0.0, edgeDist);
  vec3 borderCol = mix(vec3(0.14, 0.45, 0.72), vec3(1.0, 0.35, 0.55), u_encIntensity * 0.5);
  col += borderCol * borderGlow * 0.42;

  fragColor = vec4(col, 1.0);
}`;

// ---------------------------------------------------------------------------
// 2. Trail Fade & Stamp Shaders
// ---------------------------------------------------------------------------
const TRAIL_FADE_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_prevTex;
void main() {
  vec4 c = texture(u_prevTex, v_uv);
  fragColor = vec4(c.rgb * 0.895 - 0.002, 1.0);
}`;

const TRAIL_STAMP_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_posVel;   // x, y, vx, vy
layout(location = 2) in vec4 a_state;    // z, heat, hpNorm, ownerSeed

uniform vec2 u_worldSize;
out vec2 v_local;
out vec3 v_color;
out float v_alpha;

vec3 getFactionColor(int idx) {
  if (idx == 0) return vec3(0.16, 0.89, 1.00);
  if (idx == 1) return vec3(1.00, 0.26, 0.40);
  if (idx == 2) return vec3(1.00, 0.77, 0.24);
  return vec3(0.78, 0.49, 1.00);
}

void main() {
  float speed = length(a_posVel.zw);
  float r = 6.5 + min(speed * 0.02, 4.5);
  vec2 wp = a_posVel.xy + a_quad * r;
  vec2 ndc = vec2((wp.x / u_worldSize.x) * 2.0 - 1.0, 1.0 - (wp.y / u_worldSize.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_local = a_quad;

  int owner = int(floor(a_state.w));
  vec3 baseCol = getFactionColor(owner);
  v_color = mix(baseCol, vec3(1.0, 0.85, 0.95), a_state.y * 0.75);
  v_alpha = clamp(0.06 + speed * 0.00055 + a_state.y * 0.14, 0.0, 0.28);
}`;

const TRAIL_STAMP_FS = `#version 300 es
precision highp float;
in vec2 v_local;
in vec3 v_color;
in float v_alpha;
out vec4 fragColor;
void main() {
  float d = dot(v_local, v_local);
  if (d > 1.0) discard;
  float falloff = (1.0 - d) * (1.0 - d);
  fragColor = vec4(v_color * v_alpha * falloff, 1.0);
}`;

// ---------------------------------------------------------------------------
// 3. 2.5D Lit & Shaded Instanced Sand Grains Shader
// ---------------------------------------------------------------------------
const GRAIN_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;     // [-1, 1]
layout(location = 1) in vec4 a_posVel;   // x, y, vx, vy
layout(location = 2) in vec4 a_state;    // z, heat, hpNorm, ownerSeed

uniform vec2 u_worldSize;
uniform vec2 u_shake;
uniform float u_pass; // 0.0 = ground shadow pass, 1.0 = lit 2.5D crystal bead pass

out vec2 v_local;
out vec3 v_color;
out float v_z;
out float v_heat;
out float v_seed;
out float v_pass;

vec3 getFactionColor(int idx) {
  if (idx == 0) return vec3(0.16, 0.89, 1.00);
  if (idx == 1) return vec3(1.00, 0.26, 0.40);
  if (idx == 2) return vec3(1.00, 0.77, 0.24);
  return vec3(0.78, 0.49, 1.00);
}

void main() {
  int owner = int(floor(a_state.w));
  float seed = fract(a_state.w);
  float z = a_state.x;
  float heat = a_state.y;
  float hp = a_state.z;

  float baseR = (4.6 + seed * 1.45) * (0.72 + 0.28 * hp) * (1.0 + z * 0.16);
  vec2 vel = a_posVel.zw;
  float spd = length(vel);
  vec2 dir = (spd > 10.0) ? (vel / spd) : vec2(1.0, 0.0);
  vec2 perp = vec2(-dir.y, dir.x);
  float stretch = 1.0 + min(spd * 0.0022, 0.45);

  vec2 offset = (dir * (a_quad.x * stretch) + perp * a_quad.y) * baseR;

  vec2 wp;
  if (u_pass < 0.5) {
    // Ground drop shadow shifted toward bottom-right
    wp = a_posVel.xy + vec2(2.4, 3.2) * (0.55 + z * 1.35) + offset * 1.12;
  } else {
    // 2.5D elevated crystal bead shifted up-left by pile height z
    wp = a_posVel.xy - vec2(1.4, 3.8) * z * 1.65 + offset * (1.0 + heat * 0.22);
  }

  wp += u_shake;
  vec2 ndc = vec2((wp.x / u_worldSize.x) * 2.0 - 1.0, 1.0 - (wp.y / u_worldSize.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);

  v_local = a_quad;
  v_color = getFactionColor(owner);
  v_z = z;
  v_heat = heat;
  v_seed = seed;
  v_pass = u_pass;
}`;

const GRAIN_FS = `#version 300 es
precision highp float;
in vec2 v_local;
in vec3 v_color;
in float v_z;
in float v_heat;
in float v_seed;
in float v_pass;
out vec4 fragColor;

void main() {
  float r2 = dot(v_local, v_local);
  if (r2 > 1.0) discard;

  if (v_pass < 0.5) {
    // Soft grounded shadow
    float a = (1.0 - r2) * 0.42;
    fragColor = vec4(0.01, 0.02, 0.05, a);
    return;
  }

  // 3D spherical crystal normal
  float nz = sqrt(max(0.0, 1.0 - r2));
  vec3 N = normalize(vec3(v_local.x, -v_local.y, nz));
  vec3 L = normalize(vec3(-0.55, 0.65, 0.72));
  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 H = normalize(L + V);

  float diff = max(dot(N, L), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 18.0 + v_seed * 16.0);
  float rim = pow(1.0 - nz, 2.2);

  // Base lit crystal sand shade
  vec3 shaded = v_color * (0.34 + 0.78 * diff + v_z * 0.26)
              + vec3(0.95, 0.98, 1.0) * spec * (0.65 + v_z * 0.45)
              + v_color * rim * 0.35;

  // Dramatic Encirclement Heat Overload Glow!
  if (v_heat > 0.05) {
    vec3 hotCol = mix(vec3(1.0, 0.45, 0.15), vec3(1.0, 0.96, 0.92), smoothstep(0.35, 0.95, v_heat));
    shaded = mix(shaded, hotCol * 1.35, smoothstep(0.08, 0.85, v_heat));
  }

  float edgeAlpha = smoothstep(1.0, 0.72, r2);
  fragColor = vec4(shaded, edgeAlpha);
}`;

// ---------------------------------------------------------------------------
// 4. 2.5D Extruded Prism Monolith Obstacles Shader (Fullscreen Analytic SDF)
// ---------------------------------------------------------------------------
const OBSTACLES_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_worldSize;
uniform vec2 u_shake;
uniform float u_time;
uniform int u_obsCount;
uniform vec4 u_obsA[${MAX_OBSTACLES}]; // type, x, y, hx
uniform vec4 u_obsB[${MAX_OBSTACLES}]; // hy, angle, height, bevel

float sdObs(vec2 p, vec4 a, vec4 b, out vec2 outNormal) {
  vec2 d = p - a.yz;
  if (a.x > 0.5) {
    float len = length(d);
    outNormal = (len > 1e-4) ? (d / len) : vec2(1.0, 0.0);
    return len - a.w;
  }
  float c = cos(b.y), s = sin(b.y);
  vec2 lp = vec2(d.x * c + d.y * s, -d.x * s + d.y * c);
  vec2 inner = max(vec2(1.0), vec2(a.w, b.x) - vec2(b.w));
  vec2 cl = clamp(lp, -inner, inner);
  vec2 e = lp - cl;
  float len = length(e);
  vec2 ln;
  float dist;
  if (len > 1e-4) {
    ln = e / len;
    dist = len - b.w;
  } else {
    vec2 q = abs(lp) - inner;
    ln = (q.x > q.y) ? vec2(sign(lp.x), 0.0) : vec2(0.0, sign(lp.y));
    dist = max(q.x, q.y) - b.w;
  }
  outNormal = vec2(ln.x * c - ln.y * s, ln.x * s + ln.y * c);
  return dist;
}

void main() {
  vec2 wp = vec2(v_uv.x * u_worldSize.x, (1.0 - v_uv.y) * u_worldSize.y) - u_shake;
  vec2 light2D = normalize(vec2(-0.62, -0.78));
  vec2 extrudeDir = vec2(-0.26, -0.46); // Top cap shifts up-left for 2.5D height

  vec4 outCol = vec4(0.0);

  for (int i = 0; i < ${MAX_OBSTACLES}; ++i) {
    if (i >= u_obsCount) break;
    vec4 a = u_obsA[i];
    vec4 b = u_obsB[i];
    float h = b.z;

    vec2 topShift = extrudeDir * (h * 0.55);
    vec2 nTop, nBase;
    float dTop = sdObs(wp - topShift, a, b, nTop);
    float dBase = sdObs(wp, a, b, nBase);

    // Check extruded side wall via 4-step height sweep
    float minSide = dBase;
    vec2 sideNormal = nBase;
    float sideFrac = 0.0;
    for (int k = 1; k <= 4; ++k) {
      float f = float(k) * 0.22;
      vec2 nk;
      float dk = sdObs(wp - topShift * f, a, b, nk);
      if (dk < minSide) {
        minSide = dk;
        sideNormal = nk;
        sideFrac = f;
      }
    }

    if (dTop < 1.5) {
      // Top beveled crystal prism face
      float aa = smoothstep(1.5, -0.8, dTop);
      float bevelEdge = smoothstep(-10.0, -1.0, dTop);
      float facet = dot(nTop, light2D) * 0.5 + 0.5;
      vec3 topBase = vec3(0.11, 0.16, 0.25) + vec3(0.05, 0.11, 0.18) * facet;
      // Subtle diagonal prism sheen
      float sheen = smoothstep(0.6, 1.0, sin((wp.x * 0.025 + wp.y * 0.025) + u_time * 0.4) * 0.5 + 0.5) * 0.08;
      // Crisp cyan-ice rim highlight on sun-facing bevel
      vec3 rimCol = mix(vec3(0.18, 0.36, 0.56), vec3(0.55, 0.88, 1.0), facet);
      vec3 col = topBase + sheen + rimCol * bevelEdge * 0.72;
      outCol = vec4(col, aa);
    } else if (minSide < 1.5) {
      // 2.5D extruded obsidian prism side wall
      float aa = smoothstep(1.5, -0.8, minSide);
      float lit = max(0.0, dot(sideNormal, light2D));
      vec3 wallCol = mix(vec3(0.04, 0.06, 0.11), vec3(0.13, 0.21, 0.33), lit * 0.8 + sideFrac * 0.35);
      // Subtle vertical ridge catch-light
      wallCol += vec3(0.08, 0.22, 0.35) * pow(lit, 3.0) * 0.5;
      if (outCol.a < 0.99) {
        outCol = vec4(wallCol, aa);
      }
    }
  }

  if (outCol.a <= 0.001) discard;
  fragColor = outCol;
}`;

// ---------------------------------------------------------------------------
// 5. Sparks + Encirclement Rings + Cursor Beacons (Additive Overlay)
// ---------------------------------------------------------------------------
const SPARK_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_posVel; // x, y, vx, vy
layout(location = 2) in vec2 a_meta;   // lifeNorm, colorIdx

uniform vec2 u_worldSize;
uniform vec2 u_shake;
out vec2 v_local;
out vec3 v_color;
out float v_life;

vec3 getSparkColor(int idx) {
  if (idx == 0) return vec3(0.35, 0.95, 1.00);
  if (idx == 1) return vec3(1.00, 0.42, 0.55);
  if (idx == 2) return vec3(1.00, 0.86, 0.38);
  if (idx == 3) return vec3(0.86, 0.65, 1.00);
  return vec3(1.00, 0.97, 0.85); // White-hot encirclement spark
}

void main() {
  float life = a_meta.x;
  vec2 vel = a_posVel.zw;
  float spd = length(vel);
  vec2 dir = (spd > 5.0) ? (vel / spd) : vec2(1.0, 0.0);
  vec2 perp = vec2(-dir.y, dir.x);
  float len = (4.0 + min(spd * 0.055, 16.0)) * life;
  float wid = (2.4 + (a_meta.y > 3.5 ? 1.5 : 0.0)) * life;

  vec2 wp = a_posVel.xy + dir * (a_quad.x * len) + perp * (a_quad.y * wid) + u_shake;
  vec2 ndc = vec2((wp.x / u_worldSize.x) * 2.0 - 1.0, 1.0 - (wp.y / u_worldSize.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_local = a_quad;
  v_color = getSparkColor(int(a_meta.y + 0.5));
  v_life = life;
}`;

const SPARK_FS = `#version 300 es
precision highp float;
in vec2 v_local;
in vec3 v_color;
in float v_life;
out vec4 fragColor;
void main() {
  float r2 = dot(v_local, v_local);
  if (r2 > 1.0) discard;
  float glow = pow(1.0 - r2, 1.6);
  fragColor = vec4(v_color * glow * v_life * 1.4, glow * v_life);
}`;

const RING_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
uniform vec2 u_worldSize;
uniform vec2 u_shake;
uniform vec2 u_center;
uniform float u_radius;
out vec2 v_local;
void main() {
  vec2 wp = u_center + a_quad * u_radius + u_shake;
  vec2 ndc = vec2((wp.x / u_worldSize.x) * 2.0 - 1.0, 1.0 - (wp.y / u_worldSize.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_local = a_quad;
}`;

const RING_FS = `#version 300 es
precision highp float;
in vec2 v_local;
out vec4 fragColor;
uniform vec3 u_color;
uniform float u_time;
uniform float u_intensity;
uniform float u_kind; // 0 = cursor vortex beacon, 1 = encirclement hotspot crush ring

void main() {
  float r = length(v_local);
  if (r > 1.0) discard;
  float ang = atan(v_local.y, v_local.x);

  if (u_kind < 0.5) {
    // Cursor Prism Vortex Beacon
    float core = smoothstep(0.24, 0.06, r);
    // Diamond crystal core
    float diamond = smoothstep(0.28, 0.16, abs(v_local.x) + abs(v_local.y));
    // Rotating dashed outer ring
    float ring = smoothstep(0.08, 0.0, abs(r - 0.72));
    float dash = smoothstep(0.0, 0.25, sin(ang * 4.0 + u_time * 3.8));
    // Inward pull ripple wave
    float waveR = fract(1.0 - u_time * 0.95);
    float ripple = smoothstep(0.07, 0.0, abs(r - waveR)) * (1.0 - waveR) * 0.55;

    float a = diamond * 0.95 + core * 0.5 + ring * (0.45 + 0.55 * dash) + ripple;
    vec3 col = mix(u_color, vec3(1.0), diamond * 0.65);
    fragColor = vec4(col * a * u_intensity, a * u_intensity);
  } else {
    // Encirclement Overload Crush Ring!
    float pulse = 0.85 + 0.15 * sin(u_time * 12.0);
    float ring1 = smoothstep(0.11, 0.0, abs(r - 0.82 * pulse));
    float seg = smoothstep(-0.2, 0.3, sin(ang * 6.0 - u_time * 6.5));
    float innerGlow = pow(max(0.0, 1.0 - r), 2.2) * 0.32;
    float a = (ring1 * (0.55 + 0.45 * seg) + innerGlow) * u_intensity;
    vec3 col = mix(vec3(1.0, 0.35, 0.18), vec3(1.0, 0.95, 0.82), ring1 * 0.6);
    fragColor = vec4(col * a * 1.25, a);
  }
}`;

export class PrismRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error('WebGL2 is required for PRISM SANDS');
    }
    this.gl = gl;
    this.time = 0;

    this._initGeometry();
    this._initPrograms();
    this._initTrailFBOs();
    this.resize();
  }

  _initGeometry() {
    const gl = this.gl;
    // Shared unit quad [-1, 1]
    this.quadVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1,  1, -1,  -1, 1,  1, 1
    ]), gl.STATIC_DRAW);

    // Grain instance buffer (MAX_GRAINS * 8 floats)
    this.grainVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grainVBO);
    gl.bufferData(gl.ARRAY_BUFFER, MAX_GRAINS * 8 * 4, gl.DYNAMIC_DRAW);

    this.grainVAO = gl.createVertexArray();
    gl.bindVertexArray(this.grainVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.grainVBO);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
    gl.vertexAttribDivisor(2, 1);

    // Spark instance buffer (MAX_SPARKS * 6 floats)
    this.sparkVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkVBO);
    gl.bufferData(gl.ARRAY_BUFFER, MAX_SPARKS * 6 * 4, gl.DYNAMIC_DRAW);

    this.sparkVAO = gl.createVertexArray();
    gl.bindVertexArray(this.sparkVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkVBO);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16);
    gl.vertexAttribDivisor(2, 1);

    // Simple quad VAO for rings/beacons
    this.ringVAO = gl.createVertexArray();
    gl.bindVertexArray(this.ringVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Empty VAO for fullscreen triangles
    this.emptyVAO = gl.createVertexArray();
    gl.bindVertexArray(null);
  }

  _initPrograms() {
    const gl = this.gl;
    this.floorProg = createProgram(gl, FULLSCREEN_VS, FLOOR_FS);
    this.trailFadeProg = createProgram(gl, FULLSCREEN_VS, TRAIL_FADE_FS);
    this.trailStampProg = createProgram(gl, TRAIL_STAMP_VS, TRAIL_STAMP_FS);
    this.grainProg = createProgram(gl, GRAIN_VS, GRAIN_FS);
    this.obsProg = createProgram(gl, FULLSCREEN_VS, OBSTACLES_FS);
    this.sparkProg = createProgram(gl, SPARK_VS, SPARK_FS);
    this.ringProg = createProgram(gl, RING_VS, RING_FS);

    this.locFloor = {
      worldSize: gl.getUniformLocation(this.floorProg, 'u_worldSize'),
      time: gl.getUniformLocation(this.floorProg, 'u_time'),
      obsCount: gl.getUniformLocation(this.floorProg, 'u_obsCount'),
      obsA: gl.getUniformLocation(this.floorProg, 'u_obsA'),
      obsB: gl.getUniformLocation(this.floorProg, 'u_obsB'),
      trailTex: gl.getUniformLocation(this.floorProg, 'u_trailTex'),
      encIntensity: gl.getUniformLocation(this.floorProg, 'u_encIntensity'),
    };
    this.locTrailFade = {
      prevTex: gl.getUniformLocation(this.trailFadeProg, 'u_prevTex'),
    };
    this.locTrailStamp = {
      worldSize: gl.getUniformLocation(this.trailStampProg, 'u_worldSize'),
    };
    this.locGrain = {
      worldSize: gl.getUniformLocation(this.grainProg, 'u_worldSize'),
      shake: gl.getUniformLocation(this.grainProg, 'u_shake'),
      pass: gl.getUniformLocation(this.grainProg, 'u_pass'),
    };
    this.locObs = {
      worldSize: gl.getUniformLocation(this.obsProg, 'u_worldSize'),
      shake: gl.getUniformLocation(this.obsProg, 'u_shake'),
      time: gl.getUniformLocation(this.obsProg, 'u_time'),
      obsCount: gl.getUniformLocation(this.obsProg, 'u_obsCount'),
      obsA: gl.getUniformLocation(this.obsProg, 'u_obsA'),
      obsB: gl.getUniformLocation(this.obsProg, 'u_obsB'),
    };
    this.locSpark = {
      worldSize: gl.getUniformLocation(this.sparkProg, 'u_worldSize'),
      shake: gl.getUniformLocation(this.sparkProg, 'u_shake'),
    };
    this.locRing = {
      worldSize: gl.getUniformLocation(this.ringProg, 'u_worldSize'),
      shake: gl.getUniformLocation(this.ringProg, 'u_shake'),
      center: gl.getUniformLocation(this.ringProg, 'u_center'),
      radius: gl.getUniformLocation(this.ringProg, 'u_radius'),
      color: gl.getUniformLocation(this.ringProg, 'u_color'),
      time: gl.getUniformLocation(this.ringProg, 'u_time'),
      intensity: gl.getUniformLocation(this.ringProg, 'u_intensity'),
      kind: gl.getUniformLocation(this.ringProg, 'u_kind'),
    };

    this.obsA = new Float32Array(MAX_OBSTACLES * 4);
    this.obsB = new Float32Array(MAX_OBSTACLES * 4);
  }

  _initTrailFBOs() {
    const gl = this.gl;
    this.trailW = 640;
    this.trailH = 400;
    this.trailFBOs = [];
    this.trailTexs = [];
    this.trailIdx = 0;

    for (let i = 0; i < 2; i++) {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.trailW, this.trailH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);

      this.trailTexs.push(tex);
      this.trailFBOs.push(fbo);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  clearTrails() {
    const gl = this.gl;
    for (let i = 0; i < 2; i++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.trailFBOs[i]);
      gl.viewport(0, 0, this.trailW, this.trailH);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  render(wasm, dt) {
    const gl = this.gl;
    this.time += dt;
    this.resize();

    const heap = wasm.HEAPF32;
    const grainPtr = wasm._get_grains_ptr() >> 2;
    const grainCount = Math.min(wasm._get_grains_count(), MAX_GRAINS);
    const sparkPtr = wasm._get_sparks_ptr() >> 2;
    const sparkCount = Math.min(wasm._get_sparks_count(), MAX_SPARKS);
    const obsPtr = wasm._get_obstacles_ptr() >> 2;
    const obsCount = Math.min(wasm._get_obstacles_count(), MAX_OBSTACLES);
    const hsPtr = wasm._get_hotspots_ptr() >> 2;
    const hsCount = wasm._get_hotspots_count();
    const playerPtr = wasm._get_players_ptr() >> 2;
    const encIntensity = wasm._get_encirclement_intensity();
    const shakeMag = wasm._get_screen_shake() * 7.0;

    const shakeX = shakeMag > 0.05 ? Math.sin(this.time * 73.0) * shakeMag : 0.0;
    const shakeY = shakeMag > 0.05 ? Math.cos(this.time * 61.0) * shakeMag : 0.0;

    // Pack obstacles into uniform vec4 arrays
    for (let i = 0; i < obsCount; i++) {
      const src = obsPtr + i * 8;
      const dst = i * 4;
      this.obsA[dst + 0] = heap[src + 0];
      this.obsA[dst + 1] = heap[src + 1];
      this.obsA[dst + 2] = heap[src + 2];
      this.obsA[dst + 3] = heap[src + 3];
      this.obsB[dst + 0] = heap[src + 4];
      this.obsB[dst + 1] = heap[src + 5];
      this.obsB[dst + 2] = heap[src + 6];
      this.obsB[dst + 3] = heap[src + 7];
    }

    // Upload alive grains buffer once (reused for trail stamp, shadow pass, and lit pass)
    if (grainCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.grainVBO);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, heap.subarray(grainPtr, grainPtr + grainCount * 8));
    }

    // -----------------------------------------------------------------------
    // Pass 1: Update persistent sand trail FBO (fade previous + stamp current)
    // -----------------------------------------------------------------------
    const srcIdx = this.trailIdx;
    const dstIdx = 1 - this.trailIdx;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.trailFBOs[dstIdx]);
    gl.viewport(0, 0, this.trailW, this.trailH);
    gl.disable(gl.BLEND);

    gl.useProgram(this.trailFadeProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.trailTexs[srcIdx]);
    gl.uniform1i(this.locTrailFade.prevTex, 0);
    gl.bindVertexArray(this.emptyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    if (grainCount > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.trailStampProg);
      gl.uniform2f(this.locTrailStamp.worldSize, WORLD_W, WORLD_H);
      gl.bindVertexArray(this.grainVAO);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, grainCount);
    }
    this.trailIdx = dstIdx;

    // -----------------------------------------------------------------------
    // Pass 2: Main screen — Lit Floor + Analytical 2.5D Obstacle Shadows
    // -----------------------------------------------------------------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND);

    gl.useProgram(this.floorProg);
    gl.uniform2f(this.locFloor.worldSize, WORLD_W, WORLD_H);
    gl.uniform1f(this.locFloor.time, this.time);
    gl.uniform1i(this.locFloor.obsCount, obsCount);
    if (obsCount > 0) {
      gl.uniform4fv(this.locFloor.obsA, this.obsA);
      gl.uniform4fv(this.locFloor.obsB, this.obsB);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.trailTexs[this.trailIdx]);
    gl.uniform1i(this.locFloor.trailTex, 0);
    gl.uniform1f(this.locFloor.encIntensity, encIntensity);
    gl.bindVertexArray(this.emptyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // -----------------------------------------------------------------------
    // Pass 3: 2.5D Instanced Sand Grains (Shadows then Lit Elevated Beads)
    // -----------------------------------------------------------------------
    if (grainCount > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.grainProg);
      gl.uniform2f(this.locGrain.worldSize, WORLD_W, WORLD_H);
      gl.uniform2f(this.locGrain.shake, shakeX, shakeY);
      gl.bindVertexArray(this.grainVAO);

      // Ground shadows
      gl.uniform1f(this.locGrain.pass, 0.0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, grainCount);

      // Lit 2.5D elevated crystal beads
      gl.uniform1f(this.locGrain.pass, 1.0);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, grainCount);
    }

    // -----------------------------------------------------------------------
    // Pass 4: 2.5D Extruded Prism Monolith Obstacles
    // -----------------------------------------------------------------------
    if (obsCount > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.obsProg);
      gl.uniform2f(this.locObs.worldSize, WORLD_W, WORLD_H);
      gl.uniform2f(this.locObs.shake, shakeX, shakeY);
      gl.uniform1f(this.locObs.time, this.time);
      gl.uniform1i(this.locObs.obsCount, obsCount);
      gl.uniform4fv(this.locObs.obsA, this.obsA);
      gl.uniform4fv(this.locObs.obsB, this.obsB);
      gl.bindVertexArray(this.emptyVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // -----------------------------------------------------------------------
    // Pass 5: Additive Encirclement Hotspot Rings + Plasma Sparks + Cursor Beacons
    // -----------------------------------------------------------------------
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

    // Encirclement hotspot crush rings
    if (hsCount > 0) {
      gl.useProgram(this.ringProg);
      gl.uniform2f(this.locRing.worldSize, WORLD_W, WORLD_H);
      gl.uniform2f(this.locRing.shake, shakeX, shakeY);
      gl.uniform1f(this.locRing.time, this.time);
      gl.uniform1f(this.locRing.kind, 1.0);
      gl.uniform3f(this.locRing.color, 1.0, 0.45, 0.25);
      gl.bindVertexArray(this.ringVAO);
      for (let i = 0; i < hsCount; i++) {
        const b = hsPtr + i * 4;
        gl.uniform2f(this.locRing.center, heap[b], heap[b + 1]);
        gl.uniform1f(this.locRing.radius, heap[b + 2]);
        gl.uniform1f(this.locRing.intensity, heap[b + 3]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }

    // Sparks
    if (sparkCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkVBO);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, heap.subarray(sparkPtr, sparkPtr + sparkCount * 6));
      gl.useProgram(this.sparkProg);
      gl.uniform2f(this.locSpark.worldSize, WORLD_W, WORLD_H);
      gl.uniform2f(this.locSpark.shake, shakeX, shakeY);
      gl.bindVertexArray(this.sparkVAO);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sparkCount);
    }

    // Cursor Prism Vortex Beacons
    gl.useProgram(this.ringProg);
    gl.uniform2f(this.locRing.worldSize, WORLD_W, WORLD_H);
    gl.uniform2f(this.locRing.shake, shakeX, shakeY);
    gl.uniform1f(this.locRing.time, this.time);
    gl.uniform1f(this.locRing.kind, 0.0);
    gl.bindVertexArray(this.ringVAO);
    for (let p = 0; p < 4; p++) {
      const b = playerPtr + p * 12;
      const active = heap[b + 8] > 0.5;
      const alive = heap[b + 2];
      if (!active || alive <= 0) continue;
      const isAI = heap[b + 7] > 0.5;
      const rgb = FACTION_COLORS[p].rgb;
      gl.uniform2f(this.locRing.center, heap[b + 0], heap[b + 1]);
      gl.uniform1f(this.locRing.radius, isAI ? 24.0 : 32.0);
      gl.uniform3f(this.locRing.color, rgb[0], rgb[1], rgb[2]);
      gl.uniform1f(this.locRing.intensity, isAI ? 0.65 : 1.0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.bindVertexArray(null);
  }
}
