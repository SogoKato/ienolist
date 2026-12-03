import assert from "node:assert/strict";
import { test } from "node:test";
import { signedInLink } from "./links.ts";

const url = "https://chatgpt.com/plugins";
const newTab = { href: url, target: "_blank", rel: "noopener noreferrer" };

test("from the home screen of an iPhone or iPad, a link goes to Safari itself", () => {
  assert.deepEqual(signedInLink(url, { standalone: true, maxTouchPoints: 5 }), { href: "x-safari-https://chatgpt.com/plugins" });
});

test("in Safari, on Android, and in a Mac's web app, a link opens in a new tab as usual", () => {
  assert.deepEqual(signedInLink(url, { standalone: false, maxTouchPoints: 5 }), newTab);
  assert.deepEqual(signedInLink(url, { maxTouchPoints: 5 }), newTab);
  assert.deepEqual(signedInLink(url, { standalone: true, maxTouchPoints: 0 }), newTab);
});
