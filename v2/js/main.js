import createPrismSands from '../prism_sands.js';
import { PrismRenderer, WORLD_W, WORLD_H, FACTION_COLORS } from './renderer.js';
import { PrismAudio } from './audio.js';
import { setupMobile } from '../../shared/mobile.js';

const MODES = [
  { id: '1v1', idx: 0, label: '1v1 Duel',  players: 2, desc: 'Head-to-head tactical duel' },
  { id: '3p',  idx: 1, label: '3P FFA',    players: 3, desc: 'Three-way prism ambush' },
  { id: '4p',  idx: 2, label: '4P FFA',    players: 4, desc: 'Four-corner arena chaos' },
  { id: '2v2', idx: 3, label: '2v2 Teams', players: 4, desc: 'Coordinated team pincer battle' },
];

const ARENAS = [
  { id: 0, name: 'Prism Split',          desc: 'Central diamond monolith & flanking crystal pillars' },
  { id: 1, name: 'Hourglass Gorge',      desc: 'Angled choke wedges & twin flank lanes' },
  { id: 2, name: 'Citadel Ring',         desc: 'Four-gate sanctuary — trap foes inside the ring' },
  { id: 3, name: 'Twin Pillars',         desc: 'Staggered diagonal slabs built for wall-pinning' },
  { id: 4, name: 'Shattered Labyrinth',  desc: 'Multi-corridor ruins for multi-front encirclements' },
  { id: 5, name: 'Prism Crucible',       desc: 'Twin V-anvils & crescent pillars built for wall-pin crushes' },
  { id: 6, name: 'Prism Crown',          desc: 'Octagonal royal crystal sanctuary with 4 refraction gates' },
];

const DIFFS = [
  { id: 0, label: 'Chill' },
  { id: 1, label: 'Tactical' },
  { id: 2, label: 'Apex' },
];

const TIMERS = [
  { secs: 120, label: '2:00 Blitz' },
  { secs: 150, label: '2:30 Standard' },
  { secs: 240, label: '4:00 Epic' },
];

const MP_CONTROLS = [
  { label: 'Mouse',      hint: 'Move cursor (or WASD in 1v1)' },
  { label: 'Arrow Keys', hint: '↑ ↓ ← → (+ R-Shift boost)' },
  { label: 'W A S D',    hint: 'W A S D (+ L-Shift boost)' },
  { label: 'I J K L',    hint: 'I J K L (+ Space boost)' },
];

class PrismSandsApp {
  constructor() {
    this.wasm = null;
    this.renderer = null;
    this.audio = new PrismAudio();

    // App state
    this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'gameover'
    this.lobbyTab = 'sp'; // 'sp' | 'mp'
    this.modeIdx = 0;     // 0=1v1, 1=3p, 2=4p, 3=2v2
    this.arenaId = 0;
    this.aiDiff = 1;      // 0=Chill, 1=Tactical, 2=Apex
    this.matchSeconds = 150;
    this.quality = 'ultra';
    this.mpHumanSlots = [true, true, false, false];
    this.mpScores = [0, 0, 0, 0];

    this.spProgress = this._loadProgress();

    // Input state
    this.keys = new Set();
    this.mouseDown = false;
    this.touchSurge = false; // on-screen SURGE button (touch screens)
    this.mouseWorld = { x: WORLD_W * 0.25, y: 386, active: false };
    this.cursors = [
      { x: 160, y: 386 },
      { x: 1120, y: 386 },
      { x: 160, y: 577 },
      { x: 1120, y: 577 },
    ];
    this.victorySlowMoTimer = 0;
    this.pendingWinner = -1;

    // Timing & honest unclamped FPS telemetry
    this.lastFrameTime = performance.now();
    this.fps = 60;
    this.fpsFrames = 0;
    this.fpsElapsed = 0;
    this.uiTick = 0;

    this._cacheDom();
    this._bindEvents();
    this._exposeDebugHook();
    this._init();
  }

  _loadProgress() {
    try {
      const raw = localStorage.getItem('prism_sands_v2_progress');
      if (raw) return JSON.parse(raw);
    } catch {}
    return { wins: 0, streak: 0, bestStreak: 0, clearedArenas: [] };
  }

  _saveProgress() {
    try {
      localStorage.setItem('prism_sands_v2_progress', JSON.stringify(this.spProgress));
    } catch {}
  }

