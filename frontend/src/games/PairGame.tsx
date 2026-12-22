import { useEffect, useRef, useState } from "react";
import {
  ArrowClockwise,
  Check,
  PaperPlaneTilt,
  PencilSimple,
  Ear,
  Microphone,
  Eye,
  Trophy,
  Lightbulb,
} from "@phosphor-icons/react";
import ConfirmAction from "../ConfirmAction";
import { ApiError } from "../api/client";
import { challengeAction, getMedia, runId } from "./gamesApi";
import {
  awards,
  normalizeGuess,
  type Challenge,
  type PairGame as Kind,
  type Hall,
} from "./rules";
import Drawing from "./Drawing";
import Hum from "./Hum";
import { PaintScene, SongScene } from "./Art";
import { useQuietMusic } from "./useQuietMusic";
import "./pair.css";

type Props = {
  game: Kind;
  user: string;
  hall: Hall;
  receive: (hall: Hall) => void;
  reload: () => void;
};
type Command = Parameters<typeof challengeAction>[2];

function Media({ row }: { row: Challenge }) {
  const [media, setMedia] = useState("");
  const [playing, setPlaying] = useState(false);
  const clip = useQuietMusic(playing);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    getMedia(row.game, row.id, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setMedia(value);
      })
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [row.game, row.id, attempt]);
  if (error)
    return (
      <p role="alert" className="arc-error">
        {error} <button onClick={() => retry(attempt + 1)}>重新加载</button>
      </p>
    );
  if (!media) return <div className="skeleton" aria-label="正在打开题目" />;
  if (row.game === "draw")
    return (
      <img
        className="pair-artwork"
        src={"data:image/png;base64," + media}
        alt="待猜的画作"
      />
    );
  return (
    <audio
      ref={clip}
      onPlay={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      aria-label="播放哼歌"
      controls
      preload="metadata"
      src={"data:audio/wav;base64," + media}
      onError={() => {
        setPlaying(false);
        setError("录音暂时无法播放");
      }}
    />
  );
}

function GuessPane({
  row,
  busy,
  perform,
}: {
  row: Challenge;
  busy: boolean;
  perform: (command: Command) => Promise<void>;
}) {
  const [value, setValue] = useState("");
  const { game, id, guesses, options, hint } = row;
  const turn = guesses.length;
  const drawing = game === "draw";
  const points = awards[game];
  useEffect(() => setValue(""), [turn]);
  const duplicate = guesses.some(
    (g) => normalizeGuess(g) === normalizeGuess(value),
  );
  function guess(text: string) {
    void perform({ action: "guess", guess: { id, turn, text: text.trim() } });
  }
  return (
    <div className="pair-guess">
      <div className="pair-prompt">
        <h2>{drawing ? "画的是哪件物品？" : "这首歌叫什么？"}</h2>
        <span>还剩 {points.length - turn} 次</span>
      </div>
      {!drawing && (
        <div className="pair-song-art">
          <SongScene />
        </div>
      )}
      <Media row={row} />
      <div aria-live="polite">
        {turn > 0 && <p>还没猜中，试试别的答案吧。</p>}
        {hint && (
          <p className="pair-hint">
            <Lightbulb />
            提示　{hint}
          </p>
        )}
      </div>
      {drawing ? (
        <div className="pair-options">
          {options.map((o) => (
            <button
              disabled={busy || guesses.includes(o)}
              key={o}
              onClick={() => guess(o)}
            >
              {o}
            </button>
          ))}
        </div>
      ) : (
        <>
          {turn > 0 && <p>已猜过　{guesses.join("、")}</p>}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!busy && !duplicate && normalizeGuess(value)) guess(value);
            }}
          >
            <input
              aria-label="猜歌名"
              placeholder="输入歌名"
              maxLength={80}
              disabled={busy}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
            <button
              className="primary"
              disabled={busy || !normalizeGuess(value) || duplicate}
            >
              提交答案
            </button>
          </form>
          {duplicate && <p>已经猜过这个歌名了。</p>}
        </>
      )}
      <p className="pair-foot">
        这次猜对得 {points[turn]} 分。
        {drawing ? "选中即提交。" : "忽略大小写、空格和标点。"}
      </p>
    </div>
  );
}

