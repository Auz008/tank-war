const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const levelText = document.getElementById("levelText");
const scoreText = document.getElementById("scoreText");
const livesText = document.getElementById("livesText");
const enemyText = document.getElementById("enemyText");
const messageBox = document.getElementById("messageBox");
const messageTitle = document.getElementById("messageTitle");
const messageText = document.getElementById("messageText");
const startButton = document.getElementById("startButton");
const restartButton = document.getElementById("restartButton");
const touchControls = document.getElementById("touchControls");
const touchControlButtons = Array.from(document.querySelectorAll("[data-control]"));

const TILE = 32;
const COLS = 20;
const ROWS = 20;

const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
};

// 关卡数据说明：
// 这里用一个数组保存所有关卡。每个对象只描述“这一关有什么不同”：
// map 是地图布局；enemyCount 是敌人数量；enemySpeed 是敌人速度；
// fireDelay 越小，敌人开火越频繁；specialEnemyCount 表示双血量敌人数量。
// 游戏循环、碰撞检测、绘制、计分等逻辑都共用同一套代码。
const LEVELS = [
  {
    name: "第一关",
    enemyCount: 3,
    enemySpeed: 58,
    fireDelay: { min: 1.5, max: 3.0 },
    specialEnemyCount: 0,
    map: [
      "....................",
      "....................",
      "..B.....B.....B.....",
      "..B...........B.....",
      "....................",
      "......B.....B.......",
      "......B.....B.......",
      "....................",
      ".........SS.........",
      "....................",
      "....................",
      "...B............B...",
      "...B............B...",
      "....................",
      "......B.....B.......",
      "......B.....B.......",
      "....................",
      "....................",
      "........BHHB........",
      "........BBBB........"
    ]
  },
  {
    name: "第二关",
    enemyCount: 5,
    enemySpeed: 76,
    fireDelay: { min: 1.0, max: 2.1 },
    specialEnemyCount: 0,
    map: [
      "....................",
      "..B..B....SS....B...",
      "..B..B..........B...",
      "..B..B..GGGG..B.B...",
      "......B..GG..B......",
      ".SS...B......B...SS.",
      "......B..WW..B......",
      "..BBBBB..WW..BBBB...",
      "....................",
      "....GG....SS....GG..",
      "....GG..........GG..",
      "....................",
      "...BBBB..WW..BBBB...",
      "......B..WW..B......",
      ".SS...B......B...SS.",
      "......B..GG..B......",
      "..B..B..GGGG..B.B...",
      "..B..B..........B...",
      "........BHHB........",
      "........BBBB........"
    ]
  },
  {
    name: "第三关",
    enemyCount: 7,
    enemySpeed: 92,
    fireDelay: { min: 0.65, max: 1.55 },
    specialEnemyCount: 2,
    map: [
      "....................",
      ".B.S.B..WW..B.S.B...",
      ".B.S.B..WW..B.S.B...",
      "....BBB.SS.BBB......",
      "..WW...B..B...WW....",
      "..WW.G.B..B.G.WW....",
      ".SSS.G......G.SSS...",
      ".....BBBBBBBB.......",
      "..B.....SS.....B....",
      "..B.WW......WW.B....",
      "....WW..SS..WW......",
      ".GG.B........B.GG...",
      "....B.BBBBBB.B......",
      "..SS..B.WW.B..SS....",
      "......B.WW.B........",
      "...BBB......BBB.....",
      ".S.....GGGG.....S...",
      ".....B......B.......",
      "........BHHB........",
      "......S.BBBB.S......"
    ]
  }
];

const ENEMY_SPAWNS = [
  { x: 1, y: 0 },
  { x: 9, y: 0 },
  { x: 17, y: 0 },
  { x: 5, y: 0 },
  { x: 13, y: 0 },
  { x: 3, y: 0 },
  { x: 15, y: 0 }
];

const playerControls = {
  up: new Set(),
  down: new Set(),
  left: new Set(),
  right: new Set(),
  fire: new Set()
};
let map = [];
let player;
let enemies = [];
let bullets = [];
let score = 0;
let gameRunning = false;
let gameOver = false;
let levelChanging = false;
let currentLevelIndex = 0;
let lastTime = 0;
let nextLevelTimer = null;
let animationId = null;

function createEmptyTank() {
  return {
    x: 0,
    y: 0,
    w: 28,
    h: 28,
    dir: "up",
    speed: 110,
    color: "#f0c84b",
    alive: true,
    cooldown: 0,
    moveTimer: 0,
    shootTimer: 0,
    hp: 1,
    maxHp: 1
  };
}

