// Arena & obstacle definitions for Dune Tactics R3 (7 distinct 16:9 widescreen tactical maps)

pub const ARENA_W: f32 = 1120.0;
pub const ARENA_H: f32 = 630.0;
pub const MAX_OBSTACLES: usize = 24;
pub const NUM_MAPS: u32 = 7;

#[derive(Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum ObstacleKind {
    Circle = 0,
    Rect = 1,
}

#[derive(Clone, Copy)]
pub struct Obstacle {
    pub kind: ObstacleKind,
    pub x: f32,
    pub y: f32,
    pub hx: f32,
    pub hy: f32,
    pub angle: f32,
    pub cos_a: f32,
    pub sin_a: f32,
}

impl Obstacle {
    pub const fn circle(x: f32, y: f32, r: f32) -> Self {
        Self {
            kind: ObstacleKind::Circle,
            x,
            y,
            hx: r,
            hy: r,
            angle: 0.0,
            cos_a: 1.0,
            sin_a: 0.0,
        }
    }

    pub fn rect(x: f32, y: f32, w: f32, h: f32, angle_deg: f32) -> Self {
        let a = angle_deg * core::f32::consts::PI / 180.0;
        Self {
            kind: ObstacleKind::Rect,
            x,
            y,
            hx: w * 0.5,
            hy: h * 0.5,
            angle: a,
            cos_a: a.cos(),
            sin_a: a.sin(),
        }
    }

    #[inline]
    pub fn collide(&self, px: f32, py: f32, pr: f32) -> Option<(f32, f32, f32)> {
        match self.kind {
            ObstacleKind::Circle => {
                let dx = px - self.x;
                let dy = py - self.y;
                let min_d = self.hx + pr;
                let d2 = dx * dx + dy * dy;
                if d2 < min_d * min_d {
                    let d = d2.sqrt();
                    if d > 1e-4 {
                        Some((dx / d, dy / d, min_d - d))
                    } else {
                        Some((1.0, 0.0, min_d))
                    }
                } else {
                    None
                }
            }
            ObstacleKind::Rect => {
                let dx = px - self.x;
                let dy = py - self.y;
                let lx = dx * self.cos_a + dy * self.sin_a;
                let ly = -dx * self.sin_a + dy * self.cos_a;

                let cx = lx.clamp(-self.hx, self.hx);
                let cy = ly.clamp(-self.hy, self.hy);

                let ox = lx - cx;
                let oy = ly - cy;
                let d2 = ox * ox + oy * oy;

                if d2 > 1e-6 {
                    if d2 < pr * pr {
                        let d = d2.sqrt();
                        let lnx = ox / d;
                        let lny = oy / d;
                        let wnx = lnx * self.cos_a - lny * self.sin_a;
                        let wny = lnx * self.sin_a + lny * self.cos_a;
                        Some((wnx, wny, pr - d))
                    } else {
                        None
                    }
                } else {
                    let pen_x = self.hx - lx.abs();
                    let pen_y = self.hy - ly.abs();
                    let (lnx, lny, pen) = if pen_x < pen_y {
                        (if lx >= 0.0 { 1.0 } else { -1.0 }, 0.0, pen_x + pr)
                    } else {
                        (0.0, if ly >= 0.0 { 1.0 } else { -1.0 }, pen_y + pr)
                    };
                    let wnx = lnx * self.cos_a - lny * self.sin_a;
                    let wny = lnx * self.sin_a + lny * self.cos_a;
                    Some((wnx, wny, pen))
                }
            }
        }
    }

    /// Signed distance to obstacle surface — used ONCE at map bake time for soft directional shadows.
    #[inline]
    pub fn sdf(&self, px: f32, py: f32) -> f32 {
        match self.kind {
            ObstacleKind::Circle => {
                let dx = px - self.x;
                let dy = py - self.y;
                (dx * dx + dy * dy).sqrt() - self.hx
            }
            ObstacleKind::Rect => {
                let dx = px - self.x;
                let dy = py - self.y;
                let lx = (dx * self.cos_a + dy * self.sin_a).abs() - self.hx;
                let ly = (-dx * self.sin_a + dy * self.cos_a).abs() - self.hy;
                let ox = lx.max(0.0);
                let oy = ly.max(0.0);
                (ox * ox + oy * oy).sqrt() + lx.max(ly).min(0.0)
            }
        }
    }

    #[inline]
    pub fn is_near(&self, px: f32, py: f32, margin: f32) -> bool {
        self.collide(px, py, margin).is_some()
    }
}

