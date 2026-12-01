import { useEffect, useRef, useState } from "react";
import bacteriaImage from "./assets/bacteria.png";
import voltaprazLogo from "./assets/voltapraz-logo.png";
import backgroundImage from "./assets/background.jpg";
import stomachImage from "./assets/stomach-background.png";
import "./App.css";

const getDpr = () => Math.min(window.devicePixelRatio || 1, 2);

// Normalized polygon tracing the usable inner stomach cavity in the
// close-up stomach artwork. Coordinates are relative to the displayed
// stomach image (object-fit: contain), not the full viewport.
const STOMACH_CAVITY = [
  [0.02, 0.55], [0.08, 0.43], [0.18, 0.36], [0.29, 0.34],
  [0.39, 0.36], [0.48, 0.30], [0.55, 0.20], [0.62, 0.08],
  [0.73, 0.04], [0.84, 0.08], [0.94, 0.20], [0.96, 0.42],
  [0.91, 0.67], [0.82, 0.82], [0.68, 0.91], [0.53, 0.92],
  [0.39, 0.86], [0.28, 0.76], [0.18, 0.67], [0.10, 0.65],
  [0.05, 0.72], [0.02, 0.80],
];

const pointInPolygon = (x, y, polygon) => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const intersects =
      yi > y !== yj > y &&
      x < ((xj - xi) * (y - yi)) / ((yj - yi) || Number.EPSILON) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
};

function createBacteria(width = 1, height = 1) {
  const items = [];
  const targetCount = 38;

  // Randomly sample inside the stomach cavity, while enforcing a minimum
  // distance between bacteria so they are less likely to overlap.
  // Relax the spacing slightly only if the cavity cannot fit all 38.
  const spacingPasses = [0.075, 0.065, 0.055];
  for (const minDistance of spacingPasses) {
    let attempts = 0;
    const maxAttempts = targetCount * 180;

    while (items.length < targetCount && attempts < maxAttempts) {
      attempts += 1;
      const x = 0.08 + Math.random() * 0.84;
      const y = 0.08 + Math.random() * 0.84;
      if (!pointInPolygon(x, y, STOMACH_CAVITY)) continue;

      const tooClose = items.some((existing) => {
        const dx = (x - existing.x) * width;
        const dy = (y - existing.y) * height;
        return Math.hypot(dx, dy) < minDistance * Math.max(width, height);
      });
      if (tooClose) continue;

      items.push({
        x, y,
        size: 18 + Math.random() * 15,
        id: items.length,
        currentScale: 0,
        currentOpacity: 0,
        rotation: (Math.random() - 0.5) * 0.035,
        scaleX: 0.92 + Math.random() * 0.16,
        scaleY: 0.92 + Math.random() * 0.16,
        shakeX: 1.5 + Math.random() * 2,
        shakeY: 1 + Math.random() * 1.5,
        shakeSpeedX: 0.0012 + Math.random() * 0.001,
        shakeSpeedY: 0.001 + Math.random() * 0.001,
        shakeOffset: Math.random() * Math.PI * 2,
        delay: items.length * 18 + Math.random() * 60,
        erased: false,
      });
    }
    if (items.length >= targetCount) break;
  }

  return items;
}

