import { useState } from "react";
import {
  ArrowSquareOut,
  Check,
  Minus,
  Plus,
  Compass,
  Star,
} from "@phosphor-icons/react";
import { today } from "../dates";

const tap = "https://www.taptap.cn/moment/";
const wiki = "https://wiki.biligame.com/jikunhuangye/";
const stages = [
  {
    level: 11,
    title: "下洞穴，给升级材料留位置",
    route:
      "先检查库存，带上照明和备用燃料，再去遗迹找碎片。返程前把三种交付物分开，避免把黏液用光。",
    items: [
      ["铥矿碎片", 5, "去遗迹找，交付前先别合成铥矿石。", wiki + "铥矿碎片"],
      [
        "啜食者皮",
        3,
        "击败啜食者有机会掉落，按实际拾取数记。",
        wiki + "啜食者皮",
      ],
      [
        "蜗牛黏液",
        3,
        "找尖壳蜗牛，掉落的黏液先留足再补灯。",
        wiki + "蜗牛黏液",
      ],
    ],
  },
  {
    level: 12,
    title: "一趟出海，沿途捡浮木",
    route:
      "带上铲子、剃刀、照明和修船物资。白天往月岛走，沿途捡浮木、标记有藤壶的海草。登岛找石果灌木，回程等天黑再收藤壶。",
    items: [
      [
        "浮木桩",
        3,
        "留意海面漂着的木头。备好修船材料，别把要交的浮木花掉。",
        wiki + "浮木桩",
      ],
      [
        "石果",
        5,
        "月岛找石果灌木。可以用铲子移回家园，重新施肥，等结果再采。",
        tap + "881139350027372778",
      ],
      [
        "藤壶",
        3,
        "等海草夜里睡着再用剃刀刮取，白天直接采容易被围攻。",
        "https://www.douyin.com/video/7716756039170169960",
      ],
    ],
  },
  {
    level: 13,
    title: "先采矿，再分两趟打海怪",
    route:
      "带镐去企鸥小岛，顺路记下盐堆和一角鲸的位置。先回家放好矿粉，修好船，再分别去取角和壳。",
    items: [
      ["石晶粉", 3, "在企鸥小岛用镐开采奇异石。", wiki + "石晶粉"],
      [
        "一角鲸的角",
        1,
        "在中海或深海找一角鲸。它会反击船只，先检查船况。",
        wiki + "一角鲸",
      ],
      [
        "饼干切割机壳",
        3,
        "在盐堆附近找饼干切割机。它会钻船，击败后有机会掉壳。",
        wiki + "饼干切割机壳",
      ],
    ],
  },
  {
    level: 14,
    title: "先留鸟蛋，再分头找矿",
    route:
      "把三颗鸟蛋单独放到腐坏，等待期间带镐去找月亮玻璃和陨石。两种矿物分别清点，别把数量算在一起。",
    items: [
      ["月亮碎片", 8, "开采月亮玻璃，先别拿去合成。", wiki + "月亮碎片"],
      ["月岩", 8, "用镐开采陨石，也可留意地面散落的月岩。", wiki + "月岩"],
      ["腐烂鸟蛋", 3, "把鸟蛋放到腐坏，暂时别用来做火药。", wiki + "腐烂鸟蛋"],
    ],
  },
] as const;
function Source({ url, label }: { url: string; label: string }) {
  return (
    <a href={url} rel="noopener noreferrer" target="_blank">
      {label}
      <ArrowSquareOut aria-hidden="true" />
    </a>
  );
}

