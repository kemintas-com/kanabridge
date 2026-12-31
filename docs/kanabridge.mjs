// Pass local Response objects in Node, or let the browser resolve files next to this module.
async function asset(name) {
  const response = await fetch(new URL(name, import.meta.url));
  if (!response.ok) throw new Error("Asset unavailable");
  return response;
}

export async function createKanaBridge({
  wasm = asset("kanabridge.wasm"),
  dictionary = asset("lexicon.bin"),
} = {}) {
  const [code, data] = await Promise.all([wasm, dictionary]);
  const {
    instance: { exports: kb },
  } = await WebAssembly.instantiate(await code.arrayBuffer());
  if (typeof kb.kb_convert_mode !== "function")
    throw new Error("WASM version mismatch");
  const memory = new Uint8Array(kb.memory.buffer);
  const buffer = memory.subarray(kb.kb_data(), kb.kb_data() + kb.kb_size());
  // Stream directly into linear memory to avoid a second decompressed copy.
  const reader = data.body
    .pipeThrough(new DecompressionStream("gzip"))
    .getReader();
  let used = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer.set(value, used);
    used += value.length;
  }
  if (used !== buffer.length || kb.kb_init() !== 0)
    throw new Error("Dictionary mismatch");
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const inputBuffer = memory.subarray(kb.kb_input(), kb.kb_input() + 96);
  function result(i) {
    const start = kb.kb_result(i);
    return decoder.decode(memory.subarray(start, memory.indexOf(0, start)));
  }
  function convert(input, limit = 5, mode = "strict") {
    if (
      typeof input !== "string" ||
      input.length > 96 ||
      // TextEncoder silently replaces unpaired surrogates.
      /[\uD800-\uDFFF]/u.test(input) ||
      !["strict", "preserve", "romaji"].includes(mode) ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 10
    )
      throw new RangeError("Invalid request");
    // The native input buffer holds 96 bytes. A short JS string can still overflow it.
    const bytes = encoder.encode(input);
    if (bytes.length > 96) throw new RangeError("Input too long");
    try {
      inputBuffer.set(bytes);
      // Keep these numbers aligned with the mode enum in kanabridge.h.
      const count = kb.kb_convert_mode(
        kb.kb_input(),
        bytes.length,
        limit,
        mode === "strict" ? 0 : mode === "preserve" ? 1 : 2,
      );
      if (count < 0) throw new RangeError("Invalid reading");
      // Decode into independent strings before the finally block clears the shared buffers.
      return {
        reading: result(0),
        candidates: Array.from({ length: count }, (_, i) => result(i + 1)),
      };
    } finally {
      inputBuffer.fill(0);
      kb.kb_clear();
    }
  }
  return { convert, memoryBytes: memory.byteLength };
}
