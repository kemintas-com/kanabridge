import { createKanaBridge } from "./kanabridge.mjs";

const $ = (id) => document.getElementById(id);
const messages = {
  en: {
    guide: "Integration",
    intro: "Interactive playground",
    title: "One sound, many meanings.",
    lead: "Type Japanese with Latin letters. Pick the kanji that fits what you mean.",
    input: "Romaji or hiragana",
    clear: "Clear",
    try: "Try",
    preedit: "Composing",
    limit: "Limit",
    candidates: "Candidates",
    commit: "Commit",
    cancel: "Back to reading",
    call: "Call",
    response: "Return value",
    committed: "Committed text",
    empty: "Nothing committed yet",
    privacy: "Conversion runs on your device. Your input stays here.",
    connect: "Add conversion to your editor",
    capture: "Capture input",
    captureText:
      "Keep the current composition separate from the document. Let an active system IME finish before handling keys.",
    convert: "Ask KanaBridge",
    convertText:
      "Load the module, WASM and dictionary together once. Call convert as the reading changes. No server is needed.",
    control: "Let the user decide",
    controlText:
      "Render the choices yourself. On Enter insert the selection. On Escape restore the reading. This page shows one composition at a time.",
    docs: "Read the integration guide ↗",
    notice: "Mozc dictionary notices",
    loading: "Loading · 7.9 MiB",
    ready: "Ready offline",
    failed: "Load failed · Reload",
    hashi:
      "Cross a 橋, eat with 箸, or sit at the 端 of a table. All three sound like hashi (はし). Select one, then commit.",
    help: "Choose a candidate, then commit. Use ↑ and ↓ to browse, Enter to commit and Esc to return to the reading.",
    invalid:
      "Complete the syllable or check your input. Use romaji or hiragana, up to 32 kana.",
    start: "Type a word or pick an example.",
    done: "Committed",
    choice: "Select a candidate or commit the reading.",
  },
  ja: {
    guide: "組み込み",
    intro: "変換デモ",
    title: "ひとつの読み、いくつもの意味。",
    lead: "ローマ字かひらがなで入力し、伝えたい意味に合う漢字を選んでください。",
    input: "ローマ字・ひらがな",
    clear: "クリア",
    try: "例",
    preedit: "未確定",
    limit: "上限",
    candidates: "変換候補",
    commit: "確定",
    cancel: "読みに戻す",
    call: "呼び出し",
    response: "戻り値",
    committed: "確定結果",
    empty: "まだ確定していません",
    privacy: "変換は端末内で完結します。入力内容を送信しません。",
    connect: "エディターに組み込む",
    capture: "入力を受け取る",
    captureText:
      "未確定文字列と本文を分けて管理します。既存のIMEが変換中の場合は、そのキー操作を優先します。",
    convert: "変換を呼び出す",
    convertText:
      "モジュール、WASM、辞書を一度読み込み、読みが変わるたびにconvertを呼び出します。サーバーは不要です。",
    control: "選択と確定を管理する",
    controlText:
      "候補の表示は呼び出し側が担当します。Enterで本文に挿入、Escで読みに戻します。デモは一度に一つの変換を扱います。",
    docs: "組み込みガイドを読む ↗",
    notice: "Mozc辞書のライセンス",
    loading: "読込中 · 7.9 MiB",
    ready: "オフライン対応",
    failed: "読込失敗・再読み込み",
    hashi:
      "「橋」を渡る、「箸」で食べる、机の「端」に座る。同じ「はし」でも、意味に合わせて漢字を選びます。",
    help: "候補を選んで確定します。↑↓で候補移動、Enterで確定、Escで読みに戻せます。",
    invalid:
      "ローマ字を最後まで入力するか、入力を確認してください。ひらがなで32文字までです。",
    start: "自由に入力するか、例を選んでください。",
    done: "確定済み",
    choice: "候補を選ぶか、読みのまま確定できます。",
  },
};
// Glosses explain examples only. The engine supplies every candidate.
const meanings = {
  はし: { 橋: "bridge", 箸: "chopsticks", 端: "edge" },
  かいぎしつ: { 会議室: "meeting room" },
  あめ: { 雨: "rain", 飴: "candy" },
  にほんご: { 日本語: "Japanese language" },
};
let lang = "en",
  status = "loading",
  kb,
  response,
  selected = -1,
  committed = "";
