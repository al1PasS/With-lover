import {
  biome,
  blocked,
  camp,
  distance,
  height,
  inView,
  lakes,
  nodes,
  paths,
  random,
  sites,
  width,
  type Point,
} from "./terrain";
import { darkness, destination, gatherTarget, type World } from "./exploration";

type C = CanvasRenderingContext2D;
const ground = ["#c9b56a", "#b8d0c4", "#82b7a1", "#e3c576", "#bad277"];
const ink = "#503f32";
function oval(
  c: C,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  stroke = "",
  line = 2,
) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = line;
    c.stroke();
  }
}
function poly(c: C, color: string, coords: number[], stroke = "", line = 2) {
  c.beginPath();
  c.moveTo(coords[0], coords[1]);
  for (let i = 2; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1]);
  if (color) {
    c.closePath();
    c.fillStyle = color;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = line;
    c.stroke();
  }
}
function shadow(c: C, r: number) {
  oval(c, 3, 1, r, r * 0.36, "#284e4144");
  oval(c, 0, 0, r * 0.63, r * 0.22, "#263a3738");
}
function river(c: C) {
  for (const [pad, color] of [
    [13, "#788e55"],
    [10, "#e6d596"],
    [4, "#fff0b1"],
    [0, "#7adacc"],
    [-10, "#49bbbd"],
    [-32, "#359da7"],
    [-65, "#368fa0"],
  ] as const) {
    c.beginPath();
    for (const [x, y, w, h] of lakes) {
      c.moveTo(x + w + pad, y);
      c.ellipse(x, y, w + pad, h + pad, 0, 0, Math.PI * 2);
    }
    c.fillStyle = color;
    c.fill();
  }
}
function roads(c: C, thick: number, color: string) {
  c.strokeStyle = color;
  c.lineWidth = thick;
  c.lineJoin = "round";
  c.lineCap = "round";
  for (const p of paths) {
    c.beginPath();
    c.moveTo(camp.x, camp.y);
    for (const pt of p) c.lineTo(pt.x, pt.y);
    c.stroke();
  }
}
function tile(tx: number, ty: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d")!,
    x = tx * 512,
    y = ty * 512;
  const rand = random(38532 + ty * 1341 + tx);
  c.translate(-x, -y);
  // Soft transitions between the four regions and the green clearing.
  for (const [i, color] of ground.entries()) {
    if (i === 4) {
      oval(c, camp.x, camp.y, 820, 820, color);
      break;
    }
    c.fillStyle = color;
    c.fillRect(
      i === 0 || i === 3 ? -1024 : camp.x,
      i < 2 ? -1024 : camp.y,
      width / 2 + 1024,
      height / 2 + 1024,
    );
  }
  for (let j = 0; j < 320; j++) {
    const px = x + rand() * 512,
      py = y + rand() * 512;
    oval(
      c,
      px,
      py,
      rand() * 58 + 4,
      rand() * 22 + 2,
      j % 2 ? "#fff6b61c" : "#527f4614",
    );
  }
  roads(c, 62, "#98774942");
  roads(c, 54, "#e3be80");
  roads(c, 41, "#f0d194");
  oval(c, camp.x, camp.y, 132, 93, "#e3be80");
  oval(c, camp.x, camp.y, 125, 86, "#efd090");
  river(c);
  for (let i = 0; i < 760; i++) {
    const px = x + rand() * 512,
      py = y + rand() * 512;
    if (px < 0 || px > width || py < 0 || py > height) continue;
    if (blocked(px, py)) {
      if (i % 4 === 0) oval(c, px, py, rand() * 13 + 3, 1.2, "#cdfff568");
      continue;
    }
    if (i % 3) {
      oval(
        c,
        px,
        py,
        1 + rand() * 4,
        1 + rand(),
        i % 2 ? "#fff7bd85" : "#57633333",
      );
      continue;
    }
    c.save();
    c.translate(px, py);
    poly(c, "#63843e71", [-5, 0, -9, -6, -2, -3, 0, -10, 1, -4, 6, -7, 3, 0]);
    if (i % 12 === 0) {
      oval(
        c,
        0,
        -7,
        2.6,
        2.6,
        ["#fff9cf", "#ffd455", "#ed9858", "#fcf8e1"][(i / 12) % 4],
      );
      oval(c, -5, -4, 2, 2, "#fffad6");
    }
    c.restore();
  }
  return canvas;
}
function pine(c: C, zone: number, id: number) {
  const snow = zone === 1;
  const colors =
    zone === 0
      ? ["#863f31", "#be5732", "#eb813c", "#ffbb59"]
      : zone === 3
        ? ["#695632", "#9f8235", "#d29e3e", "#ffe07a"]
        : zone === 2
          ? ["#1c5254", "#207669", "#459380", "#85b784"]
          : ["#244e40", "#2e7352", "#47955d", "#8cbe64"];
  shadow(c, 29);
  poly(c, "#97532e", [-6, 0, -5, -43, 5, -42, 7, 0, 0, -2], ink);
  if (id % 4 === 0) {
    for (const [x, y, r] of [
      [-14, -35, 21],
      [15, -39, 21],
      [0, -53, 24],
    ]) {
      oval(c, x, y, r, r, colors[1], colors[0], 3);
      oval(c, x - 3, y - 4, r - 2, r - 4, colors[2]);
      oval(c, x - 8, y - 9, r * 0.49, r * 0.45, snow ? "#effafa" : colors[3]);
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const b = 34 - i * 7,
        y = -16 - i * 18;
      poly(
        c,
        colors[1],
        [
          0,
          y - 45,
          -b,
          y - 3,
          -b * 0.5,
          y - 5,
          -b * 0.6,
          y + 1,
          -6,
          y - 2,
          0,
          y + 3,
          10,
          y - 3,
          b * 0.65,
          y,
          b * 0.53,
          y - 6,
          b,
          y - 4,
        ],
        colors[0],
        2.7,
      );
      poly(c, colors[2], [
        0,
        y - 44,
        -b * 0.9,
        y - 6,
        -5,
        y - 12,
        1,
        y - 8,
        b * 0.61,
        y - 13,
      ]);
      poly(c, snow ? "#f0ffff" : colors[3], [
        0,
        y - 44,
        -b * 0.73,
        y - 15,
        -5,
        y - 21,
        0,
        y - 17,
        b * 0.4,
        y - 23,
      ]);
    }
  }
}
function rock(c: C) {
  shadow(c, 25);
  poly(
    c,
    "#6e7782",
    [-22, -5, -14, -23, -5, -31, 11, -28, 22, -12, 17, 0, -8, 3],
    "#485360",
    2.6,
  );
  poly(c, "#aab3b5", [-21, -6, -12, -22, 1, -17, 6, -3, -8, 1]);
  poly(c, "#e3e4d6", [-13, -22, -5, -30, 10, -27, 14, -20, 1, -17]);
  poly(c, "#91979e", [3, -16, 15, -20, 20, -12, 6, -4]);
  oval(c, 19, 0, 7, 4, "#bbbcae", "#62666b");
}
function berries(c: C) {
  shadow(c, 24);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 13,
      y = i === 1 ? -20 : -10;
    oval(c, x, y, 13, 13, "#4d924e", "#326149", 2);
    oval(c, x - 2, y - 5, 10, 8, "#8fbb4c");
    for (const dx of [-4, 5]) {
      oval(c, x + dx, y - 1, 4, 4, "#ef5042", "#a83636", 1.2);
      oval(c, x + dx - 1, y - 2, 1.4, 1.4, "#ffeab4");
    }
  }
}
function tent(c: C) {
  shadow(c, 72);
  poly(c, "#f49736", [-69, 0, -24, -81, 31, -70, 76, -3, 18, 7], ink, 3);
  poly(c, "#ffd065", [-69, 0, -24, -81, 18, 7], ink, 3);
  poly(c, "#613939", [-51, 1, -25, -55, 2, 4], ink);
  poly(c, "#cc642d", [-24, -80, 32, -69, 76, -4, 34, -3]);
  poly(c, "#ffe7a1", [-24, -80, 32, -69, 37, -59, -18, -69]);
  poly(c, "", [-78, 2, -21, -87], ink, 3);
  poly(c, "", [-29, -88, 24, 9], ink, 3);
  poly(c, "#e55d49", [-23, -84, -21, -108, 6, -99, -21, -94], ink, 2);
  oval(c, 36, -33, 10, 13, "#ffe891", ink, 2);
  poly(c, "", [26, -33, 46, -33, 36, -33, 36, -46, 36, -21], ink, 2);
}
function flame(c: C, t: number) {
  shadow(c, 27);
  for (let i = 0; i < 8; i++)
    oval(
      c,
      Math.cos(i * 0.785) * 23,
      Math.sin(i * 0.785) * 11,
      7,
      5,
      "#a29c90",
      ink,
    );
  const glow = c.createRadialGradient(0, -16, 1, 0, -16, 50);
  glow.addColorStop(0, "#ffeb6fbb");
  glow.addColorStop(1, "#ff9c3000");
  c.fillStyle = glow;
  c.fillRect(-50, -66, 100, 100);
  poly(
    c,
    "#ff752b",
    [
      -13,
      -4,
      -16,
      -24,
      -8,
      -18,
      0,
      -42 + Math.sin(t * 9) * 4,
      8,
      -21,
      15,
      -27,
      14,
      -9,
      5,
      1,
      -6,
      1,
    ],
    "#bf4925",
  );
  oval(c, 0, -10, 8, 11, "#ffdf50");
  oval(c, 0, -6, 5, 6, "#fff9be");
  for (let i = 0; i < 5; i++)
    oval(
      c,
      Math.sin(i + t * 5) * 11,
      -20 - ((i * 19 + t * 26) % 40),
      1.7,
      2.1,
      "#fff1a4",
    );
}
function shrine(c: C, i: number, collected: boolean, t: number) {
  shadow(c, 49);
  for (let j = 0; j < 3; j++) {
    const b = 45 - j * 9,
      y = -j * 10;
    poly(
      c,
      "#697d7a",
      [-b, y, -b, y - 12, b, y - 12, b, y, b - 9, y + 3, -b + 9, y + 3],
      "#38504b",
    );
    oval(c, 0, y - 12, b, 6, "#b6c2a0", "#38504b");
  }
  if (collected) return;
  const color = sites[i].color;
  c.translate(0, -60 + Math.sin(t * 3) * 4);
  oval(c, 0, 0, 32, 32, "#fffac340");
  oval(c, 0, 0, 23, 23, "#fff5b440");
  poly(c, color, [0, -21, 14, 0, 0, 21, -14, 0], "#fffeed", 3);
  poly(c, "#ffffffa0", [0, -18, 0, 10, -10, -1]);
}
function bear(c: C, w: World) {
  shadow(c, 21);
  c.scale(w.face, 1);
  const swing = Math.sin(w.walk) * 4;
  c.translate(0, -Math.abs(swing) * 0.65);
  if (w.hurt > 0) c.globalAlpha = 0.68;
  for (const x of [-9, 9])
    oval(c, x + (x > 0 ? swing : -swing), -3, 7, 6, "#965338", ink, 2.4);
  oval(c, -12, -19, 11, 13, "#28756a", ink);
  oval(c, 1, -17, 14, 15, w.equipment & 4 ? "#839ba0" : "#bf7541", ink, 2.5);
  oval(c, 5, -15, 8, 9, "#efb879");
  poly(c, "#cf4039", [0, -24, -27, -26, -24, -32, -4, -30], "#762e29");
  oval(c, 1, -27, 15, 6, "#eb4f3e", "#863830", 2);
  for (const x of [-14, 16]) {
    oval(c, x, -49, 8, 8, "#be7544", ink, 2.5);
    oval(c, x, -49, 4, 4, "#703c30");
  }
  oval(c, 1, -39, 20, 16, "#d98749", ink, 2.6);
  oval(c, -2, -46, 12, 6, "#e99c58");
  oval(c, 7, -34, 10, 8, "#ffe0a5");
  for (const x of [-5, 14]) {
    oval(c, x, -41, 2.2, 3.2, "#332721");
    oval(c, x + 0.5, -42, 1, 1, "white");
  }
  oval(c, 7, -36, 3.7, 2.6, "#37251e");
  poly(c, "", [5, -32, 7, -31, 10, -32], ink, 1.4);
  oval(c, -5, -18 + Math.sin(w.walk) * 2, 5, 7, "#be7544", ink);
  if (w.equipment & 2) {
    poly(c, "", [13, -8, 29, -42], ink, 3);
    poly(c, "#dbe8df", [20, -36, 33, -49, 31, -33], ink);
  }
  if (w.equipment & 8) oval(c, -14, -13, 5, 7, "#fff69c", ink);
}
function wolf(c: C, m: World["wolves"][number]) {
  const boss = m.id < 4;
  shadow(c, 25);
  c.scale(m.face * (boss ? 1.28 : 1), boss ? 1.28 : 1);
  const fur = m.flash > 0 ? "#e89285" : boss ? "#614560" : "#506171";
  poly(c, fur, [-14, -17, -33, -32, -30, -12, -16, -9], ink, 2);
  oval(c, -5, -14, 20, 13, fur, ink, 2.3);
  for (const x of [-16, 7]) oval(c, x, -3, 5, 5, fur, ink);
  poly(
    c,
    fur,
    [-7, -19, -10, -44, 4, -36, 13, -36, 24, -45, 24, -22, 14, -13, 2, -13],
    ink,
    2.5,
  );
  poly(c, "#deded2", [-5, -23, 8, -26, 23, -22, 13, -13, 4, -14]);
  for (const x of [2, 16]) oval(c, x, -29, 2.8, 2.6, "#ffce48", ink, 1);
  oval(c, 10, -22, 4, 3, ink);
  if (boss)
    poly(
      c,
      "#ffb345",
      [-4, -37, -8, -52, 2, -46, 6, -56, 12, -45, 21, -52, 17, -37],
      ink,
    );
  c.fillStyle = "#462e3b";
  c.fillRect(-20, -65, 40, 5);
  c.fillStyle = "#ff7b65";
  c.fillRect(-20, -65, (40 * m.hp) / (boss ? 90 : 40), 5);
}
export function drawMap(c: C, w: World) {
  const scale = c.canvas.width / width;
  c.save();
  c.scale(scale, scale);
  for (let i = 0; i < 4; i++) {
    c.fillStyle = ground[i];
    c.fillRect(
      i === 0 || i === 3 ? 0 : width / 2,
      i < 2 ? 0 : height / 2,
      width / 2,
      height / 2,
    );
  }
  oval(c, camp.x, camp.y, 820, 820, ground[4]);
  roads(c, 50, "#fff2bf");
  river(c);
  const target = destination(w);
  for (const [i, p] of [...sites, camp].entries()) {
    const done = i < 4 && !!(w.lights & (1 << i));
    oval(
      c,
      p.x,
      p.y,
      90,
      90,
      done ? "#225849" : i === 4 ? "#bd612c" : sites[i].color,
      target === p ? "#fffbd3" : ink,
      target === p ? 46 : 20,
    );
    c.font = "bold 142px sans-serif";
    c.textAlign = "center";
    c.strokeStyle = "#fff9d9";
    c.lineWidth = 32;
    c.fillStyle = ink;
    const text = (done ? "✓ " : "") + p.name;
    c.strokeText(text, p.x, p.y + 241);
    c.fillText(text, p.x, p.y + 241);
  }
  oval(c, w.player.x, w.player.y, 60, 60, "#d93951", "#fff", 26);
  c.restore();
}
// Only nearby ground tiles are retained. Dynamic objects are depth-sorted each frame.
export function painter(canvas: HTMLCanvasElement) {
  const tiles = new Map<string, HTMLCanvasElement>();
  const c = canvas.getContext("2d", { alpha: false })!;
  return (w: World, t: number) => {
    const cssW = canvas.clientWidth,
      cssH = canvas.clientHeight;
    if (!cssW || !cssH) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const zoom = Math.min(1.22, Math.max(0.74, cssW / 840), cssH / 380);
    const vw = cssW / zoom,
      vh = cssH / zoom;
    const sw = Math.round(cssW * dpr),
      sh = Math.round(cssH * dpr);
    if (canvas.width !== sw || canvas.height !== sh) {
      canvas.width = sw;
      canvas.height = sh;
    }
    const camera = { x: w.player.x, y: w.player.y + vh * 0.04 };
    const left = camera.x - vw / 2,
      top = camera.y - vh / 2;
    c.setTransform(sw / vw, 0, 0, sh / vh, 0, 0);
    c.save();
    c.translate(-left, -top);
    c.lineCap = "round";
    c.lineJoin = "round";
    for (
      let x = Math.floor(left / 512);
      x <= Math.floor((left + vw) / 512);
      x++
    ) {
      for (
        let y = Math.floor(top / 512);
        y <= Math.floor((top + vh) / 512);
        y++
      ) {
        const key = x + ":" + y;
        let ground = tiles.get(key);
        if (!ground) {
          ground = tile(x, y);
          tiles.set(key, ground);
        }
        c.drawImage(ground, x * 512, y * 512, 513, 513);
      }
    }
    if (tiles.size > 30)
      for (const [key] of tiles) {
        const [x, y] = key.split(":").map(Number);
        if (
          !inView(camera, vw + 1024, vh + 1024, {
            x: x * 512 + 256,
            y: y * 512 + 256,
          })
        )
          tiles.delete(key);
      }
    c.strokeStyle = "#6b493a";
    c.lineWidth = 8;
    c.strokeRect(29, 29, width - 58, height - 58);
    c.fillStyle = "#24373191";
    c.beginPath();
    c.rect(left, top, vw, vh);
    c.rect(29, 29, width - 58, height - 58);
    c.fill("evenodd");
    const sprites: { pos: Point; draw: () => void }[] = [];
    const add = (pos: Point, draw: () => void) => {
      if (inView(camera, vw, vh, pos)) sprites.push({ pos, draw });
    };
    const target = gatherTarget(w);
    for (const node of nodes) {
      if (!inView(camera, vw, vh, node)) continue;
      if (w.harvested.has(node.id)) {
        oval(c, node.x, node.y, 10, 5, "#90663f75");
        continue;
      }
      if (target === node)
        oval(c, node.x, node.y, 32, 17, "#fff1a45e", "#fffac0", 3);
      add(node, () => {
        if (
          node.y > w.player.y &&
          node.y - w.player.y < 90 &&
          Math.abs(node.x - w.player.x) < 43
        )
          c.globalAlpha = 0.42;
        if (node.kind === "stone") rock(c);
        else if (node.kind === "wood") pine(c, biome(node.x, node.y), node.id);
        else berries(c);
      });
    }
    add({ x: camp.x - 53, y: camp.y - 24 }, () => tent(c));
    add({ x: camp.x + 5, y: camp.y }, () => flame(c, t));
    for (const [i, p] of sites.entries())
      add(p, () => shrine(c, i, !!(w.lights & (1 << i)), t));
    for (const m of w.wolves) if (m.hp > 0) add(m, () => wolf(c, m));
    add(w.player, () => bear(c, w));
    sprites.sort((a, b) => a.pos.y - b.pos.y);
    for (const sprite of sprites) {
      c.save();
      c.translate(sprite.pos.x, sprite.pos.y);
      sprite.draw();
      c.restore();
    }
    c.translate(w.player.x, w.player.y - 20);
    if (w.strike > 0) {
      c.beginPath();
      const r = (w.equipment & 2 ? 101 : 75) * (1 - w.strike * 0.6);
      c.arc(0, 0, r, w.swing - 1.15, w.swing + 1.15);
      c.lineWidth = 6;
      c.strokeStyle = "#fff8ccdc";
      c.stroke();
    }
    const dark = darkness(w);
    if (dark > 0) {
      const r = w.equipment & 8 ? 405 : 205;
      const grad = c.createRadialGradient(0, 0, 28, 0, 0, r);
      grad.addColorStop(0, "#ffca630f");
      grad.addColorStop(1, "#102049bb");
      c.globalAlpha = dark;
      c.fillStyle = grad;
      c.fillRect(-vw, -vh, 2 * vw, 2 * vh);
      c.globalAlpha = 1;
    }
    const dest = destination(w);
    if (distance(dest, w.player) > 95) {
      c.rotate(Math.atan2(dest.y - w.player.y, dest.x - w.player.x));
      poly(c, "#fff2a4", [62, 0, 44, -9, 48, 0, 44, 9], "#725337", 2);
    }
    c.restore();
  };
}
