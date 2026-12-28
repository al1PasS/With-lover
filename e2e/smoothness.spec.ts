import { expect, test } from "../frontend/node_modules/@playwright/test/index";

test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("shiguang:demo-user", "测试成员"),
  );
});

const glassChunk =
  /\/(?:glassControls|glass-button)(?:-[\w-]+)?\.(?:js|tsx?)(?:\?|$)/;

test("低内存手机不下载玻璃模块，首页、分类与农历倒数仍可用", async ({
  page,
}) => {
  await page.emulateMedia({
    colorScheme: "dark",
    reducedMotion: "no-preference",
  });
  await page.addInitScript(() =>
    Object.defineProperties(navigator, {
      deviceMemory: { value: 2 },
      hardwareConcurrency: { value: 8 },
    }),
  );
  const chunks: string[] = [];
  page.on("request", (request) => {
    if (glassChunk.test(request.url())) chunks.push(request.url());
  });
  await page.goto("/");
  const record = page.getByRole("button", { name: "记录此刻" });
  await expect(record).toHaveCSS("height", "48px");
  await expect(page.locator(".mobile-nav")).toHaveCSS("height", "60px");
  const birthday = page.locator(".anniversary-row").filter({ hasText: "农历" });
  await expect(birthday).toContainText("计算中");
  await birthday.scrollIntoViewIfNeeded();
  await expect(birthday.locator("b")).toHaveText(/^\d+$/);
  await record.click();
  await expect(page.getByLabel("给这一刻起个名字")).toBeVisible();
  await page.keyboard.press("Escape");
  const nav = page.getByRole("navigation", { name: "手机导航" });
  await expect(nav.getByRole("link")).toHaveCount(5);
  const albums = nav.getByRole("link", { name: "相册" });
  await albums.click();
  await expect(albums).toHaveAttribute("aria-current", "page");
  await page.getByRole("radio", { name: "事件相册" }).focus();
  await page.keyboard.press("ArrowRight");
  const things = page.getByRole("radio", { name: "事物相册" });
  await expect(things).toBeFocused();
  await expect(things).toBeChecked();
  expect(chunks).toEqual([]);
});

test("完整玻璃加载前后尺寸一致，正在操作的导航保留焦点", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperties(navigator, {
      deviceMemory: { value: 8 },
      hardwareConcurrency: { value: 8 },
    }),
  );
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(glassChunk, async (route) => {
    await pending;
    await route.continue();
  });
  await page.goto("/");
  const record = page.getByRole("button", { name: "记录此刻" });
  const nav = page.getByRole("navigation", { name: "手机导航" });
  const home = nav.getByRole("link", { name: "首页" });
  await expect(record).toBeVisible();
  const measure = () =>
    Promise.all(
      [record, nav].map((control) =>
        control.evaluate((el) => [el.clientWidth, el.clientHeight]),
      ),
    );
  const before = await measure();
  await home.focus();
  release();
  await expect(page.locator(".glass-header-surface.lg-glass")).toBeVisible();
  await expect(record).toHaveAttribute("data-glass-host", "");
  await expect(home).toBeFocused();
  expect(await measure()).toEqual(before);
  await record.click();
  await expect(page.getByLabel("给这一刻起个名字")).toBeVisible();
});

test("离开封面自动暂停，返回后尊重手动暂停", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-01T00:00:00Z"));
  await page.goto("/");
  const petal = page.locator(".castle-petal").first();
  const scroll = (top: number) => page.evaluate((y) => scrollTo(0, y), top);
  await expect(petal).toHaveCSS("animation-play-state", "running");
  await scroll(10000);
  await expect(petal).toHaveCSS("animation-play-state", "paused");
  await scroll(0);
  await expect(petal).toHaveCSS("animation-play-state", "running");
  await page.getByRole("button", { name: "暂停首页动效" }).click();
  await scroll(10000);
  await expect(page.locator(".castle-magic")).not.toBeInViewport();
  await scroll(0);
  await expect(page.locator(".castle-magic")).toBeInViewport();
  await expect(petal).toHaveCSS("animation-play-state", "paused");
});

test("输入法组词期间保留已有卡片，提交后支持后退与切换标签", async ({
  page,
}) => {
  await page.goto("/timeline");
  const search = page.getByLabel("搜索回忆");
  const cards = page.locator(".timeline-grid article");
  await expect(cards).toHaveCount(2);
  const first = await cards.first().elementHandle();
  await search.dispatchEvent("compositionstart");
  await search.fill("ri");
  await page.waitForTimeout(300);
  await expect(page).toHaveURL(/\/timeline$/);
  expect(await first?.evaluate((element) => element.isConnected)).toBe(true);
  await search.fill("日落");
  await search.dispatchEvent("compositionend");
  await expect(cards).toHaveCount(1);
  await expect(search).toHaveValue("日落");
  expect(new URL(page.url()).searchParams.get("q")).toBe("日落");
  await page.goBack();
  await expect(search).toHaveValue("");
  await expect(cards).toHaveCount(2);
  await search.fill("看海");
  await page.getByRole("button", { name: "小小幸福" }).click();
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText("看海");
  expect(new URL(page.url()).searchParams.get("q")).toBe("看海");
});