function App() {
  const canvasRef = useRef(null);
  const phaseRef = useRef("loading");
  const bacteriaImgRef = useRef(null);
  const eraseCanvasRef = useRef(null);
  const sampleCanvasRef = useRef(null);
  const hasErasedRef = useRef(false);
  const logoTimerRef = useRef(null);
  const animationFrameRef = useRef(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef(null);
  const canEraseRef = useRef(false);
  const mountedRef = useRef(true);
  const lastCheckRef = useRef(0);
  const bacteriaRef = useRef(createBacteria());
  const [phase, setPhase] = useState("loading");

  const getCanvasSize = () => {
    const canvas = canvasRef.current;
    if (!canvas) return { width: window.innerWidth, height: window.innerHeight };
    const rect = canvas.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  };

  // The stomach image uses object-fit: contain. Calculate the exact
  // rendered image rectangle so the cavity polygon maps to its pixels.
  const getStomachRect = () => {
    const { width, height } = getCanvasSize();
    const image = stomachImgRef.current;
    if (!image?.naturalWidth || !image?.naturalHeight) {
      return { x: 0, y: 0, width, height };
    }
    const scale = Math.min(width / image.naturalWidth, height / image.naturalHeight);
    const renderedWidth = image.naturalWidth * scale;
    const renderedHeight = image.naturalHeight * scale;
    return {
      x: (width - renderedWidth) / 2,
      y: (height - renderedHeight) / 2,
      width: renderedWidth,
      height: renderedHeight,
    };
  };

  const stomachImgRef = useRef(null);

  const setupCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const dpr = getDpr();
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    return ctx;
  };

  const setupEraseCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    let eraseCanvas = eraseCanvasRef.current;
    if (!eraseCanvas) {
      eraseCanvas = document.createElement("canvas");
      eraseCanvasRef.current = eraseCanvas;
    }
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const dpr = getDpr();
    eraseCanvas.width = Math.round(width * dpr);
    eraseCanvas.height = Math.round(height * dpr);
    const ctx = eraseCanvas.getContext("2d", { alpha: true });
    if (!ctx) return null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    return ctx;
  };

  const drawBacteria = (ctx, currentTime = 0) => {
    const bacteriaImg = bacteriaImgRef.current;
    if (!bacteriaImg) return;
    const { width, height } = getCanvasSize();
    const stomachRect = getStomachRect();
    ctx.clearRect(0, 0, width, height);

    bacteriaRef.current.forEach((bacteria) => {
      if (bacteria.currentScale <= 0 || bacteria.currentOpacity <= 0) return;
      const baseX = stomachRect.x + stomachRect.width * bacteria.x;
      const baseY = stomachRect.y + stomachRect.height * bacteria.y;
      const shakeX = Math.sin(currentTime * bacteria.shakeSpeedX + bacteria.shakeOffset) * bacteria.shakeX;
      const shakeY = Math.cos(currentTime * bacteria.shakeSpeedY + bacteria.shakeOffset) * bacteria.shakeY;
      const x = baseX + shakeX;
      const y = baseY + shakeY;
      const baseSize = bacteria.size * bacteria.currentScale;
      const drawWidth = baseSize * bacteria.scaleX;
      const drawHeight = baseSize * bacteria.scaleY;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(bacteria.rotation + Math.sin(currentTime * 0.001 + bacteria.shakeOffset) * 0.025);
      ctx.globalAlpha = bacteria.currentOpacity;
      ctx.drawImage(bacteriaImg, -drawWidth / 2, -drawHeight / 2, drawWidth, drawHeight);
      ctx.restore();
    });

    const eraseCanvas = eraseCanvasRef.current;
    if (eraseCanvas) {
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
      ctx.drawImage(eraseCanvas, 0, 0, width, height);
      ctx.restore();
    }
  };

  const startAnimation = () => {
    const canvas = canvasRef.current;
    const bacteriaImg = bacteriaImgRef.current;
    if (!canvas || !bacteriaImg) return;
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    const ctx = setupCanvas();
    if (!ctx) return;
    setupEraseCanvas();
    canEraseRef.current = false;
    phaseRef.current = "emerging";
    setPhase("emerging");
    const startTime = performance.now();
    const entranceDuration = 850;
    bacteriaRef.current.forEach((bacteria, index) => {
      bacteria.currentScale = 0;
      bacteria.currentOpacity = 0;
      bacteria.delay = index * 18 + Math.random() * 60;
    });

    const animate = (currentTime) => {
      if (!mountedRef.current) return;
      const elapsed = currentTime - startTime;
      if (elapsed >= 100 && !canEraseRef.current) canEraseRef.current = true;
      bacteriaRef.current.forEach((bacteria) => {
        const localElapsed = elapsed - bacteria.delay;
        const popDuration = 600;
        let progress = localElapsed / popDuration;
        if (progress <= 0) {
          bacteria.currentScale = 0;
          bacteria.currentOpacity = 0;
          return;
        }
        if (progress >= 1) {
          bacteria.currentScale = 1;
          bacteria.currentOpacity = 1;
          return;
        }
        progress = Math.max(0, Math.min(1, progress));
        let scale;
        if (progress < 0.4) {
          const p = progress / 0.4;
          const eased = 1 - Math.pow(1 - p, 4);
          scale = 0.05 + eased * 1.12;
        } else {
          const p = (progress - 0.4) / 0.6;
          const eased = 1 - Math.pow(1 - p, 3);
          scale = 1.17 - eased * 0.17;
        }
        bacteria.currentScale = scale;
        bacteria.currentOpacity = Math.min(1, progress * 5);
      });
      drawBacteria(ctx, currentTime);
      if (elapsed < entranceDuration) {
        animationFrameRef.current = requestAnimationFrame(animate);
      } else {
        bacteriaRef.current.forEach((bacteria) => {
          bacteria.currentScale = 1;
          bacteria.currentOpacity = 1;
        });
        phaseRef.current = "interactive";
        setPhase("interactive");
        animationFrameRef.current = requestAnimationFrame(shakeAnimation);
      }
    };
    animationFrameRef.current = requestAnimationFrame(animate);
  };

  const shakeAnimation = (currentTime) => {
    if (!mountedRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    drawBacteria(ctx, currentTime);
    if (hasErasedRef.current) {
      checkEraseCompletion();
      if (phaseRef.current === "waiting" || phaseRef.current === "logo") return;
    }
    animationFrameRef.current = requestAnimationFrame(shakeAnimation);
  };

  const getBrushRadius = () => {
    const { width } = getCanvasSize();
    return Math.max(42, Math.min(72, width * 0.058));
  };

  const eraseAt = (x, y) => {
    const eraseCanvas = eraseCanvasRef.current;
    if (!eraseCanvas) return;
    hasErasedRef.current = true;
    const ctx = eraseCanvas.getContext("2d");
    if (!ctx) return;
    const radius = getBrushRadius();
    ctx.save();
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const eraseBetweenPoints = (from, to) => {
    if (!to) return;
    if (!from) {
      eraseAt(to.x, to.y);
      return;
    }
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(distance / 4));
    for (let i = 0; i <= steps; i++) {
      const progress = i / steps;
      eraseAt(from.x + (to.x - from.x) * progress, from.y + (to.y - from.y) * progress);
    }
  };

  // Count bacteria whose visible area has been wiped. Each bacterium is
  // considered erased when at least 3 of 5 points within it are covered.
  const getErasedBacteriaCount = () => {
    const eraseCanvas = eraseCanvasRef.current;
    if (!eraseCanvas) return 0;
    const maskCtx = eraseCanvas.getContext("2d", { willReadFrequently: true });
    if (!maskCtx) return 0;
    const stomachRect = getStomachRect();
    const dpr = getDpr();
    const sampleOffsets = [[0, 0], [-0.18, 0], [0.18, 0], [0, -0.18], [0, 0.18]];
    let erasedCount = 0;

    bacteriaRef.current.forEach((bacteria) => {
      const x = stomachRect.x + stomachRect.width * bacteria.x;
      const y = stomachRect.y + stomachRect.height * bacteria.y;
      const radius = bacteria.size * 0.18;
      let erasedSamples = 0;

      sampleOffsets.forEach(([offsetX, offsetY]) => {
        const px = Math.round((x + offsetX * radius) * dpr);
        const py = Math.round((y + offsetY * radius) * dpr);
        if (px < 0 || py < 0 || px >= eraseCanvas.width || py >= eraseCanvas.height) return;
        const pixel = maskCtx.getImageData(px, py, 1, 1).data;
        if (pixel[3] > 20) erasedSamples++;
      });

      bacteria.erased = erasedSamples >= 3;
      if (bacteria.erased) erasedCount++;
    });

    return erasedCount;
  };

  const checkCompletelyErased = () => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.width) return false;
    let sample = sampleCanvasRef.current;
    if (!sample) {
      sample = document.createElement("canvas");
      sampleCanvasRef.current = sample;
    }
    const w = 120;
    const h = Math.max(1, Math.round((w * canvas.height) / canvas.width));
    sample.width = w;
    sample.height = h;
    const sctx = sample.getContext("2d", { willReadFrequently: true });
    if (!sctx) return false;
    try {
      sctx.clearRect(0, 0, w, h);
      sctx.drawImage(canvas, 0, 0, w, h);
      const data = sctx.getImageData(0, 0, w, h).data;
      let visible = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] > 90) visible++;
      return visible < 6;
    } catch (error) {
      console.error("Canvas check error:", error);
      return false;
    }
  };

  const finishAnimation = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    drawingRef.current = false;
    lastPointRef.current = null;
    canEraseRef.current = false;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const { width, height } = getCanvasSize();
      ctx.clearRect(0, 0, width, height);
    }
    const eraseCanvas = eraseCanvasRef.current;
    if (eraseCanvas) {
      const eraseCtx = eraseCanvas.getContext("2d");
      if (eraseCtx) eraseCtx.clearRect(0, 0, eraseCanvas.width, eraseCanvas.height);
    }
    phaseRef.current = "waiting";
    setPhase("waiting");
    clearTimeout(logoTimerRef.current);
    logoTimerRef.current = setTimeout(() => {
      if (!mountedRef.current) return;
      phaseRef.current = "logo";
      setPhase("logo");
    }, 300);
  };

  const checkEraseCompletion = (force = false) => {
    if (!canEraseRef.current || phaseRef.current === "logo") return;
    const now = performance.now();
    if (!force && now - lastCheckRef.current < 80) return;
    lastCheckRef.current = now;
    const erasedCount = getErasedBacteriaCount();
    const totalCount = bacteriaRef.current.length;
    if (totalCount > 0 && erasedCount / totalCount >= 0.7) finishAnimation();
  };

  const getPointerPosition = (event) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const handlePointerDown = (event) => {
    if (!canEraseRef.current) return;
    event.preventDefault();
    drawingRef.current = true;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Ignore */ }
    const point = getPointerPosition(event);
    if (!point) return;
    lastPointRef.current = point;
    eraseAt(point.x, point.y);
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) drawBacteria(ctx, performance.now());
    }
    checkEraseCompletion(true);
  };

  const handlePointerMove = (event) => {
    if (!drawingRef.current || !canEraseRef.current) return;
    event.preventDefault();
    const point = getPointerPosition(event);
    if (!point) return;
    eraseBetweenPoints(lastPointRef.current, point);
    lastPointRef.current = point;
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) drawBacteria(ctx, performance.now());
    }
    checkEraseCompletion();
  };

  const handlePointerUp = (event) => {
    drawingRef.current = false;
    lastPointRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch { /* Ignore */ }
    checkEraseCompletion(true);
  };

  const resetAnimation = () => {
    clearTimeout(logoTimerRef.current);
    hasErasedRef.current = false;
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    drawingRef.current = false;
    lastPointRef.current = null;
    lastCheckRef.current = 0;
    canEraseRef.current = false;
    bacteriaRef.current = createBacteria();
    phaseRef.current = "emerging";
    setPhase("emerging");
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext("2d");
      if (ctx) {
        const { width, height } = getCanvasSize();
        ctx.clearRect(0, 0, width, height);
      }
    }
    const eraseCanvas = eraseCanvasRef.current;
    if (eraseCanvas) {
      const eraseCtx = eraseCanvas.getContext("2d");
      if (eraseCtx) eraseCtx.clearRect(0, 0, eraseCanvas.width, eraseCanvas.height);
    }
    requestAnimationFrame(() => startAnimation());
  };

  useEffect(() => {
    mountedRef.current = true;
    const image = new Image();
    const stomach = new Image();
    image.onload = () => {
      if (!mountedRef.current) return;
      bacteriaImgRef.current = image;
      if (stomachImgRef.current?.complete) requestAnimationFrame(startAnimation);
    };
    image.onerror = () => console.error("Failed to load bacteria image:", bacteriaImage);
    stomach.onload = () => {
      if (!mountedRef.current) return;
      stomachImgRef.current = stomach;
      if (bacteriaImgRef.current) requestAnimationFrame(startAnimation);
    };
    stomach.onerror = () => console.error("Failed to load stomach image:", stomachImage);
    const logoPreload = new Image();
    logoPreload.src = voltaprazLogo;
    image.src = bacteriaImage;
    stomach.src = stomachImage;
    return () => {
      mountedRef.current = false;
      clearTimeout(logoTimerRef.current);
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, []);

  useEffect(() => {
    let lock = null;
    const requestLock = async () => {
      try {
        if ("wakeLock" in navigator && document.visibilityState === "visible") {
          lock = await navigator.wakeLock.request("screen");
        }
      } catch { /* Ignore */ }
    };
    requestLock();
    document.addEventListener("visibilitychange", requestLock);
    return () => {
      document.removeEventListener("visibilitychange", requestLock);
      if (lock) lock.release().catch(() => {});
    };
  }, []);

  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const oldMask = eraseCanvasRef.current;
      const snapshot = document.createElement("canvas");
      if (oldMask && oldMask.width) {
        snapshot.width = oldMask.width;
        snapshot.height = oldMask.height;
        snapshot.getContext("2d").drawImage(oldMask, 0, 0);
      }
      setupCanvas();
      const maskCtx = setupEraseCanvas();
      if (maskCtx && snapshot.width) {
        const { width, height } = getCanvasSize();
        maskCtx.drawImage(snapshot, 0, 0, width, height);
      }
      if (phaseRef.current !== "logo" && phaseRef.current !== "waiting") {
        const ctx = canvas.getContext("2d");
        if (ctx) drawBacteria(ctx, performance.now());
      }
    };
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
    };
  }, []);

  useEffect(() => {
    const isTouchDevice = () => window.matchMedia("(pointer: coarse)").matches;
    const landscapeQuery = window.matchMedia("(orientation: landscape)");
    let userExited = false;
    const goFullscreen = async () => {
      if (!isTouchDevice() || !landscapeQuery.matches || userExited) return;
      if (document.fullscreenElement || document.webkitFullscreenElement) return;
      const el = document.documentElement;
      const request = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!request) return;
      try {
        await request.call(el);
        await screen.orientation?.lock?.("landscape");
      } catch { /* Ignore */ }
    };
    const handleFullscreenChange = () => {
      const isFullscreen = document.fullscreenElement || document.webkitFullscreenElement;
      if (!isFullscreen && landscapeQuery.matches) userExited = true;
    };
    const handleOrientation = () => {
      if (!landscapeQuery.matches) userExited = false;
      else goFullscreen();
    };
    goFullscreen();
    landscapeQuery.addEventListener("change", handleOrientation);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    window.addEventListener("pointerup", goFullscreen);
    return () => {
      landscapeQuery.removeEventListener("change", handleOrientation);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
      window.removeEventListener("pointerup", goFullscreen);
    };
  }, []);

  return (
    <div className="animation-screen" >
      <img className={`stomach-background ${phase === "waiting" || phase === "logo" ? "stomach-hidden" : ""}`} src={stomachImage} alt="" draggable="false" />
      <canvas
        ref={canvasRef}
        className={`bacteria-canvas ${phase === "logo" ? "finished" : ""}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />
      <button type="button" className="reset-button" onClick={resetAnimation} aria-label="Reset animation">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 12a9 9 0 1 0 3-6.7" />
          <path d="M3 4v6h6" />
        </svg>
      </button>
      {phase === "logo" && (
        <div className="logo-screen fade-in" role="alert" backgroundcolor="#fff">
          <img src={voltaprazLogo} alt="Voltapraz" className="voltapraz-logo" />
        </div>
      )}
      <div className="rotate-screen" role="alert">
        <svg width="72" height="72" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="7" y="2" width="10" height="20" rx="2" />
          <path d="M11 18h2" />
        </svg>
        <p>Please rotate your device to landscape mode</p>
      </div>
    </div>
  );
}

export default App;
