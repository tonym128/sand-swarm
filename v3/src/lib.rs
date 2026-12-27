#![allow(static_mut_refs)]

const MAX_PARTICLES: usize = 4800;
const MAX_SPARKS: usize = 1024;
const MAX_RINGS: usize = 128;
const MAX_TRAILS: usize = 512;
const MAX_OBSTACLES: usize = 32;
const MAX_PLAYERS: usize = 4;

const HALF_W: f32 = 54.0;
const HALF_D: f32 = 36.0;
const GRID_W: usize = 54;
const GRID_H: usize = 36;
const GRID_CELLS: usize = GRID_W * GRID_H;
const CELL_SIZE: f32 = 2.0;

#[derive(Clone, Copy)]
struct Particle {
    x: f32,
    y: f32,
    z: f32,
    vx: f32,
    vz: f32,
    hp: f32,
    owner: u8,
    alive: u8,
    encircled: f32,
    wall_pile: f32,
    wall_nx: f32,
    wall_nz: f32,
}

impl Particle {
    const fn zero() -> Self {
        Self {
            x: 0.0,
            y: 0.0,
            z: 0.0,
            vx: 0.0,
            vz: 0.0,
            hp: 100.0,
            owner: 0,
            alive: 0,
            encircled: 0.0,
            wall_pile: 0.0,
            wall_nx: 0.0,
            wall_nz: 0.0,
        }
    }
}

#[derive(Clone, Copy)]
struct Spark {
    x: f32,
    y: f32,
    z: f32,
    vx: f32,
    vy: f32,
    vz: f32,
    life: f32,
    max_life: f32,
    owner: u8,
    is_encircle: u8,
    size: f32,
}

impl Spark {
    const fn zero() -> Self {
        Self {
            x: 0.0,
            y: 0.0,
            z: 0.0,
            vx: 0.0,
            vy: 0.0,
            vz: 0.0,
            life: 0.0,
            max_life: 1.0,
            owner: 0,
            is_encircle: 0,
            size: 0.4,
        }
    }
}

#[derive(Clone, Copy)]
struct Ring {
    x: f32,
    y: f32,
    z: f32,
    radius: f32,
    max_radius: f32,
    life: f32,
    max_life: f32,
    owner: u8,
}

impl Ring {
    const fn zero() -> Self {
        Self {
            x: 0.0,
            y: 0.0,
            z: 0.0,
            radius: 0.5,
            max_radius: 7.0,
            life: 0.0,
            max_life: 0.65,
            owner: 0,
        }
    }
}

#[derive(Clone, Copy)]
struct Trail {
    x: f32,
    z: f32,
    radius: f32,
    life: f32,
    max_life: f32,
    owner: u8,
    kind: u8, // 0 = sand wake, 1 = crush scorch
}

impl Trail {
    const fn zero() -> Self {
        Self {
            x: 0.0,
            z: 0.0,
            radius: 1.6,
            life: 0.0,
            max_life: 1.2,
            owner: 0,
            kind: 0,
        }
    }
}

#[derive(Clone, Copy)]
struct Obstacle {
    kind: u8, // 0 = box, 1 = cylinder
    x: f32,
    z: f32,
    hx: f32,
    hz: f32,
    height: f32,
    rot: f32,
    cos_r: f32,
    sin_r: f32,
    style: u8,
}

impl Obstacle {
    const fn zero() -> Self {
        Self {
            kind: 0,
            x: 0.0,
            z: 0.0,
            hx: 1.0,
            hz: 1.0,
            height: 6.0,
            rot: 0.0,
            cos_r: 1.0,
            sin_r: 0.0,
            style: 0,
        }
    }
}

#[derive(Clone, Copy)]
struct Player {
    active: u8,
    team: u8,
    is_ai: u8,
    alive: u8,
    cursor_x: f32,
    cursor_z: f32,
    surge_input: u8,
    surge_active: u8,
    surge_energy: f32,   // 0.0 .. 1.0
    surge_overheat: f32, // > 0.0 means cooling down after full drain
    ai_phase: f32,
    ai_timer: f32,
    ai_flank_dir: f32,
    ai_target: u8,
    sand_count: u32,
    initial_sand: u32,
    clash_kills: u32,
    encircle_kills: u32,
    wall_pin_kills: u32,
    max_dune_y: f32,
    encircled_now: u32,
    cx: f32,
    cz: f32,
    enc_cx: f32,
    enc_cz: f32,
    enc_cy: f32,
}

impl Player {
    const fn zero() -> Self {
        Self {
            active: 0,
            team: 0,
            is_ai: 0,
            alive: 0,
            cursor_x: 0.0,
            cursor_z: 0.0,
            surge_input: 0,
            surge_active: 0,
            surge_energy: 1.0,
            surge_overheat: 0.0,
            ai_phase: 0.0,
            ai_timer: 0.0,
            ai_flank_dir: 1.0,
            ai_target: 0,
            sand_count: 0,
            initial_sand: 0,
            clash_kills: 0,
            encircle_kills: 0,
            wall_pin_kills: 0,
            max_dune_y: 0.0,
            encircled_now: 0,
            cx: 0.0,
            cz: 0.0,
            enc_cx: 0.0,
            enc_cz: 0.0,
            enc_cy: 0.0,
        }
    }
}

static mut PARTICLES: [Particle; MAX_PARTICLES] = [Particle::zero(); MAX_PARTICLES];
static mut PARTICLE_COUNT: usize = 0;

static mut SPARKS: [Spark; MAX_SPARKS] = [Spark::zero(); MAX_SPARKS];
static mut SPARK_COUNT: usize = 0;

static mut RINGS: [Ring; MAX_RINGS] = [Ring::zero(); MAX_RINGS];
static mut RING_COUNT: usize = 0;

static mut TRAILS: [Trail; MAX_TRAILS] = [Trail::zero(); MAX_TRAILS];
static mut TRAIL_COUNT: usize = 0;

static mut OBSTACLES: [Obstacle; MAX_OBSTACLES] = [Obstacle::zero(); MAX_OBSTACLES];
static mut OBSTACLE_COUNT: usize = 0;

static mut PLAYERS: [Player; MAX_PLAYERS] = [Player::zero(); MAX_PLAYERS];

static mut GRID_HEAD: [i32; GRID_CELLS] = [-1; GRID_CELLS];
static mut GRID_NEXT: [i32; MAX_PARTICLES] = [-1; MAX_PARTICLES];

static mut PARTICLE_RENDER: [f32; MAX_PARTICLES * 8] = [0.0; MAX_PARTICLES * 8];
static mut PARTICLE_RENDER_COUNT: u32 = 0;

static mut SPARK_RENDER: [f32; MAX_SPARKS * 8] = [0.0; MAX_SPARKS * 8];
static mut SPARK_RENDER_COUNT: u32 = 0;

static mut RING_RENDER: [f32; MAX_RINGS * 8] = [0.0; MAX_RINGS * 8];
static mut RING_RENDER_COUNT: u32 = 0;

static mut TRAIL_RENDER: [f32; MAX_TRAILS * 8] = [0.0; MAX_TRAILS * 8];
static mut TRAIL_RENDER_COUNT: u32 = 0;

static mut OBSTACLE_RENDER: [f32; MAX_OBSTACLES * 8] = [0.0; MAX_OBSTACLES * 8];

