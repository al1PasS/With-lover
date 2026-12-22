import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowCounterClockwise,
  ArrowClockwise,
  Eraser,
  Shuffle,
  PaperPlaneTilt,
  Check,
  Trash,
} from "@phosphor-icons/react";

const colors = [
  ["墨黑", "#423747"],
  ["玫红", "#d84963"],
  ["橙黄", "#ed9d21"],
  ["草绿", "#4a9361"],
  ["海蓝", "#4077c9"],
  ["紫色", "#8a58ab"],
];
const W = 720,
  H = 480;
type Stroke = { color: string; width: number; points: [number, number][] };
function draw(ctx: CanvasRenderingContext2D, stroke: Stroke, start = 0) {
  const { color, width, points } = stroke;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.arc(...points[start], width / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(...points[start]);
  for (let i = start + 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.stroke();
}

function nextWord(words: string[], current?: string) {
  const available = words.filter((word) => word !== current);
  return available[Math.floor(Math.random() * available.length)];
}

export default function Drawing({
  words,
  busy,
  send,
}: {
  words: string[];
  busy: boolean;
  send: (answer: string, media: string, hint: string) => void;
}) {
  const surface = useRef<HTMLCanvasElement>(null);
  const active = useRef<{ id: number; stroke: Stroke } | null>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [redo, setRedo] = useState<Stroke[]>([]);
  const [word, setWord] = useState(() => nextWord(words));
  const [ink, setInk] = useState(colors[0][1]);
  const [thick, setThick] = useState(false);
  const [error, setError] = useState("");
  const erasing = ink === "#fff";
  useEffect(() => {
    const ctx = surface.current!.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);
    strokes.forEach((stroke) => draw(ctx, stroke));
  }, [strokes]);
  function point(e: PointerEvent<HTMLCanvasElement>): [number, number] {
    const rect = e.currentTarget.getBoundingClientRect();
    return [
      ((e.clientX - rect.left) * W) / rect.width,
      ((e.clientY - rect.top) * H) / rect.height,
    ];
  }
  function begin(e: PointerEvent<HTMLCanvasElement>) {
    if (busy || e.button !== 0 || active.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setError("");
    const stroke = {
      color: ink,
      width: erasing ? 36 : thick ? 17 : 7,
      points: [point(e)],
    };
    active.current = { id: e.pointerId, stroke };
    draw(e.currentTarget.getContext("2d")!, stroke);
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    if (active.current?.id !== e.pointerId) return;
    const { stroke } = active.current;
    stroke.points.push(point(e));
    draw(e.currentTarget.getContext("2d")!, stroke, stroke.points.length - 2);
  }
  function finish(e: PointerEvent<HTMLCanvasElement>) {
    if (active.current?.id !== e.pointerId) return;
    const { stroke } = active.current;
    active.current = null;
    setStrokes((old) => [...old, stroke]);
    setRedo([]);
  }
  function submit() {
    const canvas = surface.current!;
    const pixels = canvas.getContext("2d")!.getImageData(0, 0, W, H).data;
    if (!pixels.some((n) => n !== 255)) {
      setError("画纸还是空的，先画几笔吧。");
      return;
    }
    const media = canvas.toDataURL("image/png").split(",")[1];
    if (media.length > 699052) {
      setError("画稿有点大，请减少一些笔画。");
      return;
    }
    send(word, media, "");
  }
  return (
    <div className="pair-paint">
      <div className="pair-prompt">
        <span>
          请画出 <strong>{word}</strong>
        </span>
        <button disabled={busy} onClick={() => setWord(nextWord(words, word))}>
          <Shuffle />
          换个物品
        </button>
      </div>
      <div className="pair-paper">
        <canvas
          ref={surface}
          width={W}
          height={H}
          aria-label="画板"
          onPointerDown={begin}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
        />
      </div>
      <fieldset disabled={busy}>
        <div className="pair-inks">
          {colors.map(([name, color]) => (
            <button
              key={color}
              aria-pressed={ink === color}
              aria-label={name + "画笔"}
              onClick={() => setInk(color)}
            >
              <span style={{ backgroundColor: color }}>
                {ink === color && <Check weight="bold" />}
              </span>
            </button>
          ))}
          <button
            aria-label="粗笔"
            aria-pressed={thick}
            onClick={() => {
              setThick(!thick);
              if (erasing) setInk(colors[0][1]);
            }}
          >
            <i />
          </button>
          <button
            aria-label="橡皮擦"
            aria-pressed={erasing}
            onClick={() => setInk(erasing ? colors[0][1] : "#fff")}
          >
            <Eraser />
          </button>
        </div>
        <div className="pair-tools">
          <button
            aria-label="撤销"
            title="撤销"
            disabled={!strokes.length}
            onClick={() => {
              setRedo([...redo, strokes[strokes.length - 1]]);
              setStrokes(strokes.slice(0, -1));
            }}
          >
            <ArrowCounterClockwise />
          </button>
          <button
            aria-label="恢复"
            title="恢复"
            disabled={!redo.length}
            onClick={() => {
              setStrokes([...strokes, redo[redo.length - 1]]);
              setRedo(redo.slice(0, -1));
            }}
          >
            <ArrowClockwise />
          </button>
          <button
            aria-label="清空画板"
            title="清空画板"
            disabled={!strokes.length}
            onClick={() => {
              setRedo([...strokes].reverse());
              setStrokes([]);
            }}
          >
            <Trash />
          </button>
          <button
            className="primary"
            disabled={!strokes.length}
            onClick={submit}
          >
            <PaperPlaneTilt />
            {busy ? "发送中…" : "发送画作"}
          </button>
        </div>
      </fieldset>
      {error && (
        <p className="arc-error" role="alert">
          {error}
        </p>
      )}
      <p className="pair-foot">
        只画物品，别写名字。对方从四个选项中猜，结算后清除画稿。
      </p>
    </div>
  );
}