export default function HomeGuide() {
  const [stage, setStage] = useState<(typeof stages)[number]>(stages[1]);
  const [bag, setBag] = useState<Record<string, number>>({});
  const { level, items } = stage;
  const pending = items.filter(([name, qty]) => (bag[name] ?? 0) < qty);
  const missing = pending.map(
    ([name, qty]) => name + " × " + (qty - (bag[name] ?? 0)),
  );
  const date = today();
  return (
    <article className="home-guide">
      <header>
        <h2>《饥困荒野》家园升星</h2>
        <p>
          按当前星级选目标。社区备料参考，开放条件和用量请以手游升星面板为准。
        </p>
      </header>
      <div role="group" aria-label="当前星级与目标" className="home-steps">
        {stages.map((s) => (
          <button
            key={s.level}
            aria-pressed={s === stage}
            onClick={() => setStage(s)}
          >
            {s.level} → {s.level + 1}
            <Star weight="fill" />
          </button>
        ))}
      </div>
      <section className="home-route">
        <h3>
          <Compass weight="duotone" />
          {pending.length === 0
            ? "出发前再核对任务"
            : pending.length === 1
              ? "只差" + pending[0][0]
              : stage.title}
        </h3>
        <p>
          {pending.length === 0
            ? "交付数量已够。如果还卡在星标任务或累计活跃宝箱，先去家园之门看差哪一项，再决定要不要出门。"
            : pending.length === 1
              ? pending[0][2]
              : stage.route}
        </p>
      </section>
      <div className="home-stock">
        <h3>交付材料</h3>
        <span>已有 / 需要</span>
      </div>
      {items.map(([name, qty, hint, url]) => {
        const count = bag[name] || 0;
        return (
          <div key={name} className="home-item">
            <div>
              <strong>
                <Source url={url} label={name} />
                {count === qty && <Check weight="bold" aria-label="已备齐" />}
              </strong>
              <p>{hint}</p>
            </div>
            <div className="home-count">
              <button
                aria-label={"减少" + name}
                disabled={!count}
                onClick={() => setBag({ ...bag, [name]: count - 1 })}
              >
                <Minus />
              </button>
              <span>
                {count} / {qty}
              </span>
              <button
                aria-label={"增加" + name}
                disabled={count === qty}
                onClick={() => setBag({ ...bag, [name]: count + 1 })}
              >
                <Plus />
              </button>
            </div>
          </div>
        );
      })}
      <p className="home-missing" aria-live="polite">
        {missing.length
          ? "还差 " + missing.join("、")
          : "交付材料已齐，回家园之门核对任务和宝箱进度。"}
      </p>
      <p className="home-note">
        数量手动记录，仅本页有效。切换星级或挑战会保留，离开或刷新后清空。
      </p>
      {level === 12 && (
        <details className="camp-tips">
          <summary>找不到月岛，或者卡在天体祭坛？</summary>
          <p>
            先沿大陆探出一段较直的海岸线，从中点向外海垂直航行试探。这是玩家找岛的经验，随机地图没有固定坐标。遇到礁石先绕开，船况差就标好位置回去修船。
          </p>
          <p>
            如果《冒险指南》还要求组装天体祭坛，记得带镐。上岛后开采「吸引人的结构」，找齐底座、宝球和雕像，搬到天体裂隙，按交互提示组装。
          </p>
          <Source
            label="13 星采集与组装视频"
            url="https://www.douyin.com/video/7719037156941980259"
          />
          <Source label="月岛地形" url={tap + "494502817080282285"} />
          <Source label="祭坛部件图鉴" url={wiki + "道具图鉴"} />
        </details>
      )}
      <details className="camp-tips" open={!missing.length}>
        <summary>材料够了，为什么还升不了？</summary>
        <p>
          在家园之门看未完成项，再去《冒险指南》检查星标任务。任务里要求的获取次数、沙盒难度和交付库存要分别看。若只差累计活跃宝箱，先领当天能领的箱子，暂时不用重复跑图。
        </p>
        <Source label="升星流程" url="https://www.zw148.com/news/7855.html" />
      </details>
      <details className="camp-tips">
        <summary>困难沙盒打不动，先换什么？</summary>
        <p>
          盾条不掉时，先看盾旁的元素提示，换对应元素的武器试打，确认能削盾再投入强化材料。若能破盾却扛不住，先对照敌人的攻击属性补护甲抗性。长途采集时，可看看工坊是否已开放能自行恢复耐久的活木甲。
        </p>
        <p>
          先选能稳定打过的首领练习走位，把大招留到破盾后。12 月 18
          日官方公告上调了困难和噩梦沙盒首领掉落元素精华、拓片的概率，也略微降低了每日拓片上限。
        </p>
        {date >= "2026-12-22" && date <= "2027-01-11" && (
          <p>
            2026/12/22 至
            2027/1/11，优先做「讨伐悬赏」每日首胜，困难或噩梦沙盒首领的稀有掉落有加成。再看流转集市当天回收什么，能换拓片就少刷几场。
          </p>
        )}
        <Source label="玩家护甲心得" url={tap + "875833588036141947"} />{" "}
        <Source
          label="元素盾图示（早期版本）"
          url={tap + "493471094037024116"}
        />{" "}
        <Source label="官方更新公告" url={tap + "882946756743004877"} />
      </details>
      <footer>
        <p>
          最后核对日期为 2026/12/25 ·
          手游玩家整理，部分图鉴为早期版本。点材料名可查看出处。
        </p>
        <Source label="升星用量 · 一叶知秋" url={tap + "881296151377085749"} />{" "}
        <Source label="生物图鉴" url={wiki + "生物图鉴"} />{" "}
        <Source label="手游社区" url="https://www.taptap.cn/app/194039" />
      </footer>
    </article>
  );
}