// Stride 20 floats per player:
// 0..15: [active, team, is_ai, cursor_x, cursor_z, sand_count, initial_sand, clash_kills,
//         encircle_kills, max_dune_y, alive, encircled_now, wall_pin_kills, enc_cx, enc_cy, enc_cz]
// 16..19: [surge_active, surge_energy, surge_overheat, 0.0]
static mut PLAYER_INFO: [f32; MAX_PLAYERS * 20] = [0.0; MAX_PLAYERS * 20];

static mut MODE: u32 = 0;
static mut DIFFICULTY: u32 = 1;
static mut MATCH_STATE: u32 = 0;
static mut WINNER_ID: i32 = -1;
static mut WIN_REASON: u32 = 0;
static mut MATCH_TIME: f32 = 0.0;
static mut TIME_LIMIT: f32 = 180.0;
static mut RNG_STATE: u32 = 0x12345678;

static mut FRAME_CLASH_KILLS: u32 = 0;
static mut FRAME_ENCIRCLE_KILLS: u32 = 0;
static mut FRAME_WALL_PIN_KILLS: u32 = 0;
static mut FRAME_AVG_SPEED: f32 = 0.0;
static mut FRAME_SHAKE: f32 = 0.0;
static mut FRAME_ANY_SURGE: u32 = 0;

#[inline]
fn next_u32() -> u32 {
    unsafe {
        let mut x = RNG_STATE;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        RNG_STATE = x;
        x
    }
}

#[inline]
fn rand_f32() -> f32 {
    (next_u32() & 0x00FF_FFFF) as f32 / 16777216.0
}

#[inline]
fn rand_range(a: f32, b: f32) -> f32 {
    a + (b - a) * rand_f32()
}

#[inline]
fn clamp(v: f32, lo: f32, hi: f32) -> f32 {
    if v < lo {
        lo
    } else if v > hi {
        hi
    } else {
        v
    }
}

fn add_box(x: f32, z: f32, hx: f32, hz: f32, height: f32, rot: f32, style: u8) {
    unsafe {
        if OBSTACLE_COUNT >= MAX_OBSTACLES {
            return;
        }
        let c = rot.cos();
        let s = rot.sin();
        OBSTACLES[OBSTACLE_COUNT] = Obstacle {
            kind: 0,
            x,
            z,
            hx,
            hz,
            height,
            rot,
            cos_r: c,
            sin_r: s,
            style,
        };
        OBSTACLE_COUNT += 1;
    }
}

fn add_cyl(x: f32, z: f32, r: f32, height: f32, style: u8) {
    unsafe {
        if OBSTACLE_COUNT >= MAX_OBSTACLES {
            return;
        }
        OBSTACLES[OBSTACLE_COUNT] = Obstacle {
            kind: 1,
            x,
            z,
            hx: r,
            hz: r,
            height,
            rot: 0.0,
            cos_r: 1.0,
            sin_r: 0.0,
            style,
        };
        OBSTACLE_COUNT += 1;
    }
}

fn build_map(map_id: u32) {
    unsafe {
        OBSTACLE_COUNT = 0;
    }
    match map_id % 6 {
        0 => {
            add_box(-16.0, 0.0, 4.2, 12.0, 10.5, 0.0, 0);
            add_box(16.0, 0.0, 4.2, 12.0, 10.5, 0.0, 0);
            add_cyl(0.0, -16.5, 3.8, 8.0, 1);
            add_cyl(0.0, 16.5, 3.8, 8.0, 1);
            add_box(0.0, 0.0, 3.5, 3.5, 6.5, 0.785, 2);
        }
        1 => {
            add_box(-14.0, -10.5, 7.5, 2.6, 9.0, 0.0, 0);
            add_box(14.0, -10.5, 7.5, 2.6, 9.0, 0.0, 0);
            add_box(-14.0, 10.5, 7.5, 2.6, 9.0, 0.0, 0);
            add_box(14.0, 10.5, 7.5, 2.6, 9.0, 0.0, 0);
            add_box(-20.0, 0.0, 2.6, 5.0, 8.5, 0.0, 1);
            add_box(20.0, 0.0, 2.6, 5.0, 8.5, 0.0, 1);
            add_cyl(0.0, 0.0, 4.2, 11.5, 2);
        }
        2 => {
            add_cyl(-24.0, -14.0, 3.8, 9.5, 1);
            add_cyl(-24.0, 14.0, 3.8, 9.5, 1);
            add_cyl(24.0, -14.0, 3.8, 9.5, 1);
            add_cyl(24.0, 14.0, 3.8, 9.5, 1);
            add_cyl(-10.0, 0.0, 4.4, 11.0, 0);
            add_cyl(10.0, 0.0, 4.4, 11.0, 0);
            add_cyl(0.0, -16.0, 3.6, 8.5, 2);
            add_cyl(0.0, 16.0, 3.6, 8.5, 2);
        }
        3 => {
            add_box(-15.0, -10.0, 11.0, 2.6, 8.5, 0.36, 0);
            add_box(15.0, 10.0, 11.0, 2.6, 8.5, 0.36, 0);
            add_box(-15.0, 11.5, 8.5, 2.5, 7.5, -0.32, 1);
            add_box(15.0, -11.5, 8.5, 2.5, 7.5, -0.32, 1);
            add_cyl(0.0, 0.0, 4.0, 10.5, 2);
        }
        4 => {
            add_box(-26.0, 0.0, 3.0, 10.0, 8.0, 0.0, 0);
            add_box(26.0, 0.0, 3.0, 10.0, 8.0, 0.0, 0);
            add_box(0.0, -20.0, 12.0, 2.8, 8.0, 0.0, 0);
            add_box(0.0, 20.0, 12.0, 2.8, 8.0, 0.0, 0);
            add_cyl(-10.0, -8.0, 3.2, 10.0, 2);
            add_cyl(10.0, -8.0, 3.2, 10.0, 2);
            add_cyl(-10.0, 8.0, 3.2, 10.0, 2);
            add_cyl(10.0, 8.0, 3.2, 10.0, 2);
        }
        _ => {
            add_box(0.0, 0.0, 6.2, 6.2, 12.0, 0.785, 2);
            add_box(-22.0, -13.0, 8.5, 2.6, 8.5, -0.45, 1);
            add_box(22.0, -13.0, 8.5, 2.6, 8.5, 0.45, 1);
            add_box(-22.0, 13.0, 8.5, 2.6, 8.5, 0.45, 1);
            add_box(22.0, 13.0, 8.5, 2.6, 8.5, -0.45, 1);
            add_cyl(0.0, -22.0, 3.2, 7.5, 0);
            add_cyl(0.0, 22.0, 3.2, 7.5, 0);
        }
    }

    unsafe {
        for i in 0..OBSTACLE_COUNT {
            let o = OBSTACLES[i];
            let base = i * 8;
            OBSTACLE_RENDER[base] = o.kind as f32;
            OBSTACLE_RENDER[base + 1] = o.x;
            OBSTACLE_RENDER[base + 2] = o.z;
            OBSTACLE_RENDER[base + 3] = o.hx;
            OBSTACLE_RENDER[base + 4] = o.hz;
            OBSTACLE_RENDER[base + 5] = o.height;
            OBSTACLE_RENDER[base + 6] = o.rot;
            OBSTACLE_RENDER[base + 7] = o.style as f32;
        }
    }
}

