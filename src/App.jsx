import { useEffect, useRef, useState } from "react";
import bacteriaImage from "./assets/bacteria.png";
import voltaprazLogo from "./assets/voltapraz-logo.png";
import "./App.css";

const getDpr = () => Math.min(window.devicePixelRatio || 1, 2);

// Keep the canvas mask and bacteria aligned with the CSS stomach image zoom.
const getStomachZoom = (width) =>
  Math.min(1.7, Math.max(1.5, 1.5 + width * 0.00006));
const mapStomachX = (x, zoom) => 0.5 + (x - 0.5) * zoom;
// The visible image is shifted upward by 2vh; mirror that offset in canvas coordinates.
const mapStomachY = (y, zoom) => 0.5 + (y - 0.5) * zoom - 0.02;

// Safe playable area traced along the visible inner stomach lining.
// Coordinates are normalized to public/stomach.png (1536 x 1024),
// so the boundary scales with the stomach image at every viewport size.
const STOMACH_LUMEN_POLYGON = [
  // Extra clearance below the upper inner lining prevents sprites touching it.
  [0.43, 0.21], [0.50, 0.24], [0.60, 0.25], [0.72, 0.24],
  [0.82, 0.27], [0.89, 0.33], [0.92, 0.41], [0.92, 0.50],
  [0.89, 0.62], [0.84, 0.72], [0.77, 0.79], [0.67, 0.84],
  [0.55, 0.86], [0.43, 0.82], [0.32, 0.77], [0.24, 0.70],
  [0.18, 0.62], [0.14, 0.54], [0.13, 0.48], [0.16, 0.44],
  [0.22, 0.42], [0.30, 0.44], [0.36, 0.43], [0.40, 0.39],
];