function resetGame() {
  if (nextLevelTimer) {
    clearTimeout(nextLevelTimer);
    nextLevelTimer = null;
  }

  score = 0;
  gameOver = false;
  levelChanging = false;
  currentLevelIndex = 0;
  loadLevel(currentLevelIndex, 3);
  updateHud();
  draw();
  showMessage("坦克大战", "点击“开始游戏”进入战场");
}

function loadLevel(levelIndex, livesToKeep) {
  const level = LEVELS[levelIndex];
  map = level.map.map(row => row.split(""));

  player = createEmptyTank();
  player.x = TILE * 9 + 2;
  player.y = TILE * 17 + 2;
  player.color = "#f0c84b";
  player.lives = livesToKeep;
  player.invincible = 1.2;

  enemies = createEnemiesForLevel(level);

  bullets = [];
  clearPlayerControls();
}

function createEnemiesForLevel(level) {
  const result = [];

  // 根据关卡数据生成不同难度的敌人：
  // 前 specialEnemyCount 个敌人会变成装甲坦克，hp=2，需要被玩家击中两次。
  // 其他敌人的速度、开火间隔也直接来自当前关卡配置。
  for (let i = 0; i < level.enemyCount; i += 1) {
    const spawn = ENEMY_SPAWNS[i % ENEMY_SPAWNS.length];
    const isSpecial = i < level.specialEnemyCount;
    result.push(makeEnemy(spawn.x, spawn.y, "down", level, isSpecial));
  }

  return result;
}

function makeEnemy(tileX, tileY, dir, level, isSpecial) {
  const enemy = createEmptyTank();
  enemy.x = tileX * TILE + 2;
  enemy.y = tileY * TILE + 2;
  enemy.dir = dir;
  enemy.speed = level.enemySpeed;
  enemy.color = isSpecial ? "#c86bff" : "#5eb5ff";
  enemy.hp = isSpecial ? 2 : 1;
  enemy.maxHp = enemy.hp;
  enemy.fireDelay = level.fireDelay;
  enemy.moveTimer = randomRange(0.4, 1.2);
  enemy.shootTimer = randomRange(level.fireDelay.min, level.fireDelay.max);
  return enemy;
}

function startGame() {
  if (gameRunning || levelChanging) return;

  if (gameOver) {
    resetGame();
  }

  hideMessage();
  gameRunning = true;
  lastTime = performance.now();
  animationId = requestAnimationFrame(gameLoop);
}

function restartGame() {
  if (animationId) {
    cancelAnimationFrame(animationId);
    animationId = null;
  }

  gameRunning = false;
  resetGame();
  startGame();
}

function gameLoop(time) {
  if (!gameRunning) return;

  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;

  update(dt);
  draw();

  if (gameRunning) {
    animationId = requestAnimationFrame(gameLoop);
  }
}

function update(dt) {
  if (player.cooldown > 0) player.cooldown -= dt;
  if (player.invincible > 0) player.invincible -= dt;

  updatePlayer(dt);
  updateEnemies(dt);
  updateBullets(dt);
  updateHud();
}

function updatePlayer(dt) {
  if (!player.alive) return;

  let moveX = 0;
  let moveY = 0;

  // 玩家移动逻辑：
  // 每一帧检查键盘状态，W/A/S/D 会改变方向和本帧要移动的距离。
  // 真正改变坐标前，会先调用 canMoveTo 做碰撞检测，避免坦克穿墙或开进水里。
  if (isControlActive("up")) {
    moveY = -player.speed * dt;
    player.dir = "up";
  } else if (isControlActive("down")) {
    moveY = player.speed * dt;
    player.dir = "down";
  } else if (isControlActive("left")) {
    moveX = -player.speed * dt;
    player.dir = "left";
  } else if (isControlActive("right")) {
    moveX = player.speed * dt;
    player.dir = "right";
  }

  moveTank(player, moveX, moveY);

  if (isControlActive("fire")) {
    shoot(player, "player");
  }
}

