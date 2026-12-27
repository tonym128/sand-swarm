use crate::maps::{Obstacle, ARENA_H, ARENA_W};
use crate::physics::Particle;

#[derive(Clone, Copy)]
pub struct AiBrain {
    pub phase_timer: f32,
    pub flank_sign: f32, // +1.0 or -1.0 orbit direction
    pub mode: u8,        // 0 = flank/wrap, 1 = collapse/crush, 2 = gather/slide, 3 = direct push
    pub target_x: f32,
    pub target_y: f32,
    pub personality: f32, // 0.0..1.0 aggression/orbit variance
}

impl AiBrain {
    pub fn new(slot: usize) -> Self {
        Self {
            phase_timer: 0.4 + (slot as f32) * 0.35,
            flank_sign: if slot % 2 == 0 { 1.0 } else { -1.0 },
            mode: 0,
            target_x: ARENA_W * 0.5,
            target_y: ARENA_H * 0.5,
            personality: 0.25 + (slot as f32) * 0.22,
        }
    }
}

pub struct PlayerSummary {
    pub count: u32,
    pub cx: f32,
    pub cy: f32,
    pub spread: f32,
}

/// Smart flanking & encirclement AI.
/// Moves ONLY the player's cursor (particles still strictly follow direct cursor pull!).
pub fn update_ai(
    slot: usize,
    team: u8,
    difficulty: u8, // 0 = Scout (Easy), 1 = Tactician (Med), 2 = Warlord (Hard)
    player_count: usize,
    teams: &[u8; 4],
    summaries: &[PlayerSummary; 4],
    obstacles: &[Obstacle],
    brain: &mut AiBrain,
    cursor: &mut (f32, f32),
    dt: f32,
    time: f32,
) {
    let my = &summaries[slot];
    if my.count == 0 {
        return;
    }

    // Choose target enemy: nearest alive enemy (or slightly weakened enemy in FFA)
    let mut best_enemy = None;
    let mut best_score = f32::MAX;
    for e in 0..player_count {
        if teams[e] == team || summaries[e].count == 0 {
            continue;
        }
        let dx = summaries[e].cx - my.cx;
        let dy = summaries[e].cy - my.cy;
        let dist = (dx * dx + dy * dy).sqrt();
        // Prefer closer enemies, slight bonus for finishing smaller clusters
        let score = dist + (summaries[e].count as f32) * 0.08;
        if score < best_score {
            best_score = score;
            best_enemy = Some(e);
        }
    }

    let Some(enemy_idx) = best_enemy else {
        return;
    };
    let enemy = &summaries[enemy_idx];

    brain.phase_timer -= dt;
    let dx = enemy.cx - my.cx;
    let dy = enemy.cy - my.cy;
    let dist = (dx * dx + dy * dy).sqrt().max(1.0);
    let nx = dx / dist;
    let ny = dy / dist;

    // Decide tactical phase transitions
    if brain.phase_timer <= 0.0 {
        let diff_aggr = match difficulty {
            0 => 0.45,
            1 => 0.80,
            _ => 1.15,
        };

        if my.spread > 115.0 && dist > 110.0 {
            // Consolidate scattered sand before pushing
            brain.mode = 2;
            brain.phase_timer = 0.85;
        } else if dist < 95.0 && my.count >= enemy.count * 8 / 10 {
            // Close enough to sweep around & collapse!
            brain.mode = if brain.mode == 0 { 1 } else { 0 };
            brain.phase_timer = if brain.mode == 1 { 1.15 } else { 1.4 / diff_aggr };
            if brain.mode == 0 {
                brain.flank_sign = -brain.flank_sign;
            }
        } else if my.count > enemy.count * 13 / 10 && difficulty >= 1 {
            // Overwhelming advantage: alternate flank-wrap and direct crush
            brain.mode = if brain.mode == 3 { 0 } else { 3 };
            brain.phase_timer = 1.25;
        } else {
            // Standard flanking arc around enemy cluster
            brain.mode = 0;
            brain.phase_timer = 1.6 + brain.personality * 0.6;
            if ((time * 1.7 + slot as f32).sin()) > 0.65 {
                brain.flank_sign = -brain.flank_sign;
            }
        }
    }

    // Compute desired cursor target based on tactical mode
    let perp_x = -ny * brain.flank_sign;
    let perp_y = nx * brain.flank_sign;

    let (mut tx, mut ty) = match brain.mode {
        // Mode 0: Flank & Wrap — orbit past the enemy's flank to encircle them from behind
        0 => {
            let orbit_rad = match difficulty {
                0 => 105.0,
                1 => 78.0,
                _ => 64.0,
            };
            let sweep = (time * (1.35 + brain.personality * 0.5) + slot as f32).sin() * 0.45;
            let wrap_x = enemy.cx + (nx * (0.45 + sweep) + perp_x * 0.95) * orbit_rad;
            let wrap_y = enemy.cy + (ny * (0.45 + sweep) + perp_y * 0.95) * orbit_rad;
            (wrap_x, wrap_y)
        }
        // Mode 1: Collapse & Crush — tighten directly onto the enemy centroid to squeeze!
        1 => {
            let lead = 18.0;
            (enemy.cx + perp_x * lead * (time * 3.0).cos(), enemy.cy + perp_y * lead * (time * 3.0).sin())
        }
        // Mode 2: Gather / Slide around obstacle
        2 => {
            (my.cx + nx * 65.0 + perp_x * 55.0, my.cy + ny * 65.0 + perp_y * 55.0)
        }
        // Mode 3: Direct aggressive push
        _ => (enemy.cx + nx * 24.0, enemy.cy + ny * 24.0),
    };

    // If an obstacle sits right between AI sand and its target, bias cursor laterally
    // so the AI's sand physically slides around the obstacle rather than stalling forever.
    let mid_x = (my.cx + tx) * 0.5;
    let mid_y = (my.cy + ty) * 0.5;
    for obs in obstacles {
        if obs.is_near(mid_x, mid_y, 26.0) {
            tx += perp_x * 78.0;
            ty += perp_y * 78.0;
            break;
        }
    }

    // Clamp target inside arena bounds
    tx = tx.clamp(38.0, ARENA_W - 38.0);
    ty = ty.clamp(38.0, ARENA_H - 38.0);

    brain.target_x = tx;
    brain.target_y = ty;

    // Smooth cursor steering speed by difficulty
    let cursor_speed = match difficulty {
        0 => 220.0,
        1 => 350.0,
        _ => 480.0,
    };
    let cdx = tx - cursor.0;
    let cdy = ty - cursor.1;
    let cdist = (cdx * cdx + cdy * cdy).sqrt();
    if cdist > 1.0 {
        let step = (cursor_speed * dt).min(cdist);
        cursor.0 = (cursor.0 + (cdx / cdist) * step).clamp(24.0, ARENA_W - 24.0);
        cursor.1 = (cursor.1 + (cdy / cdist) * step).clamp(24.0, ARENA_H - 24.0);
    }
}

