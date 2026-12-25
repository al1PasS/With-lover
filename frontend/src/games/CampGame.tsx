import { lazy, Suspense, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Axe,
  BookOpen,
  Campfire,
  Compass,
  Check,
  CookingPot,
  Fire,
  Fish,
  Heart,
  Lighthouse,
  Log,
  MoonStars,
  Mountains,
  Sun,
  TreeEvergreen,
  Waves,
  Wind,
  CloudRain,
  Snowflake,
} from "@phosphor-icons/react";
import {
  builds,
  canMove,
  conditions,
  costs,
  newCamp,
  stepCamp,
  type Move,
  type Camp,
} from "./camp";
import { finishAction, runId } from "./gamesApi";
import HomeGuide from "./HomeGuide";
import scene from "./camp.webp";

const WildWorld = lazy(() => import("./world/WildWorld"));

const gear = {
  石斧: [Axe, "砍柴 +2"],
  渔网: [Waves, "捕鱼 +2"],
  石炉: [Fire, "每夜省 1 柴"],
  信号塔: [Lighthouse, "获救 +20 分"],
} as const;
const weatherIcons = {
  晴天: Sun,
  雨天: CloudRain,
  大风: Wind,
  霜冻: Snowflake,
  暴雪: Snowflake,
};

export default function CampGame({
  user,
  reload,
}: {
  user: string;
  reload: () => void;
}) {
  const [params, setParams] = useSearchParams();
  const guide = params.get("guide") === "1";
  const challenge = !guide && params.get("mode") === "challenge";
  const exploring = !guide && !challenge;
  const [camp, setCamp] = useState(() => newCamp(runId()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const { weather, wood, food, damage, chop, fish } = conditions(camp);
  const Weather = weatherIcons[weather];
  const shortage = [
    wood > camp.wood && wood - camp.wood + " 柴",
    food > camp.food && food - camp.food + " 食",
  ]
    .filter(Boolean)
    .join("、");
  const gathering = [
    ["砍柴", TreeEvergreen, "木柴 +" + chop],
    ["捕鱼", Fish, "食物 +" + fish],
    ["采石", Mountains, "石料 +2"],
    ["煮汤", CookingPot, camp.hp === 5 ? "生命已满" : "1 柴 1 食"],
  ] as const;
  async function save(result: Camp) {
    setSaving(true);
    setError("");
    try {
      const score = await finishAction(
        user,
        "camp",
        { id: result.id, inputs: result.inputs },
        result.score,
      );
      setCamp({ ...result, score });
      reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  function play(move: Move) {
    const next = stepCamp(camp, move);
    setCamp(next);
    if (next !== camp && next.end) void save(next);
  }
  return (
    <>
      <div className="camp-switch" role="group" aria-label="营地与攻略">
        <button
          aria-pressed={exploring}
          onClick={() => setParams({}, { replace: true })}
        >
          <Compass weight="duotone" />
          大世界
        </button>
        <button
          aria-pressed={challenge}
          onClick={() => setParams({ mode: "challenge" }, { replace: true })}
        >
          <Campfire weight="duotone" />
          生存挑战
        </button>
        <button
          aria-label="饥困荒野手游攻略"
          aria-pressed={guide}
          onClick={() => setParams({ guide: "1" }, { replace: true })}
        >
          <BookOpen weight="duotone" />
          手游攻略
        </button>
      </div>
      <div hidden={!exploring}>
        <Suspense
          fallback={<div className="wild-loading">正在展开松湖地图…</div>}
        >
          <WildWorld user={user} active={exploring} />
        </Suspense>
        <div className="wild-instructions">
          <b>七日救援</b> 击败四处守卫取灯芯，带 6 木、6
          石回营地点灯。打开暂停菜单可手动存档。
          <p>
            方向键 / WASD 移动 · F 互动 · J 攻击 · 空格冲刺 · E 进食 · B 制作 ·
            M 地图 · P 暂停
          </p>
        </div>
      </div>
      <div hidden={!guide}>
        <HomeGuide />
      </div>
      <div hidden={!challenge}>
        <div
          className="camp-land"
          data-weather={weather}
          data-night={!camp.actions || !!camp.end}
        >
          <img src={scene} alt="松林环抱的湖边，小熊守着帐篷和篝火" />
          <div className="camp-sky">
            <span>
              <Weather weight="fill" />第 {Math.min(camp.nights + 1, 7)} / 7 天
              · {weather}
            </span>
            <span>
              <Heart weight="fill" />
              生命 {camp.hp}/5
            </span>
          </div>
          <div className="camp-pack">
            <span>
              <Log weight="duotone" />
              木柴 <b>{camp.wood}</b>
            </span>
            <span>
              <Fish weight="duotone" />
              食物 <b>{camp.food}</b>
            </span>
            <span>
              <Mountains weight="duotone" />
              石料 <b>{camp.stone}</b>
            </span>
          </div>
        </div>
        {camp.end ? (
          <div className="camp-end" role="status">
            <h2>{camp.end}</h2>
            <p>
              度过 {camp.nights} 夜 · 本局 {camp.score} 分
            </p>
            <p>
              {camp.hp === 0
                ? "最后一晚需要 " +
                  wood +
                  " 柴、" +
                  food +
                  " 食。下次试试先做石斧和渔网。"
                : camp.tools.信号塔
                  ? "信号塔引来了救援船，额外获得 20 分。"
                  : "下次建好信号塔再撑过暴雪，还能多得 20 分。"}
            </p>
            {error ? (
              <p role="alert">
                {error}{" "}
                <button onClick={() => void save(camp)}>重试保存</button>
              </p>
            ) : null}
            <button
              className="primary"
              disabled={saving}
              onClick={() => {
                setCamp(newCamp(runId()));
                setError("");
              }}
            >
              {saving ? "保存成绩中…" : "再来一局"}
            </button>
          </div>
        ) : (
          <section className="camp-controls" aria-label="营地行动">
            <div className="camp-turn">
              <strong>剩余行动 {camp.actions} / 3</strong>
              <span>
                {camp.nights < 6
                  ? "明天 · " + camp.forecast[camp.nights + 1]
                  : "最后一夜"}
              </span>
            </div>
            <p role="status" className="camp-note">
              {camp.note}
            </p>
            <div className="camp-grid">
              {gathering.map(([move, Icon, label]) => (
                <button
                  key={move}
                  disabled={!canMove(camp, move)}
                  onClick={() => play(move)}
                >
                  <Icon weight="duotone" />
                  <strong>
                    {move}
                    {move === "煮汤" && camp.hp < 5
                      ? " +" + Math.min(2, 5 - camp.hp)
                      : ""}
                  </strong>
                  <small>{label}</small>
                </button>
              ))}
              {builds.map((move) => {
                const [Icon, effect] = gear[move];
                const [w, s] = costs[move];
                return (
                  <button
                    className="camp-tool"
                    key={move}
                    disabled={!canMove(camp, move)}
                    data-built={camp.tools[move]}
                    onClick={() => play(move)}
                  >
                    <strong>
                      {camp.tools[move] ? (
                        <Check weight="bold" />
                      ) : (
                        <Icon weight="duotone" />
                      )}
                      {move}
                    </strong>
                    <small>
                      {camp.tools[move] ? "已建好" : w + " 柴 " + s + " 石"}
                    </small>
                    <small>{effect}</small>
                  </button>
                );
              })}
            </div>
            <div className="camp-night">
              <div aria-live="polite">
                <strong>
                  今夜消耗 {wood} 柴 · {food} 食
                </strong>
                <p data-risk={!!damage}>
                  {!damage
                    ? "物资充足，可平安过夜"
                    : damage >= camp.hp
                      ? "缺 " + shortage + "，过夜将结束本局"
                      : "缺 " + shortage + "，过夜扣 " + damage + " 生命"}
                </p>
              </div>
              <button
                className="primary"
                disabled={camp.actions > 0}
                onClick={() => play("过夜")}
              >
                <MoonStars weight="fill" />
                过夜
              </button>
            </div>
            <details className="camp-tips">
              <summary>如何生存七夜并获救？</summary>
              <p>
                每天点三次行动后过夜。第一天可以按「砍柴 → 采石 →
                石斧」开局。物资会保留，每缺 1 份扣 1
                生命，生命归零就结束。煮汤恢复 2 生命，最多 5 点。
              </p>
              <p>
                雨天鱼多，大风难拾柴，霜冻鱼少又费粮。第七夜的暴雪需要 4 柴和 3
                食，石炉可省 1 柴。建好信号塔并活过暴雪，就能登上救援船。
              </p>
              <p>
                每过一夜得 10 分，石斧、渔网、石炉各 5 分。通关后每点生命再得 3
                分，获救加 20 分。满分 120
                分。切换攻略保留本局，刷新或离开会重开。
              </p>
            </details>
          </section>
        )}
      </div>
    </>
  );
}
