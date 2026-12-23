import type { CardGame, Hand, Turn } from "./rules";

export const ranks = [
  "A",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
];

export function handValue(cards: number[]) {
  const sum = cards.reduce(
    (total, card) => total + Math.min(10, (card % 13) + 1),
    0,
  );
  return sum <= 11 && cards.some((card) => card % 13 === 0) ? sum + 10 : sum;
}

export function guessPoints({ moves, faces }: Turn) {
  return moves.slice(1).map((move, i) => {
    const gap = (faces[i + 1] % 13) - (faces[i] % 13);
    return gap === 0 ? 5 : gap > 0 === (move === 2) ? 10 : 0;
  });
}

// Demo only. The real game deals and scores on the server.
export function cardTurn(
  game: CardGame,
  deck: number[],
  moves: number[],
): Turn {
  const turn: Turn = { moves, faces: [], score: null };
  if (game === "highlow") {
    turn.faces = deck.slice(0, moves.length);
    if (moves.length === 11)
      turn.score = guessPoints(turn).reduce<number>((a, b) => a + b, 0);
    return turn;
  }
  const hands: Hand[] = [];
  let index = 0;
  for (const move of moves) {
    if (move === 0)
      hands.push({
        player: [deck[index++], deck[index++]],
        dealer: [deck[index++], deck[index++]],
        points: null,
      });
    const hand = hands[hands.length - 1];
    if (move === 1) hand.player.push(deck[index++]);
    const mine = handValue(hand.player);
    if (move !== 2 && mine < 21 && handValue(hand.dealer) !== 21) continue;
    while (mine <= 21 && handValue(hand.dealer) < 17)
      hand.dealer.push(deck[index++]);
    const theirs = handValue(hand.dealer);
    hand.points =
      mine > 21
        ? 0
        : theirs > 21 || mine > theirs
          ? 40
          : mine === theirs
            ? 20
            : 0;
  }
  const last = hands[hands.length - 1];
  if (last?.points === null) last.dealer = last.dealer.slice(0, 1);
  else if (hands.length === 3)
    turn.score = hands.reduce((sum, hand) => sum + hand.points!, 0);
  return { ...turn, hands };
}
