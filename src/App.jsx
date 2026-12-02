import { useEffect, useRef, useState } from "react";
import bacteriaImage from "./assets/bacteria.png";
import voltaprazLogo from "./assets/voltapraz-logo.png";
import stomachImage from "./assets/stomach.png";
import "./App.css";

const getDpr = () => Math.min(window.devicePixelRatio || 1, 2);

const STOMACH_PLAY_AREA = [
{x:.35,y:.18},{x:.53,y:.16},{x:.69,y:.19},{x:.81,y:.25},{x:.89,y:.34},{x:.91,y:.48},{x:.87,y:.62},{x:.79,y:.75},{x:.67,y:.84},{x:.52,y:.87},{x:.38,y:.84},{x:.25,y:.77},{x:.17,y:.67},{x:.13,y:.55},{x:.18,y:.47},{x:.29,y:.48},{x:.41,y:.50},{x:.54,y:.45},{x:.67,y:.38},{x:.80,y:.32},{x:.70,y:.27},{x:.56,y:.30},{x:.43,y:.38},{x:.31,y:.39},{x:.25,y:.31},{x:.29,y:.23}];
const isInsideStomach=(x,y)=>{let inside=false;for(let i=0,j=STOMACH_PLAY_AREA.length-1;i<STOMACH_PLAY_AREA.length;j=i++){const a=STOMACH_PLAY_AREA[i],b=STOMACH_PLAY_AREA[j];if((a.y>y)!==(b.y>y)&&x<((b.x-a.x)*(y-a.y))/(b.y-a.y)+a.x)inside=!inside;}return inside;};
function createBacteria(){const placed=[];return Array.from({length:36},(_,index)=>{let point=null;for(let attempt=0;attempt<800;attempt++){const c={x:.12+Math.random()*.8,y:.15+Math.random()*.74};if(!isInsideStomach(c.x,c.y)||placed.some(p=>Math.hypot(p.x-c.x,p.y-c.y)<.065))continue;point=c;break;}point ||= {x:.5,y:.6};placed.push(point);return {...point,id:index,size:48+Math.random()*38,currentScale:0,currentOpacity:0,rotation:(Math.random()-.5)*.035,scaleX:.92+Math.random()*.16,scaleY:.92+Math.random()*.16,shakeX:1.5+Math.random()*2,shakeY:1+Math.random()*1.5,shakeSpeedX:.0012+Math.random()*.001,shakeSpeedY:.001+Math.random()*.001,shakeOffset:Math.random()*Math.PI*2,delay:index*18+Math.random()*60};});}

function App() {
  const canvasRef =
    useRef(null);

  const phaseRef = useRef("loading");

  const bacteriaImgRef =
    useRef(null);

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
    useRef(createBacteria());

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

    ctx.save();
    ctx.beginPath();
    STOMACH_PLAY_AREA.forEach((point,index)=>{const px=point.x*width,py=point.y*height;if(index===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);});
    ctx.closePath();ctx.clip();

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
          width * bacteria.x;

        const baseY =
          height * bacteria.y;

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
      if (
        elapsed >= 100 &&
        !canEraseRef.current
      ) {
        canEraseRef.current =
          true;
      }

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
        if(finalCtx){drawBacteria(finalCtx,currentTime);initialVisiblePixelsRef.current=countVisibleBacteriaPixels();}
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
        createBacteria();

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
   * Load bacteria image.
   */
  useEffect(() => {
    mountedRef.current =
      true;

    const image =
      new Image();

    image.onload = () => {
      if (
        !mountedRef.current
      ) {
        return;
      }

      bacteriaImgRef.current =
        image;

      requestAnimationFrame(
        () => {
          startAnimation();
        }
      );
    };

    image.onerror = () => {
      console.error(
        "Failed to load bacteria image:",
        bacteriaImage
      );
    };

    const logoPreload = new Image();
    logoPreload.src = voltaprazLogo;

    image.src =
      bacteriaImage;

    return () => {
      mountedRef.current =
        false;

      clearTimeout(logoTimerRef.current);

      if (
        animationFrameRef.current
      ) {
        cancelAnimationFrame(
          animationFrameRef.current
        );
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
    <div className="animation-screen">\n      <img className="stomach-background" src={stomachImage} alt="" draggable="false" />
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