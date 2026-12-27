// PRISM SANDS — WebGL2 2.5D Lit & Shaded Renderer (Round 2: Pre-Baked Static FBO Pipeline)

export const WORLD_W = 1280;
export const WORLD_H = 720;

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

const FULLSCREEN_VS = `#version 300 es
precision highp float;
out vec2 v_uv;
void main() {
  vec2 pos = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  v_uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

// ---------------------------------------------------------------------------
// 1. STATIC BAKE SHADER: Lit Floor + Analytical 2.5D Obstacle Shadows (RUNS ONCE PER ARENA!)
// ---------------------------------------------------------------------------
const FLOOR_BAKE_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_worldSize;
uniform int u_obsCount;
uniform vec4 u_obsA[${MAX_OBSTACLES}];
uniform vec4 u_obsB[${MAX_OBSTACLES}];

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
  vec2 wp = vec2(v_uv.x * u_worldSize.x, (1.0 - v_uv.y) * u_worldSize.y);

  // Rich volcanic obsidian sand floor with directional sunlight & vignette
  vec2 centerNorm = (wp / u_worldSize) - 0.5;
  float vig = 1.0 - dot(centerNorm, centerNorm) * 0.62;
  float sunGrad = 1.0 - (wp.x / u_worldSize.x * 0.18 + wp.y / u_worldSize.y * 0.22);
  vec3 col = vec3(0.058, 0.080, 0.132) * (0.84 + 0.36 * sunGrad) * vig;

  // Fine sand dune ripples & crystalline micro-sparkle
  float ripple = sin(wp.x * 0.032 + wp.y * 0.024 + sin(wp.y * 0.016) * 1.4) * 0.5 + 0.5;
  float micro = hash21(floor(wp * 0.5));
  col += vec3(0.014, 0.018, 0.028) * ripple + vec3(0.009) * (micro - 0.5);

  // Subtle prism tactical grid
  vec2 grid = abs(fract(wp / 80.0 - 0.5) - 0.5) / fwidth(wp / 80.0);
  float gLine = 1.0 - min(min(grid.x, grid.y), 1.0);
  col += vec3(0.045, 0.095, 0.17) * gLine * 0.38;

  // Center tactical emblem rings (centered in safe zone y=386)
  float dc = length(wp - vec2(u_worldSize.x * 0.5, 386.0));
  float ring = smoothstep(2.4, 0.0, abs(dc - 140.0)) + smoothstep(2.0, 0.0, abs(dc - 255.0)) * 0.5;
  col += vec3(0.08, 0.18, 0.30) * ring * 0.48;

  // Sleek recessed top HUD rail above y=64 so playable arena boundary is crisp and unobstructed
  if (wp.y < 60.0) {
    col *= 0.48;
  }

  // Analytical 2.5D directional sun shadows cast by obstacles
  vec2 sunDir = normalize(vec2(-0.62, -0.78));
  float shadow = 1.0;
  float rimGlow = 0.0;

  for (int i = 0; i < ${MAX_OBSTACLES}; ++i) {
    if (i >= u_obsCount) break;
    vec4 a = u_obsA[i];
    vec4 b = u_obsB[i];
    float h = b.z;
    vec2 shadowPos = wp + sunDir * (h * 0.92);
    float dShad = sdObs(shadowPos, a, b);
    float s1 = smoothstep(-6.0, 14.0, dShad);
    vec2 midPos = wp + sunDir * (h * 0.45);
    float dMid = sdObs(midPos, a, b);
    float s2 = smoothstep(-4.0, 10.0, dMid);
    shadow = min(shadow, mix(0.30, 1.0, min(s1, s2)));

    float dBase = sdObs(wp, a, b);
    if (dBase > 0.0 && dBase < 26.0) {
      float ao = smoothstep(0.0, 14.0, dBase);
      shadow *= mix(0.62, 1.0, ao);
      rimGlow += exp(-dBase * 0.11) * 0.18;
    }
  }

  col *= shadow;
  col += vec3(0.11, 0.28, 0.46) * rimGlow;
  fragColor = vec4(col, 1.0);
}`;