function Result({ row }: { row: Challenge }) {
  return (
    <div className="pair-result" role="status">
      {row.score ? <Trophy weight="duotone" /> : <Lightbulb weight="duotone" />}
      <h2>
        {row.mine ? "对方" : "你"}
        {row.score ? "猜中了" : "没猜中"}，得 {row.score} 分
      </h2>
      <p>
        答案是 <b>{row.answer}</b>
      </p>
      <p>猜过的答案　{row.guesses.join("、")}</p>
    </div>
  );
}

export default function PairGame({ game, user, hall, receive, reload }: Props) {
  const rows = hall.challenges.filter((c) => c.game === game);
  const mine = rows.find((c) => c.mine);
  const theirs = rows.find((c) => !c.mine);
  const [tab, select] = useState<"give" | "take">(() =>
    theirs?.score === null ? "take" : "give",
  );
  const [writing, setWriting] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const draft = useRef("");
  const drawing = game === "draw";
  const Scene = drawing ? PaintScene : SongScene;
  const compose = !mine || (mine.score !== null && writing === mine.id);
  async function perform(command: Command) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const next = await challengeAction(user, game, command);
      if (command.action === "send") draft.current = "";
      receive(next);
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) reload();
      if (command.action === "withdraw") throw e;
      setError((e as Error).message);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  function send(answer: string, media: string, hint: string) {
    draft.current ||= runId();
    void perform({
      action: "send",
      draft: { id: draft.current, previousId: mine?.id, answer, hint, media },
    });
  }
  function switchTab(next: "give" | "take") {
    setError("");
    select(next);
  }
  return (
    <div className="pair-room">
      <div className="arc-tabs" role="group" aria-label="选择角色">
        <button
          disabled={busy}
          aria-pressed={tab === "give"}
          onClick={() => switchTab("give")}
        >
          {drawing ? <PencilSimple /> : <Microphone />}
          {drawing ? "我来画" : "我来哼"}
        </button>
        <button
          disabled={busy}
          aria-pressed={tab === "take"}
          onClick={() => switchTab("take")}
        >
          {drawing ? <Eye /> : <Ear />}我来猜
          {theirs?.score === null && <i>待猜</i>}
        </button>
      </div>
      {error && (
        <p role="alert" className="arc-error">
          {error}
        </p>
      )}
      <div hidden={tab !== "give"}>
        {compose ? (
          drawing ? (
            <Drawing words={hall.drawWords} send={send} busy={busy} />
          ) : (
            <Hum send={send} busy={busy} active={tab === "give"} />
          )
        ) : mine.score === null ? (
          <div className="pair-pending">
            <PaperPlaneTilt weight="duotone" />
            <h2>已发给对方，等对方来猜</h2>
            <p>
              你出的题　<b>{mine.answer}</b>
            </p>
            {tab === "give" && <Media key={mine.id} row={mine} />}
            <div>
              <button onClick={reload}>
                <ArrowClockwise />
                刷新进度
              </button>
              <ConfirmAction
                disabled={busy}
                title="撤回这道题？"
                description="题目和已发送的内容会一起清除，本题不计分。"
                confirmLabel="确认撤回"
                pendingLabel="撤回中…"
                onConfirm={() => perform({ action: "withdraw", id: mine.id })}
              >
                <button>撤回题目</button>
              </ConfirmAction>
            </div>
          </div>
        ) : (
          <>
            <Result row={mine} />
            <button className="primary" onClick={() => setWriting(mine.id)}>
              再出一题
            </button>
          </>
        )}
      </div>
      {tab === "take" &&
        (!theirs ? (
          <div className="pair-empty">
            <div className="pair-song-art">
              <Scene />
            </div>
            <h2>等对方出道题</h2>
            <p>对方发来{drawing ? "画作" : "录音"}后，这里就可以猜了。</p>
            <button className="primary" onClick={() => switchTab("give")}>
              我先出一题
            </button>
          </div>
        ) : theirs.score === null ? (
          <GuessPane
            key={theirs.id}
            row={theirs}
            busy={busy}
            perform={perform}
          />
        ) : (
          <>
            <Result row={theirs} />
            <button className="primary" onClick={() => switchTab("give")}>
              {mine?.score === null ? "看看我出的题" : "换我出题"}
            </button>
          </>
        ))}
      <p className="pair-rule">
        <Check />
        只为猜题人计分 ·{" "}
        {drawing
          ? "两次机会，依次为 100、50 分"
          : "三次机会，依次为 100、70、40 分"}
      </p>
    </div>
  );
}
