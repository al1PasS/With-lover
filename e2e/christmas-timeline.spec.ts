import { test, expect } from "../frontend/node_modules/@playwright/test/index";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

test("Christmas entry follows Shanghai December and the letter and lights work on mobile", async ({
  page,
}, info) => {
  await page.clock.setFixedTime(new Date("2026-11-30T15:59:00Z"));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "dark" });
  await page.goto("/");
  await expect(page.getByRole("link", { name: /冬日来信/ })).toHaveCount(0);
  await expect
    .poll(() =>
      page
        .locator(".castle-art img")
        .evaluate((image: HTMLImageElement) => image.currentSrc),
    )
    .toContain("strawberry-castle-mobile.webp");

  await page.clock.setFixedTime(new Date("2026-11-30T16:00:00Z"));
  await page.reload();
  const invite = page.getByRole("link", { name: /冬日来信/ });
  await expect(page.locator(".christmas-hero + .christmas-invite")).toHaveCount(
    1,
  );
  await expect(
    page.getByRole("img", { name: "我们的封面照片" }),
  ).toHaveAttribute("src", "/images/cover.webp");
  await expect(page.getByRole("button", { name: "查看历史封面" })).toHaveCount(
    0,
  );
  const inviteBounds = (await invite.boundingBox())!;
  const navBounds = (await page
    .getByRole("navigation", { name: "手机导航" })
    .boundingBox())!;
  expect(inviteBounds.y + inviteBounds.height).toBeLessThanOrEqual(navBounds.y);
  await expect
    .poll(() =>
      page
        .locator(".castle-art img")
        .evaluate((image: HTMLImageElement) => image.currentSrc),
    )
    .toContain("christmas-town-mobile.webp");
  await page.screenshot({
    path: info.outputPath("christmas-home-mobile.png"),
    fullPage: true,
  });
  await invite.click();
  await expect(page.getByRole("heading", { name: "冬日来信" })).toBeVisible();
  const lights = page.getByRole("button", { name: "点亮圣诞树" });
  await lights.click();
  await expect(lights).toHaveAttribute("aria-pressed", "true");
  const letter = page.getByRole("button", { name: "拆开来信" });
  await letter.click();
  await expect(
    page.getByRole("dialog", { name: "给一起看灯的你" }),
  ).toContainText("圣诞快乐");
  await page.keyboard.press("Escape");
  await expect(letter).toBeFocused();
  await expect(page.getByRole("button", { name: "暂停雪夜动效" })).toBeHidden();
  await page.screenshot({
    path: info.outputPath("christmas-activity-mobile.png"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect
    .poll(() =>
      page
        .locator(".castle-art img")
        .evaluate((image: HTMLImageElement) => image.currentSrc),
    )
    .toContain("christmas-town.webp");
  await page.screenshot({
    path: info.outputPath("christmas-activity-desktop.png"),
    fullPage: true,
  });
  await page.getByRole("link", { name: "回到首页" }).click();
  await page.screenshot({
    path: info.outputPath("christmas-home-desktop.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(1440);
});

test("members can edit the caption independently and restore the seasonal default", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-25T08:00:00Z"));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  const edit = page.getByRole("button", { name: "编辑封面文字" });
  await expect(edit).toHaveCount(0);
  await page.getByRole("button", { name: "进入我们的小世界" }).click();
  await page.getByRole("button", { name: "进入示例空间", exact: true }).click();
  await expect(edit).toHaveText("和你一起看灯。");
  await edit.click();
  const input = page.getByRole("textbox", { name: "封面文字" });
  await expect(input).toHaveValue("和你一起看灯。");
  await input.fill("一起看海");
  await page.getByRole("button", { name: "取消" }).click();
  await expect(edit).toHaveText("和你一起看灯。");
  await edit.click();
  await input.fill("一起看海");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(edit).toHaveText("一起看海");
  await page.clock.setFixedTime(new Date("2027-01-02T08:00:00Z"));
  await page.reload();
  await expect(edit).toHaveText("一起看海");
  await page.getByRole("button", { name: "查看历史封面" }).click();
  await expect(page.getByRole("dialog")).toContainText("更换封面后");
  await page.keyboard.press("Escape");
  await edit.click();
  await input.fill("");
  await page.getByRole("button", { name: "保存", exact: true }).click();
  await expect(edit).toHaveText("和你一起，哪里都是好天气。");
});

test("replacing a legacy demo cover remembers the previous image after reload", async ({
  page,
}) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("shiguang:demo-user", "测试成员");
    if (!localStorage.getItem("shiguang:cover"))
      localStorage.setItem(
        "shiguang:cover",
        JSON.stringify("/images/coffee.webp"),
      );
  });
  await page.goto("/");
  await page.getByRole("button", { name: "查看历史封面" }).click();
  await expect(page.getByRole("dialog", { name: "历史封面" })).toContainText(
    "更换封面后",
  );
  await page.keyboard.press("Escape");

  const png = await page.evaluate(() =>
    document.createElement("canvas").toDataURL("image/png"),
  );
  await page.getByLabel("更换首页封面").setInputFiles({
    name: "new-cover.png",
    mimeType: "image/png",
    buffer: Buffer.from(png.split(",")[1], "base64"),
  });
  await expect(
    page.getByRole("img", { name: "我们的封面照片" }),
  ).toHaveAttribute("src", /^data:image\//);
  await page.reload();
  await page.getByRole("button", { name: "查看历史封面" }).click();
  await expect(page.getByRole("img", { name: /历史封面/ })).toHaveAttribute(
    "src",
    "/images/coffee.webp",
  );
  const remove = page.getByRole("button", { name: "删除这张历史封面" });
  await remove.click();
  const confirmation = page.getByRole("alertdialog");
  const cancel = confirmation.getByRole("button", { name: "取消" });
  await expect(cancel).toBeFocused();
  await cancel.click();
  await expect(page.getByRole("img", { name: /历史封面/ })).toHaveAttribute(
    "src",
    "/images/coffee.webp",
  );
  await remove.click();
  await confirmation.getByRole("button", { name: "确认删除" }).click();
  await expect(page.getByRole("dialog")).toContainText("更换封面后");
  await page.reload();
  await expect(
    page.getByRole("img", { name: "我们的封面照片" }),
  ).toHaveAttribute("src", /^data:image\//);
  await page.getByRole("button", { name: "查看历史封面" }).click();
  await expect(page.getByRole("dialog")).toContainText("更换封面后");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "退出登录" }).click();
  await expect(page.getByRole("button", { name: "查看历史封面" })).toHaveCount(
    0,
  );
});

