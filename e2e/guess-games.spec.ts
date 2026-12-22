import {
  test,
  expect,
  type Page,
  type Browser,
  type BrowserContext,
} from "../frontend/node_modules/@playwright/test/index";

const real = process.env.ARCADE_REAL_TEST === "true";
const baseURL = real ? "http://127.0.0.1:5174" : "http://127.0.0.1:5173";
test.use({
  baseURL,
  viewport: { width: 375, height: 812 },
  hasTouch: true,
  reducedMotion: "reduce",
});

async function login(page: Page, user: string) {
  await page.goto("/play");
  await page.getByRole("button", { name: "登录后再看" }).click();
  await page.getByLabel("账户").fill(user);
  if (real) await page.getByLabel("密码").fill("shared-features-test-only");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: real ? "登录" : "进入示例空间", exact: true })
    .click();
  await expect(page.locator(".arc-feature")).toBeVisible();
}
async function players(browser: Browser, page: Page) {
  const context: BrowserContext = real
    ? await browser.newContext({
        baseURL,
        viewport: { width: 390, height: 844 },
        colorScheme: "dark",
        hasTouch: true,
      })
    : page.context();
  const partner = await context.newPage();
  await login(partner, "activity-two");
  await login(page, "activity-one");
  await page.bringToFront();
  return partner;
}
async function open(page: Page, game: string) {
  await page.goto("/play/" + game);
  await expect(page.locator(".pair-room")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}
async function play(page: Page, label: string) {
  const audio = page.getByLabel(label);
  await expect(audio).toBeVisible();
  await expect
    .poll(() => audio.evaluate((el: HTMLAudioElement) => el.readyState))
    .toBeGreaterThan(0);
  await audio.tap({ position: { x: 20, y: 22 } });
  await expect
    .poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime))
    .toBeGreaterThan(0);
  await audio.evaluate((el: HTMLAudioElement) => el.pause());
}

test("画物品、换题、撤销、确认撤回、第二次猜中后计分", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(60000);
  const partner = await players(browser, page);
  await page.getByRole("link", { name: /你画我猜/ }).click();
  await expect(page.locator(".pair-room")).toBeVisible();
  if (await page.getByRole("button", { name: "撤回题目" }).isVisible()) {
    await page.getByRole("button", { name: "撤回题目" }).click();
    await page.getByRole("button", { name: "确认撤回" }).click();
  }
  if (await page.getByRole("button", { name: "再出一题" }).isVisible())
    await page.getByRole("button", { name: "再出一题" }).click();
  const word = page.locator(".pair-prompt strong");
  const old = await word.innerText();
  await page.getByRole("button", { name: "换个物品" }).click();
  await expect(word).not.toHaveText(old);
  const paint = page.locator("canvas[aria-label=画板]");
  const submit = page.getByRole("button", { name: "发送画作" });
  await expect(submit).toBeDisabled();
  await page.getByRole("button", { name: "玫红画笔" }).click();
  await paint.tap();
  await page.getByRole("button", { name: "撤销", exact: true }).click();
  await expect(submit).toBeDisabled();
  await page.getByRole("button", { name: "恢复", exact: true }).click();
  await submit.click();
  await page.getByRole("button", { name: "撤回题目" }).click();
  await page.getByRole("button", { name: "取消", exact: true }).click();
  await expect(page.locator(".pair-pending")).toBeVisible();
  await page.getByRole("button", { name: "撤回题目" }).click();
  await page.getByRole("button", { name: "确认撤回" }).click();
  await expect(word).toBeVisible();
  const answer = await word.innerText();
  const box = (await paint.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 35);
  await page.mouse.down();
  await page.mouse.move(box.x + 160, box.y + 120, { steps: 8 });
  await page.mouse.up();
  await submit.click();
  await expect(page.locator(".pair-pending img")).toBeVisible();
  await open(partner, "draw");
  const choices = partner.locator(".pair-options button");
  await expect(choices).toHaveCount(4);
  await expect
    .poll(() =>
      partner
        .locator(".pair-artwork")
        .evaluate((el: HTMLImageElement) => el.naturalWidth),
    )
    .toBe(720);
  await partner.screenshot({ path: info.outputPath("draw.png") });
  const wrong = (await choices.allTextContents()).find((v) => v !== answer)!;
  await partner.getByRole("button", { name: wrong, exact: true }).click();
  await expect(partner.locator(".pair-guess .pair-prompt")).toContainText(
    "还剩 1 次",
  );
  await partner.reload();
  await expect(
    partner.getByRole("button", { name: wrong, exact: true }),
  ).toBeDisabled();
  await partner.getByRole("button", { name: answer, exact: true }).click();
  await expect(partner.locator(".pair-result")).toContainText("得 50 分");
  await expect(
    partner
      .locator(".arc-rank")
      .filter({ hasText: "我 · " })
      .locator(":scope > span"),
  ).toHaveText("50");
  await page.reload();
  await expect(page.locator(".pair-result")).toContainText("对方猜中了");
  if (real) await partner.context().close();
});

