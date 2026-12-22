import { useEffect, useRef } from "react";

// Temporarily silence this tab without changing the shared track or the user's playback preference.
export function useQuietMusic(active: boolean) {
  const clip = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    if (!active) return;
    const playing = clip.current;
    const audio = document.getElementById(
      "site-music",
    ) as HTMLAudioElement | null;
    const wasMuted = audio?.muted ?? false;
    if (audio) audio.muted = true;
    return () => {
      // A detached HTML audio element can keep playing when switching roles or leaving the game.
      playing?.pause();
      if (audio) audio.muted = wasMuted;
    };
  }, [active]);
  return clip;
}
