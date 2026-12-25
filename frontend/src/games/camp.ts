// The replay codes and weather must stay in sync with CampReplay.java.
export const moves = [
  "砍柴",
  "捕鱼",
  "采石",
  "煮汤",
  "石斧",
  "渔网",
  "石炉",
  "信号塔",
  "过夜",
] as const;
export type Move = (typeof moves)[number];
export const builds = ["石斧", "渔网", "石炉", "信号塔"] as const;
export const costs = {
  石斧: [1, 2],
  渔网: [2, 1],
  石炉: [3, 3],
  信号塔: [5, 4],
} as const;

export function newCamp(id: string) {
  const seed = parseInt(id.slice(-4), 16);
  // Rotate and optionally reverse the same weather cycle for comparable runs.
  const cycle = ["晴天", "雨天", "大风", "晴天", "霜冻"] as const;
  const forecast = [
    "晴天",
    ...cycle.map((_, i) => cycle[(seed + (seed & 8 ? 4 : 1) * i) % 5]),
    "暴雪",
  ] as const;
  return {
    id,
    forecast,
    inputs: "",
    nights: 0,
    actions: 3,
    hp: 5,
    wood: 1,
    food: 2,
    stone: 0,
    tools: { 石斧: false, 渔网: false, 石炉: false, 信号塔: false },
    note: "先备好过夜的木柴和食物，再采石做工具。",
    end: "",
    score: 0,
  };
}
export type Camp = ReturnType<typeof newCamp>;

export function conditions(c: Camp) {
  const weather = c.forecast[Math.min(6, c.nights)];
  const wood =
    (weather === "暴雪" ? 4 : weather === "晴天" ? 2 : 3) -
    Number(c.tools.石炉);
  const food = weather === "霜冻" || weather === "暴雪" ? 3 : 2;
  const damage = Math.max(0, wood - c.wood) + Math.max(0, food - c.food);
  const chop = (weather === "大风" ? 1 : 2) + (c.tools.石斧 ? 2 : 0);
  const fish =
    (weather === "雨天" ? 3 : weather === "霜冻" ? 1 : 2) +
    (c.tools.渔网 ? 2 : 0);
  return { weather, wood, food, damage, chop, fish };
}
export function canMove(c: Camp, move: Move) {
  if (c.end) return false;
  if (move === "过夜") return c.actions === 0;
  if (!c.actions) return false;
  if (move === "煮汤") return c.hp < 5 && c.wood > 0 && c.food > 0;
  if (move === "砍柴" || move === "捕鱼" || move === "采石") return true;
  const [wood, stone] = costs[move];
  return !c.tools[move] && c.wood >= wood && c.stone >= stone;
}
export function stepCamp(c: Camp, move: Move): Camp {
  if (!canMove(c, move)) return c;
  const next = {
    ...c,
    inputs: c.inputs + moves.indexOf(move),
    actions: c.actions - 1,
  };
  const { chop, fish, wood, food, damage } = conditions(c);
  switch (move) {
    case "砍柴":
      next.wood += chop;
      next.note = "林间拾薪，木柴 +" + chop;
      break;
    case "捕鱼":
      next.food += fish;
      next.note = "湖边收获，食物 +" + fish;
      break;
    case "采石":
      next.stone += 2;
      next.note = "敲开河滩的岩块，石料 +2";
      break;
    case "煮汤":
      next.wood--;
      next.food--;
      next.hp = Math.min(5, c.hp + 2);
      next.note = "喝下热汤，生命 +" + (next.hp - c.hp);
      break;
    case "过夜":
      next.actions = 3;
      next.wood = Math.max(0, c.wood - wood);
      next.food = Math.max(0, c.food - food);
      next.hp = Math.max(0, c.hp - damage);
      next.note = damage
        ? "昨晚物资短缺，生命 −" + (c.hp - next.hp)
        : "平安度过第 " + (c.nights + 1) + " 夜。";
      if (next.hp === 0) next.end = "没能熬过第 " + (c.nights + 1) + " 夜";
      else {
        next.nights++;
        if (next.nights === 7)
          next.end = c.tools.信号塔
            ? "救援船看到了你的信号！"
            : "雪停了，你守住了营地！";
      }
      break;
    default: {
      const [w, s] = costs[move];
      next.wood -= w;
      next.stone -= s;
      next.tools = { ...c.tools, [move]: true };
      next.note =
        move === "信号塔"
          ? "信号亮了，坚持到第七夜就有救援。"
          : move + "已做好，本局持续生效。";
    }
  }
  next.score =
    next.nights * 10 +
    5 *
      (Number(next.tools.石斧) +
        Number(next.tools.渔网) +
        Number(next.tools.石炉)) +
    (next.nights === 7 ? next.hp * 3 + (next.tools.信号塔 ? 20 : 0) : 0);
  return next;
}
