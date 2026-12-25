import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CaretRight,
  Crown,
  GameController,
  Leaf,
  Users,
  Trophy,
  BowlFood,
  BookOpen,
  Play,
  ArrowClockwise,
} from "@phosphor-icons/react";
import { GachaGame, GardenGame } from "../LittleWorld";
import { demo, getHall } from "./gamesApi";
import {
  games,
  titles,
  type Game,
  type Hall,
  type Solo,
  type ActionGame,
  type PairGame as Kind,
} from "./rules";
import Letters from "./Letters";
import SoloGame from "./SoloGame";
import ActionStage from "./ActionStage";
import {
  MailScene,
  BearScene,
  StarsScene,
  PaintScene,
  SongScene,
  CardScene,
  SnakeScene,
  SpaceScene,
} from "./Art";
import PairGame from "./PairGame";
import "./arcade.css";
import "./challenges.css";
import CampGame from "./CampGame";
import scene from "./camp.webp";
import "./camp.css";

const tabs: Record<Game, string> = {
  letters: "来信",
  draw: "猜画",
  hum: "猜歌",
  memory: "翻牌",
  duel: "猜拳",
  camp: "松湖七夜",
  snake: "贪吃蛇",
  space: "星球保卫战",
  highlow: "猜大小",
  blackjack: "二十一点",
};

const challenges = {
  memory: [
    StarsScene,
    "记住星星的位置，找齐八对图案。",
    "记忆挑战 · 18 次机会",
  ],
  duel: [BearScene, "每种手势两张牌，猜猜小熊还剩什么。", "策略对战 · 6 回合"],
  snake: [
    SnakeScene,
    "带小蛇吃草莓，当心围栏和自己的尾巴。",
    "方向挑战 · 12 颗草莓",
  ],
  space: [SpaceScene, "驾驶小熊飞船，击碎飞来的陨石。", "太空射击 · 3 波陨石"],
  highlow: [CardScene, "下一张是大是小？猜猜看。", "扑克牌 · 10 回合"],
  blackjack: [
    () => <CardScene blackjack />,
    "和小熊比点数，谁更接近 21 点？",
    "扑克牌 · 3 回合",
  ],
} as const;

function useHall(user: string, game?: Game) {
  const [hall, update] = useState<Hall>();
  const [error, setError] = useState("");
  const reading = useRef<AbortController | null>(null);
  const receive = useCallback((value: Hall) => {
    reading.current?.abort();
    update(value);
    setError("");
  }, []);
  const reload = useCallback(async () => {
    reading.current?.abort();
    const controller = new AbortController();
    reading.current = controller;
    try {
      const next = await getHall(user, controller.signal);
      if (!controller.signal.aborted) receive(next);
    } catch (e) {
      if (!controller.signal.aborted) setError((e as Error).message);
    }
  }, [user, receive]);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void reload();
    };
    void reload();
    const timer = window.setInterval(
      refresh,
      game === "letters" || game === "draw" || game === "hum" ? 6000 : 30000,
    );
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    if (demo) window.addEventListener("storage", refresh);
    return () => {
      reading.current?.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [game, reload]);
  return { hall, receive, reload, error };
}

function Board({
  hall,
  game,
  onChange,
}: {
  hall: Hall;
  game: Game;
  onChange?: (value: Game) => void;
}) {
  const standings = hall.standings.filter((s) => s.game === game);
  return (
    <aside className="arc-board" aria-label="双人排行榜">
      <h2>
        <Trophy weight="duotone" size={24} />
        双人排行榜
      </h2>
      {onChange && (
        <div className="arc-tabs" role="group" aria-label="选择排行榜">
          {games.map((g) => (
            <button
              key={g}
              aria-pressed={game === g}
              onClick={() => onChange(g)}
            >
              {tabs[g]}
            </button>
          ))}
        </div>
      )}
      <div className="arc-rank arc-rank-label">
        <span>玩家</span>
        <span>最近</span>
        <span>最高分</span>
      </div>
      {standings.map((row, i) => {
        const first = row.best !== null && standings[0].best === row.best;
        return (
          <div key={String(row.mine)} className="arc-rank">
            <div>
              {first ? (
                <Crown weight="fill" size={21} aria-label="第一名" />
              ) : (
                <span className="arc-rank-index">
                  {row.best === null ? "–" : i + 1}
                </span>
              )}
              <div>
                <strong title={row.name}>{row.name}</strong>
                <small>
                  {row.mine ? "我 · " : ""}
                  {row.plays ? row.plays + " 局" : "尚未挑战"}
                </small>
              </div>
            </div>
            <span>{row.last ?? "–"}</span>
            <b>{row.best ?? "–"}</b>
          </div>
        );
      })}
      <p>
        {!standings.some((s) => s.plays)
          ? "完成第一局，点亮你们的榜单。"
          : "按个人最高分排名，同分并列。"}
      </p>
    </aside>
  );
}

