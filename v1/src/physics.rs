use crate::maps::{Obstacle, ARENA_H, ARENA_W};

pub const MAX_PARTICLES: usize = 4800;
pub const MAX_SPARKS: usize = 640;
pub const GRID_W: usize = 112;
pub const GRID_H: usize = 63;
pub const NUM_CELLS: usize = GRID_W * GRID_H;
pub const CELL_SIZE: f32 = 10.0;
pub const INV_CELL: f32 = 1.0 / CELL_SIZE;
pub const GRAIN_RADIUS: f32 = 3.2;
pub const MAX_HOTSPOTS: usize = 8;

#[derive(Clone, Copy)]
pub struct Particle {
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub hp: f32,
    pub encircle: f32,
    pub flash: f32,
    pub owner: u8,
    pub team: u8,
    pub alive: u8,
    pub grain_var: u8,
}

impl Default for Particle {
    fn default() -> Self {
        Self {
            x: 0.0,
            y: 0.0,
            vx: 0.0,
            vy: 0.0,
            hp: 0.0,
            encircle: 0.0,
            flash: 0.0,
            owner: 0,
            team: 0,
            alive: 0,
            grain_var: 128,
        }
    }
}

#[derive(Clone, Copy, Default)]
pub struct Spark {
    pub x: f32,
    pub y: f32,
    pub vx: f32,
    pub vy: f32,
    pub life: f32,
    pub max_life: f32,
    pub color: u32,
}

#[derive(Clone, Copy, Default)]
#[repr(C)]
pub struct EncircleHotspot {
    pub x: f32,
    pub y: f32,
    pub radius: f32,
    pub intensity: f32,
    pub victim_team: u32,
    pub count: u32,
}

pub struct SpatialGrid {
    pub head: [i32; NUM_CELLS],
    pub next: [i32; MAX_PARTICLES],
    // Per-cell team grain counts for O(1) 8-directional encirclement detection
    pub cell_team_count: [[u16; 4]; NUM_CELLS],
    // Per-cell owner grain counts so ALL inner encirclement kills credit the surrounding player!
    pub cell_owner_count: [[u16; 4]; NUM_CELLS],
    // Total density per cell for 2.5D sunlit dune height shading
    pub cell_total: [u16; NUM_CELLS],
    // Precomputed static obstacle occupancy for wall-pinning detection
    pub cell_wall: [u8; NUM_CELLS],
}

impl SpatialGrid {
    pub fn new() -> Self {
        Self {
            head: [-1; NUM_CELLS],
            next: [-1; MAX_PARTICLES],
            cell_team_count: [[0; 4]; NUM_CELLS],
            cell_owner_count: [[0; 4]; NUM_CELLS],
            cell_total: [0; NUM_CELLS],
            cell_wall: [0; NUM_CELLS],
        }
    }

    pub fn bake_walls(&mut self, obstacles: &[Obstacle]) {
        for cy in 0..GRID_H {
            let wy = (cy as f32 + 0.5) * CELL_SIZE;
            for cx in 0..GRID_W {
                let wx = (cx as f32 + 0.5) * CELL_SIZE;
                let idx = cy * GRID_W + cx;
                let mut blocked = cx == 0 || cx == GRID_W - 1 || cy == 0 || cy == GRID_H - 1;
                if !blocked {
                    for obs in obstacles {
                        if obs.is_near(wx, wy, 6.0) {
                            blocked = true;
                            break;
                        }
                    }
                }
                self.cell_wall[idx] = if blocked { 1 } else { 0 };
            }
        }
    }