pub fn compute_summaries(particles: &[Particle], count: usize) -> [PlayerSummary; 4] {
    let mut sx = [0.0f32; 4];
    let mut sy = [0.0f32; 4];
    let mut cnt = [0u32; 4];

    for i in 0..count {
        let p = &particles[i];
        if p.alive != 0 {
            let o = (p.owner & 3) as usize;
            sx[o] += p.x;
            sy[o] += p.y;
            cnt[o] += 1;
        }
    }

    let mut out = [
        PlayerSummary { count: 0, cx: ARENA_W * 0.5, cy: ARENA_H * 0.5, spread: 0.0 },
        PlayerSummary { count: 0, cx: ARENA_W * 0.5, cy: ARENA_H * 0.5, spread: 0.0 },
        PlayerSummary { count: 0, cx: ARENA_W * 0.5, cy: ARENA_H * 0.5, spread: 0.0 },
        PlayerSummary { count: 0, cx: ARENA_W * 0.5, cy: ARENA_H * 0.5, spread: 0.0 },
    ];
    for o in 0..4 {
        if cnt[o] > 0 {
            out[o].count = cnt[o];
            out[o].cx = sx[o] / cnt[o] as f32;
            out[o].cy = sy[o] / cnt[o] as f32;
        }
    }

    // Compute mean radial spread for consolidation logic
    let mut rad_acc = [0.0f32; 4];
    for i in 0..count {
        let p = &particles[i];
        if p.alive != 0 {
            let o = (p.owner & 3) as usize;
            let dx = p.x - out[o].cx;
            let dy = p.y - out[o].cy;
            rad_acc[o] += (dx * dx + dy * dy).sqrt();
        }
    }
    for o in 0..4 {
        if cnt[o] > 0 {
            out[o].spread = rad_acc[o] / cnt[o] as f32;
        }
    }
    out
}
