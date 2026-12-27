// Arena & obstacle definitions for Dune Tactics (6 distinct tactical maps)

pub const ARENA_W: f32 = 960.0;
pub const ARENA_H: f32 = 600.0;
pub const MAX_OBSTACLES: usize = 24;
pub const NUM_MAPS: u32 = 6;

#[derive(Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum ObstacleKind {
    Circle = 0,
    Rect = 1,
}

#[derive(Clone, Copy)]
pub struct Obstacle {
    pub kind: ObstacleKind,
    pub x: f32,      // center x
    pub y: f32,      // center y
    pub hx: f32,     // radius (Circle) or half-width (Rect)
    pub hy: f32,     // unused (Circle) or half-height (Rect)
    pub angle: f32,  // rotation radians (Rect)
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

    /// Push a point (px, py) with particle radius `pr` out of this obstacle.
    /// Returns Some((nx, ny, penetration)) if colliding.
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

    /// Signed distance to obstacle surface (negative inside) — used ONCE at map bake time
    /// to pre-render soft directional desert shadows onto the static floor!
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
            out.push(Obstacle::circle(480.0, 300.0, 44.0));
            out.push(Obstacle::circle(285.0, 175.0, 36.0));
            out.push(Obstacle::circle(675.0, 175.0, 36.0));
            out.push(Obstacle::circle(285.0, 425.0, 36.0));
            out.push(Obstacle::circle(675.0, 425.0, 36.0));
            out.push(Obstacle::rect(480.0, 105.0, 110.0, 22.0, 0.0));
            out.push(Obstacle::rect(480.0, 495.0, 110.0, 22.0, 0.0));
        }
        // 1: The Twin Gates — Central canyon wall with 2 choke passes & flanking pillars
        1 => {
            out.push(Obstacle::rect(480.0, 300.0, 32.0, 165.0, 0.0));
            out.push(Obstacle::rect(480.0, 58.0, 32.0, 116.0, 0.0));
            out.push(Obstacle::rect(480.0, 542.0, 32.0, 116.0, 0.0));
            out.push(Obstacle::circle(260.0, 300.0, 40.0));
            out.push(Obstacle::circle(700.0, 300.0, 40.0));
            out.push(Obstacle::rect(355.0, 160.0, 74.0, 22.0, -32.0));
            out.push(Obstacle::rect(605.0, 440.0, 74.0, 22.0, -32.0));
        }
        // 2: Spiral Citadel — Pinwheel dune walls encouraging sweeping encirclements
        2 => {
            out.push(Obstacle::rect(480.0, 195.0, 155.0, 24.0, 22.0));
            out.push(Obstacle::rect(480.0, 405.0, 155.0, 24.0, 22.0));
            out.push(Obstacle::rect(330.0, 300.0, 24.0, 145.0, 22.0));
            out.push(Obstacle::rect(630.0, 300.0, 24.0, 145.0, 22.0));
            out.push(Obstacle::circle(195.0, 145.0, 28.0));
            out.push(Obstacle::circle(765.0, 455.0, 28.0));
            out.push(Obstacle::circle(765.0, 145.0, 28.0));
            out.push(Obstacle::circle(195.0, 455.0, 28.0));
        }
        // 3: Crossfire Canyon — Diagonal barrier ribs for anvil-and-hammer pins
        3 => {
            out.push(Obstacle::rect(310.0, 200.0, 155.0, 24.0, 35.0));
            out.push(Obstacle::rect(650.0, 400.0, 155.0, 24.0, 35.0));
            out.push(Obstacle::rect(650.0, 200.0, 155.0, 24.0, -35.0));
            out.push(Obstacle::rect(310.0, 400.0, 155.0, 24.0, -35.0));
            out.push(Obstacle::circle(480.0, 300.0, 32.0));
        }
        // 4: Broken Monoliths — Asymmetric desert ruins with tactical pockets
        4 => {
            out.push(Obstacle::rect(410.0, 235.0, 130.0, 26.0, -18.0));
            out.push(Obstacle::rect(565.0, 370.0, 135.0, 26.0, 15.0));
            out.push(Obstacle::circle(245.0, 210.0, 35.0));
            out.push(Obstacle::circle(715.0, 395.0, 35.0));
            out.push(Obstacle::circle(300.0, 455.0, 42.0));
            out.push(Obstacle::circle(660.0, 150.0, 42.0));
            out.push(Obstacle::rect(485.0, 495.0, 95.0, 22.0, -12.0));
            out.push(Obstacle::rect(475.0, 105.0, 95.0, 22.0, 12.0));
        }
        // 5: The Twin Caldera — Dual stone crater pockets built for high-stakes anvil traps!
        _ => {
            // Left caldera arcs
            out.push(Obstacle::rect(330.0, 215.0, 105.0, 22.0, -28.0));
            out.push(Obstacle::rect(330.0, 385.0, 105.0, 22.0, 28.0));
            out.push(Obstacle::circle(250.0, 300.0, 24.0));
            // Right caldera arcs
            out.push(Obstacle::rect(630.0, 215.0, 105.0, 22.0, 28.0));
            out.push(Obstacle::rect(630.0, 385.0, 105.0, 22.0, -28.0));
            out.push(Obstacle::circle(710.0, 300.0, 24.0));
            // Center keystone pillars
            out.push(Obstacle::circle(480.0, 145.0, 30.0));
            out.push(Obstacle::circle(480.0, 455.0, 30.0));
        }
    }
}

pub fn spawn_positions(player_count: usize) -> [(f32, f32); 4] {
    match player_count {
        2 => [
            (130.0, 300.0),
            (830.0, 300.0),
            (480.0, 100.0),
            (480.0, 500.0),
        ],
        3 => [
            (135.0, 470.0),
            (825.0, 470.0),
            (480.0, 110.0),
            (480.0, 500.0),
        ],
        _ => [
            (130.0, 130.0),
            (830.0, 470.0),
            (830.0, 130.0),
            (130.0, 470.0),
        ],
    }
}
