// Pipe to node inside a network-isolated test container after starting the service.
import assert from "node:assert/strict";
const post = (input, limit) =>
  fetch("http://localhost:8080/convert", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input, limit }),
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
console.log("Offline REST checks passed");
