import {
  expect,
  test,
  type CDPSession,
} from "../frontend/node_modules/@playwright/test/index";

test.use({
  hasTouch: true,
  isMobile: true,
  viewport: { width: 375, height: 812 },
});

test("photo and album removal require confirmation on mobile", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.addInitScript(() => {
    sessionStorage.setItem("shiguang:demo-user", "测试成员");
    if (localStorage.getItem("shiguang:albums")) return;
    localStorage.setItem("shiguang:albums", JSON.stringify([{
      id: "remove-album",
      title: "待确认的相册",
      description: "",
      category: "event",
      date: "2026-01-01",
      coverId: "remove-photo-1",
      photos: [1, 2].map((index) => ({
        id: `remove-photo-${index}`,
        src: "/images/cover.webp",
        note: `合成照片 ${index}`,
        date: "2026-01-01",
      })),
    }]));
  });
  await page.goto("/albums/remove-album");
  await page.getByRole("button", { name: "查看第 1 张照片" }).tap();
  const viewer = page.getByRole("dialog", { name: "照片 1 / 2" });
  const removePhoto = viewer.getByRole("button", { name: "移出相册" });
  const photoConfirm = page.getByRole("alertdialog", { name: "将这张照片移出相册？" });
  await removePhoto.tap();
  await expect(photoConfirm).toContainText("待确认的相册");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect(removePhoto).toBeFocused();
  await removePhoto.tap();
  await photoConfirm.getByRole("button", { name: "确认移出" }).tap();
  await expect(photoConfirm).toBeHidden();
  await expect(viewer).toBeHidden();
  const grid = page.getByRole("region", { name: "相册照片" });
  await expect(grid.getByRole("button")).toHaveCount(1);
  await expect(grid.locator("#activity-remove-photo-2")).toBeVisible();

  await page.setViewportSize({ width: 812, height: 375 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  const removeAlbum = page.getByRole("button", { name: "删除这本相册" });
  const albumConfirm = page.getByRole("alertdialog", { name: "删除这本相册？" });
  await removeAlbum.tap();
  await expect(albumConfirm).toContainText("所有照片将一起删除");
  const bounds = (await albumConfirm.boundingBox())!;
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(375);
  await albumConfirm.screenshot({ path: test.info().outputPath("confirm-landscape-light.png") });
  await albumConfirm.getByRole("button", { name: "取消" }).tap();
  await expect(grid.getByRole("button")).toHaveCount(1);
  await removeAlbum.tap();
  await albumConfirm.getByRole("button", { name: "确认删除" }).tap();
  await expect(page).toHaveURL(/\/albums$/);
  await expect(page.getByRole("link", { name: /待确认的相册/ })).toHaveCount(0);
});

test("edits the type and description, and reveals photos a batch at a time on mobile", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.addInitScript(() => {
    sessionStorage.setItem("shiguang:demo-user", "测试成员");
    if (localStorage.getItem("shiguang:albums")) return;
    const photos = Array.from({ length: 100 }, (_, index) => ({
      id: `large-${index}`,
      src: `/images/cover.webp?full=${index}`,
      thumbnail: `/images/cover.webp?thumb=${index}`,
      note: "",
      date: "2026-01-01",
      width: 640,
      height: 480,
    }));
    const album = {
      id: "large-album",
      title: "旧相册名称",
      description: "旧相册说明",
      category: "event",
      date: "2026-01-01",
      coverId: null,
      photos,
    };
    const covers = Array.from({ length: 4 }, (_, index) => ({
      ...album,
      id: `cover-album-${index}`,
      title: `照片墙相册 ${index + 1}`,
      description: index === 0 ? "照片墙只显示短预览。\n".repeat(14) : "短说明",
      photos: photos.slice(index, index + 1),
    }));
    localStorage.setItem("shiguang:albums", JSON.stringify([album, ...covers]));
  });
  const requested = new Set<string>();
  page.on("request", (request) => {
    const { search } = new URL(request.url());
    if (/^\?(thumb|full)=/.test(search)) requested.add(search);
  });

  await page.goto("/albums/large-album");
  const grid = page.getByRole("region", { name: "相册照片" });
  await expect(grid.getByRole("button")).toHaveCount(36);
  await expect.poll(() => requested.size).toBeGreaterThan(0);
  expect(requested.size).toBeLessThan(36);
  expect([...requested].every((url) => url.startsWith("?thumb="))).toBeTruthy();
  const edit = page.getByRole("button", { name: "编辑相册" });
  await edit.tap();
  const dialog = page.getByRole("dialog", { name: "编辑相册" });
  await expect(dialog.getByLabel("相册名称")).toHaveValue("旧相册名称");
  await expect(dialog.getByLabel("相册说明")).toHaveValue("旧相册说明");
  await expect(dialog.getByLabel("相册类型")).toHaveValue("event");
  await dialog.getByLabel("相册名称").fill("更新后的相册");
  await dialog.getByLabel("相册说明").fill("更新后的相册说明");
  await dialog.getByLabel("相册类型").selectOption("thing");
  await dialog.getByRole("button", { name: "保存修改" }).tap();
  await expect(dialog).toBeHidden();
  await expect(edit).toBeFocused();
  await expect(page.getByRole("heading", { name: "更新后的相册" })).toBeVisible();
  await expect(page.getByText("更新后的相册说明")).toBeVisible();
  await expect(page.locator(".album-hero-info")).toContainText("事物相册");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);

  await page.getByRole("button", { name: "显示更多照片" }).scrollIntoViewIfNeeded();
  await expect(grid.getByRole("button")).toHaveCount(72);
  await grid.getByRole("button", { name: "查看第 37 张照片", exact: true }).tap();
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("照片 37 / 100");
  await expect.poll(() => requested.has("?full=36")).toBeTruthy();

  await page.goto("/albums");
  const cards = page.locator(".album-collection-wall > a");
  await expect(cards).toHaveCount(4);
  await expect(page.getByRole("link", { name: /更新后的相册/ })).toHaveCount(0);
  expectUniformCards(await cards.evaluateAll(cardRects));
  await expect(cards.first().locator("p")).toHaveCSS("-webkit-line-clamp", "2");
  await page.setViewportSize({ width: 1280, height: 850 });
  expectUniformCards(await cards.evaluateAll(cardRects));
  await page.getByRole("radio", { name: "事物相册", exact: true }).click();
  await expect(page.getByRole("link", { name: /更新后的相册/ })).toContainText("更新后的相册说明");
  await page.goto("/albums/large-album");
  await expect(grid.getByRole("button")).toHaveCount(36);
  await expect(page.locator(".album-hero-info")).toContainText("事物相册");
  await page.goto("/");
  await expect(page.getByText("我们已经一起走过")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "记录此刻" })).toBeVisible();
});

