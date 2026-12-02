import { test } from "vitest";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const source = readFileSync(resolve("scripts/screenshots.mjs"), "utf8");
const match = source.match(/const PAGE_HELPERS = (`[\s\S]*?`);/);
if (!match) throw new Error("Screenshot helpers were not found");
const literal = match[1];
const helpers = runInNewContext(literal);

type Rect = { left: number; top: number; width: number; height: number };
type Options = {
  rect?: Rect;
  covered?: boolean;
  missing?: boolean;
  settle?: Rect;
};
type Shot = {
  center: (selector: string) => Promise<{ x: number; y: number } | null>;
};
function page({
  rect = { left: 10, top: 100, width: 100, height: 30 },
  covered = false,
  missing = false,
  settle,
}: Options = {}) {
  let box = rect;
  let scrolls = 0;
  let frames = 0;
  const element = {
    getBoundingClientRect: () => ({
      ...box,
      right: box.left + box.width,
      bottom: box.top + box.height,
    }),
    contains: (target: unknown) => target === element,
    scrollIntoView: () => {
      scrolls++;
    },
  };
  const context = {
    window: {} as { __shot?: Shot },
    innerWidth: 390,
    innerHeight: 844,
    getComputedStyle: () => ({ display: "block", visibility: "visible" }),
    document: {
      querySelectorAll: () => (missing ? [] : [element]),
      elementFromPoint: () => (covered ? {} : element),
    },
    requestAnimationFrame: (callback: () => void) => {
      frames++;
      if (settle && frames === 2) box = settle;
      callback();
    },
  };
  runInNewContext(helpers, context);
  return {
    shot: context.window.__shot!,
    scrolls: () => scrolls,
    frames: () => frames,
  };
}

test("clicks a visible tab without disturbing its native scroll container", async () => {
  const scene = page();
  const point = await scene.shot.center("css=[role=tab]");
  assert.equal(point?.x, 60);
  assert.equal(point?.y, 115);
  assert.equal(scene.scrolls(), 0);
});

test("uses the settled geometry after a component resets native scrolling", async () => {
  const scene = page({
    rect: { left: 0, top: 1000, width: 100, height: 30 },
    settle: { left: 40, top: 400, width: 100, height: 30 },
  });
  const point = await scene.shot.center("css=[role=tab]");
  assert.equal(point?.x, 90);
  assert.equal(point?.y, 415);
  assert.equal(scene.scrolls(), 1);
  assert.equal(scene.frames(), 2);
});

test("does not dispatch a click into an overlay covering the target", async () => {
  const scene = page({ covered: true });
  assert.equal(await scene.shot.center("css=button"), null);
});

test("uses the visible portion of a partially clipped target", async () => {
  const scene = page({ rect: { left: -40, top: 100, width: 80, height: 20 } });
  const point = await scene.shot.center("css=button");
  assert.equal(point?.x, 20);
  assert.equal(point?.y, 110);
  assert.equal(scene.scrolls(), 0);
});

test("keeps missing targets retryable without scrolling another element", async () => {
  const scene = page({ missing: true });
  assert.equal(await scene.shot.center("css=button"), null);
  assert.equal(scene.scrolls(), 0);
});
