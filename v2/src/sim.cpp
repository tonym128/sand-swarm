#include <cmath>
#include <cstdint>
#include <cstring>
#include <algorithm>
#include <emscripten/emscripten.h>

namespace {

constexpr float WORLD_W = 1280.0f;
constexpr float WORLD_H = 720.0f;
constexpr float TOP_MARGIN = 64.0f; // Clean safe-zone below the floating top HUD bar
constexpr float SIDE_MARGIN = 12.0f;
constexpr float BOTTOM_MARGIN = 12.0f;

constexpr int MAX_PLAYERS = 4;
constexpr int MAX_GRAINS = 4800;
constexpr int MAX_OBSTACLES = 32;
constexpr int MAX_SPARKS = 1024;
constexpr int MAX_HOTSPOTS = 16;
constexpr int MAX_SHOCKWAVES = 24;

constexpr int GRID_W = 64;
constexpr int GRID_H = 36;
constexpr float CELL_SIZE = 20.0f;
constexpr int GRID_CELLS = GRID_W * GRID_H;

constexpr float PI = 3.14159265358979323846f;
constexpr float TWO_PI = 6.28318530717958647692f;

struct Grain {
    float x, y;
    float vx, vy;
    float z;
    float hp;
    float heat;
    float seed;
    uint8_t owner;
    uint8_t alive;
    uint8_t wallPin;
    uint8_t lastAttacker;
};

struct Obstacle {
    float type;   // 0 = rounded OBB, 1 = circle pillar
    float x, y;
    float hx, hy;
    float angle;
    float height;
    float bevel;
    float cosA, sinA;
};

struct Spark {
    float x, y;
    float vx, vy;
    float life;
    float maxLife;
    float colorIdx;
};

struct Shockwave {
    float x, y;
    float radius;
    float maxRadius;
    float life;
    float maxLife;
    float colorIdx;
};

struct Player {
    float cx, cy;
    float centroidX, centroidY;
    float avgHeat;
    float stuckTimer;
    float flankSign;
    float aiPhase;
    // Round 3: Cooldown-gated Prism Surge (pure direct-pull overdrive, zero pathfinding)
    float surgeEnergy;     // 0.0 .. 1.0
    float surgeCooldown;   // > 0 if overheated
    int surgeWanted;       // input flag from human or AI
    int surgeActive;       // 1 if currently surging
    int aliveCount;
    int initialCount;
    int kills;
    int encirclementKills;
    int team;
    int isAI;
    int aiDifficulty;
    int active;
    int eliminated;
};

Grain g_grains[MAX_GRAINS];
int g_grainCount = 0;

Obstacle g_obstacles[MAX_OBSTACLES];
int g_obstacleCount = 0;

Spark g_sparks[MAX_SPARKS];
int g_sparkCursor = 0;

Shockwave g_shockwaves[MAX_SHOCKWAVES];
int g_shockCursor = 0;

Player g_players[MAX_PLAYERS];

int g_cellHead[GRID_CELLS];
int g_grainNext[MAX_GRAINS];

// Flat export buffers for zero-copy JS / WebGL2 reads
float g_renderGrains[MAX_GRAINS * 8];
int g_renderGrainCount = 0;

float g_renderSparks[MAX_SPARKS * 6];
int g_renderSparkCount = 0;

float g_renderShockwaves[MAX_SHOCKWAVES * 5];
int g_renderShockwaveCount = 0;

float g_renderObstacles[MAX_OBSTACLES * 8];

// Hotspots: 6 floats [x, y, radius, intensity, maxMult, wallPinned]
float g_hotspots[MAX_HOTSPOTS * 6];
int g_hotspotCount = 0;

// Player export: 14 floats per player
// [0:cx, 1:cy, 2:alive, 3:initial, 4:kills, 5:encKills, 6:team, 7:isAI,
//  8:active, 9:avgHeat, 10:centroidX, 11:centroidY, 12:surgeEnergy, 13:surgeState (0=ready,1=active,-1=overheat)]
float g_playerExport[MAX_PLAYERS * 14];

int g_mode = 0;
int g_arenaId = 0;
float g_matchTime = 0.0f;
float g_maxMatchTime = 150.0f;
int g_winner = -1;
float g_encirclementIntensity = 0.0f;
float g_screenShake = 0.0f;
float g_cameraPunch = 0.0f;
int g_recentKills = 0;
int g_recentEncKills = 0;
int g_anySurgeActive = 0;
float g_shockwaveCooldown = 0.0f;
uint32_t g_rngState = 0x12345678u;

inline uint32_t xorshift32() {
    uint32_t x = g_rngState;
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    g_rngState = x;
    return x;
}

inline float rand01() {
    return (xorshift32() & 0xFFFFFFu) / 16777216.0f;
}

inline float randRange(float a, float b) {
    return a + (b - a) * rand01();
}

inline float clampf(float v, float lo, float hi) {
    return v < lo ? lo : (v > hi ? hi : v);
}

inline int popcount8(uint8_t m) {
    int c = 0;
    while (m) {
        c += (m & 1);
        m >>= 1;
    }
    return c;
}

void addObstacleBox(float x, float y, float hx, float hy, float angleDeg, float height, float bevel = 8.0f) {
    if (g_obstacleCount >= MAX_OBSTACLES) return;
    Obstacle& o = g_obstacles[g_obstacleCount++];
    o.type = 0.0f;
    o.x = x;
    o.y = y;
    o.hx = hx;
    o.hy = hy;
    o.angle = angleDeg * (PI / 180.0f);
    o.height = height;
    o.bevel = bevel;
    o.cosA = cosf(o.angle);
    o.sinA = sinf(o.angle);
}

void addObstacleCircle(float x, float y, float r, float height) {
    if (g_obstacleCount >= MAX_OBSTACLES) return;
    Obstacle& o = g_obstacles[g_obstacleCount++];
    o.type = 1.0f;
    o.x = x;
    o.y = y;
    o.hx = r;
    o.hy = r;
    o.angle = 0.0f;
    o.height = height;
    o.bevel = r;
    o.cosA = 1.0f;
    o.sinA = 0.0f;
}

void spawnShockwave(float x, float y, float maxRadius, float duration, float colorIdx) {
    Shockwave& sw = g_shockwaves[g_shockCursor];
    g_shockCursor = (g_shockCursor + 1) % MAX_SHOCKWAVES;
    sw.x = x;
    sw.y = y;
    sw.radius = 12.0f;
    sw.maxRadius = maxRadius;
    sw.life = duration;
    sw.maxLife = duration;
    sw.colorIdx = colorIdx;
}

void spawnSpark(float x, float y, float vx, float vy, float life, float colorIdx) {
    Spark& s = g_sparks[g_sparkCursor];
    g_sparkCursor = (g_sparkCursor + 1) % MAX_SPARKS;
    s.x = x;
    s.y = y;
    s.vx = vx;
    s.vy = vy;
    s.life = life;
    s.maxLife = life;
    s.colorIdx = colorIdx;
}

// Center of playable safe zone: x=640, y=386 (since playable y is [64, 708])
void buildArena(int arenaId) {
    g_obstacleCount = 0;
    g_arenaId = arenaId % 7;
    if (g_arenaId < 0) g_arenaId = 0;

    constexpr float CY = 386.0f;

    switch (g_arenaId) {
        case 0: // Prism Split
            addObstacleBox(640.0f, CY, 60.0f, 60.0f, 45.0f, 46.0f, 10.0f);
            addObstacleCircle(380.0f, 245.0f, 35.0f, 36.0f);
            addObstacleCircle(900.0f, 527.0f, 35.0f, 36.0f);
            addObstacleCircle(380.0f, 527.0f, 29.0f, 32.0f);
            addObstacleCircle(900.0f, 245.0f, 29.0f, 32.0f);
            addObstacleBox(640.0f, 162.0f, 66.0f, 15.0f, 0.0f, 28.0f, 7.0f);
            addObstacleBox(640.0f, 610.0f, 66.0f, 15.0f, 0.0f, 28.0f, 7.0f);
            break;

        case 1: // Hourglass Gorge
            addObstacleBox(515.0f, 256.0f, 98.0f, 19.0f, 30.0f, 40.0f, 8.0f);
            addObstacleBox(765.0f, 256.0f, 98.0f, 19.0f, -30.0f, 40.0f, 8.0f);
            addObstacleBox(515.0f, 516.0f, 98.0f, 19.0f, -30.0f, 40.0f, 8.0f);
            addObstacleBox(765.0f, 516.0f, 98.0f, 19.0f, 30.0f, 40.0f, 8.0f);
            addObstacleCircle(285.0f, CY, 38.0f, 34.0f);
            addObstacleCircle(995.0f, CY, 38.0f, 34.0f);
            break;

        case 2: // Citadel Ring
            addObstacleBox(515.0f, 272.0f, 74.0f, 16.0f, -36.0f, 42.0f, 7.0f);
            addObstacleBox(765.0f, 272.0f, 74.0f, 16.0f, 36.0f, 42.0f, 7.0f);
            addObstacleBox(515.0f, 500.0f, 74.0f, 16.0f, 36.0f, 42.0f, 7.0f);
            addObstacleBox(765.0f, 500.0f, 74.0f, 16.0f, -36.0f, 42.0f, 7.0f);
            addObstacleCircle(640.0f, CY, 32.0f, 50.0f);
            addObstacleBox(235.0f, CY, 16.0f, 74.0f, 0.0f, 30.0f, 7.0f);
            addObstacleBox(1045.0f, CY, 16.0f, 74.0f, 0.0f, 30.0f, 7.0f);
            break;

        case 3: // Twin Pillars
            addObstacleBox(440.0f, 308.0f, 102.0f, 21.0f, -24.0f, 42.0f, 8.0f);
            addObstacleBox(840.0f, 464.0f, 102.0f, 21.0f, -24.0f, 42.0f, 8.0f);
            addObstacleBox(440.0f, 514.0f, 68.0f, 17.0f, 24.0f, 32.0f, 7.0f);
            addObstacleBox(840.0f, 258.0f, 68.0f, 17.0f, 24.0f, 32.0f, 7.0f);
            addObstacleCircle(640.0f, CY, 28.0f, 44.0f);
            addObstacleCircle(640.0f, 185.0f, 25.0f, 30.0f);
            addObstacleCircle(640.0f, 587.0f, 25.0f, 30.0f);
            break;

        case 4: // Shattered Labyrinth
            addObstacleBox(640.0f, CY, 88.0f, 16.0f, 0.0f, 44.0f, 6.0f);
            addObstacleBox(640.0f, CY, 16.0f, 82.0f, 0.0f, 44.0f, 6.0f);
            addObstacleBox(360.0f, 240.0f, 64.0f, 15.0f, 0.0f, 34.0f, 6.0f);
            addObstacleBox(920.0f, 240.0f, 64.0f, 15.0f, 0.0f, 34.0f, 6.0f);
            addObstacleBox(360.0f, 532.0f, 64.0f, 15.0f, 0.0f, 34.0f, 6.0f);
            addObstacleBox(920.0f, 532.0f, 64.0f, 15.0f, 0.0f, 34.0f, 6.0f);
            addObstacleCircle(330.0f, CY, 27.0f, 36.0f);
            addObstacleCircle(950.0f, CY, 27.0f, 36.0f);
            break;

        case 5: // Prism Crucible
            addObstacleBox(460.0f, CY, 20.0f, 88.0f, 18.0f, 44.0f, 8.0f);
            addObstacleBox(820.0f, CY, 20.0f, 88.0f, -18.0f, 44.0f, 8.0f);
            addObstacleCircle(640.0f, 224.0f, 32.0f, 38.0f);
            addObstacleCircle(640.0f, 548.0f, 32.0f, 38.0f);
            addObstacleBox(265.0f, 240.0f, 52.0f, 15.0f, -35.0f, 30.0f, 6.0f);
            addObstacleBox(1015.0f, 240.0f, 52.0f, 15.0f, 35.0f, 30.0f, 6.0f);
            addObstacleBox(265.0f, 532.0f, 52.0f, 15.0f, 35.0f, 30.0f, 6.0f);
            addObstacleBox(1015.0f, 532.0f, 52.0f, 15.0f, -35.0f, 30.0f, 6.0f);
            break;

        case 6: // Prism Crown (Round 3 Championship Arena!)
            addObstacleBox(640.0f, CY, 44.0f, 44.0f, 45.0f, 52.0f, 9.0f);
            addObstacleBox(485.0f, 260.0f, 62.0f, 15.0f, -45.0f, 36.0f, 6.0f);
            addObstacleBox(795.0f, 260.0f, 62.0f, 15.0f, 45.0f, 36.0f, 6.0f);
            addObstacleBox(485.0f, 512.0f, 62.0f, 15.0f, 45.0f, 36.0f, 6.0f);
            addObstacleBox(795.0f, 512.0f, 62.0f, 15.0f, -45.0f, 36.0f, 6.0f);
            addObstacleCircle(310.0f, CY, 32.0f, 38.0f);
            addObstacleCircle(970.0f, CY, 32.0f, 38.0f);
            addObstacleCircle(640.0f, 182.0f, 24.0f, 32.0f);
            addObstacleCircle(640.0f, 590.0f, 24.0f, 32.0f);
            break;
    }

    for (int i = 0; i < g_obstacleCount; ++i) {
        int base = i * 8;
        g_renderObstacles[base + 0] = g_obstacles[i].type;
        g_renderObstacles[base + 1] = g_obstacles[i].x;
        g_renderObstacles[base + 2] = g_obstacles[i].y;
        g_renderObstacles[base + 3] = g_obstacles[i].hx;
        g_renderObstacles[base + 4] = g_obstacles[i].hy;
        g_renderObstacles[base + 5] = g_obstacles[i].angle;
        g_renderObstacles[base + 6] = g_obstacles[i].height;
        g_renderObstacles[base + 7] = g_obstacles[i].bevel;
    }
}

bool resolveObstacleCollision(float& x, float& y, float& vx, float& vy, float radius) {
    bool hitAny = false;
    for (int i = 0; i < g_obstacleCount; ++i) {
        const Obstacle& o = g_obstacles[i];
        if (o.type > 0.5f) {
            float dx = x - o.x;
            float dy = y - o.y;
            float minDist = o.hx + radius;
            float d2 = dx * dx + dy * dy;
            if (d2 < minDist * minDist) {
                float d = sqrtf(d2);
                float nx = (d > 1e-4f) ? (dx / d) : 1.0f;
                float ny = (d > 1e-4f) ? (dy / d) : 0.0f;
                float pen = minDist - d;
                x += nx * pen;
                y += ny * pen;
                float vn = vx * nx + vy * ny;
                if (vn < 0.0f) {
                    vx -= (1.08f * vn) * nx;
                    vy -= (1.08f * vn) * ny;
                    vx *= 0.96f;
                    vy *= 0.96f;
                }
                hitAny = true;
            }
        } else {
            float dx = x - o.x;
            float dy = y - o.y;
            float lx = dx * o.cosA + dy * o.sinA;
            float ly = -dx * o.sinA + dy * o.cosA;

            float ihx = fmaxf(1.0f, o.hx - o.bevel);
            float ihy = fmaxf(1.0f, o.hy - o.bevel);
            float cx = clampf(lx, -ihx, ihx);
            float cy = clampf(ly, -ihy, ihy);

            float ex = lx - cx;
            float ey = ly - cy;
            float distSq = ex * ex + ey * ey;
            float effR = o.bevel + radius;

            if (distSq < effR * effR) {
                float lnx, lny, pen;
                if (distSq > 1e-6f) {
                    float d = sqrtf(distSq);
                    lnx = ex / d;
                    lny = ey / d;
                    pen = effR - d;
                } else {
                    float px = ihx - fabsf(lx);
                    float py = ihy - fabsf(ly);
                    if (px < py) {
                        lnx = (lx >= 0.0f) ? 1.0f : -1.0f;
                        lny = 0.0f;
                        pen = px + effR;
                    } else {
                        lnx = 0.0f;
                        lny = (ly >= 0.0f) ? 1.0f : -1.0f;
                        pen = py + effR;
                    }
                }
                float wnx = lnx * o.cosA - lny * o.sinA;
                float wny = lnx * o.sinA + lny * o.cosA;
                x += wnx * pen;
                y += wny * pen;
                float vn = vx * wnx + vy * wny;
                if (vn < 0.0f) {
                    vx -= (1.08f * vn) * wnx;
                    vy -= (1.08f * vn) * wny;
                    vx *= 0.96f;
                    vy *= 0.96f;
                }
                hitAny = true;
            }
        }
    }
    return hitAny;
}

bool isEnemy(int pA, int pB) {
    if (pA == pB) return false;
    if (g_mode == 3) {
        return g_players[pA].team != g_players[pB].team;
    }
    return true;
}

bool segmentHitsObstacle(float x0, float y0, float x1, float y1) {
    const int steps = 8;
    for (int s = 1; s < steps; ++s) {
        float t = static_cast<float>(s) / static_cast<float>(steps);
        float px = x0 + (x1 - x0) * t;
        float py = y0 + (y1 - y0) * t;
        for (int i = 0; i < g_obstacleCount; ++i) {
            const Obstacle& o = g_obstacles[i];
            if (o.type > 0.5f) {
                float dx = px - o.x;
                float dy = py - o.y;
                if (dx * dx + dy * dy < (o.hx + 16.0f) * (o.hx + 16.0f)) return true;
            } else {
                float dx = px - o.x;
                float dy = py - o.y;
                float lx = dx * o.cosA + dy * o.sinA;
                float ly = -dx * o.sinA + dy * o.cosA;
                if (fabsf(lx) < o.hx + 14.0f && fabsf(ly) < o.hy + 14.0f) return true;
            }
        }
    }
    return false;
}

void updateAI(float dt) {
    for (int p = 0; p < MAX_PLAYERS; ++p) {
        Player& pl = g_players[p];
        if (!pl.active || !pl.isAI || pl.aliveCount <= 0) continue;

        pl.aiPhase += dt * (0.95f + 0.35f * pl.aiDifficulty);
        pl.surgeWanted = 0;

        int targetId = -1;
        float bestScore = -1e9f;
        for (int e = 0; e < MAX_PLAYERS; ++e) {
            if (!g_players[e].active || g_players[e].aliveCount <= 0) continue;
            if (!isEnemy(p, e)) continue;
            float dx = g_players[e].centroidX - pl.centroidX;
            float dy = g_players[e].centroidY - pl.centroidY;
            float dist = sqrtf(dx * dx + dy * dy) + 1.0f;
            float score = -dist + (pl.aliveCount > g_players[e].aliveCount ? 240.0f : 0.0f);
            if (g_mode == 3) {
                float cDist = hypotf(g_players[e].centroidX - WORLD_W * 0.5f, g_players[e].centroidY - 386.0f);
                score -= cDist * 0.25f;
            }
            if (score > bestScore) {
                bestScore = score;
                targetId = e;
            }
        }

        if (targetId < 0) continue;
        const Player& enemy = g_players[targetId];

        float toEx = enemy.centroidX - pl.centroidX;
        float toEy = enemy.centroidY - pl.centroidY;
        float distToEnemy = sqrtf(toEx * toEx + toEy * toEy) + 1e-4f;
        float dirX = toEx / distToEnemy;
        float dirY = toEy / distToEnemy;
        float perpX = -dirY * pl.flankSign;
        float perpY = dirX * pl.flankSign;

        float desiredX = enemy.centroidX;
        float desiredY = enemy.centroidY;

        if (pl.avgHeat > 0.22f && pl.aiDifficulty >= 1) {
            desiredX = pl.centroidX - dirX * 220.0f + perpX * 140.0f;
            desiredY = pl.centroidY - dirY * 220.0f + perpY * 140.0f;
            if (pl.surgeEnergy > 0.35f) pl.surgeWanted = 1; // Burst out of encirclement!
        } else if (segmentHitsObstacle(pl.centroidX, pl.centroidY, enemy.centroidX, enemy.centroidY)) {
            pl.stuckTimer += dt;
            if (pl.stuckTimer > 2.5f) {
                pl.flankSign = -pl.flankSign;
                pl.stuckTimer = 0.0f;
            }
            float swing = (pl.aiDifficulty == 0) ? 145.0f : 215.0f;
            desiredX = (pl.centroidX + enemy.centroidX) * 0.5f + perpX * swing;
            desiredY = (pl.centroidY + enemy.centroidY) * 0.5f + perpY * swing;
        } else {
            pl.stuckTimer = fmaxf(0.0f, pl.stuckTimer - dt * 0.5f);
            if (distToEnemy < 240.0f) {
                float pincerSide = (g_mode == 3) ? ((p % 2 == 0) ? 1.0f : -1.0f) : pl.flankSign;
                float orbitRadius = (pl.aiDifficulty == 2) ? 92.0f : 118.0f;
                float orbitAngle = pl.aiPhase * (1.25f + 0.35f * pl.aiDifficulty) * pincerSide;
                float pinchWave = sinf(pl.aiPhase * 0.9f);
                float r = (pinchWave > 0.32f) ? 20.0f : orbitRadius;
                desiredX = enemy.centroidX + cosf(orbitAngle) * r;
                desiredY = enemy.centroidY + sinf(orbitAngle) * r;
                // Tactical/Apex AI uses Prism Surge to snap-shut the pinch!
                if (pl.aiDifficulty >= 1 && pinchWave > 0.45f && pl.surgeEnergy > 0.45f) {
                    pl.surgeWanted = 1;
                }
            } else {
                float flankOffset = (pl.aiDifficulty == 0) ? 50.0f : (pl.aiDifficulty == 1 ? 120.0f : 160.0f);
                desiredX = enemy.centroidX + perpX * flankOffset * sinf(pl.aiPhase * 0.65f);
                desiredY = enemy.centroidY + perpY * flankOffset * sinf(pl.aiPhase * 0.65f);
            }
        }

        desiredX = clampf(desiredX, SIDE_MARGIN + 30.0f, WORLD_W - SIDE_MARGIN - 30.0f);
        desiredY = clampf(desiredY, TOP_MARGIN + 30.0f, WORLD_H - BOTTOM_MARGIN - 30.0f);

        float maxSpeed = (pl.aiDifficulty == 0) ? 320.0f : (pl.aiDifficulty == 1 ? 490.0f : 660.0f);
        float cdx = desiredX - pl.cx;
        float cdy = desiredY - pl.cy;
        float cd = sqrtf(cdx * cdx + cdy * cdy);
        if (cd > 1.0f) {
            float step = fminf(cd, maxSpeed * dt);
            pl.cx += (cdx / cd) * step;
            pl.cy += (cdy / cd) * step;
        }
    }
}

void updateSurgeStates(float dt) {
    g_anySurgeActive = 0;
    for (int p = 0; p < MAX_PLAYERS; ++p) {
        Player& pl = g_players[p];
        if (!pl.active || pl.aliveCount <= 0) {
            pl.surgeActive = 0;
            continue;
        }
        if (pl.surgeCooldown > 0.0f) {
            pl.surgeCooldown = fmaxf(0.0f, pl.surgeCooldown - dt);
            pl.surgeActive = 0;
            pl.surgeEnergy = clampf(pl.surgeEnergy + dt * 0.24f, 0.0f, 1.0f);
        } else if (pl.surgeWanted && pl.surgeEnergy > 0.04f) {
            pl.surgeActive = 1;
            g_anySurgeActive = 1;
            pl.surgeEnergy -= dt * 0.46f; // ~2.15s full surge duration
            if (pl.surgeEnergy <= 0.0f) {
                pl.surgeEnergy = 0.0f;
                pl.surgeActive = 0;
                pl.surgeCooldown = 2.3f; // Risk-reward overheat lockout!
            }
        } else {
            pl.surgeActive = 0;
            pl.surgeEnergy = clampf(pl.surgeEnergy + dt * 0.34f, 0.0f, 1.0f);
        }
    }
}

void packExportBuffers() {
    g_renderGrainCount = 0;
    for (int i = 0; i < g_grainCount; ++i) {
        const Grain& g = g_grains[i];
        if (!g.alive) continue;
        int base = g_renderGrainCount * 8;
        g_renderGrains[base + 0] = g.x;
        g_renderGrains[base + 1] = g.y;
        g_renderGrains[base + 2] = g.vx;
        g_renderGrains[base + 3] = g.vy;
        g_renderGrains[base + 4] = g.z;
        g_renderGrains[base + 5] = g.heat;
        g_renderGrains[base + 6] = clampf(g.hp * 0.01f, 0.0f, 1.0f);
        g_renderGrains[base + 7] = static_cast<float>(g.owner) + g.seed * 0.95f;
        g_renderGrainCount++;
    }

    g_renderSparkCount = 0;
    for (int i = 0; i < MAX_SPARKS; ++i) {
        const Spark& s = g_sparks[i];
        if (s.life <= 0.0f) continue;
        int base = g_renderSparkCount * 6;
        g_renderSparks[base + 0] = s.x;
        g_renderSparks[base + 1] = s.y;
        g_renderSparks[base + 2] = s.vx;
        g_renderSparks[base + 3] = s.vy;
        g_renderSparks[base + 4] = clampf(s.life / s.maxLife, 0.0f, 1.0f);
        g_renderSparks[base + 5] = s.colorIdx;
        g_renderSparkCount++;
    }

    g_renderShockwaveCount = 0;
    for (int i = 0; i < MAX_SHOCKWAVES; ++i) {
        const Shockwave& sw = g_shockwaves[i];
        if (sw.life <= 0.0f) continue;
        int base = g_renderShockwaveCount * 5;
        g_renderShockwaves[base + 0] = sw.x;
        g_renderShockwaves[base + 1] = sw.y;
        g_renderShockwaves[base + 2] = sw.radius;
        g_renderShockwaves[base + 3] = clampf(sw.life / sw.maxLife, 0.0f, 1.0f);
        g_renderShockwaves[base + 4] = sw.colorIdx;
        g_renderShockwaveCount++;
    }

    for (int p = 0; p < MAX_PLAYERS; ++p) {
        int base = p * 14;
        const Player& pl = g_players[p];
        g_playerExport[base + 0] = pl.cx;
        g_playerExport[base + 1] = pl.cy;
        g_playerExport[base + 2] = static_cast<float>(pl.aliveCount);
        g_playerExport[base + 3] = static_cast<float>(pl.initialCount);
        g_playerExport[base + 4] = static_cast<float>(pl.kills);
        g_playerExport[base + 5] = static_cast<float>(pl.encirclementKills);
        g_playerExport[base + 6] = static_cast<float>(pl.team);
        g_playerExport[base + 7] = static_cast<float>(pl.isAI);
        g_playerExport[base + 8] = static_cast<float>(pl.active);
        g_playerExport[base + 9] = pl.avgHeat;
        g_playerExport[base + 10] = pl.centroidX;
        g_playerExport[base + 11] = pl.centroidY;
        g_playerExport[base + 12] = pl.surgeEnergy;
        g_playerExport[base + 13] = pl.surgeCooldown > 0.0f ? -1.0f : static_cast<float>(pl.surgeActive);
    }
}

void triggerVictoryClimax(int winnerId) {
    float cx = WORLD_W * 0.5f;
    float cy = 386.0f;
    float col = 4.0f;
    if (winnerId >= 0 && winnerId < 4) {
        int pRef = (g_mode == 3) ? (winnerId == 0 ? 0 : 2) : winnerId;
        cx = g_players[pRef].centroidX;
        cy = g_players[pRef].centroidY;
        col = static_cast<float>(pRef);
    }
    spawnShockwave(cx, cy, 340.0f, 1.1f, col);
    spawnShockwave(cx, cy, 220.0f, 0.85f, 4.0f);
    for (int k = 0; k < 48; ++k) {
        float ang = (static_cast<float>(k) / 48.0f) * TWO_PI + randRange(-0.08f, 0.08f);
        float spd = randRange(120.0f, 340.0f);
        spawnSpark(cx, cy, cosf(ang) * spd, sinf(ang) * spd, randRange(0.55f, 1.15f), (k % 2 == 0) ? col : 4.0f);
    }
    g_screenShake = 1.0f;
    g_cameraPunch = 1.0f;
}

void checkWinCondition() {
    if (g_winner >= 0) return;

    int prevWinner = g_winner;
    if (g_mode == 3) {
        int team0 = g_players[0].aliveCount + g_players[1].aliveCount;
        int team1 = g_players[2].aliveCount + g_players[3].aliveCount;
        if (team0 <= 0 && team1 <= 0) g_winner = 4;
        else if (team1 <= 0) g_winner = 0;
        else if (team0 <= 0) g_winner = 1;
        else if (g_matchTime >= g_maxMatchTime) {
            g_winner = (team0 > team1) ? 0 : (team1 > team0 ? 1 : 4);
        }
    } else {
        int alivePlayers = 0;
        int lastAlive = -1;
        for (int p = 0; p < MAX_PLAYERS; ++p) {
            if (g_players[p].active && g_players[p].aliveCount > 0) {
                alivePlayers++;
                lastAlive = p;
            }
        }
        if (alivePlayers == 1) g_winner = lastAlive;
        else if (alivePlayers == 0) g_winner = 4;
        else if (g_matchTime >= g_maxMatchTime) {
            int bestP = 0, bestCount = -1;
            bool tie = false;
            for (int p = 0; p < MAX_PLAYERS; ++p) {
                if (!g_players[p].active) continue;
                if (g_players[p].aliveCount > bestCount) {
                    bestCount = g_players[p].aliveCount;
                    bestP = p;
                    tie = false;
                } else if (g_players[p].aliveCount == bestCount) {
                    tie = true;
                }
            }
            g_winner = tie ? 4 : bestP;
        }
    }

    if (prevWinner < 0 && g_winner >= 0) {
        triggerVictoryClimax(g_winner);
    }
}

} // namespace

