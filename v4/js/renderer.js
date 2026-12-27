// BLOODFORGE — WebGL2 Pre-Baked Obsidian Crucible & Instanced 2.5D Molten Sand Renderer
// Architecture tuned for both native GPU splendor AND high SwiftShader FPS (18-30+ FPS):
//  1. Pre-baked 1280x720 Static Arena FBO (basalt grain + alchemical brass floor runes +
//     analytical soft monolith drop shadows + 2.5D beveled volcanic basalt & gold-rimmed monoliths).
//     Baked ONCE per arena load/resize => 1 textured quad per frame!
//  2. Half-resolution (640x360) Ping-Pong Molten Trail FBO (toggleable Ultra / Fast).
//  3. Single-pass WebGL2 Instanced 2.5D Alchemical Sand Beads (zero-copy Float32Array upload from WASM).
//  4. Crisp Shockwave Rings, Layered Molten Ember Sparks, Pull Tethers, & Sigil Cursors with Radial Surge Arcs.

export const WORLD_W = 1280;
export const WORLD_H = 720;
export const PLAY_TOP = 64;

export const FACTION_PALETTE = [
  { name: 'Crimson',  hex: '#ff2e4c', rgb: [1.0, 0.18, 0.30], light: [1.0, 0.65, 0.72] },
  { name: 'Aureate',  hex: '#ffb81c', rgb: [1.0, 0.72, 0.11], light: [1.0, 0.94, 0.64] },
  { name: 'Aether',   hex: '#00e5c8', rgb: [0.0, 0.90, 0.78], light: [0.68, 1.0, 0.95] },
  { name: 'Amethyst', hex: '#b55cff', rgb: [0.71, 0.36, 1.0], light: [0.92, 0.78, 1.0] },
];

const VS_QUAD = `#version 300 es
layout(location = 0) in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

// Pre-baked static arena shader (runs ONCE per arena change — zero per-frame SDF cost!)
const FS_ARENA_BAKE = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec2 u_res;
uniform int u_obsCount;
uniform vec4 u_obsA[16]; // (kind, cx, cy, hx)
uniform vec4 u_obsB[16]; // (hy, cosA, sinA, angle)

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float obsSDF(vec2 p, int idx) {
  vec4 a = u_obsA[idx];
  vec4 b = u_obsB[idx];
  if (a.x < 0.5) return 9999.0;
  vec2 q = p - a.yz;
  if (a.x > 1.5) {
    return length(q) - a.w;
  }
  vec2 loc = vec2(q.x * b.y + q.y * b.z, -q.x * b.z + q.y * b.y);
  vec2 d = abs(loc) - vec2(a.w, b.x);
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 3.5;
}

float sceneSDF(vec2 p) {
  float d = 9999.0;
  for (int i = 0; i < 16; i++) {
    if (i >= u_obsCount) break;
    d = min(d, obsSDF(p, i));
  }
  return d;
}

vec2 sceneNormal(vec2 p) {
  float e = 1.8;
  float dx = sceneSDF(p + vec2(e, 0.0)) - sceneSDF(p - vec2(e, 0.0));
  float dy = sceneSDF(p + vec2(0.0, e)) - sceneSDF(p - vec2(0.0, e));
  return normalize(vec2(dx, dy) + vec2(0.0001));
}

void main() {
  // World coords: y=0 at top, y=720 at bottom
  vec2 p = vec2(v_uv.x * u_res.x, (1.0 - v_uv.y) * u_res.y);
  vec2 center = vec2(640.0, 385.0);

  // 1. Volcanic obsidian basalt floor with subtle warm forge radial lighting
  float n1 = noise(p * 0.022);
  float n2 = noise(p * 0.075);
  float stone = n1 * 0.65 + n2 * 0.35;

  float radial = length((p - center) * vec2(0.75, 1.0)) / 620.0;
  vec3 floorCol = mix(vec3(0.095, 0.078, 0.088), vec3(0.036, 0.030, 0.042), clamp(radial, 0.0, 1.0));
  floorCol += (stone - 0.5) * vec3(0.032, 0.024, 0.028);

  // Subtle carved basalt masonry tiles
  vec2 tile = abs(fract(p / 64.0 - 0.5) - 0.5);
  float grout = 1.0 - smoothstep(0.0, 0.032, min(tile.x, tile.y));
  floorCol *= (1.0 - grout * 0.22);

  // 2. Recessed alchemical brass geometry (sacred crucible circles & cardinal axes)
  float rc = length(p - center);
  float ring1 = exp(-abs(rc - 175.0) * 0.72);
  float ring2 = exp(-abs(rc - 310.0) * 0.65);
  float ring3 = exp(-abs(rc - 318.0) * 1.1);
  float ang = atan(p.y - center.y, p.x - center.x);
  float spokes = pow(abs(cos(ang * 4.0)), 42.0) * smoothstep(95.0, 175.0, rc) * (1.0 - smoothstep(300.0, 325.0, rc));
  float ticks = smoothstep(0.88, 0.96, cos(ang * 24.0)) * exp(-abs(rc - 314.0) * 0.4);
  float runeMask = clamp(ring1 * 0.55 + ring2 * 0.7 + ring3 * 0.35 + spokes * 0.35 + ticks * 0.6, 0.0, 1.0);
  vec3 brassGlow = mix(vec3(0.65, 0.42, 0.16), vec3(0.95, 0.36, 0.18), 0.35 + 0.35 * sin(ang * 2.0));
  floorCol += brassGlow * runeMask * 0.24;

  // Playable crucible brass border frame (strictly below top HUD bar PLAY_TOP=64)
  vec2 bMin = vec2(12.0, 62.0);
  vec2 bMax = vec2(1268.0, 708.0);
  float inArena = step(bMin.x, p.x) * step(p.x, bMax.x) * step(bMin.y, p.y) * step(p.y, bMax.y);
  float edgeDist = min(min(p.x - bMin.x, bMax.x - p.x), min(p.y - bMin.y, bMax.y - p.y));
  if (inArena < 0.5) {
    // Dark obsidian recess outside playable walls / behind top HUD bar
    floorCol *= 0.38;
  } else {
    float rim = exp(-abs(edgeDist) * 0.45);
    float innerRim = exp(-abs(edgeDist - 4.0) * 0.85);
    floorCol += vec3(0.85, 0.52, 0.20) * (rim * 0.42 + innerRim * 0.22);
    // Subtle corner ember braziers
    floorCol *= 1.0 - smoothstep(28.0, 0.0, edgeDist) * 0.22;
  }

  // 3. Analytical soft directional drop shadows from obstacles
  vec2 lightDir = normalize(vec2(-0.62, -0.78));
  float dNow = sceneSDF(p);
  float dShad1 = sceneSDF(p + lightDir * 10.0);
  float dShad2 = sceneSDF(p + lightDir * 22.0);
  float shad = 1.0;
  shad *= smoothstep(-4.0, 14.0, dShad1) * 0.45 + 0.55;
  shad *= smoothstep(-6.0, 22.0, dShad2) * 0.42 + 0.58;
  // Ambient occlusion right at monolith base
  float ao = smoothstep(0.0, 16.0, dNow) * 0.35 + 0.65;
  floorCol *= shad * ao;

  // Molten fissure heat glow hugging monolith bases
  float baseGlow = exp(-max(dNow, 0.0) * 0.14) * smoothstep(-1.0, 2.0, dNow);
  floorCol += vec3(0.95, 0.28, 0.12) * baseGlow * 0.36;

  // 4. 2.5D Extruded Volcanic Basalt + Etched Gold Monoliths
  if (dNow < 0.0) {
    vec2 n = sceneNormal(p);
    float depth = -dNow;
    float bevel = smoothstep(0.0, 11.0, depth);
    float diff = clamp(dot(n, lightDir), -1.0, 1.0);

    // Dark obsidian volcanic monolith top with carved specular bevel
    vec3 rock = vec3(0.11, 0.095, 0.125) + (stone - 0.5) * 0.05;
    vec3 rimCol = mix(vec3(0.04, 0.03, 0.05), vec3(0.45, 0.34, 0.28), diff * 0.5 + 0.5);
    vec3 monoCol = mix(rimCol, rock, bevel);

    // Molten brass outer bevel trim & recessed alchemical inner inlay groove
    float outerTrim = exp(-abs(depth - 1.8) * 0.85);
    float innerGroove = exp(-abs(depth - 10.5) * 0.95);
    float rimLight = clamp(dot(n, lightDir) * 0.6 + 0.5, 0.15, 1.0);
    monoCol += vec3(1.0, 0.68, 0.25) * outerTrim * (0.45 + 0.55 * rimLight);
    monoCol += vec3(0.95, 0.26, 0.18) * innerGroove * 0.52;

    // Subtle top specular sheen
    float spec = pow(max(0.0, dot(n, lightDir)), 5.0) * (1.0 - bevel) * 0.55;
    monoCol += vec3(1.0, 0.88, 0.70) * spec;

    floorCol = monoCol;
  }

  fragColor = vec4(floorCol, 1.0);
}`;

