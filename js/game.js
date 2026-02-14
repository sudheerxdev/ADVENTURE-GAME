(() => {
  "use strict";

  class AdventureGame {
    constructor() {
      this.LOGICAL_WIDTH = 540;
      this.LOGICAL_HEIGHT = 960;
      this.WORLD_WIDTH = 540;

      this.canvas = document.getElementById("gameCanvas");
      this.ctx = this.canvas.getContext("2d", { alpha: false });
      this.stage = document.getElementById("stage");

      this.scoreEl = document.getElementById("scoreValue");
      this.highScoreEl = document.getElementById("highScoreValue");
      this.finalScoreEl = document.getElementById("finalScoreValue");
      this.bestScoreEl = document.getElementById("bestScoreValue");
      this.loadingText = document.getElementById("loadingText");

      this.loadingScreen = document.getElementById("loadingScreen");
      this.startScreen = document.getElementById("startScreen");
      this.pauseScreen = document.getElementById("pauseScreen");
      this.gameOverScreen = document.getElementById("gameOverScreen");

      this.startBtn = document.getElementById("startBtn");
      this.restartBtn = document.getElementById("restartBtn");
      this.resumeBtn = document.getElementById("resumeBtn");
      this.pauseBtn = document.getElementById("pauseBtn");
      this.muteBtn = document.getElementById("muteBtn");
      this.fullscreenBtn = document.getElementById("fullscreenBtn");
      this.installBtn = document.getElementById("installBtn");

      this.leftBtn = document.getElementById("leftBtn");
      this.rightBtn = document.getElementById("rightBtn");
      this.jumpBtn = document.getElementById("jumpBtn");

      this.ctx.imageSmoothingEnabled = false;

      this.images = {
        textures: this.createImage("textures.png"),
        sky: this.createImage("background.png"),
        trees: this.createImage("trees.png")
      };

      this.audio = {
        jump: new Audio("sounds/jump.wav"),
        music: new Audio("sounds/music.mp3")
      };
      this.audio.jump.preload = "auto";
      this.audio.music.preload = "auto";
      this.audio.music.loop = true;
      this.audio.music.volume = 0.35;
      this.audio.jump.volume = 0.45;

      this.audioContext = null;
      this.audioUnlocked = false;
      this.isMuted = false;

      this.state = "loading";
      this.lastTime = 0;
      this.accumulated = 0;
      this.step = 1 / 120;

      this.input = {
        left: false,
        right: false,
        jumpQueued: false
      };

      this.touch = {
        startX: 0,
        startY: 0,
        startTime: 0
      };

      this.gravity = 1900;
      this.maxFallSpeed = 1150;

      this.camera = {
        y: 0,
        targetY: 0
      };

      this.clouds = [];
      this.particles = [];
      this.platforms = [];
      this.worldTop = 0;

      this.score = 0;
      this.highScore = Number(localStorage.getItem("adventureGameHighScore") || 0);
      this.startY = 840;
      this.deferredInstallPrompt = null;

      this.difficulty = {
        initialSpacingMin: 84,
        initialSpacingMax: 110,
        streamSpacingMin: 78,
        streamSpacingMax: 106,
        movingStart: 0.25,
        breakStart: 0.5,
        movingChanceBase: 0.14,
        movingChanceMax: 0.4,
        breakChanceBase: 0.05,
        breakChanceMax: 0.22,
        minPlatformWidth: 62,
        maxPlatformWidth: 136
      };

      this.player = {
        w: 42,
        h: 52,
        x: this.LOGICAL_WIDTH / 2 - 21,
        y: this.startY,
        vx: 0,
        vy: 0,
        speed: 260,
        acceleration: 1600,
        friction: 1800,
        jumpPower: 760,
        direction: "right",
        onGround: false,
        animationTick: 0,
        coyoteTimer: 0
      };

      this.highScoreEl.textContent = String(this.highScore);

      this.attachEvents();
      this.setupPWA();
      this.resizeStage();
      this.setActiveScreen(this.loadingScreen, true);
      this.preloadAssets().then(() => {
        this.loadingText.textContent = "Tap start to begin";
        this.changeState("ready");
        this.setActiveScreen(this.loadingScreen, false);
        this.setActiveScreen(this.startScreen, true);
      });

      requestAnimationFrame(this.loop.bind(this));
    }

    createImage(src) {
      const img = new Image();
      img.src = src;
      return img;
    }

    preloadAssets() {
      const imagePromises = Object.values(this.images).map((img) =>
        new Promise((resolve) => {
          if (img.complete) {
            resolve();
            return;
          }
          img.onload = () => resolve();
          img.onerror = () => resolve();
        })
      );

      const audioPromises = Object.values(this.audio).map((audioEl) =>
        new Promise((resolve) => {
          const finish = () => {
            audioEl.removeEventListener("canplaythrough", finish);
            audioEl.removeEventListener("error", finish);
            resolve();
          };
          audioEl.addEventListener("canplaythrough", finish, { once: true });
          audioEl.addEventListener("error", finish, { once: true });
          audioEl.load();
        })
      );

      return Promise.all([...imagePromises, ...audioPromises]);
    }

    attachEvents() {
      window.addEventListener("resize", () => this.resizeStage());
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && this.state === "running") {
          this.pauseGame();
        }
      });

      window.addEventListener("keydown", (e) => {
        const key = e.key.toLowerCase();
        if (["arrowleft", "arrowright", "arrowup", " ", "a", "d", "w", "p", "m"].includes(key)) {
          e.preventDefault();
        }
        if (key === "a" || key === "arrowleft") this.input.left = true;
        if (key === "d" || key === "arrowright") this.input.right = true;
        if (key === "w" || key === "arrowup" || key === " ") this.input.jumpQueued = true;
        if (key === "p") {
          if (this.state === "running") this.pauseGame();
          else if (this.state === "paused") this.resumeGame();
        }
        if (key === "m") this.toggleMute();
      });

      window.addEventListener("keyup", (e) => {
        const key = e.key.toLowerCase();
        if (key === "a" || key === "arrowleft") this.input.left = false;
        if (key === "d" || key === "arrowright") this.input.right = false;
      });

      this.startBtn.addEventListener("click", () => this.startGame());
      this.restartBtn.addEventListener("click", () => this.restartGame());
      this.resumeBtn.addEventListener("click", () => this.resumeGame());
      this.pauseBtn.addEventListener("click", () => {
        if (this.state === "running") this.pauseGame();
        else if (this.state === "paused") this.resumeGame();
      });
      this.muteBtn.addEventListener("click", () => this.toggleMute());
      this.fullscreenBtn.addEventListener("click", () => this.toggleFullscreen());
      this.installBtn.addEventListener("click", () => this.promptInstall());

      this.bindHoldButton(this.leftBtn, () => {
        this.input.left = true;
      }, () => {
        this.input.left = false;
      });
      this.bindHoldButton(this.rightBtn, () => {
        this.input.right = true;
      }, () => {
        this.input.right = false;
      });
      this.bindTapButton(this.jumpBtn, () => {
        this.input.jumpQueued = true;
      });

      this.stage.addEventListener("touchstart", (e) => this.onTouchStart(e), { passive: true });
      this.stage.addEventListener("touchend", (e) => this.onTouchEnd(e), { passive: true });
    }

    setupPWA() {
      window.addEventListener("beforeinstallprompt", (event) => {
        event.preventDefault();
        this.deferredInstallPrompt = event;
        this.installBtn.classList.remove("hud__btn--hidden");
      });

      window.addEventListener("appinstalled", () => {
        this.deferredInstallPrompt = null;
        this.installBtn.classList.add("hud__btn--hidden");
      });

      if ("serviceWorker" in navigator && window.location.protocol.startsWith("http")) {
        navigator.serviceWorker.register("./sw.js").catch(() => {});
      }
    }

    async promptInstall() {
      if (!this.deferredInstallPrompt) return;
      const prompt = this.deferredInstallPrompt;
      this.deferredInstallPrompt = null;
      try {
        await prompt.prompt();
        await prompt.userChoice;
      } catch (e) {
      }
      this.installBtn.classList.add("hud__btn--hidden");
    }

    bindHoldButton(button, onDown, onUp) {
      button.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        onDown();
      });
      button.addEventListener("pointerup", onUp);
      button.addEventListener("pointercancel", onUp);
      button.addEventListener("pointerleave", onUp);
      button.addEventListener("touchstart", (e) => {
        e.preventDefault();
        onDown();
      }, { passive: false });
      button.addEventListener("touchend", onUp);
    }

    bindTapButton(button, onTap) {
      button.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        onTap();
      });
      button.addEventListener("touchstart", (e) => {
        e.preventDefault();
        onTap();
      }, { passive: false });
    }

    onTouchStart(event) {
      if (!event.changedTouches || !event.changedTouches.length) return;
      const t = event.changedTouches[0];
      this.touch.startX = t.clientX;
      this.touch.startY = t.clientY;
      this.touch.startTime = performance.now();
    }

    onTouchEnd(event) {
      if (!event.changedTouches || !event.changedTouches.length) return;
      const t = event.changedTouches[0];
      const dx = t.clientX - this.touch.startX;
      const dy = t.clientY - this.touch.startY;
      const dt = performance.now() - this.touch.startTime;

      if (dt > 450) return;
      if (Math.abs(dx) < 30 && Math.abs(dy) < 30) return;

      if (Math.abs(dy) > Math.abs(dx) && dy < -24) {
        this.input.jumpQueued = true;
      } else if (dx > 28) {
        this.input.right = true;
        setTimeout(() => {
          this.input.right = false;
        }, 140);
      } else if (dx < -28) {
        this.input.left = true;
        setTimeout(() => {
          this.input.left = false;
        }, 140);
      }
    }

    resizeStage() {
      const viewportW = window.innerWidth;
      const viewportH = window.innerHeight;
      const hudReserve = viewportW < 760 ? 150 : 120;
      const availableW = Math.max(220, viewportW - 24);
      const availableH = Math.max(280, viewportH - hudReserve);
      const scale = Math.min(availableW / this.LOGICAL_WIDTH, availableH / this.LOGICAL_HEIGHT);
      const stageW = Math.floor(this.LOGICAL_WIDTH * scale);
      const stageH = Math.floor(this.LOGICAL_HEIGHT * scale);

      this.stage.style.width = `${stageW}px`;
      this.stage.style.height = `${stageH}px`;

      const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 2));
      this.canvas.width = Math.floor(this.LOGICAL_WIDTH * dpr);
      this.canvas.height = Math.floor(this.LOGICAL_HEIGHT * dpr);
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.ctx.imageSmoothingEnabled = false;
    }

    setActiveScreen(screenEl, isActive) {
      if (!screenEl) return;
      screenEl.classList.toggle("screen--active", Boolean(isActive));
    }

    changeState(nextState) {
      this.state = nextState;
      this.pauseBtn.textContent = nextState === "paused" ? "Resume" : "Pause";

      this.setActiveScreen(this.startScreen, nextState === "ready");
      this.setActiveScreen(this.pauseScreen, nextState === "paused");
      this.setActiveScreen(this.gameOverScreen, nextState === "gameover");
    }

    async unlockAudio() {
      if (this.audioUnlocked) return;
      if (!this.audioContext) {
        this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      }
      try {
        await this.audioContext.resume();
        this.audio.music.currentTime = 0;
        const p = this.audio.music.play();
        if (p) await p;
        this.audio.music.pause();
        this.audio.music.currentTime = 0;
      } catch (e) {
      }
      this.audioUnlocked = true;
    }

    async playMusic() {
      if (this.isMuted) return;
      await this.unlockAudio();
      try {
        this.audio.music.play();
      } catch (e) {
      }
    }

    playJumpSound() {
      if (this.isMuted) return;
      try {
        this.audio.jump.currentTime = 0;
        this.audio.jump.play();
      } catch (e) {
      }
    }

    playGameOverSound() {
      if (this.isMuted) return;
      if (!this.audioContext) return;

      const now = this.audioContext.currentTime;
      const osc = this.audioContext.createOscillator();
      const gain = this.audioContext.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.35);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.12, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      osc.connect(gain);
      gain.connect(this.audioContext.destination);
      osc.start(now);
      osc.stop(now + 0.4);
    }

    toggleMute() {
      this.isMuted = !this.isMuted;
      this.audio.music.muted = this.isMuted;
      this.audio.jump.muted = this.isMuted;
      this.muteBtn.textContent = this.isMuted ? "Unmute" : "Mute";
    }

    async toggleFullscreen() {
      if (!document.fullscreenElement) {
        try {
          await this.stage.requestFullscreen();
        } catch (e) {
        }
      } else {
        try {
          await document.exitFullscreen();
        } catch (e) {
        }
      }
    }

    async startGame() {
      await this.playMusic();
      this.resetWorld();
      this.changeState("running");
    }

    async restartGame() {
      await this.playMusic();
      this.resetWorld();
      this.changeState("running");
    }

    pauseGame() {
      if (this.state !== "running") return;
      this.changeState("paused");
      this.audio.music.pause();
    }

    async resumeGame() {
      if (this.state !== "paused") return;
      await this.playMusic();
      this.changeState("running");
    }

    resetWorld() {
      this.platforms = [];
      this.clouds = [];
      this.particles = [];

      this.player.x = this.LOGICAL_WIDTH / 2 - this.player.w / 2;
      this.player.y = this.startY;
      this.player.vx = 0;
      this.player.vy = 0;
      this.player.onGround = false;
      this.player.coyoteTimer = 0;
      this.player.direction = "right";
      this.player.animationTick = 0;

      this.camera.y = this.startY - this.LOGICAL_HEIGHT * 0.55;
      this.camera.targetY = this.camera.y;

      this.worldTop = this.startY;
      this.score = 0;
      this.updateScore(0);

      this.generateInitialPlatforms();
      this.generateClouds();
    }

    generateInitialPlatforms() {
      const baseY = this.startY + 46;
      this.platforms.push(this.createPlatform(this.WORLD_WIDTH / 2 - 80, baseY, 160, "static", 0));

      let y = baseY - 110;
      while (y > -2400) {
        const difficulty = Math.min(1, Math.max(0, (this.startY - y) / 4200));
        const width = this.difficulty.maxPlatformWidth - Math.floor(difficulty * 38);
        const x = 34 + Math.random() * (this.WORLD_WIDTH - width - 68);

        const type = this.pickPlatformType(difficulty);

        this.platforms.push(this.createPlatform(x, y, width, type, difficulty));
        y -= this.difficulty.initialSpacingMin + Math.random() * (this.difficulty.initialSpacingMax - this.difficulty.initialSpacingMin);
      }
      this.worldTop = y;
    }

    createPlatform(x, y, w, type, difficulty) {
      return {
        x,
        y,
        w,
        h: 14,
        type,
        baseX: x,
        t: Math.random() * Math.PI * 2,
        speed: 38 + difficulty * 42,
        amplitude: 32 + difficulty * 36,
        broken: false,
        breakTimer: 0,
        alpha: 1
      };
    }

    generateMorePlatformsIfNeeded() {
      const topThreshold = this.camera.y - 550;
      while (this.worldTop > topThreshold) {
        const y = this.worldTop - (
          this.difficulty.streamSpacingMin + Math.random() * (this.difficulty.streamSpacingMax - this.difficulty.streamSpacingMin)
        );
        const climb = this.startY - y;
        const difficulty = Math.min(1, climb / 7000);
        const width = Math.max(
          this.difficulty.minPlatformWidth,
          this.difficulty.maxPlatformWidth - Math.floor(difficulty * 64)
        );
        const x = 26 + Math.random() * (this.WORLD_WIDTH - width - 52);

        const type = this.pickPlatformType(difficulty);

        this.platforms.push(this.createPlatform(x, y, width, type, difficulty));
        this.worldTop = y;
      }

      const cleanupY = this.camera.y + this.LOGICAL_HEIGHT + 180;
      this.platforms = this.platforms.filter((p) => p.y < cleanupY && p.alpha > 0);
    }

    pickPlatformType(difficulty) {
      const roll = Math.random();
      if (difficulty >= this.difficulty.breakStart) {
        const breakChance = this.difficulty.breakChanceBase + difficulty * (this.difficulty.breakChanceMax - this.difficulty.breakChanceBase);
        if (roll < breakChance) return "break";
      }
      if (difficulty >= this.difficulty.movingStart) {
        const movingChance = this.difficulty.movingChanceBase + difficulty * (this.difficulty.movingChanceMax - this.difficulty.movingChanceBase);
        if (roll < movingChance) return "moving";
      }
      return "static";
    }

    generateClouds() {
      this.clouds.length = 0;
      for (let i = 0; i < 8; i += 1) {
        this.clouds.push({
          x: Math.random() * this.LOGICAL_WIDTH,
          y: -Math.random() * 2200,
          speed: 7 + Math.random() * 16,
          size: 46 + Math.random() * 50,
          drift: (Math.random() - 0.5) * 10
        });
      }
    }

    update(dt) {
      this.updatePlatforms(dt);
      this.updatePlayer(dt);
      this.updateCamera(dt);
      this.updateParticles(dt);
      this.generateMorePlatformsIfNeeded();
      this.updateScoreFromHeight();
      this.checkGameOver();
    }

    updatePlatforms(dt) {
      for (let i = 0; i < this.platforms.length; i += 1) {
        const platform = this.platforms[i];
        if (platform.type === "moving" && !platform.broken) {
          platform.t += dt;
          platform.x = platform.baseX + Math.sin(platform.t * 1.6) * platform.amplitude;
          platform.x = Math.max(10, Math.min(this.WORLD_WIDTH - platform.w - 10, platform.x));
        }
        if (platform.broken) {
          platform.breakTimer -= dt;
          platform.alpha = Math.max(0, platform.breakTimer / 0.45);
        }
      }
    }

    updatePlayer(dt) {
      const player = this.player;
      const left = this.input.left;
      const right = this.input.right;

      let targetVx = 0;
      if (left && !right) {
        targetVx = -player.speed;
        player.direction = "left";
      }
      if (right && !left) {
        targetVx = player.speed;
        player.direction = "right";
      }

      if (targetVx !== 0) {
        player.vx = this.moveToward(player.vx, targetVx, player.acceleration * dt);
      } else {
        player.vx = this.moveToward(player.vx, 0, player.friction * dt);
      }

      if (player.onGround) {
        player.coyoteTimer = 0.09;
      } else {
        player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
      }

      if (this.input.jumpQueued) {
        this.input.jumpQueued = false;
        if (player.onGround || player.coyoteTimer > 0) {
          player.vy = -player.jumpPower;
          player.onGround = false;
          player.coyoteTimer = 0;
          this.spawnJumpParticles();
          this.playJumpSound();
        }
      }

      player.vy = Math.min(this.maxFallSpeed, player.vy + this.gravity * dt);

      const prevX = player.x;
      const prevY = player.y;
      player.x += player.vx * dt;
      player.y += player.vy * dt;

      if (player.x < -player.w * 0.6) player.x = this.WORLD_WIDTH - player.w * 0.4;
      if (player.x > this.WORLD_WIDTH - player.w * 0.4) player.x = -player.w * 0.6;

      player.onGround = false;
      if (player.vy >= 0) {
        const prevBottom = prevY + player.h;
        const currBottom = player.y + player.h;

        for (let i = 0; i < this.platforms.length; i += 1) {
          const p = this.platforms[i];
          if (p.alpha <= 0 || p.broken) continue;

          const overlapX = player.x + player.w - 8 > p.x && player.x + 8 < p.x + p.w;
          const crossingY = prevBottom <= p.y + 4 && currBottom >= p.y;

          if (overlapX && crossingY) {
            player.y = p.y - player.h;
            player.vy = 0;
            player.onGround = true;
            if (p.type === "break") {
              p.broken = true;
              p.breakTimer = 0.45;
            }
            break;
          }
        }
      }

      const dx = player.x - prevX;
      player.animationTick += Math.abs(dx) * 0.06 + dt * 10;
    }

    updateCamera(dt) {
      const followOffset = this.LOGICAL_HEIGHT * 0.35;
      this.camera.targetY = this.player.y - followOffset;
      const easing = 1 - Math.exp(-6 * dt);
      this.camera.y += (this.camera.targetY - this.camera.y) * easing;
    }

    updateParticles(dt) {
      for (let i = 0; i < this.particles.length; i += 1) {
        const p = this.particles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 1200 * dt;
        p.life -= dt;
      }
      this.particles = this.particles.filter((p) => p.life > 0);
    }

    spawnJumpParticles() {
      const originX = this.player.x + this.player.w / 2;
      const originY = this.player.y + this.player.h;
      for (let i = 0; i < 10; i += 1) {
        this.particles.push({
          x: originX + (Math.random() - 0.5) * 26,
          y: originY,
          vx: (Math.random() - 0.5) * 160,
          vy: -40 - Math.random() * 120,
          life: 0.3 + Math.random() * 0.25,
          size: 2 + Math.random() * 3
        });
      }
    }

    updateScoreFromHeight() {
      const climbed = Math.max(0, this.startY - this.player.y);
      const nextScore = Math.floor(climbed / 10);
      if (nextScore !== this.score) {
        this.updateScore(nextScore);
      }
    }

    updateScore(value) {
      this.score = value;
      if (this.score > this.highScore) {
        this.highScore = this.score;
        localStorage.setItem("adventureGameHighScore", String(this.highScore));
      }
      this.scoreEl.textContent = String(this.score);
      this.highScoreEl.textContent = String(this.highScore);
    }

    checkGameOver() {
      const fallBoundary = this.camera.y + this.LOGICAL_HEIGHT + 140;
      if (this.player.y > fallBoundary) {
        this.endGame();
      }
    }

    endGame() {
      if (this.state === "gameover") return;
      this.changeState("gameover");
      this.audio.music.pause();
      this.playGameOverSound();

      if (navigator.vibrate) {
        navigator.vibrate([80, 40, 120]);
      }

      this.finalScoreEl.textContent = String(this.score);
      this.bestScoreEl.textContent = String(this.highScore);
    }

    moveToward(value, target, delta) {
      if (value < target) return Math.min(value + delta, target);
      if (value > target) return Math.max(value - delta, target);
      return value;
    }

    loop(timestamp) {
      if (!this.lastTime) this.lastTime = timestamp;
      const frameSeconds = Math.min(0.04, (timestamp - this.lastTime) / 1000);
      this.lastTime = timestamp;

      if (this.state === "running") {
        this.accumulated += frameSeconds;
        let guard = 0;
        while (this.accumulated >= this.step && guard < 5) {
          this.update(this.step);
          this.accumulated -= this.step;
          guard += 1;
        }
      }

      this.render();
      requestAnimationFrame(this.loop.bind(this));
    }

    render() {
      this.ctx.clearRect(0, 0, this.LOGICAL_WIDTH, this.LOGICAL_HEIGHT);
      this.drawBackground();
      this.drawPlatforms();
      this.drawParticles();
      this.drawPlayerShadow();
      this.drawPlayer();
    }

    drawBackground() {
      const cam = this.camera.y;
      const sky = this.images.sky;
      const trees = this.images.trees;

      if (sky && sky.complete && sky.naturalWidth > 0) {
        const parallaxY = -(cam * 0.08) % sky.height;
        for (let y = parallaxY - sky.height; y < this.LOGICAL_HEIGHT + sky.height; y += sky.height) {
          for (let x = 0; x < this.LOGICAL_WIDTH + sky.width; x += sky.width) {
            this.ctx.drawImage(sky, x, y, sky.width, sky.height);
          }
        }
      } else {
        this.ctx.fillStyle = "#70c5ff";
        this.ctx.fillRect(0, 0, this.LOGICAL_WIDTH, this.LOGICAL_HEIGHT);
      }

      this.drawClouds();

      if (trees && trees.complete && trees.naturalWidth > 0) {
        const layerY = this.LOGICAL_HEIGHT * 0.58 - cam * 0.2;
        for (let x = -120; x < this.LOGICAL_WIDTH + 240; x += 332) {
          this.ctx.drawImage(trees, x, layerY, 332, 180);
        }
      }
    }

    drawClouds() {
      const cam = this.camera.y;
      this.ctx.fillStyle = "rgba(255,255,255,0.7)";
      for (let i = 0; i < this.clouds.length; i += 1) {
        const cloud = this.clouds[i];
        const worldY = cloud.y + cam * 0.05;
        let screenY = worldY - cam;

        cloud.x += cloud.speed * (1 / 120);
        if (cloud.x > this.LOGICAL_WIDTH + cloud.size) cloud.x = -cloud.size;

        while (screenY > this.LOGICAL_HEIGHT + 120) screenY -= 2400;
        while (screenY < -120) screenY += 2400;

        this.drawCloudShape(cloud.x, screenY, cloud.size);
      }
    }

    drawCloudShape(x, y, size) {
      this.ctx.beginPath();
      this.ctx.arc(x, y, size * 0.25, 0, Math.PI * 2);
      this.ctx.arc(x + size * 0.26, y - size * 0.08, size * 0.32, 0, Math.PI * 2);
      this.ctx.arc(x + size * 0.58, y, size * 0.25, 0, Math.PI * 2);
      this.ctx.fill();
    }

    drawPlatforms() {
      for (let i = 0; i < this.platforms.length; i += 1) {
        const p = this.platforms[i];
        const y = p.y - this.camera.y;
        if (y > this.LOGICAL_HEIGHT + 40 || y < -60) continue;

        this.ctx.globalAlpha = p.alpha;
        this.drawPlatformSprite(p);
        this.ctx.globalAlpha = 1;
      }
    }

    drawPlatformSprite(platform) {
      const tex = this.images.textures;
      const x = Math.round(platform.x);
      const y = Math.round(platform.y - this.camera.y);

      const diff = Math.min(1, (this.startY - platform.y) / 6000);
      const row = diff > 0.75 ? 4 : diff > 0.45 ? 1 : 0;
      const tile = 24;
      const scale = 1.3;
      const tileW = Math.round(tile * scale);
      const tileH = Math.round(tile * scale);

      const segments = Math.max(2, Math.round(platform.w / tileW));
      if (tex && tex.complete && tex.naturalWidth > 0) {
        for (let i = 0; i < segments; i += 1) {
          let col = 1;
          if (i === 0) col = 0;
          else if (i === segments - 1) col = 2;
          this.ctx.drawImage(tex, col * tile, row * tile, tile, tile, x + i * tileW, y, tileW, tileH);
        }
      } else {
        this.ctx.fillStyle = platform.type === "moving" ? "#8fd8ff" : "#7bc266";
        if (platform.type === "break") this.ctx.fillStyle = "#f3a466";
        this.ctx.fillRect(x, y, platform.w, platform.h);
      }

      if (platform.type === "moving") {
        this.ctx.fillStyle = "rgba(255,255,255,0.18)";
        this.ctx.fillRect(x + 8, y + 3, Math.max(16, platform.w - 16), 4);
      }
      if (platform.type === "break") {
        this.ctx.strokeStyle = "rgba(120,40,20,0.45)";
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.moveTo(x + 8, y + 6);
        this.ctx.lineTo(x + platform.w - 12, y + 10);
        this.ctx.stroke();
      }
    }

    drawParticles() {
      for (let i = 0; i < this.particles.length; i += 1) {
        const p = this.particles[i];
        const y = p.y - this.camera.y;
        this.ctx.globalAlpha = Math.max(0, p.life / 0.5);
        this.ctx.fillStyle = "#ffffff";
        this.ctx.fillRect(p.x, y, p.size, p.size);
      }
      this.ctx.globalAlpha = 1;
    }

    drawPlayerShadow() {
      const x = this.player.x + this.player.w / 2;
      const y = this.player.y + this.player.h - this.camera.y + 6;
      const squash = this.player.onGround ? 1 : 0.6;

      this.ctx.fillStyle = "rgba(0,0,0,0.28)";
      this.ctx.beginPath();
      this.ctx.ellipse(x, y, 18 * squash, 8 * squash, 0, 0, Math.PI * 2);
      this.ctx.fill();
    }

    drawPlayer() {
      const tex = this.images.textures;
      const player = this.player;
      const x = Math.round(player.x);
      const y = Math.round(player.y - this.camera.y);

      let frameIndex = 0;
      const runSpeed = Math.abs(player.vx) > 20;
      const onAir = !player.onGround;
      if (onAir) frameIndex = player.direction === "left" ? 6 : 7;
      else if (runSpeed) {
        const seq = player.direction === "left" ? [4, 5, 4, 6] : [9, 8, 9, 7];
        frameIndex = seq[Math.floor(player.animationTick / 6) % seq.length];
      } else {
        frameIndex = player.direction === "left" ? 4 : 9;
      }

      if (tex && tex.complete && tex.naturalWidth > 0) {
        const tile = 24;
        this.ctx.drawImage(
          tex,
          frameIndex * tile,
          0,
          tile,
          tile,
          x - 3,
          y - 1,
          player.w + 6,
          player.h
        );
      } else {
        this.ctx.fillStyle = "#20253e";
        this.ctx.fillRect(x, y, player.w, player.h);
      }
    }
  }

  window.game = new AdventureGame();
})();
