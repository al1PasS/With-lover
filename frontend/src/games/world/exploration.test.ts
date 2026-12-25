import { expect, it } from "vitest";
import {
  actionLabel,
  attack,
  createWorld,
  craft,
  dash,
  day,
  eat,
  interact,
  snapshot,
  tick,
} from "./exploration";
import {
  blocked,
  camp,
  distance,
  nodes,
  paths,
  sites,
  type Point,
} from "./terrain";

const idle = { x: 0, y: 0 };
it("keeps the world idle until interaction, respects water, and refreshes deposits at dawn", () => {
  const w = createWorld();
  tick(w, idle, 1);
  expect(w.elapsed).toBe(0);
  expect(actionLabel(w)).toBe("砍树");
  interact(w);
  expect(w.wood).toBe(2);
  expect(w.harvested.has(0)).toBe(true);
  interact(w);
  expect(w.wood).toBe(2);
  w.player = { x: 2195, y: 1460 };
  for (let i = 0; i < 40; i++) tick(w, { x: -1, y: 0 }, 1 / 60);
  expect(w.player.x).toBeGreaterThanOrEqual(2185);
  expect(actionLabel(w)).toBe("采石");
  interact(w);
  expect(actionLabel(w)).toBe("钓鱼");
  interact(w);
  expect(w.food).toBe(4);
  w.elapsed = 119.99;
  tick(w, idle, 0.02);
  expect(day(w)).toBe(2);
  expect(w.harvested.size).toBe(0);
  w.elapsed = 839.99;
  tick(w, idle, 0.02);
  expect(w.end).toContain("第七夜");
});
it("limits overland movement, handles guard combat and restores inventory and depleted nodes", () => {
  const w = createWorld();
  w.started = true;
  dash(w);
  tick(w, { x: 1, y: 1 }, 0.05);
  expect(distance(w.player, { x: camp.x + 31, y: camp.y + 36 })).toBeCloseTo(
    23.5,
  );
  w.player = { ...sites[0] };
  interact(w);
  expect(w.lights).toBe(0);
  w.wood = 6;
  w.stone = 4;
  craft(w, 1);
  craft(w, 1);
  expect(w.wood).toBe(2);
  for (let i = 0; i < 3; i++) {
    attack(w);
    for (let j = 0; j < 25; j++) tick(w, idle, 0.02);
  }
  interact(w);
  expect(w.lights).toBe(1);
  w.harvested.add(3);
  const resumed = createWorld(snapshot(w));
  expect(snapshot(resumed)).toEqual(snapshot(w));
  expect(resumed.wolves[0].hp).toBe(0);
  expect(resumed.equipment).toBe(2);
});
it("supports a continuous no-cheat rescue on every trail, including eating and crafting", () => {
  const w = createWorld();
  w.started = true;
  function walk(to: Point) {
    for (let i = 0; i < 700 && distance(w.player, to) > 4; i++) {
      const dir = { x: to.x - w.player.x, y: to.y - w.player.y };
      if (w.health < 72 || w.hunger < 35) eat(w);
      attack(w);
      tick(w, dir, 1 / 30);
      if (w.end) throw Error(w.end);
    }
    expect(distance(w.player, to)).toBeLessThanOrEqual(4);
  }
  const wood = nodes
    .filter((n) => n.kind === "wood" && distance(n, camp) < 430)
    .slice(0, 5);
  const stone = nodes
    .filter((n) => n.kind === "stone" && distance(n, camp) < 430)
    .slice(0, 4);
  for (const node of [...wood, ...stone]) {
    walk(node);
    interact(w);
  }
  craft(w, 1);
  expect(w.equipment).toBe(2);
  walk(camp);
  for (const path of paths) {
    for (const p of path) walk(p);
    for (let i = 0; i < 100; i++) {
      attack(w);
      tick(w, idle, 1 / 30);
    }
    interact(w);
    for (const p of path.slice().reverse()) walk(p);
  }
  expect(w.lights).toBe(15);
  interact(w);
  expect(w.end).toContain("救援船来了");
  expect(nodes.every((n) => !blocked(n.x, n.y))).toBe(true);
});

it("keeps a shoreline checkpoint on land instead of resetting to camp", () => {
  const w = createWorld();
  w.player = { x: 2184.409, y: 1472 };
  const loaded = createWorld(snapshot(w));
  expect(blocked(loaded.player.x, loaded.player.y)).toBe(false);
  expect(distance(w.player, loaded.player)).toBeLessThan(2);
});
