import { useCallback, useEffect, useRef, useState } from "react";
import { pickReplaySong } from "./miguri-replay-music";
import type { MiguriGroupId } from "./replay-source";

const preference = "replay.musicMuted";

export function useReplayMusic(group: MiguriGroupId | undefined, suspended: boolean, last: boolean) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [muted, setMuted] = useState(() => {
    try { return localStorage.getItem(preference) === "1"; } catch { return false; }
  });
  const [blocked, setBlocked] = useState(false);
  const attempt = useRef(0);

  // One track per viewing. Waiting for the deck avoids playing the fallback group's music.
  useEffect(() => {
    if (!group) return;
    const player = new Audio();
    player.preload = "none";
    player.src = "/audio/replay-v1/" + pickReplaySong(group).file + ".m4a";
    audio.current = player;
    setBlocked(false);
    return () => {
      attempt.current++;
      audio.current = null;
      player.pause();
      player.removeAttribute("src");
      player.load();
    };
  }, [group]);

  const play = useCallback(() => {
    const player = audio.current;
    if (!player || !player.paused || document.hidden) return;
    const id = ++attempt.current;
    if (player.error) player.load();
    void player.play().catch(() => {
      // Policy denials and failed downloads are retryable, not a saved mute choice.
      if (id === attempt.current) setBlocked(true);
    });
  }, []);

  useEffect(() => {
    const player = audio.current;
    if (!player) return;
    player.loop = !last;
    const sync = () => {
      if (suspended || muted || blocked || document.hidden) {
        attempt.current++;
        player.pause();
      } else if (!(last && player.ended)) {
        play();
      }
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [group, suspended, muted, blocked, last, play]);

  const restart = useCallback(() => {
    if (audio.current) audio.current.currentTime = 0;
  }, []);

  const silent = muted || blocked;
  const toggle = () => {
    setMuted(!silent);
    setBlocked(false);
    try { localStorage.setItem(preference, silent ? "0" : "1"); } catch { /* Session only. */ }
    // Retain the user gesture in Safari when autoplay was denied.
    if (silent && !suspended) play();
  };
  return { silent, toggle, restart };
}
