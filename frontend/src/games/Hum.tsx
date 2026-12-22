import { useEffect, useState } from "react";
import {
  Microphone,
  PaperPlaneTilt,
  Stop,
  ArrowClockwise,
} from "@phosphor-icons/react";
import { useVoiceRecording } from "../voice";
import { prepareClip, timeLimit } from "./recording";
import { normalizeGuess } from "./rules";
import { SongScene } from "./Art";
import { useQuietMusic } from "./useQuietMusic";

export default function Hum({
  busy,
  send,
  active,
}: {
  busy: boolean;
  active: boolean;
  send: (answer: string, media: string, hint: string) => void;
}) {
  const voice = useVoiceRecording({
    limitSeconds: timeLimit,
    prepare: prepareClip,
  });
  const [answer, setAnswer] = useState("");
  const [hint, setHint] = useState("");
  const [remaining, setRemaining] = useState(timeLimit);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const recording = voice.stage === "recording";
  const waiting = voice.stage === "requesting" || voice.stage === "preparing";
  const preview = useQuietMusic(recording || playing);
  useEffect(() => {
    if (!active) {
      preview.current?.pause();
      if (voice.stage === "requesting") voice.cancel();
      if (recording) void voice.toggle();
    }
  }, [active]);
  useEffect(() => {
    if (!recording) return;
    const start = performance.now();
    const timer = window.setInterval(
      () =>
        setRemaining(
          Math.max(
            0,
            timeLimit - Math.floor((performance.now() - start) / 1000),
          ),
        ),
      150,
    );
    function onHide() {
      if (document.hidden) void voice.toggle();
    }
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [recording]);
  return (
    <div className="pair-hum">
      <div className="pair-song-art">
        <SongScene />
      </div>
      <h2>哼一段你们听过的歌</h2>
      <p>只填歌名，别加歌手。对方猜错一次后能看到提示。</p>
      <div className="pair-fields">
        <label>
          歌名
          <input
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            maxLength={80}
            placeholder="给对方猜的歌"
            disabled={busy}
          />
        </label>
        <label>
          提示（选填）
          <input
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            maxLength={60}
            placeholder="比如，第一次旅行时听过"
            disabled={busy}
          />
        </label>
      </div>
      <div className={"pair-mic" + (recording ? " recording" : "")}>
        <button
          className={voice.audio ? "" : "primary"}
          disabled={busy || waiting}
          onClick={() => {
            if (!recording) {
              setPlaying(false);
              setReady(false);
              setRemaining(timeLimit);
              preview.current?.pause();
            }
            void voice.toggle();
          }}
        >
          {recording ? (
            <>
              <Stop weight="fill" />
              结束录音 · {remaining} 秒
            </>
          ) : voice.stage === "requesting" ? (
            "等待麦克风授权…"
          ) : voice.stage === "preparing" ? (
            "正在处理录音…"
          ) : voice.audio ? (
            <>
              <ArrowClockwise />
              重新录制
            </>
          ) : (
            <>
              <Microphone weight="fill" />
              开始录音
            </>
          )}
        </button>
        {recording && (
          <progress
            aria-label="剩余录音时间"
            max={timeLimit}
            value={remaining}
          />
        )}
        {voice.audio && !waiting && (
          <>
            <audio
              ref={preview}
              controls
              preload="metadata"
              aria-label="试听哼歌"
              src={voice.audio}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onLoadedMetadata={() => setReady(true)}
              onError={() => {
                setPlaying(false);
                voice.invalidPreview();
              }}
            />
            <button
              className="primary"
              disabled={!ready || !normalizeGuess(answer) || busy}
              onClick={() => {
                preview.current?.pause();
                send(answer.trim(), voice.audio.split(",")[1], hint.trim());
              }}
            >
              <PaperPlaneTilt />
              {busy ? "发送中…" : "发送哼歌"}
            </button>
          </>
        )}
      </div>
      {voice.error && (
        <p className="arc-error" role="alert">
          {voice.error}
        </p>
      )}
      <p className="pair-foot">
        最多录 10 秒，录完可试听。发送后仅你们两人能听，结算后清除录音。
      </p>
    </div>
  );
}
