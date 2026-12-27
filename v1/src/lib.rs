mod ai;
mod maps;
mod physics;
mod render;

use ai::{compute_summaries, update_ai, AiBrain};
use core::cell::UnsafeCell;
use maps::{load_map, spawn_positions, Obstacle, ARENA_H, ARENA_W, MAX_OBSTACLES, NUM_MAPS};
use physics::{
    step_physics_and_combat, xorshift32, Particle, Spark, SpatialGrid, MAX_HOTSPOTS,
    MAX_PARTICLES, MAX_SPARKS,
};
use render::{Renderer, FB_H, FB_W};

struct Game {
    particles: Vec<Particle>,
    particle_count: usize,
    sparks: [Spark; MAX_SPARKS],
    spark_cursor: usize,
    grid: SpatialGrid,
    renderer: Renderer,
    obstacles: Vec<Obstacle>,

    mode: u32,        // 0=1v1, 1=3P FFA, 2=4P FFA, 3=2v2 Teams
    map_id: u32,
    difficulty: u8,
    match_duration: f32,
    player_count: usize,
    is_team_mode: bool,
    teams: [u8; 4],
    human_mask: u32,
    focus_mask: u32,
    surge_energy: [f32; 4],
    surge_overheat: [f32; 4],
    active_surge_mask: u32,
    cursors: [(f32, f32); 4],
    brains: [AiBrain; 4],

    initial_counts: [u32; 4],
    sand_counts: [u32; 4],
    centroids: [(f32, f32); 4],
    direct_kills: [u32; 4],
    encircle_kills: [u32; 4],

    match_time: f32,
    winner: i32, // -1 ongoing, 0..3 winner player/team, 99 draw
    rng: u32,

    // Export buffers for JS
    obs_buf: [f32; MAX_OBSTACLES * 6],
    hotspot_buf: [f32; MAX_HOTSPOTS * 6],
    hotspot_count: usize,
    state_buf: [f32; 48],
}

impl Game {
    fn new() -> Self {
        let mut g = Self {
            particles: vec![Particle::default(); MAX_PARTICLES],
            particle_count: 0,
            sparks: [Spark::default(); MAX_SPARKS],
            spark_cursor: 0,
            grid: SpatialGrid::new(),
            renderer: Renderer::new(),
            obstacles: Vec::with_capacity(MAX_OBSTACLES),
            mode: 0,
            map_id: 0,
            difficulty: 1,
            match_duration: 120.0,
            player_count: 2,
            is_team_mode: false,
            teams: [0, 1, 2, 3],
            human_mask: 1,
            focus_mask: 0,
            surge_energy: [1.0; 4],
            surge_overheat: [0.0; 4],
            active_surge_mask: 0,
            cursors: [(200.0, 315.0); 4],
            brains: [
                AiBrain::new(0),
                AiBrain::new(1),
                AiBrain::new(2),
                AiBrain::new(3),
            ],
            initial_counts: [0; 4],
            sand_counts: [0; 4],
            centroids: [(480.0, 300.0); 4],
            direct_kills: [0; 4],
            encircle_kills: [0; 4],
            match_time: 0.0,
            winner: -1,
            rng: 0x1337_BEEF,
            obs_buf: [0.0; MAX_OBSTACLES * 6],
            hotspot_buf: [0.0; MAX_HOTSPOTS * 6],
            hotspot_count: 0,
            state_buf: [0.0; 48],
        };
        g.init_match(0, 0, 1, 1, 42);
        g
    }

