import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  EnvelopeSimpleOpen,
  Heart,
  PaperPlaneTilt,
  ArrowClockwise,
} from "@phosphor-icons/react";
import { ApiError } from "../api/client";
import { sendLetter } from "./gamesApi";
import { prompts, letterPoints, type Hall } from "./rules";

type Mailbox = Hall["mailbox"];
type Props = {
  user: string;
  mailbox: Mailbox;
  receive: (value: Hall) => void;
  reload: () => void;
};

function Reveal({ result }: { result: NonNullable<Mailbox["result"]> }) {
  const { round, mine, theirs } = result;
  return (
    <div className="arc-result" aria-live="polite">
      <EnvelopeSimpleOpen weight="duotone" size={38} />
      <h2>第 {round} 封信，拆开啦</h2>
      <p>
        你猜中了 {letterPoints(mine, theirs) / 20} 题，得{" "}
        {letterPoints(mine, theirs)} 分 · 对方得 {letterPoints(theirs, mine)} 分
      </p>
      <ol>
        {prompts(round).map(([q, a, b], i) => (
          <li key={q}>
            <b>{q}</b>
            <div>
              {[mine, theirs].map((own, j) => {
                const correct = own[i] === [theirs, mine][j][i + 5];
                return (
                  <span key={j}>
                    {j ? "对方" : "我"}选了{[a, b][Number(own[i])]}
                    <small>
                      {correct && <Check weight="bold" />}
                      {j ? "我" : "对方"}
                      {correct ? "猜对了" : "没猜中"}
                    </small>
                  </span>
                );
              })}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Compose({ user, mailbox, receive, reload }: Props) {
  const [choices, setChoices] = useState<number[]>(Array(10).fill(-1));
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [q, a, b] = prompts(mailbox.round)[index];
  function select(pos: number, value: number) {
    setChoices((prev) => prev.map((v, i) => (pos === i ? value : v)));
  }
  async function send() {
    if (index < 4) {
      setIndex(index + 1);
      return;
    }
    setBusy(true);
    setError("");
    try {
      receive(
        await sendLetter(user, {
          round: mailbox.round,
          choices: choices.join(""),
        }),
      );
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) reload();
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="arc-compose">
      <div className="arc-meta">
        <span>第 {mailbox.round} 封信</span>
        <div>
          {[0, 1, 2, 3, 4].map((i) => (
            <Heart key={i} weight={i <= index ? "fill" : "regular"} />
          ))}
        </div>
        <span>第 {index + 1} / 5 题</span>
      </div>
      <h2 aria-live="polite">{q}</h2>
      {[0, 5].map((offset, i) => (
        <fieldset key={offset} disabled={busy}>
          <legend>{i === 0 ? "我的选择" : "猜猜对方会选"}</legend>
          {[a, b].map((label, n) => (
            <button
              key={label}
              aria-pressed={choices[index + offset] === n}
              onClick={() => select(index + offset, n)}
            >
              {label}
              {choices[index + offset] === n && <Check weight="bold" />}
            </button>
          ))}
        </fieldset>
      ))}
      {error && (
        <p role="alert" className="arc-error">
          {error}
        </p>
      )}
      <div className="arc-letters-nav">
        {index > 0 && (
          <button disabled={busy} onClick={() => setIndex(index - 1)}>
            <ArrowLeft />
            上一题
          </button>
        )}
        <button
          className="primary"
          onClick={send}
          disabled={busy || choices[index] < 0 || choices[index + 5] < 0}
        >
          {index === 4 ? (
            <>
              {busy ? "寄出中…" : "寄出这封信"}
              <PaperPlaneTilt />
            </>
          ) : (
            <>
              下一题
              <ArrowRight />
            </>
          )}
        </button>
      </div>
      <p className="arc-rule">
        每猜中一题得 20 分。两人都寄出后揭晓，晚些回信也可以。
      </p>
    </div>
  );
}

export default function Letters(props: Props) {
  const {
    mailbox: { round, result, status },
    reload,
  } = props;
  const [writing, setWriting] = useState<number>();
  const [previous, setPrevious] = useState<number>();
  const showing =
    result && (previous === round || (status === "open" && writing !== round));
  return (
    <div className="arc-post">
      {showing && (
        <>
          <Reveal result={result} />
          <button
            className="primary"
            onClick={() => {
              window.scrollTo(0, 0);
              setPrevious(undefined);
              setWriting(round);
            }}
          >
            {status === "sent"
              ? "回到信箱"
              : status === "received"
                ? "去回信"
                : "再来一局"}
            <ArrowRight />
          </button>
        </>
      )}
      <div hidden={!!showing}>
        {status === "sent" ? (
          <div className="arc-wait" role="status">
            <PaperPlaneTilt size={52} weight="duotone" />
            <h2>第 {round} 封信已寄出</h2>
            <p>等对方回信就能拆开。可以先玩别的，回信时会有站内提醒。</p>
            <button onClick={reload}>
              <ArrowClockwise />
              刷新信箱
            </button>
          </div>
        ) : (
          <Compose key={round} {...props} />
        )}
        {result && (
          <button
            className="arc-previous"
            onClick={() => {
              window.scrollTo(0, 0);
              setPrevious(round);
            }}
          >
            查看上一封信
          </button>
        )}
      </div>
    </div>
  );
}
