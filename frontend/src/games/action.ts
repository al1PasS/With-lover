import type { ActionGame } from "./rules";

// Keep integer steps in sync with ActionReplay.java. Only the input per step is submitted.
export const directions = ["向右", "向下", "向左", "向上"];
const delta = [1, 15, -1, -15];
type Base = { seed: number; tick: number; score: number; end: string };
export type Snake = Base & {
  game: "snake";
  body: number[];
  fruit: number;
  direction: number;
};
type Point = { x: number; y: number };
export type Space = Base & {
  game: "space";
  ship: number;
  lives: number;
  spawned: number;
  spawnAt: number;
  rocks: (Point & { speed: number })[];
  shots: Point[];
  bursts: (Point & { tick: number; missed: boolean })[];
};
export type Match = Snake | Space;

export function startMatch(game: ActionGame, id: string): Match {
  const base = { seed: parseInt(id.slice(-4), 16), tick: 0, score: 0, end: "" };
  return game === "snake"
    ? { ...base, game, body: [110, 109, 108], direction: 0, fruit: 114 }
    : {
        ...base,
        game,
        ship: 180,
        lives: 3,
        spawned: 0,
        spawnAt: 0,
        shots: [],
        rocks: [],
        bursts: [],
      };
}

function random(state: Match, size: number) {
  state.seed = (state.seed * 25173 + 13849) & 65535;
  return state.seed % size;
}

export function stepSnake(state: Snake, direction: number) {
  if (Math.abs(direction - state.direction) !== 2) state.direction = direction;
  state.tick++;
  const head = state.body[0],
    next = head + delta[state.direction];
  const eating = next === state.fruit;
  if (next < 0 || next >= 225 || Math.abs((head % 15) - (next % 15)) > 1)
    state.end = "撞到围栏了";
  else if (state.body.slice(0, eating ? undefined : -1).includes(next))
    state.end = "咬到自己了";
  if (state.end) return;
  state.body.unshift(next);
  if (eating) {
    state.score += 10;
    do state.fruit = random(state, 225);
    while (state.body.includes(state.fruit));
  } else state.body.pop();
  if (state.score === 120) state.end = "草莓全部收齐！";
  else if (state.tick === 600) state.end = "走完了 600 步";
}

export function stepSpace(state: Space, move: number) {
  const { tick, spawned, rocks, shots } = state;
  state.ship = Math.min(
    340,
    Math.max(20, state.ship + (move === 1 ? -8 : move === 2 ? 8 : 0)),
  );
  if (tick === state.spawnAt && spawned < 30) {
    const wave = Math.floor(spawned / 10);
    rocks.push({
      x: spawned === 0 ? 180 : 20 + random(state, 321),
      y: 12,
      speed: 3 + wave,
    });
    state.spawnAt += 36 - wave * 6;
    state.spawned++;
  }
  if (tick % 6 === 0) shots.push({ x: state.ship, y: 300 });
  shots.forEach((shot) => (shot.y -= 12));
  state.bursts = state.bursts.filter((burst) => tick - burst.tick < 10);
  state.rocks = rocks.filter((rock) => {
    rock.y += rock.speed;
    const hit = shots.findIndex(
      (shot) =>
        Math.abs(shot.x - rock.x) <= 16 && Math.abs(shot.y - rock.y) <= 19,
    );
    if (hit >= 0) {
      shots.splice(hit, 1);
      state.score += 4;
    } else if (rock.y >= 320) state.lives--;
    else return true;
    state.bursts.push({ ...rock, tick, missed: hit < 0 });
    return false;
  });
  state.shots = shots.filter((shot) => shot.y >= 0);
  state.tick++;
  if (state.lives <= 0) state.end = "护盾耗尽了";
  else if (state.spawned === 30 && !state.rocks.length)
    state.end = "星球守住了！";
}