    fn init_match(&mut self, mode: u32, map_id: u32, difficulty: u32, human_mask: u32, seed: u32) {
        self.mode = mode;
        self.map_id = map_id % NUM_MAPS;
        self.difficulty = (difficulty.min(2)) as u8;
        self.human_mask = human_mask;
        self.focus_mask = 0;
        self.surge_energy = [1.0; 4];
        self.surge_overheat = [0.0; 4];
        self.active_surge_mask = 0;
        self.rng = if seed == 0 { 0xCAFE_BABE } else { seed };
        self.match_time = 0.0;
        self.winner = -1;
        self.direct_kills = [0; 4];
        self.encircle_kills = [0; 4];
        self.hotspot_count = 0;
        for s in &mut self.sparks {
            s.life = 0.0;
        }

        let (pcount, per_player, is_team, teams) = match mode {
            0 => (2usize, 1500usize, false, [0u8, 1, 2, 3]), // 1v1: 3000 grains
            1 => (3usize, 1150usize, false, [0u8, 1, 2, 3]), // 3P FFA: 3450 grains
            2 => (4usize, 950usize, false, [0u8, 1, 2, 3]),  // 4P FFA: 3800 grains
            _ => (4usize, 950usize, true, [0u8, 1, 0, 1]),   // 2v2 Teams: P0+P2 (Sun) vs P1+P3 (Tide)
        };
        self.player_count = pcount;
        self.is_team_mode = is_team;
        self.teams = teams;

        // Load map obstacles, bake wall grid & pre-bake sunlit floor + directional monolith shadows!
        load_map(self.map_id, &mut self.obstacles);
        self.grid.bake_walls(&self.obstacles);
        self.renderer.bake_map(&self.obstacles);

        for (i, obs) in self.obstacles.iter().enumerate() {
            if i >= MAX_OBSTACLES {
                break;
            }
            let base = i * 6;
            self.obs_buf[base] = obs.kind as u8 as f32;
            self.obs_buf[base + 1] = obs.x;
            self.obs_buf[base + 2] = obs.y;
            self.obs_buf[base + 3] = obs.hx;
            self.obs_buf[base + 4] = obs.hy;
            self.obs_buf[base + 5] = obs.angle;
        }

        // Spawn particles in compact circular dunes, interleaved across players for 100% symmetry
        let spawns = spawn_positions(pcount);
        let mut idx = 0usize;
        self.initial_counts = [0; 4];
        self.sand_counts = [0; 4];

        for p in 0..pcount {
            let (sx, sy) = spawns[p];
            self.cursors[p] = (sx, sy);
            self.centroids[p] = (sx, sy);
            self.brains[p] = AiBrain::new(p);
            self.initial_counts[p] = per_player as u32;
            self.sand_counts[p] = per_player as u32;
        }

        for k in 0..per_player {
            let frac = (k as f32 + 0.5) / (per_player as f32);
            let r = frac.sqrt() * 58.0;
            let theta = (k as f32) * 2.399_963_2;
            for p in 0..pcount {
                if idx >= MAX_PARTICLES {
                    break;
                }
                let (sx, sy) = spawns[p];
                let mut px = (sx + theta.cos() * r).clamp(16.0, ARENA_W - 16.0);
                let mut py = (sy + theta.sin() * r).clamp(16.0, ARENA_H - 16.0);

                for obs in &self.obstacles {
                    if let Some((nx, ny, pen)) = obs.collide(px, py, 5.0) {
                        px += nx * pen;
                        py += ny * pen;
                    }
                }

                let rv = xorshift32(&mut self.rng);
                let gvar = (rv & 255) as u8;
                self.particles[idx] = Particle {
                    x: px,
                    y: py,
                    vx: 0.0,
                    vy: 0.0,
                    hp: 82.0 + (gvar as f32) * (36.0 / 255.0),
                    encircle: 0.0,
                    flash: 0.0,
                    owner: p as u8,
                    team: teams[p],
                    alive: 1,
                    grain_var: gvar,
                };
                idx += 1;
            }
        }
        self.particle_count = idx;
        for i in idx..MAX_PARTICLES {
            self.particles[i].alive = 0;
        }

        self.grid.rebuild(&self.particles, self.particle_count);
        self.renderer.render(
            &self.particles,
            self.particle_count,
            &self.grid,
            &self.sparks,
            self.is_team_mode,
        );
        self.pack_state(0.0, 0.0);
    }

    fn set_cursor(&mut self, player: u32, x: f32, y: f32) {
        let p = (player as usize).min(3);
        self.cursors[p] = (x.clamp(14.0, ARENA_W - 14.0), y.clamp(14.0, ARENA_H - 14.0));
    }

    fn set_focus(&mut self, mask: u32) {
        self.focus_mask = mask;
    }

    fn set_duration(&mut self, seconds: f32) {
        self.match_duration = seconds.clamp(60.0, 300.0);
    }

