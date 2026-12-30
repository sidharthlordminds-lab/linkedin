import assert from "node:assert/strict";
import test from "node:test";
import { imageStyles, imageInstructions, isImageStyle } from "../src/lib/image-styles.ts";

test("seven distinct presets preserve the selected direction and prompt budget", () => {
  const styles = Object.keys(imageStyles);
  assert.equal(styles.length, 7);
  assert.equal(new Set(styles.map(imageInstructions)).size, 7);
  for (const style of styles) {
    assert.ok(isImageStyle(style));
    const instructions = imageInstructions(style);
    assert.ok(instructions.includes(imageStyles[style].direction));
    assert.match(instructions, /1,500 characters/);
  }
  assert.match(imageInstructions("workflow"), /arrows/);
  assert.match(imageInstructions("architecture"), /components/);
  assert.match(imageInstructions("comparison"), /left.*right/);
});
test("custom text bypasses drafting and unknown input cannot inject instructions", () => {
  for (const value of ["custom", "constructor", "__proto__", null, [], "invented"]) {
    assert.equal(isImageStyle(value), false);
  }
});