function updateEnemies(dt) {
  enemies.forEach(enemy => {
    if (!enemy.alive) return;

    if (enemy.cooldown > 0) enemy.cooldown -= dt;
    enemy.moveTimer -= dt;
    enemy.shootTimer -= dt;

    // 敌人移动逻辑：
    // 敌人会沿当前方向走一小段时间，时间到了就随机换方向。
    // 如果前面撞到墙、水、其他坦克，也会尽快换一个随机方向。
    if (enemy.moveTimer <= 0) {
      enemy.dir = randomDirection();
      enemy.moveTimer = randomRange(0.5, 1.6);
    }

    const dir = DIRS[enemy.dir];
    const moved = moveTank(enemy, dir.x * enemy.speed * dt, dir.y * enemy.speed * dt);

    if (!moved) {
      enemy.dir = randomDirection();
      enemy.moveTimer = randomRange(0.3, 0.9);
    }

    // 敌人随机开火：shootTimer 到 0 后尝试发射，然后重新设置一个随机等待时间。
    if (enemy.shootTimer <= 0) {
      shoot(enemy, "enemy");
      enemy.shootTimer = randomRange(enemy.fireDelay.min, enemy.fireDelay.max);
    }
  });
}

function moveTank(tank, dx, dy) {
  if (dx === 0 && dy === 0) return true;

  const nextX = tank.x + dx;
  const nextY = tank.y + dy;

  if (canMoveTo(tank, nextX, nextY)) {
    tank.x = nextX;
    tank.y = nextY;
    return true;
  }

  return false;
}

function canMoveTo(tank, x, y) {
  const testRect = { x, y, w: tank.w, h: tank.h };

  if (x < 0 || y < 0 || x + tank.w > canvas.width || y + tank.h > canvas.height) {
    return false;
  }

  if (hitsBlockedTile(testRect)) {
    return false;
  }

  if (tank !== player && player.alive && rectsOverlap(testRect, player)) {
    return false;
  }

  for (const enemy of enemies) {
    if (enemy !== tank && enemy.alive && rectsOverlap(testRect, enemy)) {
      return false;
    }
  }

  return true;
}

function shoot(tank, owner) {
  if (tank.cooldown > 0 || !tank.alive) return;

  const dir = DIRS[tank.dir];
  const bulletSize = 8;
  const bulletSpeed = owner === "player" ? 300 : 230;

  // 发射炮弹逻辑：
  // 炮弹从坦克中心偏向炮管方向的位置生成，并记录自己的方向速度。
  // 后续每一帧 updateBullets 会按照 dx/dy 推进它的位置。
  bullets.push({
    x: tank.x + tank.w / 2 - bulletSize / 2 + dir.x * 16,
    y: tank.y + tank.h / 2 - bulletSize / 2 + dir.y * 16,
    w: bulletSize,
    h: bulletSize,
    dx: dir.x * bulletSpeed,
    dy: dir.y * bulletSpeed,
    owner
  });

  tank.cooldown = owner === "player" ? 0.35 : 0.8;
}

function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i -= 1) {
    const bullet = bullets[i];
    bullet.x += bullet.dx * dt;
    bullet.y += bullet.dy * dt;

    if (bullet.x < -10 || bullet.y < -10 || bullet.x > canvas.width + 10 || bullet.y > canvas.height + 10) {
      bullets.splice(i, 1);
      continue;
    }

    if (bulletHitsMap(bullet)) {
      bullets.splice(i, 1);
      continue;
    }

    if (bullet.owner === "player") {
      const hitEnemy = enemies.find(enemy => enemy.alive && rectsOverlap(bullet, enemy));
      if (hitEnemy) {
        hitEnemy.hp -= 1;
        if (hitEnemy.hp <= 0) {
          hitEnemy.alive = false;
          score += hitEnemy.maxHp > 1 ? 200 : 100;
        }
        bullets.splice(i, 1);
        continue;
      }
    } else if (player.alive && player.invincible <= 0 && rectsOverlap(bullet, player)) {
      bullets.splice(i, 1);
      hurtPlayer();
    }
  }

  checkLevelComplete();
}

function checkLevelComplete() {
  // 当前关卡完成判断：
  // 只要当前关卡生成出来的所有敌人都不再 alive，就说明这一关完成。
  // 这里不关心是第几关，所以三关都复用同一个判断。
  const allEnemiesDestroyed = enemies.length > 0 && enemies.every(enemy => !enemy.alive);

  if (allEnemiesDestroyed && !gameOver && !levelChanging) {
    completeLevel();
  }
}

