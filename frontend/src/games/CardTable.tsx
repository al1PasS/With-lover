import { useEffect, useRef } from "react";
import {
  ArrowClockwise,
  ArrowDown,
  ArrowUp,
  Club,
  Diamond,
  Heart,
  Spade,
  Star,
} from "@phosphor-icons/react";
import type { CardGame, Turn } from "./rules";
import { guessPoints, handValue, ranks } from "./cards";
import { CardScene } from "./Art";

function Card({ card }: { card?: number }) {
  if (card == null)
    return (
      <span className="playing-card card-back" role="img" aria-label="暗牌">
        <Star weight="fill" />
      </span>
    );
  const suit = Math.floor(card / 13);
  const Icon = [Heart, Spade, Diamond, Club][suit];
  const rank = ranks[card % 13];
  return (
    <span
      className={"playing-card" + (suit % 2 ? "" : " red")}
      role="img"
      aria-label={["红桃", "黑桃", "方块", "梅花"][suit] + rank}
    >
      <b>
        {rank}
        <Icon weight="fill" />
      </b>
      <Icon weight="fill" />
      <b>
        {rank}
        <Icon weight="fill" />
      </b>
    </span>
  );
}

function Cards({
  cards,
  hidden = false,
}: {
  cards: number[];
  hidden?: boolean;
}) {
  const count = cards.length + Number(hidden);
  return (
    <div
      className="poker-hand"
      style={{
        gridTemplateColumns: `repeat(${count - 1}, minmax(0, 4.2em)) 3.7em`,
      }}
    >
      {cards.map((card) => (
        <Card key={card} card={card} />
      ))}
      {hidden && <Card />}
    </div>
  );
}

function feedback(turn: Turn, last: number | null) {
  const { hands, faces } = turn;
  const hand = hands?.[hands.length - 1];
  if (hand) {
    if (last === null) return "要再拿一张牌吗？";
    if (handValue(hand.player) > 21) return "你爆点了，这一轮小熊赢";
    if (handValue(hand.dealer) > 21) return "小熊爆点了，你赢了 40 分";
    return last === 40
      ? "你赢了，得 40 分"
      : last === 20
        ? "平局，得 20 分"
        : "小熊赢了这一轮";
  }
  if (faces.length < 2) return "猜猜下一张的点数";
  const [from, to] = faces.slice(-2).map((card) => ranks[card % 13]);
  const result = last === 10 ? "猜对了" : last === 5 ? "点数相同" : "猜错了";
  return `${from} → ${to}　${result}　+${last} 分`;
}

type Props = {
  game: CardGame;
  turn: Turn;
  choose: (choice: number) => void;
  locked: boolean;
  restart: () => void;
};

export default function CardTable({
  game,
  turn,
  choose,
  locked,
  restart,
}: Props) {
  const { moves, faces, score, hands = [] } = turn;
  const controls = useRef<HTMLDivElement>(null);
  const dealt = moves.length > 0;
  useEffect(() => {
    if (dealt) controls.current?.scrollIntoView({ block: "nearest" });
  }, [dealt, score]);
  const blackjack = game === "blackjack";
  const hand = hands[hands.length - 1];
  const points = blackjack ? hands.map((h) => h.points) : guessPoints(turn);
  const earned = points.reduce<number>((a, b) => a + (b ?? 0), 0);
  const last = points[points.length - 1];
  const limit = blackjack ? 3 : 10;
  const round = blackjack ? hands.length : Math.min(moves.length, limit);
  const labels = blackjack ? ["要牌", "停牌"] : ["猜小", "猜大"];
  return (
    <div className="poker">
      {!moves.length ? (
        <>
          <div className={`poker-cover arc-${game}`}>
            <CardScene blackjack={blackjack} />
          </div>
          <h2>{blackjack ? "和小熊比三轮点数" : "下一张牌是大还是小？"}</h2>
          <button
            disabled={locked}
            className="primary"
            onClick={() => choose(0)}
          >
            开始发牌
          </button>
        </>
      ) : (
        <>
          <div className="arc-meta">
            <span>
              第 {round} / {limit} 回合
            </span>
            <span>已得 {earned} 分</span>
          </div>
          {blackjack ? (
            <div className="poker-felt">
              <p>
                小熊　{handValue(hand.dealer)} 点
                {hand.points === null && "（明牌）"}
              </p>
              <Cards cards={hand.dealer} hidden={hand.points === null} />
              <p>我　{handValue(hand.player)} 点</p>
              <Cards cards={hand.player} />
            </div>
          ) : (
            <div className="poker-felt poker-pair">
              <div>
                <p>当前牌</p>
                <Card key={faces.length} card={faces[faces.length - 1]} />
              </div>
              {score === null && (
                <div>
                  <p>下一张</p>
                  <Card />
                </div>
              )}
            </div>
          )}
          <div role="status" className="poker-result">
            {feedback(turn, last)}
          </div>
          <div className="poker-history" aria-label="每回合得分">
            {Array.from({ length: limit }, (_, i) => (
              <span key={i} className={points[i] != null ? "dealt" : ""}>
                {points[i] ?? "·"}
              </span>
            ))}
          </div>
          <div className="poker-controls" ref={controls}>
            {score !== null ? (
              <div className="poker-finish" role="status">
                <h2>本局 {score} 分</h2>
                <button className="primary" onClick={restart}>
                  <ArrowClockwise />
                  再来一局
                </button>
              </div>
            ) : hand && hand.points !== null ? (
              <button
                className="primary"
                disabled={locked}
                onClick={() => choose(0)}
              >
                下一回合
              </button>
            ) : (
              <div className="poker-choices">
                {labels.map((label, i) => (
                  <button
                    key={label}
                    disabled={locked}
                    onClick={() => choose(i + 1)}
                  >
                    {!blackjack &&
                      (i ? (
                        <ArrowUp weight="bold" />
                      ) : (
                        <ArrowDown weight="bold" />
                      ))}
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
      <p className="arc-rule">
        {blackjack
          ? "尽量接近 21 点，超过就输。A 算 1 或 11，J、Q、K 算 10。小熊不足 17 点必补。赢一轮得 40 分，平局得 20 分。"
          : "A 最小，K 最大，花色不计。每次翻开的牌都成为下一轮的当前牌。猜对得 10 分，同点得 5 分，一共猜 10 次。"}
      </p>
    </div>
  );
}