const input = $("input");
const t = (key) => messages[lang][key];

function render() {
  const result = response?.candidates[selected] ?? response?.reading ?? "";
  $("status").textContent = t(status);
  $("status").className = status;
  $("reading").textContent =
    !committed && response && result !== response.reading
      ? response.reading + " → "
      : "";
  $("preedit").textContent = committed ? "—" : result || input.value || "—";
  $("committed").textContent = committed || t("empty");
  $("committed").className = committed ? "" : "empty";
  $("committed").lang = committed ? "ja" : lang;
  $("commit").disabled = !response || !!committed;
  $("cancel").disabled = !response || (!committed && selected < 0);
  $("selected").textContent = committed ? "" : result;
  $("commit").firstElementChild.textContent = t(committed ? "done" : "commit");
  $("hint").textContent = t(
    status !== "ready"
      ? status
      : !input.value
        ? "start"
        : !response
          ? "invalid"
          : selected < 0
            ? "choice"
            : response.reading === "はし"
              ? "hashi"
              : "help",
  );
  $("call").textContent =
    kb && input.value
      ? "kb.convert(" +
        JSON.stringify(input.value) +
        ", " +
        $("limit").value +
        ")"
      : "—";
  $("response").textContent = response
    ? [
        "{",
        '  "reading": ' + JSON.stringify(response.reading) + ",",
        '  "candidates": ' + JSON.stringify(response.candidates),
        "}",
      ].join("\n")
    : kb && input.value
      ? "RangeError"
      : "—";
  $("choices").setAttribute("aria-label", t("candidates"));
  for (const button of document.querySelectorAll("#examples button"))
    button.setAttribute("aria-pressed", button.textContent === input.value);
  for (const [i, button] of [...$("choices").children].entries())
    button.setAttribute("aria-pressed", i === selected);
}

function choices() {
  $("choices").replaceChildren();
  response?.candidates.forEach((word, i) => {
    const button = document.createElement("button");
    button.lang = "ja";
    button.textContent = word;
    if (word.length > 4) button.className = "long";
    const meaning = meanings[response.reading]?.[word];
    if (lang === "en" && meaning) {
      const gloss = document.createElement("span");
      gloss.lang = "en";
      gloss.textContent = meaning;
      button.append(gloss);
    }
    button.onclick = () => {
      selected = i;
      committed = "";
      render();
    };
    $("choices").append(button);
  });
  render();
}

function update() {
  response = null;
  committed = "";
  if (kb && input.value) {
    try {
      response = kb.convert(input.value, Number($("limit").value));
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }
  selected = response ? 0 : -1;
  choices();
}

function translate() {
  document.documentElement.lang = lang;
  for (const node of document.querySelectorAll("[data-key]"))
    node.textContent = t(node.dataset.key);
  $("language").textContent = lang === "en" ? "日本語" : "English";
  $("language").lang = lang === "en" ? "ja" : "en";
  choices();
}

$("language").onclick = () => {
  lang = lang === "en" ? "ja" : "en";
  translate();
};
$("commit").onclick = () => {
  committed = response.candidates[selected] ?? response.reading;
  render();
};
$("cancel").onclick = () => {
  selected = -1;
  committed = "";
  render();
};
$("clear").onclick = () => {
  input.value = "";
  update();
  input.focus();
};
$("examples").onclick = (e) => {
  if (e.target.matches("button")) {
    input.value = e.target.textContent;
    update();
  }
};
$("limit").onchange = update;
input.oninput = (e) => {
  if (!e.isComposing) update();
};
input.oncompositionend = update;
input.onkeydown = (e) => {
  if (e.isComposing || !response) return;
  if (e.key === "Escape") $("cancel").click();
  else if (e.key === "Enter") $("commit").click();
  else if (["ArrowUp", "ArrowDown"].includes(e.key)) {
    const n = response.candidates.length;
    const delta = e.key === "ArrowUp" ? -1 : 1;
    selected = (Math.max(selected, delta < 0 ? 0 : -1) + delta + n) % n;
    committed = "";
    render();
  } else return;
  e.preventDefault();
};

translate();
try {
  kb = await createKanaBridge();
  status = "ready";
  performance.mark("kanabridge-ready");
} catch {
  status = "failed";
}
update();
