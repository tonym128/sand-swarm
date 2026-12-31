import { SandstormRenderer, FACTION_HEX, FACTION_NAMES } from './renderer.js';
import { SandstormAudio } from './audio.js';
import { setupMobile } from '../shared/mobile.js';

const ARENAS = [
  { id: 0, name: 'Twin Monoliths', desc: 'Massive canyon obelisks & flank pillars' },
  { id: 1, name: 'The Citadel', desc: 'Hollow fortress ring with 4 breach gates' },
  { id: 2, name: 'Pillar Field', desc: 'Staggered basalt columns for fluid weaving' },
  { id: 3, name: 'Shattered Bridge', desc: 'Angled walls & twin flanking corridors' },
  { id: 4, name: 'Sun Crucible', desc: 'Sunken temple cauldron for 4P / 2v2 chaos' },
  { id: 5, name: 'Obsidian Spire', desc: 'Diamond citadel & 4 monolith anvil walls' },
];

const MODE_LABELS = ['1v1 Duel', '3P FFA', '4P FFA', '2v2 Teams'];
const MODE_KEYS = ['1v1', '3p', '4p', '2v2'];

const MP_CONTROL_LABELS = [
  'Mouse Cursor',
  'Arrow Keys (↑↓←→)',
  'W A S D',
  'I J K L',
];

function loadSpStats() {
  try {
    const raw = JSON.parse(localStorage.getItem('sandstorm3d_stats') || '{}');
    return {
      wins: Number(raw.wins || 0),
      streak: Number(raw.streak || 0),
      bestStreak: Number(raw.bestStreak || 0),
    };
  } catch {
    return { wins: 0, streak: 0, bestStreak: 0 };
  }
}

function saveSpStats(s) {
  try {
    localStorage.setItem('sandstorm3d_stats', JSON.stringify(s));
  } catch {}
}

// App state
const state = {
  screen: 'menu', // 'menu' | 'playing' | 'paused' | 'gameover'
  tab: 'sp', // 'sp' | 'mp'
  mode: 0, // 0=1v1, 1=3P, 2=4P, 3=2v2
  mapId: 0,
  difficulty: 1,
  timeLimit: 180,
  mpHuman: [true, true, false, false],
  clearedArenas: new Set(JSON.parse(localStorage.getItem('sandstorm3d_cleared') || '[]')),
  spStats: loadSpStats(),
  mpSession: { players: [0, 0, 0, 0], teams: [0, 0], matches: 0 },
  fps: 60,
  encircleBannerTimer: 0,
  encircleBannerAnvil: false,
};

let wasm = null;
let wasmMem = null;
let renderer = null;
let audio = new SandstormAudio();

// Cached HUD DOM nodes (no innerHTML churn!)
let hudOrder = [];
let hudBarNodes = [];
let hudChipNodes = [];

// Input state
const keys = new Set();
let mouseClientX = window.innerWidth * 0.5;
let mouseClientY = window.innerHeight * 0.5;
let mouseActive = false;
let mouseLeftDown = false;
let isOrbitDragging = false;
let lastDragX = 0;
let lastDragY = 0;
// Touch: one finger steers your beacon, two fingers orbit / pinch-zoom the camera,
// and the on-screen SURGE button surges.
let touchSurge = false;
const activeTouches = new Map();
let pinchPrev = null; // { cx, cy, dist }

// DOM refs
const canvas = document.getElementById('gl-canvas');
const hud = document.getElementById('hud');
const menuOverlay = document.getElementById('menu-overlay');
const pauseOverlay = document.getElementById('pause-overlay');
const resultsOverlay = document.getElementById('results-overlay');
const arenaGrid = document.getElementById('arena-grid');
const mpSlotsEl = document.getElementById('mp-slots');
const hudModeLabel = document.getElementById('hud-mode-label');
const hudTimer = document.getElementById('hud-timer');
const hudFps = document.getElementById('hud-fps');
const teamTotalsRow = document.getElementById('team-totals-row');
const teamSunTotalEl = document.getElementById('team-sun-total');
const teamOasisTotalEl = document.getElementById('team-oasis-total');
const sandBarTrack = document.getElementById('sand-bar-track');
const factionChips = document.getElementById('faction-chips');
const hudControls = document.getElementById('hud-controls');
const encircleBanner = document.getElementById('encircle-banner');
const surgeLabel = document.getElementById('surge-label');
const surgeBarFill = document.getElementById('surge-bar-fill');

