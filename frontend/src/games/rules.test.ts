import { describe, expect, it } from "vitest";
import { duelPoints, letterPoints, matchedCards, prompts } from "./rules";

describe("双人游戏厅", () => {
  it("每封信有五道不同的题，最初六封覆盖整个题库", () => {
    const rounds = Array.from({ length: 60 }, (_, i) => prompts(i + 1));
    for (const row of rounds) expect(new Set(row).size).toBe(5);
    expect(new Set(rounds.slice(0, 6).flat()).size).toBe(30);
  });
  it("只按各自猜对的题目计分", () => {
    const a = "0000011111",
      b = "1111100011";
    expect(letterPoints(a, b)).toBe(100);
    expect(letterPoints(b, a)).toBe(60);
  });
  it("三种手势各有一个胜、平、负", () => {
    expect(
      [0, 1, 2].map((h) => [0, 1, 2].map((b) => duelPoints(h, b))),
    ).toEqual([
      [10, 0, 20],
      [20, 10, 0],
      [0, 20, 10],
    ]);
  });
  it("翻牌时失败的尝试和落单的牌不计入已配对", () => {
    expect([
      ...matchedCards({
        moves: [0, 1, 0, 3, 1],
        faces: [7, 2, 7, 7, 2],
        score: null,
      }),
    ]).toEqual([3, 0]);
  });
});