fn spawn_spark(x: f32, y: f32, z: f32, owner: u8, is_encircle: u8) {
    unsafe {
        if SPARK_COUNT >= MAX_SPARKS {
            return;
        }
        let ang = rand_range(0.0, 6.283185);
        let spd = if is_encircle != 0 {
            rand_range(5.5, 15.5)
        } else {
            rand_range(2.5, 7.0)
        };
        let vy = if is_encircle != 0 {
            rand_range(12.0, 23.0)
        } else {
            rand_range(5.0, 10.5)
        };
        let max_life = if is_encircle != 0 {
            rand_range(0.42, 0.78)
        } else {
            rand_range(0.20, 0.38)
        };
        SPARKS[SPARK_COUNT] = Spark {
            x,
            y: y + 0.55,
            z,
            vx: ang.cos() * spd,
            vy,
            vz: ang.sin() * spd,
            life: max_life,
            max_life,
            owner,
            is_encircle,
            size: if is_encircle != 0 {
                rand_range(0.40, 0.76)
            } else {
                rand_range(0.26, 0.44)
            },
        };
        SPARK_COUNT += 1;
    }
}

fn spawn_ring(x: f32, y: f32, z: f32, owner: u8) {
    unsafe {
        if RING_COUNT >= MAX_RINGS {
            return;
        }
        RINGS[RING_COUNT] = Ring {
            x,
            y: y + 0.35,
            z,
            radius: 0.7,
            max_radius: rand_range(6.0, 9.8),
            life: 0.58,
            max_life: 0.58,
            owner,
        };
        RING_COUNT += 1;
    }
}

fn spawn_trail(x: f32, z: f32, owner: u8, kind: u8) {
    unsafe {
        let idx = if TRAIL_COUNT < MAX_TRAILS {
            let i = TRAIL_COUNT;
            TRAIL_COUNT += 1;
            i
        } else {
            (next_u32() as usize) % MAX_TRAILS
        };
        let max_life = if kind == 1 { 1.45 } else { 0.85 };
        TRAILS[idx] = Trail {
            x,
            z,
            radius: if kind == 1 { rand_range(2.2, 3.5) } else { rand_range(1.5, 2.3) },
            life: max_life,
            max_life,
            owner,
            kind,
        };
    }
}

fn resolve_obstacle_collision(p: &mut Particle) -> (bool, f32, f32) {
    let mut hit = false;
    let mut out_nx = 0.0_f32;
    let mut out_nz = 0.0_f32;
    let pad = 0.55;
    unsafe {
        for oi in 0..OBSTACLE_COUNT {
            let o = OBSTACLES[oi];
            if o.kind == 1 {
                let dx = p.x - o.x;
                let dz = p.z - o.z;
                let r = o.hx + pad;
                let d2 = dx * dx + dz * dz;
                if d2 < r * r {
                    let d = d2.sqrt();
                    let (nx, nz) = if d > 0.0001 {
                        (dx / d, dz / d)
                    } else {
                        (1.0, 0.0)
                    };
                    p.x = o.x + nx * r;
                    p.z = o.z + nz * r;
                    let vn = p.vx * nx + p.vz * nz;
                    if vn < 0.0 {
                        p.vx -= vn * nx * 1.12;
                        p.vz -= vn * nz * 1.12;
                    }
                    p.vx *= 0.95;
                    p.vz *= 0.95;
                    hit = true;
                    out_nx = nx;
                    out_nz = nz;
                }
            } else {
                let rx = p.x - o.x;
                let rz = p.z - o.z;
                let lx = rx * o.cos_r + rz * o.sin_r;
                let lz = -rx * o.sin_r + rz * o.cos_r;
                let ex = o.hx + pad;
                let ez = o.hz + pad;
                if lx > -ex && lx < ex && lz > -ez && lz < ez {
                    let pen_x = ex - lx.abs();
                    let pen_z = ez - lz.abs();
                    let (nlx, nlz, push_lx, push_lz) = if pen_x < pen_z {
                        let s = if lx >= 0.0 { 1.0 } else { -1.0 };
                        (s, 0.0, s * ex, lz)
                    } else {
                        let s = if lz >= 0.0 { 1.0 } else { -1.0 };
                        (0.0, s, lx, s * ez)
                    };
                    p.x = o.x + push_lx * o.cos_r - push_lz * o.sin_r;
                    p.z = o.z + push_lx * o.sin_r + push_lz * o.cos_r;

                    let nx = nlx * o.cos_r - nlz * o.sin_r;
                    let nz = nlx * o.sin_r + nlz * o.cos_r;
                    let vn = p.vx * nx + p.vz * nz;
                    if vn < 0.0 {
                        p.vx -= vn * nx * 1.12;
                        p.vz -= vn * nz * 1.12;
                    }
                    p.vx *= 0.95;
                    p.vz *= 0.95;
                    hit = true;
                    out_nx = nx;
                    out_nz = nz;
                }
            }
        }
    }
    (hit, out_nx, out_nz)
}

fn is_point_inside_obstacle(x: f32, z: f32, pad: f32) -> bool {
    unsafe {
        for oi in 0..OBSTACLE_COUNT {
            let o = OBSTACLES[oi];
            if o.kind == 1 {
                let dx = x - o.x;
                let dz = z - o.z;
                let r = o.hx + pad;
                if dx * dx + dz * dz < r * r {
                    return true;
                }
            } else {
                let rx = x - o.x;
                let rz = z - o.z;
                let lx = rx * o.cos_r + rz * o.sin_r;
                let lz = -rx * o.sin_r + rz * o.cos_r;
                if lx.abs() < o.hx + pad && lz.abs() < o.hz + pad {
                    return true;
                }
            }
        }
    }
    false
}

#[inline]
fn octant_from_vec(dx: f32, dz: f32) -> u8 {
    let ax = dx.abs();
    let az = dz.abs();
    if ax > az * 2.4142 {
        if dx >= 0.0 { 0 } else { 4 }
    } else if az > ax * 2.4142 {
        if dz >= 0.0 { 2 } else { 6 }
    } else if dx >= 0.0 {
        if dz >= 0.0 { 1 } else { 7 }
    } else if dz >= 0.0 {
        3
    } else {
        5
    }
}

fn update_surge_states(dt: f32) {
    unsafe {
        FRAME_ANY_SURGE = 0;
        for pi in 0..MAX_PLAYERS {
            if PLAYERS[pi].active == 0 || PLAYERS[pi].alive == 0 {
                PLAYERS[pi].surge_active = 0;
                continue;
            }
            if PLAYERS[pi].surge_overheat > 0.0 {
                PLAYERS[pi].surge_overheat = (PLAYERS[pi].surge_overheat - dt).max(0.0);
                PLAYERS[pi].surge_active = 0;
                PLAYERS[pi].surge_energy = (PLAYERS[pi].surge_energy + dt * 0.25).min(1.0);
            } else if PLAYERS[pi].surge_input != 0 && PLAYERS[pi].surge_energy > 0.02 {
                PLAYERS[pi].surge_active = 1;
                PLAYERS[pi].surge_energy = (PLAYERS[pi].surge_energy - dt * 0.45).max(0.0);
                FRAME_ANY_SURGE += 1;
                if PLAYERS[pi].surge_energy <= 0.01 {
                    PLAYERS[pi].surge_overheat = 2.0; // 2s overheat penalty if fully drained!
                    PLAYERS[pi].surge_active = 0;
                }
            } else {
                PLAYERS[pi].surge_active = 0;
                PLAYERS[pi].surge_energy = (PLAYERS[pi].surge_energy + dt * 0.34).min(1.0);
            }
        }
    }
}

