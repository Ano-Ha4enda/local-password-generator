"use strict";

// Keep the test CommonJS regardless of the workspace's default module type.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { runInNewContext } = require("node:vm");
const { webcrypto } = require("node:crypto");

const html = readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(script, "index.html must contain its application script");

function createElement() {
  return {
    append() {},
    addEventListener() {},
  };
}

const elements = new Map();
const document = {
  createElement,
  createTextNode: (text) => ({ textContent: text }),
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, createElement());
    return elements.get(id);
  },
  querySelectorAll: () => [],
};
const sandboxModule = { exports: {} };

runInNewContext(script[1], {
  TextEncoder,
  crypto: webcrypto,
  document,
  module: sandboxModule,
});

const { DEFAULT_COUNTER, DEFAULT_ITERATIONS, generate, normMaster, normSite } = sandboxModule.exports;
const master = "correct horse battery staple";
const upper = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const lower = "abcdefghijklmnopqrstuvwxyz";
const digits = "0123456789";
const symbols = "!#$%&*+-=?@_";
const withoutAmbiguous = (characters) =>
  [...characters].filter((character) => !"0Oo1lI".includes(character)).join("");

test("configurable defaults initialize their controls", () => {
  assert.equal(Number(elements.get("counter").value), DEFAULT_COUNTER);
  assert.equal(Number(elements.get("iter").value), DEFAULT_ITERATIONS);
  assert.equal(String(elements.get("defaultIterations").textContent), String(DEFAULT_ITERATIONS));
});

const vectors = [
  {
    site: "github.com",
    normalizedSite: "github.com",
    length: 16,
    counter: 1,
    classes: [upper, lower, digits, symbols],
    expected: "e51DBnycCo*AzWSV",
  },
  {
    site: "GitHub.com",
    normalizedSite: "github.com",
    length: 16,
    counter: 1,
    classes: [upper, lower, digits, symbols],
    expected: "e51DBnycCo*AzWSV",
  },
  {
    site: "github.com",
    normalizedSite: "github.com",
    length: 16,
    counter: 2,
    classes: [upper, lower, digits, symbols],
    expected: "TU2N8PNL@jBxgLo3",
  },
  {
    site: "",
    normalizedSite: "",
    length: 20,
    counter: 1,
    classes: [upper, lower, digits, symbols],
    expected: "k7O_&juvwATxVQPU4U5Z",
  },
  {
    site: "example.jp",
    normalizedSite: "example.jp",
    length: 12,
    counter: 1,
    classes: [upper, lower, digits],
    expected: "Nd84JqlI63Eq",
  },
  {
    site: "example.jp",
    normalizedSite: "example.jp",
    length: 12,
    counter: 1,
    classes: [
      withoutAmbiguous(upper),
      withoutAmbiguous(lower),
      withoutAmbiguous(digits),
      symbols,
    ],
    expected: "Z#-TF?m7bp3#",
  },
];

test("input normalization", () => {
  assert.equal(normMaster("e\u0301"), "\u00e9");
  assert.equal(normSite("　ＧｉｔＨｕｂ.com "), "github.com");
});

for (const vector of vectors) {
  test(`v1 vector for ${JSON.stringify(vector.site)} (counter ${vector.counter})`, async () => {
    const site = normSite(vector.site);
    assert.equal(site, vector.normalizedSite);

    const { password } = await generate({
      master: normMaster(master),
      site,
      length: vector.length,
      counter: vector.counter,
      iterations: 600000,
      classes: vector.classes,
    });

    assert.equal(password, vector.expected);
    assert.equal(password.length, vector.length);
    for (const characters of vector.classes) {
      assert.ok([...characters].some((character) => password.includes(character)));
    }
  });
}
