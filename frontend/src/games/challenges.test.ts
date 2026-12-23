import { expect, it } from "vitest";
import {
  startMatch,
  stepSnake,
  stepSpace,
  type Snake,
  type Space,
} from "./action";
import { cardTurn, handValue } from "./cards";

it("贪吃蛇不能原地掉头，吃到草莓后增长并在围栏停下", () => {
  const snake = startMatch("snake", "1234") as Snake;
  for (let i = 0; i < 4; i++) stepSnake(snake, 2);
  expect(snake).toMatchObject({
    direction: 0,
    body: [114, 113, 112, 111],
    fruit: 14,
    score: 10,
  });
  for (let i = 0; i < 6; i++) stepSnake(snake, 0);
  expect(snake.end).toBe("撞到围栏了");
  expect(snake.tick).toBe(10);
});
it("蛇尾移开可以进入，咬到身体会结束", () => {
  const snake = startMatch("snake", "1234") as Snake;
  snake.body = [16, 15, 30, 31];
  stepSnake(snake, 1);
  expect(snake.end).toBe("");
  snake.body.push(30);
  stepSnake(snake, 2);
  expect(snake.end).toBe("咬到自己了");
});
it("星球保卫战根据命中与漏网分别加分和扣护盾", () => {
  const space = startMatch("space", "1234") as Space;
  for (let i = 0; i < 211; i++) stepSpace(space, 0);
  expect(space).toMatchObject({ score: 8, lives: 0, end: "护盾耗尽了" });
});
it("飞船追踪陨石可守住三波并达到满分", () => {
  const space = startMatch("space", "1234") as Space;
  while (!space.end && space.tick < 1200) {
    const dx = (space.rocks[0]?.x ?? 180) - space.ship;
    stepSpace(space, Math.abs(dx) <= 4 ? 0 : dx < 0 ? 1 : 2);
  }
  expect(space).toMatchObject({
    tick: 901,
    score: 120,
    lives: 3,
    end: "星球守住了！",
  });
});
it("猜大小不比较花色，同点得 5 分，十次后结算", () => {
  const deck = [0, 13, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const moves = [0, 1, ...Array(9).fill(2)];
  expect(cardTurn("highlow", deck, [0, 1])).toMatchObject({
    faces: [0, 13],
    score: null,
  });
  expect(cardTurn("highlow", deck, moves).score).toBe(95);
});
it("二十一点自动调整 A、隐藏底牌，并在第三手结束时累计得分", () => {
  expect(handValue([0, 13, 8])).toBe(21);
  expect(handValue([0, 13, 10])).toBe(12);
  const deck = [9, 10, 25, 7, 8, 23, 11, 21, 0, 12, 6, 24];
  const deal = cardTurn("blackjack", deck, [0]);
  expect(deal.hands).toEqual([{ player: [9, 10], dealer: [25], points: null }]);
  expect(cardTurn("blackjack", deck, [0, 1]).hands?.[0].points).toBe(0);
  expect(cardTurn("blackjack", deck, [0, 2, 0, 2, 0]).score).toBe(100);
});
