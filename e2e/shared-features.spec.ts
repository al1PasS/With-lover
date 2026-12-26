import { test, expect, type Page } from "../frontend/node_modules/@playwright/test/index";

const baseURL = "http://127.0.0.1:5174";
test.use({ baseURL, viewport: { width: 375, height: 812 }, reducedMotion: "reduce" });
test.skip(process.env.SHARED_REAL_TEST !== "true", "requires the isolated real stack and two synthetic accounts");

async function login(page: Page, username: string) {
  await page.goto("/records");
  await page.getByRole("button", { name: "登录后再看" }).click();
  await page.getByLabel("账户").fill(username);
  await page.getByLabel("密码").fill("shared-features-test-only");
  await page.getByRole("dialog").getByRole("button", { name: "登录", exact: true }).click();
  await expect(page.getByRole("button", { name: "退出登录" })).toBeVisible();
}

test("two members publish, react, rename and share album covers on mobile", async ({ browser, page }, testInfo) => {
  const suffix = Date.now();
  const record = `手机记录 ${suffix}`, memory = `手机回忆 ${suffix}`, wish = `去看日出 ${suffix}`, album = `手机相册 ${suffix}`;
  await login(page, "activity-one");
  const actor = await page.request.get("/api/v1/auth/me").then(r => r.json()).then(me => String(me.name));
  const updatedName = `改名后的甲${suffix}`;
  await page.getByLabel("标题").fill(record);
  await page.getByLabel("写下内容").fill("测试记录的内容");
  await page.getByRole("button", { name: "放进记录盒" }).click();
  const row = page.locator(".entry-stream article").filter({ hasText: record });
  await expect(row.locator("time").first()).toHaveText(/\d{2}:\d{2}/);

  await page.goto("/timeline");
  await page.getByRole("button", { name: "新增回忆" }).click();
  await page.getByLabel("给这一刻起个名字").fill(memory);
  await page.getByLabel("想记住的故事").fill("测试时光的内容");
  await page.getByRole("button", { name: "收藏这一刻" }).click();
  await page.getByRole("button", { name: memory, exact: true }).click();
  await expect(page.getByRole("dialog").locator(".memory-byline time")).toHaveText(/发布于 .*\d{2}:\d{2}/);
  await page.keyboard.press("Escape");

  await page.goto("/wishes");
  await page.getByLabel("新的愿望").fill(wish);
  await page.getByRole("button", { name: "写下来" }).click();
  await expect(page.locator(".wish-list article").filter({ hasText: wish })).toContainText(`提出人：${actor}`);

  const other = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 }, colorScheme: "dark" });
  const partner = await other.newPage();
  await login(partner, "activity-two");
  const theirRow = partner.locator(".entry-stream article").filter({ hasText: record });
  await theirRow.getByRole("button", { name: "点赞，0 个赞" }).click();
  await expect(theirRow.getByRole("button", { name: "取消赞，1 个赞" })).toHaveAttribute("aria-pressed", "true");
  await theirRow.getByRole("button", { name: "评论", exact: true }).click();
  await theirRow.getByLabel("写评论").fill("对方看到并留下了评论");
  await theirRow.getByRole("button", { name: "发送评论" }).click();
  await expect(theirRow.getByText("对方看到并留下了评论")).toBeVisible();
  expect(await partner.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await partner.screenshot({ path: testInfo.outputPath("mobile-records-dark.png"), animations: "disabled" });

  await partner.goto("/timeline");
  await partner.getByRole("button", { name: memory, exact: true }).click();
  const dialog = partner.getByRole("dialog");
  await dialog.getByRole("button", { name: "点赞，0 个赞" }).click();
  await dialog.getByLabel("写评论").fill("时光里也可以评论");
  await dialog.getByRole("button", { name: "发送评论" }).click();
  await expect(dialog.getByText("时光里也可以评论")).toBeVisible();

  await page.goto("/admin");
  await page.getByLabel("昵称", { exact: true }).fill(updatedName);
  await page.getByRole("button", { name: "保存个人信息" }).click();
  await expect(page.getByText("个人信息已保存", { exact: true }).first()).toBeVisible();
  await partner.goto("/wishes");
  await expect(partner.locator(".wish-list article").filter({ hasText: wish })).toContainText(`提出人：${updatedName}`);
  await partner.goto("/records");
  await expect(theirRow).toContainText(`${updatedName} 写下`);

  await page.goto("/albums");
  await page.getByRole("button", { name: "新建相册" }).click();
  await page.getByLabel("相册名称").fill(album);
  await page.getByRole("button", { name: "创建并进入相册" }).click();
  await expect(page.getByRole("heading", { name: album })).toBeVisible();
  const albumURL = page.url();
  const photo = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 200; canvas.height = 100;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#a44f60"; context.fillRect(0, 0, 200, 100);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  const good = Buffer.from(photo, "base64");
  await page.getByLabel("批量添加照片").setInputFiles([
    { name: "乱码-手机文件名.png", mimeType: "image/png", buffer: good },
    { name: "损坏.png", mimeType: "image/png", buffer: Buffer.from("invalid image") },
    { name: "另一张原始文件名.png", mimeType: "image/png", buffer: good },
  ]);
  await expect(page.getByText("已添加 2 张照片", { exact: true })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("1 张照片未能读取");
  await expect(page.getByText("乱码-手机文件名")).toHaveCount(0);
  await page.getByRole("button", { name: "查看第 2 张照片", exact: true }).click();
  await page.getByRole("button", { name: "设为相册封面" }).click();
  await expect(page.getByRole("button", { name: "当前封面" })).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath("mobile-album-cover.png"), animations: "disabled" });
  await partner.goto(albumURL);
  await expect(partner.getByRole("button", { name: "查看第 2 张照片，封面" })).toBeVisible();
  await page.getByRole("button", { name: "前移", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("status")).toHaveText("已保存照片顺序");
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("照片 1 / 2");
  await partner.reload();
  await expect(partner.getByRole("button", { name: "查看第 1 张照片，封面" })).toBeVisible();

  const storage = await page.context().storageState();
  expect(storage.cookies.find(c => c.name === "SESSION")?.expires).toBeGreaterThan(Date.now() / 1000 + 86400);
  const reopened = await browser.newContext({ baseURL, storageState: storage });
  const next = await reopened.newPage();
  await next.goto("/records");
  await expect(next.getByRole("button", { name: "退出登录" })).toBeVisible();
  await next.getByRole("button", { name: "退出登录" }).click();
  await expect(next.getByRole("button", { name: "登录后再看" })).toBeVisible();
  await next.reload();
  await expect(next.getByRole("button", { name: "登录后再看" })).toBeVisible();
  await reopened.close();
  await other.close();
});

