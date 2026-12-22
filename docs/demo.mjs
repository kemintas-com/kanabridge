import { createKanaBridge } from "./kanabridge.mjs";

const $ = (id) => document.getElementById(id);
const messages = {
  en: {
    guide: "Integration",
    intro: "Interactive playground",
    title: "One sound, many meanings.",
    lead: "Type Japanese with Latin letters. Pick the kanji that fits what you mean.",
    mode: "How should letters work?",
    romaji: "Type romaji",
    preserve: "Keep letters",
    romajiHelp:
      "Type lowercase romaji, like gennkann for 玄関 (entrance) or gaxtukou for 学校 (school). Capitals stay as typed. Use - after a vowel for a long sound and n' before a vowel or y for ん.",
    preserveHelp:
      "Already have Japanese input? Convert only hiragana. Keep codes like lab-A exactly as typed, including hyphens. Try lab-Aとう for building A.",
    input: "Input",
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
      "Load WASM and the dictionary once. Pass romaji for lowercase typing or preserve for codes. Omit the mode for readings without labels or punctuation.",
    control: "Let the user decide",
    controlText:
      "Click a choice or use ↑ and ↓. Enter commits it and Esc restores the reading. Changing Limit updates the list and keeps committed text.",
    docs: "Read the integration guide ↗",
    notice: "Mozc dictionary notices",
    loading: "Loading · 7.9 MiB",
    ready: "Ready offline",
    failed: "Load failed · Reload",
    hashi:
      "Cross a 橋, eat with 箸, or sit at the 端 of a table. All three sound like hashi (はし). Select one, then commit.",
    help: "Choose a candidate, then commit. Use ↑ and ↓ to browse, Enter to commit and Esc to return to the reading.",
    invalid:
      "Finish the syllable or use Keep letters for codes. Limit input to 96 UTF-8 bytes and 32 kana.",
    start: "Type a word or pick an example.",
    done: "Committed",
    choice: "Select a candidate or commit the reading.",
  },
  ja: {
    guide: "組み込み",
    intro: "変換デモ",
    title: "ひとつの読み、いくつもの意味。",
    lead: "ローマ字かひらがなで入力し、伝えたい意味に合う漢字を選んでください。",
    mode: "英字の扱い",
    romaji: "ローマ字入力",
    preserve: "英字を保持",
    romajiHelp:
      "小文字を変換し、大文字は残します。gennkannで「玄関」、gaxtukouで「学校」。母音直後の「-」は長音、母音やyの前のn'は「ん」です。",
    preserveHelp:
      "ひらがなだけを変換し、英字の大小やハイフンを残します。lab-Aとうで「lab-A棟」を試せます。",
    input: "入力",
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
      "WASMと辞書を一度読み込み、小文字を変換するならromaji、英字を残すならpreserveを渡します。読みだけの場合はモードを省略できます。",
    control: "選択と確定を管理する",
    controlText:
      "クリックか↑↓で候補を選び、Enterで確定、Escで読みに戻します。候補数の上限を変えても確定結果は残ります。",
    docs: "組み込みガイドを読む ↗",
    notice: "Mozc辞書のライセンス",
    loading: "読込中 · 7.9 MiB",
    ready: "オフライン対応",
    failed: "読込失敗・再読み込み",
    hashi:
      "「橋」を渡る、「箸」で食べる、机の「端」に座る。同じ「はし」でも、意味に合わせて漢字を選びます。",
    help: "候補を選んで確定します。↑↓で候補移動、Enterで確定、Escで読みに戻せます。",
    invalid:
      "ローマ字を最後まで入力するか、コードなら英字を保持してください。UTF-8で96バイト、読みは合計32かなまでです。",
    start: "自由に入力するか、例を選んでください。",
    done: "確定済み",
    choice: "候補を選ぶか、読みのまま確定できます。",
  },
};
// Glosses explain examples only. The engine supplies every candidate.
const meanings = {
  "1かいろびー": { "1階ロビー": "first-floor lobby" },
  だい1かい: { 第1回: "first session", 第1階: "first floor" },
  "lab-Aとう": { "lab-A棟": "lab, building A" },
  はし: { 橋: "bridge", 箸: "chopsticks", 端: "edge" },
  かいぎしつ: { 会議室: "meeting room" },
  あめ: { 雨: "rain", 飴: "candy" },
  にほんご: { 日本語: "Japanese language" },
  げんかん: { 玄関: "entrance" },
  がっこう: { 学校: "school" },
  "'ほんかん' 1F": { "'本館' 1F": "main building, first floor" },
};
let lang = "en",
  status = "loading",
  kb,
  response,
  selected = -1,
  committed = "";
const input = $("input");
const mode = () => document.querySelector('input[name="mode"]:checked').value;
const examples = {
  romaji: [
    "hashi", "1kairobi-", "dai1kai", "kaigishitsu", "B1chuushajou",
    "gennkann", "gaxtukou", "'honkan' 1F",
  ],
  preserve: [
    "はし",
    "1かいろびー",
    "だい1かい",
    "lab-Aとう",
    "２０２６ねん12がつ",
    "げんかん",
    "がっこう",
    "'ほんかん' 1F",
  ],
};
const t = (key) => messages[lang][key];

function hint() {
  if (status !== "ready") return status;
  if (!input.value) return "start";
  if (!response) return "invalid";
  if (committed) return "done";
  if (selected < 0) return "choice";
  return response.reading === "はし" ? "hashi" : "help";
}

function render() {
  const result = response?.candidates[selected] ?? response?.reading ?? "";
  $("modeHelp").textContent = t(mode() + "Help");
  input.placeholder = examples[mode()][1];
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
  $("hint").textContent = t(hint());
  $("call").textContent =
    kb && input.value
      ? "kb.convert(" +
        JSON.stringify(input.value) +
        ", " +
        $("limit").value +
        ", " +
        JSON.stringify(mode()) +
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
  document.querySelectorAll("#examples button").forEach((button, i) => {
    button.textContent = examples[mode()][i];
    button.setAttribute("aria-pressed", button.textContent === input.value);
  });
  for (const [i, button] of [...$("choices").children].entries())
    button.setAttribute("aria-pressed", i === selected);
}

function choices() {
  $("choices").replaceChildren();
  const glosses = response && Object.hasOwn(meanings, response.reading)
    ? meanings[response.reading]
    : null;
  response?.candidates.forEach((word, i) => {
    const button = document.createElement("button");
    button.lang = "ja";
    button.textContent = word;
    if (word.length > 4) button.className = "long";
    const meaning = glosses && Object.hasOwn(glosses, word) && glosses[word];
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
      input.focus({ preventScroll: true });
    };
    $("choices").append(button);
  });
  render();
}

function update(keepCommit = false) {
  response = null;
  if (!keepCommit) committed = "";
  if (kb && input.value) {
    try {
      response = kb.convert(input.value, Number($("limit").value), mode());
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
    }
  }
  // A smaller list may no longer contain the committed text.
  selected = response ? 0 : -1;
  if (response && committed) selected = response.candidates.indexOf(committed);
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
$("modes").onchange = () => update();
$("limit").onchange = () => update(true);
input.oninput = (e) => {
  if (!e.isComposing) update();
};
input.oncompositionend = () => update();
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