    fn step(&mut self, raw_dt: f32) -> i32 {
        let dt = raw_dt.clamp(0.004, 0.033);
        if self.winner >= 0 {
            self.renderer.render(
                &self.particles,
                self.particle_count,
                &self.grid,
                &self.sparks,
                self.is_team_mode,
            );
            return self.winner;
        }

        self.match_time += dt;

        let summaries = compute_summaries(&self.particles, self.particle_count);
        for p in 0..4 {
            self.sand_counts[p] = summaries[p].count;
            self.centroids[p] = (summaries[p].cx, summaries[p].cy);
        }

        // Update AI cursors (non-human slots) + smart Surge energy bursts (drains & recharges!)
        let mut requested_surge = self.focus_mask;
        for p in 0..self.player_count {
            let is_human = (self.human_mask & (1 << p)) != 0;
            if !is_human && summaries[p].count > 0 {
                let mut cur = self.cursors[p];
                update_ai(
                    p,
                    self.teams[p],
                    self.difficulty,
                    self.player_count,
                    &self.teams,
                    &summaries,
                    &self.obstacles,
                    &mut self.brains[p],
                    &mut cur,
                    dt,
                    self.match_time,
                );
                self.cursors[p] = cur;
                if self.brains[p].mode == 1 && self.difficulty >= 1 && self.surge_energy[p] > 0.35 {
                    requested_surge |= 1 << p;
                }
            }
        }

        // Risk-reward Tactical Surge resource system: 2.4s burst, 1.2s overheat lockout if emptied, ~3.8s full recharge
        let mut eff_focus = 0u32;
        for p in 0..self.player_count {
            if self.surge_overheat[p] > 0.0 {
                self.surge_overheat[p] = (self.surge_overheat[p] - dt).max(0.0);
                self.surge_energy[p] = (self.surge_energy[p] + dt * 0.22).min(1.0);
            } else if (requested_surge & (1 << p)) != 0 && self.surge_energy[p] > 0.02 {
                eff_focus |= 1 << p;
                self.surge_energy[p] -= dt * 0.42;
                if self.surge_energy[p] <= 0.0 {
                    self.surge_energy[p] = 0.0;
                    self.surge_overheat[p] = 1.2;
                }
            } else {
                self.surge_energy[p] = (self.surge_energy[p] + dt * 0.27).min(1.0);
            }
        }
        self.active_surge_mask = eff_focus;

        let sub_dt = dt * 0.5;
        let m1 = step_physics_and_combat(
            &mut self.particles,
            self.particle_count,
            &self.cursors,
            eff_focus,
            &self.teams,
            &self.obstacles,
            &mut self.grid,
            &mut self.sparks,
            &mut self.spark_cursor,
            sub_dt,
            &mut self.rng,
        );
        let m2 = step_physics_and_combat(
            &mut self.particles,
            self.particle_count,
            &self.cursors,
            eff_focus,
            &self.teams,
            &self.obstacles,
            &mut self.grid,
            &mut self.sparks,
            &mut self.spark_cursor,
            sub_dt,
            &mut self.rng,
        );

        for p in 0..4 {
            self.direct_kills[p] += m1.direct_kills[p] + m2.direct_kills[p];
            self.encircle_kills[p] += m1.encircle_kills[p] + m2.encircle_kills[p];
        }

        self.hotspot_count = m2.hotspot_count;
        for i in 0..self.hotspot_count {
            let h = m2.hotspots[i];
            let base = i * 6;
            self.hotspot_buf[base] = h.x;
            self.hotspot_buf[base + 1] = h.y;
            self.hotspot_buf[base + 2] = h.radius;
            self.hotspot_buf[base + 3] = h.intensity;
            self.hotspot_buf[base + 4] = h.victim_team as f32;
            self.hotspot_buf[base + 5] = h.count as f32;
        }

        let mut counts = [0u32; 4];
        for i in 0..self.particle_count {
            let pt = &self.particles[i];
            if pt.alive != 0 {
                counts[(pt.owner & 3) as usize] += 1;
            }
        }
        self.sand_counts = counts;

        self.winner = self.evaluate_winner();

        self.renderer.render(
            &self.particles,
            self.particle_count,
            &self.grid,
            &self.sparks,
            self.is_team_mode,
        );

        let clash_int = (m1.clash_intensity + m2.clash_intensity) * 0.5;
        let enc_int = (m1.encircle_intensity + m2.encircle_intensity) * 0.5;
        self.pack_state(clash_int, enc_int);

        self.winner
    }

