import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  ArrowsIn,
  ArrowsOut,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Backpack,
  Bread,
  Compass,
  FloppyDisk,
  HandGrabbing,
  Heart,
  Lightning,
  MapTrifold,
  MoonStars,
  Pause,
  Play,
  Sun,
  Sword,
  X,
  Log,
  Mountains,
  Diamond,
  Check,
} from "@phosphor-icons/react";
import {
  actionLabel,
  attack,
  countLights,
  craft,
  createWorld,
  darkness,
  dash,
  day,
  destination,
  eat,
  interact,
  landPosition,
  notify,
  recipes,
  snapshot,
  tick,
  type World,
} from "./exploration";
import { biome, camp, distance, sites } from "./terrain";
import { drawMap, painter } from "./paint";
import { loadWorld, saveWorld } from "./checkpoint";
import "./world.css";

const keys: Record<string, string> = {
  ArrowUp: "up",
  KeyW: "up",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowDown: "down",
  KeyS: "down",
  ArrowRight: "right",
  KeyD: "right",
  KeyJ: "attack",
  KeyF: "use",
  KeyE: "eat",
  Space: "dash",
  KeyM: "map",
  KeyB: "bag",
  KeyP: "pause",
};
const directions = [
  ["up", "向上", ArrowUp],
  ["left", "向左", ArrowLeft],
  ["right", "向右", ArrowRight],
  ["down", "向下", ArrowDown],
] as const;
const places = [...sites, camp];
type Panel = "map" | "bag" | "pause" | "end" | "";
function hud(w: World) {
  const goal = destination(w);
  const pos = landPosition(w.player);
  const place = places[biome(w.player.x, w.player.y)];
  const dx = goal.x - w.player.x,
    dy = goal.y - w.player.y;
  return {
    place: place.name,
    day: day(w),
    night: darkness(w) > 0.3,
    hp: Math.ceil(w.health),
    hunger: Math.ceil(w.hunger),
    wood: w.wood,
    stone: w.stone,
    food: w.food,
    light: countLights(w),
    action: actionLabel(w),
    dash: Math.ceil(w.dash),
    status:
      w.notice > 0
        ? w.message
        : w.hunger < 22
          ? "快没体力了，按进食补充"
          : "收集四枚灯芯，带 6 木 6 石回营点灯",
    goal: goal.name,
    meters: Math.round(distance(w.player, goal) / 10),
    angle: Math.atan2(dy, dx),
    position: pos.x + "," + pos.y,
  };
}
function MapView({ w, close }: { w: World; close: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    drawMap(ref.current!.getContext("2d")!, w);
  }, [w]);
  return (
    <>
      <h2>松湖全图</h2>
      <p>红点是你，金圈是目的地。选一个地点让箭头指路。</p>
      <canvas
        className="wild-map"
        ref={ref}
        width="768"
        height="576"
        aria-label="松湖全图与当前位置"
      />
      <div className="wild-pins">
        {places.map((p, i) => (
          <button
            key={p.name}
            aria-pressed={destination(w) === p}
            onClick={() => {
              w.pin = i;
              notify(w, "前往" + p.name);
              close();
            }}
          >
            {i < 4 && !!(w.lights & (1 << i)) && <Check />}
            {p.name}
          </button>
        ))}
      </div>
    </>
  );
}