function numPlayersForMode(mode) {
  return mode === 0 ? 2 : mode === 1 ? 3 : 4;
}

function getHumanMask() {
  if (state.screen === 'menu') return 0;
  if (state.tab === 'sp') return 1;
  let mask = 0;
  const n = numPlayersForMode(state.mode);
  for (let i = 0; i < n; i++) {
    if (state.mpHuman[i]) mask |= (1 << i);
  }
  return mask;
}

function updateStatsStrips() {
  document.getElementById('sp-wins-val').textContent = String(state.spStats.wins);
  document.getElementById('sp-streak-val').textContent = String(state.spStats.streak);
  document.getElementById('sp-best-val').textContent = String(state.spStats.bestStreak);
  document.getElementById('sp-cleared-val').textContent = `${state.clearedArenas.size} / ${ARENAS.length} Arenas Cleared`;

  const mpSum = document.getElementById('mp-session-summary');
  if (state.mpSession.matches === 0) {
    mpSum.textContent = 'MP Session: Ready — pick your players & launch!';
  } else if (state.mode === 3) {
    mpSum.innerHTML = `MP Session (${state.mpSession.matches}): <strong style="color:${FACTION_HEX[0]}">Team Sun ${state.mpSession.teams[0]}</strong> — <strong style="color:${FACTION_HEX[1]}">Team Oasis ${state.mpSession.teams[1]}</strong>`;
  } else {
    const n = numPlayersForMode(state.mode);
    const parts = [];
    for (let i = 0; i < n; i++) {
      parts.push(`<strong style="color:${FACTION_HEX[i]}">P${i + 1}: ${state.mpSession.players[i]}</strong>`);
    }
    mpSum.innerHTML = `MP Session (${state.mpSession.matches}): ${parts.join(' · ')}`;
  }
}

function renderArenaCards() {
  arenaGrid.innerHTML = '';
  for (const a of ARENAS) {
    const btn = document.createElement('button');
    btn.className = 'arena-card' + (state.mapId === a.id ? ' selected' : '');
    const cleared = state.clearedArenas.has(a.id) ? '<span class="cleared-badge">★</span>' : '';
    btn.innerHTML = `<div class="arena-name"><span>${a.name}</span>${cleared}</div><div class="arena-desc">${a.desc}</div>`;
    btn.addEventListener('click', () => {
      state.mapId = a.id;
      renderArenaCards();
      if (state.screen === 'menu') startAttractMatch();
    });
    arenaGrid.appendChild(btn);
  }
}

function renderMpSlots() {
  const n = numPlayersForMode(state.mode);
  mpSlotsEl.innerHTML = '';
  for (let i = 0; i < n; i++) {
    const isH = state.mpHuman[i];
    const teamTag = state.mode === 3 ? (i === 0 || i === 2 ? ' · Team Sun' : ' · Team Oasis') : '';
    const slot = document.createElement('div');
    slot.className = 'mp-slot';
    slot.innerHTML = `
      <div class="mp-slot-info">
        <div class="mp-slot-name">
          <span class="dot" style="background:${FACTION_HEX[i]}"></span>
          P${i + 1} ${FACTION_NAMES[i]}${teamTag}
        </div>
        <div class="mp-slot-ctrl">${isH ? MP_CONTROL_LABELS[i] : 'Tactical AI'}</div>
      </div>
      <button class="slot-toggle ${isH ? 'human' : ''}">${isH ? 'HUMAN' : 'AI'}</button>
    `;
    slot.querySelector('button').addEventListener('click', () => {
      state.mpHuman[i] = !state.mpHuman[i];
      let anyH = false;
      for (let k = 0; k < n; k++) if (state.mpHuman[k]) anyH = true;
      if (!anyH) state.mpHuman[0] = true;
      renderMpSlots();
    });
    mpSlotsEl.appendChild(slot);
  }
  updateStatsStrips();
}

function syncArenaToRenderer() {
  const obsPtr = wasm.get_obstacle_ptr();
  const obsCount = wasm.get_obstacle_count();
  const obsView = new Float32Array(wasmMem.buffer, obsPtr, obsCount * 8);
  renderer.rebuildArenaGeometry(wasm.get_arena_half_w(), wasm.get_arena_half_d(), obsView, obsCount);
}

