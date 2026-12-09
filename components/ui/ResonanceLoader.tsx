"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

type Dot = {
  x: number;
  y: number;
  size: number;
  maskAlpha: number;
  phase: number;
};

const DEFAULT_DOT_COLOR = "255, 255, 255";
const DEFAULT_DOT_ALPHA = 0.32;

interface ResonanceLoaderProps {
  className?: string;
  label?: string;
  frameRate?: number;
  showLabel?: boolean;
}

function buildDots(width: number, height: number) {
  const spacing = 12;
  const baseDotSize = 0.5;
  const centerScale = 1.5;
  const edgeFade = 2.2;
  const rippleFreq = 0.012;
  const cols = Math.ceil(width / spacing) + 2;
  const rows = Math.ceil(height / spacing) + 2;
  const offsetX = (width - (cols - 1) * spacing) / 2;
  const offsetY = (height - (rows - 1) * spacing) / 2;
  const centerX = width / 2;
  const centerY = height / 2;
  const maxDist = Math.max(width, height) / 1.5;
  const dots: Dot[] = [];

  for (let i = 0; i < cols; i += 1) {
    for (let j = 0; j < rows; j += 1) {
      const x = offsetX + i * spacing;
      const y = offsetY + j * spacing;
      const dx = x - centerX;
      const dy = y - centerY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const normalizedDist = Math.min(1, dist / maxDist);
      const sizeModifier =
        1 + centerScale * Math.max(0, 1 - Math.pow(normalizedDist, 0.8));
      const maskAlpha = Math.max(0, 1 - Math.pow(normalizedDist, edgeFade));

      dots.push({
        x,
        y,
        size: baseDotSize * sizeModifier,
        maskAlpha,
        phase: -dist * rippleFreq,
      });
    }
  }

  return dots;
}

export default function ResonanceLoader({
  className,
  label = "Generating",
  frameRate = 30,
  showLabel = true,
}: ResonanceLoaderProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dotsRef = useRef<Dot[]>([]);
  const dotColorRef = useRef(DEFAULT_DOT_COLOR);
  const dotAlphaRef = useRef(DEFAULT_DOT_ALPHA);
  const sizeRef = useRef({ width: 0, height: 0 });
  const animationFrameRef = useRef<number>();
  const startTimeRef = useRef(0);
  const lastFrameTimeRef = useRef(0);
  const isVisibleRef = useRef(true);
  const reducedMotionRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) {
      return;
    }

    const frameInterval = 1000 / frameRate;
    const reduceMotionQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );
    reducedMotionRef.current = reduceMotionQuery.matches;
    startTimeRef.current = performance.now();

    const drawFrame = (now: number) => {
      const { width, height } = sizeRef.current;
      if (width <= 0 || height <= 0) {
        return;
      }

      const time = reducedMotionRef.current
        ? 0
        : ((now - startTimeRef.current) / 1000) * 2.9;
      const waveEasing = 2.9;

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = `rgba(${dotColorRef.current}, ${dotAlphaRef.current})`;

      for (const dot of dotsRef.current) {
        const wave = Math.sin(dot.phase + time);
        const normalizedWave = (wave + 1) / 2;
        const easedWave = Math.pow(normalizedWave, waveEasing);
        const finalOpacity = easedWave * dot.maskAlpha;

        ctx.globalAlpha = Math.max(0.01, Math.min(1, finalOpacity));
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, dot.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
    };

    const scheduleFrame = () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      if (reducedMotionRef.current || !isVisibleRef.current) {
        drawFrame(performance.now());
        animationFrameRef.current = undefined;
        return;
      }

      const animate = (now: number) => {
        if (now - lastFrameTimeRef.current >= frameInterval) {
          lastFrameTimeRef.current = now;
          drawFrame(now);
        }

        animationFrameRef.current = requestAnimationFrame(animate);
      };

      animationFrameRef.current = requestAnimationFrame(animate);
    };

    const resize = (entries: ResizeObserverEntry[]) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }

      const { width, height } = entry.contentRect;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
      dotColorRef.current =
        window
          .getComputedStyle(canvas)
          .getPropertyValue("--resonance-loader-dot-rgb")
          .trim() || DEFAULT_DOT_COLOR;
      const dotAlpha = Number(
        window
          .getComputedStyle(canvas)
          .getPropertyValue("--resonance-loader-dot-alpha")
          .trim()
      );
      dotAlphaRef.current =
        Number.isFinite(dotAlpha) && dotAlpha >= 0 && dotAlpha <= 1
          ? dotAlpha
          : DEFAULT_DOT_ALPHA;
      sizeRef.current = { width, height };
      dotsRef.current = buildDots(width, height);
      canvas.width = Math.max(1, Math.floor(width * pixelRatio));
      canvas.height = Math.max(1, Math.floor(height * pixelRatio));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.resetTransform();
      ctx.scale(pixelRatio, pixelRatio);
      scheduleFrame();
    };

    const handleVisibilityChange = () => {
      isVisibleRef.current = document.visibilityState === "visible";
      scheduleFrame();
    };

    const handleReducedMotionChange = (event: MediaQueryListEvent) => {
      reducedMotionRef.current = event.matches;
      scheduleFrame();
    };

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    reduceMotionQuery.addEventListener("change", handleReducedMotionChange);
    scheduleFrame();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
      resizeObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      reduceMotionQuery.removeEventListener(
        "change",
        handleReducedMotionChange
      );
    };
  }, [frameRate]);

  return (
    <div
      aria-label={label}
      className={cn(
        "relative flex h-full w-full items-center justify-center overflow-hidden bg-[var(--resonance-loader-bg)]",
        className
      )}
      role="status"
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 block h-full w-full"
      />
      {showLabel ? (
        <div className="pointer-events-none relative z-10 flex flex-col items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--resonance-loader-text)] motion-safe:animate-pulse">
            {label}
          </span>
        </div>
      ) : null}
    </div>
  );
}