extern "C" {

EMSCRIPTEN_KEEPALIVE
void init_match(int mode, int arenaId, int aiMask, int aiDifficulty, int seed, int matchSeconds) {
    g_rngState = (seed != 0) ? static_cast<uint32_t>(seed) : 0x5A7D2026u;
    g_mode = static_cast<int>(clampf(static_cast<float>(mode), 0.0f, 3.0f));
    buildArena(arenaId);

    g_matchTime = 0.0f;
    g_maxMatchTime = (matchSeconds >= 60 && matchSeconds <= 600) ? static_cast<float>(matchSeconds) : 150.0f;
    g_winner = -1;
    g_encirclementIntensity = 0.0f;
    g_screenShake = 0.0f;
    g_cameraPunch = 0.0f;
    g_recentKills = 0;
    g_recentEncKills = 0;
    g_anySurgeActive = 0;
    g_shockwaveCooldown = 0.0f;
    g_hotspotCount = 0;
    g_sparkCursor = 0;
    g_shockCursor = 0;
    for (int i = 0; i < MAX_SPARKS; ++i) g_sparks[i].life = 0.0f;
    for (int i = 0; i < MAX_SHOCKWAVES; ++i) g_shockwaves[i].life = 0.0f;

    int numPlayers = (g_mode == 0) ? 2 : (g_mode == 1 ? 3 : 4);
    int grainsPerPlayer = (g_mode == 0) ? 1500 : (g_mode == 1 ? 1200 : 1000);

    // All spawn points sit cleanly inside the playable safe zone y in [64, 708]!
    float spawnX[4] = { 160.0f, 1120.0f, 160.0f, 1120.0f };
    float spawnY[4] = { 386.0f, 386.0f, 190.0f, 582.0f };

    if (g_mode == 0) {
        spawnX[0] = 155.0f; spawnY[0] = 386.0f;
        spawnX[1] = 1125.0f; spawnY[1] = 386.0f;
    } else if (g_mode == 1) {
        spawnX[0] = 175.0f; spawnY[0] = 568.0f;
        spawnX[1] = 1105.0f; spawnY[1] = 568.0f;
        spawnX[2] = 640.0f; spawnY[2] = 165.0f;
    } else if (g_mode == 2) {
        spawnX[0] = 165.0f; spawnY[0] = 195.0f;
        spawnX[1] = 1115.0f; spawnY[1] = 195.0f;
        spawnX[2] = 165.0f; spawnY[2] = 577.0f;
        spawnX[3] = 1115.0f; spawnY[3] = 577.0f;
    } else {
        spawnX[0] = 165.0f; spawnY[0] = 225.0f;
        spawnX[1] = 165.0f; spawnY[1] = 547.0f;
        spawnX[2] = 1115.0f; spawnY[2] = 225.0f;
        spawnX[3] = 1115.0f; spawnY[3] = 547.0f;
    }

    g_grainCount = 0;
    for (int p = 0; p < MAX_PLAYERS; ++p) {
        Player& pl = g_players[p];
        pl.active = (p < numPlayers) ? 1 : 0;
        pl.isAI = ((aiMask >> p) & 1);
        pl.aiDifficulty = aiDifficulty;
        pl.team = (g_mode == 3) ? (p < 2 ? 0 : 1) : p;
        pl.cx = spawnX[p];
        pl.cy = spawnY[p];
        pl.centroidX = spawnX[p];
        pl.centroidY = spawnY[p];
        pl.avgHeat = 0.0f;
        pl.stuckTimer = 0.0f;
        pl.flankSign = (p % 2 == 0) ? 1.0f : -1.0f;
        pl.aiPhase = randRange(0.0f, TWO_PI);
        pl.surgeEnergy = 1.0f;
        pl.surgeCooldown = 0.0f;
        pl.surgeWanted = 0;
        pl.surgeActive = 0;
        pl.kills = 0;
        pl.encirclementKills = 0;
        pl.aliveCount = pl.active ? grainsPerPlayer : 0;
        pl.initialCount = pl.aliveCount;
        pl.eliminated = pl.active ? 0 : 1;

        if (!pl.active) continue;

        for (int k = 0; k < grainsPerPlayer && g_grainCount < MAX_GRAINS; ++k) {
            Grain& g = g_grains[g_grainCount++];
            float ang = randRange(0.0f, TWO_PI);
            float rad = sqrtf(rand01()) * 74.0f;
            g.x = clampf(spawnX[p] + cosf(ang) * rad, SIDE_MARGIN + 6.0f, WORLD_W - SIDE_MARGIN - 6.0f);
            g.y = clampf(spawnY[p] + sinf(ang) * rad, TOP_MARGIN + 6.0f, WORLD_H - BOTTOM_MARGIN - 6.0f);
            g.vx = 0.0f;
            g.vy = 0.0f;
            g.z = randRange(0.0f, 0.25f);
            g.hp = randRange(90.0f, 110.0f);
            g.heat = 0.0f;
            g.seed = rand01();
            g.owner = static_cast<uint8_t>(p);
            g.alive = 1;
            g.wallPin = 0;
            g.lastAttacker = static_cast<uint8_t>(p);
            resolveObstacleCollision(g.x, g.y, g.vx, g.vy, 5.0f);
        }
    }

    packExportBuffers();
}

EMSCRIPTEN_KEEPALIVE
void set_cursor(int playerId, float x, float y) {
    if (playerId < 0 || playerId >= MAX_PLAYERS) return;
    g_players[playerId].cx = clampf(x, SIDE_MARGIN, WORLD_W - SIDE_MARGIN);
    g_players[playerId].cy = clampf(y, TOP_MARGIN, WORLD_H - BOTTOM_MARGIN);
}

EMSCRIPTEN_KEEPALIVE
void set_surge(int playerId, int active) {
    if (playerId < 0 || playerId >= MAX_PLAYERS) return;
    g_players[playerId].surgeWanted = active ? 1 : 0;
}

EMSCRIPTEN_KEEPALIVE
void step_sim(float dt) {
    if (dt <= 0.0f) return;
    if (dt > 0.033f) dt = 0.033f;

    g_recentKills = 0;
    g_recentEncKills = 0;
    g_screenShake = fmaxf(0.0f, g_screenShake - dt * 2.8f);
    g_cameraPunch = fmaxf(0.0f, g_cameraPunch - dt * 3.5f);
    g_shockwaveCooldown = fmaxf(0.0f, g_shockwaveCooldown - dt);

    if (g_winner < 0) {
        g_matchTime += dt;
        updateAI(dt);
        updateSurgeStates(dt);
    } else {
        for (int p = 0; p < MAX_PLAYERS; ++p) g_players[p].surgeActive = 0;
        g_anySurgeActive = 0;
    }

    // 1. Build spatial hash grid
    std::memset(g_cellHead, -1, sizeof(g_cellHead));
    for (int i = 0; i < g_grainCount; ++i) {
        if (!g_grains[i].alive) continue;
        int gx = static_cast<int>(g_grains[i].x / CELL_SIZE);
        int gy = static_cast<int>(g_grains[i].y / CELL_SIZE);
        gx = gx < 0 ? 0 : (gx >= GRID_W ? GRID_W - 1 : gx);
        gy = gy < 0 ? 0 : (gy >= GRID_H ? GRID_H - 1 : gy);
        int cell = gy * GRID_W + gx;
        g_grainNext[i] = g_cellHead[cell];
        g_cellHead[cell] = i;
    }

    // 2. Direct cursor attraction + physical neighbor forces + balanced dominance encirclement combat
    constexpr float BASE_PULL_ACCEL = 880.0f;
    constexpr float DRAG = 3.2f;
    constexpr float BASE_MAX_SPEED = 320.0f;
    constexpr float SAME_REPEL_R = 11.2f;
    constexpr float ENEMY_PUSH_R = 11.5f;
    constexpr float COMBAT_R = 25.0f;

    float sumX[MAX_PLAYERS] = {0};
    float sumY[MAX_PLAYERS] = {0};
    float sumHeat[MAX_PLAYERS] = {0};
    int countP[MAX_PLAYERS] = {0};

    constexpr int HS_W = 16;
    constexpr int HS_H = 9;
    float hsHeat[HS_W * HS_H];
    float hsX[HS_W * HS_H];
    float hsY[HS_W * HS_H];
    float hsMaxMult[HS_W * HS_H];
    int hsWallPin[HS_W * HS_H];
    int hsCnt[HS_W * HS_H];
    std::memset(hsHeat, 0, sizeof(hsHeat));
    std::memset(hsX, 0, sizeof(hsX));
    std::memset(hsY, 0, sizeof(hsY));
    std::memset(hsMaxMult, 0, sizeof(hsMaxMult));
    std::memset(hsWallPin, 0, sizeof(hsWallPin));
    std::memset(hsCnt, 0, sizeof(hsCnt));

    float totalHeatAccum = 0.0f;

    for (int i = 0; i < g_grainCount; ++i) {
        Grain& g = g_grains[i];
        if (!g.alive) continue;

        const Player& owner = g_players[g.owner];

        // STRICTLY DIRECT CURSOR ATTRACTION (ZERO PATHFINDING!)
        // Prism Surge scales pure direct cursor pull by 1.65x when active!
        float surgePullMult = owner.surgeActive ? 1.65f : 1.0f;
        float maxSpd = owner.surgeActive ? (BASE_MAX_SPEED * 1.28f) : BASE_MAX_SPEED;

        float dx = owner.cx - g.x;
        float dy = owner.cy - g.y;
        float dist = sqrtf(dx * dx + dy * dy) + 1e-4f;
        float pullScale = (dist < 18.0f) ? (dist / 18.0f) : (0.52f + 0.48f * fminf(dist / 160.0f, 1.0f));
        float ax = (dx / dist) * BASE_PULL_ACCEL * surgePullMult * pullScale;
        float ay = (dy / dist) * BASE_PULL_ACCEL * surgePullMult * pullScale;

        int cx = static_cast<int>(g.x / CELL_SIZE);
        int cy = static_cast<int>(g.y / CELL_SIZE);
        cx = cx < 0 ? 0 : (cx >= GRID_W ? GRID_W - 1 : cx);
        cy = cy < 0 ? 0 : (cy >= GRID_H ? GRID_H - 1 : cy);

        int x0 = cx > 0 ? cx - 1 : 0;
        int x1 = cx < GRID_W - 1 ? cx + 1 : GRID_W - 1;
        int y0 = cy > 0 ? cy - 1 : 0;
        int y1 = cy < GRID_H - 1 ? cy + 1 : GRID_H - 1;

        float repX = 0.0f, repY = 0.0f;
        int friendlyNear = 0;
        int friendlyCombatNear = 0;
        int enemyNear = 0;
        uint8_t sectorMask = 0;
        uint8_t topAttacker = g.lastAttacker;

        for (int ny = y0; ny <= y1; ++ny) {
            int rowOff = ny * GRID_W;
            for (int nx = x0; nx <= x1; ++nx) {
                int j = g_cellHead[rowOff + nx];
                while (j != -1) {
                    if (j != i) {
                        const Grain& o = g_grains[j];
                        float odx = g.x - o.x;
                        float ody = g.y - o.y;
                        float d2 = odx * odx + ody * ody;

                        if (!isEnemy(g.owner, o.owner)) {
                            if (d2 < COMBAT_R * COMBAT_R) {
                                friendlyCombatNear++;
                                if (d2 < SAME_REPEL_R * SAME_REPEL_R && d2 > 1e-4f) {
                                    float d = sqrtf(d2);
                                    float push = (SAME_REPEL_R - d) / SAME_REPEL_R;
                                    repX += (odx / d) * push * 540.0f;
                                    repY += (ody / d) * push * 540.0f;
                                    friendlyNear++;
                                }
                            }
                        } else {
                            if (d2 < COMBAT_R * COMBAT_R && d2 > 1e-4f) {
                                float d = sqrtf(d2);
                                if (d < ENEMY_PUSH_R) {
                                    float push = (ENEMY_PUSH_R - d) / ENEMY_PUSH_R;
                                    repX += (odx / d) * push * 680.0f;
                                    repY += (ody / d) * push * 680.0f;
                                }
                                enemyNear++;
                                topAttacker = o.owner;
                                float ang = atan2f(-ody, -odx);
                                int sec = static_cast<int>((ang + PI) * (4.0f / PI)) & 7;
                                sectorMask |= static_cast<uint8_t>(1u << sec);
                            }
                        }
                    }
                    j = g_grainNext[j];
                }
            }
        }

        g.vx += (ax + repX) * dt;
        g.vy += (ay + repY) * dt;

        float damp = fmaxf(0.0f, 1.0f - DRAG * dt);
        g.vx *= damp;
        g.vy *= damp;

        float spd2 = g.vx * g.vx + g.vy * g.vy;
        if (spd2 > maxSpd * maxSpd) {
            float inv = maxSpd / sqrtf(spd2);
            g.vx *= inv;
            g.vy *= inv;
        }

        g.x += g.vx * dt;
        g.y += g.vy * dt;

        // Safe-zone arena boundaries (keeps top grains cleanly below floating HUD bar!)
        bool hitWall = false;
        if (g.x < SIDE_MARGIN) { g.x = SIDE_MARGIN; if (g.vx < 0) g.vx *= -0.15f; hitWall = true; }
        if (g.x > WORLD_W - SIDE_MARGIN) { g.x = WORLD_W - SIDE_MARGIN; if (g.vx > 0) g.vx *= -0.15f; hitWall = true; }
        if (g.y < TOP_MARGIN) { g.y = TOP_MARGIN; if (g.vy < 0) g.vy *= -0.15f; hitWall = true; }
        if (g.y > WORLD_H - BOTTOM_MARGIN) { g.y = WORLD_H - BOTTOM_MARGIN; if (g.vy > 0) g.vy *= -0.15f; hitWall = true; }

        if (resolveObstacleCollision(g.x, g.y, g.vx, g.vy, 4.6f)) {
            hitWall = true;
        }
        g.wallPin = hitWall ? 1 : 0;

        float targetZ = clampf(friendlyNear * 0.14f + (hitWall ? 0.22f : 0.0f) + (owner.surgeActive ? 0.12f : 0.0f), 0.0f, 1.0f);
        g.z += (targetZ - g.z) * fminf(1.0f, dt * 8.0f);

        // Round 3 Rebalanced Dominance Encirclement Combat!
        float curMult = 1.0f;
        if (enemyNear > 0 && g_winner < 0) {
            int sectors = popcount8(sectorMask);
            bool enemyDominates = (enemyNear >= friendlyCombatNear + 2) || (enemyNear * 4 >= friendlyCombatNear * 5 + 1);
            bool wallPinActive = hitWall && enemyNear >= 2 && (enemyNear >= friendlyCombatNear);
            if (wallPinActive) sectors += 1;

            if (enemyDominates) {
                if (sectors == 3) curMult = 2.4f;
                else if (sectors == 4) curMult = 4.2f;
                else if (sectors >= 5) curMult = 6.0f;
            } else if (sectors >= 4 && enemyNear >= 4) {
                // Mild flank pressure in contested brawls without mutual 4s meltdowns
                curMult = 1.6f;
            }

            // Measured head-on clash DPS (~2.5-4.5s TTK), decisive ~0.7-1.2s encirclement crush!
            float baseDps = 13.0f + fminf(static_cast<float>(enemyNear), 8.0f) * 3.8f;
            g.hp -= baseDps * curMult * dt;
            g.lastAttacker = topAttacker;

            if (curMult >= 2.2f) {
                float targetHeat = clampf(0.35f + (curMult - 2.0f) * 0.16f, 0.0f, 1.0f);
                g.heat += (targetHeat - g.heat) * fminf(1.0f, dt * 10.0f);
            } else {
                g.heat += (0.14f - g.heat) * fminf(1.0f, dt * 6.0f);
            }
        } else {
            g.heat = fmaxf(0.0f, g.heat - dt * 1.9f);
            if (g.hp < 100.0f && g.hp > 0.0f) {
                g.hp = fminf(100.0f, g.hp + 4.5f * dt);
            }
        }

        if (g.hp <= 0.0f) {
            g.alive = 0;
            bool wasEncircled = (g.heat >= 0.34f);
            if (g.lastAttacker < MAX_PLAYERS && g.lastAttacker != g.owner) {
                g_players[g.lastAttacker].kills++;
                if (wasEncircled) g_players[g.lastAttacker].encirclementKills++;
            }
            g_recentKills++;
            if (wasEncircled) {
                g_recentEncKills++;
                g_screenShake = fminf(1.0f, g_screenShake + 0.036f);
                for (int s = 0; s < 2; ++s) {
                    float sa = randRange(0.0f, TWO_PI);
                    float sp = randRange(95.0f, 240.0f);
                    spawnSpark(g.x, g.y, cosf(sa) * sp, sinf(sa) * sp, randRange(0.28f, 0.55f), s == 0 ? 4.0f : static_cast<float>(g.owner));
                }
            } else {
                float sa = randRange(0.0f, TWO_PI);
                float sp = randRange(45.0f, 125.0f);
                spawnSpark(g.x, g.y, cosf(sa) * sp, sinf(sa) * sp, randRange(0.18f, 0.34f), static_cast<float>(g.owner));
            }
            continue;
        }

        countP[g.owner]++;
        sumX[g.owner] += g.x;
        sumY[g.owner] += g.y;
        sumHeat[g.owner] += g.heat;

        if (g.heat > 0.32f) {
            totalHeatAccum += g.heat;
            int hx = static_cast<int>(clampf(g.x / 80.0f, 0.0f, HS_W - 1.0f));
            int hy = static_cast<int>(clampf(g.y / 80.0f, 0.0f, HS_H - 1.0f));
            int hIdx = hy * HS_W + hx;
            hsHeat[hIdx] += g.heat;
            hsX[hIdx] += g.x;
            hsY[hIdx] += g.y;
            if (curMult > hsMaxMult[hIdx]) hsMaxMult[hIdx] = curMult;
            if (g.wallPin) hsWallPin[hIdx]++;
            hsCnt[hIdx]++;
        }
    }

    for (int p = 0; p < MAX_PLAYERS; ++p) {
        g_players[p].aliveCount = countP[p];
        if (countP[p] > 0) {
            g_players[p].centroidX = sumX[p] / static_cast<float>(countP[p]);
            g_players[p].centroidY = sumY[p] / static_cast<float>(countP[p]);
            g_players[p].avgHeat = sumHeat[p] / static_cast<float>(countP[p]);
        } else {
            g_players[p].avgHeat = 0.0f;
            if (g_players[p].active && !g_players[p].eliminated) {
                g_players[p].eliminated = 1;
                spawnShockwave(g_players[p].centroidX, g_players[p].centroidY, 210.0f, 0.75f, static_cast<float>(p));
                g_screenShake = 1.0f;
                g_cameraPunch = 1.0f;
            }
        }
    }

    // Build de-clustered encirclement hotspots (merge/suppress within 130px so callout pills NEVER overlap!)
    struct RawHS { float x, y, rad, inten, mult, wallPin; };
    RawHS raw[HS_W * HS_H];
    int rawCount = 0;
    for (int i = 0; i < HS_W * HS_H; ++i) {
        if (hsCnt[i] >= 5) {
            RawHS& r = raw[rawCount++];
            r.x = hsX[i] / static_cast<float>(hsCnt[i]);
            r.y = hsY[i] / static_cast<float>(hsCnt[i]);
            r.rad = clampf(28.0f + sqrtf(static_cast<float>(hsCnt[i])) * 7.5f, 30.0f, 88.0f);
            r.inten = clampf(hsHeat[i] / 14.0f, 0.25f, 1.0f);
            r.mult = fmaxf(2.4f, hsMaxMult[i]);
            r.wallPin = (hsWallPin[i] >= 2) ? 1.0f : 0.0f;
        }
    }
    // Sort strongest first
    std::sort(raw, raw + rawCount, [](const RawHS& a, const RawHS& b) { return a.inten > b.inten; });

    g_hotspotCount = 0;
    for (int i = 0; i < rawCount && g_hotspotCount < 4; ++i) {
        bool tooClose = false;
        for (int k = 0; k < g_hotspotCount; ++k) {
            float ddx = raw[i].x - g_hotspots[k * 6 + 0];
            float ddy = raw[i].y - g_hotspots[k * 6 + 1];
            if (ddx * ddx + ddy * ddy < 130.0f * 130.0f) {
                tooClose = true;
                break;
            }
        }
        if (tooClose) continue;
        int base = g_hotspotCount * 6;
        g_hotspots[base + 0] = raw[i].x;
        g_hotspots[base + 1] = raw[i].y;
        g_hotspots[base + 2] = raw[i].rad;
        g_hotspots[base + 3] = raw[i].inten;
        g_hotspots[base + 4] = raw[i].mult;
        g_hotspots[base + 5] = raw[i].wallPin;
        g_hotspotCount++;

        if (g_recentEncKills >= 3 && g_shockwaveCooldown <= 0.0f && raw[i].inten > 0.45f) {
            spawnShockwave(raw[i].x, raw[i].y, raw[i].rad * 1.95f, 0.48f, 4.0f);
            g_shockwaveCooldown = 0.28f;
            g_cameraPunch = fminf(1.0f, g_cameraPunch + 0.35f);
        }
    }

    float targetEnc = clampf(totalHeatAccum / 30.0f, 0.0f, 1.0f);
    g_encirclementIntensity += (targetEnc - g_encirclementIntensity) * fminf(1.0f, dt * 6.0f);

    // 3. Update sparks
    for (int i = 0; i < MAX_SPARKS; ++i) {
        Spark& s = g_sparks[i];
        if (s.life <= 0.0f) continue;
        s.life -= dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= (1.0f - 2.8f * dt);
        s.vy *= (1.0f - 2.8f * dt);
    }

    // 4. Update expanding shockwaves
    for (int i = 0; i < MAX_SHOCKWAVES; ++i) {
        Shockwave& sw = g_shockwaves[i];
        if (sw.life <= 0.0f) continue;
        sw.life -= dt;
        float t = 1.0f - clampf(sw.life / sw.maxLife, 0.0f, 1.0f);
        sw.radius = 12.0f + (sw.maxRadius - 12.0f) * (1.0f - (1.0f - t) * (1.0f - t));
    }

    checkWinCondition();
    packExportBuffers();
}

EMSCRIPTEN_KEEPALIVE float* get_grains_ptr() { return g_renderGrains; }
EMSCRIPTEN_KEEPALIVE int get_grains_count() { return g_renderGrainCount; }

EMSCRIPTEN_KEEPALIVE float* get_sparks_ptr() { return g_renderSparks; }
EMSCRIPTEN_KEEPALIVE int get_sparks_count() { return g_renderSparkCount; }

EMSCRIPTEN_KEEPALIVE float* get_shockwaves_ptr() { return g_renderShockwaves; }
EMSCRIPTEN_KEEPALIVE int get_shockwaves_count() { return g_renderShockwaveCount; }

EMSCRIPTEN_KEEPALIVE float* get_obstacles_ptr() { return g_renderObstacles; }
EMSCRIPTEN_KEEPALIVE int get_obstacles_count() { return g_obstacleCount; }

EMSCRIPTEN_KEEPALIVE float* get_hotspots_ptr() { return g_hotspots; }
EMSCRIPTEN_KEEPALIVE int get_hotspots_count() { return g_hotspotCount; }

EMSCRIPTEN_KEEPALIVE float* get_players_ptr() { return g_playerExport; }

EMSCRIPTEN_KEEPALIVE float get_match_time() { return g_matchTime; }
EMSCRIPTEN_KEEPALIVE float get_max_match_time() { return g_maxMatchTime; }
EMSCRIPTEN_KEEPALIVE int get_winner() { return g_winner; }
EMSCRIPTEN_KEEPALIVE float get_encirclement_intensity() { return g_encirclementIntensity; }
EMSCRIPTEN_KEEPALIVE float get_screen_shake() { return g_screenShake; }
EMSCRIPTEN_KEEPALIVE float get_camera_punch() { return g_cameraPunch; }
EMSCRIPTEN_KEEPALIVE int get_recent_kills() { return g_recentKills; }
EMSCRIPTEN_KEEPALIVE int get_recent_enc_kills() { return g_recentEncKills; }
EMSCRIPTEN_KEEPALIVE int get_any_surge_active() { return g_anySurgeActive; }

} // extern "C"