const FS_COPY = `#version 300 es
precision mediump float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_tex;
uniform float u_mult;
uniform vec2 u_shake;
void main() {
  vec4 c = texture(u_tex, v_uv + u_shake);
  fragColor = vec4(c.rgb * u_mult, c.a);
}`;

const FS_TRAIL_COMP = `#version 300 es
precision mediump float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_tex;
void main() {
  vec3 c = texture(u_tex, v_uv).rgb;
  fragColor = vec4(c * 0.62, 1.0);
}`;

// Half-res molten trail splat shader (points)
const VS_TRAIL_SPLAT = `#version 300 es
layout(location = 0) in vec4 a_xyzo; // x, y, z, owner
layout(location = 1) in vec2 a_hf;   // heat, flags
uniform vec2 u_res;
out vec3 v_col;
out float v_alpha;

vec3 factionColor(float ow) {
  if (ow < 0.5) return vec3(1.0, 0.18, 0.30);
  if (ow < 1.5) return vec3(1.0, 0.72, 0.11);
  if (ow < 2.5) return vec3(0.0, 0.90, 0.78);
  return vec3(0.71, 0.36, 1.0);
}

void main() {
  vec2 ndc = vec2((a_xyzo.x / u_res.x) * 2.0 - 1.0, 1.0 - (a_xyzo.y / u_res.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  float heat = a_hf.x;
  float flags = a_hf.y;
  gl_PointSize = 5.5 + flags * 4.5 + heat * 4.0;
  vec3 base = factionColor(a_xyzo.w);
  v_col = mix(base, vec3(1.0, 0.62, 0.18), heat * 0.85);
  v_alpha = 0.055 + flags * 0.09 + heat * 0.12;
}`;

const FS_TRAIL_SPLAT = `#version 300 es
precision mediump float;
in vec3 v_col;
in float v_alpha;
out vec4 fragColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d);
  if (r2 > 0.25) discard;
  float fall = (1.0 - r2 * 4.0);
  fragColor = vec4(v_col * fall * v_alpha, 1.0);
}`;