const isPointInStomachLumen = (x, y) => {
  let inside = false;
  for (let i = 0, j = STOMACH_LUMEN_POLYGON.length - 1; i < STOMACH_LUMEN_POLYGON.length; j = i++) {
    const [xi, yi] = STOMACH_LUMEN_POLYGON[i];
    const [xj, yj] = STOMACH_LUMEN_POLYGON[j];
    const crosses = (yi > y) !== (yj > y) &&
      x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
};

// Check a grid covering the complete bacteria image footprint, not just
// its centre. This includes the flagella and leaves a small safety margin.
const isInsideStomach = (mask, x, y, radiusX, radiusY) => {
  if (!mask) return false;
  const gridSteps = 6;
  for (let row = 0; row <= gridSteps; row++) {
    for (let col = 0; col <= gridSteps; col++) {
      const sampleX = x + ((col / gridSteps) * 2 - 1) * radiusX;
      const sampleY = y + ((row / gridSteps) * 2 - 1) * radiusY;
      if (!isPointInStomachLumen(sampleX, sampleY)) return false;
      const px = Math.round(sampleX * (mask.width - 1));
      const py = Math.round(sampleY * (mask.height - 1));
      if (px < 0 || py < 0 || px >= mask.width || py >= mask.height) return false;
      if (mask.data[(py * mask.width + px) * 4 + 3] < 80) return false;
    }
  }
  return true;
};

// Seven fixed bacteria placements based on the user's latest reference crops.
// Coordinates are normalized to the stomach image/canvas.
// flipX: -1 mirrors the sprite horizontally so it faces the other way.
const FIXED_BACTERIA_SPOTS = [
  // Left side: two bacteria at different scales and angles.
  { x: 0.325, y: 0.585, size: 120, rotation: 0.2,  flipX: -1 },
  { x: 0.405, y: 0.735, size: 183, rotation: -0.022, flipX: 1 },

  // Right side: large lower bacterium and a smaller upper bacterium.
  { x: 0.625, y: 0.585, size: 228, rotation: -0.42,  flipX: 1 },
  { x: 0.75,  y: 0.48,  size: 152, rotation: -0.68,  flipX: 1 },

  // Upper-middle: three smaller bacteria with varied orientations.
  { x: 0.505, y: 0.365, size: 81,  rotation: -0.001,  flipX: -1 },
  { x: 0.515, y: 0.455, size: 87,  rotation: 0.42,   flipX: -1 },
  { x: 0.610, y: 0.365, size: 108,  rotation: -0.48,  flipX: 1 },
];

// Additional bacteria use fixed normalized coordinates, so their positions
// stay consistent across resets. Smaller sprites sit farther back; larger
// sprites sit lower in the stomach to create a foreground-to-background depth cue.
const EXTRA_BACTERIA_SPOTS = [
  { x: 0.245, y: 0.535, size: 98, rotation: 0.28, flipX: 1 },
  { x: 0.705, y: 0.705, size: 104, rotation: -0.32, flipX: -1 },
  { x: 0.47, y: 0.59, size: 88, rotation: 0.16, flipX: 1 },

  // Far background: smaller bacteria.
  { x: 0.565, y: 0.405, size: 58, rotation: -0.22, flipX: -1 },
  { x: 0.385, y: 0.535, size: 66, rotation: 0.34, flipX: 1 },

  // Middle distance.
  { x: 0.555, y: 0.665, size: 94, rotation: -0.18, flipX: 1 },

  // Foreground: larger bacteria.
  { x: 0.535, y: 0.765, size: 138, rotation: 0.12, flipX: -1 },
];

const getExtraBacteriaSpots = (mask, scale, width, height, existingSpots, bacteriaImage) => {
  if (!mask || !bacteriaImage) return [];

  const aspect = bacteriaImage.height / bacteriaImage.width;
  const zoom = getStomachZoom(width);

  const overlaps = (candidate) => {
    const candidateX = mapStomachX(candidate.x, zoom);
    const candidateY = mapStomachY(candidate.y, zoom);
    const candidateRadiusX = (candidate.size * scale) / (2 * width);
    const candidateRadiusY = (candidate.size * scale * aspect) / (2 * height);

    return existingSpots.some((other) => {
      const otherX = mapStomachX(other.x, zoom);
      const otherY = mapStomachY(other.y, zoom);
      const otherRadiusX = (other.size * scale) / (2 * width);
      const otherRadiusY = (other.size * scale * aspect) / (2 * height);
      const separationX = (candidateRadiusX + otherRadiusX) * 1.2;
      const separationY = (candidateRadiusY + otherRadiusY) * 1.2;
      const dx = (candidateX - otherX) / separationX;
      const dy = (candidateY - otherY) / separationY;
      return dx * dx + dy * dy < 1;
    });
  };

  // Validate candidates in order and include already accepted extras in the
  // overlap check, so the new placements do not collide with one another.
  const acceptedSpots = [];
  for (const spot of EXTRA_BACTERIA_SPOTS) {
    const radiusX = (spot.size * scale) / (2 * width);
    const radiusY = (spot.size * scale * aspect) / (2 * height);
    const mappedX = mapStomachX(spot.x, zoom);
    const mappedY = mapStomachY(spot.y, zoom);

    if (
      isInsideStomach(mask, mappedX, mappedY, radiusX, radiusY) &&
      !overlaps(spot) &&
      !acceptedSpots.some((other) => {
        const candidateX = mapStomachX(spot.x, zoom);
        const candidateY = mapStomachY(spot.y, zoom);
        const otherX = mapStomachX(other.x, zoom);
        const otherY = mapStomachY(other.y, zoom);
        const otherRadiusX = (other.size * scale) / (2 * width);
        const otherRadiusY = (other.size * scale * aspect) / (2 * height);
        const separationX = (radiusX + otherRadiusX) * 1.2;
        const separationY = (radiusY + otherRadiusY) * 1.2;
        const dx = (candidateX - otherX) / separationX;
        const dy = (candidateY - otherY) / separationY;
        return dx * dx + dy * dy < 1;
      })
    ) {
      acceptedSpots.push(spot);
    }
  }

  return acceptedSpots;
};

// Scale bacteria against both viewport dimensions so their proportions
// remain consistent on wide monitors, tablets, and short landscape screens.
const getBacteriaScale = (width, height) =>
  Math.min(width / 1200, height / 800);

function createBacteria(mask, bacteriaImage, width, height) {
  if (!mask || !bacteriaImage) return [];

  const scale = getBacteriaScale(width, height);
  const extraSpots = getExtraBacteriaSpots(
    mask,
    scale,
    width,
    height,
    FIXED_BACTERIA_SPOTS,
    bacteriaImage
  );
  const allSpots = [...FIXED_BACTERIA_SPOTS, ...extraSpots];

  return allSpots.map((spot, index) => ({
    ...spot,
    id: index,
    baseSize: spot.size,
    size: spot.size * scale,
    currentScale: 0,
    currentOpacity: 0,
    scaleX: 1,
    scaleY: 1,
    shakeX: 0.45,
    shakeY: 0.35,
    shakeSpeedX: 0.00055,
    shakeSpeedY: 0.00048,
    shakeOffset: index * 1.13,
    delay: index * 75,
  }));
}

function App() {
  const canvasRef =
    useRef(null);

  const phaseRef = useRef("loading");

  const bacteriaImgRef =
    useRef(null);

  const stomachMaskRef = useRef(null);

  /*
   * IMPORTANT:
   *
   * This is a real offscreen canvas.
   * It is NOT rendered in the DOM.
   */

  const eraseCanvasRef =
    useRef(null);

  const sampleCanvasRef = useRef(null);
  const initialVisiblePixelsRef = useRef(0);
  const hasErasedRef = useRef(false);
  const logoTimerRef = useRef(null);

  const animationFrameRef =
    useRef(null);

  const drawingRef =
    useRef(false);

  const lastPointRef =
    useRef(null);

  const canEraseRef =
    useRef(false);

  const mountedRef =
    useRef(true);

  const lastCheckRef =
    useRef(0);

  const bacteriaRef =
    useRef([]);

  const [phase, setPhase] =
    useState("loading");

  /*
   * Get actual displayed canvas size.
   */
  const getCanvasSize = () => {
    const canvas =
      canvasRef.current;

    if (!canvas) {
      return {
        width: window.innerWidth,
        height: window.innerHeight,
      };
    }

    const rect =
      canvas.getBoundingClientRect();

    return {
      width: rect.width,
      height: rect.height,
    };
  };

  /*
   * Setup main canvas.
   */
  const setupCanvas = () => {
    const canvas =
      canvasRef.current;

    if (!canvas) {
      return null;
    }

    const rect =
      canvas.getBoundingClientRect();

    const width =
      Math.max(1, rect.width);

    const height =
      Math.max(1, rect.height);

    const dpr =
      getDpr();

    canvas.width =
      Math.round(width * dpr);

    canvas.height =
      Math.round(height * dpr);

    const ctx =
      canvas.getContext("2d", {
        alpha: true,
      });

    if (!ctx) {
      return null;
    }

    ctx.setTransform(
      dpr,
      0,
      0,
      dpr,
      0,
      0
    );

    ctx.imageSmoothingEnabled =
      true;

    return ctx;
  };

  /*
   * Create / resize the offscreen
   * erase mask.
   */
  const setupEraseCanvas = () => {
    const canvas =
      canvasRef.current;

    if (!canvas) {
      return null;
    }

    let eraseCanvas =
      eraseCanvasRef.current;

    if (!eraseCanvas) {
      eraseCanvas =
        document.createElement(
          "canvas"
        );

      eraseCanvasRef.current =
        eraseCanvas;
    }

    const rect =
      canvas.getBoundingClientRect();

    const width =
      Math.max(1, rect.width);

    const height =
      Math.max(1, rect.height);

    const dpr =
      getDpr();

    eraseCanvas.width =
      Math.round(width * dpr);

    eraseCanvas.height =
      Math.round(height * dpr);

    const ctx =
      eraseCanvas.getContext("2d", {
        alpha: true,
      });

    if (!ctx) {
      return null;
    }

    ctx.setTransform(
      dpr,
      0,
      0,
      dpr,
      0,
      0
    );

    ctx.clearRect(
      0,
      0,
      width,
      height
    );

    return ctx;
  };

  /*
   * Draw all bacteria.
   */
  const drawBacteria = (
    ctx,
    currentTime = 0
  ) => {
    const bacteriaImg =
      bacteriaImgRef.current;

    if (!bacteriaImg) {
      return;
    }

    const {
      width,
      height,
    } = getCanvasSize();

    /*
     * Clear only the visible
     * bacteria canvas.
     */
    ctx.clearRect(
      0,
      0,
      width,
      height
    );

    const stomachZoom = getStomachZoom(width);

    ctx.save();
    ctx.beginPath();
    STOMACH_LUMEN_POLYGON.forEach(([x, y], index) => {
      const px = mapStomachX(x, stomachZoom) * width;
      const py = mapStomachY(y, stomachZoom) * height;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.clip();

    bacteriaRef.current.forEach(
      (bacteria) => {
        if (
          bacteria.currentScale <=
            0 ||
          bacteria.currentOpacity <=
            0
        ) {
          return;
        }

        const baseX =
          width * mapStomachX(bacteria.x, stomachZoom);

        const baseY =
          height * mapStomachY(bacteria.y, stomachZoom);

        /*
         * Very small movement.
         */
        const shakeX =
          Math.sin(
            currentTime *
              bacteria.shakeSpeedX +
              bacteria.shakeOffset
          ) *
          bacteria.shakeX;

        const shakeY =
          Math.cos(
            currentTime *
              bacteria.shakeSpeedY +
              bacteria.shakeOffset
          ) *
          bacteria.shakeY;

        const x =
          baseX + shakeX;

        const y =
          baseY + shakeY;

        const baseSize =
          bacteria.size *
          bacteria.currentScale;

        const drawWidth =
          baseSize *
          bacteria.scaleX;

        const drawHeight = drawWidth * (bacteriaImg.height / bacteriaImg.width) * bacteria.scaleY;

        ctx.save();

        ctx.translate(
          x,
          y
        );

        ctx.rotate(
          bacteria.rotation +
            Math.sin(
              currentTime * 0.001 +
                bacteria.shakeOffset
            ) *
              0.025
        );

        /*
         * Flip horizontally AFTER rotate so the sprite
         * faces the other way while keeping the same tilt.
         * flipX of -1 mirrors; 1 leaves it unchanged.
         */
        ctx.scale(bacteria.flipX ?? 1, 1);

        ctx.globalAlpha =
          bacteria.currentOpacity;

        ctx.drawImage(
          bacteriaImg,
          -drawWidth / 2,
          -drawHeight / 2,
          drawWidth,
          drawHeight
        );

        ctx.restore();
      }
    );

    // Clip the rendered sprites to the exact alpha silhouette of public/stomach.png.
    const stomachMask = stomachMaskRef.current;
    if (stomachMask) {
      ctx.save();
      ctx.globalCompositeOperation = "destination-in";
      const maskWidth = width * stomachZoom;
      const maskHeight = height * stomachZoom;
      ctx.drawImage(
        stomachMask.canvas,
        (width - maskWidth) / 2,
        (height - maskHeight) / 2 - height * 0.02,
        maskWidth,
        maskHeight
      );
      ctx.restore();
    }

    ctx.restore();

    /*
     * Apply erased areas.
     *
     * The erase canvas contains
     * only alpha information.
     */
    const eraseCanvas =
      eraseCanvasRef.current;

    if (eraseCanvas) {
      ctx.save();

      ctx.globalCompositeOperation =
        "destination-out";

      ctx.drawImage(
        eraseCanvas,
        0,
        0,
        width,
        height
      );

      ctx.restore();
    }
  };

  /*
   * Main entrance animation.
   */
  const startAnimation = () => {
    const canvas =
      canvasRef.current;

    const bacteriaImg =
      bacteriaImgRef.current;

    if (
      !canvas ||
      !bacteriaImg
    ) {
      return;
    }

    if (
      animationFrameRef.current
    ) {
      cancelAnimationFrame(
        animationFrameRef.current
      );

      animationFrameRef.current =
        null;
    }

    const ctx =
      setupCanvas();

    if (!ctx) {
      return;
    }

    setupEraseCanvas();

    canEraseRef.current =
      false;

    phaseRef.current =
      "emerging";

    setPhase("emerging");

    const startTime =
      performance.now();

    /*
     * Fast loading.
     */
    const entranceDuration =
      850;

    bacteriaRef.current.forEach(
      (bacteria, index) => {
        bacteria.currentScale =
          0;

        bacteria.currentOpacity =
          0;

        bacteria.delay =
          index * 18 +
          Math.random() * 60;
      }
    );

    const animate = (
      currentTime
    ) => {
      if (
        !mountedRef.current
      ) {
        return;
      }

      const elapsed =
        currentTime -
        startTime;

      /*
       * Finger can start erasing
       * almost immediately.
       */
      bacteriaRef.current.forEach(
        (bacteria) => {
          const localElapsed =
            elapsed -
            bacteria.delay;

          const popDuration =
            600;

          let progress =
            localElapsed /
            popDuration;

          if (progress <= 0) {
            bacteria.currentScale =
              0;

            bacteria.currentOpacity =
              0;

            return;
          }

          if (progress >= 1) {
            bacteria.currentScale =
              1;

            bacteria.currentOpacity =
              1;

            return;
          }

          progress =
            Math.max(
              0,
              Math.min(
                1,
                progress
              )
            );

          let scale;

          if (
            progress < 0.4
          ) {
            const p =
              progress / 0.4;

            const eased =
              1 -
              Math.pow(
                1 - p,
                4
              );

            scale =
              0.05 +
              eased * 1.12;
          } else {
            const p =
              (progress - 0.4) /
              0.6;

            const eased =
              1 -
              Math.pow(
                1 - p,
                3
              );

            scale =
              1.17 -
              eased * 0.17;
          }

          bacteria.currentScale =
            scale;

          bacteria.currentOpacity =
            Math.min(
              1,
              progress * 5
            );
        }
      );

      drawBacteria(
        ctx,
        currentTime
      );

      if (
        elapsed <
        entranceDuration
      ) {
        animationFrameRef.current =
          requestAnimationFrame(
            animate
          );
      } else {
        bacteriaRef.current.forEach(
          (bacteria) => {
            bacteria.currentScale =
              1;

            bacteria.currentOpacity =
              1;
          }
        );

        const finalCtx=canvas.getContext("2d");
        if(finalCtx){drawBacteria(finalCtx,currentTime);initialVisiblePixelsRef.current=countVisibleBacteriaPixels();}        canEraseRef.current = true;
        phaseRef.current =
          "interactive";

        setPhase(
          "interactive"
        );

        animationFrameRef.current =
          requestAnimationFrame(
            shakeAnimation
          );
      }
    };

    animationFrameRef.current =
      requestAnimationFrame(
        animate
      );
  };

  /*
   * Continue bacteria shaking.
   */
  const shakeAnimation = (
    currentTime
  ) => {
    if (
      !mountedRef.current
    ) {
      return;
    }

    const canvas =
      canvasRef.current;

    if (!canvas) {
      return;
    }

    const ctx =
      canvas.getContext("2d");

    if (!ctx) {
      return;
    }

    drawBacteria(
      ctx,
      currentTime
    );

    if (hasErasedRef.current) {
      checkEraseCompletion();

      // finishAnimation() may have just run; don't restart the loop
      if (
        phaseRef.current === "waiting" ||
        phaseRef.current === "logo"
      ) {
        return;
      }
    }

    animationFrameRef.current =
      requestAnimationFrame(
        shakeAnimation
      );
  };

  /*
   * Responsive finger brush.
   */
  const getBrushRadius = () => {
    const {
      width,
    } = getCanvasSize();

    return Math.max(
      42,
      Math.min(
        72,
        width * 0.058
      )
    );
  };

  /*
   * Erase from offscreen mask.
   *
   * IMPORTANT:
   * We use a SOLID circle.
   *
   * No blur.
   * No opacity gradient.
   */
  const eraseAt = (
    x,
    y
  ) => {
    const eraseCanvas =
      eraseCanvasRef.current;

    if (!eraseCanvas) {
      return;
    }

    hasErasedRef.current = true;

    const ctx =
      eraseCanvas.getContext(
        "2d"
      );

    if (!ctx) {
      return;
    }

    const radius =
      getBrushRadius();

    ctx.save();

    ctx.globalCompositeOperation =
      "source-over";

    /*
     * White is used only as an
     * opaque alpha mask.
     */
    ctx.fillStyle =
      "#ffffff";

    ctx.beginPath();

    ctx.arc(
      x,
      y,
      radius,
      0,
      Math.PI * 2
    );

    ctx.fill();

    ctx.restore();
  };

  /*
   * Fill gaps when finger moves fast.
   */
  const eraseBetweenPoints = (
    from,
    to
  ) => {
    if (!to) {
      return;
    }

    if (!from) {
      eraseAt(
        to.x,
        to.y
      );

      return;
    }

    const distance =
      Math.hypot(
        to.x - from.x,
        to.y - from.y
      );

    const step = 4;

    const steps =
      Math.max(
        1,
        Math.ceil(
          distance / step
        )
      );

    for (
      let i = 0;
      i <= steps;
      i++
    ) {
      const progress =
        i / steps;

      const x =
        from.x +
        (to.x - from.x) *
          progress;

      const y =
        from.y +
        (to.y - from.y) *
          progress;

      eraseAt(
        x,
        y
      );
    }
  };

  /*
   * Check if bacteria remain.
   */
  const countVisibleBacteriaPixels=()=>{const canvas=canvasRef.current;if(!canvas||!canvas.width)return 0;let sample=sampleCanvasRef.current;if(!sample){sample=document.createElement("canvas");sampleCanvasRef.current=sample;}const w=160,h=Math.max(1,Math.round(w*canvas.height/canvas.width));sample.width=w;sample.height=h;const sctx=sample.getContext("2d",{willReadFrequently:true});if(!sctx)return 0;try{sctx.clearRect(0,0,w,h);sctx.drawImage(canvas,0,0,w,h);const data=sctx.getImageData(0,0,w,h).data;let visible=0;for(let i=3;i<data.length;i+=4)if(data[i]>90)visible++;return visible;}catch(error){console.error("Canvas check error:",error);return 0;}};
  const checkCompletelyErased=()=>{const initial=initialVisiblePixelsRef.current;return initial>0&&countVisibleBacteriaPixels()<=initial*.3;};

  const finishAnimation = () => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    // Stop bacteria animation immediately
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    // Stop erasing
    drawingRef.current = false;
    lastPointRef.current = null;
    canEraseRef.current = false;

    // Completely clear bacteria from the canvas
    const ctx = canvas.getContext("2d");

    if (ctx) {
      const { width, height } = getCanvasSize();

      ctx.clearRect(
        0,
        0,
        width,
        height
      );
    }

    // Clear erase mask
    const eraseCanvas = eraseCanvasRef.current;

    if (eraseCanvas) {
      const eraseCtx = eraseCanvas.getContext("2d");

      if (eraseCtx) {
        eraseCtx.clearRect(
          0,
          0,
          eraseCanvas.width,
          eraseCanvas.height
        );
      }
    }

    // IMPORTANT:
    // Do NOT show the logo immediately.
    // Keep the screen empty for 300ms.
    phaseRef.current = "waiting";
    setPhase("waiting");

    clearTimeout(logoTimerRef.current);
    logoTimerRef.current = setTimeout(() => {
      if (!mountedRef.current) {
        return;
      }

      // Now show the existing logo.
      // Its CSS size and position are NOT changed.
      phaseRef.current = "logo";
      setPhase("logo");
    }, 300);
  };

  const checkEraseCompletion = (
    force = false
  ) => {
    if (
      !canEraseRef.current ||
      phaseRef.current ===
        "logo"
    ) {
      return;
    }

    const now =
      performance.now();

    if (
      !force &&
      now -
        lastCheckRef.current <
        80
    ) {
      return;
    }

    lastCheckRef.current =
      now;

    if (
      checkCompletelyErased()
    ) {
      finishAnimation();
    }
  };

  /*
   * Pointer position.
   */
  const getPointerPosition =
    (event) => {
      const canvas =
        canvasRef.current;

      if (!canvas) {
        return null;
      }

      const rect =
        canvas.getBoundingClientRect();

      return {
        x:
          event.clientX -
          rect.left,

        y:
          event.clientY -
          rect.top,
      };
    };

  /*
   * Start erasing.
   */
  const handlePointerDown =
    (event) => {
      if (
        !canEraseRef.current
      ) {
        return;
      }

      event.preventDefault();

      drawingRef.current =
        true;

      try {
        event.currentTarget.setPointerCapture(
          event.pointerId
        );
      } catch {
        // Ignore
      }

      const point =
        getPointerPosition(
          event
        );

      if (!point) {
        return;
      }

      lastPointRef.current =
        point;

      eraseAt(
        point.x,
        point.y
      );

      /*
       * Immediately redraw.
       */
      const canvas =
        canvasRef.current;

      if (canvas) {
        const ctx =
          canvas.getContext("2d");

        if (ctx) {
          drawBacteria(
            ctx,
            performance.now()
          );
        }
      }

      checkEraseCompletion(
        true
      );
    };

  /*
   * Continue erasing.
   */
  const handlePointerMove =
    (event) => {
      if (
        !drawingRef.current ||
        !canEraseRef.current
      ) {
        return;
      }

      event.preventDefault();

      const point =
        getPointerPosition(
          event
        );

      if (!point) {
        return;
      }

      eraseBetweenPoints(
        lastPointRef.current,
        point
      );

      lastPointRef.current =
        point;

      /*
       * Redraw immediately.
       */
      const canvas =
        canvasRef.current;

      if (canvas) {
        const ctx =
          canvas.getContext("2d");

        if (ctx) {
          drawBacteria(
            ctx,
            performance.now()
          );
        }
      }

      checkEraseCompletion();
    };

  /*
   * Stop erasing.
   */
  const handlePointerUp =
    (event) => {
      drawingRef.current =
        false;

      lastPointRef.current =
        null;

      try {
        if (
          event.currentTarget.hasPointerCapture(
            event.pointerId
          )
        ) {
          event.currentTarget.releasePointerCapture(
            event.pointerId
          );
        }
      } catch {
        // Ignore
      }

      checkEraseCompletion(
        true
      );
    };

  /*
   * Reset.
   */
  const resetAnimation =
    () => {
      clearTimeout(logoTimerRef.current);
      hasErasedRef.current = false;
      initialVisiblePixelsRef.current = 0;

      if (
        animationFrameRef.current
      ) {
        cancelAnimationFrame(
          animationFrameRef.current
        );

        animationFrameRef.current =
          null;
      }

      drawingRef.current =
        false;

      lastPointRef.current =
        null;

      lastCheckRef.current =
        0;

      canEraseRef.current =
        false;

      bacteriaRef.current =
        createBacteria(stomachMaskRef.current, bacteriaImgRef.current, getCanvasSize().width, getCanvasSize().height);

      phaseRef.current =
        "emerging";

      setPhase("emerging");

      /*
       * Clear main canvas.
       */
      const canvas =
        canvasRef.current;

      if (canvas) {
        const ctx =
          canvas.getContext("2d");

        if (ctx) {
          const {
            width,
            height,
          } = getCanvasSize();

          ctx.clearRect(
            0,
            0,
            width,
            height
          );
        }
      }

      /*
       * Clear erase mask.
       */
      const eraseCanvas =
        eraseCanvasRef.current;

      if (eraseCanvas) {
        const eraseCtx =
          eraseCanvas.getContext(
            "2d"
          );

        if (eraseCtx) {
          eraseCtx.clearRect(
            0,
            0,
            eraseCanvas.width,
            eraseCanvas.height
          );
        }
      }

      requestAnimationFrame(
        () => {
          startAnimation();
        }
      );
    };

  /*
   * Load the bacteria and the exact stomach image together.
   * The stomach's alpha channel becomes the spawn and render boundary.
   */
  useEffect(() => {
    mountedRef.current = true;

    const loadImage = (src) => new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = src;
    });

    Promise.all([loadImage(bacteriaImage), loadImage("/stomach.png")])
      .then(([bacteriaElement, stomachElement]) => {
        if (!mountedRef.current) return;

        const maskCanvas = document.createElement("canvas");
        maskCanvas.width = stomachElement.naturalWidth;
        maskCanvas.height = stomachElement.naturalHeight;
        const maskContext = maskCanvas.getContext("2d", { willReadFrequently: true });
        if (!maskContext) throw new Error("Unable to create stomach alpha mask");

        maskContext.drawImage(stomachElement, 0, 0);
        const imageData = maskContext.getImageData(0, 0, maskCanvas.width, maskCanvas.height);

        stomachMaskRef.current = {
          canvas: maskCanvas,
          data: imageData.data,
          width: maskCanvas.width,
          height: maskCanvas.height,
        };
        bacteriaImgRef.current = bacteriaElement;
        const { width, height } = getCanvasSize();
        bacteriaRef.current = createBacteria(stomachMaskRef.current, bacteriaElement, width, height);

        requestAnimationFrame(() => {
          if (mountedRef.current) startAnimation();
        });
      })
      .catch((error) => {
        console.error("Failed to load stomach or bacteria image:", error);
      });

    const logoPreload = new Image();
    logoPreload.src = voltaprazLogo;

    return () => {
      mountedRef.current = false;
      clearTimeout(logoTimerRef.current);
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

    useEffect(() => {
    let lock = null;

    const requestLock = async () => {
      try {
        if (
          "wakeLock" in navigator &&
          document.visibilityState === "visible"
        ) {
          lock = await navigator.wakeLock.request("screen");
        }
      } catch {
        // Ignore
      }
    };

    requestLock();
    document.addEventListener("visibilitychange", requestLock);

    return () => {
      document.removeEventListener("visibilitychange", requestLock);

      if (lock) {
        lock.release().catch(() => {});
      }
    };
  }, []);

  /*
   * Resize / orientation.
   */
  useEffect(() => {
    const handleResize =
      () => {
        const canvas =
          canvasRef.current;

        if (!canvas) {
          return;
        }

        /*
         * Keep the erased area when the size changes
         * (for example when entering fullscreen).
         */
        const oldMask = eraseCanvasRef.current;
        const snapshot = document.createElement("canvas");

        if (oldMask && oldMask.width) {
          snapshot.width = oldMask.width;
          snapshot.height = oldMask.height;
          snapshot.getContext("2d").drawImage(oldMask, 0, 0);
        }

        setupCanvas();

        const { width, height } = getCanvasSize();
        const bacteriaScale = getBacteriaScale(width, height);
        bacteriaRef.current.forEach((bacteria, index) => {
          bacteria.size = bacteria.baseSize * bacteriaScale;
        });

        const maskCtx = setupEraseCanvas();

        if (maskCtx && snapshot.width) {
          const { width, height } = getCanvasSize();
          maskCtx.drawImage(snapshot, 0, 0, width, height);
        }

        if (
          phaseRef.current !== "logo" &&
          phaseRef.current !== "waiting"
        ) {
          const ctx = canvas.getContext("2d");

          if (ctx) {
            drawBacteria(
              ctx,
              performance.now()
            );
          }
        }
      };

    window.addEventListener(
      "resize",
      handleResize
    );

    window.addEventListener(
      "orientationchange",
      handleResize
    );

    return () => {
      window.removeEventListener(
        "resize",
        handleResize
      );

      window.removeEventListener(
        "orientationchange",
        handleResize
      );
    };
  }, []);

  /*
   * Auto fullscreen in landscape.
   *
   * Browsers require a user gesture, so we try on load and rotation,
   * and also on the first tap/touch release while in landscape.
   *
   * We stop forcing fullscreen after the user explicitly exits it,
   * and only allow it again after a fresh portrait → landscape rotation.
   */
  useEffect(() => {
    const isTouchDevice = () =>
      window.matchMedia("(pointer: coarse)").matches;

    const landscapeQuery = window.matchMedia("(orientation: landscape)");

    let userExited = false;

    const goFullscreen = async () => {
      if (
        !isTouchDevice() ||
        !landscapeQuery.matches ||
        userExited
      ) {
        return;
      }

      if (
        document.fullscreenElement ||
        document.webkitFullscreenElement
      ) {
        return;
      }

      const el = document.documentElement;

      const request =
        el.requestFullscreen ||
        el.webkitRequestFullscreen;

      if (!request) {
        return;
      }

      try {
        await request.call(el);
        await screen.orientation?.lock?.("landscape");
      } catch {
        // Ignore
      }
    };

    const handleFullscreenChange = () => {
      const isFullscreen =
        document.fullscreenElement ||
        document.webkitFullscreenElement;

      // User left fullscreen while in landscape: respect it.
      if (!isFullscreen && landscapeQuery.matches) {
        userExited = true;
      }
    };

    const handleOrientation = () => {
      // Fresh rotation from portrait: allow fullscreen again.
      if (!landscapeQuery.matches) {
        userExited = false;
      } else {
        goFullscreen();
      }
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
    <div className="animation-screen">
      {phase !== "waiting" && phase !== "logo" && (
        <img className="stomach-background" src="/stomach.png" alt="" draggable="false" />
      )}
      <canvas
        ref={canvasRef}
        className={`bacteria-canvas ${
          phase === "logo"
            ? "finished"
            : ""
        }`}
        onPointerDown={
          handlePointerDown
        }
        onPointerMove={
          handlePointerMove
        }
        onPointerUp={
          handlePointerUp
        }
        onPointerCancel={
          handlePointerUp
        }
      />

      <button
        type="button"
        className="reset-button"
        onClick={
          resetAnimation
        }
        aria-label="Reset animation"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M3 12a9 9 0 1 0 3-6.7" />
          <path d="M3 4v6h6" />
        </svg>
      </button>

      {phase === "logo" && (
        <div className="logo-screen">
          <img
            src={voltaprazLogo}
            alt="Voltapraz"
            className="voltapraz-logo"
          />
        </div>
      )}

      <div className="rotate-screen" role="alert">
        <svg
          width="72"
          height="72"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="7" y="2" width="10" height="20" rx="2" />
          <path d="M11 18h2" />
        </svg>

        <p>Please rotate your device to landscape mode</p>
      </div>
    </div>
  );
}

export default App;