test("十秒自动停止，两端可播放，猜错才有提示，猜中清除媒体", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(65000);
  const partner = await players(browser, page);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext();
      const tone = ctx.createOscillator(),
        out = ctx.createMediaStreamDestination();
      tone.connect(out);
      tone.start();
      return out.stream;
    };
  });
  await page.getByRole("link", { name: /十秒哼歌/ }).click();
  await expect(page.locator(".pair-room")).toBeVisible();
  if (await page.getByRole("button", { name: "再出一题" }).isVisible())
    await page.getByRole("button", { name: "再出一题" }).click();
  await page.getByLabel("歌名", { exact: true }).fill("云朵 ABC");
  await page.getByLabel("提示（选填）").fill("合成提示");
  await page.getByRole("button", { name: "开始录音" }).click();
  await expect(page.getByRole("button", { name: /结束录音/ })).toBeVisible();
  await expect(page.locator("#site-music")).toHaveJSProperty("muted", true);
  await page.screenshot({ path: info.outputPath("hum.png") });
  await expect(page.getByLabel("试听哼歌")).toBeVisible({ timeout: 15000 });
  const length = await page
    .getByLabel("试听哼歌")
    .evaluate((el: HTMLAudioElement) => el.duration);
  expect(length).toBeLessThanOrEqual(10);
  expect(length).toBeGreaterThan(8);
  await play(page, "试听哼歌");
  await page.getByRole("button", { name: "发送哼歌" }).click();
  await expect(page.locator(".pair-pending")).toBeVisible();
  await open(partner, "hum");
  await partner.bringToFront();
  await expect(
    partner.getByText("合成提示", { exact: false }),
  ).not.toBeVisible();
  const id = real
    ? await partner.request
        .get("/api/v1/games")
        .then((r) => r.json())
        .then((data) => {
          const row = data.challenges.find(
            (c: { game: string }) => c.game === "hum",
          );
          expect(row.answer).toBeNull();
          expect(row.hint).toBe("");
          expect(row.media).toBeUndefined();
          return row.id;
        })
    : "";
  await play(partner, "播放哼歌");
  const clip = await partner.getByLabel("播放哼歌").elementHandle();
  await clip!.evaluate((audio: HTMLAudioElement) => audio.play());
  await expect(partner.locator("#site-music")).toHaveJSProperty("muted", true);
  await partner.getByRole("button", { name: "我来哼" }).click();
  await expect(partner.locator("#site-music")).toHaveJSProperty("muted", false);
  expect(await clip!.evaluate((audio: HTMLAudioElement) => audio.paused)).toBe(true);
  await partner.getByRole("button", { name: /我来猜/ }).click();
  await partner.getByLabel("猜歌名").fill("另外一首");
  await partner.getByRole("button", { name: "提交答案" }).click();
  await expect(partner.locator(".pair-hint")).toContainText("合成提示");
  await partner.getByLabel("猜歌名").fill("《云朵aBc》");
  await partner.getByRole("button", { name: "提交答案" }).click();
  await expect(partner.locator(".pair-result")).toContainText("得 70 分");
  await page.reload();
  await expect(page.locator(".pair-result")).toContainText("对方猜中了");
  if (real) {
    expect(
      (
        await partner.request.get("/api/v1/games/hum/challenges/" + id)
      ).status(),
    ).toBe(404);
    expect(
      await page.evaluate(() => localStorage.getItem("shiguang:arcade")),
    ).toBeNull();
    await partner.context().close();
  } else
    expect(
      await page.evaluate(() => localStorage.getItem("shiguang:arcade")),
    ).not.toContain('"media"');
});

test("拒绝麦克风时不发送且可以重试", async ({ page }) => {
  await login(page, "activity-one");
  await open(page, "hum");
  if (await page.getByRole("button", { name: "再出一题" }).isVisible())
    await page.getByRole("button", { name: "再出一题" }).click();
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("test", "NotAllowedError");
    };
  });
  await page.getByRole("button", { name: "开始录音" }).click();
  await expect(page.getByRole("alert")).toContainText("允许拾光使用麦克风");
  await expect(page.getByRole("button", { name: "开始录音" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "发送哼歌" })).toHaveCount(0);
});