pub fn load_map(map_id: u32, out: &mut Vec<Obstacle>) {
    out.clear();
    match map_id % NUM_MAPS {
        // 0: Pillars of Arrakis — Classic symmetrical monoliths + central ring
        0 => {
            out.push(Obstacle::circle(560.0, 315.0, 48.0));
            out.push(Obstacle::circle(330.0, 185.0, 38.0));
            out.push(Obstacle::circle(790.0, 185.0, 38.0));
            out.push(Obstacle::circle(330.0, 445.0, 38.0));
            out.push(Obstacle::circle(790.0, 445.0, 38.0));
            out.push(Obstacle::rect(560.0, 108.0, 126.0, 22.0, 0.0));
            out.push(Obstacle::rect(560.0, 522.0, 126.0, 22.0, 0.0));
        }
        // 1: The Twin Gates — Central canyon wall with 2 choke passes & flanking pillars
        1 => {
            out.push(Obstacle::rect(560.0, 315.0, 34.0, 175.0, 0.0));
            out.push(Obstacle::rect(560.0, 62.0, 34.0, 124.0, 0.0));
            out.push(Obstacle::rect(560.0, 568.0, 34.0, 124.0, 0.0));
            out.push(Obstacle::circle(305.0, 315.0, 42.0));
            out.push(Obstacle::circle(815.0, 315.0, 42.0));
            out.push(Obstacle::rect(420.0, 170.0, 82.0, 22.0, -32.0));
            out.push(Obstacle::rect(700.0, 460.0, 82.0, 22.0, -32.0));
        }
        // 2: Spiral Citadel — Pinwheel dune walls encouraging sweeping encirclements
        2 => {
            out.push(Obstacle::rect(560.0, 200.0, 176.0, 24.0, 22.0));
            out.push(Obstacle::rect(560.0, 430.0, 176.0, 24.0, 22.0));
            out.push(Obstacle::rect(385.0, 315.0, 24.0, 155.0, 22.0));
            out.push(Obstacle::rect(735.0, 315.0, 24.0, 155.0, 22.0));
            out.push(Obstacle::circle(220.0, 150.0, 30.0));
            out.push(Obstacle::circle(900.0, 480.0, 30.0));
            out.push(Obstacle::circle(900.0, 150.0, 30.0));
            out.push(Obstacle::circle(220.0, 480.0, 30.0));
        }
        // 3: Crossfire Canyon — Diagonal barrier ribs for anvil-and-hammer pins
        3 => {
            out.push(Obstacle::rect(365.0, 205.0, 175.0, 24.0, 35.0));
            out.push(Obstacle::rect(755.0, 425.0, 175.0, 24.0, 35.0));
            out.push(Obstacle::rect(755.0, 205.0, 175.0, 24.0, -35.0));
            out.push(Obstacle::rect(365.0, 425.0, 175.0, 24.0, -35.0));
            out.push(Obstacle::circle(560.0, 315.0, 35.0));
        }
        // 4: Broken Monoliths — Asymmetric desert ruins with tactical pockets
        4 => {
            out.push(Obstacle::rect(480.0, 245.0, 145.0, 26.0, -18.0));
            out.push(Obstacle::rect(655.0, 390.0, 150.0, 26.0, 15.0));
            out.push(Obstacle::circle(285.0, 220.0, 36.0));
            out.push(Obstacle::circle(835.0, 415.0, 36.0));
            out.push(Obstacle::circle(345.0, 475.0, 44.0));
            out.push(Obstacle::circle(775.0, 155.0, 44.0));
            out.push(Obstacle::rect(565.0, 520.0, 110.0, 22.0, -12.0));
            out.push(Obstacle::rect(555.0, 110.0, 110.0, 22.0, 12.0));
        }
        // 5: The Twin Caldera — Dual stone crater basins built for anvil traps
        5 => {
            out.push(Obstacle::rect(385.0, 225.0, 118.0, 22.0, -28.0));
            out.push(Obstacle::rect(385.0, 405.0, 118.0, 22.0, 28.0));
            out.push(Obstacle::circle(292.0, 315.0, 26.0));
            out.push(Obstacle::rect(735.0, 225.0, 118.0, 22.0, 28.0));
            out.push(Obstacle::rect(735.0, 405.0, 118.0, 22.0, -28.0));
            out.push(Obstacle::circle(828.0, 315.0, 26.0));
            out.push(Obstacle::circle(560.0, 150.0, 32.0));
            out.push(Obstacle::circle(560.0, 480.0, 32.0));
        }
        // 6: The Sun Dial — Championship radial spokes & open central amphitheater
        _ => {
            out.push(Obstacle::rect(560.0, 145.0, 24.0, 120.0, 0.0));
            out.push(Obstacle::rect(560.0, 485.0, 24.0, 120.0, 0.0));
            out.push(Obstacle::rect(345.0, 315.0, 125.0, 24.0, 0.0));
            out.push(Obstacle::rect(775.0, 315.0, 125.0, 24.0, 0.0));
            out.push(Obstacle::circle(395.0, 175.0, 28.0));
            out.push(Obstacle::circle(725.0, 175.0, 28.0));
            out.push(Obstacle::circle(395.0, 455.0, 28.0));
            out.push(Obstacle::circle(725.0, 455.0, 28.0));
        }
    }
}

pub fn spawn_positions(player_count: usize) -> [(f32, f32); 4] {
    match player_count {
        2 => [
            (145.0, 315.0),
            (975.0, 315.0),
            (560.0, 105.0),
            (560.0, 525.0),
        ],
        3 => [
            (150.0, 495.0),
            (970.0, 495.0),
            (560.0, 115.0),
            (560.0, 525.0),
        ],
        _ => [
            (145.0, 135.0),
            (975.0, 495.0),
            (975.0, 135.0),
            (145.0, 495.0),
        ],
    }
}
