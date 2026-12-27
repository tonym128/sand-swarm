use crate::physics::{Particle, Spark, MAX_SPARKS};

pub const FB_W: usize = 960;
pub const FB_H: usize = 600;
pub const FB_LEN: usize = FB_W * FB_H;

/// Ultra-fast WASM RGBA32 framebuffer renderer.
/// Renders desert floor texture, fading sand trails, shaded 3x3 grains,
/// unmistakable incandescent encirclement glow, and combat sparks.
pub struct Renderer {
    pub bg: Vec<u32>,
    pub fb: Vec<u32>,
}

impl Renderer {
    pub fn new() -> Self {
        let mut bg = vec![0u32; FB_LEN];
        // Bake a subtle, warm-obsidian desert slate arena floor with subtle dune ripples
        for y in 0..FB_H {
            for x in 0..FB_W {
                let fx = x as f32;
                let fy = y as f32;
                // Subtle tactical dune contour waves
                let wave = (fx * 0.018 + fy * 0.012).sin() * 0.5 + (fx * 0.007 - fy * 0.022).cos() * 0.5;
                // Soft vignette toward edges
                let vx = (fx / FB_W as f32 - 0.5) * 2.0;
                let vy = (fy / FB_H as f32 - 0.5) * 2.0;
                let vig = (1.0 - (vx * vx + vy * vy) * 0.24).clamp(0.65, 1.0);
                // Subtle tactical grid lines every 60px
                let grid_hit = (x % 60 == 0) || (y % 60 == 0);
                let grid_boost = if grid_hit { 6.0 } else { 0.0 };

                let base_r = (24.0 + wave * 3.5 + grid_boost) * vig;
                let base_g = (22.0 + wave * 3.0 + grid_boost) * vig;
                let base_b = (28.0 + wave * 4.0 + grid_boost) * vig;

                let r = base_r.clamp(0.0, 255.0) as u32;
                let g = base_g.clamp(0.0, 255.0) as u32;
                let b = base_b.clamp(0.0, 255.0) as u32;
                bg[y * FB_W + x] = 0xFF00_0000 | (b << 16) | (g << 8) | r;
            }
        }
        let fb = bg.clone();
        Self { bg, fb }
    }

    pub fn clear_to_bg(&mut self) {
        self.fb.copy_from_slice(&self.bg);
    }

    pub fn render(&mut self, particles: &[Particle], count: usize, sparks: &[Spark; MAX_SPARKS], is_team_mode: bool) {
        // Blend previous frame toward background for crisp subtle sand trails (~68% decay per frame)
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
                // 3/4 bg + 1/4 prev => sleek ephemeral sand motion blur
                let nr = (br * 3 + cr) >> 2;
                let ng = (bgc * 3 + cg) >> 2;
                let nb = (bb * 3 + cb) >> 2;
                self.fb[i] = 0xFF00_0000 | (nb << 16) | (ng << 8) | nr;
            }
        }

        // Draw sand grains as shaded 3x3 rounded-plus kernels
        for i in 0..count {
            let p = &particles[i];
            if p.alive == 0 {
                continue;
            }
            let ix = p.x as i32;
            let iy = p.y as i32;
            if ix < 2 || ix >= (FB_W as i32 - 2) || iy < 2 || iy >= (FB_H as i32 - 2) {
                continue;
            }

            let (mut r, mut g, mut b) = grain_rgb(p.owner, p.grain_var, is_team_mode);

            // Damage flash
            if p.flash > 0.05 {
                let f = p.flash * 0.55;
                r = (r as f32 + (255.0 - r as f32) * f) as u32;
                g = (g as f32 + (255.0 - g as f32) * f) as u32;
                b = (b as f32 + (255.0 - b as f32) * f) as u32;
            }

            // Unmistakable encirclement pressure heat-glow (incandescent white-amber core)
            if p.encircle > 0.22 {
                let e = ((p.encircle - 0.22) * 1.35).clamp(0.0, 1.0);
                r = (r as f32 + (255.0 - r as f32) * e) as u32;
                g = (g as f32 + (245.0 - g as f32) * e) as u32;
                b = (b as f32 + (215.0 - b as f32) * e) as u32;
            }

            let core_col = 0xFF00_0000 | (b << 16) | (g << 8) | r;
            // Slightly darker rim for tactile 3D granular depth
            let rim_col = 0xFF00_0000
                | (((b * 3) >> 2) << 16)
                | (((g * 3) >> 2) << 8)
                | ((r * 3) >> 2);

            let ux = ix as usize;
            let uy = iy as usize;
            let row0 = (uy - 1) * FB_W;
            let row1 = uy * FB_W;
            let row2 = (uy + 1) * FB_W;

            // Cross + core (5 pixels + top-left specular highlight)
            self.fb[row0 + ux] = rim_col;
            self.fb[row1 + ux - 1] = rim_col;
            self.fb[row1 + ux] = core_col;
            self.fb[row1 + ux + 1] = rim_col;
            self.fb[row2 + ux] = rim_col;

            // Extra bright halo when strongly encircled
            if p.encircle > 0.45 {
                self.fb[row0 + ux - 1] = core_col;
                self.fb[row0 + ux + 1] = core_col;
                self.fb[row2 + ux - 1] = core_col;
                self.fb[row2 + ux + 1] = core_col;
            }
        }

        // Draw combat & encirclement crush sparks
        for s in sparks {
            if s.life <= 0.0 {
                continue;
            }
            let ix = s.x as i32;
            let iy = s.y as i32;
            if ix < 1 || ix >= (FB_W as i32 - 1) || iy < 1 || iy >= (FB_H as i32 - 1) {
                continue;
            }
            let ux = ix as usize;
            let uy = iy as usize;
            let col = s.color;
            self.fb[uy * FB_W + ux] = col;
            if s.life > s.max_life * 0.45 {
                self.fb[uy * FB_W + ux + 1] = col;
                self.fb[(uy + 1) * FB_W + ux] = col;
            }
        }
    }
}

#[inline]
fn grain_rgb(owner: u8, grain_var: u8, is_team_mode: bool) -> (u32, u32, u32) {
    let v = (grain_var as i32 - 128) >> 3; // -16..+15 brightness jitter
    let (br, bg, bb): (i32, i32, i32) = if is_team_mode {
        // Team Sun (0: Gold, 2: Warm Amber-Orange) vs Team Tide (1: Electric Cyan, 3: Deep Violet-Blue)
        match owner & 3 {
            0 => (248, 194, 62),  // Sun Gold
            1 => (56, 214, 242),  // Tide Cyan
            2 => (245, 130, 56),  // Sun Amber
            _ => (154, 128, 252), // Tide Violet
        }
    } else {
        // FFA / 1v1 high-contrast faction palette
        match owner & 3 {
            0 => (248, 194, 62),  // P1: Dune Gold
            1 => (242, 78, 94),   // P2: Crimson Spice
            2 => (56, 214, 242),  // P3: Oasis Cyan
            _ => (82, 228, 132),  // P4: Jade Viper
        }
    };
    (
        (br + v).clamp(0, 255) as u32,
        (bg + v).clamp(0, 255) as u32,
        (bb + v).clamp(0, 255) as u32,
    )
}
