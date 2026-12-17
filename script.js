/**
 * Gift Card Digitale Interattiva con Effetto Gratta e Vinci + Swipe Destra -> Sinistra
 * Mostra sempre una sola faccia alla volta (fronte oppure retro, mai entrambi insieme).
 */
(() => {
  'use strict';

  const REVEAL_THRESHOLD = 0.60;
  const BASE_BRUSH_RADIUS = 26;
  const CHECK_INTERVAL_MS = 140;
  const SWIPE_THRESHOLD_PX = 65;

  const viewEl = document.getElementById('card-view');
  const frontFaceEl = document.getElementById('card-face-front');
  const backFaceEl = document.getElementById('card-face-back');
  const zoneEl = document.getElementById('scratch-zone');
  const canvas = document.getElementById('scratch-canvas');
  const hintEl = document.getElementById('scratch-hint');

  const swipeBarEl = document.getElementById('swipe-status-bar');
  const swipeStatusText = document.getElementById('swipe-status-text');
  const postScratchSwipeHint = document.getElementById('post-scratch-swipe-hint');

  if (!zoneEl || !canvas) return;

  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let isPointerDown = false;
  let activePointerId = null;
  let lastPoint = null;
  let isRevealed = false;
  let isFlipped = false;
  let lastCheckTime = 0;
  let rafId = null;
  let pendingPoints = [];
  let logicalWidth = 0;
  let logicalHeight = 0;
  let dpr = 1;

  // Stato swipe attivo solo dopo aver grattato
  let isSwipeTracking = false;
  let swipePointerId = null;
  let swipeStartX = 0;
  let swipeStartY = 0;
  let swipeDeltaX = 0;

  document.querySelectorAll('img').forEach((img) => {
    img.addEventListener('error', () => {
      img.style.display = 'none';
    }, { once: true });
  });

  requestAnimationFrame(() => {
    if (viewEl) viewEl.classList.add('is-ready');
  });

  function syncCardVisibility() {
    const showBack = isRevealed && isFlipped;

    if (frontFaceEl) {
      frontFaceEl.hidden = showBack;
    }

    if (backFaceEl) {
      backFaceEl.hidden = !showBack;
    }

    if (viewEl) {
      viewEl.classList.toggle('is-back-unlocked', isRevealed);
      viewEl.classList.toggle('is-flipped', showBack);
      viewEl.style.transform = '';
    }

    if (swipeBarEl) {
      swipeBarEl.hidden = !isRevealed;
    }

    if (postScratchSwipeHint) {
      postScratchSwipeHint.hidden = !isRevealed || showBack;
    }

    if (swipeStatusText && isRevealed) {
      swipeStatusText.textContent = showBack
        ? 'Fai uno swipe da sinistra verso destra per tornare al fronte'
        : 'Puoi girare la card: fai uno swipe da destra verso sinistra';
    }
  }

  function setFlippedState(nextFlipped) {
    if (!isRevealed) return;
    isFlipped = Boolean(nextFlipped);
    syncCardVisibility();
  }

  // Gestione swipe orizzontale sulla card solo dopo aver grattato il regalo
  if (viewEl) {
    viewEl.addEventListener('pointerdown', (event) => {
      if (!isRevealed) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;

      isSwipeTracking = true;
      swipePointerId = event.pointerId;
      swipeStartX = event.clientX;
      swipeStartY = event.clientY;
      swipeDeltaX = 0;
    });

    viewEl.addEventListener('pointermove', (event) => {
      if (!isSwipeTracking || !isRevealed) return;
      if (swipePointerId !== null && event.pointerId !== swipePointerId) return;

      const dx = event.clientX - swipeStartX;
      const dy = event.clientY - swipeStartY;

      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dx) < 12) return;

      swipeDeltaX = dx;
      const clampedDx = Math.max(-36, Math.min(36, swipeDeltaX * 0.25));
      viewEl.style.transform = `translateX(${clampedDx.toFixed(1)}px)`;
    });

    function endSwipe(event) {
      if (!isSwipeTracking) return;
      if (swipePointerId !== null && event && event.pointerId !== swipePointerId) return;

      isSwipeTracking = false;
      swipePointerId = null;
      viewEl.style.transform = '';

      // Swipe da destra verso sinistra (dx <= -SWIPE_THRESHOLD_PX) per mostrare il retro
      if (!isFlipped && swipeDeltaX <= -SWIPE_THRESHOLD_PX) {
        setFlippedState(true);
      } else if (isFlipped && swipeDeltaX >= SWIPE_THRESHOLD_PX) {
        // Swipe da sinistra verso destra (dx >= SWIPE_THRESHOLD_PX) per tornare al fronte
        setFlippedState(false);
      }
      swipeDeltaX = 0;
    }

    viewEl.addEventListener('pointerup', endSwipe);
    viewEl.addEventListener('pointercancel', endSwipe);
  }

  function getBrushRadius() {
    const scale = Math.min(1.25, Math.max(0.82, logicalWidth / 560));
    return Math.round(BASE_BRUSH_RADIUS * scale);
  }

  function paintScratchOverlay() {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';

    const grad = ctx.createLinearGradient(0, 0, logicalWidth, logicalHeight);
    grad.addColorStop(0, '#5a6355');
    grad.addColorStop(0.5, '#4c5448');
    grad.addColorStop(1, '#3d443a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, logicalWidth, logicalHeight);

    const step = 12;
    ctx.fillStyle = 'rgba(230, 220, 200, 0.08)';
    for (let y = 6; y < logicalHeight; y += step) {
      for (let x = (y / step) % 2 === 0 ? 6 : 12; x < logicalWidth; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.strokeStyle = 'rgba(230, 220, 200, 0.32)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(8, 8, Math.max(0, logicalWidth - 16), Math.max(0, logicalHeight - 16));

    const titleSize = Math.max(15, Math.min(24, Math.round(logicalWidth * 0.036)));
    ctx.font = `700 ${titleSize}px 'Fredoka', 'Trebuchet MS', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillText('GRATTA QUI PER SCOPRIRE IL REGALO', logicalWidth / 2, logicalHeight / 2 - 10);

    const subSize = Math.max(11, Math.min(15, Math.round(logicalWidth * 0.022)));
    ctx.font = `600 ${subSize}px 'Quicksand', sans-serif`;
    ctx.fillStyle = 'rgba(230, 220, 200, 0.82)';
    ctx.fillText('Scorri con il dito o con il mouse', logicalWidth / 2, logicalHeight / 2 + 16);

    ctx.restore();
  }

  function resizeCanvas() {
    if (isRevealed) return;

    const rect = zoneEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    dpr = Math.min(window.devicePixelRatio || 1, 3);
    logicalWidth = Math.round(rect.width);
    logicalHeight = Math.round(rect.height);

    canvas.width = Math.round(logicalWidth * dpr);
    canvas.height = Math.round(logicalHeight * dpr);

    paintScratchOverlay();
  }

  function getLocalPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top
    };
  }

  function eraseSegment(fromPt, toPt) {
    const radius = getBrushRadius();

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = radius * 2;
    ctx.strokeStyle = 'rgba(0, 0, 0, 1)';
    ctx.fillStyle = 'rgba(0, 0, 0, 1)';

    ctx.beginPath();
    if (fromPt) {
      ctx.moveTo(fromPt.x, fromPt.y);
      ctx.lineTo(toPt.x, toPt.y);
      ctx.stroke();
    } else {
      ctx.arc(toPt.x, toPt.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function flushScratchFrame(timestamp) {
    rafId = null;

    if (pendingPoints.length > 0) {
      for (let i = 0; i < pendingPoints.length; i += 1) {
        const pt = pendingPoints[i];
        eraseSegment(pt.prev, pt.curr);
      }
      pendingPoints.length = 0;
    }

    if (!isRevealed && timestamp - lastCheckTime >= CHECK_INTERVAL_MS) {
      lastCheckTime = timestamp;
      const ratio = estimateClearedRatio();
      if (ratio >= REVEAL_THRESHOLD) {
        completeReveal();
      }
    }
  }

  function scheduleScratchFrame() {
    if (rafId === null) {
      rafId = window.requestAnimationFrame(flushScratchFrame);
    }
  }

  function estimateClearedRatio() {
    if (canvas.width === 0 || canvas.height === 0) return 0;

    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imageData.data;
    const stride = 16;
    let transparentCount = 0;
    let totalSampled = 0;

    for (let i = 3; i < data.length; i += stride) {
      totalSampled += 1;
      if (data[i] < 128) {
        transparentCount += 1;
      }
    }

    return totalSampled > 0 ? transparentCount / totalSampled : 0;
  }

  function completeReveal() {
    if (isRevealed) return;
    isRevealed = true;
    isPointerDown = false;
    activePointerId = null;

    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }

    if (hintEl) {
      hintEl.classList.add('is-hidden');
    }

    zoneEl.classList.add('is-revealed');
    syncCardVisibility();

    if (!prefersReducedMotion) {
      zoneEl.classList.add('is-celebrating');
      spawnSubtleParticles();
      window.setTimeout(() => {
        zoneEl.classList.remove('is-celebrating');
      }, 600);
    }
  }

  function spawnSubtleParticles() {
    const particleCanvas = document.createElement('canvas');
    particleCanvas.width = Math.round(logicalWidth * dpr);
    particleCanvas.height = Math.round(logicalHeight * dpr);
    particleCanvas.style.cssText =
      'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4;';

    zoneEl.appendChild(particleCanvas);
    const pCtx = particleCanvas.getContext('2d');
    if (!pCtx) {
      particleCanvas.remove();
      return;
    }

    const colors = ['#e6dcc8', '#ffffff', '#c7b897', '#9fb096'];
    const count = 24;
    const particles = Array.from({ length: count }, (_, idx) => {
      const angle = (Math.PI * 2 * idx) / count + (Math.random() - 0.5) * 0.4;
      const speed = 1.4 + Math.random() * 2.4;
      return {
        x: logicalWidth * 0.5,
        y: logicalHeight * 0.5,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.8,
        size: 3 + Math.random() * 3.5,
        color: colors[idx % colors.length],
        alpha: 1,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.16
      };
    });

    let frame = 0;
    const maxFrames = 36;

    function stepParticles() {
      frame += 1;
      pCtx.save();
      pCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pCtx.clearRect(0, 0, logicalWidth, logicalHeight);

      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06;
        p.rotation += p.vRot;
        p.alpha = Math.max(0, 1 - frame / maxFrames);

        pCtx.save();
        pCtx.globalAlpha = p.alpha;
        pCtx.translate(p.x, p.y);
        pCtx.rotate(p.rotation);
        pCtx.fillStyle = p.color;
        pCtx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        pCtx.restore();
      });

      pCtx.restore();

      if (frame < maxFrames) {
        window.requestAnimationFrame(stepParticles);
      } else {
        particleCanvas.remove();
      }
    }

    window.requestAnimationFrame(stepParticles);
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (isRevealed) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    event.preventDefault();
    isPointerDown = true;
    activePointerId = event.pointerId;

    try {
      canvas.setPointerCapture(event.pointerId);
    } catch (_) {
      // Ignora se non supportato
    }

    if (hintEl) {
      hintEl.classList.add('is-hidden');
    }

    const pt = getLocalPoint(event);
    pendingPoints.push({ prev: null, curr: pt });
    lastPoint = pt;
    scheduleScratchFrame();
  }, { passive: false });

  canvas.addEventListener('pointermove', (event) => {
    if (!isPointerDown || isRevealed) return;
    if (activePointerId !== null && event.pointerId !== activePointerId) return;

    event.preventDefault();
    const pt = getLocalPoint(event);
    pendingPoints.push({ prev: lastPoint, curr: pt });
    lastPoint = pt;
    scheduleScratchFrame();
  }, { passive: false });

  function finishPointerInteraction(event) {
    if (!isPointerDown) return;
    if (activePointerId !== null && event && event.pointerId !== activePointerId) return;

    isPointerDown = false;
    activePointerId = null;
    lastPoint = null;

    if (!isRevealed) {
      const ratio = estimateClearedRatio();
      if (ratio >= REVEAL_THRESHOLD) {
        completeReveal();
      }
    }
  }

  canvas.addEventListener('pointerup', finishPointerInteraction);
  canvas.addEventListener('pointercancel', finishPointerInteraction);
  canvas.addEventListener('lostpointercapture', finishPointerInteraction);

  if ('ResizeObserver' in window) {
    const resizeObserver = new ResizeObserver(() => {
      resizeCanvas();
    });
    resizeObserver.observe(zoneEl);
  } else {
    window.addEventListener('resize', resizeCanvas, { passive: true });
  }

  syncCardVisibility();
  window.addEventListener('load', resizeCanvas, { once: true });
  resizeCanvas();
})();