fn update_ai(dt: f32) {
    unsafe {
        let speed = match DIFFICULTY {
            0 => 22.0,
            1 => 35.0,
            _ => 50.0,
        };
        let flank_aggr = match DIFFICULTY {
            0 => 0.45,
            1 => 0.90,
            _ => 1.30,
        };

        for pi in 0..MAX_PLAYERS {
            let p = PLAYERS[pi];
            if p.active == 0 || p.alive == 0 || p.is_ai == 0 {
                continue;
            }

            let mut best_target: i32 = -1;
            let mut best_score = 1e9_f32;
            for ej in 0..MAX_PLAYERS {
                let e = PLAYERS[ej];
                if e.active == 0 || e.alive == 0 || e.team == p.team {
                    continue;
                }
                let dx = e.cx - p.cx;
                let dz = e.cz - p.cz;
                let dist = (dx * dx + dz * dz).sqrt();
                let score = dist + (e.sand_count as f32) * 0.015;
                if score < best_score {
                    best_score = score;
                    best_target = ej as i32;
                }
            }
            if best_target < 0 {
                PLAYERS[pi].surge_input = 0;
                continue;
            }
            let e = PLAYERS[best_target as usize];

            let mut phase = p.ai_phase + dt * (0.65 + 0.25 * flank_aggr);
            let mut timer = p.ai_timer - dt;
            let mut flank_dir = p.ai_flank_dir;
            if timer <= 0.0 {
                timer = rand_range(2.2, 4.5);
                if rand_f32() < 0.45 {
                    flank_dir = -flank_dir;
                }
            }

            let dx = e.cx - p.cx;
            let dz = e.cz - p.cz;
            let dist = (dx * dx + dz * dz).sqrt().max(0.01);
            let dir_x = dx / dist;
            let dir_z = dz / dist;
            let perp_x = -dir_z * flank_dir;
            let perp_z = dir_x * flank_dir;

            let mut ally_offset_x = 0.0;
            let mut ally_offset_z = 0.0;
            if MODE == 3 {
                for aj in 0..MAX_PLAYERS {
                    if aj != pi && PLAYERS[aj].active != 0 && PLAYERS[aj].team == p.team && PLAYERS[aj].alive != 0 {
                        let adx = e.cx - PLAYERS[aj].cx;
                        let adz = e.cz - PLAYERS[aj].cz;
                        let ad = (adx * adx + adz * adz).sqrt().max(1.0);
                        ally_offset_x = (adx / ad) * 10.5;
                        ally_offset_z = (adz / ad) * 10.5;
                    }
                }
            }

            let cycle = phase.sin();
            let mut goal_x;
            let mut goal_z;
            let mut want_surge = false;

            if dist > 22.0 {
                let swing = 14.0 * flank_aggr * cycle;
                goal_x = e.cx + perp_x * swing + ally_offset_x;
                goal_z = e.cz + perp_z * swing + ally_offset_z;
            } else {
                let orbit_r = if cycle > 0.22 {
                    if DIFFICULTY >= 1 && p.surge_energy > 0.45 {
                        want_surge = true; // Tactical/Ruthless AI surges when snapping an encirclement shut!
                    }
                    3.8
                } else {
                    11.5 * flank_aggr
                };
                let ang = phase * 1.45 * flank_dir;
                goal_x = e.cx + ang.cos() * orbit_r + ally_offset_x * 0.5;
                goal_z = e.cz + ang.sin() * orbit_r + ally_offset_z * 0.5;
            }

            let cdx = p.cursor_x - p.cx;
            let cdz = p.cursor_z - p.cz;
            if cdx * cdx + cdz * cdz > 28.0 * 28.0 {
                goal_x = p.cx + perp_x * 18.0 + dir_x * 6.0;
                goal_z = p.cz + perp_z * 18.0 + dir_z * 6.0;
                phase += dt * 0.8;
            }

            goal_x = clamp(goal_x, -HALF_W + 4.0, HALF_W - 4.0);
            goal_z = clamp(goal_z, -HALF_D + 4.0, HALF_D - 4.0);

            let mx = goal_x - p.cursor_x;
            let mz = goal_z - p.cursor_z;
            let md = (mx * mx + mz * mz).sqrt();
            let step_dist = speed * dt;
            if md > step_dist {
                PLAYERS[pi].cursor_x += (mx / md) * step_dist;
                PLAYERS[pi].cursor_z += (mz / md) * step_dist;
            } else {
                PLAYERS[pi].cursor_x = goal_x;
                PLAYERS[pi].cursor_z = goal_z;
            }
            PLAYERS[pi].surge_input = if want_surge { 1 } else { 0 };
            PLAYERS[pi].ai_phase = phase;
            PLAYERS[pi].ai_timer = timer;
            PLAYERS[pi].ai_flank_dir = flank_dir;
            PLAYERS[pi].ai_target = best_target as u8;
        }
    }
}

#[no_mangle]
pub extern "C" fn init_match(
    mode: u32,
    map_id: u32,
    difficulty: u32,
    human_mask: u32,
    time_limit_sec: f32,
    seed: u32,
) {
    unsafe {
        RNG_STATE = if seed == 0 { 0x9E3779B9 } else { seed };
        MODE = mode;
        DIFFICULTY = difficulty;
        MATCH_STATE = 0;
        WINNER_ID = -1;
        WIN_REASON = 0;
        MATCH_TIME = 0.0;
        TIME_LIMIT = time_limit_sec;
        PARTICLE_COUNT = 0;
        SPARK_COUNT = 0;
        RING_COUNT = 0;
        TRAIL_COUNT = 0;
        FRAME_CLASH_KILLS = 0;
        FRAME_ENCIRCLE_KILLS = 0;
        FRAME_WALL_PIN_KILLS = 0;
        FRAME_AVG_SPEED = 0.0;
        FRAME_SHAKE = 0.0;
        FRAME_ANY_SURGE = 0;

        build_map(map_id);

        let num_players: usize = match mode {
            0 => 2,
            1 => 3,
            2 => 4,
            _ => 4,
        };

        let sand_per_player: usize = match num_players {
            2 => 1500,
            3 => 1250,
            _ => 1100,
        };

        let spawns: [(f32, f32); 4] = match num_players {
            2 => [(-38.0, 0.0), (38.0, 0.0), (0.0, 0.0), (0.0, 0.0)],
            3 => [(-38.0, 14.0), (38.0, 14.0), (0.0, -24.0), (0.0, 0.0)],
            _ => [(-38.0, -20.0), (38.0, 20.0), (-38.0, 20.0), (38.0, -20.0)],
        };

        let teams: [u8; 4] = if mode == 3 {
            [0, 1, 0, 1]
        } else {
            [0, 1, 2, 3]
        };

        for pi in 0..MAX_PLAYERS {
            PLAYERS[pi] = Player::zero();
            if pi < num_players {
                let (sx, sz) = spawns[pi];
                let is_human = (human_mask & (1 << pi)) != 0;
                PLAYERS[pi].active = 1;
                PLAYERS[pi].alive = 1;
                PLAYERS[pi].team = teams[pi];
                PLAYERS[pi].is_ai = if is_human { 0 } else { 1 };
                PLAYERS[pi].cursor_x = sx;
                PLAYERS[pi].cursor_z = sz;
                PLAYERS[pi].cx = sx;
                PLAYERS[pi].cz = sz;
                PLAYERS[pi].sand_count = sand_per_player as u32;
                PLAYERS[pi].initial_sand = sand_per_player as u32;
                PLAYERS[pi].surge_energy = 1.0;
                PLAYERS[pi].ai_phase = rand_range(0.0, 6.283);
                PLAYERS[pi].ai_timer = rand_range(1.5, 3.5);
                PLAYERS[pi].ai_flank_dir = if (pi & 1) == 0 { 1.0 } else { -1.0 };

                for _ in 0..sand_per_player {
                    if PARTICLE_COUNT >= MAX_PARTICLES {
                        break;
                    }
                    let mut px = sx;
                    let mut pz = sz;
                    for _attempt in 0..8 {
                        let r = rand_f32().sqrt() * 8.5;
                        let a = rand_range(0.0, 6.283185);
                        let tx = clamp(sx + a.cos() * r, -HALF_W + 2.0, HALF_W - 2.0);
                        let tz = clamp(sz + a.sin() * r, -HALF_D + 2.0, HALF_D - 2.0);
                        if !is_point_inside_obstacle(tx, tz, 1.0) {
                            px = tx;
                            pz = tz;
                            break;
                        }
                    }
                    PARTICLES[PARTICLE_COUNT] = Particle {
                        x: px,
                        y: rand_range(0.2, 1.4),
                        z: pz,
                        vx: 0.0,
                        vz: 0.0,
                        hp: rand_range(90.0, 110.0),
                        owner: pi as u8,
                        alive: 1,
                        encircled: 0.0,
                        wall_pile: 0.0,
                        wall_nx: 0.0,
                        wall_nz: 0.0,
                    };
                    PARTICLE_COUNT += 1;
                }
            }
        }
        sync_render_buffers();
    }
}