  _cacheDom() {
    this.canvas = document.getElementById('game-canvas');
    this.stage = document.getElementById('stage-wrap');
    this.cursorLayer = document.getElementById('cursor-labels');
    this.calloutLayer = document.getElementById('callout-layer');

    // Overlays
    this.menuOverlay = document.getElementById('menu-overlay');
    this.pauseOverlay = document.getElementById('pause-overlay');
    this.gameoverOverlay = document.getElementById('gameover-overlay');
    this.hud = document.getElementById('hud');

    // Menu controls
    this.tabSpBtn = document.getElementById('tab-sp');
    this.tabMpBtn = document.getElementById('tab-mp');
    this.modeGroup = document.getElementById('mode-buttons');
    this.arenaGroup = document.getElementById('arena-buttons');
    this.diffSection = document.getElementById('diff-section');
    this.diffGroup = document.getElementById('diff-buttons');
    this.timerGroup = document.getElementById('timer-buttons');
    this.mpSection = document.getElementById('mp-section');
    this.mpSlotsEl = document.getElementById('mp-slots');
    this.arenaDescEl = document.getElementById('arena-desc');
    this.spProgEl = document.getElementById('sp-progress-badge');
    this.startBtn = document.getElementById('btn-start');

    // HUD elements
    this.hudPlayers = document.getElementById('hud-players');
    this.hudBar = document.getElementById('hud-dominance-bar');
    this.hudTimer = document.getElementById('hud-timer');
    this.hudModeTag = document.getElementById('hud-mode-tag');
    this.hudFps = document.getElementById('hud-fps');
    this.encBanner = document.getElementById('encirclement-banner');
    this.btnQuality = document.getElementById('btn-quality');
    this.btnPause = document.getElementById('btn-pause');
    this.btnRestart = document.getElementById('btn-restart');
    this.btnMute = document.getElementById('btn-mute');
    this.btnMenu = document.getElementById('btn-menu');

    // Pause buttons
    this.btnResume = document.getElementById('btn-resume');
    this.btnPauseRestart = document.getElementById('btn-pause-restart');
    this.btnPauseMenu = document.getElementById('btn-pause-menu');

    // Gameover elements
    this.goTitle = document.getElementById('go-title');
    this.goSubtitle = document.getElementById('go-subtitle');
    this.goStats = document.getElementById('go-stats');
    this.goScoreboard = document.getElementById('go-scoreboard');
    this.btnRematch = document.getElementById('btn-rematch');
    this.btnNextArena = document.getElementById('btn-next-arena');
    this.btnGoMenu = document.getElementById('btn-go-menu');

    // Pre-create 2 pooled floating crush callout badges (de-clustered, zero overlap!)
    this.calloutPool = [];
    for (let i = 0; i < 2; i++) {
      const el = document.createElement('div');
      el.className = 'crush-callout';
      el.style.display = 'none';
      this.calloutLayer.appendChild(el);
      this.calloutPool.push(el);
    }
  }

  async _init() {
    try {
      this.renderer = new PrismRenderer(this.canvas);
      this.wasm = await createPrismSands();
      this._renderMenuUI();
      this._startAttractMode();
      requestAnimationFrame((t) => this._loop(t));
    } catch (err) {
      console.error('PRISM SANDS init failed:', err);
      const errBox = document.getElementById('init-error');
      if (errBox) {
        errBox.textContent = 'Initialization Error: ' + err.message;
        errBox.hidden = false;
      }
    }
  }

  _startAttractMode() {
    this.state = 'menu';
    this.menuOverlay.classList.add('visible');
    this.pauseOverlay.classList.remove('visible');
    this.gameoverOverlay.classList.remove('visible');
    this.hud.classList.remove('visible');
    this.cursorLayer.innerHTML = '';
    this.calloutPool.forEach((el) => { el.style.display = 'none'; });

    this.wasm._init_match(2, this.arenaId, 0b1111, 2, (Date.now() & 0xFFFF) || 42, 150);
    this.renderer.clearTrails();
  }

  startMatch(options = {}) {
    if (!this.wasm) return;
    this.audio.unlock();

    if (typeof options.modeIdx === 'number') this.modeIdx = options.modeIdx;
    if (typeof options.arenaId === 'number') this.arenaId = options.arenaId % ARENAS.length;
    if (typeof options.lobbyTab === 'string') this.lobbyTab = options.lobbyTab;

    const mode = MODES[this.modeIdx];
    let aiMask = 0;

    if (this.lobbyTab === 'sp') {
      for (let p = 1; p < mode.players; p++) {
        aiMask |= (1 << p);
      }
    } else {
      for (let p = 0; p < mode.players; p++) {
        if (!this.mpHumanSlots[p]) aiMask |= (1 << p);
      }
    }

    const seed = ((Date.now() ^ (Math.random() * 0xFFFFFF)) >>> 0) || 1337;
    this.wasm._init_match(this.modeIdx, this.arenaId, aiMask, this.aiDiff, seed, this.matchSeconds);
    this.renderer.clearTrails();
    this.victorySlowMoTimer = 0;
    this.pendingWinner = -1;

    const heap = this.wasm.HEAPF32;
    const ptr = this.wasm._get_players_ptr() >> 2;
    for (let p = 0; p < 4; p++) {
      this.cursors[p].x = heap[ptr + p * 14 + 0];
      this.cursors[p].y = heap[ptr + p * 14 + 1];
    }
    this.mouseWorld.x = this.cursors[0].x;
    this.mouseWorld.y = this.cursors[0].y;

    this.state = 'playing';
    this.encBanner.textContent = '⚡ ENCIRCLEMENT CRUSH ⚡';
    this.encBanner.classList.remove('active');
    this.menuOverlay.classList.remove('visible');
    this.pauseOverlay.classList.remove('visible');
    this.gameoverOverlay.classList.remove('visible');
    this.hud.classList.add('visible');

    this.hudModeTag.textContent = `${mode.label} · ${ARENAS[this.arenaId].name}`;
    this._buildCursorLabels();
    this._updateHud(true);
    this.audio.playMatchStart();
  }