    pub fn rebuild(&mut self, particles: &[Particle], count: usize) {
        self.head.fill(-1);
        for c in &mut self.cell_team_count {
            *c = [0; 4];
        }
        for c in &mut self.cell_owner_count {
            *c = [0; 4];
        }
        self.cell_total.fill(0);
        for i in 0..count {
            let p = &particles[i];
            if p.alive == 0 {
                continue;
            }
            let cx = ((p.x * INV_CELL) as i32).clamp(0, (GRID_W - 1) as i32) as usize;
            let cy = ((p.y * INV_CELL) as i32).clamp(0, (GRID_H - 1) as i32) as usize;
            let cell = cy * GRID_W + cx;
            self.next[i] = self.head[cell];
            self.head[cell] = i as i32;
            self.cell_team_count[cell][(p.team & 3) as usize] += 1;
            self.cell_owner_count[cell][(p.owner & 3) as usize] += 1;
            self.cell_total[cell] += 1;
        }
    }
}

pub struct StepMetrics {
    pub direct_kills: [u32; 4],
    pub encircle_kills: [u32; 4],
    pub clash_intensity: f32,
    pub encircle_intensity: f32,
    pub hotspots: [EncircleHotspot; MAX_HOTSPOTS],
    pub hotspot_count: usize,
}

impl Default for StepMetrics {
    fn default() -> Self {
        Self {
            direct_kills: [0; 4],
            encircle_kills: [0; 4],
            clash_intensity: 0.0,
            encircle_intensity: 0.0,
            hotspots: [EncircleHotspot::default(); MAX_HOTSPOTS],
            hotspot_count: 0,
        }
    }
}

