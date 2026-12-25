import { cardTurn } from "./cards";
import { activityChanged, demoActivity } from "../Activity";
import { ApiError, request } from "../api/client";
import { demoIdentity, demoMemberName } from "../members";
import { couple } from "../profile";
import {
  awards,
  normalizeGuess,
  type PairGame,
  type Challenge,
  type ActionGame,
  type Replay,
  type Draft,
  type Guess,
  duelPoints,
  games,
  letterPoints,
  matchedCards,
  titles,
  type Hall,
  type Game,
  type Letter,
  type Move,
  type Solo,
  type Turn,
} from "./rules";

export const demo = import.meta.env.VITE_DEMO !== "false";
const key = "shiguang:arcade";
type Envelope = Letter & { player: string };
const demoWords =
  "牙刷 毛巾 肥皂 梳子 吹风机 牙膏 拖鞋 镜子 洗衣机 衣架 雨伞 钥匙 书包 帽子 围巾 手套 眼镜 手表 自行车 行李箱 勺子 筷子 叉子 平底锅 电饭煲 冰箱 菜刀 水壶 杯子 碗 台灯 闹钟 沙发 椅子 枕头 剪刀 铅笔 橡皮 尺子 书本 手机 耳机 键盘 鼠标 相机 电视机 遥控器 电风扇 插线板 手电筒 扫帚 拖把 垃圾桶 纸巾盒 水桶 花瓶 篮球 羽毛球拍 钱包 口罩".split(
    " ",
  );
type DemoChallenge = Omit<Challenge, "mine" | "answer"> & {
  player: string;
  answer: string;
  media?: string;
};
type DemoData = {
  challenges?: DemoChallenge[];
  scores: {
    game: Game;
    player: string;
    best: number;
    plays: number;
    last: number;
  }[];
  pending?: Envelope;
  reveal?: [Envelope, Envelope];
};
function read(): DemoData {
  return JSON.parse(localStorage.getItem(key) || '{"scores":[]}');
}
function add(data: DemoData, player: string, game: Game, score: number) {
  const prev = data.scores.find((s) => s.game === game && s.player === player);
  if (prev) {
    prev.plays++;
    prev.best = Math.max(prev.best, score);
    prev.last = score;
  } else data.scores.push({ game, player, best: score, plays: 1, last: score });
}

function demoHall(data: DemoData, me: string): Hall {
  const { pending, reveal, scores } = data;
  const other = [
    ...(data.challenges || []).map((c) => c.player),
    pending?.player,
    ...(reveal || []).map((r) => r.player),
    ...scores.map((s) => s.player),
    couple.female,
    couple.male,
  ].find((p) => p && p !== me)!;
  const mine = reveal?.find((r) => r.player === me);
  const theirs = reveal?.find((r) => r.player !== me);
  return {
    drawWords: demoWords,
    challenges: (data.challenges || [])
      .filter((c) => c.player === me || c.player === other)
      .map(({ player, media, answer, hint, ...c }) => ({
        ...c,
        mine: player === me,
        answer: player === me || c.score !== null ? answer : null,
        hint: player === me || c.guesses.length ? hint : "",
      })),
    mailbox: {
      round: (reveal?.[0].round ?? 0) + 1,
      status: !pending ? "open" : pending.player === me ? "sent" : "received",
      result:
        mine && theirs
          ? { round: mine.round, mine: mine.choices, theirs: theirs.choices }
          : null,
    },
    standings: games.flatMap((game) =>
      [me, other]
        .map((player) => {
          const item = scores.find(
            (s) => s.game === game && s.player === player,
          );
          return {
            game,
            name: demoMemberName(player),
            mine: player === me,
            best: item?.best ?? null,
            plays: item?.plays ?? 0,
            last: item?.last ?? null,
          };
        })
        .sort((a, b) => (b.best ?? -1) - (a.best ?? -1)),
    ),
  };
}

export async function getHall(user: string, signal: AbortSignal) {
  return demo
    ? demoHall(read(), demoIdentity(user))
    : request<Hall>("/games", { signal });
}

export async function sendLetter(user: string, letter: Letter) {
  if (!demo)
    return request<Hall>("/games/letters", {
      method: "POST",
      body: JSON.stringify(letter),
    });
  const me = demoIdentity(user);
  const data = read();
  const { round, status } = demoHall(data, me).mailbox;
  if (round !== letter.round || status === "sent")
    throw new ApiError("信箱有更新，请再试一次", 409);
  const envelope = { ...letter, player: me };
  if (data.pending) {
    const partner = data.pending;
    add(data, me, "letters", letterPoints(letter.choices, partner.choices));
    add(
      data,
      partner.player,
      "letters",
      letterPoints(partner.choices, letter.choices),
    );
    data.reveal = [partner, envelope];
    delete data.pending;
  } else data.pending = envelope;
  localStorage.setItem(key, JSON.stringify(data));
  demoActivity(
    "games",
    "letters",
    data.pending ? "sent" : "completed",
    titles.letters,
    data.pending
      ? "寄来了一封默契挑战，等你回信"
      : "回信了，快来揭晓两个人的答案",
    "/play/letters",
  );
  return demoHall(data, me);
}

export function runId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const id = Array.from(
    bytes,
    (n, i) =>
      ([4, 6, 8, 10].includes(i) ? "-" : "") + n.toString(16).padStart(2, "0"),
  ).join("");
  return id;
}

