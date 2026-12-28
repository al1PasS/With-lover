import { useEffect, useRef, useState } from "react";

export const loadControls = () => import("./glassControls");

// A phone can report eight cores but still struggle to paint the page.
// Share one short sample of real frames across controls, without a polling loop.
let mobileSample: Promise<boolean> | undefined;
function sampleFrames() {
  return new Promise<boolean>((resolve) => {
    let previous = 0,
      frames = 0,
      slow = 0;
    const next = (time: number) => {
      if (previous && time - previous > 34) slow++;
      previous = time;
      if (slow >= 3 || ++frames >= 13) resolve(slow < 3);
      else requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  });
}

async function allowGlass() {
  const device = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean };
  };
  if (
    device.connection?.saveData ||
    typeof ResizeObserver === "undefined" ||
    typeof IntersectionObserver === "undefined" ||
    matchMedia(
      "(prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce), (forced-colors: active)",
    ).matches
  )
    return false;

  if (!matchMedia("(pointer: coarse), (max-width: 767px)").matches) return true;
  // Missing hardware information alone shouldn't exclude iOS.
  if (
    (device.deviceMemory && device.deviceMemory <= 4) ||
    (device.hardwareConcurrency && device.hardwareConcurrency <= 4)
  )
    return false;
  return (mobileSample ??= sampleFrames());
}

// Paint an operable control first. Never replace it underneath a tap or keyboard
// focus, even if the optional chunk finishes loading during the interaction.
export function useGlass<T>(load: () => Promise<T>, ready = true, delay = 60) {
  const [glass, setGlass] = useState<T>();
  const interacted = useRef(false);
  const keepFallback = () => {
    interacted.current = true;
  };

  useEffect(() => {
    if (!ready || glass || interacted.current) return;
    let cancelled = false;
    let idle: number | undefined;
    let timer: number | undefined;
    // A browser can report idle time between scroll frames. Wait for the
    // gesture to finish both before loading and before mounting the lens.
    let afterScroll = 0;
    const scrolling = () => {
      afterScroll = performance.now() + 150 + delay;
    };
    const stopWatching = () => window.removeEventListener("scroll", scrolling);
    const whenStill = (run: () => void) => {
      if (cancelled || interacted.current) return stopWatching();
      const wait = afterScroll - performance.now();
      if (wait > 0) timer = window.setTimeout(() => whenStill(run), wait);
      else run();
    };
    const enhance = () => {
      whenStill(() => {
        void load().then((component) => {
          whenStill(() => {
            stopWatching();
            setGlass(() => component);
          });
        }, stopWatching);
      });
    };
    const schedule = () => {
      if (typeof requestIdleCallback === "function")
        idle = requestIdleCallback(enhance);
      else enhance();
    };
    const frame = requestAnimationFrame(async () => {
      if (!(await allowGlass()) || cancelled || interacted.current) return;
      window.addEventListener("scroll", scrolling, { passive: true });
      timer = window.setTimeout(schedule, delay);
    });
    return () => {
      cancelled = true;
      stopWatching();
      cancelAnimationFrame(frame);
      if (idle !== undefined) cancelIdleCallback(idle);
      clearTimeout(timer);
    };
  }, [load, ready, delay, glass]);
  return { glass, keepFallback };
}
