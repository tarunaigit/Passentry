import "./services.js";
import { capture } from "./services.js";
import { computeRazorpaySignature } from "../src/utils/crypto.js";
import { connectDatabase, disconnectDatabase } from "../src/config/db.js";
import { loadFixtures } from "./fixtures.js";
import { Event } from "../src/models/Event.js";
import { Order } from "../src/models/Order.js";
import { Ticket } from "../src/models/Ticket.js";
import { User } from "../src/models/User.js";
import { pathToFileURL } from "node:url";
import { demoBinary } from "../scripts/demo-binary.js";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import QRCode from "qrcode";
import sharp from "sharp";

const { chromium } = await import(
  process.env.PLAYWRIGHT_MODULE
    ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href
    : "playwright-core"
);
const { MongoMemoryReplSet } = await import("mongodb-memory-server");
const dir = await mkdtemp(path.join(os.tmpdir(), "passentry-browser-"));
const base = "http://127.0.0.1:5187";
Object.assign(process.env, {
  APP_URL: base,
  CORS_ORIGINS: base,
  UPLOAD_DIR: dir,
});
const mongo = await MongoMemoryReplSet.create({ binary: demoBinary });
let server, browser;
try {
  process.env.MONGODB_URI = mongo.getUri("ui_checks");
  await connectDatabase();
  await loadFixtures();
  const pass = await Ticket.findOne({ ticketCode: "PE-8493-LM" });
  const staff = await User.findOne({ role: "staff" });
  await Event.updateOne(
    { _id: pass.eventId },
    {
      assignedStaff: [staff._id],
      startsAt: new Date(Date.now() - 60000),
      endsAt: new Date(Date.now() + 3600000),
    },
  );
  const qr = await QRCode.toBuffer(pass.qrPayload, { width: 360, margin: 4 });
  const luma = await sharp(qr)
    .flatten({ background: "white" })
    .extend({ top: 60, bottom: 60, left: 140, right: 140, background: "white" })
    .greyscale()
    .raw()
    .toBuffer();
  const video = path.join(dir, "camera.y4m");
  await writeFile(
    video,
    Buffer.concat([
      Buffer.from("YUV4MPEG2 W640 H480 F10:1 Ip A1:1 C420\nFRAME\n"),
      luma,
      Buffer.alloc((640 * 480) / 2, 128),
    ]),
  );
  const { default: app } = await import("../src/app.js");
  await new Promise((resolve, reject) => {
    server = app.listen(5187, "127.0.0.1", resolve).on("error", reject);
  });
  browser = await chromium.launch({
    executablePath: process.env.BROWSER_PATH,
    headless: true,
    args: [
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--use-file-for-fake-video-capture=" + video,
    ],
  });
  const errors = [];
  async function login(email, password, route, width = 1280) {
    const context = await browser.newContext({
      viewport: { width, height: 850 },
      permissions: ["camera"],
    });
    const page = await context.newPage();
    page.on("pageerror", (err) => errors.push(err.message));
    page.setDefaultTimeout(12000);
    await page.goto(base + "/login");
    await page.locator("#login-email").fill(email);
    await page.locator("#login-password").fill(password);
    await page.locator("form button[type=submit]:visible").click();
    await page.waitForURL(base + route);
    return page;
  }
  const visitor = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  visitor.setDefaultTimeout(12000);
  const checkSelectDismiss = async (page, trigger, touch = false) => {
    await trigger.scrollIntoViewIfNeeded();
    const box = await trigger.boundingBox();
    const press = (x, y) =>
      touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
    for (const outside of [false, true]) {
      await press(box.x + 15, box.y + box.height / 2);
      await page.getByRole("listbox").waitFor();
      if (outside) await press(5, 5);
      else await press(box.x + 15, box.y + box.height / 2);
      await page
        .getByRole("listbox")
        .waitFor({ state: "hidden", timeout: 2500 });
      assert.equal(await trigger.getAttribute("aria-expanded"), "false");
    }
  };
  await visitor.goto(base + "/login");
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [568, 320],
    [768, 1024],
    [1280, 800],
  ]) {
    await visitor.setViewportSize({ width, height });
    for (const tab of ["Log in", "Sign up"]) {
      await visitor.getByRole("tab", { name: tab }).click();
      assert.ok(
        await visitor.locator(".guest-options button").first().isVisible(),
      );
      if (width < 900) {
        const card = await visitor.locator(".auth-split-shell").boundingBox();
        const header = await visitor.locator(".fest-header").boundingBox();
        assert.ok(
          Math.abs(card.x * 2 + card.width - width) < 2,
          "center auth horizontally at " + width,
        );
        if (card.height + 32 <= height - header.height) {
          assert.ok(
            Math.abs(card.y * 2 + card.height - height - header.height) < 2,
            "center auth vertically " +
              JSON.stringify({ width, height, card, header }),
          );
        }
      }
      assert.ok(
        await visitor.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [
              ...document.querySelectorAll(
                ".auth-fields input,.auth-fields [role=combobox],.auth-fields [type=submit]",
              ),
            ].every((el) => {
              const rect = el.getBoundingClientRect();
              return (
                rect.left >= 0 && rect.right <= innerWidth && rect.height >= 40
              );
            }),
        ),
        tab + " at " + width,
      );
    }
  }
  await checkSelectDismiss(visitor, visitor.locator("#signup-dept"));
  await visitor.goto(base + "/schedule");
  for (const width of [320, 390, 480]) {
    await visitor.setViewportSize({ width, height: 844 });
    const loginBox = await visitor
      .locator('.fest-header a[href="/login"]')
      .boundingBox();
    assert.ok(
      loginBox && loginBox.x + loginBox.width <= width,
      "Guest login must fit at " + width,
    );
  }
  await visitor.setViewportSize({ width: 390, height: 844 });
  const toggle = visitor.getByRole("button", {
    name: "My Schedule",
    exact: true,
  });
  await toggle.click();
  await visitor.locator("#login-email").fill("aarav.23cs@example.edu");
  await visitor.locator("#login-password").fill("Elysium2026");
  await visitor.locator("form button[type=submit]:visible").click();
  await visitor.waitForURL(base + "/schedule?mine=1");
  await visitor.locator(".agenda-purchase").waitFor({ state: "hidden" });
  await visitor.locator('.agenda-copy a[href^="/tickets"]').waitFor();
  assert.equal(await toggle.getAttribute("aria-pressed"), "true");
  const titles = [];
  const previous = visitor.getByRole("button", {
    name: "Previous festival day",
  });
  const nextDay = visitor.getByRole("button", { name: "Next festival day" });
  await previous.waitFor();
  while (await previous.isEnabled()) await previous.click();
  for (;;) {
    titles.push(
      ...(await visitor.locator(".agenda-info button").allTextContents()),
    );
    if (await nextDay.isDisabled()) break;
    await nextDay.click();
  }
  assert.deepEqual(titles.sort(), [
    "Proshow: Coke Studio Live",
    "RoboWars: Arena Clash",
    "UX Jam & Portfolio Critique",
  ]);
  await toggle.click();
  await visitor.locator(".agenda-search input").fill("HackVerse");
  await visitor
    .locator(".agenda-info button")
    .filter({ hasText: "HackVerse" })
    .waitFor();
  await visitor.goto(base + "/explore");
  const category = visitor.getByRole("combobox", { name: "Event category" });
  await category.waitFor();
  for (const width of [320, 390, 768, 1023]) {
    await visitor.setViewportSize({ width, height: 844 });
    assert.ok(
      Math.abs(
        (await category.boundingBox()).width -
          (await visitor.locator(".catalog-tools input").boundingBox()).width,
      ) < 1,
    );
    assert.equal(
      await visitor.locator(".catalog .category-tabs").isVisible(),
      false,
    );
  }
  await category.click();
  await visitor.getByRole("option", { name: /Tech & Hackathons/ }).click();
  await visitor.getByRole("button", { name: "Clear filters" }).click();
  await visitor.setViewportSize({ width: 1280, height: 844 });
  assert.ok(await visitor.locator(".catalog .category-tabs").isVisible());
  await visitor.close();
  console.log("PASS schedule guest redirect, confirmed tickets and reset");
  const student = await login("aarav.23cs@example.edu", "Elysium2026", "/");
  await student.locator(".showcase .sample-ticket").waitFor();
  await student.evaluate(() => document.fonts.ready);
  for (const selector of [".profile-control > button", ".invitation-bell"]) {
    const button = student.locator(selector);
    await button.click();
    assert.equal(await button.getAttribute("aria-expanded"), "true");
    await button.click();
    assert.equal(await button.getAttribute("aria-expanded"), "false");
    await button.click();
    await student.mouse.click(3, 3);
    assert.equal(await button.getAttribute("aria-expanded"), "false");
  }
  assert.equal(
    await student
      .locator('nav[aria-label="Mobile bottom navigation"] [aria-current]')
      .count(),
    0,
  );
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [768, 1024],
    [1280, 720],
    [1428, 702],
    [1516, 900],
  ]) {
    await student.setViewportSize({ width, height });
    for (const selector of [
      ".theme-switch",
      ".invitation-bell",
      ".profile-control > button",
    ]) {
      assert.ok(
        await student.locator(".fest-header " + selector).isVisible(),
        selector + " at " + width,
      );
    }
    assert.equal(
      await student.locator(".campus-lineup .segment-bar").isVisible(),
      width >= 1024,
    );
    assert.equal(
      await student.locator(".campus-lineup .category-select").isVisible(),
      width < 1024,
    );
    const layout = await student.evaluate(() => {
      const art = document
        .querySelector(".landing .showcase")
        .getBoundingClientRect();
      const nav = document
        .querySelector(".fest-header")
        .getBoundingClientRect();
      const copy = document
        .querySelector(".landing-copy")
        .getBoundingClientRect();
      const hero = document.querySelector(".landing").getBoundingClientRect();
      return {
        width: art.width,
        ratio: art.width / art.height,
        days: document.querySelector(".mini-days").offsetHeight,
        gap: Math.min(art.top, copy.top) - nav.bottom,
        below: hero.bottom - Math.max(art.bottom, copy.bottom),
        artBelow: art.top >= copy.bottom,
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    assert.ok(
      layout.width > 175 && !layout.overflow,
      "Pass collage should fit at " + width + " " + JSON.stringify(layout),
    );
    assert.ok(
      layout.days > 0 && Math.abs(layout.ratio - 979 / 835) < 0.01,
      "Use the full pass collage on every screen",
    );
    const padding = 36;
    assert.ok(
      layout.gap >= padding - 1,
      "Keep hero padding " + JSON.stringify(layout),
    );
    assert.equal(layout.artBelow, width <= 820);
    assert.ok(
      Math.abs(layout.gap - layout.below) < 2,
      "Hero should be vertically centered " + JSON.stringify(layout),
    );
  }
  await student.setViewportSize({ width: 390, height: 844 });
  const lineup = student.locator(".campus-lineup");
  const lineupSelect = lineup.getByRole("combobox", {
    name: "Campus event categories",
  });
  await lineupSelect.click();
  await student
    .getByRole("option", { name: "Tech & Hackathon", exact: true })
    .click();
  assert.equal(
    await lineup.locator(".section-intro a").getAttribute("href"),
    "/explore?category=Tech",
  );
  await lineupSelect.click();
  await student
    .getByRole("option", { name: "All Events", exact: true })
    .click();
  assert.equal(
    await lineup.locator(".section-intro a").getAttribute("href"),
    "/explore",
  );
  await student.setViewportSize({ width: 1516, height: 900 });
  await student.evaluate(() => window.scrollTo(0, 0));
  await student.emulateMedia({ reducedMotion: "no-preference" });
  const scene = student.locator(".showcase");
  const preview = scene.locator(".sample-ticket");
  assert.equal(await preview.count(), 1);
  assert.equal(await preview.getAttribute("href"), "/schedule");
  assert.match(await preview.innerText(), /DEMO TICKET/);
  assert.equal(await scene.locator(".mini-days div").count(), 3);
  assert.ok(
    await scene.evaluate(
      (el) => el.getAnimations({ subtree: true }).length > 0,
    ),
  );
  assert.equal(await scene.getByRole("button").count(), 0);
  await student.emulateMedia({ reducedMotion: "reduce" });
  await student.waitForFunction(
    () =>
      !document
        .querySelector(".showcase")
        .getAnimations({ subtree: true })
        .some((a) => a instanceof CSSAnimation),
  );
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const touchPage = await phone.newPage();
  await touchPage.goto(base);
  await touchPage.locator(".showcase .sample-ticket").waitFor();
  await touchPage.evaluate(() => document.fonts.ready);
  const samplePass = touchPage.locator(".sample-ticket");
  await touchPage.locator(".showcase-slot").scrollIntoViewIfNeeded();
  const ticketBox = await samplePass.boundingBox();
  const point = {
    x: Math.round(ticketBox.x + ticketBox.width / 2),
    y: Math.round(ticketBox.y + ticketBox.height / 2),
  };
  const touch = await phone.newCDPSession(touchPage);
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [point],
  });
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ x: point.x + 45, y: point.y }],
  });
  await touchPage.waitForFunction(
    () =>
      Math.abs(
        Number(
          document.querySelector(".showcase").style.getPropertyValue("--pan-x"),
        ),
      ) > 0.05,
  );
  await touch.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await touchPage.waitForFunction(
    () =>
      !document.querySelector(".showcase").style.getPropertyValue("--pan-x"),
  );
  assert.equal(touchPage.url(), base + "/");
  const tapTarget = await touchPage.evaluate(
    ({ x, y }) =>
      document.elementFromPoint(x, y)?.closest("a")?.getAttribute("href"),
    point,
  );
  assert.ok(
    tapTarget?.startsWith("/events/") || tapTarget === "/schedule",
    "Touch point should hit the pass link " + tapTarget,
  );
  // Keep the next tap outside Chrome's gesture suppression interval after dragging.
  await touchPage.waitForTimeout(850);
  await touchPage.emulateMedia({ reducedMotion: "reduce" });
  await touchPage.touchscreen.tap(point.x, point.y);
  await touchPage.waitForURL(
    (url) =>
      url.pathname.startsWith("/events/") || url.pathname === "/schedule",
    { timeout: 7000 },
  );
  await touchPage.goto(base);
  await touchPage.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 480, 768, 1024, 1440, 390]) {
    await touchPage.setViewportSize({ width, height: 844 });
    for (const selector of [
      ".guest-options .header-icon",
      'a[href="/login"] svg',
    ]) {
      assert.ok(
        await touchPage.locator(".fest-header " + selector).isVisible(),
        selector + " at " + width,
      );
    }
    assert.equal(
      await touchPage.locator('.fest-header a[href="/signup"]').count(),
      0,
    );
    const options = touchPage.getByRole("button", { name: "Theme and help" });
    const loginBounds = await touchPage
      .locator(".fest-header .join-pass")
      .boundingBox();
    assert.ok(
      loginBounds.x + loginBounds.width <= (await options.boundingBox()).x,
    );
    await options.click();
    assert.equal(await options.getAttribute("aria-expanded"), "true");
    await options.click();
    assert.equal(await options.getAttribute("aria-expanded"), "false");
    await options.click();
    const panel = touchPage.locator(".guest-options-panel");
    const bounds = await panel.boundingBox();
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width);
    assert.equal(
      await panel
        .getByRole("link", { name: "Help Center" })
        .getAttribute("href"),
      "/help",
    );
    await touchPage.keyboard.press("Escape");
    assert.equal(await options.getAttribute("aria-expanded"), "false");
    assert.ok(
      await touchPage.evaluate(
        () =>
          document.querySelector(".pass-brand").getBoundingClientRect().right <
          document.querySelector(".header-actions").getBoundingClientRect()
            .left,
      ),
      "Header fits at " + width,
    );
  }
  const optionsTrigger = touchPage.getByRole("button", {
    name: "Theme and help",
  });
  for (const name of ["Dark mode", "Light mode"]) {
    await optionsTrigger.tap();
    await touchPage.getByRole("button", { name, exact: true }).tap();
    assert.equal(await optionsTrigger.getAttribute("aria-expanded"), "false");
  }
  await optionsTrigger.tap();
  await touchPage.locator(".landing h1").tap();
  assert.equal(await optionsTrigger.getAttribute("aria-expanded"), "false");
  await optionsTrigger.tap();
  await touchPage.locator(".guest-options-panel a").tap();
  await touchPage.waitForURL(base + "/help");
  const loginColor = () =>
    touchPage
      .locator(".fest-header .join-pass svg")
      .evaluate((icon) => getComputedStyle(icon).color);
  await touchPage.locator("#faq-panel-refunds").waitFor({ state: "attached" });
  const defaultColor = await loginColor();
  assert.equal(defaultColor, "rgb(255, 255, 255)");
  await touchPage.goto(base + "/perks");
  await touchPage.locator(".perks-page").waitFor();
  assert.equal(await loginColor(), defaultColor);
  await optionsTrigger.tap();
  assert.equal(await optionsTrigger.getAttribute("aria-expanded"), "true");
  await optionsTrigger.tap();
  assert.equal(await optionsTrigger.getAttribute("aria-expanded"), "false");
  await touchPage.goto(base + "/signup");
  await touchPage.locator("#signup-dept").waitFor();
  await checkSelectDismiss(touchPage, touchPage.locator("#signup-dept"), true);
  console.log(
    "PASS responsive authentication, dropdown toggles and outside dismissal",
  );
  await phone.close();
  await student.goto(base + "/help");
  const refundsQuestion = student.getByRole("button", {
    name: /refund and cancellation/,
  });
  await refundsQuestion.click();
  assert.equal(await refundsQuestion.getAttribute("aria-expanded"), "true");
  assert.ok(await student.locator("#faq-panel-refunds").isVisible());
  assert.ok(!(await student.locator("#faq-panel-qr-entry").isVisible()));
  await student.goto(base + "/schedule");
  await student.locator(".agenda-card").first().waitFor();
  await student.locator(".agenda-dates button").last().click();
  await student
    .locator(".agenda-filters .category-tabs button")
    .first()
    .waitFor();
  assert.equal(
    await student
      .locator(".festival-agenda .segment-bar, .agenda-save")
      .count(),
    0,
  );
  assert.equal(await student.locator(".agenda-day").count(), 1);
  console.log(
    "PASS single-screen hero, touch artwork, reduced motion, FAQ and schedule filters",
  );
  const paid = await Event.findOne({ title: "Indie Acoustic Night" });
  // Keep the checkout fixture open even after the dated sample festival.
  await Event.updateOne(
    { _id: paid._id },
    {
      startsAt: new Date(Date.now() + 3600000),
      endsAt: new Date(Date.now() + 7200000),
    },
  );
  await student.goto(base + "/events/" + paid._id);
  await student.exposeFunction("mockCapture", async (id) => {
    const order = await Order.findOne({ razorpayOrderId: id });
    const paymentId = capture(order);
    return {
      razorpay_order_id: id,
      razorpay_payment_id: paymentId,
      razorpay_signature: computeRazorpaySignature(id, paymentId),
    };
  });
  await student.evaluate(() => {
    window.Razorpay = class {
      constructor(options) {
        this.options = options;
      }
      on() {}
      async open() {
        this.options.handler(await window.mockCapture(this.options.order_id));
      }
    };
  });
  await student
    .getByRole("button", { name: /pay .* with Razorpay/i })
    .first()
    .click();
  await student.getByText("View ticket", { exact: true }).first().waitFor();
  await student.goto(base + "/tickets");
  const ticket = await Ticket.findOne({
    eventId: paid._id,
    userId: (await User.findOne({ email: "aarav.23cs@example.edu" }))._id,
    status: "valid",
  });
  await student.getByText(ticket.ticketCode, { exact: true }).waitFor();
  await student.waitForFunction(() => !!navigator.serviceWorker.controller);
  await student.context().setOffline(true);
  await student.reload();
  await student.getByText(ticket.ticketCode, { exact: true }).waitFor();
  console.log(
    "PASS student login, discovery, detail, paid checkout and offline wallet",
  );
  const admin = await login(
    "riya.admin@example.edu",
    "Admin2026",
    "/admin",
    390,
  );
  await admin.goto(base + "/admin/events");
  await admin.locator(".manage-card .manage-sub").first().waitFor();
  const adminCategory = admin.locator(".manage-category");
  for (const width of [320, 390, 768, 1023]) {
    await admin.setViewportSize({ width, height: 810 });
    assert.ok(!(await admin.locator(".manage-cat-chips").isVisible()));
    assert.equal(
      (await adminCategory.boundingBox()).width,
      (await admin.locator(".manage-search input").boundingBox()).width,
    );
  }
  await adminCategory.click();
  await admin.getByRole("option", { name: /^Tech / }).click();
  const filteredRows = await admin.locator(".manage-sub").allTextContents();
  assert.ok(
    filteredRows.length && filteredRows.every((row) => row.startsWith("Tech ")),
  );
  await admin.setViewportSize({ width: 1280, height: 810 });
  assert.ok(!(await adminCategory.isVisible()));
  await admin
    .locator(".manage-cat-chips [aria-pressed=true]")
    .filter({ hasText: "Tech" })
    .waitFor();
  console.log("PASS responsive Manage Events category dropdown");
  for (const route of ["/admin/users", "/admin/bookings"]) {
    await admin.goto(base + route);
    for (const [width, height] of [
      [320, 568],
      [640, 320],
      [390, 810],
    ]) {
      await admin.setViewportSize({ width, height });
      const filter = route.endsWith("bookings")
        ? '[aria-label="Filter by booking status"]'
        : ".compact-tabs";
      await admin.locator(filter).waitFor();
      await admin.locator(".admin-dir-view-btn").first().click();
      const modal = admin.locator(".admin-dir-modal");
      await modal.waitFor();
      assert.ok(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth));
      await modal.locator(".admin-dir-close").click();
      await modal.waitFor({ state: "hidden" });
      assert.ok(
        await admin.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
  }
  console.log("PASS admin user and booking dialogs in portrait and landscape");
  await student.context().setOffline(false);
  const concert = await Event.create({
    ...paid.toObject(),
    _id: undefined,
    title: "Group concert",
    capacity: 10,
    bookedCount: 0,
    status: "Published",
    price: 250,
    startsAt: new Date(Date.now() + 3600000),
    endsAt: new Date(Date.now() + 7200000),
  });
  const fits = async (page) =>
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      page.url(),
    );
  await admin.goto(base + "/admin/offers");
  async function publishOffer(title, eventName, percent) {
    const card = admin.locator(".offers-card").filter({ hasText: title });
    await card.locator(".offers-picker-trigger").click();
    await card
      .locator(".offers-check-item")
      .filter({ hasText: eventName })
      .locator("input")
      .check();
    await card.locator(".offers-picker-done").click();
    await card.locator("input[type=number]").first().fill(percent);
    await fits(admin);
    await card.getByRole("button", { name: /Publish/ }).click();
    await admin
      .locator(".offers-table-card tbody")
      .getByText(eventName, { exact: true })
      .first()
      .waitFor();
  }
  await publishOffer("Group Squad Offer", "Group concert", "10");
  const typeFilter = admin.getByRole("combobox", { name: "Filter offer type" });
  await typeFilter.click();
  await admin.getByRole("option", { name: /^Group Squad/ }).click();
  assert.equal(
    (await typeFilter.boundingBox()).width,
    (await admin.locator(".offers-search-wrap input").boundingBox()).width,
  );
  await admin.setViewportSize({ width: 1280, height: 800 });
  await admin
    .locator(".offers-chip-bar [aria-pressed=true]")
    .filter({ hasText: "Group Squad" })
    .waitFor();
  await admin.setViewportSize({ width: 390, height: 810 });
  await typeFilter.click();
  await admin.getByRole("option", { name: /^All \(/ }).click();
  console.log("PASS responsive offer filters");
  await student.setViewportSize({ width: 375, height: 810 });
  await student.goto(base + "/events/" + concert._id + "?size=3#checkout");
  await fits(student);
  await student.locator("#student-lookup").fill("241EC029");
  await student.getByRole("button", { name: "Add", exact: true }).click();
  await student.locator("#student-lookup").fill("231CS112");
  await student.getByRole("button", { name: "Add", exact: true }).click();
  await student.getByRole("button", { name: /Send invitations/ }).click();
  await student.getByText("Refresh status").waitFor();
  await fits(student);
  const invited = await login(
    "aanya.23cs@example.edu",
    "Elysium2026",
    "/",
    390,
  );
  const bell = invited.locator(".invitation-bell");
  const invitation = invited.locator(".group-invite");
  await invited
    .getByRole("button", { name: "Group invitations, 1 pending" })
    .click();
  await invitation.getByText("Group concert").waitFor();
  assert.equal(invited.url(), base + "/");
  await fits(invited);
  const bounds = await invited.locator(".invitation-popover").boundingBox();
  assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= 390);
  await invitation.getByText("Decline", { exact: true }).click();
  await invited.getByText("No active group invitations.").waitFor();
  await student.getByText("Refresh status").click();
  await student.locator('[data-response="declined"]').waitFor();
  await student.getByText("Cancel invitations").click();
  await student.locator("#student-lookup").fill("241EC029");
  await student.getByRole("button", { name: "Add", exact: true }).click();
  await student.locator("#student-lookup").fill("231CS112");
  await student.getByRole("button", { name: "Add", exact: true }).click();
  await student.getByRole("button", { name: /Send invitations/ }).click();
  await student.getByText("Refresh status").waitFor();
  await invited.keyboard.press("Escape");
  await invited.goto(base + "/tickets");
  await invited
    .getByRole("button", { name: "Group invitations, 1 pending" })
    .click();
  assert.equal(await invited.locator("main .group-invite").count(), 0);
  await invitation.getByText("Accept", { exact: true }).click();
  await invitation.getByText("Awaiting organizer’s payment").waitFor();
  assert.equal(await bell.locator("span").count(), 0);
  await invitation.getByText("Withdraw Acceptance").click();
  await invitation.getByText("Pending", { exact: true }).waitFor();
  await invitation.getByText("Accept", { exact: true }).click();
  await invitation.getByText("Awaiting organizer’s payment").waitFor();
  await fits(invited);
  await student.getByText("Refresh status").click();
  const third = await login(
    "karthik.24ec@example.edu",
    "Elysium2026",
    "/",
    375,
  );
  await third.locator(".invitation-bell").click();
  await third
    .locator(".group-invite")
    .getByText("Accept", { exact: true })
    .click();
  await third.getByText("Awaiting organizer’s payment").waitFor();
  await student.getByText("Refresh status").click();
  await student.locator('[data-response="confirmed"]').nth(1).waitFor();
  await student.evaluate(() => {
    window.Razorpay = class {
      constructor(options) {
        this.options = options;
      }
      on() {}
      open() {
        window.finishPayment = async () =>
          this.options.handler(await window.mockCapture(this.options.order_id));
      }
    };
  });
  await student
    .getByRole("button", { name: /pay ₹675 with Razorpay/i })
    .first()
    .click();
  await invitation.getByText("Checkout in progress").waitFor();
  assert.equal(await invitation.getByText("Withdraw Acceptance").count(), 0);
  await student.evaluate(() => window.finishPayment());
  await student.getByText("View group receipt").click();
  await student.getByText("View payment receipt").click();
  await student
    .locator(".group-inbox")
    .getByText("₹675", { exact: true })
    .waitFor();
  await fits(student);
  const memberTicket = await Ticket.findOne({
    eventId: concert._id,
    userId: (await User.findOne({ email: "aanya.23cs@example.edu" }))._id,
    status: "valid",
  });
  await invited
    .getByText(memberTicket.ticketCode, { exact: true })
    .waitFor({ timeout: 25000 });
  assert.equal(await invitation.count(), 0);
  await invited
    .locator("#ticket-" + memberTicket._id + " svg title")
    .filter({ hasText: memberTicket.ticketCode })
    .first()
    .waitFor({ state: "attached" });
  await fits(invited);
  console.log(
    "PASS mobile offer creation, invitations, group payment, receipt and participant pass",
  );
  const workshop = await Event.create({
    ...concert.toObject(),
    _id: undefined,
    title: "Student workshop",
    price: 150,
  });
  await admin.setViewportSize({ width: 1280, height: 810 });
  await admin.reload();
  await admin
    .locator(".offers-card")
    .first()
    .getByPlaceholder("Unlimited")
    .fill("1");
  await publishOffer("Early Bird Offer", "Student workshop", "20");
  await student.goto(base + "/perks");
  const offerCard = student
    .locator(".active-offer-card")
    .filter({ hasText: "Student workshop" });
  await offerCard.waitFor();
  for (const width of [320, 768, 1024, 1440]) {
    await student.setViewportSize({ width, height: 860 });
    await fits(student);
    assert.equal(
      await student.locator(".offer-filter-bar").isVisible(),
      width >= 1024,
    );
    assert.equal(
      await student.locator(".active-offers-head .festival-select").isVisible(),
      width < 1024,
    );
    if (width === 320)
      assert.ok(
        (await student.locator(".avail-steps").boundingBox()).height < 350,
      );
  }
  await student.setViewportSize({ width: 768, height: 920 });
  const offerFilter = student.getByRole("combobox", { name: "Filter offers" });
  await offerFilter.click();
  await student.getByRole("option", { name: /Group Offers/ }).click();
  assert.equal(await offerCard.count(), 0);
  await offerFilter.click();
  await student.getByRole("option", { name: /Early Bird/ }).click();
  const offerQuote = student.waitForResponse((r) =>
    r.url().endsWith("/api/orders/quote"),
  );
  await offerCard.locator(".offer-view-btn").click();
  const quoted = await (await offerQuote).json();
  const deadlines = student.locator(".pass-deadlines time");
  await deadlines.nth(1).waitFor();
  assert.equal(
    await deadlines.first().getAttribute("datetime"),
    (workshop.registrationDeadline || workshop.endsAt).toISOString(),
  );
  assert.equal(
    await deadlines.nth(1).getAttribute("datetime"),
    quoted.pricing.discount.expiresAt,
  );
  assert.ok(
    (await deadlines.allTextContents()).every((text) => text.endsWith(" IST")),
  );
  await student
    .getByRole("button", { name: /pay ₹120 with Razorpay/i })
    .first()
    .waitFor();
  await fits(student);
  await student.evaluate(() => {
    window.Razorpay = class {
      constructor(options) {
        this.options = options;
      }
      on() {}
      async open() {
        this.options.handler(await window.mockCapture(this.options.order_id));
      }
    };
  });
  await student
    .getByRole("button", { name: /pay ₹120 with Razorpay/i })
    .first()
    .click();
  await student
    .getByRole("button", { name: /View ticket/i })
    .first()
    .waitFor();
  await student
    .locator(".offer-summary")
    .getByText("₹120", { exact: true })
    .waitFor();
  console.log(
    "PASS early bird admin form, responsive offer cards and tablet discounted checkout",
  );
  const gate = await login("gate.staff@example.edu", "Staff2026", "/scanner");
  const checked = gate.waitForResponse(
    (r) => r.url().endsWith("/api/scanner/verify"),
    { timeout: 25000 },
  );
  await gate.getByRole("button", { name: /start camera/i }).click();
  assert.equal((await (await checked).json()).result, "VALID");
  await gate.locator(".scanner-result[data-state=VALID]").waitFor();
  await gate
    .locator(".scanner-feedback[data-approved=true]")
    .waitFor({ state: "attached" });
  await gate.getByRole("button", { name: /stop camera/i }).click();
  await gate.locator(".scanner-log li").first().waitFor();
  for (const width of [1344, 1024, 768, 390, 320]) {
    await gate.setViewportSize({ width, height: 820 });
    await fits(gate);
  }
  await gate.goto(base + "/scanner/history");
  const scans = gate.locator(".history-line");
  await scans.first().waitFor();
  for (const width of [1440, 1344, 1024, 900, 768, 390, 320]) {
    await gate.setViewportSize({ width, height: 820 });
    await fits(gate);
  }
  await gate.getByRole("combobox", { name: "Time range" }).click();
  await gate.getByRole("option", { name: "Last hour" }).click();
  await gate.getByLabel("Search scans").fill(pass.ticketCode);
  await gate.getByRole("combobox", { name: "Scan result" }).click();
  await gate.getByRole("option", { name: /^Approved/ }).click();
  await gate
    .getByRole("button", { name: "Scan details for " + pass.ticketCode })
    .click();
  await gate.locator(".history-detail").waitFor();
  await gate.getByLabel("Search scans").fill("no-such-student");
  await gate.getByText("No matching scans").waitFor();
  await gate.getByRole("button", { name: "Reset filters" }).click();
  await scans.first().waitFor();
  console.log("PASS responsive scan history, filters, details and reset");
  await gate.goto(base + "/scanner/status");
  await gate.locator(".gs-gate").first().waitFor();
  assert.equal(await gate.locator(".gs-metric").count(), 4);
  await gate.getByRole("button", { name: "Gate Directory" }).click();
  const directory = gate.getByRole("dialog", { name: "Gate Directory" });
  await directory.locator("time").first().waitFor();
  const lookup = directory.getByRole("searchbox");
  await lookup.fill("no-such-gate");
  await directory.getByText("No matching assignments.").waitFor();
  await lookup.fill("");
  for (const width of [1440, 1024, 768, 390, 320]) {
    await gate.setViewportSize({ width, height: 820 });
    await fits(gate);
  }
  await gate.keyboard.press("Escape");
  await directory.waitFor({ state: "hidden" });
  const report = gate.waitForEvent("download");
  await gate.getByRole("button", { name: "Export CSV" }).click();
  assert.match((await report).suggestedFilename(), /^gate-status-.*\.csv$/);
  console.log("PASS gate status, directory and CSV export");
  await gate.goto("about:blank");
  const editor = base + "/admin/events/" + paid._id + "/edit";
  await admin.goto(editor);
  await admin
    .getByRole("button", { name: "Cancel Event", exact: true })
    .click();
  const confirm = admin.getByRole("button", { name: "Yes, cancel event" });
  assert.ok(await confirm.isDisabled());
  await admin.locator("dialog textarea").fill("Venue closed for repairs");
  await confirm.click();
  await admin.waitForURL("**/admin/events#events");
  await admin
    .locator(".manage-card-actions")
    .getByRole("link", { name: "View Details" })
    .first()
    .waitFor();
  await admin.goto(editor);
  await admin.getByText("Venue closed for repairs").waitFor();
  await admin
    .getByText(/Payment ID/)
    .first()
    .waitFor();
  assert.equal(
    await admin.locator(".event-editor form,.event-editor dialog").count(),
    0,
  );
  await student.goto(base + "/tickets");
  await student.locator(".invitation-bell").click();
  await student
    .locator(".group-invite")
    .getByText("Venue closed for repairs")
    .waitFor();
  await student
    .locator(".group-invite")
    .getByText("Order History")
    .first()
    .click();
  await student
    .locator(".order-cancellation")
    .getByText("Venue closed for repairs")
    .waitFor();
  await student
    .locator(".order-cancellation")
    .getByText(/support@passentry.com/)
    .first()
    .waitFor();
  assert.equal(await student.locator(".order-cancellation a").count(), 0);
  await student.goto(base + "/events/" + paid._id);
  await student
    .locator(".checkout-panel")
    .getByText("Venue closed for repairs")
    .waitFor();
  assert.equal(await student.locator("#checkout,.sticky-book").count(), 0);
  console.log(
    "PASS cancellation dialog, archive, notifications and paid order history",
  );
  // Move only the demo fixtures into the past and let the first visitor roll them forward.
  const oldStart = new Date(Date.now() - 3 * 86400000);
  await Event.updateMany(
    { isDemo: true, status: { $ne: "Cancelled" } },
    { startsAt: oldStart, endsAt: new Date(+oldStart + 3600000) },
  );
  process.env.DEMO_MODE = "true";
  await invited.goto(base + "/tickets?tab=past");
  const oldPass = invited.locator("#ticket-" + memberTicket._id);
  await oldPass
    .locator(".qr-pass-status")
    .filter({ hasText: "EXPIRED" })
    .waitFor();
  assert.equal((await Ticket.findById(memberTicket._id)).status, "expired");
  assert.equal(await oldPass.locator(".qr-code-btn").count(), 0);
  await fits(invited);
  await invited.goto(base + "/explore?q=Group%20concert");
  await invited.getByText("Group concert", { exact: true }).first().waitFor();
  await invited.goto(base + "/schedule");
  await invited.getByLabel("Search the schedule").fill("Group concert");
  await invited.locator(".agenda-card").getByText("Group concert").waitFor();
  await invited.goto(base + "/planner");
  await invited
    .getByRole("button", { name: /Generate Plan/i })
    .first()
    .waitFor();
  await invited.goto(base + "/events/" + concert._id);
  await invited
    .getByRole("button", { name: /pay .* with Razorpay/i })
    .first()
    .waitFor();
  const refreshedEvent = await Event.findById(concert._id);
  assert.equal(
    await invited
      .locator(".pass-deadlines time")
      .first()
      .getAttribute("datetime"),
    (
      refreshedEvent.registrationDeadline || refreshedEvent.endsAt
    ).toISOString(),
  );
  await gate.goto(base + "/scanner/status");
  await gate.locator(".gs-gate").first().waitFor();
  await admin.goto(base + "/admin");
  await admin.locator("main h1").first().waitFor();
  console.log(
    "PASS refreshed wallet, schedule, planner, booking, gate and dashboard",
  );
  assert.deepEqual(errors, []);
  console.log("PASS staff login and camera QR check-in");
} finally {
  await browser?.close();
  if (server) await new Promise((resolve) => server.close(resolve));
  await disconnectDatabase();
  await mongo.stop();
  await rm(dir, { recursive: true, force: true });
}
