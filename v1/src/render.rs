use crate::maps::Obstacle;
use crate::physics::{Particle, Spark, SpatialGrid, GRID_H, GRID_W, INV_CELL, MAX_SPARKS};

pub const FB_W: usize = 1120;
pub const FB_H: usize = 630;
pub const FB_LEN: usize = FB_W * FB_H;

/// Ultra-fast WASM RGBA32 2.5D desert framebuffer renderer.
/// Pre-bakes sunlit wind-rippled desert dunes + soft directional monolith shadows ONCE per map
/// (zero per-frame shadow cost!), then renders chunky 5x5 bevel-lit sand beads with dynamic
/// dune-height elevation lighting, luminous sand-wake trails, incandescent encirclement glow,
/// and combat sparks.
pub struct Renderer {
    pub bg: Vec<u32>,
    pub fb: Vec<u32>,
}

impl Renderer {
    pub fn new() -> Self {
        let bg = vec![0xFF1A_1820; FB_LEN];
        let fb = bg.clone();
        Self { bg, fb }
    }

    /// Pre-bake sunlit wind-rippled desert arena floor + analytical soft directional shadows
    /// cast by all static sandstone monoliths & barriers. Runs ONCE on map load (<5ms).
    pub fn bake_map(&mut self, obstacles: &[Obstacle]) {
        // Sun comes from top-left (-0.72, -0.69), casting soft warm shadows toward bottom-right
        const SUN_DX: f32 = -0.72;
        const SUN_DY: f32 = -0.69;

        for y in 0..FB_H {
            let fy = y as f32;
            let vy = (fy / FB_H as f32 - 0.5) * 2.0;
            for x in 0..FB_W {
                let fx = x as f32;
                let vx = (fx / FB_W as f32 - 0.5) * 2.0;

                // Wind-sculpted desert sand dune ripples (directional lighting from top-left)
                let dune1 = (fx * 0.021 + fy * 0.015 + (fy * 0.008).sin() * 2.2).sin();
                let dune2 = (fx * 0.009 - fy * 0.026).cos() * 0.55;
                let slope = dune1 * 0.65 + dune2 * 0.35;

                // Subtle fine sandstone mineral grain (fast deterministic hash)
                let h = ((x.wrapping_mul(73856093)) ^ (y.wrapping_mul(19349663))) & 31;
                let grain = (h as f32 - 15.5) * 0.16;

                // Soft warm vignette + faint tactical arena ring & crosshairs
                let r2 = vx * vx + vy * vy;
                let vig = (1.0 - r2 * 0.28).clamp(0.58, 1.0);

                let cdx = fx - (FB_W as f32 * 0.5);
                let cdy = fy - (FB_H as f32 * 0.5);
                let cdist = (cdx * cdx + cdy * cdy).sqrt();
                let ring_glow = if (cdist - 140.0).abs() < 1.3 || (cdist - 250.0).abs() < 1.1 {
                    7.5
                } else {
                    0.0
                };
                let grid_boost = if (x % 80 == 0) || (y % 80 == 0) { 3.5 } else { 0.0 };

                // Analytical soft directional monolith shadow + ambient occlusion
                let mut shadow = 1.0f32;
                let mut min_d = 999.0f32;
                for obs in obstacles {
                    let d0 = obs.sdf(fx, fy);
                    if d0 < min_d {
                        min_d = d0;
                    }
                    // 3-tap soft shadow along sun vector (10px, 22px, 34px)
                    let d1 = obs.sdf(fx + SUN_DX * 11.0, fy + SUN_DY * 11.0);
                    let d2 = obs.sdf(fx + SUN_DX * 23.0, fy + SUN_DY * 23.0);
                    let d3 = obs.sdf(fx + SUN_DX * 35.0, fy + SUN_DY * 35.0);
                    if d1 < 3.0 {
                        let s = ((d1 + 4.0) / 7.0).clamp(0.46, 1.0);
                        shadow = shadow.min(s);
                    }
                    if d2 < 4.0 {
                        let s = ((d2 + 5.0) / 9.0).clamp(0.56, 1.0);
                        shadow = shadow.min(s);
                    }
                    if d3 < 5.0 {
                        let s = ((d3 + 6.0) / 11.0).clamp(0.68, 1.0);
                        shadow = shadow.min(s);
                    }
                }
                // Warm contact ambient occlusion around obstacle bases
                if min_d > 0.0 && min_d < 12.0 {
                    let ao = 0.72 + 0.28 * (min_d / 12.0);
                    shadow *= ao;
                }

                // Warm desert sandstone-obsidian palette (high contrast for bright gold/crimson/cyan/jade sand!)
                let base_r = (48.0 + slope * 7.5 + grain + ring_glow + grid_boost) * vig * shadow;
                let base_g = (39.0 + slope * 5.8 + grain + ring_glow * 0.8 + grid_boost) * vig * shadow;
                let base_b = (34.0 + slope * 4.2 + grain + ring_glow * 0.4 + grid_boost) * vig * shadow;

                let r = base_r.clamp(0.0, 255.0) as u32;
                let g = base_g.clamp(0.0, 255.0) as u32;
                let b = base_b.clamp(0.0, 255.0) as u32;
                self.bg[y * FB_W + x] = 0xFF00_0000 | (b << 16) | (g << 8) | r;
            }
        }
        self.fb.copy_from_slice(&self.bg);
    }

