import type { Match, Snake, Space } from "./action";
type Pen = CanvasRenderingContext2D;

function oval(
  c: Pen,
  x: number,
  y: number,
  r: number,
  color: string,
  height = r,
) {
  c.beginPath();
  c.ellipse(x, y, r, height, 0, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}

function orchard(c: Pen, state: Snake, dark: boolean) {
  c.fillStyle = dark ? "#294742" : "#e1efcf";
  c.fillRect(0, 0, 360, 360);
  c.fillStyle = dark ? "#32504b" : "#d7eac4";
  for (let i = 0; i < 225; i += 2)
    c.fillRect((i % 15) * 24, Math.floor(i / 15) * 24, 24, 24);
  const x = (state.fruit % 15) * 24 + 12,
    y = Math.floor(state.fruit / 15) * 24 + 12;
  oval(c, x, y, 11, "#fff5cb");
  c.fillStyle = "#dc3d60";
  c.fill(new Path2D(`M${x} ${y - 6} c13 -5 8 9 0 15 c-8 -5 -13 -20 0 -15`));
  oval(c, x - 3, y - 7, 4, "#378552", 2);
  oval(c, x + 3, y - 7, 4, "#378552", 2);
  for (const offset of [-3, 0, 3])
    oval(c, x + offset, y + (offset ? -1 : 3), 1, "#ffe4a3");
  const cells = state.body.map((n) => [
    (n % 15) * 24 + 12,
    Math.floor(n / 15) * 24 + 12,
  ]);
  c.lineJoin = c.lineCap = "round";
  c.beginPath();
  for (const [px, py] of cells) c.lineTo(px, py);
  c.strokeStyle = dark ? "#90d4b6" : "#217863";
  c.lineWidth = 19;
  c.stroke();
  c.lineWidth = 13;
  c.strokeStyle = dark ? "#4a9876" : "#5ab07a";
  c.stroke();
  for (const [px, py] of cells.slice(1)) oval(c, px, py, 3.2, "#a6e28e");
  c.save();
  c.translate(cells[0][0], cells[0][1]);
  c.rotate((state.direction * Math.PI) / 2);
  oval(c, 0, 0, 12, "#236656");
  oval(c, 0, 0, 10.5, "#83d482");
  for (const offset of [-5, 5]) {
    oval(c, 3, offset, 3.7, "#fffef0");
    oval(c, 4, offset, 2.2, "#2e3443");
    oval(c, -3, offset, 2, "#ff9d86", 1.3);
  }
  c.restore();
}

function meteor(c: Pen, x: number, y: number) {
  oval(c, x, y, 15, "#ffc499");
  oval(c, x, y, 13.5, "#c46067");
  oval(c, x - 1, y - 2, 12, "#f08c73");
  for (const [dx, dy, r] of [
    [-5, -3, 4],
    [6, 2, 3],
    [-3, 7, 2],
  ]) {
    oval(c, x + dx, y + dy + 1, r, "#ffbc85");
    oval(c, x + dx, y + dy, r, "#bb5762");
  }
}

function orbit(c: Pen, state: Space, reduced: boolean) {
  const bg = c.createLinearGradient(0, 0, 0, 360);
  bg.addColorStop(0, "#242446");
  bg.addColorStop(1, "#6960a1");
  c.fillStyle = bg;
  c.fillRect(0, 0, 360, 360);
  for (let i = 0; i < 62; i++) {
    oval(
      c,
      (i * 79) % 360,
      (i * i * 31 + (reduced ? 0 : state.tick * 0.45)) % 360,
      i % 4 === 0 ? 1.4 : 0.8,
      "#fff7e0b5",
    );
  }
  c.save();
  c.translate(295, 65);
  c.rotate(-0.3);
  oval(c, 0, 0, 32, "#a7a1e34f");
  c.beginPath();
  c.ellipse(0, 0, 51, 10, 0, 0, Math.PI);
  c.strokeStyle = "#c7b9ff85";
  c.lineWidth = 6;
  c.stroke();
  c.restore();
  oval(c, 180, 512, 364, "#add9eb", 186);
  oval(c, 180, 520, 364, "#7495cb", 190);
  oval(c, 180, 534, 364, "#667bb2", 195);
  if (!state.tick) {
    meteor(c, 180, 39);
    meteor(c, 93, 114);
    meteor(c, 269, 175);
  }
  for (const { x, y } of state.shots) {
    oval(c, x, y, 4, "#ffc87b66", 10);
    oval(c, x, y, 2, "#ffffb1", 7);
  }
  for (const rock of state.rocks) meteor(c, rock.x, rock.y);
  for (const burst of state.bursts) {
    const age = state.tick - burst.tick;
    if (reduced) continue;
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      oval(
        c,
        burst.x + Math.cos(angle) * age * 3,
        burst.y + Math.sin(angle) * age * 3,
        4 - age * 0.35,
        burst.missed ? "#ff8694" : "#ffe19f",
      );
    }
  }
  c.save();
  c.translate(state.ship, 320);
  oval(c, 0, 16, 5, "#ffa76a", reduced ? 10 : 9 + (state.tick % 4));
  oval(c, 0, 14, 3, "#ffef95", 7);
  c.fillStyle = "#f0758c";
  c.fill(new Path2D("M0 -9 Q-20 -4 -19 15 L0 8 L19 15 Q20 -4 0 -9"));
  c.fillStyle = "#fff1dd";
  c.fill(new Path2D("M-8 11 Q-14 -6 0 -24 Q14 -6 8 11Z"));
  c.fillStyle = "#ff8391";
  c.fill(new Path2D("M-6 -14 L0 -24 L6 -14Z"));
  oval(c, 0, -3, 7, "#ffb16d");
  oval(c, 0, -3, 5.5, "#665591");
  oval(c, -2, -5, 1.7, "#ffedcd");
  c.restore();
}

export function drawGame(
  canvas: HTMLCanvasElement,
  state: Match,
  reduced: boolean,
) {
  const c = canvas.getContext("2d");
  if (!c) return;
  c.setTransform(2, 0, 0, 2, 0, 0);
  if (state.game === "snake")
    orchard(c, state, document.documentElement.dataset.theme === "dark");
  else orbit(c, state, reduced);
}