test("both members see album text and type edits", async ({ browser, page }) => {
  await login(page, "activity-one");
  await page.getByRole("navigation", { name: "手机导航" }).getByRole("link", { name: "相册" }).click();
  const title = `合成相册 ${Date.now()}`;
  await page.getByRole("button", { name: "新建相册" }).click();
  await page.getByLabel("相册名称").fill(title);
  await page.getByRole("button", { name: "创建并进入相册" }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();

  const other = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 }, colorScheme: "dark" });
  try {
    const partner = await other.newPage();
    await login(partner, "activity-two");
    await partner.goto(page.url());
    await partner.getByRole("button", { name: "编辑相册" }).click();
    const editor = partner.getByRole("dialog", { name: "编辑相册" });
    await expect(editor.getByLabel("相册名称")).toHaveValue(title);
    const edited = `${title} 已更新`;
    await editor.getByLabel("相册名称").fill(edited);
    await editor.getByLabel("相册说明").fill("对方补充的相册说明");
    await editor.getByLabel("相册类型").selectOption("thing");
    await editor.getByRole("button", { name: "保存修改" }).click();
    await expect(partner.getByRole("heading", { name: edited })).toBeVisible();

    await page.getByRole("link", { name: "返回照片墙" }).click();
    await expect(page.getByRole("link", { name: new RegExp(edited) })).toHaveCount(0);
    await page.getByRole("radio", { name: "事物相册", exact: true }).click();
    await expect(page.getByRole("link", { name: new RegExp(edited) })).toContainText("对方补充的相册说明");
  } finally {
    await other.close();
  }
});

test("a small cropped photo survives publication and a cold page of thumbnails loads concurrently", async ({ page }) => {
  await login(page, "activity-two");
  const csrf = await (await page.request.get("/api/v1/auth/csrf")).json();
  const headers = { [csrf.headerName]: csrf.token };
  const ids: string[] = [];
  const title = `裁图测试 ${Date.now()}`;
  try {
    await page.goto("/timeline");
    await page.getByRole("button", { name: "新增回忆" }).click();
    const editor = page.getByRole("dialog");
    await editor.getByLabel("给这一刻起个名字").fill(title);
    await editor.getByLabel("想记住的故事").fill("合成裁图");
    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 12;
      canvas.height = 31;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#b4465a";
      context.fillRect(0, 0, canvas.width, canvas.height);
      return canvas.toDataURL();
    });
    await editor.locator('input[type="file"]').setInputFiles({
      name: "crop.png", mimeType: "image/png", buffer: Buffer.from(png.split(",")[1], "base64"),
    });
    await expect(editor.getByRole("img", { name: "待发布照片预览" })).toBeVisible();
    const saved = page.waitForResponse(res => res.request().method() === "POST" && res.url().endsWith("/api/v1/memories"));
    await editor.getByRole("button", { name: "收藏这一刻" }).click();
    const memory = await (await saved).json();
    ids.push(memory.id);
    expect(memory.image.length).toBeLessThan(2048);
    const photo = page.getByRole("img", { name: title });
    await expect(photo).toHaveJSProperty("naturalWidth", 12);
    await expect(photo).toHaveJSProperty("naturalHeight", 31);
    await photo.click();
    await expect(page.locator(".detail-photo")).toHaveAttribute("src", memory.image);

    const tag = "cold-" + Date.now();
    const large = "data:image/webp;base64," + (await (await page.request.get("/images/coffee.webp")).body()).toString("base64");
    for (let i = 0; i < 8; i++) {
      const response = await page.request.post("/api/v1/memories", { headers, data: {
        title, body: "合成并发测试", date: "2026-01-01", city: "", tag,
        image: i < 4 ? memory.image : large, published: true, publicVisible: false, publicSummary: "", version: 0,
      } });
      expect(response.status()).toBe(201);
      ids.push((await response.json()).id);
    }
    const { items } = await (await page.request.get("/api/v1/memories/cards?tag=" + tag)).json();
    expect(items).toHaveLength(8);
    const responses = await Promise.all(items.map(({ thumbnail }: { thumbnail: string }) => page.request.get(thumbnail)));
    for (const response of responses) expect(response.status()).toBe(200);
  } finally {
    for (const id of ids) await page.request.delete(`/api/v1/memories/${id}`, { headers });
  }
});