function Challenge({ game, hall }: { game: Solo | ActionGame; hall: Hall }) {
  const [Scene, description, detail] = challenges[game];
  const best = hall.standings.find((s) => s.game === game && s.mine)?.best;
  return (
    <Link className={"arc-challenge arc-" + game} to={"/play/" + game}>
      <div>
        <Scene />
      </div>
      <section>
        <h2>{titles[game]}</h2>
        <p>{description}</p>
        <div>
          <small>{best == null ? detail : "我的最高分　" + best}</small>
          <span>
            <Play weight="fill" />
            开玩
          </span>
        </div>
      </section>
    </Link>
  );
}

function PairCard({ game, hall }: { game: Kind; hall: Hall }) {
  const drawing = game === "draw";
  const Scene = drawing ? PaintScene : SongScene;
  const rows = hall.challenges.filter((c) => c.game === game);
  const incoming = rows.some((c) => !c.mine && c.score === null);
  const sent = rows.some((c) => c.mine && c.score === null);
  return (
    <Link className={"arc-challenge arc-" + game} to={"/play/" + game}>
      <div>
        <Scene />
      </div>
      <section>
        <h2>{titles[game]}</h2>
        <p>
          {incoming
            ? drawing
              ? "收到一幅画，猜猜画了什么。"
              : "收到一段旋律，听听是哪首歌。"
            : drawing
              ? "画一件日常物品，看对方能不能认出来。"
              : "哼一小段旋律，让对方猜歌名。"}
        </p>
        <div>
          <small>{drawing ? "日常物品 · 四选一" : "录音接力 · 10 秒"}</small>
          <span>
            <Play weight="fill" />
            {incoming ? "去猜题" : sent ? "查看进度" : "开玩"}
          </span>
        </div>
      </section>
    </Link>
  );
}

