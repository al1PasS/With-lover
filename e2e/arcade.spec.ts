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