test("慢网翻图直接复用缩略图，旧图不会覆盖新图，失败可重试", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const photos = [1, 2].map((i) => ({
      id: "p" + i,
      date: "2026-11-01",
      note: "",
      thumbnail: "/images/coffee.webp?thumb=" + i,
      src: "/images/cover.webp?full=" + i,
    }));
    localStorage.setItem(
      "shiguang:albums",
      JSON.stringify([
        {
          id: "slow",
          title: "合成相册",
          category: "event",
          description: "",
          date: "2026-11-01",
          coverId: null,
          photos,
        },
      ]),
    );
  });
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  const requests: string[] = [];
  page.on("request", (req) => {
    const query = new URL(req.url()).search;
    if (/^\?(thumb|full)=/.test(query)) requests.push(query);
  });
  await page.route("**/images/cover.webp?full=1", async (route) => {
    await pending;
    await route.continue();
  });
  await page.route(
    "**/images/cover.webp?full=2",
    (route) => route.fulfill({ status: 503 }),
    { times: 1 },
  );
  try {
    await page.goto("/albums/slow");
    const tiles = page.locator(".album-photo-tile img");
    await expect(tiles).toHaveCount(2);
    await expect
      .poll(() =>
        tiles.evaluateAll((images) =>
          images.every((img) => (img as HTMLImageElement).naturalWidth > 0),
        ),
      )
      .toBe(true);
    expect(requests.filter((q) => q.includes("full"))).toHaveLength(0);
    await page.getByRole("button", { name: "查看第 1 张照片" }).tap();
    const stage = page.locator(".album-detail-image");
    const preview = stage.locator("canvas");
    await expect(preview).toBeVisible();
    expect(
      await preview.evaluate(
        (canvas: HTMLCanvasElement) =>
          canvas.getContext("2d")!.getImageData(1, 1, 1, 1).data[3],
      ),
    ).toBe(255);
    await page.getByRole("button", { name: "下一张照片" }).tap();
    await expect(stage.getByText("重新加载大图")).toBeVisible();
    await expect(preview).toBeVisible();
    release();
    await stage.getByText("重新加载大图").tap();
    await expect(preview).toHaveCount(0);
    await expect(stage.locator("img")).toHaveAttribute("src", /full=2$/);
    await expect(stage.locator("img")).toHaveCSS("opacity", "1");
    expect(requests.filter((q) => q.includes("thumb"))).toHaveLength(2);
  } finally {
    release();
  }
});

test("普通照片压缩和整图像素读取都不阻塞页面线程", async ({ page }) => {
  await page.goto("/timeline");
  await page.getByRole("button", { name: "新增回忆" }).click();
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 2400;
    canvas.height = 1600;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#273e51";
    context.fillRect(0, 0, canvas.width, canvas.height);
    const original = CanvasRenderingContext2D.prototype.getImageData;
    CanvasRenderingContext2D.prototype.getImageData = function (...args) {
      if (args[2] * args[3] > 100000)
        document.documentElement.dataset.largeRead = "true";
      return original.apply(this, args);
    };
    return canvas.toDataURL("image/jpeg");
  });
  const worker = page.waitForEvent("worker", (w) =>
    w.url().includes("memoryPhoto.worker"),
  );
  await page
    .getByRole("dialog")
    .locator('input[type="file"]')
    .setInputFiles({
      name: "synthetic.jpg",
      mimeType: "image/jpeg",
      buffer: Buffer.from(data.split(",")[1], "base64"),
    });
  await worker;
  const preview = page.getByRole("img", { name: "待发布照片预览" });
  await expect(preview).toHaveJSProperty("naturalWidth", 1000);
  await expect(preview).toHaveAttribute("src", /^data:image\/jpeg/);
  expect(await page.locator("html").getAttribute("data-large-read")).toBeNull();
});

test("长列表翻页和切换主题时保留当前位置与原来的卡片", async ({ page }) => {
  test.skip(
    process.env.TIMELINE_REAL_UI_TEST !== "true",
    "需在 5174 启动正式模式前端，接口使用合成数据",
  );
  await page.route("**/api/v1/**", (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    if (pathname.endsWith("/auth/me"))
      return route.fulfill({ json: { name: null, role: null } });
    if (pathname.endsWith("/public/privacy"))
      return route.fulfill({ json: { mode: "SELECTED", timeline: true } });
    if (pathname.endsWith("/public/music"))
      return route.fulfill({ json: { selectedTrackId: null, revision: 0 } });
    if (pathname.endsWith("/public/memories/cards")) {
      const n = Number(searchParams.get("page"));
      return route.fulfill({
        json: {
          items: Array.from({ length: 8 }, (_, i) => ({
            id: String(n * 8 + i),
            title: `合成卡片 ${n * 8 + i}`,
            tag: "烟火日常",
            date: "2026-01-01",
            published: true,
            summary: "一段摘要".repeat(i + 1),
          })),
          hasMore: n < 5,
        },
      });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto("http://127.0.0.1:5174/timeline");
  const cards = page.locator(".timeline-grid article");
  await expect(cards).toHaveCount(8);
  const first = await cards.first().elementHandle();
  for (let i = 2; i <= 6; i++) {
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    await expect(cards).toHaveCount(i * 8);
  }
  const target = cards.nth(22);
  await target.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(target).toBeInViewport();
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(
          (anim) =>
            anim.playState === "running" &&
            Number.isFinite(anim.effect?.getComputedTiming().iterations),
        )
        .map((a) => a.finished.catch(() => {})),
    ),
  );
  const position = await target.evaluate(
    (el) => el.getBoundingClientRect().top,
  );
  const theme = await page.locator("html").getAttribute("data-theme");
  await page
    .locator('[aria-label^="切换"][aria-label$="色"]')
    .evaluate((button: HTMLButtonElement) => button.click());
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", theme!);
  await expect(target).toBeInViewport();
  expect(
    Math.abs(
      (await target.evaluate((el) => el.getBoundingClientRect().top)) -
        position,
    ),
  ).toBeLessThan(2);
  await page.evaluate(() => scrollTo(0, 0));
  await expect(cards.first()).toBeInViewport();
  expect(await first?.evaluate((el) => el.isConnected)).toBe(true);
});
