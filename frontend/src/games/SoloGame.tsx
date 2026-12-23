import { useEffect, useRef, useState } from "react";
import {
  ArrowClockwise,
  Cat,
  Check,
  Coffee,
  Flower,
  HandFist,
  HandPalm,
  HandPeace,
  Heart,
  Moon,
  MusicNote,
  Planet,
  Sparkle,
  Star,
  Trophy,
} from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import { newRun, play } from "./gamesApi";
import { matchedCards, duelPoints, type Solo, type Turn } from "./rules";
import CardTable from "./CardTable";
import { BearScene } from "./Art";

const hands = ["石头", "布", "剪刀"];
const handIcons = [HandFist, HandPalm, HandPeace];
const icons = [Star, Moon, Cat, Planet, Flower, Coffee, Heart, MusicNote];
const faces = ["星星", "月亮", "猫咪", "星球", "花朵", "咖啡", "爱心", "音符"];
const colors = [
  "#b46a18",
  "#74549f",
  "#566487",
  "#366f76",
  "#b3436a",
  "#915b46",
  "#c24c52",
  "#456e9e",
];
type Props = { turn: Turn; choose: (value: number) => void; locked: boolean };

function Memory({ turn, choose, locked }: Props) {
  const { moves, faces: seen } = turn;
  const count = moves.length;
  const matched = matchedCards(turn);
  const [hidden, setHidden] = useState(0);
  const last = moves[count - 1];
  const miss = count > 0 && count % 2 === 0 && !matched.has(last);
  const showing = miss && hidden !== count;
  useEffect(() => {
    if (!showing) return;
    const timer = window.setTimeout(() => setHidden(count), 850);
    return () => clearTimeout(timer);
  }, [count, showing]);
  return (
    <>
      <div className="arc-meta" aria-live="polite">
        <span>已配对　{matched.size / 2} / 8</span>
        <span>剩余 {18 - Math.floor(count / 2)} 次</span>
      </div>
      <div className="arc-tiles">
        {Array.from({ length: 16 }, (_, i) => {
          const done = matched.has(i);
          const open =
            done ||
            (count % 2 === 1 && last === i) ||
            (showing && (last === i || moves[count - 2] === i));
          const face = seen[moves.lastIndexOf(i)];
          const Icon = open ? icons[face] : Sparkle;
          return (
            <button
              key={i}
              className={done ? "paired" : open ? "turned" : ""}
              aria-label={`第 ${i + 1} 张，${open ? faces[face] + (done ? "，已配对" : "") : "未翻开"}`}
              aria-disabled={locked || showing || open}
              onClick={() => {
                if (!locked && !showing && !open) choose(i);
              }}
            >
              <Icon
                weight={open ? "duotone" : "fill"}
                color={open ? colors[face] : undefined}
              />
              {done && <Check weight="bold" />}
            </button>
          );
        })}
      </div>
      <p className="arc-rule">
        每次翻两张，相同得 10 分。全部配对后，每剩一次多得 2 分。
      </p>
    </>
  );
}

function Duel({ turn: { moves, faces: played }, choose, locked }: Props) {
  const i = moves.length - 1;
  const points = moves.map((hand, j) => duelPoints(hand, played[j]));
  const results = ["输了", "打平", "赢了"];
  const left = (log: number[], hand: number) =>
    2 - log.filter((h) => h === hand).length;
  return (
    <>
      <div className="arc-meta">
        <span>第 {i + 2} / 6 回合</span>
        <span>已得 {points.reduce((a, b) => a + b, 0)} 分</span>
      </div>
      <div className="arc-bear-field">
        <BearScene />
      </div>
      <p className="arc-remaining">
        小熊剩余　{hands.map((h, j) => h + " × " + left(played, j)).join("　")}
      </p>
      <h2 aria-live="polite">
        {i < 0
          ? "你先出哪一张？"
          : `你出${hands[moves[i]]}，小熊出${hands[played[i]]}，${results[points[i] / 10]}！`}
      </h2>
      <div className="arc-hands">
        {handIcons.map((Icon, j) => (
          <button
            key={j}
            disabled={locked || !left(moves, j)}
            onClick={() => choose(j)}
          >
            <Icon size={35} weight="duotone" />
            {hands[j]} × {left(moves, j)}
          </button>
        ))}
      </div>
      <p className="arc-rule">
        双方各有六张牌，小熊随机出牌。赢一回合得 20 分，平局得 10 分。
      </p>
    </>
  );
}

export default function SoloGame({
  game,
  user,
  reload,
}: {
  game: Solo;
  user: string;
  reload: () => void;
}) {
  const [run, setRun] = useState(() => newRun(game));
  const [turn, setTurn] = useState<Turn>({ moves: [], faces: [], score: null });
  const [retry, setRetry] = useState<{ choice: number; message: string }>();
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  function restart() {
    setRun(newRun(game));
    setTurn({ moves: [], faces: [], score: null });
    setRetry(undefined);
  }
  async function choose(choice: number) {
    if (pending.current || turn.score !== null) return;
    pending.current = true;
    setBusy(true);
    try {
      const next = await play(user, game, run, turn, choice);
      if (!mounted.current) return;
      setTurn(next);
      setRetry(undefined);
      if (next.score !== null) reload();
    } catch (e) {
      setRetry({ choice, message: (e as Error).message });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const GameBoard = game === "memory" ? Memory : Duel;
  if (turn.score !== null && (game === "duel" || game === "memory")) {
    const { moves, faces: played } = turn;
    const pairs = matchedCards(turn).size / 2;
    return (
      <div className="arc-finish" role="status">
        <Trophy weight="duotone" size={56} />
        <h2>本局 {turn.score} 分</h2>
        <p>
          {game === "memory"
            ? `用去 ${moves.length / 2} 次，找到了 ${pairs} 对图案`
            : `赢了 ${moves.filter((h, i) => duelPoints(h, played[i]) === 20).length} 回合，平了 ${moves.filter((h, i) => h === played[i]).length} 回合`}
        </p>
        {game === "duel" && (
          <ol>
            {moves.map((h, i) => (
              <li key={i}>
                <span>第 {i + 1} 回合</span>
                <span>我出{hands[h]}</span>
                <span>小熊出{hands[played[i]]}</span>
                <b>+{duelPoints(h, played[i])}</b>
              </li>
            ))}
          </ol>
        )}
        <button className="primary" onClick={restart}>
          <ArrowClockwise />
          再来一局
        </button>
        <Link to="/play">返回游戏厅</Link>
      </div>
    );
  }
  return (
    <div className="arc-solo" aria-busy={busy}>
      {game === "highlow" || game === "blackjack" ? (
        <CardTable
          game={game}
          turn={turn}
          choose={choose}
          locked={busy || !!retry}
          restart={restart}
        />
      ) : (
        <GameBoard turn={turn} choose={choose} locked={busy || !!retry} />
      )}
      {retry && (
        <div className="arc-error" role="alert">
          {retry.message}
          <button disabled={busy} onClick={() => choose(retry.choice)}>
            重试这一步
          </button>
          <button disabled={busy} onClick={restart}>
            重新开局
          </button>
        </div>
      )}
    </div>
  );
}
