import test from "node:test";
import assert from "node:assert/strict";
import { generateWithCloudflare, shortenCloudflarePrompt } from "../src/lib/cloudflare-image.ts";

test("accepts 2048 characters and keeps Unicode intact", () => {
  const exact = "🌲".repeat(2048);
  assert.equal(shortenCloudflarePrompt(exact), exact);
  assert.equal(shortenCloudflarePrompt(exact + "🌲"), exact);
  assert.equal(shortenCloudflarePrompt("  Desk at sunset. "), "Desk at sunset.");
});

test("ends at a sentence or word boundary when possible", () => {
  const sentence = "A developer tracing a request across multiple services. ".repeat(35).trim();
  assert.equal(shortenCloudflarePrompt(sentence + " changing".repeat(80)), sentence);
  assert.equal(shortenCloudflarePrompt("abcde ".repeat(500)), "abcde ".repeat(341).trim());
});

test("long suggestion fits the actual image request, manual overflow still fails", async t => {
  const prompt = shortenCloudflarePrompt("Glowing distributed traces in a dark office. ".repeat(80));
  const request = t.mock.method(globalThis, "fetch", async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.prompt, prompt);
    assert.ok(Array.from(body.prompt).length <= 2048);
    return Response.json({success:true, result:{image:"fixture"}});
  });
  const account = "a".repeat(32);
  assert.equal(await generateWithCloudflare("test", prompt, account), "fixture");
  await assert.rejects(generateWithCloudflare("test", "x".repeat(2049), account), /2,048/);
  await assert.rejects(generateWithCloudflare("test", " ", account), /2,048/);
  assert.equal(request.mock.callCount(), 1);
});