function cardRects(cards: Element[]) {
  return cards.slice(0, 4).map((card) => {
    const { x, y, width, height, right, bottom } = card.getBoundingClientRect();
    return { x, y, width, height, right, bottom };
  });
}

function expectUniformCards([first, ...rest]: ReturnType<typeof cardRects>) {
  for (const card of rest) {
    expect(Math.abs(card.width - first.width)).toBeLessThan(1);
    expect(Math.abs(card.height - first.height)).toBeLessThan(1);
  }
}

test("photo rows adapt to the viewport and measure photos from older albums", async ({ page }, info) => {
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.addInitScript(() => {
    sessionStorage.setItem("shiguang:demo-user", "测试成员");
    const photos = [[640, 400], [300, 480], [800, 200], [450, 450], [480, 640]].map(([width, height], index) => {
      const thumb = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${["#b96e54", "#64837d", "#927d6c", "#a47780", "#678096"][index]}"/></svg>`)}`;
      return { id: `shape-${index}`, src: thumb, thumbnail: thumb, note: "", date: "2026-01-01", ...(index === 1 ? {} : { width, height }) };
    });
    localStorage.setItem("shiguang:albums", JSON.stringify([{
      id: "mixed-layout", title: "混合尺寸相册", description: "", category: "event", date: "2026-01-01", coverId: null, photos,
    }]));
  });
  await page.goto("/albums/mixed-layout");
  const tiles = page.locator(".album-photo-tile");
  await expect(tiles).toHaveCount(5);
  await expect.poll(() => tiles.nth(1).evaluate((tile) => parseFloat(getComputedStyle(tile).aspectRatio))).toBe(0.625);
  await expect(tiles.nth(1).locator("img")).toHaveCSS("object-fit", "contain");
  const [landscape, portrait, panorama] = await tiles.evaluateAll(cardRects);
  expect(landscape.y).toBeCloseTo(portrait.y);
  expect(landscape.width).toBeGreaterThan(portrait.width * 2);
  expect(panorama.width).toBeGreaterThan(landscape.width);
  expect(Math.abs(panorama.width / panorama.height - 4)).toBeLessThan(0.04);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await page.screenshot({ path: info.outputPath("responsive-album-mobile.png"), fullPage: true });

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect.poll(async () => (await tiles.nth(0).boundingBox())!.width).toBeGreaterThan(landscape.width);
  expect(await tiles.evaluateAll((elements) => elements.map((el) => el.id))).toEqual(
    Array.from({ length: 5 }, (_, index) => `activity-shape-${index}`),
  );
  await page.screenshot({ path: info.outputPath("responsive-album-desktop.png"), fullPage: true });
});

