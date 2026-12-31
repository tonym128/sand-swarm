// BLOODFORGE — Sand Swarm v4 (Blood -> WASM + WebGL2)
// Complete SP & MP Game Loop, Pure Blood WASM Loader, Input, HUD & Debug Hook

import { ForgeRenderer, WORLD_W, WORLD_H, PLAY_TOP, FACTION_PALETTE } from './renderer.js';
import { ForgeAudio } from './audio.js';
import { setupMobile } from '../../shared/mobile.js';

const MODES = [
  { id: '1v1', idx: 0, label: '1v1 Duel',  players: 2, desc: 'Head-to-head obsidian duel' },
  { id: '3p',  idx: 1, label: '3P FFA',    players: 3, desc: 'Three-way crucible ambush' },
  { id: '4p',  idx: 2, label: '4P FFA',    players: 4, desc: 'Four-corner alchemical clash' },
  { id: '2v2', idx: 3, label: '2v2 Teams', players: 4, desc: 'Order of Crimson vs Order of Aether' },
];

const ARENAS = [
  { id: 0, name: 'Crucible Split',    desc: 'Central obsidian diamond anvil & 4 flanking bastions' },
  { id: 1, name: 'The Bloodgate',     desc: 'Twin angled forge wedges & wide outer flank canals' },
  { id: 2, name: "Alchemist's Ring",  desc: 'Four-gate circular sanctum — trap rivals inside' },
  { id: 3, name: 'Anvil Bastions',    desc: 'Staggered monolithic slabs built for wall-pin crushes' },
  { id: 4, name: 'Shattered Foundry', desc: 'Multi-corridor ruins & diagonal ambush pillars' },
  { id: 5, name: 'Obsidian Crown',    desc: 'Royal hexagonal crucible with twin V-anvils' },
  { id: 6, name: 'Heart of the Forge', desc: 'Concentric alchemical furnace chambers & 4 outer anvil walls' },
];

const DIFFS = [
  { id: 0, label: 'Novice' },
  { id: 1, label: 'Alchemist' },
  { id: 2, label: 'Overlord' },
];

const TIMERS = [
  { secs: 120, label: '2:00 Blitz' },
  { secs: 150, label: '2:30 Standard' },
  { secs: 240, label: '4:00 Epic' },
];

const MP_CONTROLS = [
  { label: 'Mouse',      hint: 'Cursor + Hold Click Surge (or WASD)' },
  { label: 'Arrow Keys', hint: '↑↓←→ + R-Shift / Enter Surge' },
  { label: 'W A S D',    hint: 'W A S D + L-Shift Surge' },
  { label: 'I J K L',    hint: 'I J K L + Space Surge' },
];

// Shared WASM buffer offsets (mirrors v4/blood_sim/sim.blood)
const SIM_OFFSETS = {
  OFF_RENDER: 32000,
  OFF_OBSTACLES: 51200,
  OFF_PLAYERS_F: 51328,
  OFF_HOTSPOTS: 51392,
  OFF_SHOCKWAVES: 51408,
  OFF_SPARKS: 51536,
  OFF_GLOBALS_F: 53584,
  OFF_SCORCHES: 53616,
  OFF_SIPHON_F: 53872,
  OFF_CONFIG_I: 13200,
  OFF_PLAYER_I: 13232,
  OFF_TEAM_CNT: 13264,
};

class BloodWasmSim {
  constructor(instance, wasmBytes) {
    this.e = instance.exports;
    this.wasmBytes = wasmBytes;
    if (this.e.__wasm_call_ctors) this.e.__wasm_call_ctors();

    this.fLen = this.e.bf_fbuf_len() >>> 0;
    this.iLen = this.e.bf_ibuf_len() >>> 0;
    this.fPtr = this.e.blood_alloc(this.fLen * 4, 16) >>> 0;
    this.iPtr = this.e.blood_alloc(this.iLen * 4, 16) >>> 0;
    if (!this.fPtr || !this.iPtr) {
      throw new Error('Blood WASM blood_alloc failed');
    }

    Object.assign(this, SIM_OFFSETS);
    this._refreshViews();
  }

  _refreshViews() {
    const buf = this.e.memory.buffer;
    if (!this.fbuf || this.fbuf.buffer !== buf) {
      this.fbuf = new Float32Array(buf, this.fPtr, this.fLen);
      this.ibuf = new Int32Array(buf, this.iPtr, this.iLen);
    }
  }

  initMatch(mode, arenaId, aiDiff, matchSecs, humanMask, seed) {
    const spawned = this.e.bf_init_match(
      this.fPtr, this.fLen,
      this.iPtr, this.iLen,
      mode | 0, arenaId | 0, aiDiff | 0,
      matchSecs, humanMask | 0, seed | 0
    ) >>> 0;
    this._refreshViews();
    return spawned;
  }

  setInput(player, cx, cy, surge) {
    this.e.bf_set_input(this.fPtr, this.fLen, this.iPtr, this.iLen, player | 0, cx, cy, surge ? 1 : 0);
  }

  step(dt) {
    const winner = this.e.bf_step(this.fPtr, this.fLen, this.iPtr, this.iLen, dt) | 0;
    this._refreshViews();
    return winner;
  }
}