#[no_mangle]
pub extern "C" fn set_cursor(player: u32, x: f32, z: f32) {
    let pi = player as usize;
    if pi >= MAX_PLAYERS {
        return;
    }
    unsafe {
        if PLAYERS[pi].active != 0 && PLAYERS[pi].is_ai == 0 {
            PLAYERS[pi].cursor_x = clamp(x, -HALF_W + 1.5, HALF_W - 1.5);
            PLAYERS[pi].cursor_z = clamp(z, -HALF_D + 1.5, HALF_D - 1.5);
        }
    }
}

#[no_mangle]
pub extern "C" fn set_surge(player: u32, active: u32) {
    let pi = player as usize;
    if pi >= MAX_PLAYERS {
        return;
    }
    unsafe {
        if PLAYERS[pi].active != 0 && PLAYERS[pi].is_ai == 0 {
            PLAYERS[pi].surge_input = if active != 0 { 1 } else { 0 };
        }
    }
}

#[no_mangle]
pub extern "C" fn move_cursor_delta(player: u32, dx: f32, dz: f32) {
    let pi = player as usize;
    if pi >= MAX_PLAYERS {
        return;
    }
    unsafe {
        if PLAYERS[pi].active != 0 && PLAYERS[pi].is_ai == 0 {
            PLAYERS[pi].cursor_x = clamp(PLAYERS[pi].cursor_x + dx, -HALF_W + 1.5, HALF_W - 1.5);
            PLAYERS[pi].cursor_z = clamp(PLAYERS[pi].cursor_z + dz, -HALF_D + 1.5, HALF_D - 1.5);
        }
    }
}

fn sync_render_buffers() {
    unsafe {
        let mut out_idx: usize = 0;
        for i in 0..PARTICLE_COUNT {
            let p = PARTICLES[i];
            if p.alive == 0 {
                continue;
            }
            let base = out_idx * 8;
            let spd = (p.vx * p.vx + p.vz * p.vz).sqrt();
            PARTICLE_RENDER[base] = p.x;
            PARTICLE_RENDER[base + 1] = p.y;
            PARTICLE_RENDER[base + 2] = p.z;
            PARTICLE_RENDER[base + 3] = p.owner as f32;
            PARTICLE_RENDER[base + 4] = clamp(p.hp * 0.01, 0.0, 1.0);
            PARTICLE_RENDER[base + 5] = p.encircled;
            PARTICLE_RENDER[base + 6] = clamp(spd / 30.0, 0.0, 1.0);
            PARTICLE_RENDER[base + 7] = 0.52 + (p.y * 0.032).min(0.20);
            out_idx += 1;
        }
        PARTICLE_RENDER_COUNT = out_idx as u32;

        for i in 0..SPARK_COUNT {
            let s = SPARKS[i];
            let base = i * 8;
            SPARK_RENDER[base] = s.x;
            SPARK_RENDER[base + 1] = s.y;
            SPARK_RENDER[base + 2] = s.z;
            SPARK_RENDER[base + 3] = s.size;
            SPARK_RENDER[base + 4] = s.owner as f32;
            SPARK_RENDER[base + 5] = clamp(s.life / s.max_life, 0.0, 1.0);
            SPARK_RENDER[base + 6] = s.is_encircle as f32;
            SPARK_RENDER[base + 7] = 0.0;
        }
        SPARK_RENDER_COUNT = SPARK_COUNT as u32;

        for i in 0..RING_COUNT {
            let r = RINGS[i];
            let base = i * 8;
            RING_RENDER[base] = r.x;
            RING_RENDER[base + 1] = r.y;
            RING_RENDER[base + 2] = r.z;
            RING_RENDER[base + 3] = r.radius;
            RING_RENDER[base + 4] = r.owner as f32;
            RING_RENDER[base + 5] = clamp(r.life / r.max_life, 0.0, 1.0);
            RING_RENDER[base + 6] = 0.0;
            RING_RENDER[base + 7] = 0.0;
        }
        RING_RENDER_COUNT = RING_COUNT as u32;

        for i in 0..TRAIL_COUNT {
            let t = TRAILS[i];
            let base = i * 8;
            TRAIL_RENDER[base] = t.x;
            TRAIL_RENDER[base + 1] = t.z;
            TRAIL_RENDER[base + 2] = t.radius;
            TRAIL_RENDER[base + 3] = t.owner as f32;
            TRAIL_RENDER[base + 4] = clamp(t.life / t.max_life, 0.0, 1.0);
            TRAIL_RENDER[base + 5] = t.kind as f32;
            TRAIL_RENDER[base + 6] = 0.0;
            TRAIL_RENDER[base + 7] = 0.0;
        }
        TRAIL_RENDER_COUNT = TRAIL_COUNT as u32;

        for pi in 0..MAX_PLAYERS {
            let p = PLAYERS[pi];
            let base = pi * 20;
            PLAYER_INFO[base] = p.active as f32;
            PLAYER_INFO[base + 1] = p.team as f32;
            PLAYER_INFO[base + 2] = p.is_ai as f32;
            PLAYER_INFO[base + 3] = p.cursor_x;
            PLAYER_INFO[base + 4] = p.cursor_z;
            PLAYER_INFO[base + 5] = p.sand_count as f32;
            PLAYER_INFO[base + 6] = p.initial_sand as f32;
            PLAYER_INFO[base + 7] = p.clash_kills as f32;
            PLAYER_INFO[base + 8] = p.encircle_kills as f32;
            PLAYER_INFO[base + 9] = p.max_dune_y;
            PLAYER_INFO[base + 10] = p.alive as f32;
            PLAYER_INFO[base + 11] = p.encircled_now as f32;
            PLAYER_INFO[base + 12] = p.wall_pin_kills as f32;
            PLAYER_INFO[base + 13] = p.enc_cx;
            PLAYER_INFO[base + 14] = p.enc_cy;
            PLAYER_INFO[base + 15] = p.enc_cz;
            PLAYER_INFO[base + 16] = p.surge_active as f32;
            PLAYER_INFO[base + 17] = p.surge_energy;
            PLAYER_INFO[base + 18] = p.surge_overheat;
            PLAYER_INFO[base + 19] = 0.0;
        }
    }
}

