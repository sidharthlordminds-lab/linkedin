import assert from "node:assert/strict";
import test from "node:test";
import { imageAspectRatios, isImageAspectRatio, openAIImageSize } from "../src/lib/image-aspect-ratios.ts";
import { imageInstructions } from "../src/lib/image-styles.ts";

test("all six ratios have exact dimensions and matching prompt framing", () => {
  assert.equal(Object.keys(imageAspectRatios).length, 6);
  for (const [ratio, { width, height }] of Object.entries(imageAspectRatios)) {
    assert.equal(isImageAspectRatio(ratio), true);
    const [w, h] = ratio.split(":").map(Number);
    assert.equal(width * h, height * w);
    assert.match(imageInstructions("workflow", ratio), new RegExp(`one ${ratio} image prompt`));
    assert.ok(width <= 1536 && height <= 1536);
  }
});

test("OpenAI receives a supported native size in the selected orientation", () => {
  assert.equal(openAIImageSize("1:1"), "1024x1024");
  for (const ratio of ["16:9", "3:2"]) assert.equal(openAIImageSize(ratio), "1536x1024");
  for (const ratio of ["4:5", "9:16", "2:3"]) assert.equal(openAIImageSize(ratio), "1024x1536");
});

test("invalid ratios cannot select arbitrary sizes or object properties", () => {
  for (const ratio of ["constructor", "__proto__", "100:1", "", 1, [], null, {}]) assert.equal(isImageAspectRatio(ratio), false);
});