test("timeline cards, independent thumbnails, and later pages load separately", async ({
  page,
}) => {
  test.skip(
    process.env.TIMELINE_REAL_UI_TEST !== "true",
    "Requires the real-mode frontend at port 5174 with synthetic routes.",
  );
  const requests: string[] = [];
  const url = "http://127.0.0.1:5174";
  const photo = readFileSync(
    resolve(__dirname, "../frontend/public/images/coffee.webp"),
  );
  const summary = {
    date: "2026-12-11",
    tag: "烟火日常",
    summary: "卡片摘要",
    published: true,
  };
  const rows = Array.from({ length: 8 }, (_, i) => ({
    ...summary,
    id: String(i + 1),
    title: `第 ${i + 1} 条回忆`,
    thumbnail: `/api/v1/public/memories/${i + 1}/thumbnail`,
  }));
  let releaseFirstImage!: () => void;
  const waitFirstImage = new Promise<void>((done) => {
    releaseFirstImage = done;
  });
  await page.route("**/api/v1/**", async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    const path = pathname.replace("/api/v1", "");
    requests.push(path);
    if (path === "/auth/me")
      return route.fulfill({ json: { name: null, role: null } });
    if (path === "/public/privacy")
      return route.fulfill({
        json: { mode: "SELECTED", home: true, timeline: true },
      });
    if (path === "/public/music")
      return route.fulfill({ json: { selectedTrackId: null, revision: 0 } });
    if (path === "/public/memories/cards") {
      if (searchParams.get("q"))
        return route.fulfill({ json: { items: [rows[1]], hasMore: false } });
      const first = searchParams.get("page") === "0";
      return route.fulfill({
        json: {
          items: first ? rows : [{ ...summary, id: "9", title: "第 9 条回忆" }],
          hasMore: first,
        },
      });
    }
    if (path.endsWith("/thumbnail")) {
      if (path.includes("/1/")) await waitFirstImage;
      if (
        path.includes("/2/") &&
        requests.filter((item) => item === path).length === 1
      )
        return route.fulfill({ status: 429 });
      if (path.includes("/3/")) return route.fulfill({ status: 503 });
      return route.fulfill({ contentType: "image/webp", body: photo });
    }
    if (/\/public\/memories\/[12]$/.test(path)) {
      const row = rows[Number(path.at(-1)) - 1];
      return route.fulfill({
        json: { ...row, image: "", publicSummary: "公开详情" },
      });
    }
    if (path === "/public/memories/2/neighbors")
      return route.fulfill({ json: { previous: "1", next: "1" } });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.setViewportSize({ width: 375, height: 720 });
  try {
    await page.goto(`${url}/timeline`);
    const cards = page.locator(".timeline-grid .memory-card");
    await expect(cards.getByText("第 1 条回忆", { exact: true })).toBeVisible();
    await expect
      .poll(() =>
        cards
          .nth(1)
          .evaluate((card) => card.querySelector("img")?.naturalWidth ?? 0),
      )
      .toBeGreaterThan(0);
    expect(
      await cards
        .locator("img")
        .first()
        .evaluate((image: HTMLImageElement) => image.naturalWidth),
    ).toBe(0);
    expect(requests).not.toContain("/public/memories");
    expect(requests).not.toContain("/public/memories/1");
    expect(
      requests.filter((path) => path.endsWith("/2/thumbnail")),
    ).toHaveLength(2);
    await expect(cards.nth(2)).toContainText("预览加载失败，点开查看原图");
    expect(
      requests.filter((path) => path.endsWith("/3/thumbnail")),
    ).toHaveLength(3);
    releaseFirstImage();
    await expect
      .poll(() =>
        cards
          .locator("img")
          .first()
          .evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0);
    await page
      .getByRole("button", { name: "加载更多回忆" })
      .scrollIntoViewIfNeeded();
    await expect(cards.getByText("第 9 条回忆", { exact: true })).toBeVisible();
    await expect(cards).toHaveCount(9);
    await page.getByLabel("搜索回忆").fill("第二条");
    await expect(cards).toHaveCount(1);
    await cards.getByText("第 2 条回忆", { exact: true }).click();
    await expect(
      page.getByRole("dialog", { name: "第 2 条回忆" }),
    ).toContainText("公开详情");
    await page.getByRole("button", { name: "上一篇" }).click();
    await expect(
      page.getByRole("dialog", { name: "第 1 条回忆" }),
    ).toBeVisible();
  } finally {
    releaseFirstImage();
  }
});