// ---------------------------------------------------------------------------
// 2. STATIC BAKE SHADER: 2.5D Extruded Prism Monoliths (RUNS ONCE PER ARENA!)
// ---------------------------------------------------------------------------
const OBS_BAKE_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_worldSize;
uniform int u_obsCount;
uniform vec4 u_obsA[${MAX_OBSTACLES}];
uniform vec4 u_obsB[${MAX_OBSTACLES}];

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
  vec2 wp = vec2(v_uv.x * u_worldSize.x, (1.0 - v_uv.y) * u_worldSize.y);
  vec2 light2D = normalize(vec2(-0.62, -0.78));
  vec2 extrudeDir = vec2(-0.26, -0.46);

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
      float aa = smoothstep(1.5, -0.8, dTop);
      float bevelEdge = smoothstep(-10.0, -1.0, dTop);
      float facet = dot(nTop, light2D) * 0.5 + 0.5;
      vec3 topBase = vec3(0.11, 0.17, 0.27) + vec3(0.06, 0.12, 0.20) * facet;
      // Subtle geometric prism facet line
      float sheen = smoothstep(0.65, 1.0, sin((wp.x * 0.028 + wp.y * 0.028)) * 0.5 + 0.5) * 0.08;
      vec3 rimCol = mix(vec3(0.20, 0.40, 0.62), vec3(0.60, 0.92, 1.0), facet);
      vec3 col = topBase + sheen + rimCol * bevelEdge * 0.78;
      outCol = vec4(col, aa);
    } else if (minSide < 1.5) {
      float aa = smoothstep(1.5, -0.8, minSide);
      float lit = max(0.0, dot(sideNormal, light2D));
      vec3 wallCol = mix(vec3(0.04, 0.065, 0.12), vec3(0.14, 0.22, 0.35), lit * 0.8 + sideFrac * 0.35);
      wallCol += vec3(0.09, 0.24, 0.38) * pow(lit, 3.0) * 0.52;
      if (outCol.a < 0.99) {
        outCol = vec4(wallCol, aa);
      }
    }
  }

  fragColor = outCol;
}`;

// ---------------------------------------------------------------------------
// 3. FAST PER-FRAME COMPOSITE SHADERS (Zero SDF loops!)
// ---------------------------------------------------------------------------
const FLOOR_BLIT_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_floorTex;
uniform sampler2D u_trailTex;
uniform vec2 u_worldSize;
uniform vec2 u_shakeUV;
uniform float u_zoom;
uniform float u_encIntensity;
uniform float u_useTrails;

void main() {
  vec2 uv = (v_uv - 0.5) / u_zoom + 0.5 - u_shakeUV;
  vec3 col = texture(u_floorTex, clamp(uv, 0.0, 1.0)).rgb;
  if (u_useTrails > 0.5) {
    col += texture(u_trailTex, clamp(uv, 0.0, 1.0)).rgb * 0.64;
  }

  // Dynamic arena inner border pulse framed cleanly at safe-zone y=60..712
  vec2 wp = vec2(uv.x * u_worldSize.x, (1.0 - uv.y) * u_worldSize.y);
  float topEdge = abs(wp.y - 60.0);
  float sideEdge = min(min(wp.x, u_worldSize.x - wp.x), u_worldSize.y - wp.y);
  float borderGlow = smoothstep(14.0, 0.0, min(sideEdge, topEdge));
  vec3 borderCol = mix(vec3(0.14, 0.48, 0.78), vec3(1.0, 0.36, 0.52), u_encIntensity * 0.65);
  col += borderCol * borderGlow * (0.40 + u_encIntensity * 0.25);

  fragColor = vec4(col, 1.0);
}`;

const OBS_BLIT_FS = `#version 300 es
precision mediump float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_obsTex;
uniform vec2 u_shakeUV;
uniform float u_zoom;
uniform float u_encIntensity;

void main() {
  vec2 uv = (v_uv - 0.5) / u_zoom + 0.5 - u_shakeUV;
  vec4 c = texture(u_obsTex, uv);
  if (c.a <= 0.01) discard;
  c.rgb += vec3(0.16, 0.08, 0.14) * u_encIntensity * c.a;
  fragColor = c;
}`;

// ---------------------------------------------------------------------------
// 4. Trail Fade & Stamp Shaders
// ---------------------------------------------------------------------------
const TRAIL_FADE_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_prevTex;
void main() {
  vec4 c = texture(u_prevTex, v_uv);
  fragColor = vec4(c.rgb * 0.89 - 0.002, 1.0);
}`;

const TRAIL_STAMP_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_posVel;
layout(location = 2) in vec4 a_state;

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
  float r = 6.2 + min(speed * 0.018, 4.2);
  vec2 wp = a_posVel.xy + a_quad * r;
  vec2 ndc = vec2((wp.x / u_worldSize.x) * 2.0 - 1.0, 1.0 - (wp.y / u_worldSize.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_local = a_quad;

  int owner = int(floor(a_state.w));
  vec3 baseCol = getFactionColor(owner);
  v_color = mix(baseCol, vec3(1.0, 0.85, 0.95), a_state.y * 0.75);
  v_alpha = clamp(0.055 + speed * 0.00055 + a_state.y * 0.14, 0.0, 0.26);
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
// 5. 2.5D Lit & Shaded Instanced Sand Grains Shader (Single-Pass Shadow + Lit Bead!)
// ---------------------------------------------------------------------------
const GRAIN_VS = `#version 300 es
precision mediump float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_posVel;
layout(location = 2) in vec4 a_state;

