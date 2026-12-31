# KanaBridge

[Try the playground / デモを試す](https://kemintas-com.github.io/kanabridge/) · [Download / ダウンロード](https://github.com/kemintas-com/kanabridge/releases/tag/v0.3.1)

Type `hashi` without a Japanese keyboard. The reading `はし` can mean `橋` (bridge), `箸` (chopsticks) or `端` (edge). KanaBridge returns ranked spellings. Your editor decides which one to insert.

日本語IMEがなくても、`hashi`と入力すれば「はし」に対応する「橋」「箸」「端」が得られます。KanaBridgeが変換候補を返し、呼び出し側が選択と確定を管理します。

## Browser / ブラウザ

Use a browser with WebAssembly and DecompressionStream. Serve the files over HTTP and open the address printed by Python.

- **Browser ZIP** — Extract the archive and serve the `kanabridge-browser/` directory.
- **Source** — Download the source archive or clone the tag and serve `docs/` as shown below.

WebAssemblyとDecompressionStreamに対応したブラウザを使います。ファイルをHTTPで配信し、Pythonが表示するアドレスを開きます。

- **ブラウザ版ZIP** — 展開した`kanabridge-browser/`を配信します。
- **ソース版** — ソースアーカイブを展開するかタグを指定して取得し、次の例のように`docs/`を配信します。

```sh
git clone --branch v0.3.1 https://github.com/kemintas-com/kanabridge.git
cd kanabridge
python3 -m http.server --bind localhost --directory docs 8000
```

### First conversion / 最初の変換

For your app, copy `kanabridge.mjs`, `kanabridge.wasm`, `lexicon.bin` and both license files together. Serve modules as JavaScript and the dictionary as raw bytes.

アプリには`kanabridge.mjs`、`kanabridge.wasm`、`lexicon.bin`と両ライセンスをまとめてコピーします。モジュールはJavaScriptとして、辞書はバイナリのまま配信します。

```js
import { createKanaBridge } from "./kanabridge.mjs";

const kb = await createKanaBridge();
kb.convert("hashi", 3);       // { reading: "はし", candidates: ["橋", "箸", "端"] }
kb.convert("kaigishitsu", 1); // { reading: "かいぎしつ", candidates: ["会議室"] }
kb.convert("かいぎしつ", 1);   // same result
```

### Mixed labels / 混在入力

Choose how to handle Latin letters before converting a short label. Try switching modes with the same input in the playground. It starts in **Type romaji** so you can type without a Japanese keyboard.

- **Keep letters** (`preserve`) converts hiragana. Use it when your editor already produces kana or when letters are codes. Both cases and every ASCII hyphen stay intact.
- **Type romaji** (`romaji`) converts hiragana and lowercase ASCII romaji. Uppercase IDs stay intact. A hyphen immediately after a romaji vowel (`a i u e o`) lengthens the sound. Elsewhere it stays literal. Use `n'` before a vowel or `y` for ん.
- **Default API** (`strict`, or omit the mode) accepts readings only, with case-insensitive romaji as before. The two mixed modes are opt-in additions in v0.2.0.

Both mixed modes retain digits of either width, spaces, punctuation, kanji and katakana in the reading and every candidate. The mark `ー` can continue a reading. Literal-only input returns one unchanged candidate. A number favors counters, while an ordinal prefix such as `第` can change their order. Check the alternatives before committing.

短い名称を変換するときは、英字の扱いを選びます。デモでは同じ入力のまま切り替えて比較できます。日本語キーボードがなくても試せるように、デモの初期選択は「ローマ字入力」です。

- **英字を保持**（`preserve`）はひらがなだけを変換します。既存のキーボードでかなを入力するときや、小文字のコードを残すときに選びます。英字の大小と半角ハイフンをそのまま残します。
- **ローマ字入力**（`romaji`）はひらがなと半角小文字のローマ字を変換し、大文字の識別子は残します。半角ハイフンはローマ字の母音（`a i u e o`）直後だけ長音にし、それ以外では残します。母音や`y`の前の「ん」は`n'`で区切れます。
- **API既定**（`strict`または省略）は従来どおり読みだけを受け取り、ローマ字の大小を区別しません。v0.2.0で追加した混在入力は明示指定で有効になります。

混在入力では、半角・全角の数字や空白、記号、漢字、カタカナを読みと各候補に残します。「ー」は読みの続きにも使えます。固定文字だけなら原文1件を返します。数字の直後は助数詞を優先し、「第」などの接頭語で順位が変わります。確定前に別候補も確認できます。

```js
kb.convert("1kairobi-", 1, "romaji");    // { reading: "1かいろびー", candidates: ["1階ロビー"] }
kb.convert("1kairobi-", 1, "preserve"); // { reading: "1kairobi-", candidates: ["1kairobi-"] }
kb.convert("1かいろびー", 1, "preserve"); // { reading: "1かいろびー", candidates: ["1階ロビー"] }
kb.convert("lab-Aとう", 1, "preserve"); // { reading: "lab-Aとう", candidates: ["lab-A棟"] }
```

| Input / 入力 | Mode / モード | Top choices / 上位候補 |
| --- | --- | --- |
| `1かい` | preserve | 1階, 1回 |
| `だい1かい` | preserve | 第1回, 第1階 |
| `B1chuushajou` | romaji | B1駐車場 |
| `えりあ-A` | preserve | エリア-A |
| `かいぎしつ（ひがし）` | preserve | 会議室（東） |
| `２０２６ねん12がつ` | preserve | ２０２６年12月 |

### Reading rules in v0.3.1 / v0.3.1の読み方

The API signatures, mode defaults and dictionary are unchanged. This minor release changes some readings. Before a consonant or at the end, `nn` gives one ん. Before a vowel or `y`, the second n starts the next syllable. In `romaji`, only an apostrophe after n and before a lowercase vowel or y separates syllables. A closing quote stays in the label.

The engine combines a hiragana base and a matching voiced or semi-voiced mark before dictionary lookup. It counts the original UTF-8 bytes and the resulting kana. It leaves literal text, including decomposed Latin letters and katakana, untouched.

APIの引数・既定モード・辞書は従来どおりです。今回のマイナー更新では一部の読みが変わります。子音の前や末尾の`nn`は「ん」1文字です。母音や`y`の前では2つ目のnから次の音節が始まります。`romaji`でnの直後の半角引用符を区切りとして消費するのは、小文字の母音やyが続く場合だけです。閉じ引用符は残ります。

辞書検索前に、ひらがなと対応する結合濁点・半濁点を合成します。上限の判定には入力時のUTF-8バイト数と合成後のかな数を使います。分解された英字やカタカナなどの固定部分はそのまま残します。

| Input / 入力 | Reading / 読み |
| --- | --- |
| `kanji`, `kannji`, `gennkann` | かんじ、かんじ、げんかん |
| `annai`, `annnai`, `konnichiha` | あんない、あんない、こんにちは |
| `kan'i`, `shin'you`, `shinnyou` | かんい、しんよう、しんにょう |
| `xtu`, `ltu`, `xtsu`, `ltsu` | っ |
| `jya`, `jyu`, `jyo`, `jye` | じゃ、じゅ、じょ、じぇ |
| `xya`, `lyu`, `xyo`, `xwa`, `lka`, `xke` | ゃ、ゅ、ょ、ゎ、ゕ、ゖ |
| `va`, `vi`, `vu`, `ve`, `vo` | ゔぁ、ゔぃ、ゔ、ゔぇ、ゔぉ |

```js
kb.convert("'honkan' 1F", 1, "romaji"); // { reading: "'ほんかん' 1F", candidates: ["'本館' 1F"] }
kb.convert("かいき\u3099しつ", 1, "preserve"); // { reading: "かいぎしつ", candidates: ["会議室"] }
```

### Integration guide / 組み込み手順

In the playground, click a candidate, then use ↑ or ↓ to change it, Enter to commit or Esc to return to the reading. Changing Limit updates the list without undoing a commit. Keep the committed string separate from the candidate index, since a shorter list may omit the selected word.

デモでは候補をクリックした後も↑↓で移動し、Enterで確定、Escで読みに戻せます。上限を変えると候補だけが更新されます。件数を減らすと選んだ語が一覧から外れることがあるので、確定文字列は候補番号と分けて管理してください。

1. **Editor** — Keep the uncommitted input separate from the document. Respect active IME composition events. Instantiate the engine once. Catch load failures separately from incomplete syllables.
2. **Engine** — Call `kb.convert(input, limit, mode)` on edits. It is synchronous after loading. Pass a nonempty string up to 96 UTF-8 bytes, with up to 32 kana across all readings combined. Literal text counts toward the byte limit only. The integer limit is 1–10 and defaults to 5. Incomplete syllables, malformed Unicode, control characters, exceeded limits and invalid arguments raise `RangeError`. Keep the user's input editable.
3. **UI** — Show `reading` and up to `limit` distinct `candidates` as text. Preview the highlighted candidate. Insert it into the original selection only on confirmation. Escape restores the reading. The [reference UI](docs/demo.mjs) shows one edit at a time, including undo after confirmation. English glosses are annotations for examples only.

1. **入力側**で本文と未確定文字列を分け、既存IMEの変換中はキー操作を奪いません。初期化は一度だけ行い、読込失敗と入力途中を区別します。
2. **変換側**の`kb.convert(input, limit, mode)`は初期化後に同期で呼べます。入力は1文字以上、固定文字を含めてUTF-8で96バイト以内、読みは全区間の合計で32かな以内です。件数は1～10の整数で既定は5です。未完成の音節、不正なUnicode、制御文字、上限超過、無効な指定は`RangeError`になります。入力は編集可能なまま残します。
3. **表示側**で`reading`と上限以内の重複しない`candidates`をテキストとして描画します。選択中はプレビューし、確定時に選択範囲へ挿入します。Escで読みに戻します。[参考UI](docs/demo.mjs)では1回分の確定を取り消せます。英訳は例題用です。

| Input / 入力 | Reading / 読み | Candidate / 候補 |
| --- | --- | --- |
| `gakkou` | がっこう | 学校 |
| `shin'you` | しんよう | 信用 |
| `kyouhatenkigaii` | きょうはてんきがいい | 今日は天気がいい |

## Native C and C++ / ネイティブC・C++

Use a C11 compiler with 32-bit unsigned integers, Make, ar and gzip. Link `build/libkanabridge.a` and include [kanabridge.h](src/kanabridge.h). Load the trusted, decompressed dictionary once as in [native.c](examples/native.c). Serialize calls to this single instance, allow at least 512 KiB of stack and copy results before the next conversion. Use `kb_convert_mode` for mixed input. Both calls return the candidate count or −1 on error.

32ビットの符号なし整数型（unsigned int）を持つC11コンパイラー、Make、ar、gzipを使います。`build/libkanabridge.a`をリンクし、[ヘッダー](src/kanabridge.h)を読み込みます。[実装例](examples/native.c)に従い、同梱の辞書を展開して一度だけ読み込んでください。単一インスタンスへの呼び出しは直列化し、スタックは512KiB以上確保します。次の変換前に結果をコピーしてください。混在入力には`kb_convert_mode`を使います。どちらも候補数を返し、エラー時は−1を返します。

```sh
make native
build/example kaigishitsu 1
build/example "かいぎしつ" 1
build/example "1かいろびー" 5 preserve
build/example "1kairobi-" 5 romaji
```

For C++, include the same header directly. Compile the library as C and link it after your C++ source. Run this [complete example](test/link.cpp) from the repository root after `make native`.

C++からも同じヘッダーを直接インクルードできます。ライブラリはCでビルドし、C++ソースの後に指定してリンクします。`make native`の後、リポジトリのルートで[実行例](test/link.cpp)を試せます。

```sh
c++ -std=c++11 -Isrc test/link.cpp build/libkanabridge.a -o build/link-test
build/link-test
```

```c
// kb_convert("hashi", 5, 3) still uses KB_STRICT.
const char label[] = "1かいろびー";
int count = kb_convert_mode(label, sizeof label - 1, 5, KB_PRESERVE);
// For lowercase romaji, use KB_ROMAJI instead.
if (count > 0) {
    const char *reading = kb_result(0);
    const char *first = kb_result(1);
    /* Copy the desired text before clearing. */
}
kb_clear();
```

## Self-hosted REST / セルフホストREST

Use a string for `input`, an integer for `limit` and a mode name for `mode`. The service accepts JSON media types case-insensitively, including `Application/JSON; charset=UTF-8`. Other methods on `/convert` return 405 with `Allow: POST`.

`input`は文字列、`limit`は整数、`mode`はモード名で指定します。JSONのメディアタイプは大文字と小文字を区別せず、`Application/JSON; charset=UTF-8`も受け付けます。`/convert`にPOST以外でアクセスすると405と`Allow: POST`を返します。

The container uses the same JS module, WASM and dictionary. Bind locally for development. The service has no authentication or TLS. Keep it on a trusted network. POST JSON to `/convert` with `input` and optional `limit` and `mode`. Invalid requests return 400, bodies over 2048 bytes return 413 and unsupported media types return 415.

コンテナも同じJSモジュール、WASM、辞書を使います。開発時はローカルに限定してください。認証とTLSは含みません。信頼できるネットワーク内で使います。`/convert`へ必須の`input`と任意の`limit`、`mode`をJSONでPOSTします。入力不正は400、本文が2048バイト超なら413、非対応のメディア形式は415です。

```sh
docker build -t kanabridge .
# Resolve the loopback address locally / ループバックアドレスを取得
loopback=$(python3 -c 'import socket; print(socket.gethostbyname("localhost"))')
docker run --rm --read-only -p "$loopback:8080:8080" kanabridge
# In a second terminal / 別の端末で実行
curl -H 'Content-Type: application/json' -d '{"input":"1kairobi-","limit":1,"mode":"romaji"}' http://localhost:8080/convert
```

```json
{"reading":"1かいろびー","candidates":["1階ロビー"]}
```

## Scope and privacy / 対応範囲とプライバシー

The browser downloads the dictionary (7.85 MiB) and WASM once per initialization. Linear memory is about 24 MiB per instance, excluding the browser and decompressor. After loading, the open page works offline. A fresh offline launch needs a local copy. The demo never sends input. REST sends input to your host. The engine and server keep no learning history or input logs. Check proxy logging separately.

This is a compact converter for short readings. It supports common Hepburn and Japanese keyboard spellings, doubled consonants, `n'` before vowels and `-` for long vowels. Use a mixed mode for punctuation and codes. Rare words and names may be missing. Ranked phrases use a bounded beam search over word costs and adjacent part-of-speech costs. Results differ from the full Mozc IME. The caller can always keep the original reading.

ブラウザは初期化ごとに辞書（7.85MiB）とWASMを読み込みます。線形メモリは1インスタンス約24MiBで、ブラウザと展開処理は別です。読み込み済みのページはオフラインで使えます。通信なしで新規起動するにはローカルコピーが必要です。デモは入力を送信しません。RESTは自分のホストに入力を送ります。エンジンとサーバーは学習履歴や入力ログを保存しません。プロキシのログ設定は別途確認してください。

短い読み向けの変換器です。一般的なヘボン式と訓令式の入力、子音の重複、母音前の`n'`、長音の`-`に対応します。句読点やコードを含む場合は混在入力を使います。低頻度語や固有名詞には未収録語があります。単語コストと品詞の接続コストを使い、探索幅を制限して複数語の候補を求めます。Mozc本体とは順位や語彙が異なります。元の読みもそのまま使えます。

## Build and test / ビルドと試験

Node.js 22+, a C++11 compiler and the native prerequisites run the core and REST tests. Browser tests additionally use Playwright. To rebuild the shipped assets, use Python 3.12 with zlib, Clang and LLD 18.1.3. Only the initial dictionary source download requires network access during regeneration. The compiler checks [source hashes](tools/sources.sha256). Compression bytes can vary across zlib versions.

コアとRESTの試験にはNode.js（22以上）、C++11コンパイラーとネイティブ版の前提ツールが必要です。ブラウザ試験は追加でPlaywrightを使用します。同梱資産の再生成にはPython（3.12）とzlib、ClangとLLD（ともに18.1.3）を使います。辞書の再生成時は初回の原本取得に通信が必要です。[原本ハッシュ](tools/sources.sha256)を照合します。zlibの版により圧縮結果が変わる場合があります。

```sh
npm ci
npm run check
# Optional / 任意
npm install --no-save --package-lock=false playwright@1.63.0
npx playwright install chromium
node test/browser.mjs
cat test/mixed.mjs test/docker.mjs | docker run -i --rm --network none --read-only kanabridge sh -ec 'node server.mjs & sleep 2; node --input-type=module'
# Rebuild / 再生成
make dictionary
make -B wasm WASM_CC=clang-18
npm run check
```

## Licenses / ライセンス

Original code and UI are [MIT](LICENSE). The [dictionary compiler](tools/dictionary.py) filters Mozc OSS dictionary00–09 and quantizes its connection matrix from [this revision](https://github.com/google/mozc/tree/09af99ec7bc6626a9b48a04a10cdf97f35b5ac1e/src/data/dictionary_oss). The derivative dictionary retains [all upstream notices](docs/MOZC-LICENSE.txt), including Google, NAIST/IPAdic, ICOT and the Okinawa dictionary. Include these notices with redistributed copies. No Mozc engine code is bundled.

自作コードとUIは[MIT](LICENSE)です。[辞書生成処理](tools/dictionary.py)は[Mozcの固定版](https://github.com/google/mozc/tree/09af99ec7bc6626a9b48a04a10cdf97f35b5ac1e/src/data/dictionary_oss)の辞書00～09を抽出し、接続行列を量子化します。派生辞書にはGoogle、NAIST/IPAdic、ICOT、沖縄辞書を含む[原文の表示](docs/MOZC-LICENSE.txt)を保持しています。再配布時にも同梱してください。Mozc本体のコードは含みません。
