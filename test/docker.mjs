// Concatenate after mixed.mjs and pipe to node inside a network-isolated test container after starting the service.
import assert from "node:assert/strict";
const post = (input, limit, mode) =>
  fetch("http://localhost:8080/convert", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input, limit, mode }),
  });
for (const input of ["かいぎしつ", "kaigishitsu"]) {
  const res = await post(input, 1);
  assert.deepEqual(await res.json(), {
    reading: "かいぎしつ",
    candidates: ["会議室"],
  });
}
assert.deepEqual((await (await post("hashi", 3)).json()).candidates, [
  "橋",
  "箸",
  "端",
]);
for (const args of [
  ["", 1],
  ["漢字", 2],
  ["a", 0],
  ["a", 11],
])
  assert.equal((await post(...args)).status, 400);
import { readFile } from "node:fs/promises";
import { createKanaBridge } from "./docs/kanabridge.mjs";
const local = async (name) => new Response(await readFile("docs/" + name));
const engine = await createKanaBridge({
  wasm: local("kanabridge.wasm"),
  dictionary: local("lexicon.bin"),
});
for (const [input, mode, reading, first, ...others] of mixed) {
  for (const limit of [1, undefined, 10]) {
    const res = await post(input, limit, mode);
    assert.equal(res.status, 200);
    const value = await res.json();
    assert.deepEqual(value, engine.convert(input, limit, mode));
    assert.equal(value.reading, reading);
    assert.equal(value.candidates[0], first);
    if (!limit)
      for (const alt of others) assert.ok(value.candidates.includes(alt));
  }
}
for (const input of fixed)
  assert.deepEqual(await (await post(input, 5, "preserve")).json(), {
    reading: input,
    candidates: [input],
  });
for (const [input, mode] of invalid)
  assert.equal((await post(input, 5, mode)).status, 400);
const endpoint = "http://localhost:8080/convert";
const json = await fetch(endpoint, {
  method: "POST",
  headers: { "Content-Type": "Application/JSON; charset=UTF-8" },
  body: JSON.stringify({ input: "kannji" }),
});
assert.equal(json.status, 200);
assert.deepEqual(await json.json(), engine.convert("kannji"));
const get = await fetch(endpoint);
assert.equal(get.status, 405);
assert.equal(get.headers.get("allow"), "POST");
console.log("Offline REST checks passed");
