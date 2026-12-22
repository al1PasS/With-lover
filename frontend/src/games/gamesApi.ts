import { activityChanged, demoActivity } from "../Activity";
import { ApiError, request } from "../api/client";
import { demoIdentity, demoMemberName } from "../members";
import { couple } from "../profile";
import {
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
type DemoData = {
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
    pending?.player,
    ...(reveal || []).map((r) => r.player),
    ...scores.map((s) => s.player),
    couple.female,
    couple.male,
  ].find((p) => p && p !== me)!;
  const mine = reveal?.find((r) => r.player === me);
  const theirs = reveal?.find((r) => r.player !== me);
  return {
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

export function newRun(game: Solo) {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const id = Array.from(
    bytes,
    (n, i) =>
      ([4, 6, 8, 10].includes(i) ? "-" : "") + n.toString(16).padStart(2, "0"),
  ).join("");
  const deck = demo
    ? [...(game === "memory" ? "0123456701234567" : "001122")].map(Number)
    : [];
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
  const next: Turn = {
    moves: [...current.moves, choice],
    faces: [...current.faces, run.deck[game === "memory" ? choice : move.turn]],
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
  if (next.score !== null) {
    const data = read();
    add(data, demoIdentity(user), game, next.score);
    localStorage.setItem(key, JSON.stringify(data));
    demoActivity(
      "games",
      game,
      "completed",
      titles[game],
      `完成一局，得了 ${next.score} 分`,
      "/play/" + game,
    );
  }
  return next;
}