#[no_mangle]
pub extern "C" fn step(dt_in: f32) {
    let dt = clamp(dt_in, 0.001, 0.033);
    unsafe {
        FRAME_CLASH_KILLS = 0;
        FRAME_ENCIRCLE_KILLS = 0;
        FRAME_WALL_PIN_KILLS = 0;
        FRAME_SHAKE *= 0.85;

        // Update Sparks
        let mut si = 0;
        while si < SPARK_COUNT {
            let mut s = SPARKS[si];
            s.life -= dt;
            if s.life <= 0.0 {
                SPARK_COUNT -= 1;
                SPARKS[si] = SPARKS[SPARK_COUNT];
                continue;
            }
            s.vy -= 38.0 * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.z += s.vz * dt;
            if s.y < 0.25 {
                s.y = 0.25;
                s.vy = -s.vy * 0.42;
                s.vx *= 0.72;
                s.vz *= 0.72;
            }
            SPARKS[si] = s;
            si += 1;
        }

        // Update Rings
        let mut ri = 0;
        while ri < RING_COUNT {
            let mut r = RINGS[ri];
            r.life -= dt;
            if r.life <= 0.0 {
                RING_COUNT -= 1;
                RINGS[ri] = RINGS[RING_COUNT];
                continue;
            }
            let t = 1.0 - (r.life / r.max_life);
            r.radius = 0.7 + (r.max_radius - 0.7) * (1.0 - (1.0 - t) * (1.0 - t));
            RINGS[ri] = r;
            ri += 1;
        }

        // Update Trails
        let mut ti = 0;
        while ti < TRAIL_COUNT {
            let mut tr = TRAILS[ti];
            tr.life -= dt;
            if tr.life <= 0.0 {
                TRAIL_COUNT -= 1;
                TRAILS[ti] = TRAILS[TRAIL_COUNT];
                continue;
            }
            TRAILS[ti] = tr;
            ti += 1;
        }

        if MATCH_STATE != 0 {
            sync_render_buffers();
            return;
        }

        MATCH_TIME += dt;
        update_ai(dt);
        update_surge_states(dt);

        // 1. Rebuild spatial hash grid
        for c in 0..GRID_CELLS {
            GRID_HEAD[c] = -1;
        }
        for i in 0..PARTICLE_COUNT {
            let p = PARTICLES[i];
            if p.alive == 0 {
                continue;
            }
            let gx = clamp(((p.x + HALF_W) / CELL_SIZE) as i32 as f32, 0.0, (GRID_W - 1) as f32) as usize;
            let gz = clamp(((p.z + HALF_D) / CELL_SIZE) as i32 as f32, 0.0, (GRID_H - 1) as f32) as usize;
            let cell = gz * GRID_W + gx;
            GRID_NEXT[i] = GRID_HEAD[cell];
            GRID_HEAD[cell] = i as i32;
        }

        let mut sum_x = [0.0_f32; MAX_PLAYERS];
        let mut sum_z = [0.0_f32; MAX_PLAYERS];
        let mut cnt = [0_u32; MAX_PLAYERS];
        let mut enc_now = [0_u32; MAX_PLAYERS];
        let mut enc_sx = [0.0_f32; MAX_PLAYERS];
        let mut enc_sy = [0.0_f32; MAX_PLAYERS];
        let mut enc_sz = [0.0_f32; MAX_PLAYERS];
        let mut total_speed = 0.0_f32;
        let mut total_alive = 0_u32;

        // 2. Particle simulation: STRICTLY DIRECT CURSOR PULL (+ optional Sandstorm Surge multiplier, ZERO pathfinding!)
        let r_sep: f32 = 1.62;
        let r_sep2: f32 = r_sep * r_sep;
        let r_combat: f32 = 2.68;
        let r_combat2: f32 = r_combat * r_combat;

        for i in 0..PARTICLE_COUNT {
            let mut p = PARTICLES[i];
            if p.alive == 0 {
                continue;
            }
            let owner = p.owner as usize;
            let my_team = PLAYERS[owner].team;
            let surging = PLAYERS[owner].surge_active != 0;

            let cdx = PLAYERS[owner].cursor_x - p.x;
            let cdz = PLAYERS[owner].cursor_z - p.z;
            let cdist = (cdx * cdx + cdz * cdz).sqrt();
            if cdist > 0.25 {
                let base_pull = if surging { 70.0 } else { 46.0 };
                let pull = if cdist < 3.5 {
                    base_pull * (cdist / 3.5)
                } else {
                    base_pull
                };
                p.vx += (cdx / cdist) * pull * dt;
                p.vz += (cdz / cdist) * pull * dt;
            }

            let gx = clamp(((p.x + HALF_W) / CELL_SIZE) as i32 as f32, 0.0, (GRID_W - 1) as f32) as i32;
            let gz = clamp(((p.z + HALF_D) / CELL_SIZE) as i32 as f32, 0.0, (GRID_H - 1) as f32) as i32;

            let mut sep_x = 0.0_f32;
            let mut sep_z = 0.0_f32;
            let mut density = 0.0_f32;
            let mut enemy_octants: u8 = 0;
            let mut enemy_count: u32 = 0;
            let mut friendly_count: u32 = 0;
            let mut wall_push_enemies: u32 = 0;
            let mut attacker: u8 = p.owner;

            let has_wall_norm = p.wall_pile > 0.25 && (p.wall_nx * p.wall_nx + p.wall_nz * p.wall_nz) > 0.2;

            for dz_c in -1..=1 {
                let nz = gz + dz_c;
                if nz < 0 || nz >= GRID_H as i32 {
                    continue;
                }
                let row = (nz as usize) * GRID_W;
                for dx_c in -1..=1 {
                    let nx = gx + dx_c;
                    if nx < 0 || nx >= GRID_W as i32 {
                        continue;
                    }
                    let mut j_idx = GRID_HEAD[row + nx as usize];
                    let mut checks = 0;
                    while j_idx >= 0 && checks < 22 {
                        let j = j_idx as usize;
                        j_idx = GRID_NEXT[j];
                        if j == i {
                            continue;
                        }
                        checks += 1;
                        let q = PARTICLES[j];
                        if q.alive == 0 {
                            continue;
                        }
                        let dx = p.x - q.x;
                        let dz = p.z - q.z;
                        let d2 = dx * dx + dz * dz;
                        if d2 < r_combat2 {
                            let q_team = PLAYERS[q.owner as usize].team;
                            if d2 < r_sep2 {
                                let d = d2.sqrt().max(0.05);
                                let push = 1.0 - d / r_sep;
                                let strength = if q_team == my_team { 30.0 } else { 18.0 };
                                sep_x += (dx / d) * push * strength;
                                sep_z += (dz / d) * push * strength;
                                density += push * 1.15;
                            } else {
                                density += 0.22;
                            }
                            if q_team != my_team {
                                let to_ex = -dx;
                                let to_ez = -dz;
                                let oct = octant_from_vec(to_ex, to_ez);
                                enemy_octants |= 1 << oct;
                                enemy_count += 1;
                                attacker = q.owner;
                                // Directional wall-pin check: enemy must be on the OUTSIDE pushing victim INTO the monolith normal!
                                if has_wall_norm {
                                    let d = d2.sqrt().max(0.05);
                                    let dot_wall = (to_ex / d) * p.wall_nx + (to_ez / d) * p.wall_nz;
                                    if dot_wall > 0.28 {
                                        wall_push_enemies += 1;
                                    }
                                }
                            } else {
                                friendly_count += 1;
                            }
                        }
                    }
                }
            }

            p.vx += sep_x * dt;
            p.vz += sep_z * dt;

            let drag = 1.0 - 2.65 * dt;
            p.vx *= drag;
            p.vz *= drag;
            let max_spd = if surging { 40.0 } else { 32.0 };
            let spd2 = p.vx * p.vx + p.vz * p.vz;
            if spd2 > max_spd * max_spd {
                let s = max_spd / spd2.sqrt();
                p.vx *= s;
                p.vz *= s;
            }

            p.x += p.vx * dt;
            p.z += p.vz * dt;

            let mut wall_hit = false;
            let mut wnx = 0.0_f32;
            let mut wnz = 0.0_f32;

            if p.x < -HALF_W + 0.8 {
                p.x = -HALF_W + 0.8;
                if p.vx < 0.0 { p.vx = -p.vx * 0.2; }
                wall_hit = true; wnx = 1.0; wnz = 0.0;
            } else if p.x > HALF_W - 0.8 {
                p.x = HALF_W - 0.8;
                if p.vx > 0.0 { p.vx = -p.vx * 0.2; }
                wall_hit = true; wnx = -1.0; wnz = 0.0;
            }
            if p.z < -HALF_D + 0.8 {
                p.z = -HALF_D + 0.8;
                if p.vz < 0.0 { p.vz = -p.vz * 0.2; }
                wall_hit = true; wnx = 0.0; wnz = 1.0;
            } else if p.z > HALF_D - 0.8 {
                p.z = HALF_D - 0.8;
                if p.vz > 0.0 { p.vz = -p.vz * 0.2; }
                wall_hit = true; wnx = 0.0; wnz = -1.0;
            }

            let (obs_hit, onx, onz) = resolve_obstacle_collision(&mut p);
            if obs_hit {
                wall_hit = true;
                wnx = onx;
                wnz = onz;
            }

            if wall_hit {
                p.wall_pile = (p.wall_pile + dt * 5.0).min(1.8);
                p.wall_nx = wnx;
                p.wall_nz = wnz;
            } else {
                p.wall_pile = (p.wall_pile - dt * 2.6).max(0.0);
            }

            // 3D Sand Mounding Height
            let target_y = clamp((density - 0.85).max(0.0) * 0.44 + p.wall_pile * 0.92, 0.24, 6.4);
            p.y += (target_y - p.y) * clamp(9.0 * dt, 0.0, 1.0);
            if p.y > PLAYERS[owner].max_dune_y {
                PLAYERS[owner].max_dune_y = p.y;
            }

            // Luminous floor sand trails (more frequent during Sandstorm Surge!)
            let trail_mask = if surging { 127 } else { 255 };
            if spd2 > 130.0 && (next_u32() & trail_mask) == 0 {
                spawn_trail(p.x, p.z, p.owner, 0);
            }

            // Round 3 Rebalanced Combat, Outer-Ring Dominance & Directional Monolith Wall-Pin!
            if enemy_count > 0 {
                let mut blocked_octants = enemy_octants;
                let mut is_wall_pinned = false;

                // True directional wall-pin: victim is pressed against wall AND >= 2 enemies push directly INTO wall normal!
                if has_wall_norm && wall_push_enemies >= 2 {
                    let wall_dir_oct = octant_from_vec(-p.wall_nx, -p.wall_nz);
                    let w_mask: u8 = (1 << wall_dir_oct)
                        | (1 << ((wall_dir_oct + 1) & 7))
                        | (1 << ((wall_dir_oct + 7) & 7));
                    blocked_octants |= w_mask;
                    is_wall_pinned = true;
                }

                let oct_count = blocked_octants.count_ones();
                let enemy_oct_count = enemy_octants.count_ones();
                let has_opposite = (blocked_octants & blocked_octants.rotate_left(4)) != 0;
                // Strict outer-ring dominance (> 1.25x enemy ratio) stops mutual central-monolith meltdowns!
                let outnumbered = enemy_count * 4 > friendly_count * 5 || enemy_oct_count >= 5;

                let (dps, enc_lvl) = if is_wall_pinned && outnumbered && oct_count >= 5 && enemy_count >= 3 {
                    // DIRECTIONAL MONOLITH ANVIL CRUSH (~6.2x base, readable ~0.65s melt!)
                    (102.0 + (enemy_count.min(10) as f32) * 9.5, 1.0_f32)
                } else if outnumbered && (enemy_oct_count >= 4 || (has_opposite && enemy_count >= 4)) {
                    // FULL ENCIRCLEMENT CRUSH (~5.5x base, readable ~0.8s melt!)
                    (88.0 + (enemy_count.min(10) as f32) * 8.5, 1.0_f32)
                } else if outnumbered && (oct_count >= 3 && enemy_count >= 3) {
                    // FLANK / PINCH (~2.8x base)
                    (46.0 + (enemy_count.min(8) as f32) * 5.0, 0.60_f32)
                } else {
                    // DIRECT HEAD-ON CLASH (steady, tactical ~4.5s TTK so flanking shines!)
                    (16.0 + (enemy_count.min(5) as f32) * 2.2, 0.0_f32)
                };

                p.hp -= dps * dt;
                p.encircled = p.encircled * 0.72 + enc_lvl * 0.28;
                if enc_lvl >= 0.5 {
                    enc_now[owner] += 1;
                    enc_sx[owner] += p.x;
                    enc_sy[owner] += p.y;
                    enc_sz[owner] += p.z;
                    p.y += 1.5 * dt;
                }

                if p.hp <= 0.0 {
                    p.alive = 0;
                    let att = attacker as usize;
                    if enc_lvl >= 0.5 {
                        PLAYERS[att].encircle_kills += 1;
                        FRAME_ENCIRCLE_KILLS += 1;
                        if is_wall_pinned {
                            PLAYERS[att].wall_pin_kills += 1;
                            FRAME_WALL_PIN_KILLS += 1;
                        }
                        FRAME_SHAKE = (FRAME_SHAKE + 0.055).min(0.85);
                        if (next_u32() & 1) == 0 {
                            spawn_spark(p.x, p.y, p.z, p.owner, 1);
                        } else {
                            spawn_spark(p.x, p.y, p.z, attacker, 1);
                        }
                        if (next_u32() & 3) == 0 {
                            spawn_ring(p.x, p.y, p.z, attacker);
                            spawn_trail(p.x, p.z, attacker, 1);
                        }
                    } else {
                        PLAYERS[att].clash_kills += 1;
                        FRAME_CLASH_KILLS += 1;
                        if (next_u32() & 3) == 0 {
                            spawn_spark(p.x, p.y, p.z, p.owner, 0);
                        }
                    }
                }
            } else {
                p.encircled *= 0.85;
                if p.hp < 100.0 {
                    p.hp = (p.hp + 4.0 * dt).min(100.0);
                }
            }

            if p.alive != 0 {
                sum_x[owner] += p.x;
                sum_z[owner] += p.z;
                cnt[owner] += 1;
                total_speed += spd2.sqrt();
                total_alive += 1;
            }
            PARTICLES[i] = p;
        }

        FRAME_AVG_SPEED = if total_alive > 0 {
            total_speed / (total_alive as f32)
        } else {
            0.0
        };

        for pi in 0..MAX_PLAYERS {
            if PLAYERS[pi].active == 0 {
                continue;
            }
            PLAYERS[pi].sand_count = cnt[pi];
            PLAYERS[pi].encircled_now = enc_now[pi];
            if enc_now[pi] > 0 {
                let n = enc_now[pi] as f32;
                PLAYERS[pi].enc_cx = enc_sx[pi] / n;
                PLAYERS[pi].enc_cy = enc_sy[pi] / n;
                PLAYERS[pi].enc_cz = enc_sz[pi] / n;
            }
            if cnt[pi] > 0 {
                PLAYERS[pi].cx = sum_x[pi] / (cnt[pi] as f32);
                PLAYERS[pi].cz = sum_z[pi] / (cnt[pi] as f32);
                PLAYERS[pi].alive = 1;
            } else {
                PLAYERS[pi].alive = 0;
            }
        }

        check_win_condition();
        sync_render_buffers();
    }
}

