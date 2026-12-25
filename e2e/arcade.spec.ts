import {
  test,
  expect,
  type Page,
} from "../frontend/node_modules/@playwright/test/index";

const real = process.env.ARCADE_REAL_TEST === "true";
const baseURL = real ? "http://127.0.0.1:5174" : "http://127.0.0.1:5173";
test.use({
  baseURL,
  viewport: { width: 375, height: 812 },
  reducedMotion: "reduce",
});

async function login(page: Page, user: string) {
  await page.goto("/play");
  await expect(page.locator(".arc-board")).toHaveCount(0);
  await page.getByRole("button", { name: "登录后再看" }).click();
  await page.getByLabel("账户").fill(user);
  if (real) await page.getByLabel("密码").fill("shared-features-test-only");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: real ? "登录" : "进入示例空间", exact: true })
    .click();
  await expect(page.locator(".arc-feature")).toBeVisible();
}
async function fits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
async function compose(page: Page, own: number, guess: number) {
  for (let i = 0; i < 5; i++) {
    await expect(page.locator(".arc-meta")).toContainText(`第 ${i + 1} / 5 题`);
    await page.locator("fieldset").nth(0).getByRole("button").nth(own).click();
    await page
      .locator("fieldset")
      .nth(1)
      .getByRole("button")
      .nth(guess)
      .click();
    await page
      .getByRole("button", { name: i === 4 ? "寄出这封信" : "下一题" })
      .click();
  }
}
test("each partner can seal only one letter, then see both scores on mobile", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(60000);
  const context = real
    ? await browser.newContext({
        baseURL,
        viewport: { width: 390, height: 844 },
        colorScheme: "dark",
      })
    : page.context();
  const partner = await context.newPage();
  await login(page, "activity-one");
  await login(partner, "activity-two");
  await page.locator(".arc-feature").click();
  await expect(page).toHaveURL(/\/play\/letters$/);
  const again = page.getByRole("button", { name: "再来一局" });
  await expect(page.locator(".arc-compose:visible, .arc-result")).toBeVisible();
  if (await again.isVisible()) await again.click();
  await compose(page, 0, 1);
  await expect(page.locator(".arc-wait")).toBeVisible();
  await page.reload();
  await expect(page.locator(".arc-wait")).toBeVisible();
  await partner.reload();
  await partner.getByRole("link", { name: /去回信/ }).click();
  await expect(partner.locator(".arc-result")).toHaveCount(0);
  await compose(partner, 1, 1);
  await expect(partner.locator(".arc-result")).toContainText(
    "得 0 分 · 对方得 100 分",
  );
  await page.bringToFront();
  await expect(page.locator(".arc-result")).toContainText(
    "得 100 分 · 对方得 0 分",
    { timeout: 12000 },
  );
  await expect(page.locator(".arc-rank b")).toHaveText(["100", "0"]);
  await fits(page);
  await partner.screenshot({ path: info.outputPath("reveal.png") });
  await page.reload();
  await expect(page.locator(".arc-result li")).toHaveCount(5);
  const round = (await page.locator(".arc-result h2").innerText()).match(
    /\d+/,
  )![0];
  await page.getByRole("link", { name: "返回游戏厅" }).click();
  await expect(page.locator(".arc-feature")).toContainText(
    "第 " + round + " 封",
  );
  await page.locator(".arc-feature").click();
  await again.click();
  const pick = page.locator("fieldset").first().getByRole("button").last();
  await pick.click();
  await page.getByRole("button", { name: "查看上一封信" }).click();
  await again.click();
  await expect(pick).toHaveAttribute("aria-pressed", "true");
  if (real) {
    expect(
      await page.evaluate(() => localStorage.getItem("shiguang:arcade")),
    ).toBeNull();
    await context.close();
  }
});