test("a touch hold reorders the album while a quick swipe scrolls and a tap opens the photo", async ({ page }) => {
  await page.addInitScript(() => {
    if (localStorage.getItem("shiguang:albums")) return;
    sessionStorage.setItem("shiguang:demo-user", "测试成员");
    const photos = Array.from({ length: 10 }, (_, index) => ({
      id: `reorder-${index}`,
      src: "/images/cover.webp",
      thumbnail: "/images/cover.webp",
      note: `照片内容 ${index + 1}`,
      date: "2026-01-01",
      width: index === 2 ? 800 : 640,
      height: index === 2 ? 200 : 480,
    }));
    localStorage.setItem("shiguang:albums", JSON.stringify([{
      id: "reorder-album",
      title: "可排序相册",
      description: "",
      category: "event",
      date: "2026-01-01",
      coverId: photos[1].id,
      photos,
    }]));
  });
  await page.goto("/albums/reorder-album");
  const grid = page.getByRole("region", { name: "相册照片" });
  const first = grid.locator("#activity-reorder-0");
  const second = grid.locator("#activity-reorder-1");
  const getOrder = () => grid.getByRole("button").evaluateAll((tiles) => tiles.map((tile) => tile.id));
  const cdp = await page.context().newCDPSession(page);
  const centerOf = async (tile: typeof first) => {
    const box = (await tile.boundingBox())!;
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  await first.scrollIntoViewIfNeeded();
  const scrollStart = await page.evaluate(() => scrollY);
  await swipe(cdp, await centerOf(first), 0, -170);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(scrollStart);
  await expect(first).toHaveAccessibleName("查看第 1 张照片");
  await first.scrollIntoViewIfNeeded();

  const start = await centerOf(first);
  const target = await centerOf(second);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [start] });
  await expect(grid).toHaveClass(/is-sorting/);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [target] });
  await expect(page.locator(".album-drag-preview")).toContainText("第 2 位");
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page.getByRole("status").filter({ hasText: "已保存照片顺序" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect((await getOrder()).slice(0, 2)).toEqual(["activity-reorder-1", "activity-reorder-0"]);

  await page.reload();
  await expect(second).toHaveAccessibleName("查看第 1 张照片，封面");
  await first.tap();
  const viewer = page.getByRole("dialog");
  await expect(viewer.getByRole("heading")).toHaveText("照片 2 / 10");
  await viewer.getByRole("button", { name: "前移", exact: true }).tap();
  await expect(viewer.getByRole("heading")).toHaveText("照片 1 / 10");
  await viewer.getByRole("button", { name: "关闭照片" }).tap();
  await expect(second).toHaveAccessibleName("查看第 2 张照片，封面");
  await expect(first).toBeFocused();
  await page.keyboard.press("Space");
  await expect(grid).toHaveClass(/is-sorting/);
  await expect(page.locator(".album-drag-preview")).toContainText("第 1 位");
  await waitForKeyboardDrag(page);
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".album-drag-preview")).toContainText("第 2 位");
  await page.keyboard.press("Space");
  await expect(first).toHaveAccessibleName("查看第 2 张照片");
  await expect(first).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.locator(".album-drag-preview")).toContainText("第 2 位");
  await waitForKeyboardDrag(page);
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".album-drag-preview")).toContainText("第 3 位");
  await page.keyboard.press("Space");
  await expect(first).toHaveAccessibleName("查看第 3 张照片");
});

function waitForKeyboardDrag(page: import("../frontend/node_modules/@playwright/test/index").Page) {
  // The keyboard sensor attaches its movement listener after the initial key event.
  return page.evaluate(() => new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  }));
}

