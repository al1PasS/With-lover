import type { components } from "../../api/schema";
import {
  blocked,
  water,
  camp,
  distance,
  nodes,
  paths,
  sites,
  type Point,
  type Resource,
} from "./terrain";
export type Checkpoint = components["schemas"]["CampCheckpoint"];
export const dayLength = 120;
export const recipes = [
  { name: "石斧", wood: 2, stone: 2, detail: "砍树多得 2 木" },
  { name: "猎矛", wood: 4, stone: 2, detail: "攻击翻倍，射程更远" },
  { name: "护甲", wood: 5, stone: 5, detail: "受到的伤害减半" },
  { name: "提灯", wood: 3, stone: 3, detail: "夜间照明范围翻倍" },
];
export const names = { wood: "木材", stone: "石料", food: "食物" };
export const beaconCost = 6;
function enemies() {
  const spawns = [...sites, ...paths.flatMap((path) => path.slice(2, 5))];
  return spawns.map((pos, id) => ({
    ...pos,
    id,
    origin: pos,
    hp: id < 4 ? 90 : 40,
    cooldown: 0,
    flash: 0,
    face: 1,
  }));
}
export function createWorld(saved?: Checkpoint["state"]) {
  const player =
    saved && !blocked(saved.x, saved.y)
      ? { x: saved.x, y: saved.y }
      : { x: camp.x + 31, y: camp.y + 36 };
  const wolves = enemies();
  for (const id of saved?.defeated ?? []) if (wolves[id]) wolves[id].hp = 0;
  return {
    player,
    wolves,
    elapsed: (saved?.elapsed ?? 0) / 1000,
    health: saved?.health ?? 100,
    hunger: saved?.hunger ?? 95,
    wood: saved?.wood ?? 0,
    stone: saved?.stone ?? 0,
    food: saved?.food ?? 2,
    equipment: saved?.equipment ?? 0,
    lights: saved?.lights ?? 0,
    harvested: new Set(saved?.harvested),
    pin: -1,
    face: 1,
    walk: 0,
    strike: 0,
    hurt: 0,
    dash: 0,
    lastDir: { x: 1, y: 0 },
    swing: 0,
    message: saved ? "已回到上次存档" : "点砍树或按 F，收集第一份木材",
    notice: 4,
    end: "",
    started: false,
  };
}
export type World = ReturnType<typeof createWorld>;
// Integer rounding at a shoreline must not move a saved position into water.
export function landPosition({ x, y }: Point) {
  const px = Math.round(x),
    py = Math.round(y);
  if (!blocked(px, py)) return { x: px, y: py };
  for (const dx of [0, -1, 1])
    for (const dy of [0, -1, 1]) {
      if (!blocked(px + dx, py + dy)) return { x: px + dx, y: py + dy };
    }
  return { x: camp.x, y: camp.y };
}
export function snapshot(w: World): Checkpoint["state"] {
  return {
    version: 1,
    ...landPosition(w.player),
    elapsed: Math.floor(w.elapsed * 1000),
    health: Math.ceil(w.health),
    hunger: Math.ceil(w.hunger),
    wood: w.wood,
    stone: w.stone,
    food: w.food,
    equipment: w.equipment,
    lights: w.lights,
    harvested: [...w.harvested],
    defeated: w.wolves.filter((m) => m.hp <= 0).map((m) => m.id),
  };
}
export function notify(w: World, text: string) {
  w.message = text;
  w.notice = 2.6;
}
export function day(w: World) {
  return Math.min(7, 1 + Math.floor(w.elapsed / dayLength));
}
export function darkness(w: World) {
  const t = w.elapsed % dayLength;
  return Math.max(0, Math.min(1, (t - 72) / 14, (dayLength - t) / 10));
}
export function countLights(w: World) {
  return sites.filter((_, i) => w.lights & (1 << i)).length;
}
export function destination(w: World) {
  if (w.pin !== -1) return w.pin === 4 ? camp : sites[w.pin];
  const remaining = sites.filter((_, i) => !(w.lights & (1 << i)));
  return (
    remaining.sort(
      (a, b) => distance(w.player, a) - distance(w.player, b),
    )[0] ?? camp
  );
}
export function gatherTarget(w: World) {
  let target: Resource | undefined,
    closest = 83;
  for (const n of nodes) {
    if (
      Math.abs(n.x - w.player.x) > closest ||
      Math.abs(n.y - w.player.y) > closest ||
      w.harvested.has(n.id)
    )
      continue;
    const d = distance(w.player, n);
    if (d < closest) {
      closest = d;
      target = n;
    }
  }
  return target;
}
export function nearbySite(w: World) {
  return sites.findIndex(
    (s, i) => !(w.lights & (1 << i)) && distance(s, w.player) < 90,
  );
}
export function actionLabel(w: World) {
  const target = gatherTarget(w);
  if (nearbySite(w) >= 0) return "取灯";
  if (distance(camp, w.player) < 82 && w.lights === 15) return "点灯";
  if (target) return { wood: "砍树", stone: "采石", food: "摘果" }[target.kind];
  if (distance(camp, w.player) < 82) return "休息";
  return water(w.player.x, w.player.y, 38) ? "钓鱼" : "采集";
}
export function craft(w: World, i: number) {
  const r = recipes[i];
  if (
    w.end ||
    !r ||
    w.equipment & (1 << i) ||
    w.wood < r.wood ||
    w.stone < r.stone
  )
    return;
  w.wood -= r.wood;
  w.stone -= r.stone;
  w.equipment |= 1 << i;
  notify(w, r.name + "已装备");
}
export function interact(w: World) {
  if (w.end) return;
  w.started = true;
  const idx = nearbySite(w),
    n = gatherTarget(w),
    home = distance(camp, w.player) < 82;
  if (idx >= 0) {
    if (w.wolves[idx].hp > 0) return notify(w, "先击败附近的守卫，再取灯芯");
    w.lights |= 1 << idx;
    w.pin = -1;
    return notify(w, sites[idx].name + "灯芯入手 · " + countLights(w) + " / 4");
  }
  if (home && w.lights === 15) {
    if (w.wood < beaconCost || w.stone < beaconCost)
      return notify(w, "点亮信号灯需要 6 木、6 石");
    w.wood -= beaconCost;
    w.stone -= beaconCost;
    w.end = "四盏灯照亮了归途，救援船来了！";
    return;
  }
  if (n) {
    w.harvested.add(n.id);
    const qty = n.kind === "wood" && w.equipment & 1 ? 4 : 2;
    w[n.kind] = Math.min(999, w[n.kind] + qty);
    w.swing = Math.atan2(n.y - w.player.y, n.x - w.player.x);
    w.strike = 0.24;
    return notify(w, names[n.kind] + " +" + qty);
  }
  if (home) {
    if (w.health >= 100) return notify(w, "生命已满。沿小路去四方遗迹找灯芯");
    if (!w.wood) return notify(w, "添柴休息需要 1 木");
    w.wood--;
    w.health = Math.min(100, w.health + 40);
    return notify(w, "营火暖身，恢复生命");
  }
  if (water(w.player.x, w.player.y, 38)) {
    if (!w.wood) return notify(w, "需要 1 木制作鱼竿");
    w.wood--;
    w.food = Math.min(999, w.food + 2);
    return notify(w, "钓到了鱼，食物 +2");
  }
  notify(w, "靠近树木、岩石、浆果或水岸再采集");
}
export function eat(w: World) {
  if (w.end) return;
  if (!w.food) return notify(w, "去找红色浆果，或带木材到水边钓鱼");
  if (w.health >= 100 && w.hunger >= 99) return notify(w, "已经吃饱了");
  w.food--;
  w.hunger = Math.min(100, w.hunger + 35);
  w.health = Math.min(100, w.health + 18);
  notify(w, "补充饱食和生命");
}
export function attack(w: World) {
  if (w.end || w.strike > 0) return;
  w.started = true;
  const spear = w.equipment & 2;
  const hits = w.wolves.filter(
    (m) => m.hp > 0 && distance(m, w.player) < (spear ? 111 : 83),
  );
  w.strike = 0.39;
  w.swing = hits.length
    ? Math.atan2(hits[0].y - w.player.y, hits[0].x - w.player.x)
    : Math.atan2(w.lastDir.y, w.lastDir.x);
  for (const m of hits) {
    m.hp -= spear ? 30 : 15;
    m.flash = 0.2;
    if (m.hp <= 0) {
      w.food = Math.min(999, w.food + 1);
      notify(w, m.id < 4 ? "守卫已击败，接近石台取灯芯" : "击败野狼，食物 +1");
    }
  }
}
export function dash(w: World) {
  if (!w.end && w.dash <= 0) {
    w.started = true;
    w.dash = 2;
  }
}
function move(p: Point, dx: number, dy: number) {
  if (!blocked(p.x + dx, p.y)) p.x += dx;
  if (!blocked(p.x, p.y + dy)) p.y += dy;
}
export function tick(w: World, dir: Point, dt: number) {
  if (w.end || !w.started) return;
  const before = day(w);
  w.elapsed += dt;
  if (w.elapsed >= dayLength * 7) {
    w.end = "第七夜过去了，救援船没能找到营地";
    return;
  }
  if (before !== day(w)) {
    w.harvested.clear();
    notify(w, "天亮了，林中资源已恢复");
  }
  w.notice -= dt;
  w.strike = Math.max(0, w.strike - dt);
  w.hurt = Math.max(0, w.hurt - dt);
  w.dash = Math.max(0, w.dash - dt);
  const len = Math.hypot(dir.x, dir.y);
  if (len) {
    w.lastDir = { x: dir.x / len, y: dir.y / len };
    if (dir.x) w.face = Math.sign(dir.x);
  }
  if (len || w.dash > 1.78) {
    const speed = w.dash > 1.78 ? 470 : 158;
    move(w.player, w.lastDir.x * speed * dt, w.lastDir.y * speed * dt);
    w.walk += dt * 14;
  } else w.walk = 0;
  w.hunger = Math.max(0, w.hunger - dt * (len ? 0.62 : 0.32));
  if (!w.hunger) w.health -= dt * 2;
  for (const m of w.wolves) {
    if (m.hp <= 0) continue;
    m.cooldown -= dt;
    m.flash -= dt;
    const d = distance(w.player, m),
      boss = m.id < 4;
    const chase =
      d < (boss ? 265 : 185) + darkness(w) * 65 &&
      distance(m.origin, w.player) < 370;
    const angle = w.elapsed * 0.74 + m.id;
    const goal = chase
      ? w.player
      : {
          x: m.origin.x + Math.cos(angle) * 47,
          y: m.origin.y + Math.sin(angle) * 32,
        };
    const length = distance(m, goal);
    if (length > (chase ? 27 : 2) && m.flash <= 0) {
      const speed = ((chase ? (boss ? 94 : 75) : 38) * dt) / length;
      move(m, (goal.x - m.x) * speed, (goal.y - m.y) * speed);
      m.face = goal.x > m.x ? 1 : -1;
    }
    if (d < 47 && m.cooldown <= 0 && w.hurt <= 0 && w.dash <= 1.78) {
      m.cooldown = 1.25;
      w.hurt = 0.65;
      w.health -= (boss ? 18 : 10) * (w.equipment & 4 ? 0.5 : 1);
      notify(w, "野狼来袭！长按攻击或冲刺离开");
    }
  }
  if (w.health <= 0) {
    w.health = 0;
    w.end = w.hunger <= 0 ? "饥饿耗尽了体力" : "小熊受了重伤，探险结束";
  }
}