function startAttractMatch() {
  if (!wasm) return;
  const seed = (Date.now() ^ (state.mapId * 2654435761)) >>> 0;
  wasm.init_match(state.mode, state.mapId, 2, 0, 0, seed);
  syncArenaToRenderer();
}

// Build HUD bar & chip nodes once per match (Team Sun grouped left, Team Oasis grouped right in 2v2!)
function buildHudNodes() {
  const n = numPlayersForMode(state.mode);
  // Group Team Sun (P0, P2) left and Team Oasis (P1, P3) right in 2v2!
  hudOrder = state.mode === 3 ? [0, 2, 1, 3] : Array.from({ length: n }, (_, i) => i);

  teamTotalsRow.classList.toggle('hidden', state.mode !== 3);
  sandBarTrack.innerHTML = '';
  factionChips.innerHTML = '';
  hudBarNodes = [];
  hudChipNodes = [];

  const mask = getHumanMask();
  for (const id of hudOrder) {
    const seg = document.createElement('div');
    seg.className = 'sand-bar-seg';
    seg.style.background = FACTION_HEX[id];
    seg.style.width = `${(100 / hudOrder.length).toFixed(1)}%`;
    sandBarTrack.appendChild(seg);
    hudBarNodes.push(seg);

    const isAI = (mask & (1 << id)) === 0;
    const roleTag = isAI ? 'AI' : `P${id + 1}`;
    const teamTag = state.mode === 3 ? (id === 0 || id === 2 ? ' [SUN]' : ' [OASIS]') : '';

    const chip = document.createElement('div');
    chip.className = 'faction-chip';
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = FACTION_HEX[id];
    const lbl = document.createElement('span');
    lbl.textContent = `${roleTag}${teamTag}`;
    const countSpan = document.createElement('span');
    countSpan.style.color = 'var(--text)';
    countSpan.style.fontVariantNumeric = 'tabular-nums';
    const pctSpan = document.createElement('span');
    pctSpan.style.color = 'var(--muted)';
    pctSpan.style.fontSize = '11px';

    chip.append(dot, lbl, countSpan, pctSpan);
    factionChips.appendChild(chip);
    hudChipNodes.push({ chip, countSpan, pctSpan });
  }
}

function startMatch() {
  if (!wasm) return;
  audio.unlock();
  state.screen = 'playing';
  state.encircleBannerTimer = 0;

  const mask = getHumanMask();
  const seed = (Date.now() & 0xFFFFFFFF) >>> 0;
  wasm.init_match(state.mode, state.mapId, state.difficulty, mask, state.timeLimit, seed);
  syncArenaToRenderer();
  buildHudNodes();

  menuOverlay.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultsOverlay.classList.add('hidden');
  hud.classList.remove('hidden');

  const modeStr = MODE_LABELS[state.mode];
  const arenaStr = ARENAS[state.mapId].name;
  const subStr = state.tab === 'mp' ? 'Local MP' : ['Casual AI', 'Tactical AI', 'Ruthless AI'][state.difficulty];
  hudModeLabel.textContent = `${modeStr} · ${arenaStr} · ${subStr}`;

  const n = numPlayersForMode(state.mode);
  const parts = [];
  for (let i = 0; i < n; i++) {
    if ((mask & (1 << i)) !== 0) {
      parts.push(`<span style="color:${FACTION_HEX[i]};font-weight:800;">P${i + 1}:</span> ${MP_CONTROL_LABELS[i]}`);
    }
  }
  hudControls.innerHTML = parts.join(' &nbsp;·&nbsp; ');
}

function pauseMatch() {
  if (state.screen !== 'playing') return;
  state.screen = 'paused';
  pauseOverlay.classList.remove('hidden');
}

function resumeMatch() {
  if (state.screen !== 'paused') return;
  state.screen = 'playing';
  pauseOverlay.classList.add('hidden');
}

function returnToMenu() {
  state.screen = 'menu';
  hud.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  resultsOverlay.classList.add('hidden');
  menuOverlay.classList.remove('hidden');
  renderArenaCards();
  updateStatsStrips();
  startAttractMatch();
}