uniform vec2 u_worldSize;
uniform vec2 u_shake;
uniform float u_zoom;

out vec2 v_local;
out vec3 v_color;
out float v_z;
out float v_heat;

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

  float baseR = (4.8 + seed * 1.4) * (0.72 + 0.28 * hp) * (1.0 + z * 0.16);
  vec2 wp = a_posVel.xy - vec2(1.1, 3.2) * z * 1.5 + a_quad * (baseR * (1.32 + heat * 0.18)) + u_shake;
  vec2 ndc = vec2((wp.x / u_worldSize.x) * 2.0 - 1.0, 1.0 - (wp.y / u_worldSize.y) * 2.0) * u_zoom;
  gl_Position = vec4(ndc, 0.0, 1.0);

  v_local = a_quad * 1.32;
  v_color = getFactionColor(owner);
  v_z = z;
  v_heat = heat;
}`;

const GRAIN_FS = `#version 300 es
precision mediump float;
in vec2 v_local;
in vec3 v_color;
in float v_z;
in float v_heat;
out vec4 fragColor;

void main() {
  float r2 = dot(v_local, v_local);
  if (r2 <= 1.0) {
    float nz = sqrt(max(0.0, 1.0 - r2));
    float diff = max(-0.55 * v_local.x - 0.65 * v_local.y + 0.72 * nz, 0.0);
    float hDot = max(-0.30 * v_local.x - 0.35 * v_local.y + 0.89 * nz, 0.0);
    float s2 = hDot * hDot;
    float s4 = s2 * s2;
    float spec = s4 * s4 * s4;
    float rim = (1.0 - nz) * (1.0 - nz);

    vec3 shaded = v_color * (0.36 + 0.76 * diff + v_z * 0.26)
                + vec3(0.95, 0.98, 1.0) * spec * (0.72 + v_z * 0.45)
                + v_color * rim * 0.32;

    if (v_heat > 0.06) {
      vec3 hotCol = mix(vec3(1.0, 0.45, 0.15), vec3(1.0, 0.96, 0.92), smoothstep(0.35, 0.95, v_heat));
      shaded = mix(shaded, hotCol * 1.35, smoothstep(0.08, 0.85, v_heat));
    }

    float edgeAlpha = smoothstep(1.0, 0.70, r2);
    fragColor = vec4(shaded, edgeAlpha);
    return;
  }

  vec2 sh = v_local - vec2(0.32, 0.38);
  float sr2 = dot(sh, sh);
  if (sr2 > 0.95) discard;
  float sa = (0.95 - sr2) * 0.40;
  fragColor = vec4(0.01, 0.02, 0.05, sa);
}`;

// ---------------------------------------------------------------------------
// 6. Sparks, Pull Tethers, Shockwaves, Encirclement Rings & Cursor Beacons
// ---------------------------------------------------------------------------
const SPARK_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_posVel;
layout(location = 2) in vec2 a_meta;

uniform vec2 u_worldSize;
uniform vec2 u_shake;
uniform float u_zoom;
out vec2 v_local;
out vec3 v_color;
out float v_life;

vec3 getSparkColor(int idx) {
  if (idx == 0) return vec3(0.35, 0.95, 1.00);
  if (idx == 1) return vec3(1.00, 0.42, 0.55);
  if (idx == 2) return vec3(1.00, 0.86, 0.38);
  if (idx == 3) return vec3(0.86, 0.65, 1.00);
  return vec3(1.00, 0.97, 0.85);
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
  vec2 ndc = vec2((wp.x / u_worldSize.x) * 2.0 - 1.0, 1.0 - (wp.y / u_worldSize.y) * 2.0) * u_zoom;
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
uniform float u_zoom;
uniform vec2 u_center;
uniform float u_radius;
out vec2 v_local;
void main() {
  vec2 wp = u_center + a_quad * u_radius + u_shake;
  vec2 ndc = vec2((wp.x / u_worldSize.x) * 2.0 - 1.0, 1.0 - (wp.y / u_worldSize.y) * 2.0) * u_zoom;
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
uniform float u_kind; // 0 = cursor beacon, 1 = encirclement crush ring, 2 = expanding prism shockwave
uniform float u_surgeEnergy;
uniform float u_surgeState; // 0 = ready, 1 = active surge, -1 = overheated

void main() {
  float r = length(v_local);
  if (r > 1.0) discard;
  float ang = atan(v_local.y, v_local.x);

  if (u_kind < 0.5) {
    // Cursor Prism Vortex Beacon + Radial Prism Surge Energy Arc!
    bool surging = (u_surgeState > 0.5);
    bool overheated = (u_surgeState < -0.5);
    float core = smoothstep(0.24, 0.05, r);
    float diamond = smoothstep(surging ? 0.34 : 0.26, 0.14, abs(v_local.x) + abs(v_local.y));
    float ring = smoothstep(0.08, 0.0, abs(r - 0.68));
    float dash = smoothstep(0.0, 0.25, sin(ang * 4.0 + u_time * (surging ? 9.0 : 3.8)));
    float waveR = fract(1.0 - u_time * (surging ? 2.4 : 0.95));
    float ripple = smoothstep(0.08, 0.0, abs(r - waveR)) * (1.0 - waveR) * (surging ? 0.95 : 0.50);

    // Outer radial Surge energy arc (angle normalized 0..1 clockwise from top)
    float normAng = fract((ang + 1.5707963) / 6.2831853);
    float arcBand = smoothstep(0.06, 0.0, abs(r - 0.88));
    float arcFill = step(normAng, u_surgeEnergy);
    vec3 arcCol = overheated ? vec3(1.0, 0.45, 0.15) : (surging ? vec3(1.0, 0.98, 0.88) : u_color);

    float a = diamond * 0.95 + core * 0.5 + ring * (0.45 + 0.55 * dash) + ripple;
    vec3 col = mix(u_color, vec3(1.0), diamond * (surging ? 0.9 : 0.62));
    vec3 finalCol = col * a + arcCol * arcBand * (0.18 + 0.72 * arcFill);
    float finalA = (a + arcBand * (0.2 + 0.6 * arcFill)) * u_intensity;
    fragColor = vec4(finalCol * u_intensity, finalA);
  } else if (u_kind < 1.5) {
    // Encirclement Overload Crush Ring with inward squeeze chevrons
    float pulse = 0.86 + 0.14 * sin(u_time * 12.0);
    float ring1 = smoothstep(0.11, 0.0, abs(r - 0.82 * pulse));
    float seg = smoothstep(-0.2, 0.3, sin(ang * 6.0 - u_time * 6.5));
    float innerWave = smoothstep(0.08, 0.0, abs(r - (0.75 - fract(u_time * 1.4) * 0.45))) * 0.45;
    float innerGlow = pow(max(0.0, 1.0 - r), 2.2) * 0.32;
    float a = (ring1 * (0.55 + 0.45 * seg) + innerWave + innerGlow) * u_intensity;
    vec3 col = mix(vec3(1.0, 0.35, 0.18), vec3(1.0, 0.95, 0.82), ring1 * 0.6);
    fragColor = vec4(col * a * 1.25, a);
  } else {
    // Expanding Prism Shatter Shockwave
    float ring = smoothstep(0.14, 0.0, abs(r - 0.88));
    float prismFacet = 0.75 + 0.25 * cos(ang * 8.0 + u_time * 4.0);
    float a = ring * prismFacet * u_intensity;
    vec3 col = mix(u_color, vec3(1.0, 0.98, 0.92), 0.5);
    fragColor = vec4(col * a * 1.5, a);
  }
}`;

