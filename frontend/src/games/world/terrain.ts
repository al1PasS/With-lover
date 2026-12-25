export type Point = { x: number; y: number };
export const width = 4608,
  height = 3456;
export const camp = { x: 2304, y: 1728, name: "松湖营地" };
export const sites = [
  { x: 530, y: 546, name: "落枫谷", color: "#ff955d" },
  { x: 4050, y: 430, name: "白霜峰", color: "#83eaff" },
  { x: 4100, y: 2930, name: "萤火泽", color: "#cfa4ff" },
  { x: 590, y: 2980, name: "金穗原", color: "#ffdf66" },
];
export function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
export function biome(x: number, y: number) {
  const dx = x - camp.x,
    dy = y - camp.y;
  if (dx * dx + dy * dy < 820 ** 2) return 4;
  return dy < 0 ? (dx < 0 ? 0 : 1) : dx < 0 ? 3 : 2;
}
export const paths = sites.map((s, i) => {
  const bends = [
    [
      [1950, 1790],
      [1510, 1450],
      [1300, 880],
      [900, 840],
    ],
    [
      [2570, 1540],
      [2930, 1370],
      [3280, 800],
      [3730, 735],
    ],
    [
      [2650, 1970],
      [3150, 1980],
      [3410, 2400],
      [3730, 2700],
    ],
    [
      [2080, 2040],
      [1680, 2260],
      [1190, 2310],
      [960, 2750],
    ],
  ];
  return [camp, ...bends[i].map(([x, y]) => ({ x, y })), s];
});
export const lakes = [
  [1940, 1460, 245, 166],
  [1740, 1360, 160, 145],
  [2250, 530, 480, 265],
  [2110, 770, 200, 140],
  [2810, 930, 175, 162],
  [685, 1490, 298, 305],
  [440, 1220, 155, 160],
  [1230, 410, 260, 195],
  [3890, 1490, 390, 325],
  [4220, 1670, 205, 200],
  [3450, 1640, 155, 130],
  [2080, 2880, 390, 280],
  [2500, 3070, 305, 210],
  [2760, 2530, 258, 230],
  [620, 2320, 226, 165],
  [1490, 2930, 160, 240],
  [3900, 2200, 222, 208],
];
export function blocked(x: number, y: number, margin = 0) {
  return (
    x < 35 + margin ||
    x > width - 35 - margin ||
    y < 35 + margin ||
    y > height - 35 - margin ||
    water(x, y, margin)
  );
}
export function water(x: number, y: number, margin = 0) {
  return lakes.some(
    ([cx, cy, w, h]) =>
      ((x - cx) / (w + margin)) ** 2 + ((y - cy) / (h + margin)) ** 2 < 1,
  );
}
export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export type Resource = Point & { kind: "wood" | "stone" | "food"; id: number };
function onRoad(p: Point) {
  return paths.some((path) =>
    path.slice(1).some((b, i) => {
      const a = path[i],
        dx = b.x - a.x,
        dy = b.y - a.y;
      const t = Math.max(
        0,
        Math.min(
          1,
          ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy),
        ),
      );
      return distance(p, { x: a.x + t * dx, y: a.y + t * dy }) < 48;
    }),
  );
}
// Keep seed and ordering stable. Checkpoints refer to nodes by index.
function resources() {
  const nodes: Resource[] = [];
  function add(x: number, y: number, kind: Resource["kind"]) {
    nodes.push({ id: nodes.length, x, y, kind });
  }
  add(2414, 1740, "wood");
  add(2450, 1690, "wood");
  add(2200, 1806, "stone");
  add(2170, 1730, "food");
  add(2110, 1830, "wood");
  add(2425, 1860, "food");
  add(2350, 1580, "stone");
  add(2275, 1535, "wood");
  const rand = random(490);
  for (let x = 64; x < width; x += 96)
    for (let y = 64; y < height; y += 96) {
      const p = {
        x: Math.round(x + rand() * 75),
        y: Math.round(y + rand() * 75),
      };
      if (
        rand() < 0.23 ||
        blocked(p.x, p.y, 28) ||
        distance(p, camp) < 194 ||
        sites.some((s) => distance(p, s) < 140) ||
        onRoad(p)
      )
        continue;
      const n = rand(),
        zone = biome(p.x, p.y);
      add(
        p.x,
        p.y,
        n < 0.21 || (zone === 3 && n < 0.42)
          ? "food"
          : n < (zone === 1 ? 0.7 : 0.47)
            ? "stone"
            : "wood",
      );
    }
  return nodes;
}
export const nodes = resources();
export function inView(p: Point, w: number, h: number, obj: Point) {
  return (
    Math.abs(p.x - obj.x) < w / 2 + 120 && Math.abs(p.y - obj.y) < h / 2 + 150
  );
}