test("six hands settle once, retry and leaderboard survive refresh", async ({
  page,
}, info) => {
  await login(page, "activity-one");
  await page.setViewportSize({ width: 1360, height: 920 });
  await page.screenshot({ path: info.outputPath("hall.png") });
  await page.getByRole("link", { name: /小熊猜拳/ }).click();
  await expect(page).toHaveURL(/\/play\/duel$/);
  if (real) {
    await page.route(
      "**/games/duel/moves",
      async (route) => {
        await route.fetch();
        await route.abort();
      },
      { times: 1 },
    );
    await page.locator(".arc-hands button").first().click();
    await page.getByRole("button", { name: "重试这一步" }).click();
    await expect(page.locator(".arc-meta")).toContainText("第 2 / 6 回合");
  }
  for (let i = real ? 1 : 0; i < 6; i++) {
    await page
      .locator(".arc-hands button")
      .nth(Math.floor(i / 2))
      .click();
    if (i === 1)
      await expect(page.locator(".arc-hands button").first()).toBeDisabled();
  }
  const result = page.locator(".arc-finish");
  await expect(result).toBeVisible();
  const score = (await result.locator("h2").innerText()).match(/\d+/)![0];
  await result.getByRole("button", { name: "再来一局" }).click();
  await expect(page.locator(".arc-meta")).toContainText("第 1 / 6 回合");
  await page.getByRole("link", { name: "返回游戏厅" }).click();
  await page.reload();
  await page.getByRole("button", { name: "猜拳", exact: true }).click();
  const row = page.locator(".arc-rank").filter({ hasText: "我 · " });
  await expect(row.locator(":scope > span")).toHaveText(score);
  if (!real) await expect(row).toContainText("我 · 1 局");
  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page.locator(".arc-board")).toHaveCount(0);
  await page.goto("/play/duel");
  await expect(page.getByRole("button", { name: "登录后再看" })).toBeVisible();
});

test("remember the exposed cards, match all pairs and verify points", async ({
  page,
}, info) => {
  test.setTimeout(60000);
  await page.emulateMedia({ colorScheme: "dark" });
  await login(page, "activity-two");
  await page.getByRole("link", { name: /星光翻翻乐/ }).click();
  const cards = page.locator(".arc-tiles button");
  await expect(cards).toHaveCount(16);
  await fits(page);
  await page.screenshot({ path: info.outputPath("memory-dark.png") });
  const seen = new Map<string, number>();
  const pairs: [number, number][] = [];
  for (let i = 0; i < 16; i++) {
    await cards.nth(i).click();
    if (i === 15 && pairs.length === 0) break;
    await expect(cards.nth(i)).not.toHaveAttribute("aria-label", /未翻开/);
    const face = (await cards.nth(i).getAttribute("aria-label"))!.split(
      "，",
    )[1];
    if (seen.has(face)) {
      const j = seen.get(face)!;
      if (i % 2 === 0 || j !== i - 1) pairs.push([i, j]);
    } else seen.set(face, i);
  }
  for (const [a, b] of pairs) {
    await cards.nth(a).click();
    await cards.nth(b).click();
  }
  await expect(page.locator(".arc-finish")).toContainText(
    `本局 ${100 - pairs.length * 2} 分`,
  );
  await expect(page.locator(".arc-finish")).toContainText("找到了 8 对图案");
});

test("garden and dinner still open as private activities", async ({ page }) => {
  await login(page, "activity-one");
  await page.getByRole("link", { name: /我们的小芽/ }).click();
  await expect(page.locator(".garden-care")).toBeVisible();
  await page.getByRole("button", { name: "浇水" }).click();
  await expect(page.locator(".garden-note")).toHaveText(/叶子喝饱水|今天已经/);
  await fits(page);
  await page.getByRole("link", { name: "返回游戏厅" }).click();
  await page.getByRole("link", { name: /今晚吃什么/ }).click();
  await page.getByRole("button", { name: "转一次扭蛋" }).click();
  await expect(page.locator(".gacha-card p")).toContainText("，");
  await fits(page);
});

async function aboveMobileNavigation(page: Page, selector: string) {
  const navigation = await page.locator(".mobile-nav").boundingBox();
  await expect
    .poll(async () => {
      const controls = await page.locator(selector).boundingBox();
      return controls && controls.y + controls.height;
    })
    .toBeLessThan(navigation!.y);
}