function completeLevel() {
  gameRunning = false;
  levelChanging = true;
  bullets = [];
  updateHud();
  draw();

  const finishedLevelNumber = currentLevelIndex + 1;

  if (currentLevelIndex === LEVELS.length - 1) {
    endGame("恭喜你通关了！", "三关全部完成，点击“重新开始”再来一局。");
    return;
  }

  showMessage(`第 ${finishedLevelNumber} 关完成`, "2 秒后自动进入下一关");

  // 进入下一关逻辑：
  // 保留当前分数和玩家剩余生命，只重置玩家位置、地图、敌人和炮弹。
  nextLevelTimer = setTimeout(() => {
    const livesToKeep = player.lives;
    currentLevelIndex += 1;
    loadLevel(currentLevelIndex, livesToKeep);
    levelChanging = false;
    nextLevelTimer = null;
    updateHud();
    draw();
    hideMessage();
    gameRunning = true;
    lastTime = performance.now();
    animationId = requestAnimationFrame(gameLoop);
  }, 2000);
}

function bulletHitsMap(bullet) {
  const left = Math.floor(bullet.x / TILE);
  const right = Math.floor((bullet.x + bullet.w - 1) / TILE);
  const top = Math.floor(bullet.y / TILE);
  const bottom = Math.floor((bullet.y + bullet.h - 1) / TILE);

  // 碰撞检测逻辑：
  // 炮弹可能同时碰到多个格子，所以检查炮弹矩形覆盖到的所有地图格。
  // 砖墙会被打掉，钢墙不会被打掉，基地被击中会直接游戏结束。
  for (let row = top; row <= bottom; row += 1) {
    for (let col = left; col <= right; col += 1) {
      if (!isInsideMap(col, row)) continue;

      const tile = map[row][col];

      if (tile === "B") {
        map[row][col] = ".";
        return true;
      }

      if (tile === "S") {
        return true;
      }

      if (tile === "H") {
        map[row][col] = ".";
        endGame("游戏结束", "玩家基地被击毁");
        return true;
      }
    }
  }

  return false;
}

function hurtPlayer() {
  player.lives -= 1;
  player.invincible = 1.5;

  if (player.lives <= 0) {
    player.alive = false;
    endGame("游戏结束", "你的生命已经归零");
    return;
  }

  player.x = TILE * 9 + 2;
  player.y = TILE * 17 + 2;
  player.dir = "up";
}

function endGame(title, text) {
  if (nextLevelTimer) {
    clearTimeout(nextLevelTimer);
    nextLevelTimer = null;
  }

  gameOver = true;
  gameRunning = false;
  levelChanging = false;
  animationId = null;
  updateHud();
  draw();
  showMessage(title, text);
}

function hitsBlockedTile(rect) {
  const left = Math.floor(rect.x / TILE);
  const right = Math.floor((rect.x + rect.w - 1) / TILE);
  const top = Math.floor(rect.y / TILE);
  const bottom = Math.floor((rect.y + rect.h - 1) / TILE);

  for (let row = top; row <= bottom; row += 1) {
    for (let col = left; col <= right; col += 1) {
      if (!isInsideMap(col, row)) return true;

      const tile = map[row][col];
      if (tile === "B" || tile === "S" || tile === "W" || tile === "H") {
        return true;
      }
    }
  }

  return false;
}

function rectsOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

function isInsideMap(col, row) {
  return col >= 0 && col < COLS && row >= 0 && row < ROWS;
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGround();
  drawMap(false);

  if (player.alive) {
    drawTank(player, true);
  }

  enemies.forEach(enemy => {
    if (enemy.alive) drawTank(enemy, false);
  });

  bullets.forEach(drawBullet);
  drawMap(true);
}

function drawGround() {
  ctx.fillStyle = "#222222";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= canvas.width; x += TILE) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= canvas.height; y += TILE) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }
}

function drawMap(onlyGrass) {
  for (let row = 0; row < ROWS; row += 1) {
    for (let col = 0; col < COLS; col += 1) {
      const tile = map[row][col];
      const x = col * TILE;
      const y = row * TILE;

      if (onlyGrass) {
        if (tile === "G") drawGrass(x, y);
      } else if (tile === "B") {
        drawBrick(x, y);
      } else if (tile === "S") {
        drawSteel(x, y);
      } else if (tile === "W") {
        drawWater(x, y);
      } else if (tile === "H") {
        drawBase(x, y);
      }
    }
  }
}