const TETHER_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad; // x in [-1,1] along beam, y in [-1,1] across beam
uniform vec2 u_worldSize;
uniform vec2 u_shake;
uniform float u_zoom;
uniform vec2 u_start;
uniform vec2 u_end;
out vec2 v_uv;
void main() {
  vec2 delta = u_end - u_start;
  float len = max(1.0, length(delta));
  vec2 dir = delta / len;
  vec2 perp = vec2(-dir.y, dir.x);
  float t = a_quad.x * 0.5 + 0.5;
  vec2 wp = mix(u_start, u_end, t) + perp * (a_quad.y * 2.5) + u_shake;
  vec2 ndc = vec2((wp.x / u_worldSize.x) * 2.0 - 1.0, 1.0 - (wp.y / u_worldSize.y) * 2.0) * u_zoom;
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_uv = vec2(t * len, a_quad.y);
}`;

const TETHER_FS = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform vec3 u_color;
uniform float u_time;
uniform float u_alpha;
void main() {
  float dash = smoothstep(0.15, 0.55, sin(v_uv.x * 0.22 - u_time * 12.0));
  float edge = 1.0 - abs(v_uv.y);
  float a = dash * edge * u_alpha;
  fragColor = vec4(u_color * a, a);
}`;

export class PrismRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false, // Shaders are analytically anti-aliased; disabling MSAA gives 3-4x SwiftShader speedup!
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      throw new Error('WebGL2 is required for PRISM SANDS');
    }
    this.gl = gl;
    this.time = 0;
    this.quality = 'ultra'; // 'ultra' | 'fast'
    this.bakedSig = '';
    this.bakedW = 0;
    this.bakedH = 0;

    this._initGeometry();
    this._initPrograms();
    this._initTrailFBOs();
    this._initStaticBakeFBOs(1280, 720);
    this.resize();
  }

  setQuality(q) {
    this.quality = q === 'fast' ? 'fast' : 'ultra';
  }

  _initGeometry() {
    const gl = this.gl;
    this.quadVBO = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1,  1, -1,  -1, 1,  1, 1
    ]), gl.STATIC_DRAW);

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

    // Trail stamp VAO (stride 64 bytes -> stamps every 2nd grain for 2x trail speed & identical glow!)
    this.trailStampVAO = gl.createVertexArray();
    gl.bindVertexArray(this.trailStampVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.grainVBO);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 64, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 64, 16);
    gl.vertexAttribDivisor(2, 1);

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

    this.ringVAO = gl.createVertexArray();
    gl.bindVertexArray(this.ringVAO);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVBO);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.emptyVAO = gl.createVertexArray();
    gl.bindVertexArray(null);
  }

  _initPrograms() {
    const gl = this.gl;
    this.floorBakeProg = createProgram(gl, FULLSCREEN_VS, FLOOR_BAKE_FS);
    this.obsBakeProg = createProgram(gl, FULLSCREEN_VS, OBS_BAKE_FS);
    this.floorBlitProg = createProgram(gl, FULLSCREEN_VS, FLOOR_BLIT_FS);
    this.obsBlitProg = createProgram(gl, FULLSCREEN_VS, OBS_BLIT_FS);
    this.trailFadeProg = createProgram(gl, FULLSCREEN_VS, TRAIL_FADE_FS);
    this.trailStampProg = createProgram(gl, TRAIL_STAMP_VS, TRAIL_STAMP_FS);
    this.grainProg = createProgram(gl, GRAIN_VS, GRAIN_FS);
    this.sparkProg = createProgram(gl, SPARK_VS, SPARK_FS);
    this.ringProg = createProgram(gl, RING_VS, RING_FS);
    this.tetherProg = createProgram(gl, TETHER_VS, TETHER_FS);

    this.locFloorBake = {
      worldSize: gl.getUniformLocation(this.floorBakeProg, 'u_worldSize'),
      obsCount: gl.getUniformLocation(this.floorBakeProg, 'u_obsCount'),
      obsA: gl.getUniformLocation(this.floorBakeProg, 'u_obsA'),
      obsB: gl.getUniformLocation(this.floorBakeProg, 'u_obsB'),
    };
    this.locObsBake = {
      worldSize: gl.getUniformLocation(this.obsBakeProg, 'u_worldSize'),
      obsCount: gl.getUniformLocation(this.obsBakeProg, 'u_obsCount'),
      obsA: gl.getUniformLocation(this.obsBakeProg, 'u_obsA'),
      obsB: gl.getUniformLocation(this.obsBakeProg, 'u_obsB'),
    };
    this.locFloorBlit = {
      floorTex: gl.getUniformLocation(this.floorBlitProg, 'u_floorTex'),
      trailTex: gl.getUniformLocation(this.floorBlitProg, 'u_trailTex'),
      worldSize: gl.getUniformLocation(this.floorBlitProg, 'u_worldSize'),
      shakeUV: gl.getUniformLocation(this.floorBlitProg, 'u_shakeUV'),
      zoom: gl.getUniformLocation(this.floorBlitProg, 'u_zoom'),
      encIntensity: gl.getUniformLocation(this.floorBlitProg, 'u_encIntensity'),
      useTrails: gl.getUniformLocation(this.floorBlitProg, 'u_useTrails'),
    };
    this.locObsBlit = {
      obsTex: gl.getUniformLocation(this.obsBlitProg, 'u_obsTex'),
      shakeUV: gl.getUniformLocation(this.obsBlitProg, 'u_shakeUV'),
      zoom: gl.getUniformLocation(this.obsBlitProg, 'u_zoom'),
      time: gl.getUniformLocation(this.obsBlitProg, 'u_time'),
      encIntensity: gl.getUniformLocation(this.obsBlitProg, 'u_encIntensity'),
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
      zoom: gl.getUniformLocation(this.grainProg, 'u_zoom'),
      pass: gl.getUniformLocation(this.grainProg, 'u_pass'),
    };
    this.locSpark = {
      worldSize: gl.getUniformLocation(this.sparkProg, 'u_worldSize'),
      shake: gl.getUniformLocation(this.sparkProg, 'u_shake'),
      zoom: gl.getUniformLocation(this.sparkProg, 'u_zoom'),
    };
    this.locRing = {
      worldSize: gl.getUniformLocation(this.ringProg, 'u_worldSize'),
      shake: gl.getUniformLocation(this.ringProg, 'u_shake'),
      zoom: gl.getUniformLocation(this.ringProg, 'u_zoom'),
      center: gl.getUniformLocation(this.ringProg, 'u_center'),
      radius: gl.getUniformLocation(this.ringProg, 'u_radius'),
      color: gl.getUniformLocation(this.ringProg, 'u_color'),
      time: gl.getUniformLocation(this.ringProg, 'u_time'),
      intensity: gl.getUniformLocation(this.ringProg, 'u_intensity'),
      kind: gl.getUniformLocation(this.ringProg, 'u_kind'),
      surgeEnergy: gl.getUniformLocation(this.ringProg, 'u_surgeEnergy'),
      surgeState: gl.getUniformLocation(this.ringProg, 'u_surgeState'),
    };
    this.locTether = {
      worldSize: gl.getUniformLocation(this.tetherProg, 'u_worldSize'),
      shake: gl.getUniformLocation(this.tetherProg, 'u_shake'),
      zoom: gl.getUniformLocation(this.tetherProg, 'u_zoom'),
      start: gl.getUniformLocation(this.tetherProg, 'u_start'),
      end: gl.getUniformLocation(this.tetherProg, 'u_end'),
      color: gl.getUniformLocation(this.tetherProg, 'u_color'),
      time: gl.getUniformLocation(this.tetherProg, 'u_time'),
      alpha: gl.getUniformLocation(this.tetherProg, 'u_alpha'),
    };

    this.obsA = new Float32Array(MAX_OBSTACLES * 4);
    this.obsB = new Float32Array(MAX_OBSTACLES * 4);
  }

  _createFBO(w, h) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex };
  }

  _initStaticBakeFBOs(w, h) {
    const gl = this.gl;
    if (this.floorBakeFBO) gl.deleteFramebuffer(this.floorBakeFBO);
    if (this.floorBakeTex) gl.deleteTexture(this.floorBakeTex);
    if (this.obsBakeFBO) gl.deleteFramebuffer(this.obsBakeFBO);
    if (this.obsBakeTex) gl.deleteTexture(this.obsBakeTex);

    const fl = this._createFBO(w, h);
    this.floorBakeFBO = fl.fbo;
    this.floorBakeTex = fl.tex;

    const ob = this._createFBO(w, h);
    this.obsBakeFBO = ob.fbo;
    this.obsBakeTex = ob.tex;

    this.bakedW = w;
    this.bakedH = h;
    this.bakedSig = '';
  }

  _initTrailFBOs() {
    const gl = this.gl;
    this.trailW = 320;
    this.trailH = 180;
    this.trailFBOs = [];
    this.trailTexs = [];
    this.trailIdx = 0;

    for (let i = 0; i < 2; i++) {
      const pair = this._createFBO(this.trailW, this.trailH);
      gl.bindFramebuffer(gl.FRAMEBUFFER, pair.fbo);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.trailTexs.push(pair.tex);
      this.trailFBOs.push(pair.fbo);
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

  invalidateBake() {
    this.bakedSig = '';
  }

  _bakeStaticArena(obsCount) {
    const gl = this.gl;
    const bw = Math.min(this.canvas.width, 1920);
    const bh = Math.min(this.canvas.height, 1080);
    if (bw !== this.bakedW || bh !== this.bakedH) {
      this._initStaticBakeFBOs(bw, bh);
    }

    gl.disable(gl.BLEND);
    gl.viewport(0, 0, this.bakedW, this.bakedH);
    gl.bindVertexArray(this.emptyVAO);

    // 1. Bake Floor + Analytical Soft Obstacle Shadows
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.floorBakeFBO);
    gl.useProgram(this.floorBakeProg);
    gl.uniform2f(this.locFloorBake.worldSize, WORLD_W, WORLD_H);
    gl.uniform1i(this.locFloorBake.obsCount, obsCount);
    if (obsCount > 0) {
      gl.uniform4fv(this.locFloorBake.obsA, this.obsA);
      gl.uniform4fv(this.locFloorBake.obsB, this.obsB);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. Bake 2.5D Extruded Prism Monoliths
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.obsBakeFBO);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (obsCount > 0) {
      gl.useProgram(this.obsBakeProg);
      gl.uniform2f(this.locObsBake.worldSize, WORLD_W, WORLD_H);
      gl.uniform1i(this.locObsBake.obsCount, obsCount);
      gl.uniform4fv(this.locObsBake.obsA, this.obsA);
      gl.uniform4fv(this.locObsBake.obsB, this.obsB);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.bakedSig = '';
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
    const swPtr = wasm._get_shockwaves_ptr() >> 2;
    const swCount = wasm._get_shockwaves_count();
    const obsPtr = wasm._get_obstacles_ptr() >> 2;
    const obsCount = Math.min(wasm._get_obstacles_count(), MAX_OBSTACLES);
    const hsPtr = wasm._get_hotspots_ptr() >> 2;
    const hsCount = wasm._get_hotspots_count();
    const playerPtr = wasm._get_players_ptr() >> 2;
    const encIntensity = wasm._get_encirclement_intensity();
    const shakeMag = wasm._get_screen_shake() * 6.5;
    const punch = wasm._get_camera_punch();
    const zoom = 1.0 + punch * 0.016;

    const shakeX = shakeMag > 0.05 ? Math.sin(this.time * 73.0) * shakeMag : 0.0;
    const shakeY = shakeMag > 0.05 ? Math.cos(this.time * 61.0) * shakeMag : 0.0;

    // Check if static arena bake needs updating (only happens on arena switch or resize!)
    let sig = `${obsCount}:${this.canvas.width}x${this.canvas.height}`;
    for (let i = 0; i < obsCount; i++) {
      const src = obsPtr + i * 8;
      sig += `|${heap[src + 1].toFixed(0)},${heap[src + 2].toFixed(0)}`;
    }
    if (sig !== this.bakedSig) {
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
      this._bakeStaticArena(obsCount);
      this.bakedSig = sig;
    }

    // Upload alive grains buffer once
    if (grainCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.grainVBO);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, heap.subarray(grainPtr, grainPtr + grainCount * 8));
    }

    const useTrails = this.quality === 'ultra';

    // -----------------------------------------------------------------------
    // Pass 1: Persistent Sand Trail FBO (Half-res, Ultra quality)
    // -----------------------------------------------------------------------
    if (useTrails) {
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

      if (grainCount > 1) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(this.trailStampProg);
        gl.uniform2f(this.locTrailStamp.worldSize, WORLD_W, WORLD_H);
        gl.bindVertexArray(this.trailStampVAO);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, grainCount >> 1);
      }
      this.trailIdx = dstIdx;
    }

    // -----------------------------------------------------------------------
    // Pass 2: Blit Pre-Baked Floor + Shadows + Trails (1 texture lookup!)
    // -----------------------------------------------------------------------
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND);

    gl.useProgram(this.floorBlitProg);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.floorBakeTex);
    gl.uniform1i(this.locFloorBlit.floorTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.trailTexs[this.trailIdx]);
    gl.uniform1i(this.locFloorBlit.trailTex, 1);
    gl.uniform2f(this.locFloorBlit.worldSize, WORLD_W, WORLD_H);
    gl.uniform2f(this.locFloorBlit.shakeUV, shakeX / WORLD_W, -shakeY / WORLD_H);
    gl.uniform1f(this.locFloorBlit.zoom, zoom);
    gl.uniform1f(this.locFloorBlit.encIntensity, encIntensity);
    gl.uniform1f(this.locFloorBlit.useTrails, useTrails ? 1.0 : 0.0);
    gl.bindVertexArray(this.emptyVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // -----------------------------------------------------------------------
    // Pass 3: Subtle Pull Tethers (Centroid -> Cursor)
    // -----------------------------------------------------------------------
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.tetherProg);
    gl.uniform2f(this.locTether.worldSize, WORLD_W, WORLD_H);
    gl.uniform2f(this.locTether.shake, shakeX, shakeY);
    gl.uniform1f(this.locTether.zoom, zoom);
    gl.uniform1f(this.locTether.time, this.time);
    gl.bindVertexArray(this.ringVAO);

    for (let p = 0; p < 4; p++) {
      const b = playerPtr + p * 14;
      if (heap[b + 8] <= 0.5 || heap[b + 2] <= 0) continue;
      const cx = heap[b + 0], cy = heap[b + 1];
      const sx = heap[b + 10], sy = heap[b + 11];
      const dist = Math.hypot(cx - sx, cy - sy);
      if (dist < 38) continue;
      const isAI = heap[b + 7] > 0.5;
      const surging = heap[b + 13] > 0.5;
      const rgb = FACTION_COLORS[p].rgb;
      gl.uniform2f(this.locTether.start, sx, sy);
      gl.uniform2f(this.locTether.end, cx, cy);
      gl.uniform3f(this.locTether.color, surging ? 1.0 : rgb[0], surging ? 0.96 : rgb[1], surging ? 0.85 : rgb[2]);
      gl.uniform1f(this.locTether.alpha, surging ? 0.55 : (isAI ? 0.16 : 0.30));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    // -----------------------------------------------------------------------
    // Pass 4: 2.5D Instanced Sand Grains (Single-Pass Ground Shadow + Lit Bead!)
    // -----------------------------------------------------------------------
    if (grainCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.grainProg);
      gl.uniform2f(this.locGrain.worldSize, WORLD_W, WORLD_H);
      gl.uniform2f(this.locGrain.shake, shakeX, shakeY);
      gl.uniform1f(this.locGrain.zoom, zoom);
      gl.bindVertexArray(this.grainVAO);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, grainCount);
    }

    // -----------------------------------------------------------------------
    // Pass 5: Blit Pre-Baked 2.5D Extruded Prism Monoliths (1 texture lookup!)
    // -----------------------------------------------------------------------
    if (obsCount > 0) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.obsBlitProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.obsBakeTex);
      gl.uniform1i(this.locObsBlit.obsTex, 0);
      gl.uniform2f(this.locObsBlit.shakeUV, shakeX / WORLD_W, -shakeY / WORLD_H);
      gl.uniform1f(this.locObsBlit.zoom, zoom);
      gl.uniform1f(this.locObsBlit.encIntensity, encIntensity);
      gl.bindVertexArray(this.emptyVAO);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // -----------------------------------------------------------------------
    // Pass 6: Additive Encirclement Rings + Expanding Shockwaves + Sparks + Beacons
    // -----------------------------------------------------------------------
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);

    if (hsCount > 0 || swCount > 0) {
      gl.useProgram(this.ringProg);
      gl.uniform2f(this.locRing.worldSize, WORLD_W, WORLD_H);
      gl.uniform2f(this.locRing.shake, shakeX, shakeY);
      gl.uniform1f(this.locRing.zoom, zoom);
      gl.uniform1f(this.locRing.time, this.time);
      gl.bindVertexArray(this.ringVAO);

      // Encirclement hotspot crush rings (stride 6)
      if (hsCount > 0) {
        gl.uniform1f(this.locRing.kind, 1.0);
        gl.uniform3f(this.locRing.color, 1.0, 0.45, 0.25);
        for (let i = 0; i < hsCount; i++) {
          const b = hsPtr + i * 6;
          gl.uniform2f(this.locRing.center, heap[b], heap[b + 1]);
          gl.uniform1f(this.locRing.radius, heap[b + 2]);
          gl.uniform1f(this.locRing.intensity, heap[b + 3]);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }

      // Expanding prism shockwaves (stride 5)
      if (swCount > 0) {
        gl.uniform1f(this.locRing.kind, 2.0);
        for (let i = 0; i < swCount; i++) {
          const b = swPtr + i * 5;
          const cIdx = Math.round(heap[b + 4]);
          const rgb = cIdx < 4 ? FACTION_COLORS[cIdx].rgb : [1.0, 0.78, 0.35];
          gl.uniform2f(this.locRing.center, heap[b], heap[b + 1]);
          gl.uniform1f(this.locRing.radius, heap[b + 2]);
          gl.uniform1f(this.locRing.intensity, heap[b + 3]);
          gl.uniform3f(this.locRing.color, rgb[0], rgb[1], rgb[2]);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      }
    }

    // Sparks
    if (sparkCount > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.sparkVBO);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, heap.subarray(sparkPtr, sparkPtr + sparkCount * 6));
      gl.useProgram(this.sparkProg);
      gl.uniform2f(this.locSpark.worldSize, WORLD_W, WORLD_H);
      gl.uniform2f(this.locSpark.shake, shakeX, shakeY);
      gl.uniform1f(this.locSpark.zoom, zoom);
      gl.bindVertexArray(this.sparkVAO);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, sparkCount);
    }

    // Cursor Prism Vortex Beacons (with Radial Prism Surge Gauge!)
    gl.useProgram(this.ringProg);
    gl.uniform2f(this.locRing.worldSize, WORLD_W, WORLD_H);
    gl.uniform2f(this.locRing.shake, shakeX, shakeY);
    gl.uniform1f(this.locRing.zoom, zoom);
    gl.uniform1f(this.locRing.time, this.time);
    gl.uniform1f(this.locRing.kind, 0.0);
    gl.bindVertexArray(this.ringVAO);
    for (let p = 0; p < 4; p++) {
      const b = playerPtr + p * 14;
      if (heap[b + 8] <= 0.5 || heap[b + 2] <= 0) continue;
      const isAI = heap[b + 7] > 0.5;
      const surgeE = heap[b + 12];
      const surgeSt = heap[b + 13];
      const surging = surgeSt > 0.5;
      const rgb = FACTION_COLORS[p].rgb;
      gl.uniform2f(this.locRing.center, heap[b + 0], heap[b + 1]);
      gl.uniform1f(this.locRing.radius, (isAI ? 24.0 : 34.0) * (surging ? 1.24 : 1.0));
      gl.uniform3f(this.locRing.color, rgb[0], rgb[1], rgb[2]);
      gl.uniform1f(this.locRing.intensity, surging ? 1.25 : (isAI ? 0.68 : 1.0));
      gl.uniform1f(this.locRing.surgeEnergy, surgeE);
      gl.uniform1f(this.locRing.surgeState, surgeSt);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    gl.bindVertexArray(null);
  }
}
