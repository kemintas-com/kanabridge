import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createKanaBridge } from "./docs/kanabridge.mjs";

const local = async (name) =>
  new Response(await readFile(new URL("./docs/" + name, import.meta.url)));
const engine = await createKanaBridge({
  wasm: local("kanabridge.wasm"),
  dictionary: local("lexicon.bin"),
});

const server = createServer(async (req, res) => {
  function send(status, data) {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(data));
  }
  if (req.url !== "/convert") return send(404, { error: "not_found" });
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return send(405, { error: "post_required" });
  }
  const type = req.headers["content-type"]?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json")
    return send(415, { error: "json_required" });
  try {
    const chunks = [];
    let length = 0;
    for await (const chunk of req) {
      length += chunk.length;
      if (length > 2048) return send(413, { error: "too_large" });
      chunks.push(chunk);
    }
    const body = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks)),
    );
    if (
      !body ||
      typeof body !== "object" ||
      Object.keys(body).some((k) => !["input", "limit", "mode"].includes(k))
    )
      throw new RangeError();
    send(200, engine.convert(body.input, body.limit, body.mode));
  } catch {
    send(400, { error: "invalid_request" });
  }
});
// Never include request content, even on malformed HTTP.
server.on("clientError", (_, socket) => socket.destroy());
server.listen(
  Number(process.env.PORT ?? 8080),
  process.env.HOST ?? "localhost",
  () => {
    console.log("Ready on port", server.address().port);
  },
);