fn check_win_condition() {
    unsafe {
        if MODE == 3 {
            let mut t0 = 0_u32;
            let mut t1 = 0_u32;
            for pi in 0..MAX_PLAYERS {
                if PLAYERS[pi].active != 0 {
                    if PLAYERS[pi].team == 0 {
                        t0 += PLAYERS[pi].sand_count;
                    } else {
                        t1 += PLAYERS[pi].sand_count;
                    }
                }
            }
            if t0 == 0 || t1 == 0 {
                MATCH_STATE = 1;
                WIN_REASON = 1;
                WINNER_ID = if t0 > t1 { 0 } else if t1 > t0 { 1 } else { -1 };
                return;
            }
            if TIME_LIMIT > 0.0 && MATCH_TIME >= TIME_LIMIT {
                MATCH_STATE = 1;
                WIN_REASON = 2;
                WINNER_ID = if t0 > t1 { 0 } else if t1 > t0 { 1 } else { -1 };
            }
        } else {
            let mut alive_count = 0_u32;
            let mut last_alive: i32 = -1;
            for pi in 0..MAX_PLAYERS {
                if PLAYERS[pi].active != 0 && PLAYERS[pi].sand_count > 0 {
                    alive_count += 1;
                    last_alive = pi as i32;
                }
            }
            if alive_count <= 1 {
                MATCH_STATE = 1;
                WIN_REASON = 1;
                WINNER_ID = last_alive;
                return;
            }
            if TIME_LIMIT > 0.0 && MATCH_TIME >= TIME_LIMIT {
                MATCH_STATE = 1;
                WIN_REASON = 2;
                let mut best = 0_u32;
                let mut best_id: i32 = -1;
                for pi in 0..MAX_PLAYERS {
                    if PLAYERS[pi].active != 0 && PLAYERS[pi].sand_count > best {
                        best = PLAYERS[pi].sand_count;
                        best_id = pi as i32;
                    }
                }
                WINNER_ID = best_id;
            }
        }
    }
}