    pub fn render(
        &mut self,
        particles: &[Particle],
        count: usize,
        grid: &SpatialGrid,
        sparks: &[Spark; MAX_SPARKS],
        is_team_mode: bool,
    ) {
        // Luminous sand-wake trail decay: (5 * bg + 3 * cur) / 8 => silky desert motion wakes!
        for i in 0..FB_LEN {
            let cur = self.fb[i];
            let bg = self.bg[i];
            if cur != bg {
                let cr = cur & 0xFF;
                let cg = (cur >> 8) & 0xFF;
                let cb = (cur >> 16) & 0xFF;
                let br = bg & 0xFF;
                let bgc = (bg >> 8) & 0xFF;
                let bb = (bg >> 16) & 0xFF;
                let nr = (br * 5 + cr * 3) >> 3;
                let ng = (bgc * 5 + cg * 3) >> 3;
                let nb = (bb * 5 + cb * 3) >> 3;
                self.fb[i] = 0xFF00_0000 | (nb << 16) | (ng << 8) | nr;
            }
        }

        // Draw chunky 5x5 bevel-lit 2.5D sand beads with dynamic dune-height elevation lighting!
        for i in 0..count {
            let p = &particles[i];
            if p.alive == 0 {
                continue;
            }
            let ix = p.x as i32;
            let iy = p.y as i32;
            if ix < 3 || ix >= (FB_W as i32 - 3) || iy < 3 || iy >= (FB_H as i32 - 3) {
                continue;
            }

            // Local dune pile height from spatial grid density -> sunlit crest elevation!
            let gx = ((p.x * INV_CELL) as usize).min(GRID_W - 1);
            let gy = ((p.y * INV_CELL) as usize).min(GRID_H - 1);
            let density = grid.cell_total[gy * GRID_W + gx].min(18) as u32;
            let height_lift = density * 2; // up to +36 sunlit crest lift on thick dunes

            let (mut r, mut g, mut b) = grain_rgb(p.owner, p.grain_var, is_team_mode);
            r = (r + height_lift).min(255);
            g = (g + (height_lift * 4) / 5).min(255);
            b = (b + (height_lift * 2) / 3).min(255);

            // Combat hit flash
            if p.flash > 0.05 {
                let f = p.flash * 0.55;
                r = (r as f32 + (255.0 - r as f32) * f) as u32;
                g = (g as f32 + (255.0 - g as f32) * f) as u32;
                b = (b as f32 + (255.0 - b as f32) * f) as u32;
            }

            // Unmistakable incandescent encirclement overload glow!
            if p.encircle > 0.22 {
                let e = ((p.encircle - 0.22) * 1.4).clamp(0.0, 1.0);
                r = (r as f32 + (255.0 - r as f32) * e) as u32;
                g = (g as f32 + (248.0 - g as f32) * e) as u32;
                b = (b as f32 + (220.0 - b as f32) * e) as u32;
            }

            // 3-tone 2.5D sphere shading: top-left specular highlight, vibrant core, dark bottom-right shade
            let hi_r = (r + 58).min(255);
            let hi_g = (g + 54).min(255);
            let hi_b = (b + 48).min(255);
            let hi_col = 0xFF00_0000 | (hi_b << 16) | (hi_g << 8) | hi_r;
            let core_col = 0xFF00_0000 | (b << 16) | (g << 8) | r;
            let mid_col = 0xFF00_0000
                | (((b * 4) / 5) << 16)
                | (((g * 4) / 5) << 8)
                | ((r * 4) / 5);
            let shd_col = 0xFF00_0000
                | (((b * 2) / 5) << 16)
                | (((g * 2) / 5) << 8)
                | ((r * 2) / 5);

            let ux = ix as usize;
            let uy = iy as usize;
            let r_m2 = (uy - 2) * FB_W;
            let r_m1 = (uy - 1) * FB_W;
            let r_0 = uy * FB_W;
            let r_p1 = (uy + 1) * FB_W;
            let r_p2 = (uy + 2) * FB_W;

            // Rounded 5x5 bevel-lit crystal/sand bead (top-left lit, bottom-right shaded)
            self.fb[r_m2 + ux - 1] = mid_col;
            self.fb[r_m2 + ux] = core_col;
            self.fb[r_m2 + ux + 1] = mid_col;

            self.fb[r_m1 + ux - 2] = mid_col;
            self.fb[r_m1 + ux - 1] = hi_col;
            self.fb[r_m1 + ux] = hi_col;
            self.fb[r_m1 + ux + 1] = core_col;
            self.fb[r_m1 + ux + 2] = mid_col;

            self.fb[r_0 + ux - 2] = core_col;
            self.fb[r_0 + ux - 1] = hi_col;
            self.fb[r_0 + ux] = core_col;
            self.fb[r_0 + ux + 1] = core_col;
            self.fb[r_0 + ux + 2] = shd_col;

            self.fb[r_p1 + ux - 2] = mid_col;
            self.fb[r_p1 + ux - 1] = core_col;
            self.fb[r_p1 + ux] = mid_col;
            self.fb[r_p1 + ux + 1] = shd_col;
            self.fb[r_p1 + ux + 2] = shd_col;

            self.fb[r_p2 + ux - 1] = shd_col;
            self.fb[r_p2 + ux] = shd_col;
            self.fb[r_p2 + ux + 1] = shd_col;

            // Extra incandescent outer corona when heavily encircled
            if p.encircle > 0.45 {
                self.fb[r_m2 + ux - 2] = hi_col;
                self.fb[r_m2 + ux + 2] = hi_col;
                self.fb[r_p2 + ux - 2] = core_col;
                self.fb[r_p2 + ux + 2] = core_col;
            }
        }

        // Draw crisp 2x2/3x3 combat & encirclement crush sparks
        for s in sparks {
            if s.life <= 0.0 {
                continue;
            }
            let ix = s.x as i32;
            let iy = s.y as i32;
            if ix < 2 || ix >= (FB_W as i32 - 2) || iy < 2 || iy >= (FB_H as i32 - 2) {
                continue;
            }
            let ux = ix as usize;
            let uy = iy as usize;
            let col = s.color;
            let row = uy * FB_W;
            self.fb[row + ux] = col;
            if s.life > s.max_life * 0.35 {
                self.fb[row + ux + 1] = col;
                self.fb[(uy + 1) * FB_W + ux] = col;
                self.fb[(uy + 1) * FB_W + ux + 1] = col;
            }
        }
    }
}

#[inline]
fn grain_rgb(owner: u8, grain_var: u8, is_team_mode: bool) -> (u32, u32, u32) {
    let v = (grain_var as i32 - 128) >> 3; // -16..+15 brightness jitter
    let (br, bg, bb): (i32, i32, i32) = if is_team_mode {
        // Team Sun (Gold + Warm Amber-Coral) vs Team Tide (Electric Cyan + Bright Violet)
        match owner & 3 {
            0 => (246, 192, 56),  // Sun Gold
            1 => (52, 214, 246),  // Tide Cyan
            2 => (248, 124, 52),  // Sun Amber
            _ => (160, 128, 255), // Tide Violet
        }
    } else {
        // FFA / 1v1 high-contrast jewel-sand palette
        match owner & 3 {
            0 => (248, 194, 58),  // P1: Dune Gold
            1 => (244, 74, 92),   // P2: Crimson Spice
            2 => (52, 216, 246),  // P3: Oasis Cyan
            _ => (78, 232, 132),  // P4: Jade Viper
        }
    };
    (
        (br + v).clamp(0, 255) as u32,
        (bg + v).clamp(0, 255) as u32,
        (bb + v).clamp(0, 255) as u32,
    )
}