async function swipe(
  cdp: CDPSession,
  start: { x: number; y: number },
  dx: number,
  dy = 0,
) {
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [start],
  });
  for (const fraction of [0.25, 0.5, 0.75, 1]) {
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: start.x + dx * fraction, y: start.y + dy * fraction }],
    });
  }
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
}

test("album viewer follows swipes, keeps both ends, and supports buttons and keyboard", async ({
  page,
}, testInfo) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const photos = ["#a44f60", "#747f61", "#66516a"].map((color, index) => {
      const canvas = document.createElement("canvas");
      canvas.width = index === 1 ? 100 : 300;
      canvas.height = index === 1 ? 300 : 100;
      const context = canvas.getContext("2d")!;
      context.fillStyle = color;
      context.fillRect(0, 0, canvas.width, canvas.height);
      const src = canvas.toDataURL("image/png");
      return {
        id: `synthetic-${index}`,
        src,
        thumbnail: src,
        note: `照片说明 ${index + 1}`,
        date: "2026-01-01",
      };
    });
    localStorage.setItem(
      "shiguang:privacy",
      JSON.stringify({ mode: "SELECTED", albums: true }),
    );
    const album = {
      title: "合成相册",
      description: "",
      category: "event",
      date: "2026-01-01",
      coverId: null,
    };
    localStorage.setItem(
      "shiguang:albums",
      JSON.stringify([
        { ...album, id: "synthetic-album", photos },
        { ...album, id: "single-photo", photos: photos.slice(0, 1) },
      ]),
    );
  });

  await page.goto("/albums/synthetic-album");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const first = page.getByRole("button", { name: "查看第 1 张照片" });
  await first.click();
  const viewer = page.getByRole("dialog");
  const stage = viewer.locator(".album-detail-image");
  const position = viewer.getByRole("heading");
  const previous = viewer.getByRole("button", { name: "上一张照片" });
  const next = viewer.getByRole("button", { name: "下一张照片" });
  const frame = (await stage.boundingBox())!;
  const center = {
    x: frame.x + frame.width / 2,
    y: frame.y + frame.height / 2,
  };
  const cdp = await page.context().newCDPSession(page);

  await expect(position).toHaveText("照片 1 / 3");
  await expect(previous).toBeDisabled();
  await swipe(cdp, center, 100);
  await swipe(cdp, center, -24);
  await swipe(cdp, center, -60, 100);
  await expect(position).toHaveText("照片 1 / 3");

  await swipe(cdp, center, -100);
  await expect(position).toHaveText("照片 2 / 3");
  await expect(stage.getByRole("img")).toHaveJSProperty("naturalHeight", 300);
  await expect(viewer.getByText("照片说明 2")).toBeVisible();
  expect((await stage.boundingBox())?.height).toBe(frame.height);
  await viewer.screenshot({ path: testInfo.outputPath("portrait-dark.png") });
  await swipe(cdp, center, -100);
  await expect(position).toHaveText("照片 3 / 3");
  await expect(next).toBeDisabled();
  await swipe(cdp, center, -100);
  await expect(position).toHaveText("照片 3 / 3");
  await swipe(cdp, center, 100);
  await expect(position).toHaveText("照片 2 / 3");

  const target = (await previous.boundingBox())!;
  expect(target.width).toBeGreaterThanOrEqual(44);
  expect(target.height).toBeGreaterThanOrEqual(44);
  await previous.click();
  await expect(position).toHaveText("照片 1 / 3");
  await expect(previous).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(position).toHaveText("照片 2 / 3");
  await page.keyboard.press("Escape");
  await expect(viewer).toBeHidden();
  await expect(first).toBeFocused();

  await page.setViewportSize({ width: 812, height: 375 });
  await page.emulateMedia({ colorScheme: "light" });
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "查看第 2 张照片" }).click();
  await expect(previous).toBeEnabled();
  await expect(next).toBeEnabled();
  await viewer.screenshot({ path: testInfo.outputPath("landscape-light.png") });
  const bounds = (await viewer.boundingBox())!;
  expect(bounds.y).toBeGreaterThanOrEqual(0);
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(375);

  await page.goto("/albums/single-photo");
  await first.click();
  await expect(position).toHaveText("照片 1 / 1");
  await expect(previous).toHaveCount(0);
  await expect(next).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(position).toHaveText("照片 1 / 1");
});