function drawBrick(x, y) {
  ctx.fillStyle = "#9f452b";
  ctx.fillRect(x, y, TILE, TILE);
  ctx.fillStyle = "#c66a3f";
  ctx.fillRect(x + 2, y + 2, 13, 6);
  ctx.fillRect(x + 17, y + 2, 13, 6);
  ctx.fillRect(x + 2, y + 13, 28, 6);
  ctx.fillRect(x + 2, y + 24, 13, 6);
  ctx.fillRect(x + 17, y + 24, 13, 6);
  ctx.strokeStyle = "#5a2618";
  ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
}

function drawSteel(x, y) {
  ctx.fillStyle = "#8d969e";
  ctx.fillRect(x, y, TILE, TILE);
  ctx.fillStyle = "#c7d0d7";
  ctx.fillRect(x + 4, y + 4, 9, 9);
  ctx.fillRect(x + 19, y + 4, 9, 9);
  ctx.fillRect(x + 4, y + 19, 9, 9);
  ctx.fillRect(x + 19, y + 19, 9, 9);
  ctx.strokeStyle = "#4f555b";
  ctx.strokeRect(x + 1, y + 1, TILE - 2, TILE - 2);
}

function drawGrass(x, y) {
  ctx.fillStyle = "rgba(39, 135, 54, 0.78)";
  ctx.fillRect(x, y, TILE, TILE);
  ctx.strokeStyle = "rgba(139, 224, 98, 0.65)";
  ctx.lineWidth = 2;

  for (let i = 0; i < 6; i += 1) {
    const bladeX = x + 5 + i * 5;
    ctx.beginPath();
    ctx.moveTo(bladeX, y + 28);
    ctx.lineTo(bladeX + 5, y + 8 + (i % 2) * 7);
    ctx.stroke();
  }
}

function drawWater(x, y) {
  ctx.fillStyle = "#236bad";
  ctx.fillRect(x, y, TILE, TILE);
  ctx.strokeStyle = "#72c5ff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x + 3, y + 10);
  ctx.lineTo(x + 12, y + 7);
  ctx.lineTo(x + 21, y + 10);
  ctx.lineTo(x + 30, y + 7);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 3, y + 23);
  ctx.lineTo(x + 12, y + 20);
  ctx.lineTo(x + 21, y + 23);
  ctx.lineTo(x + 30, y + 20);
  ctx.stroke();
}