// Single-pass Instanced 2.5D Lit & Shaded Alchemical Sand Beads!
const VS_GRAINS = `#version 300 es
layout(location = 0) in vec2 a_quad; // -1..1 quad corners
layout(location = 1) in vec4 a_xyzo; // instanced: x, y, z, owner
layout(location = 2) in vec2 a_hf;   // instanced: heat, flags

uniform vec2 u_res;
uniform vec2 u_shakePx;

out vec2 v_local;
out vec3 v_baseCol;
out vec3 v_hiCol;
out float v_z;
out float v_heat;
out float v_flags;

void main() {
  float z = a_xyzo.z;
  float heat = a_hf.x;
  float flags = a_hf.y;
  float ow = a_xyzo.w;

  if (ow < 0.5) {
    v_baseCol = vec3(0.98, 0.17, 0.30);
    v_hiCol   = vec3(1.00, 0.72, 0.78);
  } else if (ow < 1.5) {
    v_baseCol = vec3(1.00, 0.72, 0.11);
    v_hiCol   = vec3(1.00, 0.96, 0.72);
  } else if (ow < 2.5) {
    v_baseCol = vec3(0.02, 0.88, 0.76);
    v_hiCol   = vec3(0.75, 1.00, 0.96);
  } else {
    v_baseCol = vec3(0.72, 0.36, 1.00);
    v_hiCol   = vec3(0.93, 0.80, 1.00);
  }

  float rad = 7.4 + z * 1.6 + heat * 1.4;
  vec2 worldPos = a_xyzo.xy + u_shakePx + a_quad * rad;
  vec2 ndc = vec2((worldPos.x / u_res.x) * 2.0 - 1.0, 1.0 - (worldPos.y / u_res.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_local = a_quad;
  v_z = z;
  v_heat = heat;
  v_flags = flags;
}`;

const FS_GRAINS = `#version 300 es
precision mediump float;
in vec2 v_local;
in vec3 v_baseCol;
in vec3 v_hiCol;
in float v_z;
in float v_heat;
in float v_flags;
out vec4 fragColor;

void main() {
  // Elevated bead center shifts slightly up-left with Z; grounded shadow shifts bottom-right
  vec2 lift = vec2(-0.08, -0.14 - v_z * 0.22);
  vec2 beadP = (v_local - lift) / 0.64;
  float r2 = dot(beadP, beadP);

  vec2 shadP = (v_local - vec2(0.18 + v_z * 0.10, 0.22 + v_z * 0.12)) / 0.66;
  float sr2 = dot(shadP, shadP);

  if (r2 > 1.05 && sr2 > 1.0) discard;

  // Grounded drop shadow
  vec4 outCol = vec4(0.0);
  if (sr2 < 1.0) {
    float sa = (1.0 - sr2) * (0.46 - v_z * 0.12);
    outCol = vec4(0.01, 0.005, 0.015, sa);
  }

  // Spherical 2.5D shaded alchemical bead
  if (r2 < 1.0) {
    float nz = sqrt(max(0.0, 1.0 - r2));
    vec3 N = normalize(vec3(beadP.x, -beadP.y, nz));
    vec3 L = normalize(vec3(-0.55, 0.62, 0.56));
    float diff = max(dot(N, L), 0.0);
    float spec = pow(max(dot(N, normalize(L + vec3(0.0, 0.0, 1.0))), 0.0), 14.0);
    float rim = pow(1.0 - nz, 2.2);

    // Thermal encirclement glow: faction -> molten orange -> white-gold core
    vec3 base = mix(v_baseCol, vec3(1.0, 0.52, 0.10), smoothstep(0.18, 0.65, v_heat));
    base = mix(base, vec3(1.0, 0.96, 0.80), smoothstep(0.62, 0.98, v_heat));

    vec3 lit = base * (0.34 + 0.68 * diff + v_z * 0.14) + v_hiCol * (spec * 0.72);
    // Surge edge gleam & dark obsidian rim outline for razor readability
    lit += v_hiCol * rim * v_flags * 0.45;
    float edgeDark = smoothstep(0.72, 1.0, r2);
    lit = mix(lit, base * 0.22, edgeDark * 0.65);

    // Extra molten heat overload halo
    if (v_heat > 0.35) {
      lit += vec3(1.0, 0.78, 0.30) * (v_heat - 0.35) * 0.55;
    }

    float aa = 1.0 - smoothstep(0.84, 1.0, r2);
    outCol = mix(outCol, vec4(lit, 1.0), aa);
  }

  fragColor = outCol;
}`;

// Persistent Molten Magma Scorch Fracture Shader (renders volcanic floor scars from WASM OFF_SCORCHES)
const VS_SCORCH = `#version 300 es
layout(location = 0) in vec2 a_quad;
uniform vec2 u_res;
uniform vec2 u_shakePx;
uniform vec4 u_scorchPos; // x, y, radius, angle
out vec2 v_loc;
out float v_angle;
void main() {
  vec2 worldPos = u_scorchPos.xy + u_shakePx + a_quad * u_scorchPos.z;
  vec2 ndc = vec2((worldPos.x / u_res.x) * 2.0 - 1.0, 1.0 - (worldPos.y / u_res.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_loc = a_quad;
  v_angle = u_scorchPos.w;
}`;

