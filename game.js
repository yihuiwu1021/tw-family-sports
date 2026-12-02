(() => {
  const canvas = document.getElementById('pickleball-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  // 讓內部畫布解析度固定為 760x460，清楚又流暢
  canvas.width = 760;
  canvas.height = 460;
  const W = canvas.width;
  const H = canvas.height;

  const scoreEl = document.getElementById('game-score');
  const comboEl = document.getElementById('game-combo');
  const timeEl = document.getElementById('game-time');
  const bestEl = document.getElementById('game-best');
  const muteBtn = document.getElementById('game-mute');

  const startOverlay = document.getElementById('game-start-overlay');
  const endOverlay = document.getElementById('game-end-overlay');
  const startBtn = document.getElementById('game-start-btn');
  const retryBtn = document.getElementById('game-retry-btn');

  const finalScoreEl = document.getElementById('game-final-score');
  const rankEmojiEl = document.getElementById('game-rank-emoji');
  const rankTitleEl = document.getElementById('game-rank-title');
  const rankDescEl = document.getElementById('game-rank-desc');
  const shareBtn = document.getElementById('game-share-btn');
  const shareFeedback = document.getElementById('game-share-feedback');
  const floatingFab = document.getElementById('floating-game-fab');
  const minigameSection = document.getElementById('minigame');

  // 滑到小遊戲區塊時自動隱藏右下角浮動按鈕，避免遮擋
  if (floatingFab && minigameSection && 'IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          floatingFab.classList.toggle('is-hidden', entry.isIntersecting);
        });
      },
      { threshold: 0.25 }
    );
    observer.observe(minigameSection);
  }

  // 一鍵複製戰績揪朋友 PK
  shareBtn?.addEventListener('click', async () => {
    const rankText = rankTitleEl?.textContent || '聖誕匹克球高手';
    const pageUrl = window.location.href.split('#')[0];
    const msg = `🟡🎄 我在台灣親子運動俱樂部【聖誕盃匹克球大挑戰】拿到 ${score} 分（${rankText}）！你也來 30 秒挑戰看看，12/25 一起來國立體大風雨球場玩 👉 ${pageUrl}`;
    try {
      await navigator.clipboard.writeText(msg);
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = msg;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    if (shareFeedback) {
      shareFeedback.hidden = false;
      setTimeout(() => {
        shareFeedback.hidden = true;
      }, 3500);
    }
  });

  // 載入 TPA LOGO 壓在球場正中央
  const tpaLogo = new Image();
  let tpaLoaded = false;
  tpaLogo.onload = () => {
    tpaLoaded = true;
    if (!running) drawIdlePreview();
  };
  tpaLogo.src = 'assets/logo-tpa.jpg';

  const BEST_KEY = 'tw_family_sports_pb_best';
  let bestScore = Number(localStorage.getItem(BEST_KEY) || 0);
  if (bestEl) bestEl.textContent = String(bestScore);

  // 簡易 Web Audio 音效合成
  let muted = false;
  let audioCtx = null;
  const playTone = (freq, duration = 0.09, type = 'triangle', gainVal = 0.14) => {
    if (muted) return;
    try {
      if (!audioCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audioCtx = new AC();
      }
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_) {}
  };

  muteBtn?.addEventListener('click', () => {
    muted = !muted;
    muteBtn.textContent = muted ? '🔇' : '🔊';
  });

  // 飄落雪花（聖誕氛圍）
  const snowflakes = Array.from({ length: 34 }, () => ({
    x: Math.random() * W,
    y: Math.random() * H,
    r: 1.5 + Math.random() * 2.8,
    vy: 22 + Math.random() * 34,
    drift: (Math.random() - 0.5) * 20,
    phase: Math.random() * Math.PI * 2,
  }));

  // 遊戲狀態
  let running = false;
  let score = 0;
  let combo = 0;
  let timeLeft = 30;
  let lastFrame = 0;
  let elapsed = 0;
  let spawnTimer = 0;
  let wideTimer = 0;
  let rafId = null;

  const paddle = {
    x: W / 2,
    y: H - 64,
    baseW: 118,
    w: 118,
    h: 40,
    targetX: W / 2,
  };

  let items = [];
  let particles = [];
  let popups = [];
  const keys = { left: false, right: false };

  const spawnItem = () => {
    const roll = Math.random();
    let type = 'normal';
    if (roll > 0.87) type = 'gift';
    else if (roll > 0.70) type = 'gold';

    const radius = type === 'gift' ? 23 : type === 'gold' ? 25 : 23;
    const speedBase = 165 + (30 - timeLeft) * 4.2;
    items.push({
      type,
      x: radius + 30 + Math.random() * (W - (radius + 30) * 2),
      y: -radius,
      vx: (Math.random() - 0.5) * 115,
      vy: speedBase + Math.random() * 80,
      r: radius,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 5,
    });
  };

  const addBurst = (x, y, color, count = 14) => {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 75 + Math.random() * 145;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        r: 3 + Math.random() * 4,
        color,
      });
    }
  };

  const addPopup = (x, y, text, color) => {
    popups.push({ x, y, text, color, life: 0.85, maxLife: 0.85 });
  };

  const drawSmallTree = (tx, ty, scale = 1) => {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(scale, scale);
    // 樹幹
    ctx.fillStyle = '#6d4c41';
    ctx.fillRect(-4, 10, 8, 10);
    // 三層聖誕樹
    ctx.fillStyle = '#0f6b3d';
    [
      [0, -24, 16, -6],
      [0, -14, 20, 4],
      [0, -4, 24, 12],
    ].forEach(([cx, topY, halfW, botY]) => {
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx - halfW, botY);
      ctx.lineTo(cx + halfW, botY);
      ctx.closePath();
      ctx.fill();
    });
    // 樹頂金星
    ctx.fillStyle = '#ffd700';
    ctx.beginPath();
    ctx.arc(0, -26, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // 裝飾彩球
    ctx.fillStyle = '#ff4757';
    ctx.beginPath();
    ctx.arc(-6, -4, 2.5, 0, Math.PI * 2);
    ctx.arc(8, 5, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath();
    ctx.arc(5, -8, 2.5, 0, Math.PI * 2);
    ctx.arc(-9, 6, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const drawCourt = (timeSec = 0) => {
    // 聖誕節慶深翠綠球場底色
    const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
    bgGrad.addColorStop(0, '#167a4d');
    bgGrad.addColorStop(1, '#105c3a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // 匹克球非截擊區（Kitchen）冰雪藍區塊
    ctx.fillStyle = 'rgba(30, 167, 253, 0.34)';
    ctx.fillRect(36, 36, W - 72, 122);

    // 球場白線
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeRect(36, 36, W - 72, H - 64);

    // 中線與廚房線
    ctx.beginPath();
    ctx.moveTo(36, 158);
    ctx.lineTo(W - 36, 158);
    ctx.moveTo(W / 2, 158);
    ctx.lineTo(W / 2, H - 28);
    ctx.stroke();

    // 壓上 TPA 中央球場浮水印 LOGO（screen 混合模式自動去黑底，只留俐落白色盾牌）
    if (tpaLoaded) {
      ctx.save();
      const logoSize = 176;
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.28;
      ctx.drawImage(tpaLogo, W / 2 - logoSize / 2, 184, logoSize, logoSize);
      ctx.restore();
    }

    // 拐杖糖紅白球網柱＋虛線球網
    ctx.save();
    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(255, 250, 230, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(28, 92);
    ctx.lineTo(W - 28, 92);
    ctx.stroke();
    ctx.restore();

    // 左右球網柱
    [26, W - 26].forEach((px) => {
      ctx.fillStyle = '#e74c3c';
      ctx.beginPath();
      ctx.arc(px, 92, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.stroke();
    });

    // 上方聖誕閃爍燈串
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 14);
    for (let x = 0; x <= W; x += 40) {
      ctx.quadraticCurveTo(x + 20, 26, x + 40, 14);
    }
    ctx.stroke();

    const bulbColors = ['#ff4757', '#ffc93c', '#2ed573', '#70a1ff'];
    for (let i = 0; i < 19; i++) {
      const bx = 20 + i * 40;
      const by = 20;
      const twinkle = 0.6 + 0.4 * Math.sin(timeSec * 4 + i * 0.9);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = bulbColors[i % bulbColors.length];
      ctx.shadowColor = bulbColors[i % bulbColors.length];
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 角落小聖誕樹
    drawSmallTree(64, H - 52, 0.95);
    drawSmallTree(W - 64, H - 52, 0.95);

    // 飄落雪花
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    snowflakes.forEach((s) => {
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  };

  // 超明顯的洞洞匹克球（聖誕金球還會戴上小聖誕帽！）
  const drawPickleball = (x, y, r, rot, isGold) => {
    ctx.save();
    ctx.translate(x, y);

    // 落地柔和陰影光暈
    ctx.save();
    ctx.rotate(rot);
    if (isGold) {
      ctx.shadowColor = '#ffd700';
      ctx.shadowBlur = 20;
    } else {
      ctx.shadowColor = 'rgba(8, 41, 71, 0.35)';
      ctx.shadowBlur = 8;
    }

    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r);
    if (isGold) {
      grad.addColorStop(0, '#fff9c4');
      grad.addColorStop(0.55, '#ffd026');
      grad.addColorStop(1, '#ff6b2c');
    } else {
      grad.addColorStop(0, '#f7ff9e');
      grad.addColorStop(0.65, '#e2ff2e');
      grad.addColorStop(1, '#b8d900');
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
    ctx.lineWidth = 3;
    ctx.strokeStyle = isGold ? '#ffffff' : '#082947';
    ctx.stroke();

    // 7 個超明顯的匹克球孔洞
    ctx.fillStyle = isGold ? '#a84300' : '#28450a';
    const ring = r * 0.52;
    const holes = [[0, 0]];
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI * 2 * k) / 6;
      holes.push([Math.cos(a) * ring, Math.sin(a) * ring]);
    }
    holes.forEach(([hx, hy]) => {
      ctx.beginPath();
      ctx.arc(hx, hy, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();

    // 聖誕金球戴上可愛聖誕帽！
    if (isGold) {
      ctx.fillStyle = '#e74c3c';
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, -r * 0.65);
      ctx.quadraticCurveTo(0, -r * 1.65, r * 0.72, -r * 0.85);
      ctx.closePath();
      ctx.fill();
      // 白帽簷與小白球
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(-r * 0.76, -r * 0.82, r * 1.48, 7, 4);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r * 0.74, -r * 0.92, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  const drawGift = (x, y, r, rot) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(rot) * 0.22);
    const s = r * 1.75;
    ctx.fillStyle = '#e74c3c';
    ctx.beginPath();
    ctx.roundRect(-s / 2, -s / 2, s, s, 7);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#ffc93c';
    ctx.fillRect(-5, -s / 2, 10, s);
    ctx.fillRect(-s / 2, -5, s, 10);
    ctx.restore();
  };

  // 真實匹克球拍造型（圓角拍面＋邊框護條＋下方握把＋TPA 字樣）
  const drawPaddle = () => {
    const faceW = paddle.w;
    const faceH = paddle.h;
    const left = paddle.x - faceW / 2;
    const top = paddle.y - faceH / 2;

    ctx.save();
    // 握把（往下延伸）
    const gripW = 20;
    const gripH = 34;
    ctx.fillStyle = '#082947';
    ctx.beginPath();
    ctx.roundRect(paddle.x - gripW / 2, top + faceH - 4, gripW, gripH, 6);
    ctx.fill();
    // 握把纏帶紋路
    ctx.strokeStyle = 'rgba(255, 201, 60, 0.85)';
    ctx.lineWidth = 2;
    for (let gy = top + faceH + 4; gy < top + faceH + gripH - 6; gy += 7) {
      ctx.beginPath();
      ctx.moveTo(paddle.x - gripW / 2 + 2, gy);
      ctx.lineTo(paddle.x + gripW / 2 - 2, gy + 3);
      ctx.stroke();
    }

    // 拍面柔和陰影
    ctx.fillStyle = 'rgba(8, 41, 71, 0.34)';
    ctx.beginPath();
    ctx.roundRect(left + 3, top + 6, faceW, faceH, 16);
    ctx.fill();

    // 拍面漸層（寬球拍道具時發金光）
    const pGrad = ctx.createLinearGradient(left, top, left + faceW, top + faceH);
    if (wideTimer > 0) {
      pGrad.addColorStop(0, '#ffe066');
      pGrad.addColorStop(0.5, '#ff6b2c');
      pGrad.addColorStop(1, '#ffe066');
    } else {
      pGrad.addColorStop(0, '#ff7b39');
      pGrad.addColorStop(1, '#e64917');
    }
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.roundRect(left, top, faceW, faceH, 16);
    ctx.fill();

    // 白色球拍護條邊框
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // 球拍正中央深藍徽章＋TPA 字樣
    ctx.fillStyle = '#082947';
    ctx.beginPath();
    ctx.roundRect(paddle.x - 32, paddle.y - 11, 64, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 13px "Fredoka", "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TPA 🎄', paddle.x, paddle.y + 1);

    ctx.restore();
  };

  const updateHUD = () => {
    if (scoreEl) scoreEl.textContent = String(score);
    const mult = Math.min(4, 1 + Math.floor(combo / 3));
    if (comboEl) comboEl.textContent = `x${mult}`;
    if (timeEl) timeEl.textContent = `${Math.ceil(timeLeft)}s`;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem(BEST_KEY, String(bestScore));
      if (bestEl) bestEl.textContent = String(bestScore);
    }
  };

  const endGame = () => {
    running = false;
    cancelAnimationFrame(rafId);
    playTone(523, 0.12, 'triangle', 0.16);
    setTimeout(() => playTone(659, 0.12, 'triangle', 0.16), 110);
    setTimeout(() => playTone(784, 0.22, 'triangle', 0.18), 220);

    if (finalScoreEl) finalScoreEl.textContent = String(score);
    let emoji = '🌱';
    let title = '運動小萌芽';
    let desc = '暖身完成！12/25 來現場玩六大運動闖關一定更好玩！';
    if (score >= 400) {
      emoji = '👑';
      title = '俱樂部傳說球王';
      desc = '神級反應力！12/25 下午匹克球雙打錦旗非你莫屬！';
    } else if (score >= 250) {
      emoji = '🏆';
      title = '聖誕匹克球高手';
      desc = '超強接球手感！快帶著孩子一起報名搶攻前四名！';
    } else if (score >= 100) {
      emoji = '⚡';
      title = '活力親子拍檔';
      desc = '默契十足！12/25 國立體大風雨球場等你來挑戰！';
    }

    if (rankEmojiEl) rankEmojiEl.textContent = emoji;
    if (rankTitleEl) rankTitleEl.textContent = title;
    if (rankDescEl) rankDescEl.textContent = desc;
    if (endOverlay) endOverlay.hidden = false;
  };

  const loop = (ts) => {
    if (!running) return;
    const dt = Math.min(0.05, (ts - lastFrame) / 1000);
    lastFrame = ts;
    elapsed += dt;

    // 倒數計時
    timeLeft = Math.max(0, timeLeft - dt);
    if (timeLeft <= 0) {
      updateHUD();
      endGame();
      return;
    }

    // 更新雪花
    snowflakes.forEach((s) => {
      s.y += s.vy * dt;
      s.x += Math.sin(elapsed * 1.4 + s.phase) * 16 * dt;
      if (s.y > H + 6) {
        s.y = -6;
        s.x = Math.random() * W;
      }
    });

    // 寬球拍計時
    if (wideTimer > 0) {
      wideTimer = Math.max(0, wideTimer - dt);
      paddle.w = paddle.baseW * 1.5;
    } else {
      paddle.w = paddle.baseW;
    }

    // 鍵盤移動
    const keySpeed = 540;
    if (keys.left) paddle.targetX -= keySpeed * dt;
    if (keys.right) paddle.targetX += keySpeed * dt;

    const halfW = paddle.w / 2;
    paddle.targetX = Math.max(halfW + 12, Math.min(W - halfW - 12, paddle.targetX));
    paddle.x += (paddle.targetX - paddle.x) * Math.min(1, dt * 18);

    // 生成球與道具
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnItem();
      spawnTimer = Math.max(0.4, 0.8 - (30 - timeLeft) * 0.012);
    }

    // 更新球的位置與碰撞
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      it.rot += it.vrot * dt;

      if (it.x - it.r < 24) {
        it.x = 24 + it.r;
        it.vx = Math.abs(it.vx);
      } else if (it.x + it.r > W - 24) {
        it.x = W - 24 - it.r;
        it.vx = -Math.abs(it.vx);
      }

      const hitY = it.y + it.r >= paddle.y - paddle.h / 2 && it.y - it.r <= paddle.y + paddle.h / 2;
      const hitX = it.x + it.r >= paddle.x - halfW && it.x - it.r <= paddle.x + halfW;

      if (hitY && hitX) {
        if (it.type === 'gift') {
          wideTimer = 5;
          score += 20;
          addBurst(it.x, it.y, '#ff6b2c', 16);
          addPopup(it.x, it.y - 16, '🎁 球拍變寬！+20', '#fff7b2');
          playTone(660, 0.14, 'sine', 0.16);
        } else {
          combo += 1;
          const mult = Math.min(4, 1 + Math.floor(combo / 3));
          const pts = (it.type === 'gold' ? 30 : 10) * mult;
          score += pts;
          addBurst(it.x, it.y, it.type === 'gold' ? '#ffd700' : '#e2ff2e', it.type === 'gold' ? 20 : 12);
          addPopup(it.x, it.y - 14, `+${pts}`, it.type === 'gold' ? '#ffd700' : '#ffffff');
          playTone(it.type === 'gold' ? 784 : 420 + Math.min(combo * 24, 300), 0.08, 'triangle', 0.13);
        }
        items.splice(i, 1);
        continue;
      }

      if (it.y - it.r > H) {
        if (it.type !== 'gift') combo = 0;
        items.splice(i, 1);
      }
    }

    // 更新粒子
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 280 * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // 更新浮動加分字
    for (let i = popups.length - 1; i >= 0; i--) {
      const pop = popups[i];
      pop.y -= 48 * dt;
      pop.life -= dt;
      if (pop.life <= 0) popups.splice(i, 1);
    }

    // 繪製畫面
    drawCourt(elapsed);
    items.forEach((it) => {
      if (it.type === 'gift') drawGift(it.x, it.y, it.r, it.rot);
      else drawPickleball(it.x, it.y, it.r, it.rot, it.type === 'gold');
    });
    drawPaddle();

    particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    ctx.font = '900 22px "Fredoka", "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    popups.forEach((pop) => {
      ctx.globalAlpha = Math.max(0, pop.life / pop.maxLife);
      ctx.fillStyle = '#082947';
      ctx.fillText(pop.text, pop.x + 1.5, pop.y + 1.5);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
    });
    ctx.globalAlpha = 1;

    updateHUD();
    rafId = requestAnimationFrame(loop);
  };

  let lastStartTrigger = 0;
  const startGame = (e) => {
    if (e) e.preventDefault();
    const now = Date.now();
    if (now - lastStartTrigger < 300) return;
    lastStartTrigger = now;

    score = 0;
    combo = 0;
    timeLeft = 30;
    spawnTimer = 0.2;
    wideTimer = 0;
    items = [];
    particles = [];
    popups = [];
    paddle.x = W / 2;
    paddle.targetX = W / 2;
    paddle.w = paddle.baseW;
    if (startOverlay) startOverlay.hidden = true;
    if (endOverlay) endOverlay.hidden = true;
    running = true;
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'play_minigame', { game_name: 'christmas_pickleball' });
    }
    updateHUD();
    playTone(523, 0.1, 'triangle', 0.14);
    lastFrame = performance.now();
    rafId = requestAnimationFrame(loop);
  };

  const moveToClientX = (clientX) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width) return;
    const scaleX = W / rect.width;
    paddle.targetX = (clientX - rect.left) * scaleX;
  };

  // 滑鼠控制
  canvas.addEventListener('pointerdown', (e) => {
    if (!running) return;
    moveToClientX(e.clientX);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!running) return;
    moveToClientX(e.clientX);
  });

  // 手機專屬觸控控制（避免 iOS/Android 頁面跟著捲動）
  canvas.addEventListener(
    'touchstart',
    (e) => {
      if (!running || !e.touches.length) return;
      e.preventDefault();
      moveToClientX(e.touches[0].clientX);
    },
    { passive: false }
  );
  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (!running || !e.touches.length) return;
      e.preventDefault();
      moveToClientX(e.touches[0].clientX);
    },
    { passive: false }
  );

  // 鍵盤控制
  window.addEventListener('keydown', (e) => {
    if (!running) return;
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
    if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
  });

  // 同時支援 click 與 touchend，確保手機點一下立刻開始
  startBtn?.addEventListener('click', startGame);
  startBtn?.addEventListener('touchend', startGame, { passive: false });
  retryBtn?.addEventListener('click', startGame);
  retryBtn?.addEventListener('touchend', startGame, { passive: false });

  const drawIdlePreview = () => {
    drawCourt(0);
    drawPickleball(W * 0.30, 150, 23, 0.3, false);
    drawPickleball(W * 0.70, 195, 25, 0.8, true);
    drawPaddle();
  };

  drawIdlePreview();
})();