class BloodforgeApp {
  constructor() {
    this.sim = null;
    this.renderer = null;
    this.audio = new ForgeAudio();

    this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'gameover'
    this.lobbyTab = 'sp'; // 'sp' | 'mp'
    this.modeIdx = 0;
    this.arenaId = 0;
    this.aiDiff = 1;
    this.matchSeconds = 150;
    this.quality = 'ultra';
    this.mpHumanSlots = [true, true, false, false];
    this.mpScores = [0, 0, 0, 0];
    this.mpTeamScores = [0, 0];
    this.mpMatches = 0;

    this.spProgress = this._loadProgress();

    // Input state
    this.keys = new Set();
    this.mouseDown = false;
    this.touchSurge = false; // on-screen SURGE button (touch screens)
    this.mouseWorld = { x: 220, y: 385, active: false };
    this.cursors = [
      { x: 155, y: 385 },
      { x: 1125, y: 385 },
      { x: 185, y: 560 },
      { x: 1095, y: 560 },
    ];
    this.victorySlowMoTimer = 0;
    this.pendingWinner = -1;

    // Honest unclamped FPS telemetry
    this.lastFrameTime = performance.now();
    this.fps = 60;
    this.fpsFrames = 0;
    this.fpsElapsed = 0;
    this.uiTick = 0;

    // Cached HUD DOM nodes
    this.hudChipEls = [];
    this.hudBarEls = [];
    this.cursorTagEls = [];
    this.calloutEls = [];

    this._cacheDom();
    this._bindEvents();
    this._exposeDebugHook();
    this._init();
  }

  _loadProgress() {
    try {
      const raw = JSON.parse(localStorage.getItem('bloodforge_v4_progress') || 'null');
      if (raw) return raw;
    } catch {}
    return { wins: 0, streak: 0, bestStreak: 0, clearedArenas: [] };
  }

  _saveProgress() {
    try {
      localStorage.setItem('bloodforge_v4_progress', JSON.stringify(this.spProgress));
    } catch {}
  }

  _cacheDom() {
    this.canvas = document.getElementById('game-canvas');
    this.stage = document.getElementById('stage-wrap');
    this.cursorLayer = document.getElementById('cursor-labels');
    this.calloutLayer = document.getElementById('callout-layer');

    this.hud = document.getElementById('hud');
    this.menuOverlay = document.getElementById('menu-overlay');
    this.pauseOverlay = document.getElementById('pause-overlay');
    this.gameoverOverlay = document.getElementById('gameover-overlay');
    this.initError = document.getElementById('init-error');

    this.tabSpBtn = document.getElementById('tab-sp');
    this.tabMpBtn = document.getElementById('tab-mp');
    this.modeGroup = document.getElementById('mode-buttons');
    this.arenaGroup = document.getElementById('arena-buttons');
    this.arenaDesc = document.getElementById('arena-desc');
    this.diffSection = document.getElementById('diff-section');
    this.diffGroup = document.getElementById('diff-buttons');
    this.timerGroup = document.getElementById('timer-buttons');
    this.mpSection = document.getElementById('mp-section');
    this.mpSlotsEl = document.getElementById('mp-slots');
    this.spProgBadge = document.getElementById('sp-progress-badge');

    this.hudModeTag = document.getElementById('hud-mode-tag');
    this.hudPlayers = document.getElementById('hud-players');
    this.hudDomBar = document.getElementById('hud-dominance-bar');
    this.hudTimer = document.getElementById('hud-timer');
    this.hudFps = document.getElementById('hud-fps');
    this.encBanner = document.getElementById('encirclement-banner');

    this.btnStart = document.getElementById('btn-start');
    this.btnQuality = document.getElementById('btn-quality');
    this.btnPause = document.getElementById('btn-pause');
    this.btnRestart = document.getElementById('btn-restart');
    this.btnMute = document.getElementById('btn-mute');
    this.btnMenu = document.getElementById('btn-menu');

    this.btnResume = document.getElementById('btn-resume');
    this.btnPauseRestart = document.getElementById('btn-pause-restart');
    this.btnPauseMenu = document.getElementById('btn-pause-menu');

    this.goTitle = document.getElementById('go-title');
    this.goSub = document.getElementById('go-sub');
    this.goStats = document.getElementById('go-stats');
    this.goSession = document.getElementById('go-session');
    this.btnRematch = document.getElementById('btn-rematch');
    this.btnNextArena = document.getElementById('btn-next-arena');
    this.btnGoMenu = document.getElementById('btn-go-menu');
  }