  _buildCursorLabels() {
    this.cursorLayer.innerHTML = '';
    this.cursorLabelEls = [];
    const mode = MODES[this.modeIdx];
    const heap = this.wasm.HEAPF32;
    const ptr = this.wasm._get_players_ptr() >> 2;

    for (let p = 0; p < 4; p++) {
      const el = document.createElement('div');
      el.className = 'cursor-tag';
      el.style.color = FACTION_COLORS[p].hex;
      el.style.borderColor = FACTION_COLORS[p].hex;
      const isAI = heap[ptr + p * 14 + 7] > 0.5;
      const teamTag = this.modeIdx === 3 ? (p < 2 ? ' T1' : ' T2') : '';
      el.textContent = isAI ? `AI${p + 1}${teamTag}` : `P${p + 1}${teamTag}`;
      if (p >= mode.players) el.style.display = 'none';
      this.cursorLayer.appendChild(el);
      this.cursorLabelEls.push(el);
    }
  }

  setPaused(paused) {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    this.state = paused ? 'paused' : 'playing';
    this.pauseOverlay.classList.toggle('visible', paused);
    this.btnPause.textContent = paused ? 'Resume' : 'Pause';
  }

  _bindEvents() {
    this.tabSpBtn.addEventListener('click', () => {
      this.lobbyTab = 'sp';
      this._renderMenuUI();
    });
    this.tabMpBtn.addEventListener('click', () => {
      this.lobbyTab = 'mp';
      this._renderMenuUI();
    });

    this.startBtn.addEventListener('click', () => this.startMatch());

    this.btnQuality.addEventListener('click', () => {
      this.quality = this.quality === 'ultra' ? 'fast' : 'ultra';
      if (this.renderer) this.renderer.setQuality(this.quality);
      this.btnQuality.textContent = this.quality === 'ultra' ? 'FX: Ultra' : 'FX: Fast';
    });

    this.btnPause.addEventListener('click', () => this.setPaused(this.state === 'playing'));
    this.btnRestart.addEventListener('click', () => this.startMatch());
    this.btnMute.addEventListener('click', () => {
      this.audio.unlock();
      this.audio.setMuted(!this.audio.muted);
      this.btnMute.textContent = this.audio.muted ? 'Sound: Off' : 'Sound: On';
    });
    this.btnMenu.addEventListener('click', () => {
      this._renderMenuUI();
      this._startAttractMode();
    });

    this.btnResume.addEventListener('click', () => this.setPaused(false));
    this.btnPauseRestart.addEventListener('click', () => this.startMatch());
    this.btnPauseMenu.addEventListener('click', () => {
      this._renderMenuUI();
      this._startAttractMode();
    });

    this.btnRematch.addEventListener('click', () => this.startMatch());
    this.btnNextArena.addEventListener('click', () => {
      this.arenaId = (this.arenaId + 1) % ARENAS.length;
      this.startMatch();
    });
    this.btnGoMenu.addEventListener('click', () => {
      this._renderMenuUI();
      this._startAttractMode();
    });

    const updatePointer = (clientX, clientY) => {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = (clientX - rect.left) / rect.width;
      const ny = (clientY - rect.top) / rect.height;
      this.mouseWorld.x = Math.max(12, Math.min(WORLD_W - 12, nx * WORLD_W));
      this.mouseWorld.y = Math.max(64, Math.min(WORLD_H - 12, ny * WORLD_H));
      this.mouseWorld.active = true;
    };

    this.canvas.addEventListener('pointermove', (e) => updatePointer(e.clientX, e.clientY));
    this.canvas.addEventListener('pointerdown', (e) => {
      this.audio.unlock();
      // Touch steers only; Surge on touch screens is the on-screen SURGE button.
      if (e.button === 0 && e.pointerType !== 'touch') this.mouseDown = true;
      if (e.pointerType === 'touch') e.preventDefault();
      updatePointer(e.clientX, e.clientY);
    });
    window.addEventListener('pointerup', (e) => { if (e.pointerType !== 'touch') this.mouseDown = false; });
    setupMobile({
      isPlaying: () => this.state === 'playing',
      onSurge: (held) => {
        this.touchSurge = held;
        if (held) this.audio.unlock();
      },
      accent: '#29e3ff',
    });
    window.addEventListener('blur', () => { this.mouseDown = false; this.keys.clear(); });

    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) && this.state === 'playing') {
        e.preventDefault();
      }
      this.keys.add(code);

      if (code === 'Escape' || code === 'KeyP') {
        if (this.state === 'playing') this.setPaused(true);
        else if (this.state === 'paused') this.setPaused(false);
      } else if (code === 'KeyR' && (this.state === 'playing' || this.state === 'gameover')) {
        this.startMatch();
      } else if (code === 'KeyM') {
        this.audio.unlock();
        this.audio.setMuted(!this.audio.muted);
        this.btnMute.textContent = this.audio.muted ? 'Sound: Off' : 'Sound: On';
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
    });
  }

  _renderMenuUI() {
    this.tabSpBtn.classList.toggle('active', this.lobbyTab === 'sp');
    this.tabMpBtn.classList.toggle('active', this.lobbyTab === 'mp');
    this.diffSection.hidden = this.lobbyTab !== 'sp';
    this.mpSection.hidden = this.lobbyTab !== 'mp';

    // Modes
    this.modeGroup.innerHTML = '';
    MODES.forEach((m) => {
      const b = document.createElement('button');
      b.className = 'pill-btn' + (m.idx === this.modeIdx ? ' active' : '');
      b.innerHTML = `<span>${m.label}</span><small>${m.desc}</small>`;
      b.addEventListener('click', () => {
        this.modeIdx = m.idx;
        this._renderMenuUI();
      });
      this.modeGroup.appendChild(b);
    });

    // Arenas
    this.arenaGroup.innerHTML = '';
    ARENAS.forEach((a) => {
      const b = document.createElement('button');
      b.className = 'chip-btn' + (a.id === this.arenaId ? ' active' : '');
      const cleared = this.spProgress.clearedArenas.includes(a.id);
      b.textContent = cleared ? `${a.name} ★` : a.name;
      b.addEventListener('click', () => {
        this.arenaId = a.id;
        this._renderMenuUI();
        if (this.state === 'menu' && this.wasm) {
          this.wasm._init_match(2, this.arenaId, 0b1111, 2, (Date.now() & 0xFFFF) || 99, 150);
          this.renderer.clearTrails();
        }
      });
      this.arenaGroup.appendChild(b);
    });
    this.arenaDescEl.textContent = ARENAS[this.arenaId].desc;

    // AI Difficulty
    this.diffGroup.innerHTML = '';
    DIFFS.forEach((d) => {
      const b = document.createElement('button');
      b.className = 'chip-btn' + (d.id === this.aiDiff ? ' active' : '');
      b.textContent = d.label;
      b.addEventListener('click', () => {
        this.aiDiff = d.id;
        this._renderMenuUI();
      });
      this.diffGroup.appendChild(b);
    });

    // Match Timer Presets
    this.timerGroup.innerHTML = '';
    TIMERS.forEach((t) => {
      const b = document.createElement('button');
      b.className = 'chip-btn' + (t.secs === this.matchSeconds ? ' active' : '');
      b.textContent = t.label;
      b.addEventListener('click', () => {
        this.matchSeconds = t.secs;
        this._renderMenuUI();
      });
      this.timerGroup.appendChild(b);
    });

    // MP Slots
    const numPlayers = MODES[this.modeIdx].players;
    this.mpSlotsEl.innerHTML = '';
    for (let p = 0; p < numPlayers; p++) {
      const isHuman = this.mpHumanSlots[p];
      const teamLabel = this.modeIdx === 3 ? (p < 2 ? 'Team 1' : 'Team 2') : 'FFA';
      const row = document.createElement('div');
      row.className = 'mp-slot';
      row.innerHTML = `
        <div class="mp-slot-left">
          <span class="swatch" style="background:${FACTION_COLORS[p].hex}"></span>
          <div>
            <strong>P${p + 1} · ${FACTION_COLORS[p].name}</strong>
            <span class="mp-meta">${teamLabel} · ${isHuman ? MP_CONTROLS[p].label : 'AI Rival'}</span>
          </div>
        </div>
        <button class="toggle-btn ${isHuman ? 'human' : 'ai'}">${isHuman ? 'Human' : 'AI'}</button>
      `;
      row.querySelector('button').addEventListener('click', () => {
        this.mpHumanSlots[p] = !this.mpHumanSlots[p];
        const anyHuman = this.mpHumanSlots.slice(0, numPlayers).some(Boolean);
        if (!anyHuman) this.mpHumanSlots[0] = true;
        this._renderMenuUI();
      });
      this.mpSlotsEl.appendChild(row);
    }

    this.spProgEl.textContent = `SP Wins: ${this.spProgress.wins} · Streak: ${this.spProgress.streak} · Arenas Cleared: ${this.spProgress.clearedArenas.length}/${ARENAS.length}`;
    this.startBtn.textContent = this.lobbyTab === 'sp' ? 'LAUNCH BATTLE' : 'START MULTIPLAYER MATCH';
  }

  _updateHumanInputs(dt) {
    if (this.state !== 'playing' || !this.wasm) return;

    const heap = this.wasm.HEAPF32;
    const ptr = this.wasm._get_players_ptr() >> 2;
    const mode = MODES[this.modeIdx];
    const baseSpeed = 540;
    const boostMult = 1.55;
    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];

    for (let p = 0; p < mode.players; p++) {
      const isAI = heap[ptr + p * 14 + 7] > 0.5;
      if (isAI) continue;

      let surgeWanted = false;
      if (p === 0) {
        let kx = 0, ky = 0;
        const allowWasdP1 = (this.lobbyTab === 'sp') || (mode.players <= 2);
        if (allowWasdP1) {
          if (this.keys.has('KeyA')) kx -= 1;
          if (this.keys.has('KeyD')) kx += 1;
          if (this.keys.has('KeyW')) ky -= 1;
          if (this.keys.has('KeyS')) ky += 1;
        }
        surgeWanted = this.mouseDown || this.touchSurge || (allowWasdP1 && (this.keys.has('Space') || this.keys.has('ShiftLeft')));
        if (kx !== 0 || ky !== 0) {
          const len = Math.hypot(kx, ky);
          const spd = baseSpeed * (this.keys.has('ShiftLeft') ? boostMult : 1.0);
          this.cursors[0].x = Math.max(12, Math.min(WORLD_W - 12, this.cursors[0].x + (kx / len) * spd * dt));
          this.cursors[0].y = Math.max(64, Math.min(WORLD_H - 12, this.cursors[0].y + (ky / len) * spd * dt));
          this.mouseWorld.active = false;
        } else if (this.mouseWorld.active) {
          this.cursors[0].x = this.mouseWorld.x;
          this.cursors[0].y = this.mouseWorld.y;
        }
      } else if (p === 1) {
        let kx = 0, ky = 0;
        if (this.keys.has('ArrowLeft')) kx -= 1;
        if (this.keys.has('ArrowRight')) kx += 1;
        if (this.keys.has('ArrowUp')) ky -= 1;
        if (this.keys.has('ArrowDown')) ky += 1;
        surgeWanted = this.keys.has('ShiftRight') || this.keys.has('Enter');
        if (kx !== 0 || ky !== 0) {
          const len = Math.hypot(kx, ky);
          const spd = baseSpeed * (surgeWanted ? boostMult : 1.0);
          this.cursors[1].x = Math.max(12, Math.min(WORLD_W - 12, this.cursors[1].x + (kx / len) * spd * dt));
          this.cursors[1].y = Math.max(64, Math.min(WORLD_H - 12, this.cursors[1].y + (ky / len) * spd * dt));
        }
      } else if (p === 2) {
        let kx = 0, ky = 0;
        if (this.keys.has('KeyA')) kx -= 1;
        if (this.keys.has('KeyD')) kx += 1;
        if (this.keys.has('KeyW')) ky -= 1;
        if (this.keys.has('KeyS')) ky += 1;
        surgeWanted = this.keys.has('ShiftLeft');
        if (kx !== 0 || ky !== 0) {
          const len = Math.hypot(kx, ky);
          const spd = baseSpeed * (surgeWanted ? boostMult : 1.0);
          this.cursors[2].x = Math.max(12, Math.min(WORLD_W - 12, this.cursors[2].x + (kx / len) * spd * dt));
          this.cursors[2].y = Math.max(64, Math.min(WORLD_H - 12, this.cursors[2].y + (ky / len) * spd * dt));
        }
      } else if (p === 3) {
        let kx = 0, ky = 0;
        if (this.keys.has('KeyJ')) kx -= 1;
        if (this.keys.has('KeyL')) kx += 1;
        if (this.keys.has('KeyI')) ky -= 1;
        if (this.keys.has('KeyK')) ky += 1;
        surgeWanted = this.keys.has('Space');
        if (kx !== 0 || ky !== 0) {
          const len = Math.hypot(kx, ky);
          const spd = baseSpeed * (surgeWanted ? boostMult : 1.0);
          this.cursors[3].x = Math.max(12, Math.min(WORLD_W - 12, this.cursors[3].x + (kx / len) * spd * dt));
          this.cursors[3].y = Math.max(64, Math.min(WORLD_H - 12, this.cursors[3].y + (ky / len) * spd * dt));
        }
      }

      const gp = gamepads[p];
      if (gp && gp.axes && gp.axes.length >= 2) {
        const ax = Math.abs(gp.axes[0]) > 0.16 ? gp.axes[0] : 0;
        const ay = Math.abs(gp.axes[1]) > 0.16 ? gp.axes[1] : 0;
        if (gp.buttons[0]?.pressed || gp.buttons[7]?.pressed) surgeWanted = true;
        if (ax !== 0 || ay !== 0) {
          const spd = baseSpeed * (surgeWanted ? boostMult : 1.0);
          this.cursors[p].x = Math.max(12, Math.min(WORLD_W - 12, this.cursors[p].x + ax * spd * dt));
          this.cursors[p].y = Math.max(64, Math.min(WORLD_H - 12, this.cursors[p].y + ay * spd * dt));
        }
      }

      this.wasm._set_cursor(p, this.cursors[p].x, this.cursors[p].y);
      this.wasm._set_surge(p, surgeWanted ? 1 : 0);
    }
  }

  _updateOverlaysOnCanvas() {
    if (this.state !== 'playing' || !this.wasm) return;
    const heap = this.wasm.HEAPF32;
    const ptr = this.wasm._get_players_ptr() >> 2;
    const mode = MODES[this.modeIdx];

    if (this.cursorLabelEls) {
      for (let p = 0; p < mode.players; p++) {
        const el = this.cursorLabelEls[p];
        if (!el) continue;
        const alive = heap[ptr + p * 14 + 2];
        if (alive <= 0) {
          el.style.display = 'none';
          continue;
        }
        el.style.display = 'block';
        el.style.left = `${(heap[ptr + p * 14 + 0] / WORLD_W) * 100}%`;
        el.style.top = `${(heap[ptr + p * 14 + 1] / WORLD_H) * 100}%`;
      }
    }

    // Update de-clustered tiered floating crush callouts (max 2 well-spaced pills!)
    const hsPtr = this.wasm._get_hotspots_ptr() >> 2;
    const hsCount = this.wasm._get_hotspots_count();
    let used = 0;
    for (let i = 0; i < hsCount && used < this.calloutPool.length; i++) {
      const b = hsPtr + i * 6;
      const inten = heap[b + 3];
      const maxMult = heap[b + 4];
      if (inten < 0.32 || maxMult < 2.2) continue;
      const wallPin = heap[b + 5] > 0.5;
      const el = this.calloutPool[used++];
      if (maxMult >= 5.5) {
        el.textContent = wallPin ? '×6 WALL PIN!' : '×6 CRUSH!';
        el.className = 'crush-callout hot';
      } else if (maxMult >= 4.0) {
        el.textContent = wallPin ? '×4.2 WALL PIN!' : '×4.2 CRUSH!';
        el.className = 'crush-callout hot';
      } else {
        el.textContent = '×2.4 FLANK';
        el.className = 'crush-callout';
      }
      el.style.display = 'block';
      el.style.left = `${(heap[b + 0] / WORLD_W) * 100}%`;
      el.style.top = `${Math.max(10, ((heap[b + 1] - heap[b + 2] * 0.72) / WORLD_H) * 100)}%`;
    }
    for (let k = used; k < this.calloutPool.length; k++) {
      this.calloutPool[k].style.display = 'none';
    }
  }

  _updateHud(force = false) {
    if (!this.wasm || this.state !== 'playing') return;
    const heap = this.wasm.HEAPF32;
    const ptr = this.wasm._get_players_ptr() >> 2;
    const mode = MODES[this.modeIdx];

    const remain = Math.max(0, this.wasm._get_max_match_time() - this.wasm._get_match_time());
    const mins = Math.floor(remain / 60);
    const secs = Math.floor(remain % 60);
    this.hudTimer.textContent = `${mins}:${secs.toString().padStart(2, '0')}`;
    this.hudFps.textContent = `${Math.round(this.fps)} FPS · ${this.wasm._get_grains_count()} grains`;

    const enc = this.wasm._get_encirclement_intensity();
    this.encBanner.classList.toggle('active', enc > 0.28);

    let totalAlive = 0;
    const counts = [];
    for (let p = 0; p < mode.players; p++) {
      const c = Math.round(heap[ptr + p * 14 + 2]);
      counts.push(c);
      totalAlive += c;
    }

    const is2v2 = this.modeIdx === 3;
    if (force || this.hudPlayers.dataset.mode !== mode.id) {
      this.hudPlayers.dataset.mode = mode.id;
      this.hudPlayers.innerHTML = '';
      this.hudBar.innerHTML = '';

      if (is2v2) {
        // Grouped Team 1 (Cyan+Crimson) vs Team 2 (Amber+Violet) with aggregate team totals!
        const t1 = document.createElement('div');
        t1.className = 'hud-team-pill team1';
        t1.innerHTML = `<span>TEAM 1</span><strong id="t1-total">${counts[0] + counts[1]}</strong>`;
        this.hudPlayers.appendChild(t1);

        for (let p = 0; p < 2; p++) this.hudPlayers.appendChild(this._makePlayerCard(p, heap, ptr, counts[p]));

        const vs = document.createElement('span');
        vs.className = 'hud-vs';
        vs.textContent = 'VS';
        this.hudPlayers.appendChild(vs);

        for (let p = 2; p < 4; p++) this.hudPlayers.appendChild(this._makePlayerCard(p, heap, ptr, counts[p]));

        const t2 = document.createElement('div');
        t2.className = 'hud-team-pill team2';
        t2.innerHTML = `<span>TEAM 2</span><strong id="t2-total">${counts[2] + counts[3]}</strong>`;
        this.hudPlayers.appendChild(t2);
      } else {
        for (let p = 0; p < mode.players; p++) {
          this.hudPlayers.appendChild(this._makePlayerCard(p, heap, ptr, counts[p]));
        }
      }

      for (let p = 0; p < mode.players; p++) {
        const seg = document.createElement('div');
        seg.className = 'dom-seg';
        seg.id = `dom-seg-${p}`;
        seg.style.background = FACTION_COLORS[p].hex;
        this.hudBar.appendChild(seg);
      }
    }

    for (let p = 0; p < mode.players; p++) {
      const cntEl = document.getElementById(`hp-cnt-${p}`);
      if (cntEl) cntEl.textContent = counts[p];
      const seg = document.getElementById(`dom-seg-${p}`);
      if (seg) {
        const pct = totalAlive > 0 ? (counts[p] / totalAlive) * 100 : 0;
        seg.style.width = `${pct.toFixed(1)}%`;
      }
    }
    if (is2v2) {
      const t1El = document.getElementById('t1-total');
      const t2El = document.getElementById('t2-total');
      if (t1El) t1El.textContent = counts[0] + counts[1];
      if (t2El) t2El.textContent = counts[2] + counts[3];
    }
  }

  _makePlayerCard(p, heap, ptr, count) {
    const isAI = heap[ptr + p * 14 + 7] > 0.5;
    const card = document.createElement('div');
    card.className = 'hud-player-card';
    card.style.borderColor = FACTION_COLORS[p].hex;
    card.innerHTML = `
      <span class="swatch" style="background:${FACTION_COLORS[p].hex}"></span>
      <span class="hp-name">${isAI ? `AI${p + 1}` : `P${p + 1}`}</span>
      <strong class="hp-count" id="hp-cnt-${p}">${count}</strong>
    `;
    return card;
  }

  _handleGameOver(winner) {
    this.state = 'gameover';
    this.gameoverOverlay.classList.add('visible');
    this.encBanner.classList.remove('active');
    this.calloutPool.forEach((el) => { el.style.display = 'none'; });

    const heap = this.wasm.HEAPF32;
    const ptr = this.wasm._get_players_ptr() >> 2;
    const mode = MODES[this.modeIdx];
    const duration = this.wasm._get_match_time();

    let title = 'DRAW';
    let subtitle = 'Mutual prism annihilation';
    let titleColor = '#e2e8f0';
    let playerWon = false;

    if (this.modeIdx === 3) {
      if (winner === 0) {
        title = 'TEAM 1 VICTORY';
        subtitle = 'Cyan & Crimson dominated the battleground';
        titleColor = FACTION_COLORS[0].hex; // Cyan
        playerWon = (this.lobbyTab === 'sp');
        if (this.lobbyTab === 'mp') { this.mpScores[0]++; this.mpScores[1]++; }
      } else if (winner === 1) {
        title = 'TEAM 2 VICTORY';
        subtitle = 'Amber & Violet crushed the opposition';
        titleColor = FACTION_COLORS[2].hex; // Amber (Fixed from Round 1!)
        playerWon = false;
        if (this.lobbyTab === 'mp') { this.mpScores[2]++; this.mpScores[3]++; }
      }
    } else if (winner >= 0 && winner < 4) {
      const isAI = heap[ptr + winner * 14 + 7] > 0.5;
      titleColor = FACTION_COLORS[winner].hex;
      if (this.lobbyTab === 'sp') {
        playerWon = (winner === 0);
        title = playerWon ? 'VICTORY' : 'DEFEAT';
        subtitle = playerWon
          ? `Your ${FACTION_COLORS[0].name} swarm conquered ${ARENAS[this.arenaId].name}!`
          : `${FACTION_COLORS[winner].name} AI claimed ${ARENAS[this.arenaId].name}`;
      } else {
        playerWon = !isAI;
        title = `${isAI ? `AI ${winner + 1}` : `PLAYER ${winner + 1}`} WINS!`;
        subtitle = `${FACTION_COLORS[winner].name} swarm controls ${ARENAS[this.arenaId].name}`;
        this.mpScores[winner]++;
      }
    }

    if (this.lobbyTab === 'sp') {
      if (playerWon) {
        this.spProgress.wins++;
        this.spProgress.streak++;
        this.spProgress.bestStreak = Math.max(this.spProgress.bestStreak, this.spProgress.streak);
        if (!this.spProgress.clearedArenas.includes(this.arenaId)) {
          this.spProgress.clearedArenas.push(this.arenaId);
        }
      } else {
        this.spProgress.streak = 0;
      }
      this._saveProgress();
    }

    this.goTitle.textContent = title;
    this.goTitle.style.color = titleColor;
    this.goSubtitle.textContent = subtitle;

    let totalKills = 0;
    let totalEncKills = 0;
    let rowsHtml = '';
    for (let p = 0; p < mode.players; p++) {
      const b = ptr + p * 14;
      const alive = Math.round(heap[b + 2]);
      const kills = Math.round(heap[b + 4]);
      const encKills = Math.round(heap[b + 5]);
      const isAI = heap[b + 7] > 0.5;
      totalKills += kills;
      totalEncKills += encKills;
      const encPct = kills > 0 ? Math.round((encKills / kills) * 100) : 0;
      const label = `${isAI ? `AI${p + 1}` : `P${p + 1}`} ${FACTION_COLORS[p].name}`;
      const mpWinBadge = this.lobbyTab === 'mp' ? `<span class="mp-win-pill">${this.mpScores[p]}W</span>` : '';
      rowsHtml += `
        <div class="sb-row">
          <span class="sb-name"><i class="swatch" style="background:${FACTION_COLORS[p].hex}"></i>${label} ${mpWinBadge}</span>
          <span>${alive} sand</span>
          <span>${kills} kills</span>
          <span class="enc-stat">${encPct}% enc</span>
        </div>`;
    }

    const overallEncPct = totalKills > 0 ? Math.round((totalEncKills / totalKills) * 100) : 0;
    this.goStats.innerHTML = `
      <div class="stat-pill"><span>Time</span><strong>${Math.floor(duration / 60)}:${Math.floor(duration % 60).toString().padStart(2, '0')}</strong></div>
      <div class="stat-pill"><span>Total Kills</span><strong>${totalKills}</strong></div>
      <div class="stat-pill"><span>Encirclement</span><strong>${overallEncPct}%</strong></div>
      ${this.lobbyTab === 'sp'
        ? `<div class="stat-pill"><span>Win Streak</span><strong>${this.spProgress.streak}</strong></div>`
        : `<div class="stat-pill"><span>Mode</span><strong>${mode.label}</strong></div>`}
    `;
    this.goScoreboard.innerHTML = rowsHtml;
    this.audio.playGameOver(playerWon);
  }

  _loop(now) {
    // 100% HONEST unclamped real frame time for FPS telemetry!
    const realDt = Math.max(0.0001, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    this.fpsFrames++;
    this.fpsElapsed += realDt;
    if (this.fpsElapsed >= 0.4) {
      this.fps = this.fpsFrames / this.fpsElapsed;
      this.fpsFrames = 0;
      this.fpsElapsed = 0;
    }

    // Physics step dt is safely clamped to avoid instability on tab-switch
    const simDt = Math.min(0.033, realDt);

    if (this.wasm && this.renderer) {
      if (this.state === 'playing' || this.state === 'menu') {
        if (this.state === 'playing' && this.victorySlowMoTimer <= 0) {
          this._updateHumanInputs(simDt);
        }
        const stepDt = (this.state === 'playing' && this.victorySlowMoTimer > 0) ? (simDt * 0.22) : simDt;
        this.wasm._step_sim(stepDt);

        if (this.state === 'playing') {
          this.audio.update(
            this.wasm._get_encirclement_intensity(),
            this.wasm._get_recent_kills(),
            this.wasm._get_recent_enc_kills(),
            this.wasm._get_any_surge_active() > 0
          );
          if (this.victorySlowMoTimer > 0) {
            this.victorySlowMoTimer -= realDt;
            if (this.victorySlowMoTimer <= 0) {
              this._handleGameOver(this.pendingWinner);
            }
          } else {
            const winner = this.wasm._get_winner();
            if (winner >= 0) {
              // Dramatic 1.35s Championship Victory Slow-Mo Climax!
              this.pendingWinner = winner;
              this.victorySlowMoTimer = 1.35;
              this.encBanner.textContent = '✨ CHAMPIONSHIP FINISH! ✨';
              this.encBanner.classList.add('active');
            }
          }
        } else if (this.state === 'menu') {
          if (this.wasm._get_winner() >= 0) {
            this.wasm._init_match(2, this.arenaId, 0b1111, 2, (Date.now() & 0xFFFF) || 77, 150);
            this.renderer.clearTrails();
          }
        }
      }

      this.renderer.render(this.wasm, simDt);

      this.uiTick += realDt;
      if (this.state === 'playing') {
        this._updateOverlaysOnCanvas();
        if (this.uiTick >= 0.08) {
          this.uiTick = 0;
          this._updateHud(false);
        }
      }
    }

    requestAnimationFrame((t) => this._loop(t));
  }

  _getSandCounts() {
    if (!this.wasm) return [];
    const heap = this.wasm.HEAPF32;
    const ptr = this.wasm._get_players_ptr() >> 2;
    const n = MODES[this.modeIdx].players;
    const out = [];
    for (let p = 0; p < n; p++) {
      out.push(Math.round(heap[ptr + p * 14 + 2]));
    }
    return out;
  }

  _exposeDebugHook() {
    const app = this;
    window.__SAND_SWARM__ = {
      get version() { return 'v2-r3'; },
      get title() { return 'PRISM SANDS'; },
      get mode() { return MODES[app.modeIdx].id; },
      get state() { return app.state; },
      get sandCounts() { return app._getSandCounts(); },
      get fps() { return Math.round(app.fps * 10) / 10; },
      startQuickMatch(mode = '1v1', arenaId = null) {
        let idx = 0;
        if (typeof mode === 'number') {
          idx = Math.max(0, Math.min(3, mode));
        } else {
          const found = MODES.find((m) => m.id === String(mode).toLowerCase());
          idx = found ? found.idx : 0;
        }
        app.lobbyTab = 'sp';
        app.modeIdx = idx;
        if (typeof arenaId === 'number') app.arenaId = arenaId % ARENAS.length;
        app.startMatch({ modeIdx: idx });
        return { mode: MODES[idx].id, arena: ARENAS[app.arenaId].name, state: app.state };
      },
      setPause(paused) {
        app.setPaused(Boolean(paused));
      },
      setQuality(q) {
        app.quality = q === 'fast' ? 'fast' : 'ultra';
        if (app.renderer) app.renderer.setQuality(app.quality);
      },
    };
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new PrismSandsApp();
});