export default function WildWorld({
  user,
  active,
}: {
  user: string;
  active: boolean;
}) {
  const [initial] = useState(() => createWorld());
  const world = useRef(initial);
  const [stats, refresh] = useState(() => hud(initial));
  const [panel, setPanel] = useState<Panel>("");
  const [wide, setWide] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  const [saving, setSaving] = useState(false);
  const revision = useRef(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<ReturnType<typeof painter> | null>(null);
  const controls = useRef(new Map<string, string>());
  const [held, setHeld] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const opened = useRef(false);
  const panelBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active && panel) panelBox.current?.focus({ preventScroll: true });
  }, [panel, active]);
  const w = world.current;
  useEffect(() => {
    if (!active || loaded) return;
    const controller = new AbortController();
    setError("");
    loadWorld(user, controller.signal)
      .then((value) => {
        if (controller.signal.aborted) return;
        if (value) {
          if (value.state.version !== 1)
            throw Error("当前版本无法读取这个存档");
          revision.current = value.revision;
          world.current = createWorld(value.state);
          refresh(hud(world.current));
        }
        setLoaded(true);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [active, loaded, user, attempt]);
  useEffect(() => {
    if (!active) setWide(false);
    if (!wide || !active) return;
    const prior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prior;
    };
  }, [wide, active]);

  function clearKeys() {
    controls.current.clear();
    setHeld([]);
  }
  function show(next: Panel) {
    clearKeys();
    setPanel(next);
    refresh(hud(world.current));
    setSaved(false);
    setError("");
  }
  function trigger(name: string) {
    if (!active || !loaded || saving || w.end) return;
    if (name === "map" || name === "pause" || name === "bag") {
      show(panel === name ? "" : name);
      return;
    }
    if (panel) return;
    if (name === "use") interact(w);
    if (name === "attack") attack(w);
    if (name === "eat") eat(w);
    if (name === "dash") dash(w);
    refresh(hud(w));
  }
  function press(id: string, name: string) {
    if (panel || !loaded || !active || w.end) return;
    controls.current.set(id, name);
    setHeld([...controls.current.values()]);
    if (["up", "left", "down", "right"].includes(name)) {
      w.started = true;
      const dx = Number(name === "right") - Number(name === "left"),
        dy = Number(name === "down") - Number(name === "up");
      // Give a quick tap a short step even if released before the next frame.
      tick(w, { x: dx, y: dy }, 0.04);
    } else trigger(name);
  }
  function release(id: string) {
    if (controls.current.delete(id)) setHeld([...controls.current.values()]);
  }
  function hold(name: string) {
    return {
      "data-pressed": held.includes(name),
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        press(String(e.pointerId), name);
      },
      onPointerUp: (e: PointerEvent<HTMLButtonElement>) =>
        release(String(e.pointerId)),
      onLostPointerCapture: (e: PointerEvent<HTMLButtonElement>) =>
        release(String(e.pointerId)),
      onPointerCancel: (e: PointerEvent<HTMLButtonElement>) =>
        release(String(e.pointerId)),
      onClick: (e: { detail: number }) => {
        if (!e.detail) {
          press("virtual", name);
          release("virtual");
        }
      },
    };
  }
  useEffect(() => {
    if (!active || !loaded) return;
    const el = canvas.current!;
    const paint = (renderer.current ??= painter(el));
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let frame = 0,
      prev = performance.now(),
      lastHud = 0,
      lastPaint = 0;
    const draw = () => paint(w, reduced ? 0 : w.elapsed);
    const resize = new ResizeObserver(draw);
    resize.observe(el);
    draw();
    function pause() {
      clearKeys();
      if (!panel && w.started && !w.end) setPanel("pause");
    }
    function run(now: number) {
      if (!w.started) {
        prev = now;
        frame = requestAnimationFrame(run);
        return;
      }
      if (
        document.hidden ||
        document.querySelector('[role="dialog"],[role="alertdialog"]')
      ) {
        pause();
        return;
      }
      const dt = Math.min(0.06, (now - prev) / 1000);
      prev = now;
      const held = [...controls.current.values()];
      if (held.includes("attack")) attack(w);
      tick(
        w,
        {
          x: Number(held.includes("right")) - Number(held.includes("left")),
          y: Number(held.includes("down")) - Number(held.includes("up")),
        },
        dt,
      );
      if (now - lastPaint >= 15) {
        draw();
        lastPaint = now;
      }
      if (now - lastHud > 90 || w.end) {
        refresh(hud(w));
        lastHud = now;
      }
      if (w.end) {
        show("end");
        return;
      }
      frame = requestAnimationFrame(run);
    }
    function down(e: KeyboardEvent) {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.defaultPrevented ||
        e.isComposing ||
        document.querySelector('[role="dialog"],[role="alertdialog"]') ||
        (e.target instanceof HTMLElement &&
          e.target.closest("input,textarea,select,[contenteditable=true]"))
      )
        return;
      if (e.code === "Escape") {
        if (!e.repeat && !saving) {
          if (panel && panel !== "end") show("");
          else if (wide) setWide(false);
          else if (!panel) show("pause");
        }
        return;
      }
      const name = keys[e.code];
      if (!name) return;
      if (
        e.code === "Space" &&
        e.target instanceof HTMLButtonElement &&
        e.target.matches(":focus-visible")
      )
        return;
      e.preventDefault();
      if (e.repeat) return;
      if (name === "map" || name === "bag" || name === "pause") trigger(name);
      else press(e.code, name);
    }
    function up(e: KeyboardEvent) {
      release(e.code);
    }
    function visibility() {
      if (document.hidden) pause();
    }
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", visibility);
    if (!panel) frame = requestAnimationFrame(run);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", visibility);
      controls.current.clear();
    };
  }, [active, loaded, panel, w, saving, wide]);
  useEffect(() => {
    if (active) {
      if (opened.current && world.current.started && !panel) setPanel("pause");
      opened.current = true;
    }
    clearKeys();
  }, [active]);
  async function save() {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const saved = await saveWorld(user, {
        revision: revision.current,
        state: snapshot(w),
      });
      revision.current = saved.revision;
      setSaved(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  if (!loaded)
    return (
      <div className="wild-loading">
        {error ? (
          <p role="alert">
            {error} <button onClick={() => retry(attempt + 1)}>重试读档</button>
          </p>
        ) : (
          "正在展开松湖地图…"
        )}
      </div>
    );
  const Time = stats.night ? MoonStars : Sun;
  return (
    <section
      className={"wild" + (wide ? " wild-wide" : "")}
      aria-label="松湖大世界"
    >
      <div
        inert={!!panel}
        className="wild-view"
        onContextMenu={(e) => e.preventDefault()}
      >
        <canvas
          ref={canvas}
          className="wild-field"
          data-position={stats.position}
          aria-label="小熊探险地图，用方向键或 WASD 移动，F 采集，J 攻击"
        />
        <div className="wild-top">
          <div className="wild-life">
            <span>
              <Heart weight="fill" />
              {stats.hp}
            </span>
            <span>
              <Bread weight="fill" />
              {stats.hunger}
            </span>
            <span>
              <Diamond weight="fill" />
              {stats.light}/4
            </span>
          </div>
          <button
            aria-label="打开地图"
            title="地图 M"
            onClick={() => show("map")}
          >
            <MapTrifold weight="duotone" />
          </button>
          <button
            aria-label={wide ? "退出全屏" : "全屏游玩"}
            onClick={() => {
              clearKeys();
              setWide(!wide);
            }}
          >
            {wide ? <ArrowsIn /> : <ArrowsOut />}
          </button>
          <button
            aria-label="暂停与存档"
            title="暂停 P"
            onClick={() => show("pause")}
          >
            <Pause weight="fill" />
          </button>
        </div>
        <div className="wild-compass">
          <span>
            <Time weight="fill" />第 {stats.day} 天 · {stats.place}
          </span>
          <span>
            <ArrowRight
              style={{ transform: "rotate(" + stats.angle + "rad)" }}
              weight="bold"
            />
            {stats.goal} {stats.meters} m
          </span>
        </div>
        <div className="wild-info">{stats.status}</div>
        <div className="wild-dpad">
          {directions.map(([name, title, Icon]) => (
            <button
              key={name}
              aria-label={title}
              className={"wild-" + name}
              {...hold(name)}
            >
              <Icon weight="bold" />
            </button>
          ))}
          <Compass weight="duotone" />
        </div>
        <div className="wild-actions">
          <button
            className="wild-dash"
            aria-label="冲刺"
            onClick={() => trigger("dash")}
          >
            <Lightning weight="fill" />
            {stats.dash ? stats.dash + "s" : "冲刺"}
          </button>
          <button
            className="wild-use"
            aria-label={"互动 · " + stats.action}
            onClick={() => trigger("use")}
          >
            <HandGrabbing weight="fill" />
            {stats.action}
          </button>
          <button className="wild-attack" {...hold("attack")}>
            <Sword weight="fill" />
            攻击
          </button>
        </div>
      </div>
      <div inert={!!panel} className="wild-bar">
        <span>
          <Log weight="duotone" />
          {stats.wood}
        </span>
        <span>
          <Mountains weight="duotone" />
          {stats.stone}
        </span>
        <button onClick={() => trigger("eat")}>
          <Bread weight="duotone" />
          进食 ×{stats.food}
        </button>
        <button onClick={() => show("bag")}>
          <Backpack weight="duotone" />
          制作
        </button>
        <button
          aria-label="打开存档菜单"
          title="打开存档菜单"
          onClick={() => show("pause")}
        >
          <FloppyDisk />
        </button>
      </div>
      {panel && (
        <div className="wild-cover">
          <div
            className="wild-panel"
            ref={panelBox}
            tabIndex={-1}
            role="region"
            aria-label="探险菜单"
          >
            {panel !== "end" && (
              <button
                className="wild-close"
                aria-label="关闭菜单"
                disabled={saving}
                onClick={() => show("")}
              >
                <X />
              </button>
            )}
            {panel === "map" && <MapView w={w} close={() => show("")} />}
            {panel === "bag" && (
              <>
                <h2>野外工坊</h2>
                <p>
                  木材 {w.wood}　石料 {w.stone}　食物 {w.food}
                </p>
                {recipes.map((r, i) => (
                  <div className="wild-recipe" key={r.name}>
                    <div>
                      <b>{r.name}</b>
                      <p>{r.detail}</p>
                    </div>
                    <button
                      disabled={
                        !!(w.equipment & (1 << i)) ||
                        w.wood < r.wood ||
                        w.stone < r.stone
                      }
                      onClick={() => {
                        craft(w, i);
                        refresh(hud(w));
                      }}
                    >
                      {w.equipment & (1 << i)
                        ? "已装备"
                        : r.wood + " 木 " + r.stone + " 石 · 制作"}
                    </button>
                  </div>
                ))}
                <p>集齐四枚灯芯后，在营地消耗 6 木、6 石点亮信号灯。</p>
              </>
            )}
            {panel === "pause" && (
              <>
                <h2>探险暂停</h2>
                <p>
                  七天内击败四座石台旁的守卫，取回灯芯。在营地火堆旁用 6 木、6
                  石点亮信号灯。每天 2 分钟，天亮后资源重新生长。
                </p>
                <p>
                  沿路采集，优先制作猎矛。长按攻击可连击，冲刺能躲开伤害。带木材到湖边钓鱼，回营添柴恢复生命。
                </p>
                <p>
                  手动保存后，重新进入会从存档继续。未保存的进度会在离开页面后丢失。每次保存会生成站内动态。
                </p>
                {error && <p role="alert">{error}</p>}
                <button
                  className="wild-save"
                  disabled={saving || saved}
                  onClick={() => void save()}
                >
                  <FloppyDisk />
                  {saving ? "正在保存…" : saved ? "已保存进度" : "保存进度"}
                </button>
              </>
            )}
            {panel === "end" ? (
              <>
                <h2>{w.end}</h2>
                <p>
                  第 {day(w)} 天 · 找回 {stats.light} 枚灯芯 · 击败{" "}
                  {w.wolves.filter((m) => m.hp <= 0).length} 只野狼
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    world.current = createWorld();
                    show("");
                  }}
                >
                  重新探险
                </button>
                {revision.current > 0 && (
                  <button
                    className="wild-save"
                    onClick={() => {
                      renderer.current = null;
                      setLoaded(false);
                      setPanel("");
                      retry(attempt + 1);
                    }}
                  >
                    读取上次存档
                  </button>
                )}
              </>
            ) : (
              <button
                className="primary"
                disabled={saving}
                onClick={() => show("")}
              >
                <Play weight="fill" />
                继续探险
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