const FS_SCORCH = `#version 300 es
precision mediump float;
in vec2 v_loc;
in float v_angle;
uniform float u_heat; // 1.0 white-hot -> 0.28 persistent ember scar
uniform float u_tier; // 2.0 anvil, 3.0 crush
uniform float u_seed;
uniform float u_time;
out vec4 fragColor;

void main() {
  float r = length(v_loc);
  if (r > 1.0) discard;
  float ang = atan(v_loc.y, v_loc.x) + v_angle;

  // Jagged radial magma fracture lines (5-6 jagged volcanic fissures)
  float f1 = abs(sin(ang * 3.0 + sin(r * 9.0 + u_seed) * 0.45));
  float f2 = abs(sin(ang * 5.0 - cos(r * 7.0 + u_seed * 1.7) * 0.35));
  float crack1 = exp(-f1 * 18.0) * smoothstep(1.0, 0.12, r);
  float crack2 = exp(-f2 * 22.0) * smoothstep(0.85, 0.08, r) * 0.75;
  // Etched alchemical rune ring inside the scorch
  float runeRing = exp(-abs(r - 0.56) * 22.0) * (0.45 + 0.55 * smoothstep(0.2, 0.8, sin(ang * 8.0)));
  // Central molten crater core
  float core = exp(-r * r * 6.5);

  float pulse = 0.88 + 0.12 * sin(u_time * 3.5 + u_seed);
  float energy = clamp((crack1 + crack2 + runeRing * 0.55 + core * 0.65) * u_heat * pulse, 0.0, 1.0);
  if (energy < 0.02) discard;

  vec3 emberCol = u_tier >= 2.5
    ? mix(vec3(0.75, 0.10, 0.08), vec3(1.0, 0.68, 0.18), smoothstep(0.25, 0.85, u_heat))
    : mix(vec3(0.80, 0.22, 0.05), vec3(1.0, 0.52, 0.12), smoothstep(0.25, 0.85, u_heat));
  emberCol = mix(emberCol, vec3(1.0, 0.96, 0.78), smoothstep(0.68, 1.0, energy * u_heat));

  fragColor = vec4(emberCol * energy * 0.92, energy * 0.88);
}`;

// Drifting Volcanic Forge Embers Shader (64 ambient rising embers — 1 gl.POINTS call!)
const VS_EMBERS = `#version 300 es
layout(location = 0) in vec4 a_seed; // x0, y0, speed, phase
uniform vec2 u_res;
uniform float u_time;
uniform float u_crucibleHeat;
out float v_alpha;
out vec3 v_col;

void main() {
  float spd = a_seed.z * (1.0 + u_crucibleHeat * 1.35);
  float y = mod(a_seed.y - u_time * spd, 640.0) + 66.0;
  float x = mod(a_seed.x + sin(u_time * 0.9 + a_seed.w) * 26.0 + u_time * 8.0, u_res.x);
  vec2 ndc = vec2((x / u_res.x) * 2.0 - 1.0, 1.0 - (y / u_res.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  float flicker = 0.55 + 0.45 * sin(u_time * 4.5 + a_seed.w * 3.1);
  gl_PointSize = 2.4 + fract(a_seed.w) * 2.2 + u_crucibleHeat * 1.4;
  v_alpha = (0.28 + u_crucibleHeat * 0.44) * flicker;
  v_col = mix(vec3(1.0, 0.42, 0.14), vec3(1.0, 0.84, 0.36), fract(a_seed.w * 2.3));
}`;

const FS_EMBERS = `#version 300 es
precision mediump float;
in float v_alpha;
in vec3 v_col;
out vec4 fragColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d);
  if (r2 > 0.25) discard;
  float fall = 1.0 - r2 * 4.0;
  fragColor = vec4(v_col, fall * v_alpha);
}`;

// Simple 2D colored geometry shader (tethers, sigil cursors, surge arcs, shockwaves, sparks)
const VS_2D = `#version 300 es
layout(location = 0) in vec2 a_pos;
layout(location = 1) in vec4 a_col;
uniform vec2 u_res;
uniform vec2 u_shakePx;
out vec4 v_col;
void main() {
  vec2 p = a_pos + u_shakePx;
  vec2 ndc = vec2((p.x / u_res.x) * 2.0 - 1.0, 1.0 - (p.y / u_res.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
  v_col = a_col;
}`;

const FS_2D = `#version 300 es
precision mediump float;
in vec4 v_col;
out vec4 fragColor;
void main() {
  fragColor = v_col;
}`;