function Lobby({ hall }: { hall: Hall }) {
  const [tab, setTab] = useState<Game>("letters");
  const { status, result } = hall.mailbox;
  const opened = status === "open" ? result : null;
  const action =
    status === "sent"
      ? "查看信箱"
      : status === "received"
        ? "去回信"
        : result
          ? "揭晓答案"
          : "开始游戏";
  return (
    <>
      <div className="arc-heading">
        <h1>
          <GameController weight="duotone" />
          双人游戏厅
        </h1>
        <a href="#scoreboard">
          <Trophy />
          排行榜
        </a>
      </div>
      <Link to="/play/letters" className="arc-feature">
        <MailScene />
        <div className="arc-copy">
          <span>
            <Users size={18} weight="fill" />
            双人接力<span>·</span>第 {opened?.round ?? hall.mailbox.round} 封
          </span>
          <h2>默契来信</h2>
          <p>
            {status === "sent"
              ? "你的信已寄出，等对方回信就能拆开。"
              : status === "received"
                ? "收到一封挑战，回信就能揭晓答案。"
                : opened
                  ? "两封信都到了，看看这次谁更懂对方。"
                  : "五道约会选择题，猜猜对方会怎么选。"}
          </p>
          <span className="primary">
            {action}
            <ArrowRight weight="bold" />
          </span>
        </div>
      </Link>
      <section className="camp-feature">
        <Link to="/play/camp">
          <img src={scene} alt="" />
          <div>
            <h2>松湖七夜</h2>
            <p>自由探索松湖，击败守卫，找回四枚灯芯。</p>
            <strong>
              <Play weight="fill" />
              进入大世界
            </strong>
          </div>
        </Link>
        <Link to="/play/camp?guide=1">
          <BookOpen weight="duotone" />
          饥困荒野手游攻略
          <CaretRight />
        </Link>
      </section>
      <div className="arc-shelf">
        <PairCard game="draw" hall={hall} />
        <PairCard game="hum" hall={hall} />
        <Challenge game="snake" hall={hall} />
        <Challenge game="space" hall={hall} />
        <Challenge game="highlow" hall={hall} />
        <Challenge game="blackjack" hall={hall} />
        <Challenge game="memory" hall={hall} />
        <Challenge game="duel" hall={hall} />
        <div id="scoreboard">
          <Board hall={hall} game={tab} onChange={setTab} />
        </div>
        <div className="arc-extras">
          <h2 className="arc-break">日常小乐趣</h2>
          <div className="arc-daily">
            <Link to="/play/garden">
              <Leaf weight="duotone" />
              <div>
                <h3>我们的小芽</h3>
                <p>浇浇水，晒晒太阳</p>
              </div>
              <CaretRight />
            </Link>
            <Link to="/play/gacha">
              <BowlFood weight="duotone" />
              <div>
                <h3>今晚吃什么</h3>
                <p>转一次晚饭扭蛋</p>
              </div>
              <CaretRight />
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}

function Games({ user, game }: { user: string; game?: Game }) {
  const { hall, error, reload, receive } = useHall(user, game);
  const [params] = useSearchParams();
  const exploring =
    game === "camp" &&
    params.get("guide") !== "1" &&
    params.get("mode") !== "challenge";
  return (
    <>
      {error && (
        <p className="arc-error" role="alert">
          {error}{" "}
          <button onClick={reload}>
            <ArrowClockwise />
            重新加载
          </button>
        </p>
      )}
      {!hall ? (
        !error && <div className="skeleton" aria-label="正在读取成绩" />
      ) : !game ? (
        <Lobby hall={hall} />
      ) : (
        <div className={exploring ? "arc-room arc-exploring" : "arc-room"}>
          <div className={"arc-stage arc-" + game}>
            {game === "letters" ? (
              <Letters
                user={user}
                mailbox={hall.mailbox}
                receive={receive}
                reload={reload}
              />
            ) : game === "draw" || game === "hum" ? (
              <PairGame
                key={game}
                user={user}
                game={game}
                hall={hall}
                receive={receive}
                reload={reload}
              />
            ) : game === "camp" ? (
              <CampGame user={user} reload={reload} />
            ) : game === "snake" || game === "space" ? (
              <ActionStage key={game} user={user} game={game} reload={reload} />
            ) : (
              <SoloGame user={user} game={game} reload={reload} key={game} />
            )}
          </div>
          {!exploring && <Board hall={hall} game={game} />}
        </div>
      )}
      {demo && (
        <p className="arc-demo">
          {exploring
            ? "演示存档仅保存在当前浏览器，大世界不参与七夜挑战排名。"
            : "演示成绩只保存在当前浏览器。"}
          {game === "letters" && "退出后用另一个示例昵称登录即可回信。"}
          {(game === "draw" || game === "hum") &&
            "题目也会存在本机，请用示例内容。退出后换一个示例账号登录即可猜题。"}
        </p>
      )}
    </>
  );
}

export default function Arcade({ user }: { user: string }) {
  const { pathname } = useLocation();
  const slug = pathname.slice(6).replace(/\/$/, "");
  const title = Object.prototype.hasOwnProperty.call(titles, slug)
    ? titles[slug as keyof typeof titles]
    : "";
  useEffect(() => {
    window.scrollTo(0, 0);
    const before = document.title;
    document.title = (title || "双人游戏厅") + " · 拾光";
    return () => {
      document.title = before;
    };
  }, [pathname, title]);
  return (
    <div className="arcade">
      {slug && (
        <div className="arc-back">
          <Link to="/play">
            <ArrowLeft />
            返回游戏厅
          </Link>
          <h1>{title || "没有找到这个游戏"}</h1>
        </div>
      )}
      {slug === "garden" ? (
        <GardenGame />
      ) : slug === "gacha" ? (
        <GachaGame />
      ) : (
        (!slug || title) && (
          <Games user={user} game={games.find((g) => g === slug)} />
        )
      )}
    </div>
  );
}