test("home loads two previews, fetches one full memory on demand and refreshes after editing", async ({ page }, testInfo) => {
  await login(page, "activity-one");
  const csrf = await (await page.request.get("/api/v1/auth/csrf")).json();
  const headers = { [csrf.headerName]: csrf.token };
  const image = "data:image/webp;base64," + (await (await page.request.get("/images/coffee.webp")).body()).toString("base64");
  const ids: string[] = [];
  const title = `首页验收 ${Date.now()}`;
  try {
    for (let day = 1; day <= 24; day++) {
      const response = await page.request.post("/api/v1/memories", { headers, data: {
        title: `${title} ${day}`, body: "只有完整详情才显示的故事。".repeat(30),
        date: `2099-12-${String(day).padStart(2, "0")}`, city: "", tag: "烟火日常",
        image, published: true, publicVisible: false, publicSummary: "", version: 0,
      } });
      expect(response.status()).toBe(201);
      ids.push((await response.json()).id);
    }
    const requests: string[] = [];
    page.on("request", req => {
      const path = new URL(req.url()).pathname;
      if (path.startsWith("/api/v1/memories")) requests.push(path + new URL(req.url()).search);
    });
    const recent = page.waitForResponse(res => res.url().endsWith("/api/v1/memories/recent"));
    await page.goto("/");
    const result = await recent;
    const cards = await result.json();
    expect(cards.map((card: { id: string }) => card.id)).toEqual(ids.slice(-2).reverse());
    const newBytes = (await result.body()).length;
    expect(newBytes).toBeLessThan(3000);
    const images = page.locator(".recent .photo-button img");
    await expect(images).toHaveCount(2);
    await images.last().scrollIntoViewIfNeeded();
    await expect.poll(() => images.evaluateAll(els => els.map(el => (el as HTMLImageElement).naturalWidth))).toEqual([640, 640]);
    expect(new Set(requests)).toEqual(new Set(["/api/v1/memories/recent", ...cards.map((card: {thumbnail: string}) => card.thumbnail)]));
    const oldBytes = (await (await page.request.get("/api/v1/memories")).body()).length;
    const thumbnailBytes = await Promise.all(cards.map(async (card: { thumbnail: string }) =>
      (await (await page.request.get(card.thumbnail)).body()).length));
    testInfo.annotations.push({ type: "fixture-bytes", description: JSON.stringify({ oldBytes, newBytes, thumbnailBytes }) });

    await page.locator(".recent").getByText(`${title} 24`, { exact: true }).click();
    const detail = page.getByRole("dialog");
    await expect(detail.locator(".detail-photo")).toHaveAttribute("src", image);
    await expect(detail.locator(".story-body")).toHaveText("只有完整详情才显示的故事。".repeat(30));
    await detail.getByRole("button", { name: "下一篇" }).click();
    await expect(detail.getByRole("heading")).toHaveText(`${title} 23`);
    await detail.getByRole("button", { name: "下一篇" }).click();
    await expect(detail.getByRole("heading")).toHaveText(`${title} 22`);
    await detail.getByRole("button", { name: "上一篇" }).click();
    await expect(detail.getByRole("heading")).toHaveText(`${title} 23`);
    await detail.getByRole("button", { name: "编辑回忆" }).click();
    await expect(detail.getByLabel("想记住的故事")).toHaveValue("只有完整详情才显示的故事。".repeat(30));
    await detail.getByLabel("给这一刻起个名字").fill(`${title} 已编辑`);
    await detail.getByRole("button", { name: "收藏这一刻" }).click();
    await expect(page.locator(".recent")).toContainText(`${title} 已编辑`);
    expect(requests).not.toContain("/api/v1/memories");
    await page.getByRole("link", { name: "全部回忆" }).click();
    const titles = page.locator(".timeline-grid .text-title");
    await expect(titles).toHaveCount(8);
    for (const count of [16, 24]) {
      await page.locator(".timeline-more").scrollIntoViewIfNeeded();
      await expect(titles).toHaveCount(count);
    }
    expect(requests.filter((url) => url.startsWith("/api/v1/memories/cards?") && url.includes("page="))).toHaveLength(3);
    expect(requests).not.toContain("/api/v1/memories");
  } finally {
    for (const id of ids) await page.request.delete(`/api/v1/memories/${id}`, { headers });
  }
});