/// Core physics + encirclement combat tick.
/// STRICTLY NO particle pathfinding: every grain pulls directly toward its player's cursor,
/// piles up physically against barriers and other grains, and slides/spills organically.
pub fn step_physics_and_combat(
    particles: &mut [Particle],
    particle_count: usize,
    cursors: &[(f32, f32); 4],
    focus_mask: u32,
    teams: &[u8; 4],
    obstacles: &[Obstacle],
    grid: &mut SpatialGrid,
    sparks: &mut [Spark; MAX_SPARKS],
    spark_cursor: &mut usize,
    dt: f32,
    rng_state: &mut u32,
) -> StepMetrics {
    let mut metrics = StepMetrics::default();

    // 1. Rebuild spatial hash grid
    grid.rebuild(particles, particle_count);

    // 2. Direct cursor attraction (NO pathfinding!) + optional tactical focus pinch
    let base_pull: f32 = 595.0;
    let drag = (1.0 - 2.85 * dt).max(0.5);

    for i in 0..particle_count {
        let p = &mut particles[i];
        if p.alive == 0 {
            continue;
        }
        let owner = (p.owner & 3) as usize;
        let (cx, cy) = cursors[owner];
        let focused = (focus_mask & (1 << owner)) != 0;
        let pull_accel = if focused { base_pull * 1.55 } else { base_pull };
        let dx = cx - p.x;
        let dy = cy - p.y;
        let dist2 = dx * dx + dy * dy;
        if dist2 > 4.0 {
            let dist = dist2.sqrt();
            let taper = if focused { 16.0 } else { 24.0 };
            let strength = if dist < taper {
                0.30 + 0.70 * (dist / taper)
            } else {
                1.0
            };
            let mass_mod = 0.90 + (p.grain_var as f32) * (0.20 / 255.0);
            let a = (pull_accel * strength * mass_mod) / dist;
            p.vx += dx * a * dt;
            p.vy += dy * a * dt;
        }
        p.vx *= drag;
        p.vy *= drag;
        p.flash = (p.flash - dt * 3.8).max(0.0);
    }

    // 3. Spatial-hash grain-grain repulsion (piling/sliding) + direct clash & 8-dir encirclement
    let min_dist = GRAIN_RADIUS * 2.02;
    let min_dist2 = min_dist * min_dist;
    let combat_dist = GRAIN_RADIUS * 2.75;
    let combat_dist2 = combat_dist * combat_dist;

    let mut dmg_acc = [0.0f32; MAX_PARTICLES];
    let mut enc_acc = [0.0f32; MAX_PARTICLES];
    let mut killer_hint = [255u8; MAX_PARTICLES];

    const DIRS: [(i32, i32); 8] = [
        (1, 0),
        (1, 1),
        (0, 1),
        (-1, 1),
        (-1, 0),
        (-1, -1),
        (0, -1),
        (1, -1),
    ];

    let mut hs_sx = [0.0f32; 4];
    let mut hs_sy = [0.0f32; 4];
    let mut hs_int = [0.0f32; 4];
    let mut hs_cnt = [0u32; 4];

    for i in 0..particle_count {
        let p = particles[i];
        if p.alive == 0 {
            continue;
        }
        let cx = ((p.x * INV_CELL) as i32).clamp(0, (GRID_W - 1) as i32);
        let cy = ((p.y * INV_CELL) as i32).clamp(0, (GRID_H - 1) as i32);

        let mut fx = 0.0f32;
        let mut fy = 0.0f32;
        let mut direct_contacts = 0u32;
        let mut last_enemy_owner = 255u8;

        let y0 = (cy - 1).max(0);
        let y1 = (cy + 1).min((GRID_H - 1) as i32);
        let x0 = (cx - 1).max(0);
        let x1 = (cx + 1).min((GRID_W - 1) as i32);

        for ny in y0..=y1 {
            let row = (ny as usize) * GRID_W;
            for nx in x0..=x1 {
                let mut j = grid.head[row + (nx as usize)];
                let mut friendly_checks = 0u32;
                let mut enemy_checks = 0u32;
                let mut total_steps = 0u32;
                while j >= 0 && total_steps < 48 {
                    let ju = j as usize;
                    j = grid.next[ju];
                    if ju == i {
                        continue;
                    }
                    total_steps += 1;
                    let q = particles[ju];
                    let same_team = p.team == q.team;
                    if same_team {
                        if friendly_checks >= 12 {
                            continue;
                        }
                        friendly_checks += 1;
                    } else {
                        if enemy_checks >= 10 {
                            continue;
                        }
                        enemy_checks += 1;
                    }
                    let dx = p.x - q.x;
                    let dy = p.y - q.y;
                    let d2 = dx * dx + dy * dy;

                    if d2 < min_dist2 {
                        let (nx_v, ny_v, overlap) = if d2 > 1e-4 {
                            let d = d2.sqrt();
                            (dx / d, dy / d, min_dist - d)
                        } else {
                            let ang = ((i.wrapping_mul(37) ^ ju.wrapping_mul(17)) & 63) as f32 * 0.1;
                            (ang.cos(), ang.sin(), min_dist * 0.5)
                        };
                        let push = if same_team { 35.0 } else { 29.0 };
                        fx += nx_v * overlap * push;
                        fy += ny_v * overlap * push;
                    }

                    if !same_team && d2 < combat_dist2 {
                        direct_contacts += 1;
                        last_enemy_owner = q.owner;
                    }
                }
            }
        }

        // 8-directional encirclement check with true outer-ring dominance margin!
        // Prevents mutual head-on scrums from triggering simultaneous wipeouts while
        // rewarding genuine one-sided surrounds and monolith wall-pins.
        let mut enemy_dirs = 0u32;
        let mut wall_dirs = 0u32;
        let mut inward_x = 0.0f32;
        let mut inward_y = 0.0f32;
        let mut enc_owner_votes = [0u32; 4];

        for &(ddx, ddy) in &DIRS {
            let mut enemy_sum = 0u16;
            let mut friendly_sum = 0u16;
            let mut found_wall = false;
            for step in 2..=3 {
                let sx = cx + ddx * step;
                let sy = cy + ddy * step;
                if sx < 0 || sx >= GRID_W as i32 || sy < 0 || sy >= GRID_H as i32 {
                    found_wall = true;
                    break;
                }
                let idx = (sy as usize) * GRID_W + (sx as usize);
                if grid.cell_wall[idx] != 0 {
                    found_wall = true;
                }
                let counts = grid.cell_team_count[idx];
                let ocounts = grid.cell_owner_count[idx];
                friendly_sum += counts[(p.team & 3) as usize];
                for o in 0..4 {
                    if teams[o] != p.team && ocounts[o] > 0 {
                        enemy_sum += ocounts[o];
                        enc_owner_votes[o] += ocounts[o] as u32;
                    }
                }
            }
            // Require genuine 1.4x enemy dominance in that outer sector!
            if enemy_sum >= 3 && (enemy_sum as u32) * 10 >= (friendly_sum as u32) * 14 {
                enemy_dirs += 1;
                inward_x -= ddx as f32;
                inward_y -= ddy as f32;
            } else if found_wall && friendly_sum <= 1 {
                wall_dirs += 1;
            }
        }

        // Effective surround score:
        // Pure surround (enemy_dirs >= 5) OR anvil-and-hammer pin (enemy_dirs >= 4 + wall pin)
        let effective_surround = if enemy_dirs >= 4 {
            enemy_dirs + wall_dirs.min(2)
        } else {
            0
        };

        let target_encircle = if effective_surround >= 5 {
            ((effective_surround - 4) as f32 / 3.5).clamp(0.0, 1.0)
        } else {
            0.0
        };

        let new_enc = if target_encircle > p.encircle {
            (p.encircle + dt * 3.0).min(target_encircle)
        } else {
            (p.encircle - dt * 2.6).max(0.0)
        };
        enc_acc[i] = new_enc;

        let pi = &mut particles[i];
        pi.vx += fx * dt;
        pi.vy += fy * dt;

        if new_enc > 0.22 {
            pi.vx += inward_x * new_enc * 58.0 * dt;
            pi.vy += inward_y * new_enc * 58.0 * dt;

            let t = (p.team & 3) as usize;
            hs_sx[t] += p.x * new_enc;
            hs_sy[t] += p.y * new_enc;
            hs_int[t] += new_enc;
            hs_cnt[t] += 1;
            metrics.encircle_intensity += new_enc;
        }

        // Credit inner encirclement kills to the dominant surrounding enemy owner!
        if last_enemy_owner == 255 && new_enc > 0.22 {
            let mut best_o = 255u8;
            let mut best_v = 0u32;
            for o in 0..4 {
                if enc_owner_votes[o] > best_v {
                    best_v = enc_owner_votes[o];
                    best_o = o as u8;
                }
            }
            last_enemy_owner = best_o;
        }

        // Balanced combat DPS (Round 3 Finale):
        // Direct clash: deliberate tactical pushing (~18-30 HP/sec -> ~3.3-5.5s TTK)
        // Encirclement crush: ~6x-7x faster decisive melt (~115-225 HP/sec -> ~0.45-0.85s TTK)!
        let mut dmg = 0.0f32;
        if direct_contacts > 0 {
            let c = (direct_contacts as f32).min(4.0);
            dmg += (14.0 + c * 4.0) * dt;
            metrics.clash_intensity += 1.0;
        }
        if new_enc > 0.24 {
            let crush_dps = 115.0 + new_enc * 115.0;
            dmg += crush_dps * dt;
        }
        dmg_acc[i] = dmg;
        killer_hint[i] = last_enemy_owner;
    }

    // 4. Integrate velocity, resolve obstacle & arena collisions, apply damage & spawn death sparks
    let max_speed = 320.0f32;
    let max_speed2 = max_speed * max_speed;

    for i in 0..particle_count {
        let p = &mut particles[i];
        if p.alive == 0 {
            continue;
        }

        p.encircle = enc_acc[i];
        let dmg = dmg_acc[i];
        if dmg > 0.0 {
            p.hp -= dmg;
            if dmg > 0.25 {
                p.flash = (p.flash + 0.55).min(1.0);
            }
            if p.hp <= 0.0 {
                p.alive = 0;
                let was_encircled = p.encircle > 0.24;
                let killer = killer_hint[i];
                if killer < 4 {
                    if was_encircled {
                        metrics.encircle_kills[killer as usize] += 1;
                    } else {
                        metrics.direct_kills[killer as usize] += 1;
                    }
                }
                let r = xorshift32(rng_state);
                if was_encircled || (r & 3) == 0 {
                    let ang = ((r >> 4) & 255) as f32 * (core::f32::consts::TAU / 256.0);
                    let spd = if was_encircled {
                        95.0 + ((r >> 12) & 63) as f32 * 1.9
                    } else {
                        44.0 + ((r >> 12) & 31) as f32
                    };
                    let color = if was_encircled {
                        0xFFFF_F4CE // incandescent crush spark (ABGR)
                    } else {
                        owner_spark_color(p.owner)
                    };
                    let idx = *spark_cursor % MAX_SPARKS;
                    *spark_cursor = spark_cursor.wrapping_add(1);
                    sparks[idx] = Spark {
                        x: p.x,
                        y: p.y,
                        vx: ang.cos() * spd,
                        vy: ang.sin() * spd,
                        life: if was_encircled { 0.46 } else { 0.26 },
                        max_life: if was_encircled { 0.46 } else { 0.26 },
                        color,
                    };
                }
                continue;
            }
        }

        let s2 = p.vx * p.vx + p.vy * p.vy;
        if s2 > max_speed2 {
            let inv = max_speed / s2.sqrt();
            p.vx *= inv;
            p.vy *= inv;
        }

        p.x += p.vx * dt;
        p.y += p.vy * dt;

        // Pure physical obstacle collisions (zero pathfinding!)
        for obs in obstacles {
            if let Some((nx, ny, pen)) = obs.collide(p.x, p.y, GRAIN_RADIUS) {
                p.x += nx * pen;
                p.y += ny * pen;
                let vn = p.vx * nx + p.vy * ny;
                if vn < 0.0 {
                    p.vx -= nx * vn * 1.08;
                    p.vy -= ny * vn * 1.08;
                    p.vx *= 0.96;
                    p.vy *= 0.96;
                }
            }
        }

        let pad = GRAIN_RADIUS + 2.0;
        if p.x < pad {
            p.x = pad;
            if p.vx < 0.0 {
                p.vx *= -0.15;
            }
        } else if p.x > ARENA_W - pad {
            p.x = ARENA_W - pad;
            if p.vx > 0.0 {
                p.vx *= -0.15;
            }
        }
        if p.y < pad {
            p.y = pad;
            if p.vy < 0.0 {
                p.vy *= -0.15;
            }
        } else if p.y > ARENA_H - pad {
            p.y = ARENA_H - pad;
            if p.vy > 0.0 {
                p.vy *= -0.15;
            }
        }
    }

    // 5. Update sparks
    for s in sparks.iter_mut() {
        if s.life > 0.0 {
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.vx *= 0.92;
            s.vy *= 0.92;
            s.life -= dt;
        }
    }

    // 6. Build encirclement hotspots for visual telegraphing
    let mut hc = 0usize;
    for t in 0..4 {
        if hs_cnt[t] >= 7 && hc < MAX_HOTSPOTS {
            let w = hs_int[t].max(0.01);
            let cx = hs_sx[t] / w;
            let cy = hs_sy[t] / w;
            let avg_int = (hs_int[t] / (hs_cnt[t] as f32)).clamp(0.0, 1.0);
            let rad = (18.0 + (hs_cnt[t] as f32).sqrt() * 4.6).clamp(22.0, 78.0);
            metrics.hotspots[hc] = EncircleHotspot {
                x: cx,
                y: cy,
                radius: rad,
                intensity: avg_int,
                victim_team: t as u32,
                count: hs_cnt[t],
            };
            hc += 1;
        }
    }
    metrics.hotspot_count = hc;

    metrics
}

#[inline]
pub fn xorshift32(state: &mut u32) -> u32 {
    let mut x = *state;
    if x == 0 {
        x = 0x9E37_79B9;
    }
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    *state = x;
    x
}

#[inline]
fn owner_spark_color(owner: u8) -> u32 {
    match owner & 3 {
        0 => 0xFF_60_D0_FF, // Bright Gold
        1 => 0xFF_72_62_FF, // Bright Crimson
        2 => 0xFF_FF_DC_58, // Bright Cyan
        _ => 0xFF_90_F0_5C, // Bright Emerald
    }
}