// === Exported getters ===
#[no_mangle]
pub extern "C" fn get_arena_half_w() -> f32 { HALF_W }
#[no_mangle]
pub extern "C" fn get_arena_half_d() -> f32 { HALF_D }
#[no_mangle]
pub extern "C" fn get_particle_ptr() -> *const f32 { unsafe { PARTICLE_RENDER.as_ptr() } }
#[no_mangle]
pub extern "C" fn get_particle_count() -> u32 { unsafe { PARTICLE_RENDER_COUNT } }
#[no_mangle]
pub extern "C" fn get_spark_ptr() -> *const f32 { unsafe { SPARK_RENDER.as_ptr() } }
#[no_mangle]
pub extern "C" fn get_spark_count() -> u32 { unsafe { SPARK_RENDER_COUNT } }
#[no_mangle]
pub extern "C" fn get_ring_ptr() -> *const f32 { unsafe { RING_RENDER.as_ptr() } }
#[no_mangle]
pub extern "C" fn get_ring_count() -> u32 { unsafe { RING_RENDER_COUNT } }
#[no_mangle]
pub extern "C" fn get_trail_ptr() -> *const f32 { unsafe { TRAIL_RENDER.as_ptr() } }
#[no_mangle]
pub extern "C" fn get_trail_count() -> u32 { unsafe { TRAIL_RENDER_COUNT } }
#[no_mangle]
pub extern "C" fn get_obstacle_ptr() -> *const f32 { unsafe { OBSTACLE_RENDER.as_ptr() } }
#[no_mangle]
pub extern "C" fn get_obstacle_count() -> u32 { unsafe { OBSTACLE_COUNT as u32 } }
#[no_mangle]
pub extern "C" fn get_player_info_ptr() -> *const f32 { unsafe { PLAYER_INFO.as_ptr() } }
#[no_mangle]
pub extern "C" fn get_match_state() -> u32 { unsafe { MATCH_STATE } }
#[no_mangle]
pub extern "C" fn get_winner_id() -> i32 { unsafe { WINNER_ID } }
#[no_mangle]
pub extern "C" fn get_win_reason() -> u32 { unsafe { WIN_REASON } }
#[no_mangle]
pub extern "C" fn get_match_time() -> f32 { unsafe { MATCH_TIME } }
#[no_mangle]
pub extern "C" fn get_time_remaining() -> f32 {
    unsafe {
        if TIME_LIMIT <= 0.0 { -1.0 } else { (TIME_LIMIT - MATCH_TIME).max(0.0) }
    }
}
#[no_mangle]
pub extern "C" fn get_frame_clash_kills() -> u32 { unsafe { FRAME_CLASH_KILLS } }
#[no_mangle]
pub extern "C" fn get_frame_encircle_kills() -> u32 { unsafe { FRAME_ENCIRCLE_KILLS } }
#[no_mangle]
pub extern "C" fn get_frame_wall_pin_kills() -> u32 { unsafe { FRAME_WALL_PIN_KILLS } }
#[no_mangle]
pub extern "C" fn get_frame_avg_speed() -> f32 { unsafe { FRAME_AVG_SPEED } }
#[no_mangle]
pub extern "C" fn get_frame_shake() -> f32 { unsafe { FRAME_SHAKE } }
#[no_mangle]
pub extern "C" fn get_frame_any_surge() -> u32 { unsafe { FRAME_ANY_SURGE } }
