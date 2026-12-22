import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createKanaBridge } from "../docs/kanabridge.mjs";

async function local(name) {
  return new Response(await readFile("docs/" + name));
}
const load = () =>
  createKanaBridge({
    wasm: local("kanabridge.wasm"),
    dictionary: local("lexicon.bin"),
  });
const kb = await load();

const cases = [
  ["かいぎしつ", 1, "かいぎしつ", "会議室"],
  ["kaigishitsu", 5, "かいぎしつ", "会議室"],
  ["hashi", 3, "はし", "橋", "箸", "端"],
  ["gakkou", 4, "がっこう", "学校"],
  ["konnichiha", 3, "こんにちは", "こんにちは"],
  ["kyouhatenkigaii", 5, "きょうはてんきがいい", "今日は天気がいい"],
  ["NIHONgo", 10, "にほんご", "日本語"],
  ["でんしゃ", 2, "でんしゃ", "電車"],
];
for (const [input, limit, reading, ...expected] of cases) {
  test("WASM and native " + input, () => {
    const result = kb.convert(input, limit);
    assert.equal(result.reading, reading);
    assert.deepEqual(result.candidates.slice(0, expected.length), expected);
    assert.ok(result.candidates.length <= limit);
    assert.equal(result.candidates.length, new Set(result.candidates).size);
    const native = spawnSync("build/example", [input, String(limit)], {
      encoding: "utf8",
    });
    assert.equal(native.status, 0);
    assert.deepEqual(native.stdout.trim().split("\n"), [
      reading,
      ...result.candidates,
    ]);
  });
}

test("romaji boundaries and unknown kana", () => {
  for (const [input, expected] of [
    ["shin'you", "しんよう"],
    ["konnichiha", "こんにちは"],
    ["matcha", "まっちゃ"],
    ["jiyuu", "じゆう"],
    ["ko-hi-", "こーひー"],
    ["ふ".repeat(32), "ふ".repeat(32)],
  ])
    assert.equal(kb.convert(input).reading, expected);
});

test("invalid request or damaged data", async () => {
  for (const [input, limit] of [
    ["", 1],
    ["abc", 2],
    ["漢字", 2],
    ["a".repeat(33), 1],
    ["a", 0],
    ["a", 11],
  ]) {
    assert.throws(() => kb.convert(input, limit), RangeError);
    assert.equal(spawnSync("build/example", [input, String(limit)]).status, 2);
  }
  for (const args of [[null], ["a", 1.5], ["a", true], ["a\0a"], ["は", NaN]])
    assert.throws(() => kb.convert(...args), RangeError);
  await assert.rejects(
    createKanaBridge({
      wasm: local("kanabridge.wasm"),
      dictionary: new Response("bad"),
    }),
  );
});

test("REST returns the same candidates without logging requests", async (t) => {
  const child = spawn(process.execPath, ["server.mjs"], {
    env: { PORT: "0", HOST: "localhost" },
  });
  t.after(() => child.kill());
  const [ready] = await Promise.race([
    once(child.stdout, "data"),
    once(child, "exit").then(() => {
      throw new Error("Server exited before startup");
    }),
  ]);
  const url =
    "http://localhost:" + String(ready).trim().split(" ").pop() + "/convert";
  let log = "";
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (chunk) => (log += chunk));
  const post = (body) =>
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
    });
  for (const [input, limit] of cases) {
    const res = await post(JSON.stringify({ input, limit }));
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), kb.convert(input, limit));
  }
  for (const body of [
    "{",
    "{}",
    "null",
    '{"input":"#"}',
    '{"input":"a","limit":11}',
    '{"input":"a","limit":0}',
  ])
    assert.equal((await post(body)).status, 400);
  assert.equal((await post("a".repeat(2049))).status, 413);
  assert.equal(log, "");
});
