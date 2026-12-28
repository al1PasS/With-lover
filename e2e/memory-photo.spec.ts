import { test, expect } from "../frontend/node_modules/@playwright/test/index";
import { heic } from "./synthetic-heic";

test("an empty bitmap is retried from the file and an empty upload cannot be published by accident", async ({
  page,
}) => {
  await page.addInitScript(() =>
    sessionStorage.setItem("shiguang:demo-user", "测试成员"),
  );
  await page.goto("/timeline");
  await page.getByRole("button", { name: "新增回忆" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("给这一刻起个名字").fill("透明度测试");
  await dialog.getByLabel("想记住的故事").fill("合成图片");
  const input = dialog.locator('input[type="file"]');
  const save = dialog.getByRole("button", { name: "收藏这一刻" });
  const [blank, tiny] = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1216;
    canvas.height = 1308;
    const blank = canvas.toDataURL("image/webp", 0.86);
    canvas.width = 12;
    canvas.height = 31;
    canvas.getContext("2d")!.fillRect(11, 30, 1, 1);
    return [blank, canvas.toDataURL()];
  });
  await input.setInputFiles({
    name: "blank.webp",
    mimeType: "image/webp",
    buffer: Buffer.from(blank.split(",")[1], "base64"),
  });
  await expect(dialog.getByRole("alert")).toContainText("没有可见像素");
  await expect(save).toBeDisabled();
  await expect(dialog.locator(".photo-preview")).toHaveCount(0);
  await page.evaluate(() => {
    const create = window.createImageBitmap.bind(window);
    window.createImageBitmap = async () => create(new ImageData(12, 31));
  });
  await input.setInputFiles({
    name: "tiny.png",
    mimeType: "image/png",
    buffer: Buffer.from(tiny.split(",")[1], "base64"),
  });
  const preview = dialog.getByRole("img", { name: "待发布照片预览" });
  await expect(preview).toHaveJSProperty("naturalWidth", 12);
  expect(
    await preview.evaluate((image: HTMLImageElement) => {
      const context = document.createElement("canvas").getContext("2d")!;
      context.drawImage(image, 0, 0);
      return context.getImageData(11, 30, 1, 1).data[3];
    }),
  ).toBe(255);
  await expect(save).toBeEnabled();
  await save.click();
  await expect(dialog).toHaveCount(0);
});

test("old transparent posts explain how to replace the photo without changing the post", async ({
  page,
}) => {
  test.skip(
    process.env.TIMELINE_REAL_UI_TEST !== "true",
    "Requires real mode at port 5174 with synthetic routes",
  );
  const image = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1216;
    canvas.height = 1308;
    return canvas.toDataURL("image/webp", 0.86);
  });
  const writes: string[] = [];
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.slice(
      "/api/v1".length,
    );
    if (route.request().method() !== "GET" && path.startsWith("/memories"))
      writes.push(path);
    if (path === "/auth/me")
      return route.fulfill({ json: { name: "测试成员", role: "MEMBER" } });
    if (path === "/public/privacy")
      return route.fulfill({ json: { mode: "PRIVATE" } });
    if (path === "/memories/old")
      return route.fulfill({
        json: {
          id: "old",
          title: "旧照片",
          date: "2026-12-25",
          tag: "烟火日常",
          body: "合成内容",
          image,
          published: true,
          version: 1,
        },
      });
    if (path === "/memories/old/thumbnail")
      return route.fulfill({
        contentType: "image/webp",
        body: Buffer.from(image.split(",")[1], "base64"),
      });
    if (path === "/memories/cards")
      return route.fulfill({
        json: {
          items: [
            {
              id: "old",
              title: "旧照片",
              date: "2026-12-25",
              tag: "烟火日常",
              published: true,
              summary: "合成内容",
              thumbnail: "/api/v1/memories/old/thumbnail?v=1",
            },
          ],
          hasMore: false,
        },
      });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto("http://127.0.0.1:5174/timeline");
  await page
    .getByRole("button", { name: "预览图完全透明，点开查看详情" })
    .click({ timeout: 5000 });
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("status")).toContainText("这张配图完全透明");
  await dialog.getByRole("button", { name: "编辑回忆" }).click();
  await dialog.getByRole("button", { name: "移除照片" }).click();
  await expect(dialog.getByLabel("给这一刻起个名字")).toHaveValue("旧照片");
  await expect(dialog.locator('input[type="file"]')).toHaveCount(1);
  expect(writes).toEqual([]);
});

test("mobile import recovers from silent canvas failure for each supported format", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.addInitScript(() =>
    sessionStorage.setItem("shiguang:demo-user", "测试成员"),
  );
  await page.goto("/timeline");
  await page.getByRole("button", { name: "新增回忆" }).click();
  const dialog = page.getByRole("dialog");
  const files = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1200;
    canvas.height = 600;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "#da2030";
    c.fillRect(0, 0, 1200, 600);
    const jpeg = canvas.toDataURL("image/jpeg");
    c.clearRect(0, 0, 240, 600);
    const png = canvas.toDataURL();
    const webp = canvas.toDataURL("image/webp");
    // Both ImageBitmap and HTMLImageElement draw without throwing,
    // but neither writes any pixels into the upload canvas.
    // Simulate a WebView without transferable bitmaps. The recovery worker
    // must still receive the original file when both DOM draws fail.
    const send = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (message, ...args: unknown[]) {
      if (message.source instanceof ImageBitmap) throw new Error("transfer unavailable");
      return Reflect.apply(send, this, [message, ...args]);
    };
    CanvasRenderingContext2D.prototype.drawImage = () => {};
    return [jpeg, png, webp];
  });
  const input = dialog.locator('input[type="file"]');
  const preview = dialog.getByRole("img", { name: "待发布照片预览" });
  for (const [index, name] of [
    "crop.jpeg",
    "crop.png",
    "crop.webp",
    "crop.heic",
    "crop.heif",
  ].entries()) {
    const buffer =
      index < 3 ? Buffer.from(files[index].split(",")[1], "base64") : heic;
    await input.setInputFiles({
      name,
      mimeType: "application/octet-stream",
      buffer,
    });
    await expect(preview, name).toHaveJSProperty(
      "naturalWidth",
      index < 3 ? 1000 : 420,
      { timeout: 10000 },
    );
    const [corner, red] = await preview.evaluate(
      async (image: HTMLImageElement) => {
        const bitmap = await createImageBitmap(image);
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(bitmap, 0, 0);
        return [
          ctx.getImageData(10, 10, 1, 1).data[3],
          ctx.getImageData(Math.floor(bitmap.width * 0.32), 10, 1, 1).data[0],
        ];
      },
    );
    expect(corner, name).toBe(index === 1 || index === 2 ? 0 : 255);
    expect(red, name).toBeGreaterThan(160);
    await dialog.getByRole("button", { name: "移除照片" }).click();
  }
});