    fn evaluate_winner(&self) -> i32 {
        if self.is_team_mode {
            let team0 = self.sand_counts[0] + self.sand_counts[2];
            let team1 = self.sand_counts[1] + self.sand_counts[3];
            if team0 == 0 && team1 == 0 {
                return 99;
            }
            if team0 == 0 {
                return 1;
            }
            if team1 == 0 {
                return 0;
            }
            if self.match_time >= self.match_duration {
                if team0 > team1 {
                    return 0;
                } else if team1 > team0 {
                    return 1;
                } else {
                    return 99;
                }
            }
            -1
        } else {
            let mut alive_players = 0;
            let mut last_alive = -1i32;
            for p in 0..self.player_count {
                if self.sand_counts[p] > 0 {
                    alive_players += 1;
                    last_alive = p as i32;
                }
            }
            if alive_players == 0 {
                return 99;
            }
            if alive_players == 1 {
                return last_alive;
            }
            if self.match_time >= self.match_duration {
                let mut best_p = 0i32;
                let mut best_c = 0u32;
                let mut tie = false;
                for p in 0..self.player_count {
                    if self.sand_counts[p] > best_c {
                        best_c = self.sand_counts[p];
                        best_p = p as i32;
                        tie = false;
                    } else if self.sand_counts[p] == best_c {
                        tie = true;
                    }
                }
                return if tie { 99 } else { best_p };
            }
            -1
        }
    }

    fn pack_state(&mut self, clash_int: f32, enc_int: f32) {
        let s = &mut self.state_buf;
        for i in 0..4 {
            s[i] = self.sand_counts[i] as f32;
            s[4 + i] = self.initial_counts[i] as f32;
            s[8 + i * 2] = self.cursors[i].0;
            s[8 + i * 2 + 1] = self.cursors[i].1;
            s[16 + i * 2] = self.centroids[i].0;
            s[16 + i * 2 + 1] = self.centroids[i].1;
            s[24 + i] = self.direct_kills[i] as f32;
            s[28 + i] = self.encircle_kills[i] as f32;
        }
        s[32] = self.match_time;
        s[33] = (self.match_duration - self.match_time).max(0.0);
        s[34] = clash_int;
        s[35] = enc_int;
        s[36] = self.winner as f32;
        s[37] = self.player_count as f32;
        s[38] = if self.is_team_mode { 1.0 } else { 0.0 };
        s[39] = self.mode as f32;
        for i in 0..4 {
            s[40 + i] = self.surge_energy[i];
        }
        s[44] = self.active_surge_mask as f32;
        s[45] = ((self.surge_overheat[0] > 0.0) as u32
            | (((self.surge_overheat[1] > 0.0) as u32) << 1)
            | (((self.surge_overheat[2] > 0.0) as u32) << 2)
            | (((self.surge_overheat[3] > 0.0) as u32) << 3)) as f32;
    }
}

struct GameCell(UnsafeCell<Option<Game>>);
unsafe impl Sync for GameCell {}

static GAME: GameCell = GameCell(UnsafeCell::new(None));

fn game() -> &'static mut Game {
    unsafe {
        let slot = &mut *GAME.0.get();
        if slot.is_none() {
            *slot = Some(Game::new());
        }
        slot.as_mut().unwrap()
    }
}

#[no_mangle]
pub extern "C" fn init_match(mode: u32, map_id: u32, difficulty: u32, human_mask: u32, seed: u32) {
    game().init_match(mode, map_id, difficulty, human_mask, seed);
}

#[no_mangle]
pub extern "C" fn set_cursor(player: u32, x: f32, y: f32) {
    game().set_cursor(player, x, y);
}

#[no_mangle]
pub extern "C" fn set_focus(mask: u32) {
    game().set_focus(mask);
}

#[no_mangle]
pub extern "C" fn set_duration(seconds: f32) {
    game().set_duration(seconds);
}

#[no_mangle]
pub extern "C" fn step(dt: f32) -> i32 {
    game().step(dt)
}

#[no_mangle]
pub extern "C" fn get_fb_ptr() -> *const u8 {
    game().renderer.fb.as_ptr() as *const u8
}

#[no_mangle]
pub extern "C" fn get_fb_width() -> u32 {
    FB_W as u32
}

#[no_mangle]
pub extern "C" fn get_fb_height() -> u32 {
    FB_H as u32
}

#[no_mangle]
pub extern "C" fn get_obstacles_ptr() -> *const f32 {
    game().obs_buf.as_ptr()
}

#[no_mangle]
pub extern "C" fn get_obstacle_count() -> u32 {
    game().obstacles.len() as u32
}

#[no_mangle]
pub extern "C" fn get_hotspots_ptr() -> *const f32 {
    game().hotspot_buf.as_ptr()
}

#[no_mangle]
pub extern "C" fn get_hotspot_count() -> u32 {
    game().hotspot_count as u32
}

#[no_mangle]
pub extern "C" fn get_state_ptr() -> *const f32 {
    game().state_buf.as_ptr()
}