function formatTime(sec) {
  if (sec < 0) return '∞';
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function getWasmData() {
  const buf = wasmMem.buffer;
  const pCount = wasm.get_particle_count();
  const sCount = wasm.get_spark_count();
  const rCount = wasm.get_ring_count();
  const tCount = wasm.get_trail_count();
  return {
    particleCount: pCount,
    particles: new Float32Array(buf, wasm.get_particle_ptr(), pCount * 8),
    sparkCount: sCount,
    sparks: new Float32Array(buf, wasm.get_spark_ptr(), sCount * 8),
    ringCount: rCount,
    rings: new Float32Array(buf, wasm.get_ring_ptr(), rCount * 8),
    trailCount: tCount,
    trails: new Float32Array(buf, wasm.get_trail_ptr(), tCount * 8),
    playerInfo: new Float32Array(buf, wasm.get_player_info_ptr(), 4 * 20),
    shake: wasm.get_frame_shake(),
  };
}

function updateHud(data) {
  const pInfo = data.playerInfo;
  const rem = wasm.get_time_remaining();
  hudTimer.textContent = rem < 0 ? formatTime(wasm.get_match_time()) : formatTime(rem);
  hudFps.textContent = `${Math.round(state.fps)} FPS`;

  let totalSand = 0;
  let teamSun = 0;
  let teamOasis = 0;
  for (const id of hudOrder) {
    const sand = Math.round(pInfo[id * 20 + 5]);
    totalSand += sand;
    if (state.mode === 3) {
      if (id === 0 || id === 2) teamSun += sand;
      else teamOasis += sand;
    }
  }

  if (state.mode === 3) {
    const sunPct = totalSand > 0 ? Math.round((teamSun / totalSand) * 100) : 0;
    const oasisPct = totalSand > 0 ? 100 - sunPct : 0;
    teamSunTotalEl.textContent = `TEAM SUN · ${teamSun} (${sunPct}%)`;
    teamOasisTotalEl.textContent = `TEAM OASIS · ${teamOasis} (${oasisPct}%)`;
  }

  for (let idx = 0; idx < hudOrder.length; idx++) {
    const id = hudOrder[idx];
    const b = id * 20;
    const sand = Math.round(pInfo[b + 5]);
    const alive = pInfo[b + 10] > 0.5;
    const encircledNow = Math.round(pInfo[b + 11]);
    const pct = totalSand > 0 ? (sand / totalSand) * 100 : 0;

    hudBarNodes[idx].style.width = `${pct.toFixed(1)}%`;
    const node = hudChipNodes[idx];
    node.countSpan.textContent = String(sand);
    node.pctSpan.textContent = `(${Math.round(pct)}%)`;
    node.chip.classList.toggle('dead', !alive);
    node.chip.classList.toggle('encircled-warn', encircledNow > 12);
  }

  // Update P1 Sandstorm Surge gauge
  const sActive = pInfo[16] > 0.5;
  const sEnergy = pInfo[17];
  const sOverheat = pInfo[18] > 0.05;
  surgeBarFill.style.width = `${Math.round(sEnergy * 100)}%`;
  surgeBarFill.classList.toggle('overheat', sOverheat);
  surgeLabel.textContent = sOverheat ? 'COOLDOWN' : (sActive ? 'SURGING!' : 'SURGE');

  if (state.encircleBannerTimer > 0) {
    encircleBanner.textContent = state.encircleBannerAnvil
      ? '⚡ MONOLITH ANVIL CRUSH! ×6 ⚡'
      : '⚡ ENCIRCLEMENT CRUSH! ×5.5 ⚡';
    encircleBanner.classList.toggle('anvil', state.encircleBannerAnvil);
    encircleBanner.classList.add('show');
  } else {
    encircleBanner.classList.remove('show');
  }
}

function showResults(data) {
  state.screen = 'gameover';
  const winnerId = wasm.get_winner_id();
  const reason = wasm.get_win_reason() === 1 ? 'Annihilation' : 'Time Dominance';
  const duration = formatTime(wasm.get_match_time());
  const pInfo = data.playerInfo;

  let title = 'DRAW';
  let titleColor = '#f4efe6';
  let isHumanWin = false;

  if (state.mode === 3) {
    if (winnerId === 0) {
      title = 'TEAM SUN VICTORY';
      titleColor = FACTION_HEX[0];
      isHumanWin = state.tab === 'sp' || state.mpHuman[0] || state.mpHuman[2];
    } else if (winnerId === 1) {
      title = 'TEAM OASIS VICTORY';
      titleColor = FACTION_HEX[1];
      isHumanWin = state.tab === 'mp' && (state.mpHuman[1] || state.mpHuman[3]);
    }
  } else if (winnerId >= 0) {
    title = `${FACTION_NAMES[winnerId].toUpperCase()} WINS`;
    titleColor = FACTION_HEX[winnerId];
    isHumanWin = (state.tab === 'sp' && winnerId === 0) || (state.tab === 'mp' && state.mpHuman[winnerId]);
    if (state.tab === 'sp') {
      title = winnerId === 0 ? 'VICTORY!' : 'DEFEAT';
    }
  }

  // Update persistent SP stats or MP session scoreboard
  const strip = document.getElementById('results-session-strip');
  if (state.tab === 'sp') {
    if (isHumanWin) {
      state.clearedArenas.add(state.mapId);
      state.spStats.wins += 1;
      state.spStats.streak += 1;
      if (state.spStats.streak > state.spStats.bestStreak) {
        state.spStats.bestStreak = state.spStats.streak;
      }
      try {
        localStorage.setItem('sandstorm3d_cleared', JSON.stringify([...state.clearedArenas]));
      } catch {}
    } else {
      state.spStats.streak = 0;
    }
    saveSpStats(state.spStats);
    strip.innerHTML = `<span>SP Wins: <strong>${state.spStats.wins}</strong> · Win Streak: <strong>${state.spStats.streak}</strong> (Best <strong>${state.spStats.bestStreak}</strong>)</span><span>${state.clearedArenas.size}/${ARENAS.length} Arenas Cleared</span>`;
  } else {
    state.mpSession.matches += 1;
    if (state.mode === 3 && (winnerId === 0 || winnerId === 1)) {
      state.mpSession.teams[winnerId] += 1;
      strip.innerHTML = `<span>MP Session (${state.mpSession.matches} Matches): <strong style="color:${FACTION_HEX[0]}">Team Sun ${state.mpSession.teams[0]}</strong> — <strong style="color:${FACTION_HEX[1]}">Team Oasis ${state.mpSession.teams[1]}</strong></span>`;
    } else {
      if (winnerId >= 0 && winnerId < 4) state.mpSession.players[winnerId] += 1;
      const n = numPlayersForMode(state.mode);
      const parts = [];
      for (let i = 0; i < n; i++) {
        parts.push(`<strong style="color:${FACTION_HEX[i]}">P${i + 1}: ${state.mpSession.players[i]}</strong>`);
      }
      strip.innerHTML = `<span>MP Session Scoreboard (${state.mpSession.matches}): ${parts.join(' · ')}</span>`;
    }
  }

  audio.playVictory(isHumanWin);

  const resTitle = document.getElementById('results-title');
  resTitle.textContent = title;
  resTitle.style.color = titleColor;
  document.getElementById('results-sub').textContent = `${MODE_LABELS[state.mode]} · ${ARENAS[state.mapId].name} · ${reason} · ${duration}`;

  const tbody = document.getElementById('results-tbody');
  tbody.innerHTML = '';
  for (const i of hudOrder) {
    const b = i * 20;
    if (pInfo[b] < 0.5) continue;
    const isAI = pInfo[b + 2] > 0.5;
    const teamTag = state.mode === 3 ? (pInfo[b + 1] < 0.5 ? ' (Sun)' : ' (Oasis)') : '';
    const encKills = Math.round(pInfo[b + 8]);
    const pinKills = Math.round(pInfo[b + 12]);
    const pinNote = pinKills > 0 ? ` <span style="color:var(--muted);font-size:10px;">(${pinKills} pin)</span>` : '';
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><span class="dot" style="display:inline-block;margin-right:6px;background:${FACTION_HEX[i]}"></span><strong>${FACTION_NAMES[i]}</strong>${teamTag}</td>
      <td>${isAI ? 'AI' : `Human P${i + 1}`}</td>
      <td>${Math.round(pInfo[b + 5])}</td>
      <td class="enc-stat">${encKills}${pinNote}</td>
      <td>${Math.round(pInfo[b + 7])}</td>
      <td>${pInfo[b + 9].toFixed(1)}m</td>
    `;
    tbody.appendChild(tr);
  }

  resultsOverlay.classList.remove('hidden');
}

function handleHumanInputs(dt) {
  if (state.screen !== 'playing') return;
  const mask = getHumanMask();

  if ((mask & 1) !== 0) {
    if (mouseActive) {
      const hit = renderer.screenToFloor(mouseClientX, mouseClientY);
      if (hit) wasm.set_cursor(0, hit.x, hit.z);
    }
    wasm.set_surge(0, mouseLeftDown || touchSurge ? 1 : 0);
  }
  if ((mask & 2) !== 0) wasm.set_surge(1, keys.has('ShiftRight') || keys.has('Slash') ? 1 : 0);
  if ((mask & 4) !== 0) wasm.set_surge(2, keys.has('ShiftLeft') ? 1 : 0);
  if ((mask & 8) !== 0) wasm.set_surge(3, keys.has('KeyO') ? 1 : 0);

  const moveSpd = 52.0 * dt;
  const cosY = Math.cos(renderer.camYaw);
  const sinY = Math.sin(renderer.camYaw);

  const applyKeyCursor = (playerIdx, up, down, left, right) => {
    if ((mask & (1 << playerIdx)) === 0) return;
    let ix = 0, iz = 0;
    if (keys.has(left)) ix -= 1;
    if (keys.has(right)) ix += 1;
    if (keys.has(up)) iz -= 1;
    if (keys.has(down)) iz += 1;
    if (ix === 0 && iz === 0) return;
    const l = Math.hypot(ix, iz);
    ix /= l; iz /= l;
    const wx = (ix * cosY + iz * sinY) * moveSpd;
    const wz = (-ix * sinY + iz * cosY) * moveSpd;
    wasm.move_cursor_delta(playerIdx, wx, wz);
  };

  applyKeyCursor(1, 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight');
  applyKeyCursor(2, 'KeyW', 'KeyS', 'KeyA', 'KeyD');
  applyKeyCursor(3, 'KeyI', 'KeyK', 'KeyJ', 'KeyL');

  if (keys.has('KeyQ')) renderer.orbitCamera(-1.4 * dt, 0);
  if (keys.has('KeyE')) renderer.orbitCamera(1.4 * dt, 0);
}

// === Event Wiring ===
function setupUI() {
  renderArenaCards();
  renderMpSlots();
  updateStatsStrips();

  document.getElementById('tab-sp').addEventListener('click', () => {
    state.tab = 'sp';
    document.getElementById('tab-sp').classList.add('active');
    document.getElementById('tab-mp').classList.remove('active');
    document.getElementById('sp-options').style.display = '';
    document.getElementById('mp-options').style.display = 'none';
    updateStatsStrips();
  });

  document.getElementById('tab-mp').addEventListener('click', () => {
    state.tab = 'mp';
    document.getElementById('tab-mp').classList.add('active');
    document.getElementById('tab-sp').classList.remove('active');
    document.getElementById('sp-options').style.display = 'none';
    document.getElementById('mp-options').style.display = '';
    renderMpSlots();
  });

  document.getElementById('btn-reset-mp').addEventListener('click', () => {
    state.mpSession = { players: [0, 0, 0, 0], teams: [0, 0], matches: 0 };
    updateStatsStrips();
  });

  document.querySelectorAll('#mode-pills .opt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.mode = Number(btn.dataset.mode);
      document.querySelectorAll('#mode-pills .opt-btn').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      renderMpSlots();
      if (state.screen === 'menu') startAttractMatch();
    });
  });

  document.querySelectorAll('#diff-pills .opt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.difficulty = Number(btn.dataset.diff);
      document.querySelectorAll('#diff-pills .opt-btn').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
    });
  });

  document.querySelectorAll('#timer-pills .opt-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.timeLimit = Number(btn.dataset.time);
      document.querySelectorAll('#timer-pills .opt-btn').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
    });
  });

  document.getElementById('btn-start').addEventListener('click', startMatch);
  document.getElementById('btn-pause').addEventListener('click', pauseMatch);
  document.getElementById('btn-resume').addEventListener('click', resumeMatch);
  document.getElementById('btn-pause-restart').addEventListener('click', startMatch);
  document.getElementById('btn-pause-menu').addEventListener('click', returnToMenu);
  document.getElementById('btn-rematch').addEventListener('click', startMatch);
  document.getElementById('btn-results-menu').addEventListener('click', returnToMenu);

  document.getElementById('btn-next-arena').addEventListener('click', () => {
    state.mapId = (state.mapId + 1) % ARENAS.length;
    renderArenaCards();
    startMatch();
  });

  const cycleCam = () => {
    const name = renderer.cycleCameraPreset();
    document.getElementById('btn-cam').textContent = `Cam: ${name.split(' ')[0]}`;
  };
  document.getElementById('btn-cam').addEventListener('click', cycleCam);
  document.getElementById('btn-pause-cam').addEventListener('click', cycleCam);

  document.getElementById('btn-mute').addEventListener('click', () => {
    audio.unlock();
    const m = audio.toggleMute();
    document.getElementById('btn-mute').textContent = m ? 'SFX: Off' : 'SFX: On';
  });

  canvas.addEventListener('mousemove', (e) => {
    mouseClientX = e.clientX;
    mouseClientY = e.clientY;
    mouseActive = true;
    if (isOrbitDragging) {
      const dx = e.clientX - lastDragX;
      const dy = e.clientY - lastDragY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      renderer.orbitCamera(-dx * 0.006, dy * 0.005);
    }
  });

  canvas.addEventListener('mousedown', (e) => {
    audio.unlock();
    if (e.button === 2 || e.button === 1) {
      isOrbitDragging = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
    } else if (e.button === 0) {
      mouseClientX = e.clientX;
      mouseClientY = e.clientY;
      mouseActive = true;
      mouseLeftDown = true;
    }
  });

  window.addEventListener('mouseup', (e) => {
    isOrbitDragging = false;
    if (e.button === 0) mouseLeftDown = false;
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const touchPinchState = () => {
    const pts = [...activeTouches.values()];
    const a = pts[0];
    const b = pts[1];
    return {
      cx: (a.x + b.x) * 0.5,
      cy: (a.y + b.y) * 0.5,
      dist: Math.hypot(a.x - b.x, a.y - b.y),
    };
  };

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'touch') return;
    e.preventDefault(); // no emulated mouse events, no page scroll / zoom
    audio.unlock();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activeTouches.size === 1) {
      mouseClientX = e.clientX;
      mouseClientY = e.clientY;
      mouseActive = true;
      pinchPrev = null;
    } else if (activeTouches.size === 2) {
      pinchPrev = touchPinchState();
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' || !activeTouches.has(e.pointerId)) return;
    activeTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activeTouches.size === 1) {
      mouseClientX = e.clientX;
      mouseClientY = e.clientY;
      mouseActive = true;
    } else if (activeTouches.size >= 2 && pinchPrev) {
      const cur = touchPinchState();
      renderer.orbitCamera(-(cur.cx - pinchPrev.cx) * 0.008, (cur.cy - pinchPrev.cy) * 0.006);
      if (pinchPrev.dist > 0 && cur.dist > 0) {
        renderer.zoomCamera((pinchPrev.dist - cur.dist) * 0.18);
      }
      pinchPrev = cur;
    }
  });

  const endTouch = (e) => {
    if (e.pointerType !== 'touch' || !activeTouches.has(e.pointerId)) return;
    activeTouches.delete(e.pointerId);
    pinchPrev = activeTouches.size >= 2 ? touchPinchState() : null;
    if (activeTouches.size === 1) {
      // Back to steering with the finger that stayed down.
      const [p] = activeTouches.values();
      mouseClientX = p.x;
      mouseClientY = p.y;
    }
  };
  canvas.addEventListener('pointerup', endTouch);
  canvas.addEventListener('pointercancel', endTouch);

  setupMobile({
    isPlaying: () => state.screen === 'playing',
    onSurge: (held) => {
      touchSurge = held;
      if (held) audio.unlock();
    },
    accent: '#ffb829',
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    renderer.zoomCamera(e.deltaY * 0.045);
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      if (state.screen === 'playing') e.preventDefault();
    }
    if (e.code === 'Escape' || e.code === 'Space') {
      if (state.screen === 'playing') pauseMatch();
      else if (state.screen === 'paused') resumeMatch();
    } else if (e.code === 'KeyV') {
      cycleCam();
    } else if (e.code === 'KeyM') {
      audio.unlock();
      const m = audio.toggleMute();
      document.getElementById('btn-mute').textContent = m ? 'SFX: Off' : 'SFX: On';
    } else if (e.code === 'KeyR' && (state.screen === 'playing' || state.screen === 'gameover')) {
      startMatch();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  window.addEventListener('resize', () => renderer.resize());
}

function installDebugHook() {
  window.__SAND_SWARM__ = {
    version: 'v3-r3',
    get mode() {
      return `${state.tab === 'mp' ? 'mp-' : ''}${MODE_KEYS[state.mode]}`;
    },
    get state() {
      return state.screen;
    },
    get sandCounts() {
      if (!wasm) return [];
      const pInfo = new Float32Array(wasmMem.buffer, wasm.get_player_info_ptr(), 4 * 20);
      const out = [];
      for (let i = 0; i < 4; i++) {
        if (pInfo[i * 20] > 0.5) out.push(Math.round(pInfo[i * 20 + 5]));
      }
      return out;
    },
    get fps() {
      return Math.round(state.fps);
    },
    startQuickMatch(modeArg = '1v1') {
      const s = String(modeArg).toLowerCase();
      if (s.startsWith('mp')) {
        state.tab = 'mp';
        state.mpHuman = [true, true, false, false];
      } else {
        state.tab = 'sp';
      }
      if (s.includes('3p')) state.mode = 1;
      else if (s.includes('4p')) state.mode = 2;
      else if (s.includes('2v2') || s.includes('team')) state.mode = 3;
      else state.mode = 0;
      startMatch();
      return true;
    },
  };
}

async function boot() {
  renderer = new SandstormRenderer(canvas);
  setupUI();

  const resp = await fetch('./sandstorm.wasm');
  if (!resp.ok) throw new Error(`Failed to load sandstorm.wasm (${resp.status})`);
  const bytes = await resp.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  wasm = instance.exports;
  wasmMem = wasm.memory;

  installDebugHook();
  startAttractMatch();

  let lastTime = performance.now();
  let hudAccum = 0;

  function frame(now) {
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(rawDt, 0.033);
    if (rawDt > 0.001) {
      state.fps = state.fps * 0.9 + (1 / rawDt) * 0.1;
    }

    if (state.screen === 'menu') {
      renderer.targetYaw = Math.sin(now * 0.00022) * 0.45;
      wasm.step(dt);
      if (wasm.get_match_state() !== 0) {
        state.mapId = (state.mapId + 1) % ARENAS.length;
        startAttractMatch();
      }
    } else if (state.screen === 'playing') {
      handleHumanInputs(dt);
      wasm.step(dt);

      const clashK = wasm.get_frame_clash_kills();
      const encK = wasm.get_frame_encircle_kills();
      const pinK = wasm.get_frame_wall_pin_kills();
      const avgSpd = wasm.get_frame_avg_speed();
      const anySurge = wasm.get_frame_any_surge() > 0;
      audio.update(avgSpd, clashK, encK, true, anySurge);

      if (encK >= 2) {
        state.encircleBannerTimer = 1.1;
        state.encircleBannerAnvil = pinK > 0;
      } else if (state.encircleBannerTimer > 0) {
        state.encircleBannerTimer = Math.max(0, state.encircleBannerTimer - dt);
      }

      if (wasm.get_match_state() !== 0) {
        const data = getWasmData();
        updateHud(data);
        showResults(data);
      }
    } else if (state.screen === 'gameover') {
      renderer.targetYaw += dt * 0.32;
      wasm.step(dt * 0.38);
      audio.update(0, 0, 0, false, false);
    } else {
      audio.update(0, 0, 0, false, false);
    }

    const data = getWasmData();
    renderer.render(dt, data);

    hudAccum += dt;
    if (state.screen === 'playing' && hudAccum >= 0.08) {
      hudAccum = 0;
      updateHud(data);
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

boot().catch((err) => {
  console.error('SANDSTORM 3D boot failed:', err);
  document.body.innerHTML = `<div style="padding:32px;color:#ff6b6b;font-family:monospace;"><h2>SANDSTORM 3D Error</h2><pre>${err.message}</pre></div>`;
});