export function newRun(game: Solo) {
  const id = runId();
  const deck = !demo
    ? []
    : game === "memory" || game === "duel"
      ? [...(game === "memory" ? "0123456701234567" : "001122")].map(Number)
      : Array.from({ length: 52 }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return { id, deck };
}

export async function play(
  user: string,
  game: Solo,
  run: ReturnType<typeof newRun>,
  current: Turn,
  choice: number,
): Promise<Turn> {
  const move: Move = { id: run.id, turn: current.moves.length, choice };
  if (!demo) {
    const next = await request<Turn>(`/games/${game}/moves`, {
      method: "POST",
      body: JSON.stringify(move),
    });
    if (next.score !== null) activityChanged();
    return next;
  }
  const moves = [...current.moves, choice];
  const next: Turn =
    game === "blackjack" || game === "highlow"
      ? cardTurn(game, run.deck, moves)
      : {
          moves,
          faces: [
            ...current.faces,
            run.deck[game === "memory" ? choice : move.turn],
          ],
          score: null,
        };
  if (game === "duel" && next.moves.length === 6)
    next.score = next.moves.reduce(
      (sum, hand, i) => sum + duelPoints(hand, next.faces[i]),
      0,
    );
  if (game === "memory") {
    const pairs = matchedCards(next).size / 2;
    if (pairs === 8 || next.moves.length === 36)
      next.score = 10 * pairs + 36 - next.moves.length;
  }
  if (next.score !== null) recordDemoScore(user, game, next.score);
  return next;
}

function recordDemoScore(
  user: string,
  game: Solo | ActionGame | "camp",
  score: number,
) {
  const data = read();
  add(data, demoIdentity(user), game, score);
  localStorage.setItem(key, JSON.stringify(data));
  demoActivity(
    "games",
    game,
    "completed",
    titles[game],
    `完成一局，得了 ${score} 分`,
    "/play/" + game,
  );
}

export async function finishAction(
  user: string,
  game: ActionGame | "camp",
  replay: Replay,
  score: number,
) {
  if (demo) {
    recordDemoScore(user, game, score);
    return score;
  }
  const result = await request<{ score: number }>(`/games/${game}/replay`, {
    method: "POST",
    body: JSON.stringify(replay),
  });
  activityChanged();
  return result.score;
}

type Command =
  | { action: "send"; draft: Draft }
  | { action: "guess"; guess: Guess }
  | { action: "withdraw"; id: string };

export async function getMedia(
  game: PairGame,
  id: string,
  signal: AbortSignal,
) {
  if (!demo)
    return (
      await request<{ media: string }>(`/games/${game}/challenges/${id}`, {
        signal,
      })
    ).media;
  const media = read().challenges?.find(
    (c) => c.id === id && c.game === game,
  )?.media;
  if (!media) throw new Error("这一题已结束或被撤回");
  return media;
}

export async function challengeAction(
  user: string,
  game: PairGame,
  command: Command,
): Promise<Hall> {
  if (!demo) {
    const base = "/games/" + game;
    if (command.action === "withdraw")
      return request(base + "/challenges/" + command.id, { method: "DELETE" });
    const send = command.action === "send";
    return request(base + (send ? "/challenges" : "/guesses"), {
      method: "POST",
      body: JSON.stringify(send ? command.draft : command.guess),
    });
  }
  const data = read();
  const me = demoIdentity(user);
  const rows = (data.challenges ??= []);
  const mine = rows.find((c) => c.game === game && c.player === me);
  const conflict = new ApiError("题目已更新，请查看最新进度", 409);
  let summary = "";
  if (command.action === "send") {
    const { id, answer, hint, media, previousId } = command.draft;
    if (mine?.id === id) return demoHall(data, me);
    if (mine && (mine.score === null || previousId !== mine.id)) throw conflict;
    const options: string[] = [];
    if (game === "draw") {
      options.push(answer);
      while (options.length < 4) {
        const word = demoWords[Math.floor(Math.random() * demoWords.length)];
        if (!options.includes(word))
          options.splice(
            Math.floor(Math.random() * (options.length + 1)),
            0,
            word,
          );
      }
    }
    data.challenges = rows.filter((c) => c !== mine);
    data.challenges.push({
      id,
      game,
      player: me,
      answer,
      hint,
      media,
      options,
      guesses: [],
      score: null,
    });
    summary =
      game === "draw"
        ? "画了一件日常物品，等你来猜"
        : "哼了一小段旋律，等你来猜歌名";
  } else if (command.action === "withdraw") {
    if (!mine || mine.id !== command.id || mine.score !== null) throw conflict;
    data.challenges = rows.filter((c) => c !== mine);
    summary = "撤回了一道题";
  } else {
    const { id, turn, text } = command.guess;
    const c = rows.find(
      (c) => c.id === id && c.game === game && c.player !== me,
    );
    if (!c || c.guesses.length !== turn || c.score !== null) throw conflict;
    const key = normalizeGuess(text);
    if (!key || c.guesses.some((prev) => normalizeGuess(prev) === key))
      throw new Error("换个答案再试一次");
    c.guesses.push(text);
    const hit = key === normalizeGuess(c.answer);
    if (hit || c.guesses.length === awards[game].length) {
      c.score = hit ? awards[game][turn] : 0;
      add(data, me, game, c.score);
      delete c.media;
      summary = hit ? `猜对了，得到 ${c.score} 分` : "这次没猜中，来看看答案吧";
    }
  }
  localStorage.setItem(key, JSON.stringify(data));
  if (summary)
    demoActivity(
      "games",
      game,
      command.action === "guess"
        ? "completed"
        : command.action === "send"
          ? "sent"
          : "withdrawn",
      titles[game],
      summary,
      "/play/" + game,
    );
  return demoHall(data, me);
}
