import { test } from "node:test";
import assert from "node:assert/strict";

import { isSafeTargetUrl, normalizeTarget } from "../src/lib/urls.ts";
import { parseUserAgent } from "../src/lib/ua.ts";
import { newCode, isValidCode } from "../src/lib/codes.ts";
import { sanitizeStyle, DEFAULT_QR_STYLE } from "../src/lib/qr.ts";
import { getAppUrl } from "../src/lib/app-url.ts";

/* ------------------------------ urls ------------------------------ */

test("isSafeTargetUrl allows http/https with a dotted host", () => {
  assert.equal(isSafeTargetUrl("https://example.com/menu"), true);
  assert.equal(isSafeTargetUrl("http://example.com"), true);
  assert.equal(isSafeTargetUrl("mailto:hi@example.com"), true);
  assert.equal(isSafeTargetUrl("tel:+15551234"), true);
});

test("isSafeTargetUrl rejects dangerous and malformed schemes", () => {
  for (const bad of [
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "ftp://example.com",
    "https://localhost",
    "example.com",
    "",
    "   ",
  ]) {
    assert.equal(isSafeTargetUrl(bad), false, `expected reject: ${bad}`);
  }
});

test("normalizeTarget resolves scheme-less hosts to https", () => {
  assert.equal(normalizeTarget("example.com/path"), "https://example.com/path");
  assert.equal(normalizeTarget("https://example.com/x"), "https://example.com/x");
});

test("normalizeTarget never emits executable schemes", () => {
  assert.equal(normalizeTarget("javascript:alert(1)"), null);
  assert.equal(normalizeTarget("data:text/html,x"), null);
  assert.equal(normalizeTarget(""), null);
});

/* ------------------------------- ua ------------------------------- */

test("parseUserAgent classifies common devices", () => {
  assert.equal(
    parseUserAgent(
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1",
    ).device,
    "mobile",
  );
  assert.equal(
    parseUserAgent(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36 Edg/126.0.0.0",
    ).browser,
    "Edge",
  );
  assert.equal(
    parseUserAgent(
      "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Safari/604.1",
    ).device,
    "tablet",
  );
});

test("parseUserAgent flags bots and empty UAs", () => {
  assert.equal(parseUserAgent("Googlebot/2.1 (+http://www.google.com/bot.html)").device, "bot");
  assert.equal(parseUserAgent("").device, "bot");
});

/* ------------------------------ codes ----------------------------- */

test("newCode produces URL-safe codes of the requested length", () => {
  const c = newCode(7);
  assert.equal(c.length, 7);
  assert.equal(isValidCode(c), true);
});

test("isValidCode rejects ambiguous or out-of-range codes", () => {
  for (const character of "abcdefghijkmnpqrstuvwxyz23456789") {
    assert.equal(isValidCode(character.repeat(7)), true, character);
  }
  assert.equal(isValidCode("abc234"), true);
  assert.equal(isValidCode("has space"), false);
  assert.equal(isValidCode("ab"), false);
  // Ambiguous characters (0, 1, l, o) are excluded from the alphabet.
  assert.equal(isValidCode("abc120"), false);
});


test("generated codes always pass validation, including boundary lengths", () => {
  assert.equal(isValidCode("iiii2222"), true);
  for (const length of [4, 7, 32]) {
    for (let i = 0; i < 500; i++) {
      const code = newCode(length);
      assert.equal(code.length, length);
      assert.equal(isValidCode(code), true, code);
    }
  }
  for (const bad of ["abc2\n", "abc2\r", "ABC2", "a".repeat(33), "abcl", "abco"]) {
    assert.equal(isValidCode(bad), false, bad);
  }
});

test("newCode refuses lengths that its validator cannot accept", () => {
  for (const length of [0, 3, 33, 4.5, NaN, Infinity]) {
    assert.throws(() => newCode(length), RangeError);
  }
});

/* -------------------------------- qr ------------------------------ */

test("sanitizeStyle clamps size/margin and validates colors + ECC", () => {
  const s = sanitizeStyle({
    fgColor: "not-a-color",
    bgColor: "#ABCDEF",
    size: 99999,
    margin: 99,
    ecc: "Z" as never,
  });
  assert.equal(s.fgColor, DEFAULT_QR_STYLE.fgColor);
  assert.equal(s.bgColor, "#ABCDEF");
  assert.equal(s.size, 2048);
  assert.equal(s.margin, 10);
  assert.equal(s.ecc, DEFAULT_QR_STYLE.ecc);
});

test("sanitizeStyle uses finite integer dimensions for malformed preview data", () => {
  for (const value of [NaN, Infinity, -Infinity, "oops", {}, null, true, ""]) {
    const s = sanitizeStyle({ size: value, margin: value } as never);
    assert.equal(s.size, DEFAULT_QR_STYLE.size);
    assert.equal(s.margin, DEFAULT_QR_STYLE.margin);
  }
  const fractional = sanitizeStyle({ size: 512.9, margin: 2.9 });
  assert.equal(fractional.size, 512);
  assert.equal(fractional.margin, 2);
  assert.equal(sanitizeStyle({ margin: 0 }).margin, 0);
  assert.equal(sanitizeStyle({ size: 0 }).size, 128);
  assert.equal(sanitizeStyle({ fgColor: ["#123456"] } as never).fgColor, DEFAULT_QR_STYLE.fgColor);
});

/* ----------------------------- app-url ---------------------------- */

test("getAppUrl prefers APP_URL and trims a trailing slash", () => {
  const prev = process.env.APP_URL;
  process.env.APP_URL = "https://qr.example.com/";
  assert.equal(getAppUrl(), "https://qr.example.com");
  if (prev === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = prev;
});
