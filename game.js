(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  // HUD elements
  const elScore = document.getElementById('score-val');
  const elCoins = document.getElementById('coin-val');
  const elLives = document.getElementById('lives-val');
  const elWorld = document.getElementById('world-val');
  const elBadge = document.getElementById('active-badge');
  const btnSwap = document.getElementById('btn-swap');
  const btnSound = document.getElementById('btn-sound');
  const btnRestart = document.getElementById('btn-restart');

  const TILE = 32;
  const ROWS = 14;
  const WORLD_H = ROWS * TILE; // 448px inside 450px canvas
  const VIEW_W = 800;
  const VIEW_H = 450;

  // --- Web Audio Chiptune SFX ---
  let audioCtx = null;
  let soundOn = true;

  function ensureAudio() {
    if (!soundOn) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function tone(freq, dur, type = 'square', gainVal = 0.08, delay = 0, slideTo = null) {
    const ac = ensureAudio();
    if (!ac) return;
    const t = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t + dur);
    }
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  const sfx = {
    jump: (big) => tone(big ? 330 : 410, 0.14, 'square', 0.06, 0, big ? 580 : 690),
    coin: () => {
      tone(988, 0.07, 'square', 0.06, 0);
      tone(1319, 0.18, 'square', 0.06, 0.065);
    },
    bump: () => tone(160, 0.08, 'triangle', 0.1, 0, 95),
    breakBrick: () => {
      tone(220, 0.07, 'sawtooth', 0.08, 0, 90);
      tone(140, 0.09, 'square', 0.07, 0.04, 60);
    },
    powerup: () => {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.09, 'square', 0.06, i * 0.06));
    },
    stomp: () => tone(290, 0.1, 'triangle', 0.1, 0, 120),
    kick: () => tone(420, 0.08, 'square', 0.07, 0, 210),
    hurt: () => {
      tone(340, 0.12, 'sawtooth', 0.08, 0, 160);
      tone(210, 0.18, 'sawtooth', 0.08, 0.1, 100);
    },
    swap: () => {
      tone(520, 0.06, 'sine', 0.08, 0);
      tone(740, 0.09, 'sine', 0.08, 0.05);
    },
    win: () => {
      [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
        tone(f, i === 5 ? 0.35 : 0.11, 'square', 0.06, i * 0.1)
      );
    },
    lose: () => {
      [392, 349, 330, 262].forEach((f, i) => tone(f, 0.18, 'triangle', 0.09, i * 0.16));
    },
  };

  // --- Character Definitions ---
  const CHARS = {
    bubu: {
      name: 'Bubu',
      runSpeed: 215,
      sprintSpeed: 280,
      jumpVel: 535,
      gravity: 1320,
      capColor: '#ff5d8f',
    },
    dudu: {
      name: 'Dudu',
      runSpeed: 235,
      sprintSpeed: 315,
      jumpVel: 515,
      gravity: 1380,
      capColor: '#3a86ff',
    },
  };

  // --- Level Definitions (14 rows each) ---
  // Legend:
  // '#' Ground, 'B' Brick, '?' Coin Block, 'M' Strawberry Milk (Power-Up), '*' Sparkle Star
  // 'P' Pipe body, 'T' Pipe top, 'S' Stone Stair, 'C' Floating Coin, 'F' Flagpole, 'H' Cottage
  // 'G' Grumpy Turnip (Goomba), 'K' Acorn Turtle (Koopa)
  const LEVELS = [
    {
      world: '1-1',
      name: 'Sunny Snack Meadow',
      theme: 'day',
      movingPlatforms: [
        { x: 52 * TILE, y: 8.5 * TILE, w: 3 * TILE, h: 16, minX: 50 * TILE, maxX: 56 * TILE, speed: 70 },
      ],
      map: [
        '........................................................................................................................',
        '........................................................................................................................',
        '........................................................................................................................',
        '........................................C.C.............................................................................',
        '.......................?.............BBBB?BB............................................................................',
        '......................................................C.C.C.............................................................',
        '........................................................................................................................',
        '..............C.C...................................................................B?B.................................',
        '..........B?BMB.B.........?...................B*B...............?B?......................................F..............',
        '........................................................................................................S...............',
        '........................T..........T......................T................T...........................SS...............',
        '.......G................P....G.....P.......G.......K......P.......G.G......P..........K...............SSS......H........',
        '##################..########..############..################################..##########################################',
        '##################..########..############..################################..##########################################',
      ],
    },
    {
      world: '1-2',
      name: 'Sunset Berry Hills',
      theme: 'sunset',
      movingPlatforms: [
        { x: 35 * TILE, y: 8.5 * TILE, w: 3 * TILE, h: 16, minX: 33 * TILE, maxX: 40 * TILE, speed: 90 },
        { x: 75 * TILE, y: 7.5 * TILE, w: 3 * TILE, h: 16, minX: 72 * TILE, maxX: 80 * TILE, speed: 105 },
      ],
      map: [
        '............................................................................................................................',
        '............................................................................................................................',
        '............................................................................................................................',
        '...............................C.C...............................................C.C........................................',
        '....................?.........BBBBB.........................?M?................BBBB?BB......................................',
        '............................................................................................................................',
        '............................................C.C.C...........................................................................',
        '...........B?B..................................................*........................B?B................................',
        '........................T.............................................B?B.......................................F...........',
        '........................P......................................................................................S............',
        '...............T........P...................T..........................T................T.....................SS............',
        '.......G.......P...G....P...........K.......P.....G.G........K.........P......G.K.......P..........K.........SSS......H.....',
        '#############..######..######...............######..###################..################....###############################',
        '#############..######..######...............######..###################..################....###############################',
      ],
    },
  ];

  // --- Input Handling ---
  const keys = {};
  let jumpBufferTimer = 0;

  function setKey(code, pressed) {
    const wasPressed = keys[code];
    keys[code] = pressed;
    if (pressed && !wasPressed && (code === 'Space' || code === 'ArrowUp' || code === 'KeyW')) {
      jumpBufferTimer = 0.12;
    }
  }

  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;

    if (gameState.screen === 'title' && (e.code === 'Space' || e.code === 'Enter')) {
      startGame(gameState.char);
      return;
    }
    if (e.code === 'KeyC') {
      swapCharacter();
      return;
    }
    if (e.code === 'KeyR') {
      restartLevel();
      return;
    }
    if (e.code === 'KeyM') {
      toggleSound();
      return;
    }
    if ((gameState.screen === 'win' || gameState.screen === 'gameover') && (e.code === 'Space' || e.code === 'Enter')) {
      handleOverlayContinue();
      return;
    }
    setKey(e.code, true);
  });

  window.addEventListener('keyup', (e) => {
    setKey(e.code, false);
  });

  // Touch buttons
  document.querySelectorAll('.touch-btn').forEach((btn) => {
    const code = btn.dataset.key;
    const press = (e) => {
      e.preventDefault();
      ensureAudio();
      if (gameState.screen === 'title') startGame(gameState.char);
      setKey(code, true);
    };
    const release = (e) => {
      e.preventDefault();
      setKey(code, false);
    };
    btn.addEventListener('touchstart', press, { passive: false });
    btn.addEventListener('touchend', release, { passive: false });
    btn.addEventListener('touchcancel', release, { passive: false });
    btn.addEventListener('mousedown', press);
    btn.addEventListener('mouseup', release);
    btn.addEventListener('mouseleave', release);
  });

  // Canvas click for title / overlay buttons
  canvas.addEventListener('click', (e) => {
    ensureAudio();
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    const cy = ((e.clientY - rect.top) / rect.height) * VIEW_H;

    if (gameState.screen === 'title') {
      // Pick Bubu (left card) or Dudu (right card)
      if (cx < VIEW_W / 2) {
        startGame('bubu');
      } else {
        startGame('dudu');
      }
    } else if (gameState.screen === 'win' || gameState.screen === 'gameover') {
      if (cy > 200) handleOverlayContinue();
    }
  });

  btnSwap.addEventListener('click', () => {
    ensureAudio();
    swapCharacter();
  });
  btnSound.addEventListener('click', toggleSound);
  btnRestart.addEventListener('click', () => {
    ensureAudio();
    restartLevel();
  });

  function toggleSound() {
    soundOn = !soundOn;
    btnSound.textContent = soundOn ? '🔊' : '🔇';
  }

  // --- Game State ---
  const gameState = {
    screen: 'title', // 'title' | 'playing' | 'levelclear' | 'win' | 'gameover'
    char: 'bubu',
    levelIdx: 0,
    score: 0,
    coins: 0,
    lives: 3,
    cameraX: 0,
    time: 0,
    clearTimer: 0,
    flagSlideY: 0,
  };

  let level = null;
  let player = null;
  let enemies = [];
  let items = [];
  let particles = [];
  let popups = [];
  let bumpedBlocks = [];
  let movingPlatforms = [];

  function cloneLevel(idx) {
    const src = LEVELS[idx];
    const grid = src.map.map((row) => row.split(''));
    const cols = grid[0].length;
    const parsedEnemies = [];
    let flagCol = cols - 10;
    let houseCol = cols - 5;

    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < cols; c++) {
        const ch = grid[r][c];
        if (ch === 'G' || ch === 'K') {
          parsedEnemies.push({
            type: ch === 'G' ? 'grumpy' : 'turtle',
            x: c * TILE + 2,
            y: r * TILE + 2,
            w: 28,
            h: 30,
            vx: ch === 'G' ? -68 : -78,
            vy: 0,
            state: 'walk', // 'walk' | 'squished' | 'shell' | 'sliding' | 'dead'
            timer: 0,
            dir: -1,
          });
          grid[r][c] = '.';
        } else if (ch === 'F') {
          flagCol = c;
          grid[r][c] = '.';
        } else if (ch === 'H') {
          houseCol = c;
          grid[r][c] = '.';
        }
      }
    }

    const plats = src.movingPlatforms.map((p) => ({
      ...p,
      dir: 1,
      dx: 0,
    }));

    return {
      world: src.world,
      name: src.name,
      theme: src.theme,
      grid,
      cols,
      width: cols * TILE,
      flagX: flagCol * TILE + TILE / 2,
      flagTopY: 4 * TILE,
      flagBottomY: 12 * TILE,
      houseX: houseCol * TILE,
      houseY: 12 * TILE,
      enemies: parsedEnemies,
      movingPlatforms: plats,
    };
  }

  function createPlayer(keepBig = false) {
    return {
      x: 2.5 * TILE,
      y: 10 * TILE,
      w: keepBig ? 30 : 26,
      h: keepBig ? 38 : 28,
      vx: 0,
      vy: 0,
      dir: 1,
      onGround: false,
      coyoteTimer: 0,
      big: keepBig,
      invulnTimer: 0,
      starTimer: 0,
      walkFrame: 0,
      dead: false,
      deathTimer: 0,
      reachedFlag: false,
      hugging: false,
    };
  }

  function loadLevel(idx, keepBig = false) {
    gameState.levelIdx = idx;
    level = cloneLevel(idx);
    enemies = level.enemies;
    movingPlatforms = level.movingPlatforms;
    items = [];
    particles = [];
    popups = [];
    bumpedBlocks = [];
    player = createPlayer(keepBig);
    gameState.cameraX = 0;
    gameState.clearTimer = 0;
    gameState.flagSlideY = level.flagTopY + 8;
    updateHUD();
  }

  function startGame(charName) {
    gameState.char = charName;
    gameState.score = 0;
    gameState.coins = 0;
    gameState.lives = 3;
    gameState.screen = 'playing';
    loadLevel(0, false);
    sfx.swap();
    updateHUD();
  }

  function restartLevel() {
    if (gameState.screen === 'title') {
      startGame(gameState.char);
      return;
    }
    if (gameState.screen === 'gameover' || gameState.screen === 'win') {
      startGame(gameState.char);
      return;
    }
    gameState.screen = 'playing';
    loadLevel(gameState.levelIdx, false);
  }

  function handleOverlayContinue() {
    if (gameState.screen === 'win') {
      startGame(gameState.char);
    } else if (gameState.screen === 'gameover') {
      startGame(gameState.char);
    }
  }

  function swapCharacter() {
    gameState.char = gameState.char === 'bubu' ? 'dudu' : 'bubu';
    sfx.swap();
    if (player) {
      spawnHearts(player.x + player.w / 2, player.y, 4);
    }
    updateHUD();
  }

  function updateHUD() {
    elScore.textContent = String(gameState.score).padStart(5, '0');
    elCoins.textContent = String(gameState.coins).padStart(2, '0');
    elLives.textContent = String(gameState.lives);
    elWorld.textContent = level ? level.world : '1-1';

    const active = CHARS[gameState.char];
    const other = gameState.char === 'bubu' ? 'Dudu' : 'Bubu';
    elBadge.textContent = active.name.toUpperCase();
    elBadge.className = 'badge-char' + (gameState.char === 'dudu' ? ' dudu' : '');
    btnSwap.textContent = 'Switch: ' + other;
  }

  // --- Helpers ---
  function isSolidTile(ch) {
    return ch === '#' || ch === 'B' || ch === '?' || ch === 'M' || ch === '*' || ch === 'U' || ch === 'P' || ch === 'T' || ch === 'S';
  }

  function tileAt(c, r) {
    if (c < 0 || c >= level.cols || r < 0) return '.';
    if (r >= ROWS) return '.';
    return level.grid[r][c];
  }

  function addPopup(x, y, text, color = '#ffffff') {
    popups.push({ x, y, text, color, life: 0.85, vy: -45 });
  }

  function spawnHearts(x, y, count = 5) {
    for (let i = 0; i < count; i++) {
      particles.push({
        kind: 'heart',
        x: x + (Math.random() - 0.5) * 18,
        y: y + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 55,
        vy: -55 - Math.random() * 50,
        life: 0.9 + Math.random() * 0.4,
        maxLife: 1.3,
        size: 6 + Math.random() * 4,
      });
    }
  }

  function spawnDust(x, y, count = 4) {
    for (let i = 0; i < count; i++) {
      particles.push({
        kind: 'dust',
        x: x + (Math.random() - 0.5) * 16,
        y,
        vx: (Math.random() - 0.5) * 70,
        vy: -20 - Math.random() * 35,
        life: 0.32,
        maxLife: 0.32,
        size: 4 + Math.random() * 3,
      });
    }
  }

  function spawnBrickDebris(c, r) {
    const cx = c * TILE + 16;
    const cy = r * TILE + 16;
    [
      [-90, -240],
      [90, -240],
      [-60, -160],
      [60, -160],
    ].forEach(([vx, vy]) => {
      particles.push({
        kind: 'brick',
        x: cx,
        y: cy,
        vx,
        vy,
        life: 0.9,
        maxLife: 0.9,
        size: 10,
      });
    });
  }

  function addScore(pts, x, y) {
    gameState.score += pts;
    if (x !== undefined) addPopup(x, y, '+' + pts, '#ffe566');
    updateHUD();
  }

  // --- Block Bump Interaction ---
  function hitBlockFromBelow(c, r) {
    const ch = tileAt(c, r);
    if (ch === 'B') {
      if (player.big) {
        level.grid[r][c] = '.';
        spawnBrickDebris(c, r);
        sfx.breakBrick();
        addScore(50, c * TILE + 16, r * TILE);
      } else {
        bumpedBlocks.push({ c, r, timer: 0.16 });
        sfx.bump();
      }
      bumpEnemiesAbove(c, r);
    } else if (ch === '?' || ch === 'M' || ch === '*') {
      level.grid[r][c] = 'U';
      bumpedBlocks.push({ c, r, timer: 0.16 });
      const bx = c * TILE + 4;
      const by = r * TILE - 26;

      if (ch === '?') {
        gameState.coins += 1;
        addScore(100, c * TILE + 16, r * TILE - 12);
        sfx.coin();
        particles.push({
          kind: 'popcoin',
          x: c * TILE + 16,
          y: r * TILE - 8,
          vx: 0,
          vy: -220,
          life: 0.45,
          maxLife: 0.45,
          size: 10,
        });
      } else if (ch === 'M') {
        sfx.powerup();
        items.push({
          type: 'milk',
          x: bx,
          y: by,
          w: 24,
          h: 26,
          vx: 92,
          vy: -120,
        });
      } else if (ch === '*') {
        sfx.powerup();
        items.push({
          type: 'star',
          x: bx,
          y: by,
          w: 24,
          h: 24,
          vx: 115,
          vy: -220,
        });
      }
      bumpEnemiesAbove(c, r);
    }
  }

  function bumpEnemiesAbove(c, r) {
    const bx = c * TILE;
    const by = (r - 1) * TILE;
    enemies.forEach((en) => {
      if (en.state === 'walk' && en.x + en.w > bx && en.x < bx + TILE && Math.abs(en.y + en.h - (r * TILE)) < 10) {
        en.state = 'dead';
        en.vy = -220;
        en.timer = 0.8;
        addScore(100, en.x + en.w / 2, by);
      }
    });
  }

  // --- Physics & Collision ---
  function moveEntityX(ent, dt) {
    ent.x += ent.vx * dt;
    if (ent.x < 0) {
      ent.x = 0;
      return true;
    }
    if (ent.x + ent.w > level.width) {
      ent.x = level.width - ent.w;
      return true;
    }
    const topR = Math.floor((ent.y + 2) / TILE);
    const botR = Math.floor((ent.y + ent.h - 2) / TILE);
    let hitWall = false;

    if (ent.vx > 0) {
      const rightC = Math.floor((ent.x + ent.w) / TILE);
      for (let r = topR; r <= botR; r++) {
        if (isSolidTile(tileAt(rightC, r))) {
          ent.x = rightC * TILE - ent.w;
          hitWall = true;
          break;
        }
      }
    } else if (ent.vx < 0) {
      const leftC = Math.floor(ent.x / TILE);
      for (let r = topR; r <= botR; r++) {
        if (isSolidTile(tileAt(leftC, r))) {
          ent.x = (leftC + 1) * TILE;
          hitWall = true;
          break;
        }
      }
    }
    return hitWall;
  }

  function moveEntityY(ent, dt, isPlayer = false) {
    ent.y += ent.vy * dt;
    ent.onGround = false;

    const leftC = Math.floor((ent.x + 3) / TILE);
    const rightC = Math.floor((ent.x + ent.w - 3) / TILE);

    if (ent.vy >= 0) {
      const botR = Math.floor((ent.y + ent.h) / TILE);
      for (let c = leftC; c <= rightC; c++) {
        if (isSolidTile(tileAt(c, botR))) {
          ent.y = botR * TILE - ent.h;
          ent.vy = 0;
          ent.onGround = true;
          break;
        }
      }
    } else {
      const topR = Math.floor(ent.y / TILE);
      for (let c = leftC; c <= rightC; c++) {
        if (isSolidTile(tileAt(c, topR))) {
          ent.y = (topR + 1) * TILE;
          ent.vy = 0;
          if (isPlayer) {
            // Pick closest block to player's center
            const centerC = Math.floor((ent.x + ent.w / 2) / TILE);
            const targetC = isSolidTile(tileAt(centerC, topR)) ? centerC : c;
            hitBlockFromBelow(targetC, topR);
          }
          break;
        }
      }
    }
  }

  function rectsOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function hurtPlayer() {
    if (player.invulnTimer > 0 || player.starTimer > 0 || player.dead) return;
    if (player.big) {
      player.big = false;
      player.y += 10;
      player.w = 26;
      player.h = 28;
      player.invulnTimer = 1.6;
      sfx.hurt();
      spawnDust(player.x + player.w / 2, player.y + player.h / 2, 8);
    } else {
      killPlayer();
    }
  }

  function killPlayer() {
    if (player.dead) return;
    player.dead = true;
    player.deathTimer = 1.3;
    player.vy = -380;
    player.vx = 0;
    sfx.lose();
  }

  // --- Update Loop ---
  function update(dt) {
    gameState.time += dt;

    // Update particles & popups even during overlays
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.kind === 'brick' || p.kind === 'popcoin') {
        p.vy += 820 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.life -= dt;
      pop.y += pop.vy * dt;
      if (pop.life <= 0) popups.splice(i, 1);
    }

    for (let i = bumpedBlocks.length - 1; i >= 0; i--) {
      bumpedBlocks[i].timer -= dt;
      if (bumpedBlocks[i].timer <= 0) bumpedBlocks.splice(i, 1);
    }

    if (gameState.screen === 'title' || gameState.screen === 'win' || gameState.screen === 'gameover') {
      return;
    }

    // Moving platforms
    movingPlatforms.forEach((plat) => {
      const prevX = plat.x;
      plat.x += plat.speed * plat.dir * dt;
      if (plat.x <= plat.minX) {
        plat.x = plat.minX;
        plat.dir = 1;
      } else if (plat.x >= plat.maxX) {
        plat.x = plat.maxX;
        plat.dir = -1;
      }
      plat.dx = plat.x - prevX;
    });

    // Level clear cutscene (flag slide + Bubu & Dudu reunion)
    if (gameState.screen === 'levelclear') {
      gameState.clearTimer += dt;
      if (gameState.flagSlideY < level.flagBottomY - 30) {
        gameState.flagSlideY += 180 * dt;
      }
      if (player.y + player.h < level.flagBottomY) {
        player.y += 180 * dt;
        if (player.y + player.h >= level.flagBottomY) {
          player.y = level.flagBottomY - player.h;
        }
      } else if (player.x < level.houseX - 28) {
        player.x += 120 * dt;
        player.dir = 1;
        player.walkFrame += dt * 10;
      } else if (!player.hugging) {
        player.hugging = true;
        spawnHearts(player.x + player.w, player.y, 12);
      }

      if (gameState.clearTimer > 2.8) {
        if (gameState.levelIdx + 1 < LEVELS.length) {
          loadLevel(gameState.levelIdx + 1, player.big);
          gameState.screen = 'playing';
        } else {
          gameState.screen = 'win';
        }
      }
      return;
    }

    // Player death animation
    if (player.dead) {
      player.deathTimer -= dt;
      player.vy += 1100 * dt;
      player.y += player.vy * dt;
      if (player.deathTimer <= 0) {
        gameState.lives -= 1;
        updateHUD();
        if (gameState.lives <= 0) {
          gameState.screen = 'gameover';
        } else {
          loadLevel(gameState.levelIdx, false);
        }
      }
      return;
    }

    // Timers
    if (player.invulnTimer > 0) player.invulnTimer -= dt;
    if (player.starTimer > 0) player.starTimer -= dt;
    if (jumpBufferTimer > 0) jumpBufferTimer -= dt;

    const spec = CHARS[gameState.char];
    const left = keys['ArrowLeft'] || keys['KeyA'];
    const right = keys['ArrowRight'] || keys['KeyD'];
    const jumpHeld = keys['Space'] || keys['ArrowUp'] || keys['KeyW'];
    const sprint = keys['ShiftLeft'] || keys['ShiftRight'];

    const maxSpd = sprint ? spec.sprintSpeed : spec.runSpeed;
    const accel = player.onGround ? 1450 : 980;
    const decel = player.onGround ? 1600 : 420;

    if (left && !right) {
      player.vx = Math.max(-maxSpd, player.vx - accel * dt);
      player.dir = -1;
    } else if (right && !left) {
      player.vx = Math.min(maxSpd, player.vx + accel * dt);
      player.dir = 1;
    } else {
      if (player.vx > 0) player.vx = Math.max(0, player.vx - decel * dt);
      if (player.vx < 0) player.vx = Math.min(0, player.vx + decel * dt);
    }

    if (player.onGround) {
      player.coyoteTimer = 0.09;
    } else {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    }

    // Jump with coyote time & jump buffer
    if (jumpBufferTimer > 0 && player.coyoteTimer > 0) {
      player.vy = -spec.jumpVel;
      player.onGround = false;
      player.coyoteTimer = 0;
      jumpBufferTimer = 0;
      sfx.jump(player.big);
      spawnDust(player.x + player.w / 2, player.y + player.h, 5);
    }

    // Variable jump height (short hop when releasing jump early)
    if (!jumpHeld && player.vy < -180) {
      player.vy += spec.gravity * 1.4 * dt;
    }

    player.vy = Math.min(720, player.vy + spec.gravity * dt);

    const prevBottom = player.y + player.h;
    moveEntityX(player, dt);
    const wasOnGround = player.onGround;
    moveEntityY(player, dt, true);

    // Moving platform stand & carry
    if (player.vy >= 0) {
      movingPlatforms.forEach((plat) => {
        if (
          player.x + player.w > plat.x + 2 &&
          player.x < plat.x + plat.w - 2 &&
          prevBottom <= plat.y + 8 &&
          player.y + player.h >= plat.y
        ) {
          player.y = plat.y - player.h;
          player.vy = 0;
          player.onGround = true;
          player.x += plat.dx;
        }
      });
    }

    if (!wasOnGround && player.onGround) {
      spawnDust(player.x + player.w / 2, player.y + player.h, 3);
    }

    if (Math.abs(player.vx) > 20 && player.onGround) {
      player.walkFrame += dt * (Math.abs(player.vx) * 0.045);
    } else {
      player.walkFrame = 0;
    }

    // Collect grid coins ('C')
    const c1 = Math.floor(player.x / TILE);
    const c2 = Math.floor((player.x + player.w) / TILE);
    const r1 = Math.floor(player.y / TILE);
    const r2 = Math.floor((player.y + player.h) / TILE);
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        if (tileAt(c, r) === 'C') {
          level.grid[r][c] = '.';
          gameState.coins += 1;
          addScore(100, c * TILE + 16, r * TILE);
          sfx.coin();
        }
      }
    }

    // Fall into pit
    if (player.y > WORLD_H + 40) {
      killPlayer();
      return;
    }

    // Flagpole victory check
    if (player.x + player.w >= level.flagX - 8 && player.y + player.h >= level.flagTopY) {
      gameState.screen = 'levelclear';
      gameState.clearTimer = 0;
      player.vx = 0;
      player.vy = 0;
      player.x = level.flagX - player.w + 4;
      addScore(500, level.flagX, player.y);
      sfx.win();
      return;
    }

    // Update spawned items (Strawberry Milk / Star)
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.vy = Math.min(600, it.vy + 1100 * dt);
      if (moveEntityX(it, dt)) it.vx *= -1;
      moveEntityY(it, dt, false);
      if (it.type === 'star' && it.onGround) {
        it.vy = -340;
      }
      if (it.y > WORLD_H + 40) {
        items.splice(i, 1);
        continue;
      }
      if (rectsOverlap(player, it)) {
        if (it.type === 'milk') {
          if (!player.big) {
            player.big = true;
            player.y -= 10;
            player.w = 30;
            player.h = 38;
          }
          addScore(300, player.x + 15, player.y);
          spawnHearts(player.x + 15, player.y, 6);
          sfx.powerup();
        } else if (it.type === 'star') {
          player.starTimer = 8.0;
          addScore(500, player.x + 15, player.y);
          spawnHearts(player.x + 15, player.y, 8);
          sfx.powerup();
        }
        items.splice(i, 1);
      }
    }

    // Update enemies
    for (let i = enemies.length - 1; i >= 0; i--) {
      const en = enemies[i];
      // Activate near camera
      if (en.x > gameState.cameraX + VIEW_W + 180) continue;

      if (en.state === 'squished') {
        en.timer -= dt;
        if (en.timer <= 0) enemies.splice(i, 1);
        continue;
      }
      if (en.state === 'dead') {
        en.vy += 1000 * dt;
        en.y += en.vy * dt;
        en.timer -= dt;
        if (en.timer <= 0 || en.y > WORLD_H + 40) enemies.splice(i, 1);
        continue;
      }

      en.vy = Math.min(650, en.vy + 1250 * dt);
      if (moveEntityX(en, dt)) {
        en.vx *= -1;
        en.dir = Math.sign(en.vx);
      }
      moveEntityY(en, dt, false);

      if (en.y > WORLD_H + 50) {
        enemies.splice(i, 1);
        continue;
      }

      // Sliding shell hits other enemies
      if (en.state === 'sliding') {
        for (let j = enemies.length - 1; j >= 0; j--) {
          if (i === j) continue;
          const other = enemies[j];
          if (other.state !== 'dead' && other.state !== 'squished' && rectsOverlap(en, other)) {
            other.state = 'dead';
            other.vy = -240;
            other.timer = 0.8;
            sfx.stomp();
            addScore(200, other.x + 14, other.y);
          }
        }
      }

      // Player vs Enemy
      if (rectsOverlap(player, en)) {
        if (player.starTimer > 0) {
          en.state = 'dead';
          en.vy = -260;
          en.timer = 0.8;
          sfx.stomp();
          addScore(200, en.x + 14, en.y);
          continue;
        }

        const stomp = player.vy > 0 && prevBottom <= en.y + en.h * 0.58;

        if (en.state === 'shell') {
          // Kick stationary shell!
          en.state = 'sliding';
          const kickDir = player.x + player.w / 2 < en.x + en.w / 2 ? 1 : -1;
          en.vx = kickDir * 330;
          en.x += kickDir * 6;
          if (stomp) player.vy = -310;
          sfx.kick();
          addScore(150, en.x + 14, en.y);
        } else if (stomp) {
          player.vy = -340;
          if (en.type === 'grumpy') {
            en.state = 'squished';
            en.timer = 0.35;
            sfx.stomp();
            addScore(100, en.x + 14, en.y);
          } else {
            // Turtle -> shell
            en.state = 'shell';
            en.vx = 0;
            en.h = 22;
            en.y += 8;
            sfx.stomp();
            addScore(100, en.x + 14, en.y);
          }
        } else {
          hurtPlayer();
        }
      }
    }

    // Smooth camera follow
    const targetCam = Math.max(0, Math.min(level.width - VIEW_W, player.x - VIEW_W * 0.36));
    gameState.cameraX += (targetCam - gameState.cameraX) * Math.min(1, dt * 10);
  }

  // --- Drawing Helpers ---
  function drawSkyAndScenery(camX) {
    const isSunset = level && level.theme === 'sunset';
    const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    if (isSunset) {
      grad.addColorStop(0, '#ff9a8b');
      grad.addColorStop(0.55, '#ffc3a0');
      grad.addColorStop(1, '#ffe8c2');
    } else {
      grad.addColorStop(0, '#74c7f7');
      grad.addColorStop(0.7, '#bde6ff');
      grad.addColorStop(1, '#e8f7ff');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Distant pastel hills (parallax 0.25)
    ctx.fillStyle = isSunset ? '#e5989b' : '#a7e3a1';
    for (let i = -1; i < 10; i++) {
      const hx = i * 260 - ((camX * 0.25) % 260);
      ctx.beginPath();
      ctx.ellipse(hx + 120, VIEW_H - 58, 150, 95, 0, Math.PI, 0);
      ctx.fill();
    }

    // Fluffy clouds (parallax 0.4)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    for (let i = 0; i < 14; i++) {
      const cx = ((i * 210 + 40) - camX * 0.4) % 2940;
      const drawX = cx < -120 ? cx + 2940 : cx;
      const cy = 54 + (i % 3) * 38;
      ctx.beginPath();
      ctx.arc(drawX, cy, 18, 0, Math.PI * 2);
      ctx.arc(drawX + 18, cy - 8, 22, 0, Math.PI * 2);
      ctx.arc(drawX + 38, cy, 17, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawBear(x, y, w, h, charName, opts = {}) {
    const {
      dir = 1,
      big = false,
      walkFrame = 0,
      starTimer = 0,
      invuln = false,
      happy = false,
    } = opts;

    if (invuln && Math.floor(gameState.time * 16) % 2 === 0) return;

    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.scale(dir, 1);

    const sx = w / 28;
    const sy = h / 30;
    ctx.scale(sx, sy);

    const isBubu = charName === 'bubu';
    const fur = isBubu ? '#fffaf7' : '#a9714b';
    const furShade = isBubu ? '#f0e2dc' : '#8c5a38';
    const earInner = isBubu ? '#ffb3c6' : '#e6ccb2';

    // Rainbow sparkle aura if Star power active
    if (starTimer > 0) {
      const hue = (gameState.time * 320) % 360;
      ctx.shadowColor = `hsl(${hue}, 90%, 62%)`;
      ctx.shadowBlur = 14;
    }

    // Little feet animation
    const stride = Math.sin(walkFrame) * 3.5;
    ctx.fillStyle = furShade;
    ctx.beginPath();
    ctx.ellipse(-6 + stride, 12.5, 4.5, 3.2, 0, 0, Math.PI * 2);
    ctx.ellipse(6 - stride, 12.5, 4.5, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Chubby round body
    ctx.fillStyle = fur;
    ctx.strokeStyle = '#4a353c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 5.5, 10.5, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cream tummy patch for Dudu / soft oval for Bubu
    ctx.fillStyle = isBubu ? '#fff0f4' : '#f5e2cf';
    ctx.beginPath();
    ctx.ellipse(1.5, 6.5, 5.5, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ears
    [-7.5, 7.5].forEach((ex) => {
      ctx.fillStyle = fur;
      ctx.beginPath();
      ctx.arc(ex, -11.5, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = earInner;
      ctx.beginPath();
      ctx.arc(ex, -11.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // Big cute round head
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(0, -4.5, 11.5, 9.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Super Cap when Big!
    if (big) {
      ctx.fillStyle = CHARS[charName].capColor;
      ctx.beginPath();
      ctx.ellipse(0, -11, 10.5, 4.8, 0, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      // Cap visor facing forward
      ctx.beginPath();
      ctx.ellipse(7, -10, 6.5, 2.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Muzzle for Dudu
    if (!isBubu) {
      ctx.fillStyle = '#f5e2cf';
      ctx.beginPath();
      ctx.ellipse(2.5, -2.5, 5.2, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rosy cheeks
    ctx.fillStyle = 'rgba(255, 128, 160, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-4.5, -2.2, 2.4, 1.5, 0, 0, Math.PI * 2);
    ctx.ellipse(7.5, -2.2, 2.4, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#2d1f24';
    if (happy) {
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(-1.8, -5, 2, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(5.5, -5, 2, Math.PI, 0);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(-1.8, -5.2, 1.6, 0, Math.PI * 2);
      ctx.arc(5.5, -5.2, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cute nose & smile
    ctx.fillStyle = '#3a2429';
    ctx.beginPath();
    ctx.ellipse(2.3, -3.2, 1.7, 1.2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#3a2429';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(2.3, -1.8, 2.1, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();

    // Stubby arm
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(7.5, 4.5, 3.6, 2.4, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawTiles(camX) {
    const startC = Math.max(0, Math.floor(camX / TILE));
    const endC = Math.min(level.cols - 1, Math.ceil((camX + VIEW_W) / TILE));

    for (let r = 0; r < ROWS; r++) {
      for (let c = startC; c <= endC; c++) {
        const ch = level.grid[r][c];
        if (ch === '.') continue;

        let offsetY = 0;
        for (const b of bumpedBlocks) {
          if (b.c === c && b.r === r) {
            offsetY = -Math.sin((b.timer / 0.16) * Math.PI) * 7;
          }
        }

        const x = Math.floor(c * TILE - camX);
        const y = Math.floor(r * TILE + offsetY);

        if (ch === '#') {
          // Top grass / soil
          const hasAbove = r > 0 && level.grid[r - 1][c] === '#';
          ctx.fillStyle = '#b97a56';
          ctx.fillRect(x, y, TILE, TILE);
          if (!hasAbove) {
            ctx.fillStyle = '#62c370';
            ctx.fillRect(x, y, TILE, 8);
            ctx.fillStyle = '#4ba859';
            ctx.fillRect(x, y + 7, TILE, 2);
          } else {
            ctx.fillStyle = '#a06544';
            ctx.fillRect(x + 4, y + 6, 8, 6);
            ctx.fillRect(x + 18, y + 18, 8, 6);
          }
        } else if (ch === 'B') {
          ctx.fillStyle = '#d97b59';
          ctx.fillRect(x, y, TILE, TILE);
          ctx.strokeStyle = '#8b452e';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
          ctx.beginPath();
          ctx.moveTo(x, y + 16);
          ctx.lineTo(x + TILE, y + 16);
          ctx.moveTo(x + 16, y);
          ctx.lineTo(x + 16, y + 16);
          ctx.moveTo(x + 8, y + 16);
          ctx.lineTo(x + 8, y + TILE);
          ctx.moveTo(x + 24, y + 16);
          ctx.lineTo(x + 24, y + TILE);
          ctx.stroke();
        } else if (ch === '?' || ch === 'M' || ch === '*') {
          const pulse = Math.sin(gameState.time * 6) * 10;
          ctx.fillStyle = `rgb(${245 + pulse}, ${188 + pulse * 0.5}, 56)`;
          ctx.fillRect(x, y, TILE, TILE);
          ctx.strokeStyle = '#9c6316';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 20px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('?', x + TILE / 2, y + TILE / 2 + 1);
        } else if (ch === 'U') {
          ctx.fillStyle = '#b49a89';
          ctx.fillRect(x, y, TILE, TILE);
          ctx.strokeStyle = '#745e52';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
        } else if (ch === 'P' || ch === 'T') {
          ctx.fillStyle = '#4ec05d';
          ctx.fillRect(x + (ch === 'T' ? -2 : 2), y, TILE + (ch === 'T' ? 4 : -4), TILE);
          ctx.fillStyle = '#7ce289';
          ctx.fillRect(x + 6, y, 6, TILE);
          ctx.strokeStyle = '#246b2f';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + (ch === 'T' ? -2 : 2), y, TILE + (ch === 'T' ? 4 : -4), TILE);
        } else if (ch === 'S') {
          ctx.fillStyle = '#d3b5a3';
          ctx.fillRect(x, y, TILE, TILE);
          ctx.strokeStyle = '#8b6d5d';
          ctx.lineWidth = 2;
          ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
        } else if (ch === 'C') {
          // Floating Strawberry / Coin snack
          const bob = Math.sin(gameState.time * 5 + c) * 3;
          drawSnackCoin(x + 16, y + 16 + bob);
        }
      }
    }
  }

  function drawSnackCoin(x, y) {
    ctx.save();
    ctx.fillStyle = '#ffd166';
    ctx.strokeStyle = '#c98a12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, 9, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff3b0';
    ctx.fillRect(x - 2, y - 5, 3, 10);
    ctx.restore();
  }

  function drawGoalAndPartner(camX) {
    // Flagpole
    const fx = Math.floor(level.flagX - camX);
    if (fx > -80 && fx < VIEW_W + 80) {
      ctx.fillStyle = '#fff5f7';
      ctx.fillRect(fx - 3, level.flagTopY, 6, level.flagBottomY - level.flagTopY);
      ctx.fillStyle = '#ff5d8f';
      ctx.beginPath();
      ctx.arc(fx, level.flagTopY, 7, 0, Math.PI * 2);
      ctx.fill();

      // Flag pennant
      const fy = gameState.flagSlideY;
      ctx.fillStyle = '#ff7597';
      ctx.beginPath();
      ctx.moveTo(fx + 3, fy);
      ctx.lineTo(fx + 38, fy + 12);
      ctx.lineTo(fx + 3, fy + 24);
      ctx.closePath();
      ctx.fill();
    }

    // Cozy Cottage & Waiting Partner!
    const hx = Math.floor(level.houseX - camX);
    const hy = level.houseY;
    if (hx > -140 && hx < VIEW_W + 140) {
      // Cottage body
      ctx.fillStyle = '#fff3e6';
      ctx.strokeStyle = '#8b5e3c';
      ctx.lineWidth = 2;
      ctx.fillRect(hx + 16, hy - 68, 86, 68);
      ctx.strokeRect(hx + 16, hy - 68, 86, 68);

      // Roof
      ctx.fillStyle = '#ff6f91';
      ctx.beginPath();
      ctx.moveTo(hx + 6, hy - 66);
      ctx.lineTo(hx + 59, hy - 104);
      ctx.lineTo(hx + 112, hy - 66);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Door
      ctx.fillStyle = '#a46b46';
      ctx.fillRect(hx + 46, hy - 38, 26, 38);
      ctx.strokeRect(hx + 46, hy - 38, 26, 38);

      // Waiting Partner (the opposite bear!)
      const partnerChar = gameState.char === 'bubu' ? 'dudu' : 'bubu';
      const hop = gameState.screen === 'levelclear' ? Math.abs(Math.sin(gameState.time * 9)) * 10 : Math.abs(Math.sin(gameState.time * 2.5)) * 3;
      drawBear(hx - 14, hy - 30 - hop, 28, 30, partnerChar, {
        dir: -1,
        happy: gameState.screen === 'levelclear',
      });
    }
  }

  function drawEnemies(camX) {
    enemies.forEach((en) => {
      const ex = en.x - camX;
      if (ex < -40 || ex > VIEW_W + 40) return;

      ctx.save();
      if (en.state === 'dead') {
        ctx.translate(ex + en.w / 2, en.y + en.h / 2);
        ctx.scale(1, -1);
        ctx.translate(-(ex + en.w / 2), -(en.y + en.h / 2));
      }

      if (en.type === 'grumpy') {
        if (en.state === 'squished') {
          ctx.fillStyle = '#9b5de5';
          ctx.fillRect(ex, en.y + en.h - 9, en.w, 9);
        } else {
          // Cute grumpy purple turnip-slime
          ctx.fillStyle = '#8b5cf6';
          ctx.strokeStyle = '#3b1d6a';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(ex + 14, en.y + 16, 13, 12, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Little angry eyebrows & eyes
          ctx.fillStyle = '#fff';
          ctx.fillRect(ex + 6, en.y + 11, 5, 5);
          ctx.fillRect(ex + 17, en.y + 11, 5, 5);
          ctx.fillStyle = '#1f1235';
          ctx.fillRect(ex + 8, en.y + 13, 2, 3);
          ctx.fillRect(ex + 18, en.y + 13, 2, 3);
          // Feet
          const step = Math.sin(gameState.time * 12) * 2;
          ctx.fillStyle = '#4c1d95';
          ctx.fillRect(ex + 4 + step, en.y + 25, 7, 5);
          ctx.fillRect(ex + 17 - step, en.y + 25, 7, 5);
        }
      } else {
        // Bouncy Acorn Turtle
        if (en.state === 'shell' || en.state === 'sliding') {
          ctx.fillStyle = '#2ec4b6';
          ctx.strokeStyle = '#0f524b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(ex + 14, en.y + 12, 13, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          // Shell + head
          ctx.fillStyle = '#2ec4b6';
          ctx.strokeStyle = '#0f524b';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(ex + 14, en.y + 17, 12, 10, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Head
          const hx = en.vx >= 0 ? ex + 23 : ex + 5;
          ctx.fillStyle = '#ffd166';
          ctx.beginPath();
          ctx.arc(hx, en.y + 10, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }
      ctx.restore();
    });
  }

  function drawItems(camX) {
    items.forEach((it) => {
      const ix = it.x - camX;
      if (it.type === 'milk') {
        // Strawberry Milk bottle power-up!
        ctx.fillStyle = '#ff8fab';
        ctx.strokeStyle = '#802543';
        ctx.lineWidth = 1.8;
        ctx.fillRect(ix + 3, it.y + 6, 18, 20);
        ctx.strokeRect(ix + 3, it.y + 6, 18, 20);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ix + 6, it.y + 1, 12, 5);
        ctx.strokeRect(ix + 6, it.y + 1, 12, 5);
        ctx.fillStyle = '#ffccd5';
        ctx.fillRect(ix + 6, it.y + 12, 12, 7);
      } else if (it.type === 'star') {
        // Sparkle Star
        ctx.save();
        ctx.translate(ix + 12, it.y + 12);
        ctx.rotate(gameState.time * 4);
        ctx.fillStyle = '#ffe066';
        ctx.strokeStyle = '#c97a00';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let k = 0; k < 5; k++) {
          const a1 = (k * 2 * Math.PI) / 5 - Math.PI / 2;
          const a2 = a1 + Math.PI / 5;
          ctx.lineTo(Math.cos(a1) * 12, Math.sin(a1) * 12);
          ctx.lineTo(Math.cos(a2) * 5, Math.sin(a2) * 5);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    });
  }

  function drawParticles(camX) {
    particles.forEach((p) => {
      const px = p.x - camX;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      if (p.kind === 'heart') {
        ctx.fillStyle = '#ff4d79';
        ctx.font = `${Math.round(p.size * 2)}px sans-serif`;
        ctx.fillText('♥', px, p.y);
      } else if (p.kind === 'dust') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === 'brick') {
        ctx.fillStyle = '#d97b59';
        ctx.fillRect(px - 4, p.y - 4, 8, 8);
      } else if (p.kind === 'popcoin') {
        drawSnackCoin(px, p.y);
      }
      ctx.restore();
    });

    popups.forEach((pop) => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pop.life / 0.85);
      ctx.fillStyle = pop.color;
      ctx.strokeStyle = '#3a2d32';
      ctx.lineWidth = 3;
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeText(pop.text, pop.x - camX, pop.y);
      ctx.fillText(pop.text, pop.x - camX, pop.y);
      ctx.restore();
    });
  }

  function drawTitleScreen() {
    drawSkyAndScenery(gameState.time * 24);
    ctx.fillStyle = '#62c370';
    ctx.fillRect(0, VIEW_H - 64, VIEW_W, 10);
    ctx.fillStyle = '#b97a56';
    ctx.fillRect(0, VIEW_H - 54, VIEW_W, 54);

    // Title Banner
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeStyle = '#f5adc4';
    ctx.lineWidth = 3;
    roundRect(ctx, 130, 36, 540, 96, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#b03a62';
    ctx.font = '800 32px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Super Bubu & Dudu Bros', VIEW_W / 2, 82);
    ctx.fillStyle = '#6b535b';
    ctx.font = '600 15px sans-serif';
    ctx.fillText('Pick your bear to begin the Snack Kingdom adventure!', VIEW_W / 2, 112);

    // Character select cards
    const bounce = Math.sin(gameState.time * 4) * 4;
    drawCharCard(165, 162, 210, 185, 'bubu', 'BUBU', 'Higher floaty jump', '#ffe8f0', '#ff5d8f', bounce);
    drawCharCard(425, 162, 210, 185, 'dudu', 'DUDU', 'Faster sprint dash', '#f4e8dc', '#8c5a38', -bounce);

    ctx.fillStyle = '#3a2d32';
    ctx.font = '700 14px sans-serif';
    ctx.fillText('Click a character or press SPACE to start', VIEW_W / 2, 376);
  }

  function drawCharCard(x, y, w, h, charName, title, perk, bg, accent, bob) {
    ctx.fillStyle = bg;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.stroke();

    drawBear(x + w / 2 - 24, y + 36 + bob, 48, 52, charName, { big: true, happy: true });

    ctx.fillStyle = '#3a2d32';
    ctx.font = '800 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, x + w / 2, y + 124);

    ctx.fillStyle = '#6d575f';
    ctx.font = '600 13px sans-serif';
    ctx.fillText(perk, x + w / 2, y + 148);

    ctx.fillStyle = accent;
    ctx.font = '700 12px sans-serif';
    ctx.fillText('CLICK TO PLAY ▶', x + w / 2, y + 170);
  }

  function drawEndOverlay(isWin) {
    ctx.fillStyle = 'rgba(40, 24, 32, 0.56)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    ctx.fillStyle = '#fff9fb';
    ctx.strokeStyle = isWin ? '#ff7597' : '#b48c99';
    ctx.lineWidth = 4;
    roundRect(ctx, 180, 100, 440, 230, 20);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = isWin ? '#d6336c' : '#5e434d';
    ctx.font = '800 30px sans-serif';
    ctx.fillText(isWin ? 'Bubu & Dudu Reunited! ♥' : 'Nap Time! (Game Over)', VIEW_W / 2, 158);

    drawBear(VIEW_W / 2 - 42, 180, 36, 38, 'bubu', { dir: 1, happy: isWin });
    drawBear(VIEW_W / 2 + 6, 180, 36, 38, 'dudu', { dir: -1, happy: isWin });

    ctx.fillStyle = '#4a353c';
    ctx.font = '700 16px sans-serif';
    ctx.fillText(`Final Score: ${gameState.score}   |   Snacks: ${gameState.coins}`, VIEW_W / 2, 256);

    ctx.fillStyle = '#ff5d8f';
    roundRect(ctx, VIEW_W / 2 - 105, 274, 210, 38, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px sans-serif';
    ctx.fillText('Play Again (Space / Click)', VIEW_W / 2, 298);
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function render() {
    if (gameState.screen === 'title') {
      drawTitleScreen();
      return;
    }

    const camX = gameState.cameraX;
    drawSkyAndScenery(camX);
    drawGoalAndPartner(camX);
    drawTiles(camX);

    // Moving platforms
    movingPlatforms.forEach((plat) => {
      const px = plat.x - camX;
      ctx.fillStyle = '#f4a261';
      ctx.strokeStyle = '#8d4c1c';
      ctx.lineWidth = 2;
      roundRect(ctx, px, plat.y, plat.w, plat.h, 6);
      ctx.fill();
      ctx.stroke();
    });

    drawItems(camX);
    drawEnemies(camX);

    if (player) {
      drawBear(player.x - camX, player.y, player.w, player.h, gameState.char, {
        dir: player.dir,
        big: player.big,
        walkFrame: player.walkFrame,
        starTimer: player.starTimer,
        invuln: player.invulnTimer > 0,
        happy: player.hugging,
      });
    }

    drawParticles(camX);

    if (gameState.screen === 'levelclear') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      roundRect(ctx, VIEW_W / 2 - 190, 44, 380, 48, 12);
      ctx.fill();
      ctx.fillStyle = '#c92a61';
      ctx.font = '800 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Stage ${level.world} Clear! ♥`, VIEW_W / 2, 75);
    } else if (gameState.screen === 'win') {
      drawEndOverlay(true);
    } else if (gameState.screen === 'gameover') {
      drawEndOverlay(false);
    }
  }

  // --- Main Loop ---
  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.033, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  updateHUD();
  requestAnimationFrame(frame);
})();