function drawBase(x, y) {
  ctx.fillStyle = "#d8bf62";
  ctx.fillRect(x + 3, y + 9, 26, 20);
  ctx.fillStyle = "#f5de76";
  ctx.beginPath();
  ctx.moveTo(x + 3, y + 12);
  ctx.lineTo(x + 16, y + 2);
  ctx.lineTo(x + 29, y + 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#6e4b22";
  ctx.fillRect(x + 12, y + 17, 8, 12);
}

function drawTank(tank, isPlayer) {
  const centerX = tank.x + tank.w / 2;
  const centerY = tank.y + tank.h / 2;

  if (isPlayer && player.invincible > 0 && Math.floor(performance.now() / 120) % 2 === 0) {
    ctx.globalAlpha = 0.45;
  }

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(directionToAngle(tank.dir));

  ctx.fillStyle = isPlayer ? "#9b7b22" : "#24658a";
  ctx.fillRect(-14, -13, 8, 26);
  ctx.fillRect(6, -13, 8, 26);

  ctx.fillStyle = tank.color;
  ctx.fillRect(-10, -11, 20, 22);

  ctx.fillStyle = isPlayer ? "#ffe078" : "#8ad4ff";
  ctx.fillRect(-5, -7, 10, 14);
  ctx.fillRect(-3, -24, 6, 18);

  ctx.fillStyle = "#111";
  ctx.fillRect(-11, -10, 4, 4);
  ctx.fillRect(7, -10, 4, 4);
  ctx.fillRect(-11, 6, 4, 4);
  ctx.fillRect(7, 6, 4, 4);

  ctx.restore();
  ctx.globalAlpha = 1;

  if (!isPlayer && tank.maxHp > 1) {
    drawEnemyHealth(tank);
  }
}

function drawEnemyHealth(tank) {
  const barWidth = tank.w;
  const barHeight = 4;
  const x = tank.x;
  const y = Math.max(2, tank.y - 7);

  ctx.fillStyle = "#111";
  ctx.fillRect(x, y, barWidth, barHeight);
  ctx.fillStyle = tank.hp === tank.maxHp ? "#ffdd57" : "#ff7a66";
  ctx.fillRect(x, y, barWidth * (tank.hp / tank.maxHp), barHeight);
}

function drawBullet(bullet) {
  ctx.fillStyle = bullet.owner === "player" ? "#fff2a8" : "#ff7a66";
  ctx.fillRect(bullet.x, bullet.y, bullet.w, bullet.h);
  ctx.strokeStyle = "#1a1a1a";
  ctx.strokeRect(bullet.x, bullet.y, bullet.w, bullet.h);
}

function directionToAngle(dir) {
  if (dir === "right") return Math.PI / 2;
  if (dir === "down") return Math.PI;
  if (dir === "left") return -Math.PI / 2;
  return 0;
}

function randomDirection() {
  const names = Object.keys(DIRS);
  return names[Math.floor(Math.random() * names.length)];
}

function randomRange(min, max) {
  return min + Math.random() * (max - min);
}

function updateHud() {
  levelText.textContent = currentLevelIndex + 1;
  scoreText.textContent = score;
  livesText.textContent = player ? player.lives : 3;
  enemyText.textContent = enemies.filter(enemy => enemy.alive).length;
}

function showMessage(title, text) {
  messageTitle.textContent = title;
  messageText.textContent = text;
  messageBox.classList.remove("hidden");
}

function hideMessage() {
  messageBox.classList.add("hidden");
}

window.addEventListener("keydown", event => {
  const control = getKeyboardControl(event);

  if (control) {
    setControlSource(control, `key:${event.code}`, true);
    event.preventDefault();
  }
});

window.addEventListener("keyup", event => {
  const control = getKeyboardControl(event);

  if (control) {
    setControlSource(control, `key:${event.code}`, false);
    event.preventDefault();
  }
});

function getKeyboardControl(event) {
  const key = event.key.toLowerCase();

  if (key === "w" || event.code === "ArrowUp") return "up";
  if (key === "s" || event.code === "ArrowDown") return "down";
  if (key === "a" || event.code === "ArrowLeft") return "left";
  if (key === "d" || event.code === "ArrowRight") return "right";
  if (event.code === "Space") return "fire";
  return null;
}

function isControlActive(control) {
  return playerControls[control].size > 0;
}

function setControlSource(control, source, active) {
  if (!playerControls[control]) return;

  if (active) {
    playerControls[control].add(source);
  } else {
    playerControls[control].delete(source);
  }

  updateTouchButtonState(control);
}

function clearPlayerControls() {
  Object.keys(playerControls).forEach(control => {
    playerControls[control].clear();
    updateTouchButtonState(control);
  });
}

function updateTouchButtonState(control) {
  touchControlButtons
    .filter(button => button.dataset.control === control)
    .forEach(button => button.classList.toggle("is-active", isControlActive(control)));
}

function pressTouchControl(control, source) {
  setControlSource(control, source, true);

  if (control === "fire" && gameRunning && player) {
    shoot(player, "player");
  }
}

function releaseTouchControl(control, source) {
  setControlSource(control, source, false);
}

function bindTouchControls() {
  touchControlButtons.forEach(button => {
    const control = button.dataset.control;
    const touchSource = `touch:${control}`;
    const mouseSource = `mouse:${control}`;

    button.addEventListener("touchstart", event => {
      event.preventDefault();
      pressTouchControl(control, touchSource);
    }, { passive: false });

    button.addEventListener("touchend", event => {
      event.preventDefault();
      releaseTouchControl(control, touchSource);
    }, { passive: false });

    button.addEventListener("touchcancel", event => {
      event.preventDefault();
      releaseTouchControl(control, touchSource);
    }, { passive: false });

    button.addEventListener("mousedown", event => {
      event.preventDefault();
      pressTouchControl(control, mouseSource);
    });

    button.addEventListener("mouseup", event => {
      event.preventDefault();
      releaseTouchControl(control, mouseSource);
    });

    button.addEventListener("mouseleave", () => {
      releaseTouchControl(control, mouseSource);
    });
  });

  window.addEventListener("mouseup", () => {
    ["up", "down", "left", "right", "fire"].forEach(control => {
      setControlSource(control, `mouse:${control}`, false);
    });
  });

  document.addEventListener("touchmove", event => {
    if (event.target instanceof Element && (event.target.closest("#touchControls") || event.target === canvas)) {
      event.preventDefault();
    }
  }, { passive: false });

  touchControls.addEventListener("contextmenu", event => {
    event.preventDefault();
  });
}

startButton.addEventListener("click", startGame);
restartButton.addEventListener("click", restartGame);

bindTouchControls();
resetGame();
