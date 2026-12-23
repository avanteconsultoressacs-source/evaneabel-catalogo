/**
 * EVANEABEL — Beauty Cosmetic
 * Motor de Nieve Invernal "Quiet Luxury" en Canvas 2D (60 fps, doble tema Atelier / Nocturne)
 */
(function (global) {
  'use strict';

  var canvas = null;
  var ctx = null;
  var particles = [];
  var rafId = null;
  var stopTimer = null;
  var resizeTimer = null;
  var lastTime = 0;
  var width = 0;
  var height = 0;
  var dpr = 1;
  var active = false;
  var theme = 'atelier';
  var elapsed = 0;
  var pointerWindTarget = 0;
  var pointerWindCurrent = 0;
  var listenersBound = false;

  function isReducedMotion() {
    return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function getTargetCount() {
    if (isReducedMotion()) return 45;
    return width < 768 ? 55 : 100;
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function createParticle(randomY) {
    var roll = Math.random();
    var layer;
    var radius;
    var speedY;
    var driftAmp;
    var driftFreq;
    var alpha;
    var spinSpeed;
    var kind; // 'soft' | 'crystal' | 'shimmer'

    if (roll < 0.45) {
      // Plano lejano (45%)
      layer = 0;
      radius = rand(1.1, 2.1);
      speedY = rand(14, 26);
      driftAmp = rand(6, 15);
      driftFreq = rand(0.35, 0.72);
      alpha = rand(0.45, 0.72);
      spinSpeed = 0;
      kind = Math.random() < 0.25 ? 'shimmer' : 'soft';
    } else if (roll < 0.85) {
      // Plano medio (40%)
      layer = 1;
      radius = rand(2.3, 4.1);
      speedY = rand(28, 46);
      driftAmp = rand(12, 24);
      driftFreq = rand(0.45, 0.9);
      alpha = rand(0.65, 0.92);
      spinSpeed = 0;
      kind = Math.random() < 0.22 ? 'shimmer' : 'soft';
    } else {
      // Plano cercano (15%) — cristales de 6 puntas delicados
      layer = 2;
      radius = rand(4.5, 7.2);
      speedY = rand(44, 68);
      driftAmp = rand(16, 30);
      driftFreq = rand(0.38, 0.75);
      alpha = rand(0.72, 0.96);
      spinSpeed = rand(-0.5, 0.5);
      kind = 'crystal';
    }

    if (isReducedMotion()) {
      speedY *= 0.45;
      driftAmp *= 0.5;
      spinSpeed *= 0.4;
    }

    return {
      x: rand(-20, width + 20),
      y: randomY ? rand(-20, height + 10) : rand(-height * 0.12 - radius * 4, -radius * 2),
      layer: layer,
      radius: radius,
      speedY: speedY,
      driftAmp: driftAmp,
      driftFreq: driftFreq,
      phase: rand(0, Math.PI * 2),
      alpha: alpha,
      rotation: rand(0, Math.PI * 2),
      spinSpeed: spinSpeed,
      kind: kind,
      twinklePhase: rand(0, Math.PI * 2),
      twinkleSpeed: rand(1.1, 2.4)
    };
  }

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    width = global.innerWidth || document.documentElement.clientWidth || 1024;
    height = global.innerHeight || document.documentElement.clientHeight || 768;
    dpr = Math.min(global.devicePixelRatio || 1, 2);

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var target = getTargetCount();
    if (particles.length === 0) {
      for (var i = 0; i < target; i++) {
        particles.push(createParticle(true));
      }
    } else if (particles.length < target) {
      while (particles.length < target) {
        particles.push(createParticle(true));
      }
    } else if (particles.length > target) {
      particles.length = target;
    }
  }

  function drawSoftFlake(p, isDark) {
    var r = p.radius * 1.9;
    var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);

    if (isDark) {
      g.addColorStop(0, 'rgba(255, 252, 246, ' + (0.94 * p.alpha).toFixed(3) + ')');
      g.addColorStop(0.45, 'rgba(245, 236, 224, ' + (0.55 * p.alpha).toFixed(3) + ')');
      g.addColorStop(0.75, 'rgba(222, 194, 172, ' + (0.28 * p.alpha).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(222, 194, 172, 0)');
    } else {
      // Halo cálido champán-bronce para nitidez elegante sobre marfil #FDF9F0
      g.addColorStop(0, 'rgba(255, 255, 255, ' + (0.96 * p.alpha).toFixed(3) + ')');
      g.addColorStop(0.38, 'rgba(255, 253, 249, ' + (0.85 * p.alpha).toFixed(3) + ')');
      g.addColorStop(0.68, 'rgba(181, 141, 112, ' + (0.34 * p.alpha).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(181, 141, 112, 0)');
    }

    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();

    // Sutil trazo perimetral en tema claro para copos medios para que resalten sin recargar
    if (!isDark && p.layer === 1) {
      ctx.strokeStyle = 'rgba(168, 128, 96, ' + (0.22 * p.alpha).toFixed(3) + ')';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * 0.85, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawShimmerFlake(p, isDark) {
    var twinkle = 0.68 + 0.32 * Math.sin(elapsed * p.twinkleSpeed + p.twinklePhase);
    var a = p.alpha * twinkle;
    var r = p.radius * 2.1;
    var g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);

    if (isDark) {
      g.addColorStop(0, 'rgba(255, 249, 236, ' + (0.95 * a).toFixed(3) + ')');
      g.addColorStop(0.5, 'rgba(222, 194, 172, ' + (0.42 * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(222, 194, 172, 0)');
    } else {
      g.addColorStop(0, 'rgba(255, 254, 250, ' + (0.95 * a).toFixed(3) + ')');
      g.addColorStop(0.35, 'rgba(205, 166, 130, ' + (0.58 * a).toFixed(3) + ')');
      g.addColorStop(0.72, 'rgba(181, 141, 112, ' + (0.26 * a).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(181, 141, 112, 0)');
    }

    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawCrystalFlake(p, isDark) {
    var r = p.radius;
    var branchStart = r * 0.52;
    var branchLen = r * 0.36;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);
    ctx.lineCap = 'round';

    if (isDark) {
      ctx.strokeStyle = 'rgba(255, 252, 246, ' + (0.86 * p.alpha).toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.85, r * 0.14);
      ctx.shadowColor = 'rgba(222, 194, 172, 0.45)';
      ctx.shadowBlur = 4;
    } else {
      ctx.strokeStyle = 'rgba(168, 128, 96, ' + (0.48 * p.alpha).toFixed(3) + ')';
      ctx.lineWidth = Math.max(0.95, r * 0.16);
      ctx.shadowColor = 'rgba(255, 255, 255, 0.85)';
      ctx.shadowBlur = 2;
    }

    ctx.beginPath();
    for (var i = 0; i < 6; i++) {
      var ang = (Math.PI / 3) * i;
      var cos = Math.cos(ang);
      var sin = Math.sin(ang);

      ctx.moveTo(0, 0);
      ctx.lineTo(cos * r, sin * r);

      // Ramas laterales en V
      var bx = cos * branchStart;
      var by = sin * branchStart;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(ang + 0.62) * branchLen, by + Math.sin(ang + 0.62) * branchLen);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(ang - 0.62) * branchLen, by + Math.sin(ang - 0.62) * branchLen);
    }
    ctx.stroke();

    // Núcleo perlado en el centro del cristal
    ctx.shadowBlur = 0;
    ctx.fillStyle = isDark
      ? 'rgba(255, 252, 246, ' + (0.92 * p.alpha).toFixed(3) + ')'
      : 'rgba(255, 255, 255, ' + (0.94 * p.alpha).toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.1, r * 0.18), 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function step(ts) {
    if (!active || document.hidden) {
      rafId = null;
      return;
    }

    if (!lastTime) lastTime = ts;
    var dt = Math.min((ts - lastTime) / 1000, 0.05);
    lastTime = ts;
    elapsed += dt;

    // Brisa sinusoidal suave + lerp de influencia sutil del mouse
    pointerWindCurrent += (pointerWindTarget - pointerWindCurrent) * Math.min(1, dt * 2.2);
    var breeze = Math.sin(elapsed * 0.28) * 10 + Math.sin(elapsed * 0.11 + 1.4) * 6;
    var isDark = theme === 'nocturne';

    ctx.clearRect(0, 0, width, height);

    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var layerFactor = p.layer === 0 ? 0.55 : (p.layer === 1 ? 0.95 : 1.35);

      var sway = Math.sin(elapsed * p.driftFreq + p.phase) * p.driftAmp;
      p.x += (sway + breeze * layerFactor + pointerWindCurrent * layerFactor) * dt;
      p.y += p.speedY * dt;
      p.rotation += p.spinSpeed * dt;

      if (p.y > height + p.radius * 3) {
        particles[i] = createParticle(false);
        continue;
      }
      if (p.x < -30) {
        p.x = width + 24;
      } else if (p.x > width + 30) {
        p.x = -24;
      }

      if (p.kind === 'crystal') {
        drawCrystalFlake(p, isDark);
      } else if (p.kind === 'shimmer') {
        drawShimmerFlake(p, isDark);
      } else {
        drawSoftFlake(p, isDark);
      }
    }

    rafId = global.requestAnimationFrame(step);
  }

  function ensureCanvas() {
    if (canvas && ctx) return true;
    canvas = document.getElementById('snow-canvas');
    if (!canvas || !canvas.getContext) return false;
    ctx = canvas.getContext('2d');
    resizeCanvas();

    if (!listenersBound) {
      listenersBound = true;
      global.addEventListener('resize', function () {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(resizeCanvas, 120);
      }, { passive: true });

      document.addEventListener('visibilitychange', function () {
        if (document.hidden) {
          if (rafId) {
            global.cancelAnimationFrame(rafId);
            rafId = null;
          }
        } else if (active && !rafId) {
          lastTime = 0;
          rafId = global.requestAnimationFrame(step);
        }
      });

      if (global.matchMedia && global.matchMedia('(pointer: fine)').matches) {
        global.addEventListener('mousemove', function (e) {
          if (!active || !width) return;
          var norm = (e.clientX / width) - 0.5;
          pointerWindTarget = norm * 24;
        }, { passive: true });

        document.addEventListener('mouseleave', function () {
          pointerWindTarget = 0;
        });
      }
    }

    return true;
  }

  function start() {
    if (!ensureCanvas()) return;
    clearTimeout(stopTimer);
    stopTimer = null;
    active = true;
    canvas.classList.add('is-active');
    if (!document.hidden && !rafId) {
      lastTime = 0;
      rafId = global.requestAnimationFrame(step);
    }
  }

  function stop() {
    active = false;
    pointerWindTarget = 0;
    if (canvas) canvas.classList.remove('is-active');
    clearTimeout(stopTimer);
    stopTimer = setTimeout(function () {
      if (!active) {
        if (rafId) {
          global.cancelAnimationFrame(rafId);
          rafId = null;
        }
        if (ctx) {
          ctx.clearRect(0, 0, width, height);
        }
      }
    }, 650);
  }

  function setActive(enabled) {
    if (enabled) {
      start();
    } else {
      stop();
    }
  }

  function setTheme(nextTheme) {
    theme = nextTheme === 'nocturne' ? 'nocturne' : 'atelier';
  }

  global.EvaneabelSnow = {
    start: start,
    stop: stop,
    setActive: setActive,
    setTheme: setTheme,
    isActive: function () { return active; }
  };
})(window);