async function verifyScore(page: Page, before: string) {
  const result = page.getByRole("heading", { name: /本局 \d+ 分/ });
  await expect(result).toBeVisible({ timeout: 20000 });
  const score = (await result.innerText()).match(/\d+/)![0];
  const row = page.locator(".arc-rank").filter({ hasText: "我 · " });
  const plays = Number(before.match(/(\d+) 局/)?.[1] ?? 0);
  await expect(row).toContainText(`我 · ${plays + 1} 局`);
  await expect(row.locator(":scope > span")).toHaveText(score);
  await fits(page);
  if (real)
    expect(
      await page.evaluate(() => localStorage.getItem("shiguang:arcade")),
    ).toBeNull();
}

test("snake pauses, accepts keyboard turns and retries a lost result only once", async ({
  page,
}, info) => {
  await login(page, "activity-one");
  await page.getByRole("link", { name: /贪吃蛇/ }).click();
  const before = await page
    .locator(".arc-rank")
    .filter({ hasText: "我 · " })
    .innerText();
  if (real)
    await page.route(
      "**/games/snake/replay",
      async (route) => {
        await route.fetch();
        await route.abort();
      },
      { times: 1 },
    );
  await page.getByRole("button", { name: "开始游戏" }).click();
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".arc-meta")).toContainText("草莓 1 / 12");
  await page.getByRole("button", { name: "暂停" }).click();
  await page.screenshot({ path: info.outputPath("pause.png") });
  await page.getByRole("button", { name: "继续游戏" }).click();
  await page.keyboard.press("ArrowUp");
  if (real) await page.getByRole("button", { name: "重试保存" }).click();
  await verifyScore(page, before);
  await expect(page.locator(".action-overlay")).toContainText("撞到围栏了");
  await page.getByRole("button", { name: "再来一局" }).click();
  await expect(page.locator(".arc-meta")).toContainText("草莓 0 / 12");
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await expect(page.getByRole("button", { name: "继续游戏" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "开始游戏" })).toBeVisible();
});

test("space responds to dragging, fires automatically and saves its score", async ({
  page,
}, info) => {
  test.setTimeout(45000);
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ colorScheme: "dark" });
  await login(page, "activity-two");
  await page.getByRole("link", { name: /星球保卫战/ }).click();
  const before = await page
    .locator(".arc-rank")
    .filter({ hasText: "我 · " })
    .innerText();
  await page.getByRole("button", { name: "开始游戏" }).click();
  await expect(page.locator(".arc-meta")).toContainText("4 分");
  await aboveMobileNavigation(page, ".action-pad");
  const field = page.locator(".action-field canvas");
  const rect = (await field.boundingBox())!;
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height * 0.9);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.2, rect.y + rect.height * 0.9, {
    steps: 4,
  });
  await page.mouse.up();
  await page.screenshot({ path: info.outputPath("space.png") });
  await verifyScore(page, before);
  await page.getByRole("button", { name: "再来一局" }).click();
  await expect(page.locator(".arc-meta")).toContainText("护盾 3 / 3");
});

test("ten high-low guesses reveal one card each and leave a ranking", async ({
  page,
}, info) => {
  await login(page, "activity-one");
  await page.getByRole("link", { name: /扑克猜大小/ }).click();
  const before = await page
    .locator(".arc-rank")
    .filter({ hasText: "我 · " })
    .innerText();
  await page.getByRole("button", { name: "开始发牌" }).click();
  for (let i = 0; i < 10; i++) {
    await expect(page.locator(".poker-pair .card-back")).toHaveCount(1);
    await expect(page.locator(".arc-meta")).toContainText(
      `第 ${i + 1} / 10 回合`,
    );
    await page.getByRole("button", { name: i % 2 ? "猜大" : "猜小" }).click();
    await expect(page.locator(".poker-history .dealt")).toHaveCount(i + 1);
    if (i === 2)
      await page.screenshot({ path: info.outputPath("highlow.png") });
  }
  await verifyScore(page, before);
  await page.getByRole("button", { name: "再来一局" }).click();
  await expect(page.getByRole("button", { name: "开始发牌" })).toBeVisible();
  await page.getByRole("link", { name: "返回游戏厅" }).first().click();
  await page.getByRole("button", { name: "猜大小", exact: true }).click();
  await expect(
    page.locator(".arc-rank").filter({ hasText: "我 · " }),
  ).toContainText(/\d+ 局/);
});