export class ForgeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.canvas.width = WORLD_W;
    this.canvas.height = WORLD_H;
    this.gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!this.gl) {
      throw new Error('WebGL2 context unavailable');
    }
    this.quality = 'ultra';
    this.bakedArenaId = -1;
    this.time = 0;

    // Reusable dynamic geometry buffer (no per-frame GC churn!)
    this.dynVerts = new Float32Array(24000 * 6);
    this.dynCount = 0;

    this._initGL();
  }

  _compile(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Shader compile failed: ' + log);
    }
    return sh;
  }

  _link(vsSrc, fsSrc) {
    const gl = this.gl;
    const vs = this._compile(gl.VERTEX_SHADER, vsSrc);
    const fs = this._compile(gl.FRAGMENT_SHADER, fsSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('Program link failed: ' + gl.getProgramInfoLog(prog));
    }
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return prog;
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
    return { fbo, tex, w, h };
  }

  _initGL() {
    const gl = this.gl;
    this.progArena = this._link(VS_QUAD, FS_ARENA_BAKE);
    this.progCopy = this._link(VS_QUAD, FS_COPY);
    this.progTrailComp = this._link(VS_QUAD, FS_TRAIL_COMP);
    this.progTrailSplat = this._link(VS_TRAIL_SPLAT, FS_TRAIL_SPLAT);
    this.progGrains = this._link(VS_GRAINS, FS_GRAINS);
    this.progScorch = this._link(VS_SCORCH, FS_SCORCH);
    this.progEmbers = this._link(VS_EMBERS, FS_EMBERS);
    this.prog2D = this._link(VS_2D, FS_2D);

    // 64 Ambient Rising Volcanic Forge Embers VAO
    const emberData = new Float32Array(64 * 4);
    for (let i = 0; i < 64; i++) {
      emberData[i * 4 + 0] = ((i * 197.3) % WORLD_W);
      emberData[i * 4 + 1] = ((i * 93.7) % 640);
      emberData[i * 4 + 2] = 16 + (i % 7) * 5.5;
      emberData[i * 4 + 3] = i * 1.37;
    }
    this.emberVao = gl.createVertexArray();
    gl.bindVertexArray(this.emberVao);
    this.emberVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.emberVbo);
    gl.bufferData(gl.ARRAY_BUFFER, emberData, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);

    // Fullscreen quad VAO
    const quadVerts = new Float32Array([-1, -1, 1, -1, -1, 1, 1, -1, 1, 1, -1, 1]);
    this.quadVao = gl.createVertexArray();
    gl.bindVertexArray(this.quadVao);
    this.quadVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Instanced grain VAO (quad + dynamic 6-float stride instance buffer)
    this.grainVao = gl.createVertexArray();
    gl.bindVertexArray(this.grainVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.grainInstanceVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grainInstanceVbo);
    gl.bufferData(gl.ARRAY_BUFFER, 3200 * 6 * 4, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 24, 16);
    gl.vertexAttribDivisor(2, 1);

    // Trail splat VAO (reuses grainInstanceVbo as point vertices!)
    this.trailSplatVao = gl.createVertexArray();
    gl.bindVertexArray(this.trailSplatVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grainInstanceVbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);

    // Dynamic 2D geometry VAO (tethers, shockwaves, sparks, sigil cursors)
    this.dynVao = gl.createVertexArray();
    gl.bindVertexArray(this.dynVao);
    this.dynVbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynVbo);
    gl.bufferData(gl.ARRAY_BUFFER, this.dynVerts.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);

    gl.bindVertexArray(null);

    // Offscreen FBOs
    this.arenaFbo = this._createFBO(WORLD_W, WORLD_H);
    this.trailA = this._createFBO(WORLD_W >> 1, WORLD_H >> 1);
    this.trailB = this._createFBO(WORLD_W >> 1, WORLD_H >> 1);
    this.trailFlip = false;
  }

  setQuality(q) {
    this.quality = q === 'fast' ? 'fast' : 'ultra';
  }

  clearTrails() {
    const gl = this.gl;
    for (const t of [this.trailA, this.trailB]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
      gl.viewport(0, 0, t.w, t.h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  bakeArena(arenaId, fbuf, obsOffset, obsCount) {
    const gl = this.gl;
    const obsA = new Float32Array(16 * 4);
    const obsB = new Float32Array(16 * 4);
    for (let i = 0; i < obsCount && i < 16; i++) {
      const b = obsOffset + i * 8;
      obsA[i * 4 + 0] = fbuf[b + 0];
      obsA[i * 4 + 1] = fbuf[b + 1];
      obsA[i * 4 + 2] = fbuf[b + 2];
      obsA[i * 4 + 3] = fbuf[b + 3];
      obsB[i * 4 + 0] = fbuf[b + 4];
      obsB[i * 4 + 1] = fbuf[b + 5];
      obsB[i * 4 + 2] = fbuf[b + 6];
      obsB[i * 4 + 3] = fbuf[b + 7];
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.arenaFbo.fbo);
    gl.viewport(0, 0, WORLD_W, WORLD_H);
    gl.disable(gl.BLEND);
    gl.useProgram(this.progArena);
    gl.uniform2f(gl.getUniformLocation(this.progArena, 'u_res'), WORLD_W, WORLD_H);
    gl.uniform1i(gl.getUniformLocation(this.progArena, 'u_obsCount'), obsCount);
    gl.uniform4fv(gl.getUniformLocation(this.progArena, 'u_obsA'), obsA);
    gl.uniform4fv(gl.getUniformLocation(this.progArena, 'u_obsB'), obsB);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.bakedArenaId = arenaId;
    this.clearTrails();
  }

  _pushTri(x1, y1, r1, g1, b1, a1, x2, y2, r2, g2, b2, a2, x3, y3, r3, g3, b3, a3) {
    const idx = this.dynCount * 6;
    if (idx + 18 > this.dynVerts.length) return;
    const v = this.dynVerts;
    v[idx + 0] = x1; v[idx + 1] = y1; v[idx + 2] = r1; v[idx + 3] = g1; v[idx + 4] = b1; v[idx + 5] = a1;
    v[idx + 6] = x2; v[idx + 7] = y2; v[idx + 8] = r2; v[idx + 9] = g2; v[idx + 10] = b2; v[idx + 11] = a2;
    v[idx + 12] = x3; v[idx + 13] = y3; v[idx + 14] = r3; v[idx + 15] = g3; v[idx + 16] = b3; v[idx + 17] = a3;
    this.dynCount += 3;
  }

  _pushQuad(x1, y1, x2, y2, x3, y3, x4, y4, r, g, b, a) {
    this._pushTri(x1, y1, r, g, b, a, x2, y2, r, g, b, a, x3, y3, r, g, b, a);
    this._pushTri(x1, y1, r, g, b, a, x3, y3, r, g, b, a, x4, y4, r, g, b, a);
  }

  _pushLine(x1, y1, x2, y2, halfW, r, g, b, a1, a2 = a1) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.001) return;
    const nx = (-dy / len) * halfW;
    const ny = (dx / len) * halfW;
    this._pushTri(
      x1 + nx, y1 + ny, r, g, b, a1,
      x1 - nx, y1 - ny, r, g, b, a1,
      x2 - nx, y2 - ny, r, g, b, a2
    );
    this._pushTri(
      x1 + nx, y1 + ny, r, g, b, a1,
      x2 - nx, y2 - ny, r, g, b, a2,
      x2 + nx, y2 + ny, r, g, b, a2
    );
  }

  _pushRingArc(cx, cy, rInner, rOuter, aStart, aEnd, segs, r, g, b, alpha) {
    const step = (aEnd - aStart) / segs;
    for (let i = 0; i < segs; i++) {
      const a0 = aStart + i * step;
      const a1 = a0 + step;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      this._pushQuad(
        cx + c0 * rInner, cy + s0 * rInner,
        cx + c0 * rOuter, cy + s0 * rOuter,
        cx + c1 * rOuter, cy + s1 * rOuter,
        cx + c1 * rInner, cy + s1 * rInner,
        r, g, b, alpha
      );
    }
  }

  _flush2D(additive, shakePx) {
    if (this.dynCount === 0) return;
    const gl = this.gl;
    gl.useProgram(this.prog2D);
    gl.uniform2f(gl.getUniformLocation(this.prog2D, 'u_res'), WORLD_W, WORLD_H);
    gl.uniform2f(gl.getUniformLocation(this.prog2D, 'u_shakePx'), shakePx[0], shakePx[1]);
    gl.enable(gl.BLEND);
    if (additive) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    } else {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    }
    gl.bindVertexArray(this.dynVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dynVbo);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.dynVerts.subarray(0, this.dynCount * 6));
    gl.drawArrays(gl.TRIANGLES, 0, this.dynCount);
    this.dynCount = 0;
  }

  render(sim, dt) {
    const gl = this.gl;
    this.time += dt;

    const fbuf = sim.fbuf;
    const ibuf = sim.ibuf;
    const aliveCount = ibuf[sim.OFF_CONFIG_I + 5];
    const numPlayers = ibuf[sim.OFF_CONFIG_I + 2];
    const arenaId = ibuf[sim.OFF_CONFIG_I + 1];
    const obsCount = ibuf[sim.OFF_CONFIG_I + 6];

    if (arenaId !== this.bakedArenaId) {
      this.bakeArena(arenaId, fbuf, sim.OFF_OBSTACLES, obsCount);
    }

    const shakeAmp = fbuf[sim.OFF_GLOBALS_F + 3] * 6.5;
    const shakePx = [
      shakeAmp > 0.1 ? (Math.sin(this.time * 57.0) * shakeAmp) : 0,
      shakeAmp > 0.1 ? (Math.cos(this.time * 49.0) * shakeAmp) : 0,
    ];

    // Upload packed instanced grain data directly from WASM linear memory (ZERO-COPY!)
    if (aliveCount > 0) {
      const renderSlice = fbuf.subarray(sim.OFF_RENDER, sim.OFF_RENDER + aliveCount * 6);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.grainInstanceVbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, renderSlice);
    }

    // 1. Update Half-Res Molten Trail FBO (Ultra mode)
    const srcTrail = this.trailFlip ? this.trailB : this.trailA;
    const dstTrail = this.trailFlip ? this.trailA : this.trailB;
    if (this.quality === 'ultra') {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dstTrail.fbo);
      gl.viewport(0, 0, dstTrail.w, dstTrail.h);
      gl.disable(gl.BLEND);
      gl.useProgram(this.progCopy);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, srcTrail.tex);
      gl.uniform1i(gl.getUniformLocation(this.progCopy, 'u_tex'), 0);
      gl.uniform1f(gl.getUniformLocation(this.progCopy, 'u_mult'), 0.87);
      gl.uniform2f(gl.getUniformLocation(this.progCopy, 'u_shake'), 0, 0);
      gl.bindVertexArray(this.quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (aliveCount > 0) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(this.progTrailSplat);
        gl.uniform2f(gl.getUniformLocation(this.progTrailSplat, 'u_res'), WORLD_W, WORLD_H);
        gl.bindVertexArray(this.trailSplatVao);
        gl.drawArrays(gl.POINTS, 0, aliveCount);
      }
      this.trailFlip = !this.trailFlip;
    }

    // 2. Render Pre-Baked Obsidian Crucible Background + Monoliths (1 quad!)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, WORLD_W, WORLD_H);
    gl.disable(gl.BLEND);
    gl.useProgram(this.progCopy);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.arenaFbo.tex);
    gl.uniform1i(gl.getUniformLocation(this.progCopy, 'u_tex'), 0);
    gl.uniform1f(gl.getUniformLocation(this.progCopy, 'u_mult'), 1.0);
    gl.uniform2f(gl.getUniformLocation(this.progCopy, 'u_shake'), shakePx[0] / WORLD_W, -shakePx[1] / WORLD_H);
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // 3. Composite Glowing Molten Trails (Ultra mode)
    if (this.quality === 'ultra') {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.progTrailComp);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, dstTrail.tex);
      gl.uniform1i(gl.getUniformLocation(this.progTrailComp, 'u_tex'), 0);
      gl.bindVertexArray(this.quadVao);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 3B. Persistent Molten Magma Scorch Cracks burned into the obsidian floor!
    const crucibleHeat = fbuf[sim.OFF_GLOBALS_F + 11] || 0;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.progScorch);
    gl.uniform2f(gl.getUniformLocation(this.progScorch, 'u_res'), WORLD_W, WORLD_H);
    gl.uniform2f(gl.getUniformLocation(this.progScorch, 'u_shakePx'), shakePx[0], shakePx[1]);
    gl.uniform1f(gl.getUniformLocation(this.progScorch, 'u_time'), this.time);
    const uScorchPos = gl.getUniformLocation(this.progScorch, 'u_scorchPos');
    const uHeat = gl.getUniformLocation(this.progScorch, 'u_heat');
    const uTier = gl.getUniformLocation(this.progScorch, 'u_tier');
    const uSeed = gl.getUniformLocation(this.progScorch, 'u_seed');
    gl.bindVertexArray(this.quadVao);
    for (let s = 0; s < 32; s++) {
      const sb = sim.OFF_SCORCHES + s * 8;
      if (fbuf[sb + 0] < 0.5) continue;
      gl.uniform4f(uScorchPos, fbuf[sb + 1], fbuf[sb + 2], fbuf[sb + 3], fbuf[sb + 5]);
      gl.uniform1f(uHeat, fbuf[sb + 4]);
      gl.uniform1f(uTier, fbuf[sb + 6]);
      gl.uniform1f(uSeed, fbuf[sb + 7]);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }

    // 4. Subtle Pull Tethers + Directional Blood Surge Chevrons + Pulsing Magma Monolith Veins
    this.dynCount = 0;
    if (crucibleHeat > 0.06) {
      // Subtle molten vein pulse around circular & rectangular monoliths during high Crucible Heat!
      const veinAlpha = Math.min(0.45, crucibleHeat * 0.42) * (0.75 + 0.25 * Math.sin(this.time * 7.0));
      for (let o = 0; o < obsCount && o < 16; o++) {
        const ob = sim.OFF_OBSTACLES + o * 8;
        const kind = fbuf[ob + 0];
        if (kind < 0.5) continue;
        const ocx = fbuf[ob + 1], ocy = fbuf[ob + 2];
        const hx = fbuf[ob + 3], hy = fbuf[ob + 4];
        if (kind > 1.5) {
          this._pushRingArc(ocx, ocy, hx - 1.5, hx + 3.5, 0, Math.PI * 2, 22, 1.0, 0.42, 0.12, veinAlpha);
        } else {
          const c = fbuf[ob + 5], s = fbuf[ob + 6];
          const pts = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]];
          for (let k = 0; k < 4; k++) {
            const p0 = pts[k], p1 = pts[(k + 1) & 3];
            const x0 = ocx + p0[0] * c - p0[1] * s, y0 = ocy + p0[0] * s + p0[1] * c;
            const x1 = ocx + p1[0] * c - p1[1] * s, y1 = ocy + p1[0] * s + p1[1] * c;
            this._pushLine(x0, y0, x1, y1, 2.2, 1.0, 0.46, 0.14, veinAlpha);
          }
        }
      }
    }

    for (let p = 0; p < numPlayers; p++) {
      const pi = sim.OFF_PLAYER_I + p * 8;
      if (ibuf[pi + 2] <= 0) continue;
      const pf = sim.OFF_PLAYERS_F + p * 16;
      const cx = fbuf[pf + 0], cy = fbuf[pf + 1];
      const sx = fbuf[pf + 5], sy = fbuf[pf + 6];
      const surging = fbuf[pf + 3] > 0.5;
      const dx = cx - sx, dy = cy - sy;
      const dist = Math.hypot(dx, dy);
      if (dist > 26) {
        const col = FACTION_PALETTE[p].rgb;
        const alpha = surging ? 0.40 : 0.16;
        this._pushLine(sx, sy, cx, cy, surging ? 2.5 : 1.3, col[0], col[1], col[2], 0.02, alpha);

        // Animated directional Blood Surge flow chevrons racing toward cursor!
        if (surging && dist > 60) {
          const ux = dx / dist, uy = dy / dist;
          const px = -uy, py = ux;
          const numChev = Math.min(5, Math.floor(dist / 58));
          for (let k = 0; k < numChev; k++) {
            const t = ((this.time * 2.4 + k / numChev) % 1.0);
            const mx = sx + dx * t;
            const my = sy + dy * t;
            const ca = Math.sin(t * Math.PI) * 0.72;
            const tipX = mx + ux * 8, tipY = my + uy * 8;
            const lX = mx - ux * 5 + px * 7, lY = my - uy * 5 + py * 7;
            const rX = mx - ux * 5 - px * 7, rY = my - uy * 5 - py * 7;
            this._pushLine(lX, lY, tipX, tipY, 1.5, 1.0, 0.86, 0.42, ca);
            this._pushLine(rX, rY, tipX, tipY, 1.5, 1.0, 0.86, 0.42, ca);
          }
        }
      }
    }
    this._flush2D(true, shakePx);

    // 5. Instanced 2.5D Alchemical Sand Beads (1 instanced WebGL2 draw call!)
    if (aliveCount > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.progGrains);
      gl.uniform2f(gl.getUniformLocation(this.progGrains, 'u_res'), WORLD_W, WORLD_H);
      gl.uniform2f(gl.getUniformLocation(this.progGrains, 'u_shakePx'), shakePx[0], shakePx[1]);
      gl.bindVertexArray(this.grainVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, aliveCount);
    }

    // 6. Expanding Alchemical Shockwaves & Hotspot Vortex Rings (Additive, Capped Alpha)
    this.dynCount = 0;
    for (let s = 0; s < 16; s++) {
      const sb = sim.OFF_SHOCKWAVES + s * 8;
      if (fbuf[sb + 0] < 0.5) continue;
      const x = fbuf[sb + 1], y = fbuf[sb + 2];
      const r = fbuf[sb + 3], alpha = fbuf[sb + 5];
      const tier = fbuf[sb + 7];
      const col = tier >= 2.5 ? [1.0, 0.72, 0.20] : [1.0, 0.35, 0.18];
      const thick = 3.5 + tier * 1.4;
      this._pushRingArc(x, y, Math.max(1, r - thick), r, 0, Math.PI * 2, 32, col[0], col[1], col[2], alpha * 0.65);
    }

    // Subtle pulsing ground rings on active encirclement/anvil hotspots
    for (let h = 0; h < 2; h++) {
      const hb = sim.OFF_HOTSPOTS + h * 8;
      if (fbuf[hb + 0] < 0.5) continue;
      const hx = fbuf[hb + 1], hy = fbuf[hb + 2];
      const tier = fbuf[hb + 3], inten = fbuf[hb + 5];
      const pulse = 28 + Math.sin(this.time * 11.0 + h * 2.0) * 5.0;
      const col = tier >= 2.5 ? [1.0, 0.85, 0.30] : tier >= 1.5 ? [1.0, 0.45, 0.14] : [1.0, 0.65, 0.35];
      this._pushRingArc(hx, hy, pulse, pulse + 3.0, 0, Math.PI * 2, 24, col[0], col[1], col[2], 0.42 * inten);
    }
    this._flush2D(true, shakePx);

    // 7. Crisp Layered Molten Ember Sparks (Standard Alpha Blend — Zero White Blowout!)
    this.dynCount = 0;
    for (let s = 0; s < 256; s++) {
      const sp = sim.OFF_SPARKS + s * 8;
      if (fbuf[sp + 0] < 0.5) continue;
      const x = fbuf[sp + 1], y = fbuf[sp + 2];
      const vx = fbuf[sp + 3], vy = fbuf[sp + 4];
      const life = fbuf[sp + 5], maxL = Math.max(0.01, fbuf[sp + 6]);
      const cid = Math.round(fbuf[sp + 7]);
      const a = Math.min(1.0, life / maxL) * 0.85;
      const col = cid >= 4 ? [1.0, 0.78, 0.22] : FACTION_PALETTE[Math.min(3, Math.max(0, cid))].light;
      const tx = x - vx * 0.032;
      const ty = y - vy * 0.032;
      this._pushLine(tx, ty, x, y, 2.0, col[0], col[1], col[2], 0.0, a);
    }

    // 8. Alchemical Sigil Cursors + Live Radial Blood Surge Stamina Arcs
    for (let p = 0; p < numPlayers; p++) {
      const pi = sim.OFF_PLAYER_I + p * 8;
      if (ibuf[pi + 2] <= 0) continue;
      const pf = sim.OFF_PLAYERS_F + p * 16;
      const cx = fbuf[pf + 0], cy = fbuf[pf + 1];
      const energy = fbuf[pf + 2];
      const surging = fbuf[pf + 3] > 0.5;
      const overheat = fbuf[pf + 4] > 0.01;
      const col = FACTION_PALETTE[p].rgb;
      const hi = FACTION_PALETTE[p].light;

      // Dark backing halo for instant contrast over bright combat
      this._pushRingArc(cx, cy, 13.5, 19.5, 0, Math.PI * 2, 24, 0.04, 0.03, 0.05, 0.75);

      // Rotating inner alchemical diamond reticle
      const rot = this.time * (surging ? 4.8 : 1.4) + p;
      const rCore = surging ? 10.5 : 8.0;
      for (let k = 0; k < 4; k++) {
        const a0 = rot + k * (Math.PI * 0.5);
        const a1 = a0 + Math.PI * 0.5;
        this._pushLine(
          cx + Math.cos(a0) * rCore, cy + Math.sin(a0) * rCore,
          cx + Math.cos(a1) * rCore, cy + Math.sin(a1) * rCore,
          surging ? 1.8 : 1.2,
          surging ? 1.0 : hi[0], surging ? 0.90 : hi[1], surging ? 0.45 : hi[2],
          0.95
        );
      }

      // Live Radial Blood Surge Stamina Arc (12 o'clock clockwise)
      const arcCol = overheat
        ? [0.95, 0.16, 0.16]
        : surging
          ? [1.0, 0.92, 0.42]
          : col;
      const arcAlpha = overheat ? (0.45 + 0.4 * Math.sin(this.time * 18.0)) : 0.92;
      if (energy > 0.01) {
        const startA = -Math.PI * 0.5;
        const endA = startA + Math.PI * 2 * Math.min(1.0, energy);
        this._pushRingArc(cx, cy, 15.0, surging ? 20.5 : 18.5, startA, endA, 24, arcCol[0], arcCol[1], arcCol[2], arcAlpha);
      }

      // Blood Siphon glowing molten aura halo when player is siphoning encirclement kills!
      const sfb = sim.OFF_SIPHON_F + p * 4;
      const siphonGlow = fbuf[sfb + 3] || 0;
      if (siphonGlow > 0.05) {
        const sr = 22.0 + (1.0 - siphonGlow) * 10.0;
        this._pushRingArc(cx, cy, sr, sr + 3.0, 0, Math.PI * 2, 24, 1.0, 0.78, 0.24, siphonGlow * 0.75);
      }

      // Center precision pip
      this._pushRingArc(cx, cy, 0.0, 2.8, 0, Math.PI * 2, 10, 1.0, 0.96, 0.85, 0.95);
    }
    this._flush2D(false, shakePx);

    // 9. 64 Rising Ambient Volcanic Forge Embers (single gl.POINTS call!)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.useProgram(this.progEmbers);
    gl.uniform2f(gl.getUniformLocation(this.progEmbers, 'u_res'), WORLD_W, WORLD_H);
    gl.uniform1f(gl.getUniformLocation(this.progEmbers, 'u_time'), this.time);
    gl.uniform1f(gl.getUniformLocation(this.progEmbers, 'u_crucibleHeat'), crucibleHeat);
    gl.bindVertexArray(this.emberVao);
    gl.drawArrays(gl.POINTS, 0, 64);
  }
}