  _bindEvents() {
    this.tabSpBtn.addEventListener('click', () => {
      this.lobbyTab = 'sp';
      this._renderMenuControls();
    });
    this.tabMpBtn.addEventListener('click', () => {
      this.lobbyTab = 'mp';
      this._renderMenuControls();
    });

    this.btnStart.addEventListener('click', () => this.startMatch());
    this.btnQuality.addEventListener('click', () => {
      this.quality = this.quality === 'ultra' ? 'fast' : 'ultra';
      if (this.renderer) this.renderer.setQuality(this.quality);
      this.btnQuality.textContent = this.quality === 'ultra' ? 'FX: Ultra' : 'FX: Fast';
    });
    this.btnPause.addEventListener('click', () => this.togglePause());
    this.btnRestart.addEventListener('click', () => this.startMatch());
    this.btnMute.addEventListener('click', () => {
      const m = this.audio.toggleMute();
      this.btnMute.textContent = m ? 'Sound: Off' : 'Sound: On';
    });
    this.btnMenu.addEventListener('click', () => this.showMenu());

    this.btnResume.addEventListener('click', () => this.togglePause());
    this.btnPauseRestart.addEventListener('click', () => this.startMatch());
    this.btnPauseMenu.addEventListener('click', () => this.showMenu());

    this.btnRematch.addEventListener('click', () => this.startMatch());
    this.btnNextArena.addEventListener('click', () => {
      this.arenaId = (this.arenaId + 1) % ARENAS.length;
      this._renderMenuControls();
      this.startMatch();
    });
    this.btnGoMenu.addEventListener('click', () => this.showMenu());

    // Pointer input mapped cleanly into 1280x720 world coordinates
    const updateMouse = (e) => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const wx = ((e.clientX - rect.left) / rect.width) * WORLD_W;
      const wy = ((e.clientY - rect.top) / rect.height) * WORLD_H;
      this.mouseWorld.x = Math.max(14, Math.min(WORLD_W - 14, wx));
      this.mouseWorld.y = Math.max(PLAY_TOP, Math.min(WORLD_H - 14, wy));
      this.mouseWorld.active = true;
    };
    this.canvas.addEventListener('pointermove', updateMouse);
    this.canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        // Touch steers only; Surge on touch screens is the on-screen SURGE button.
        e.preventDefault();
        this.audio.unlock();
        updateMouse(e);
      } else if (e.button === 0) {
        this.mouseDown = true;
        this.audio.unlock();
        updateMouse(e);
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (e.button === 0 && e.pointerType !== 'touch') this.mouseDown = false;
    });
    setupMobile({
      isPlaying: () => this.state === 'playing',
      onSurge: (held) => {
        this.touchSurge = held;
        if (held) this.audio.unlock();
      },
      accent: '#ff2e4c',
    });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) && this.state === 'playing') {
        e.preventDefault();
      }
      this.keys.add(code);
      if (code === 'KeyP' || code === 'Escape') {
        if (this.state === 'playing' || this.state === 'paused') this.togglePause();
      } else if (code === 'KeyR' && (this.state === 'playing' || this.state === 'paused')) {
        this.startMatch();
      } else if (code === 'KeyM') {
        const m = this.audio.toggleMute();
        this.btnMute.textContent = m ? 'Sound: Off' : 'Sound: On';
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
  }

  _renderMenuControls() {
    this.tabSpBtn.classList.toggle('active', this.lobbyTab === 'sp');
    this.tabMpBtn.classList.toggle('active', this.lobbyTab === 'mp');
    this.diffSection.hidden = this.lobbyTab !== 'sp';
    this.mpSection.hidden = this.lobbyTab !== 'mp';

    // Modes
    this.modeGroup.innerHTML = '';
    MODES.forEach((m) => {
      const btn = document.createElement('button');
      btn.className = 'pill-btn' + (this.modeIdx === m.idx ? ' active' : '');
      btn.textContent = m.label;
      btn.title = m.desc;
      btn.addEventListener('click', () => {
        this.modeIdx = m.idx;
        this._renderMenuControls();
      });
      this.modeGroup.appendChild(btn);
    });

    // AI Difficulty
    this.diffGroup.innerHTML = '';
    DIFFS.forEach((d) => {
      const btn = document.createElement('button');
      btn.className = 'chip-btn' + (this.aiDiff === d.id ? ' active' : '');
      btn.textContent = d.label;
      btn.addEventListener('click', () => {
        this.aiDiff = d.id;
        this._renderMenuControls();
      });
      this.diffGroup.appendChild(btn);
    });

    // Timers
    this.timerGroup.innerHTML = '';
    TIMERS.forEach((t) => {
      const btn = document.createElement('button');
      btn.className = 'chip-btn' + (this.matchSeconds === t.secs ? ' active' : '');
      btn.textContent = t.label;
      btn.addEventListener('click', () => {
        this.matchSeconds = t.secs;
        this._renderMenuControls();
      });
      this.timerGroup.appendChild(btn);
    });

    // Arenas (7 crucibles — balanced 4+3 grid with featured Heart of the Forge, zero scrollbars!)
    this.arenaGroup.innerHTML = '';
    ARENAS.forEach((a) => {
      const cleared = this.spProgress.clearedArenas.includes(a.id);
      const btn = document.createElement('button');
      btn.className = 'arena-card' + (this.arenaId === a.id ? ' active' : '') + (a.id === 6 ? ' featured-arena' : '');
      btn.innerHTML = `<span class="arena-name">${a.name}</span>${cleared ? '<span class="arena-star">★</span>' : ''}`;
      btn.addEventListener('click', () => {
        this.arenaId = a.id;
        this._renderMenuControls();
        this._previewCurrentArena();
      });
      this.arenaGroup.appendChild(btn);
    });
    this.arenaDesc.textContent = ARENAS[this.arenaId].desc;

    // MP player slots
    const numP = MODES[this.modeIdx].players;
    this.mpSlotsEl.innerHTML = '';
    for (let i = 0; i < numP; i++) {
      const isHuman = this.mpHumanSlots[i];
      const pal = FACTION_PALETTE[i];
      const teamBadge = this.modeIdx === 3
        ? (i < 2 ? '<span class="slot-team t0">Crimson Order</span>' : '<span class="slot-team t1">Aether Order</span>')
        : '';
      const row = document.createElement('div');
      row.className = 'mp-slot';
      row.innerHTML = `
        <span class="slot-dot" style="background:${pal.hex}"></span>
        <span class="slot-name">P${i + 1} ${pal.name} ${teamBadge}</span>
        <span class="slot-ctrl">${isHuman ? MP_CONTROLS[i].label : 'Flanking AI'}</span>
        <button class="slot-toggle ${isHuman ? 'human' : 'ai'}">${isHuman ? 'Human' : 'AI'}</button>
      `;
      row.querySelector('.slot-toggle').addEventListener('click', () => {
        // Keep at least 2 humans if possible, or allow flexible human/AI combos
        this.mpHumanSlots[i] = !this.mpHumanSlots[i];
        this._renderMenuControls();
      });
      this.mpSlotsEl.appendChild(row);
    }

    // Progression badge
    const clr = this.spProgress.clearedArenas.length;
    this.spProgBadge.textContent = this.lobbyTab === 'sp'
      ? `Crucible Record: ${this.spProgress.wins} Wins · Streak ${this.spProgress.streak} (Best ${this.spProgress.bestStreak}) · ${clr}/${ARENAS.length} Arenas ★`
      : `Local Session: ${this.mpMatches} Matches Played · P1 ${this.mpScores[0]} – P2 ${this.mpScores[1]}`;
  }

  async _init() {
    this._renderMenuControls();
    try {
      this.renderer = new ForgeRenderer(this.canvas);
      const resp = await fetch('./bloodforge.wasm');
      if (!resp.ok) throw new Error(`HTTP ${resp.status} loading bloodforge.wasm`);
      const bytes = await resp.arrayBuffer();
      const { instance } = await WebAssembly.instantiate(bytes, {});
      this.sim = new BloodWasmSim(instance, bytes.byteLength);

      // Start an idle live AI showcase behind the menu so the crucible is alive immediately!
      this._previewCurrentArena();
      requestAnimationFrame((t) => this._loop(t));
    } catch (err) {
      console.error('BLOODFORGE init failed:', err);
      this.initError.textContent = 'Initialization Error: ' + (err?.message || String(err));
      this.initError.hidden = false;
    }
  }

  _previewCurrentArena() {
    if (!this.sim || this.state !== 'menu') return;
    this.sim.initMatch(0, this.arenaId, 1, 150, 0, (Date.now() & 0x7fffffff) | 1);
    if (this.renderer) {
      const obsCount = this.sim.ibuf[this.sim.OFF_CONFIG_I + 6];
      this.renderer.bakeArena(this.arenaId, this.sim.fbuf, this.sim.OFF_OBSTACLES, obsCount);
    }
  }

  _computeHumanMask() {
    const numP = MODES[this.modeIdx].players;
    if (this.lobbyTab === 'sp') return 1; // P1 human vs AI
    let mask = 0;
    for (let i = 0; i < numP; i++) {
      if (this.mpHumanSlots[i]) mask |= (1 << i);
    }
    if (mask === 0) mask = 3;
    return mask;
  }

  startMatch() {
    if (!this.sim) return;
    this.audio.playMatchStart();

    const humanMask = this._computeHumanMask();
    const seed = ((Date.now() ^ (Math.random() * 0x7fffffff)) | 1) >>> 0;
    this.sim.initMatch(this.modeIdx, this.arenaId, this.aiDiff, this.matchSeconds, humanMask, seed);

    // Sync initial cursor coordinates from Blood WASM spawn positions
    const numP = MODES[this.modeIdx].players;
    for (let p = 0; p < numP; p++) {
      const pf = this.sim.OFF_PLAYERS_F + p * 16;
      this.cursors[p].x = this.sim.fbuf[pf + 0];
      this.cursors[p].y = this.sim.fbuf[pf + 1];
    }
    this.mouseWorld.x = this.cursors[0].x;
    this.mouseWorld.y = this.cursors[0].y;
    this.mouseWorld.active = false;

    this.victorySlowMoTimer = 0;
    this.pendingWinner = -1;
    this.state = 'playing';

    if (this.renderer) {
      const obsCount = this.sim.ibuf[this.sim.OFF_CONFIG_I + 6];
      this.renderer.bakeArena(this.arenaId, this.sim.fbuf, this.sim.OFF_OBSTACLES, obsCount);
    }

    this._buildHudNodes();
    this._syncOverlays();
  }

  showMenu() {
    this.state = 'menu';
    this.victorySlowMoTimer = 0;
    this.pendingWinner = -1;
    this._renderMenuControls();
    this._syncOverlays();
    this._previewCurrentArena();
  }

  togglePause() {
    if (this.state === 'playing') {
      this.state = 'paused';
      this._syncOverlays();
    } else if (this.state === 'paused') {
      this.state = 'playing';
      this.lastFrameTime = performance.now();
      this._syncOverlays();
    }
  }

  _syncOverlays() {
    this.menuOverlay.classList.toggle('visible', this.state === 'menu');
    this.pauseOverlay.classList.toggle('visible', this.state === 'paused');
    this.gameoverOverlay.classList.toggle('visible', this.state === 'gameover');
    this.hud.classList.toggle('visible', this.state !== 'menu');
    if (this.state !== 'playing') {
      this.encBanner.classList.remove('visible');
      this.calloutLayer.innerHTML = '';
      this.calloutEls = [];
    }
  }

  _buildHudNodes() {
    const mode = MODES[this.modeIdx];
    const numP = mode.players;
    this.hudModeTag.textContent = `${mode.label} · ${ARENAS[this.arenaId].name}`;

    this.hudPlayers.innerHTML = '';
    this.hudDomBar.innerHTML = '';
    this.cursorLayer.innerHTML = '';
    this.hudChipEls = [];
    this.hudBarEls = [];
    this.cursorTagEls = [];

    if (this.modeIdx === 3) {
      // Grouped 2v2 Team HUD (Order of Crimson vs Order of Aether)
      const t0 = document.createElement('div');
      t0.className = 'team-chip team-0';
      t0.innerHTML = `<span class="team-title">CRIMSON ORDER</span><strong class="team-val">1600</strong><span class="team-sub">P1 800 · P2 800</span>`;
      const vs = document.createElement('span');
      vs.className = 'team-vs';
      vs.textContent = 'VS';
      const t1 = document.createElement('div');
      t1.className = 'team-chip team-1';
      t1.innerHTML = `<span class="team-title">AETHER ORDER</span><strong class="team-val">1600</strong><span class="team-sub">P3 800 · P4 800</span>`;
      this.hudPlayers.append(t0, vs, t1);
      this.hudChipEls = [t0, t1];
    } else {
      for (let p = 0; p < numP; p++) {
        const pal = FACTION_PALETTE[p];
        const isH = this.sim.ibuf[this.sim.OFF_PLAYER_I + p * 8] !== 0;
        const el = document.createElement('div');
        el.className = 'player-chip';
        el.style.borderColor = pal.hex;
        el.innerHTML = `<span class="chip-dot" style="background:${pal.hex}"></span><span class="chip-lbl">P${p + 1}${isH ? '' : ' AI'}</span><strong class="chip-val">0</strong>`;
        this.hudPlayers.appendChild(el);
        this.hudChipEls.push(el);
      }
    }

    for (let p = 0; p < numP; p++) {
      const seg = document.createElement('div');
      seg.className = 'dom-seg';
      seg.style.background = FACTION_PALETTE[p].hex;
      this.hudDomBar.appendChild(seg);
      this.hudBarEls.push(seg);

      const tag = document.createElement('div');
      tag.className = 'cursor-tag';
      tag.style.color = FACTION_PALETTE[p].hex;
      const isH = this.sim.ibuf[this.sim.OFF_PLAYER_I + p * 8] !== 0;
      tag.textContent = isH ? `P${p + 1}` : `AI${p + 1}`;
      this.cursorLayer.appendChild(tag);
      this.cursorTagEls.push(tag);
    }

    // Pre-create max 2 de-clustered callout badges
    this.calloutLayer.innerHTML = '';
    this.calloutEls = [];
    for (let h = 0; h < 2; h++) {
      const c = document.createElement('div');
      c.className = 'callout-pill';
      c.style.display = 'none';
      this.calloutLayer.appendChild(c);
      this.calloutEls.push(c);
    }
  }

  _updateHumanInputs(dt) {
    const numP = MODES[this.modeIdx].players;
    const speed = 560 * dt;
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];

    for (let p = 0; p < numP; p++) {
      const isH = this.sim.ibuf[this.sim.OFF_PLAYER_I + p * 8] !== 0;
      if (!isH) continue;

      let cx = this.cursors[p].x;
      let cy = this.cursors[p].y;
      let surge = false;

      if (p === 0) {
        if (this.mouseWorld.active) {
          cx = this.mouseWorld.x;
          cy = this.mouseWorld.y;
        }
        // Allow WASD fallback for P1 when P3 is not human
        const p3Human = numP >= 3 && this.sim.ibuf[this.sim.OFF_PLAYER_I + 2 * 8] !== 0;
        if (!p3Human) {
          let kx = 0, ky = 0;
          if (this.keys.has('KeyA')) kx -= 1;
          if (this.keys.has('KeyD')) kx += 1;
          if (this.keys.has('KeyW')) ky -= 1;
          if (this.keys.has('KeyS')) ky += 1;
          if (kx || ky) {
            const len = Math.hypot(kx, ky);
            cx += (kx / len) * speed;
            cy += (ky / len) * speed;
            this.mouseWorld.x = cx;
            this.mouseWorld.y = cy;
          }
        }
        surge = this.mouseDown || this.touchSurge || this.keys.has('ShiftLeft') || this.keys.has('Space');
      } else if (p === 1) {
        let kx = 0, ky = 0;
        if (this.keys.has('ArrowLeft')) kx -= 1;
        if (this.keys.has('ArrowRight')) kx += 1;
        if (this.keys.has('ArrowUp')) ky -= 1;
        if (this.keys.has('ArrowDown')) ky += 1;
        if (kx || ky) {
          const len = Math.hypot(kx, ky);
          cx += (kx / len) * speed;
          cy += (ky / len) * speed;
        }
        surge = this.keys.has('ShiftRight') || this.keys.has('Enter');
      } else if (p === 2) {
        let kx = 0, ky = 0;
        if (this.keys.has('KeyA')) kx -= 1;
        if (this.keys.has('KeyD')) kx += 1;
        if (this.keys.has('KeyW')) ky -= 1;
        if (this.keys.has('KeyS')) ky += 1;
        if (kx || ky) {
          const len = Math.hypot(kx, ky);
          cx += (kx / len) * speed;
          cy += (ky / len) * speed;
        }
        surge = this.keys.has('ShiftLeft');
      } else if (p === 3) {
        let kx = 0, ky = 0;
        if (this.keys.has('KeyJ')) kx -= 1;
        if (this.keys.has('KeyL')) kx += 1;
        if (this.keys.has('KeyI')) ky -= 1;
        if (this.keys.has('KeyK')) ky += 1;
        if (kx || ky) {
          const len = Math.hypot(kx, ky);
          cx += (kx / len) * speed;
          cy += (ky / len) * speed;
        }
        surge = this.keys.has('Space');
      }

      // Gamepad support per player slot
      const gp = pads[p];
      if (gp) {
        const ax = gp.axes[0] || 0;
        const ay = gp.axes[1] || 0;
        if (Math.hypot(ax, ay) > 0.16) {
          cx += ax * speed * 1.15;
          cy += ay * speed * 1.15;
          if (p === 0) {
            this.mouseWorld.x = cx;
            this.mouseWorld.y = cy;
          }
        }
        if ((gp.buttons[0] && gp.buttons[0].pressed) || (gp.buttons[7] && gp.buttons[7].pressed)) {
          surge = true;
        }
      }

      cx = Math.max(14, Math.min(WORLD_W - 14, cx));
      cy = Math.max(PLAY_TOP, Math.min(WORLD_H - 14, cy));
      this.cursors[p].x = cx;
      this.cursors[p].y = cy;
      this.sim.setInput(p, cx, cy, surge);
    }
  }

  _updateHud() {
    const ib = this.sim.ibuf;
    const fb = this.sim.fbuf;
    const numP = ib[this.sim.OFF_CONFIG_I + 2];

    let totalSand = 0;
    const counts = [];
    for (let p = 0; p < numP; p++) {
      const c = ib[this.sim.OFF_PLAYER_I + p * 8 + 2];
      counts.push(c);
      totalSand += c;
    }

    if (this.modeIdx === 3 && this.hudChipEls.length === 2) {
      const t0 = counts[0] + counts[1];
      const t1 = counts[2] + counts[3];
      this.hudChipEls[0].querySelector('.team-val').textContent = t0;
      this.hudChipEls[0].querySelector('.team-sub').textContent = `P1 ${counts[0]} · P2 ${counts[1]}`;
      this.hudChipEls[1].querySelector('.team-val').textContent = t1;
      this.hudChipEls[1].querySelector('.team-sub').textContent = `P3 ${counts[2]} · P4 ${counts[3]}`;
    } else {
      for (let p = 0; p < numP && p < this.hudChipEls.length; p++) {
        const el = this.hudChipEls[p];
        el.querySelector('.chip-val').textContent = counts[p];
        el.classList.toggle('eliminated', counts[p] <= 0);
      }
    }

    const denom = Math.max(1, totalSand);
    for (let p = 0; p < numP && p < this.hudBarEls.length; p++) {
      this.hudBarEls[p].style.width = ((counts[p] / denom) * 100).toFixed(1) + '%';
    }

    // Timer & Honest Unclamped FPS
    const rem = Math.max(0, Math.ceil(fb[this.sim.OFF_GLOBALS_F + 0]));
    const mins = Math.floor(rem / 60);
    const secs = rem % 60;
    this.hudTimer.textContent = `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    this.hudFps.textContent = `${Math.round(this.fps)} FPS`;

    // Encirclement / Anvil / Blood Siphon Banner (strictly hidden when idle!)
    const bTier = fb[this.sim.OFF_GLOBALS_F + 9];
    const bTmr = fb[this.sim.OFF_GLOBALS_F + 10];
    let bestSiphon = 0;
    let bestSiphonP = -1;
    for (let p = 0; p < numP; p++) {
      const ck = fb[this.sim.OFF_SIPHON_F + p * 4];
      if (ck > bestSiphon) { bestSiphon = ck; bestSiphonP = p; }
    }
    if (bTier >= 1.5 && bTmr > 0.05 && this.state === 'playing') {
      const chainTag = bestSiphon >= 12 ? ` · SIPHON CHAIN ${Math.floor(bestSiphon)}` : '';
      this.encBanner.textContent = bTier >= 2.5
        ? `⚡ BLOOD CRUSH! ×6.0 ENCIRCLEMENT${chainTag} ⚡`
        : `⚒ MONOLITH ANVIL PIN! ×4.5${chainTag} ⚒`;
      this.encBanner.className = 'visible ' + (bTier >= 2.5 ? 'tier-crush' : 'tier-anvil');
    } else if (bestSiphon >= 15 && this.state === 'playing' && bestSiphonP >= 0) {
      this.encBanner.textContent = `🔥 P${bestSiphonP + 1} BLOOD SIPHON CHAIN ×${Math.floor(bestSiphon)} — SURGE RECHARGING! 🔥`;
      this.encBanner.className = 'visible tier-anvil';
    } else {
      this.encBanner.className = '';
    }

    // Update cursor tags & de-clustered hotspot callouts
    const rect = this.canvas.getBoundingClientRect();
    const sx = rect.width / WORLD_W;
    const sy = rect.height / WORLD_H;
    // The label layers cover the whole stage; offset by where the (letterboxed) canvas sits.
    const layerRect = this.cursorLayer.getBoundingClientRect();
    const ox = rect.left - layerRect.left;
    const oy = rect.top - layerRect.top;

    for (let p = 0; p < numP && p < this.cursorTagEls.length; p++) {
      const tag = this.cursorTagEls[p];
      if (counts[p] <= 0) {
        tag.style.display = 'none';
        continue;
      }
      const pf = this.sim.OFF_PLAYERS_F + p * 16;
      const cx = fb[pf + 0];
      const cy = fb[pf + 1];
      tag.style.display = 'block';
      tag.style.transform = `translate(${(ox + cx * sx).toFixed(1)}px, ${(oy + cy * sy - 28).toFixed(1)}px)`;
    }

    for (let h = 0; h < 2 && h < this.calloutEls.length; h++) {
      const el = this.calloutEls[h];
      const hb = this.sim.OFF_HOTSPOTS + h * 8;
      if (fb[hb + 0] > 0.5 && this.state === 'playing') {
        const hx = fb[hb + 1];
        const hy = Math.max(PLAY_TOP + 22, fb[hb + 2] - 28);
        const tier = fb[hb + 3];
        const mult = fb[hb + 4];
        el.style.display = 'block';
        el.textContent = tier >= 2.5
          ? `BLOOD CRUSH ×${mult.toFixed(1)}!`
          : tier >= 1.5
            ? `ANVIL PIN ×${mult.toFixed(1)}!`
            : `FLANK ×${mult.toFixed(1)}`;
        el.className = 'callout-pill ' + (tier >= 2.5 ? 'c-crush' : tier >= 1.5 ? 'c-anvil' : 'c-flank');
        el.style.transform = `translate(${(ox + hx * sx).toFixed(1)}px, ${(oy + hy * sy).toFixed(1)}px)`;
      } else {
        el.style.display = 'none';
      }
    }
  }

  _finishMatch(winner) {
    this.state = 'gameover';
    const ib = this.sim.ibuf;
    const fb = this.sim.fbuf;
    const numP = ib[this.sim.OFF_CONFIG_I + 2];

    let title = 'STALEMATE';
    let color = '#e8d7c0';
    let playerWon = false;

    if (winner === 99) {
      title = 'CRUCIBLE DRAW';
    } else if (this.modeIdx === 3) {
      if (winner === 10) {
        title = 'CRIMSON ORDER VICTORY';
        color = '#ff4d67';
        playerWon = true;
      } else {
        title = 'AETHER ORDER VICTORY';
        color = '#00e5c8';
        playerWon = false;
      }
      if (this.lobbyTab === 'mp') {
        this.mpMatches += 1;
        if (winner === 10) this.mpTeamScores[0] += 1;
        else if (winner === 11) this.mpTeamScores[1] += 1;
      }
    } else if (winner >= 0 && winner < numP) {
      const pal = FACTION_PALETTE[winner];
      color = pal.hex;
      if (this.lobbyTab === 'sp') {
        playerWon = winner === 0;
        title = playerWon ? 'VICTORY IN THE CRUCIBLE' : `DEFEAT — ${pal.name.toUpperCase()} WINS`;
      } else {
        title = `P${winner + 1} ${pal.name.toUpperCase()} WINS!`;
        playerWon = true;
        this.mpMatches += 1;
        this.mpScores[winner] += 1;
      }
    }

    if (this.lobbyTab === 'sp') {
      if (playerWon) {
        this.spProgress.wins += 1;
        this.spProgress.streak += 1;
        if (this.spProgress.streak > this.spProgress.bestStreak) {
          this.spProgress.bestStreak = this.spProgress.streak;
        }
        if (!this.spProgress.clearedArenas.includes(this.arenaId)) {
          this.spProgress.clearedArenas.push(this.arenaId);
        }
      } else {
        this.spProgress.streak = 0;
      }
      this._saveProgress();
    }

    this.audio.playMatchEnd(playerWon);

    this.goTitle.textContent = title;
    this.goTitle.style.color = color;
    const elapsed = Math.round(fb[this.sim.OFF_GLOBALS_F + 1]);
    this.goSub.textContent = `${MODES[this.modeIdx].label} · ${ARENAS[this.arenaId].name} · Match Time ${Math.floor(elapsed / 60)}:${(elapsed % 60).toString().padStart(2, '0')}`;

    // Build detailed per-faction stat rows
    let rowsHtml = '';
    for (let p = 0; p < numP; p++) {
      const pi = this.sim.OFF_PLAYER_I + p * 8;
      const pf = this.sim.OFF_PLAYERS_F + p * 16;
      const pal = FACTION_PALETTE[p];
      const sand = ib[pi + 2];
      const kills = ib[pi + 4];
      const enc = ib[pi + 5];
      const anvil = ib[pi + 6];
      const peak = Math.max(1.0, fb[pf + 13]);
      rowsHtml += `
        <div class="stat-row">
          <span class="stat-who"><i class="slot-dot" style="background:${pal.hex}"></i>P${p + 1} ${pal.name}</span>
          <span>${sand} sand</span>
          <span>${kills} kills</span>
          <span>${enc} encircle</span>
          <span>${anvil} anvil</span>
          <span>×${peak.toFixed(1)} peak</span>
        </div>
      `;
    }
    this.goStats.innerHTML = rowsHtml;

    if (this.lobbyTab === 'mp') {
      if (this.modeIdx === 3) {
        this.goSession.textContent = `Session Scoreboard (${this.mpMatches} matches): Crimson Order ${this.mpTeamScores[0]} — ${this.mpTeamScores[1]} Aether Order`;
      } else {
        const parts = [];
        for (let p = 0; p < numP; p++) parts.push(`P${p + 1}: ${this.mpScores[p]}`);
        this.goSession.textContent = `Session Scoreboard (${this.mpMatches} matches): ${parts.join(' · ')}`;
      }
    } else {
      this.goSession.textContent = `Crucible Record: ${this.spProgress.wins} Wins · Current Streak ${this.spProgress.streak} · ${this.spProgress.clearedArenas.length}/${ARENAS.length} Arenas Cleared ★`;
    }

    this._syncOverlays();
  }

  _loop(now) {
    const rawDt = Math.max(0.001, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    // 100% honest unclamped FPS measurement
    this.fpsFrames += 1;
    this.fpsElapsed += rawDt;
    if (this.fpsElapsed >= 0.35) {
      this.fps = this.fpsFrames / this.fpsElapsed;
      this.fpsFrames = 0;
      this.fpsElapsed = 0;
    }

    const simDt = Math.min(rawDt, 0.033);

    if (this.sim && this.renderer) {
      if (this.state === 'menu') {
        // Gentle background demo battle in Blood WASM
        const w = this.sim.step(simDt * 0.65);
        if (w >= 0) this._previewCurrentArena();
        this.renderer.render(this.sim, simDt);
      } else if (this.state === 'playing') {
        if (this.victorySlowMoTimer > 0) {
          this.victorySlowMoTimer -= rawDt;
          this.sim.step(simDt * 0.25);
          this.renderer.render(this.sim, simDt * 0.25);
          if (this.victorySlowMoTimer <= 0) {
            this._finishMatch(this.pendingWinner);
          }
        } else {
          this._updateHumanInputs(simDt);
          const winner = this.sim.step(simDt);
          this.renderer.render(this.sim, simDt);

          // Procedural Web Audio live telemetry + Siphon Chain forge bell
          const fb = this.sim.fbuf;
          const g = this.sim.OFF_GLOBALS_F;
          this.audio.updateLive(fb[g + 2], fb[g + 4], fb[g + 5], fb[g + 6], fb[g + 7]);
          if (fb[g + 12] >= 1.0) this.audio.playSiphonChain(fb[g + 12]);

          this.uiTick += 1;
          if (this.uiTick % 2 === 0) this._updateHud();

          if (winner >= 0) {
            this.pendingWinner = winner;
            this.victorySlowMoTimer = 1.15;
            this._updateHud();
          }
        }
      } else {
        // Paused or gameover: keep rendering frozen frame cleanly
        this.renderer.render(this.sim, 0);
      }
    }

    requestAnimationFrame((t) => this._loop(t));
  }

  _exposeDebugHook() {
    const app = this;
    window.__SAND_SWARM__ = {
      get version() { return 'v4'; },
      get title() { return 'BLOODFORGE'; },
      get techStack() { return 'Blood -> WASM + WebGL2'; },
      get mode() { return MODES[app.modeIdx].id; },
      get state() { return app.state; },
      get arenaId() { return app.arenaId; },
      get lobbyTab() { return app.lobbyTab; },
      get fps() { return Math.round(app.fps * 10) / 10; },
      get wasmBytes() { return app.sim ? app.sim.wasmBytes : 0; },
      get sandCounts() {
        if (!app.sim) return [];
        const numP = app.sim.ibuf[app.sim.OFF_CONFIG_I + 2];
        const out = [];
        for (let p = 0; p < numP; p++) out.push(app.sim.ibuf[app.sim.OFF_PLAYER_I + p * 8 + 2]);
        return out;
      },
      get stats() {
        if (!app.sim) return null;
        const numP = app.sim.ibuf[app.sim.OFF_CONFIG_I + 2];
        const kills = [], encircleKills = [], wallPinKills = [];
        for (let p = 0; p < numP; p++) {
          const pi = app.sim.OFF_PLAYER_I + p * 8;
          kills.push(app.sim.ibuf[pi + 4]);
          encircleKills.push(app.sim.ibuf[pi + 5]);
          wallPinKills.push(app.sim.ibuf[pi + 6]);
        }
        return { kills, encircleKills, wallPinKills };
      },
      startQuickMatch(mode = '1v1', arenaOrOpts = {}) {
        const m = MODES.find((x) => x.id === mode || String(x.idx) === String(mode)) || MODES[0];
        app.modeIdx = m.idx;
        if (typeof arenaOrOpts === 'number') {
          app.arenaId = ((arenaOrOpts | 0) % ARENAS.length + ARENAS.length) % ARENAS.length;
        } else if (arenaOrOpts && typeof arenaOrOpts === 'object') {
          if (typeof arenaOrOpts.arenaId === 'number') {
            app.arenaId = ((arenaOrOpts.arenaId | 0) % ARENAS.length + ARENAS.length) % ARENAS.length;
          }
          if (arenaOrOpts.lobbyTab === 'mp' || arenaOrOpts.mp === true) app.lobbyTab = 'mp';
          else if (arenaOrOpts.lobbyTab === 'sp' || arenaOrOpts.mp === false) app.lobbyTab = 'sp';
          if (typeof arenaOrOpts.aiDiff === 'number') app.aiDiff = arenaOrOpts.aiDiff;
        }
        app.startMatch();
        return { mode: m.id, arenaId: app.arenaId, state: app.state, sandCounts: this.sandCounts };
      },
      setQuality(q) {
        app.quality = q === 'fast' ? 'fast' : 'ultra';
        if (app.renderer) app.renderer.setQuality(app.quality);
        app.btnQuality.textContent = app.quality === 'ultra' ? 'FX: Ultra' : 'FX: Fast';
      },
      openMenu() { app.showMenu(); },
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new BloodforgeApp();
});