test("blackjack reveals the hidden card only on resolution, and totals three hands", async ({
  page,
}, info) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await login(page, "activity-two");
  await page.setViewportSize({ width: 320, height: 568 });
  await page.getByRole("link", { name: /二十一点/ }).click();
  const before = await page
    .locator(".arc-rank")
    .filter({ hasText: "我 · " })
    .innerText();
  for (let i = 0; i < 3; i++) {
    await page
      .getByRole("button", { name: i === 0 ? "开始发牌" : "下一回合" })
      .click();
    await expect(page.locator(".arc-meta")).toContainText(
      `第 ${i + 1} / 3 回合`,
    );
    await fits(page);
    await aboveMobileNavigation(page, ".poker-controls");
    if (i === 0)
      await page.screenshot({ path: info.outputPath("blackjack.png") });
    if (await page.getByRole("button", { name: "要牌" }).isVisible()) {
      await expect(page.getByRole("img", { name: "暗牌" })).toHaveCount(1);
      if (i === 0) {
        const count = await page
          .locator(".poker-hand")
          .last()
          .locator(".playing-card")
          .count();
        await page.getByRole("button", { name: "要牌" }).click();
        await expect(
          page.locator(".poker-hand").last().locator(".playing-card"),
        ).toHaveCount(count + 1);
      }
      const stand = page.getByRole("button", { name: "停牌" });
      if (await stand.isVisible()) await stand.click();
    }
    await expect(page.locator(".poker-history .dealt")).toHaveCount(i + 1);
    await expect(page.locator(".card-back")).toHaveCount(0);
  }
  await verifyScore(page, before);
  const points = await page.locator(".poker-history .dealt").allTextContents();
  await expect(page.locator(".poker-finish h2")).toHaveText(
    `本局 ${points.reduce((sum, n) => sum + Number(n), 0)} 分`,
  );
});

test("camp and the mobile game guide keep separate state until leaving", async ({
  page,
}, info) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await login(page, "activity-one");
  await page.getByRole("link", { name: "饥困荒野手游攻略" }).click();
  await expect(page).toHaveURL(/\/play\/camp\?guide=1$/);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(page.locator(".home-missing")).toHaveText(
    "还差 浮木桩 × 3、石果 × 5、藤壶 × 3",
  );
  await button("增加浮木桩").click();
  await button("13 → 14").click();
  await expect(page.locator(".home-missing")).toContainText("石晶粉");
  await button("12 → 13").click();
  await expect(page.locator(".home-missing")).toContainText("浮木桩 × 2");
  await button("生存挑战").click();
  const mine = page.getByRole("button", { name: /采石/ });
  await mine.click();
  await button("饥困荒野手游攻略").click();
  for (const [name, count] of [
    ["浮木桩", 2],
    ["石果", 5],
    ["藤壶", 3],
  ] as const) {
    for (let n = 0; n < count; n++) await button("增加" + name).click();
    await expect(button("增加" + name)).toBeDisabled();
  }
  await expect(page.locator(".home-missing")).toContainText("材料已齐");
  await fits(page);
  await page.screenshot({ path: info.outputPath("camp-guide.png") });
  await button("生存挑战").click();
  await expect(page.locator(".camp-turn")).toContainText("剩余行动 2 / 3");
  await expect(button("过夜")).toBeDisabled();
  await fits(page);
  await page.screenshot({ path: info.outputPath("camp-night.png") });
  for (let i = 0; i < 2; i++) {
    if (i) await mine.click();
    await mine.click();
    await mine.click();
    await button("过夜").click();
  }
  await expect(page.locator(".camp-end")).toContainText("本局 10 分");
  await expect(
    page
      .locator(".arc-rank")
      .filter({ hasText: "我 · " })
      .locator(":scope > span"),
  ).toHaveText("10");
  await button("再来一局").click();
  await expect(page.locator(".camp-turn")).toContainText("剩余行动 3 / 3");
  await page.reload();
  await button("饥困荒野手游攻略").click();
  await expect(page.locator(".home-missing")).toContainText("浮木桩 × 3");
});

