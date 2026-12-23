import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowClockwise,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Pause,
  Play,
} from "@phosphor-icons/react";
import {
  directions,
  startMatch,
  stepSnake,
  stepSpace,
  type Match,
} from "./action";
import { drawGame } from "./drawGame";
import { runId, finishAction } from "./gamesApi";
import type { ActionGame } from "./rules";

const arrows = [ArrowRight, ArrowDown, ArrowLeft, ArrowUp];
const keys = [
  "arrowright",
  "arrowdown",
  "arrowleft",
  "arrowup",
  "d",
  "s",
  "a",
  "w",
];
type Phase = "ready" | "playing" | "paused" | "finished";

function newSession(game: ActionGame) {
  const id = runId();
  return { id, inputs: "", state: startMatch(game, id) };
}
function stats(state: Match) {
  return {
    score: state.score,
    wave:
      state.game === "space" ? Math.max(1, Math.ceil(state.spawned / 10)) : 0,
    lives: state.game === "space" ? Math.max(0, state.lives) : 0,
    end: state.end,
  };
}

export default function ActionStage({
  game,
  user,
  reload,
}: {
  game: ActionGame;
  user: string;
  reload: () => void;
}) {
  const [initial] = useState(() => newSession(game));
  const session = useRef(initial);
  const [hud, setHud] = useState(() => stats(initial.state));
  const [phase, setPhase] = useState<Phase>("ready");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const pad = useRef<HTMLDivElement>(null);
  const turns = useRef<number[]>([]);
  const held = useRef(0);
  const target = useRef<number | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const mounted = useRef(false);
  const snake = game === "snake";

  useEffect(() => {
    mounted.current = true;
    const redraw = () =>
      drawGame(
        canvas.current!,
        session.current.state,
        window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
    redraw();
    const observer = new MutationObserver(redraw);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => {
      observer.disconnect();
      mounted.current = false;
    };
  }, []);

  function steer(direction: number) {
    const state = session.current.state;
    if (state.game === "snake") {
      const queue = turns.current;
      const previous = queue.length ? queue[queue.length - 1] : state.direction;
      if (queue.length < 2 && Math.abs(previous - direction) % 2 === 1)
        queue.push(direction);
    } else if (direction === 0 || direction === 2) {
      held.current = direction === 0 ? 2 : 1;
      // Even a press shorter than one simulation step should move the ship.
      target.current = state.ship + (direction === 0 ? 8 : -8);
    }
  }

  function start() {
    if (phase === "finished") {
      session.current = newSession(game);
      setHud(stats(session.current.state));
      setError("");
    }
    setPhase("playing");
    canvas.current?.focus({ preventScroll: true });
  }

  async function save() {
    const { id, inputs, state } = session.current;
    setSaving(true);
    setError("");
    try {
      const score = await finishAction(user, game, { id, inputs }, state.score);
      if (!mounted.current) return;
      setHud({ ...stats(state), score });
      reload();
    } catch (e) {
      if (mounted.current) setError((e as Error).message);
    } finally {
      if (mounted.current) setSaving(false);
    }
  }

  useEffect(() => {
    if (phase !== "playing") return;
    pad.current?.scrollIntoView({ block: "nearest" });
    const current = session.current;
    const { state } = current;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let last = performance.now(),
      elapsed = 0,
      frame = 0;
    function pause() {
      setPhase("paused");
    }
    function onKey(event: KeyboardEvent) {
      if (
        event.ctrlKey ||
        event.altKey ||
        event.metaKey ||
        event.defaultPrevented
      )
        return;
      if (
        event.key.toLowerCase() === "p" ||
        (event.code === "Space" && event.target === canvas.current)
      ) {
        event.preventDefault();
        pause();
        return;
      }
      const index = keys.indexOf(event.key.toLowerCase());
      if (index < 0 || (!snake && index % 2)) return;
      event.preventDefault();
      if (!event.repeat) steer(index % 4);
    }
    function release(event: KeyboardEvent) {
      const index = keys.indexOf(event.key.toLowerCase());
      if (
        (index % 4 === 0 && held.current === 2) ||
        (index % 4 === 2 && held.current === 1)
      )
        held.current = 0;
    }
    function loop(now: number) {
      if (
        document.hidden ||
        document.querySelector('[role="dialog"], [role="alertdialog"]')
      ) {
        pause();
        return;
      }
      elapsed += Math.min(100, now - last);
      last = now;
      const delay =
        state.game === "snake" ? 220 - state.score * 0.8 : 1000 / 30;
      if (elapsed >= delay) {
        const score = state.score,
          lives = state.game === "space" ? state.lives : 0,
          spawned = state.game === "space" ? state.spawned : 0;
        do {
          elapsed -= delay;
          if (state.game === "snake") {
            stepSnake(state, turns.current.shift() ?? state.direction);
            current.inputs += state.direction;
          } else {
            const dx = (target.current ?? state.ship) - state.ship;
            const move =
              held.current || (Math.abs(dx) <= 4 ? 0 : dx < 0 ? 1 : 2);
            if (held.current) target.current = null;
            stepSpace(state, move);
            current.inputs += move;
          }
        } while (!state.end && elapsed >= delay);
        drawGame(canvas.current!, state, reduced);
        if (
          state.end ||
          score !== state.score ||
          (state.game === "space" &&
            (lives !== state.lives || spawned !== state.spawned))
        )
          setHud(stats(state));
        if (state.end) {
          setPhase("finished");
          void save();
          return;
        }
      }
      frame = requestAnimationFrame(loop);
    }
    drawGame(canvas.current!, state, reduced);
    frame = requestAnimationFrame(loop);
    window.addEventListener("keydown", onKey);
    window.addEventListener("keyup", release);
    document.addEventListener("visibilitychange", pause);
    window.addEventListener("blur", pause);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("keyup", release);
      document.removeEventListener("visibilitychange", pause);
      window.removeEventListener("blur", pause);
      turns.current = [];
      held.current = 0;
      target.current = null;
      drag.current = null;
    };
  }, [phase]);

  function swipe(event: PointerEvent<HTMLCanvasElement>) {
    if (!drag.current || !event.isPrimary) return;
    if (!snake) {
      const rect = event.currentTarget.getBoundingClientRect();
      held.current = 0;
      target.current = Math.min(
        340,
        Math.max(20, ((event.clientX - rect.left) * 360) / rect.width),
      );
      return;
    }
    const dx = event.clientX - drag.current.x,
      dy = event.clientY - drag.current.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 13) return;
    steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : dy > 0 ? 1 : 3);
    drag.current = { x: event.clientX, y: event.clientY };
  }

  const playing = phase === "playing",
    finished = phase === "finished";
  return (
    <div className="action-game">
      <div className="arc-meta">
        <span>
          {snake ? `草莓 ${hud.score / 10} / 12` : `护盾 ${hud.lives} / 3`}
        </span>
        {!snake && <span>第 {hud.wave} 波</span>}
        <span>{hud.score} 分</span>
        {playing ? (
          <button onClick={() => setPhase("paused")}>
            <Pause weight="fill" />
            暂停
          </button>
        ) : (
          <span>
            {finished ? "已结束" : phase === "paused" ? "已暂停" : "准备中"}
          </span>
        )}
      </div>
      <div className="action-field">
        <canvas
          ref={canvas}
          width="720"
          height="720"
          tabIndex={playing ? 0 : -1}
          aria-label={
            snake
              ? "草莓园，用方向键或滑动转向"
              : "星球防线，用左右键或拖动飞船"
          }
          className={playing ? "active" : ""}
          onPointerDown={(e) => {
            if (!playing || !e.isPrimary) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { x: e.clientX, y: e.clientY };
            swipe(e);
          }}
          onPointerMove={swipe}
          onLostPointerCapture={() => (drag.current = null)}
        />
        {!playing && (
          <div
            className={phase === "ready" ? "action-launch" : "action-overlay"}
          >
            {finished && (
              <div role="status">
                <h2>本局 {hud.score} 分</h2>
                <p>
                  {hud.end} ·{" "}
                  {snake
                    ? `吃到 ${hud.score / 10} 颗草莓`
                    : `击碎 ${hud.score / 4} 颗陨石`}
                </p>
              </div>
            )}
            {phase === "paused" && <h2>已暂停</h2>}
            <button className="primary" onClick={start} disabled={saving}>
              {finished ? <ArrowClockwise /> : <Play weight="fill" />}
              {saving
                ? "正在记分"
                : finished
                  ? "再来一局"
                  : phase === "paused"
                    ? "继续游戏"
                    : "开始游戏"}
            </button>
          </div>
        )}
      </div>
      {error && (
        <div className="arc-error" role="alert">
          暂时无法确认成绩，{error}
          <button onClick={save}>重试保存</button>
        </div>
      )}
      {!finished && (
        <div className="action-pad" ref={pad}>
          {(snake ? [2, 3, 1, 0] : [2, 0]).map((direction) => {
            const Icon = arrows[direction];
            return (
              <button
                key={direction}
                disabled={!playing}
                aria-label={directions[direction]}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  steer(direction);
                }}
                onLostPointerCapture={() => (held.current = 0)}
                onClick={(e) => {
                  const state = session.current.state;
                  if (snake && e.detail === 0) steer(direction);
                  if (state.game === "space" && e.detail === 0)
                    target.current = state.ship + (direction === 0 ? 24 : -24);
                }}
              >
                <Icon size={24} weight="bold" />
                {!snake && directions[direction]}
              </button>
            );
          })}
        </div>
      )}
      <p className="arc-rule">
        {snake
          ? "滑动或按方向键转弯，每颗草莓得 10 分。600 步内吃完 12 颗就赢了，别撞墙或咬到自己。"
          : "拖动或按住左右键移动，飞船自动射击。每击碎一颗陨石得 4 分，漏掉一颗扣一层护盾。守住三波共 30 颗陨石就过关。"}
      </p>
    </div>
  );
}