test("camp survives the blizzard and ranks the finished run after reload", async ({
  page,
}) => {
  test.setTimeout(60000);
  await login(page, "activity-two");
  await page.getByRole("link", { name: /松湖七夜/ }).click();
  await page.getByRole("button", { name: "生存挑战" }).click();
  const play = async (name: string) =>
    page
      .locator(".camp-controls")
      .getByRole("button", { name: new RegExp("^" + name) })
      .click();
  // This route survives all weather rotations, with a possible one-point health loss on day two.
  for (const plan of [
    "砍柴 采石 石斧",
    "砍柴 捕鱼 捕鱼",
    "砍柴 采石 捕鱼",
    "砍柴 捕鱼 捕鱼",
    "砍柴 捕鱼 采石",
    "砍柴 捕鱼 捕鱼",
    "砍柴 捕鱼 捕鱼",
  ]) {
    for (const action of plan.split(" ")) await play(action);
    await play("过夜");
  }
  await expect(page.locator(".camp-end")).toContainText("守住了营地");
  await expect(page.getByRole("button", { name: "再来一局" })).toBeEnabled();
  const score = (await page.locator(".camp-end").innerText()).match(
    /本局 (\d+) 分/,
  )![1];
  expect(["87", "90"]).toContain(score);
  await page.reload();
  await expect(
    page
      .locator(".arc-rank")
      .filter({ hasText: "我 · " })
      .locator(":scope > span"),
  ).toHaveText(score);
});

test("camp world supports touch, keyboard, pausing, navigation and private checkpoints", async ({
  page,
}, info) => {
  test.setTimeout(60000);
  await login(page, "activity-one");
  await page.getByRole("link", { name: /松湖七夜/ }).click();
  const field = page.locator(".wild-field");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await expect(field).toBeVisible();
  await fits(page);
  const start = await field.getAttribute("data-position");
  await button("互动 · 砍树").click();
  await expect(page.locator(".wild-bar > span").first()).toHaveText("2");
  const right = button("向右");
  const cdp = await page.context().newCDPSession(page);
  const r = (await right.boundingBox())!;
  const a = (await button("攻击").boundingBox())!;
  const touches = [
    { id: 1, x: r.x + r.width / 2, y: r.y + r.height / 2 },
    { id: 2, x: a.x + a.width / 2, y: a.y + a.height / 2 },
  ];
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: touches,
  });
  await expect(right).toHaveAttribute("data-pressed", "true");
  await expect(button("攻击")).toHaveAttribute("data-pressed", "true");
  await expect(field).not.toHaveAttribute("data-position", start!);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await expect(right).toHaveAttribute("data-pressed", "false");
  await expect(button("攻击")).toHaveAttribute("data-pressed", "false");
  await page.keyboard.press("b");
  await expect(page.getByText("野外工坊")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("m");
  await button("落枫谷").click();
  await expect(page.locator(".wild-compass")).toContainText("落枫谷");
  await page.keyboard.down("s");
  await page.waitForTimeout(260);
  await page.keyboard.press("p");
  await page.keyboard.up("s");
  await expect(page.getByText("探险暂停")).toBeVisible();
  const position = await field.getAttribute("data-position");
  await page.keyboard.press("ArrowUp");
  await expect(field).toHaveAttribute("data-position", position!);
  await button("保存进度").click();
  await expect(button("已保存进度")).toBeVisible();
  await page.reload();
  await expect(field).toHaveAttribute("data-position", position!);
  await expect(page.locator(".wild-bar > span").first()).toHaveText("2");
  if (real)
    expect(
      await page.evaluate(() =>
        Object.keys(localStorage).some((k) =>
          k.startsWith("shiguang:camp-world:"),
        ),
      ),
    ).toBe(false);
  await button("全屏游玩").click();
  await page.setViewportSize({ width: 812, height: 375 });
  await fits(page);
  await expect(button("攻击")).toBeInViewport();
  await page.screenshot({ path: info.outputPath("world-landscape.png") });
  await button("退出全屏").click();
  await page.setViewportSize({ width: 375, height: 812 });
  await button("饥困荒野手游攻略").click();
  await expect(field).toBeHidden();
  await page.keyboard.press("ArrowUp");
  await button("大世界").click();
  await expect(field).toHaveAttribute("data-position", position!);
});
