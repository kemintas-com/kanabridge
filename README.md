# KanaBridge

[Try the playground / デモを試す](https://kemintas-com.github.io/kanabridge/) · [Download / ダウンロード](https://github.com/kemintas-com/kanabridge/releases/tag/v0.1.0)

Type `hashi` without a Japanese keyboard. The reading `はし` can mean `橋` (bridge), `箸` (chopsticks) or `端` (edge). KanaBridge returns ranked spellings. Your editor decides which one to insert.

日本語IMEがなくても、`hashi`と入力すれば「はし」に対応する「橋」「箸」「端」が得られます。KanaBridgeが変換候補を返し、呼び出し側が選択と確定を管理します。

## Browser / ブラウザ

### English

Download the release archive or clone the tag. Serve `docs/` as static files over HTTP. Open the address printed by Python. For your own app, copy `kanabridge.mjs`, `kanabridge.wasm`, `lexicon.bin` and both license files from that folder. Keep the files together, serve modules as JavaScript and serve the dictionary as raw bytes. Use a modern browser with WebAssembly and DecompressionStream.

### 日本語

リリースのアーカイブを展開するか、タグを指定して取得します。`docs/`をHTTP配信し、Pythonが表示するアドレスを開きます。自分のアプリには同じフォルダーから`kanabridge.mjs`、`kanabridge.wasm`、`lexicon.bin`と両ライセンスをまとめてコピーします。モジュールはJavaScriptとして、辞書はバイナリのまま配信します。WebAssemblyとDecompressionStreamに対応するブラウザを使用してください。

```sh
git clone --branch v0.1.0 https://github.com/kemintas-com/kanabridge.git
cd kanabridge
python3 -m http.server --bind localhost --directory docs 8000
```

```js
import { createKanaBridge } from "./kanabridge.mjs";

const kb = await createKanaBridge();
kb.convert("hashi", 3);       // { reading: "はし", candidates: ["橋", "箸", "端"] }
kb.convert("kaigishitsu", 1); // { reading: "かいぎしつ", candidates: ["会議室"] }
kb.convert("かいぎしつ", 1);   // same result
```

### Integration guide / 組み込み手順

1. **Editor** — Keep the uncommitted input separate from the document. Respect active IME composition events. Instantiate the engine once. Catch load failures separately from incomplete syllables.
2. **Engine** — Call `kb.convert(input, limit)` on edits. It is synchronous after loading. Pass a nonempty string of hiragana or common ASCII romaji, up to 32 kana and 96 UTF-8 bytes. The integer limit is 1–10 and defaults to 5. A trailing incomplete syllable, unsupported character or bad limit raises `RangeError`. Keep the user's input editable.
3. **UI** — Show `reading` and up to `limit` distinct `candidates` as text. Preview the highlighted candidate. Insert it into the original selection only on confirmation. Escape restores the reading. The [reference UI](docs/demo.mjs) shows one edit at a time, including undo after confirmation. English glosses are annotations for examples only.

1. **入力側**で本文と未確定文字列を分け、既存IMEの変換中はキー操作を奪いません。初期化は一度だけ行い、読込失敗と入力途中を区別します。
2. **変換側**の`kb.convert(input, limit)`は初期化後に同期で呼べます。ひらがな・一般的な半角ローマ字を1文字以上、読み32文字かつUTF-8で96バイト以内で渡します。件数は1～10の整数で既定は5です。未完成の音節、非対応文字、範囲外の件数は`RangeError`になります。入力は編集可能なまま残します。
3. **表示側**で`reading`と上限以内の重複しない`candidates`をテキストとして描画します。選択中はプレビューし、確定時に選択範囲へ挿入します。Escで読みに戻します。[参考UI](docs/demo.mjs)では1回分の確定を取り消せます。英訳は例題用です。

| Input / 入力 | Reading / 読み | Candidate / 候補 |
| --- | --- | --- |
| `gakkou` | がっこう | 学校 |
| `shin'you` | しんよう | 信用 |
| `kyouhatenkigaii` | きょうはてんきがいい | 今日は天気がいい |

## Native C / ネイティブC

Use a C11 compiler with 32-bit unsigned integers, Make, ar and gzip. Link `build/libkanabridge.a` and include [kanabridge.h](src/kanabridge.h). Load the trusted, decompressed dictionary once as in [native.c](examples/native.c). Serialize calls to this single instance, allow at least 512 KiB of stack and copy results before the next conversion. Negative return values indicate errors.

32ビットの符号なし整数型（unsigned int）を持つC11コンパイラー、Make、ar、gzipを使います。`build/libkanabridge.a`をリンクし、[ヘッダー](src/kanabridge.h)を読み込みます。[実装例](examples/native.c)に従い、同梱の辞書を展開して一度だけ読み込んでください。単一インスタンスへの呼び出しは直列化し、スタックは512KiB以上確保します。次の変換前に結果をコピーしてください。負の戻り値はエラーです。

```sh
make native
build/example kaigishitsu 1
build/example "かいぎしつ" 1
```

```c
int count = kb_convert("hashi", 5, 3);  // byte length, candidate limit
if (count > 0) {
    const char *reading = kb_result(0);
    const char *first = kb_result(1);
    /* Copy the desired text before clearing. */
}
kb_clear();
```

## Self-hosted REST / セルフホストREST

The container uses the same JS module, WASM and dictionary. Bind locally for development. The service has no authentication or TLS. Keep it on a trusted network. POST JSON to `/convert` with `input` and optional `limit`. Invalid requests return 400, bodies over 2048 bytes return 413 and unsupported media types return 415.

コンテナも同じJSモジュール、WASM、辞書を使います。開発時はローカルに限定してください。認証とTLSは含みません。信頼できるネットワーク内で使います。`/convert`へ必須の`input`と任意の`limit`をJSONでPOSTします。入力不正は400、本文が2048バイト超なら413、非対応のメディア形式は415です。

```sh
docker build -t kanabridge .
# Resolve the loopback address locally / ループバックアドレスを取得
loopback=$(python3 -c 'import socket; print(socket.gethostbyname("localhost"))')
docker run --rm --read-only -p "$loopback:8080:8080" kanabridge
# In a second terminal / 別の端末で実行
curl -H 'Content-Type: application/json' -d '{"input":"かいぎしつ","limit":1}' http://localhost:8080/convert
```

```json
{"reading":"かいぎしつ","candidates":["会議室"]}
```

## Scope and privacy / 対応範囲とプライバシー

### English

The browser downloads the dictionary (7.85 MiB) and WASM once per initialization. Linear memory is about 24 MiB per instance, excluding the browser and decompressor. After loading, the open page works offline. A fresh offline launch needs a local copy. The demo never sends input. REST sends input to your host. The engine and server keep no learning history or input logs. Check proxy logging separately.

This is a compact converter for short readings. It supports common Hepburn and Japanese keyboard spellings, doubled consonants, `n'` before vowels and `-` for long vowels. Use ordinary hiragana without punctuation. Rare words and names may be missing. Ranked phrases use a bounded beam search over word costs and adjacent part-of-speech costs. Results differ from the full Mozc IME. The caller can always keep the original reading.

### 日本語

ブラウザは初期化ごとに辞書（7.85MiB）とWASMを読み込みます。線形メモリは1インスタンス約24MiBで、ブラウザと展開処理は別です。読み込み済みのページはオフラインで使えます。通信なしで新規起動するにはローカルコピーが必要です。デモは入力を送信しません。RESTは自分のホストに入力を送ります。エンジンとサーバーは学習履歴や入力ログを保存しません。プロキシのログ設定は別途確認してください。

短い読み向けの変換器です。一般的なヘボン式と訓令式の入力、子音の重複、母音前の`n'`、長音の`-`に対応します。句読点を含まないひらがなを使用してください。低頻度語や固有名詞には未収録語があります。単語コストと品詞の接続コストを使い、探索幅を制限して複数語の候補を求めます。Mozc本体とは順位や語彙が異なります。元の読みもそのまま使えます。

## Build and test / ビルドと試験

Node.js 22+ and the native prerequisites run the core and REST tests. Browser tests additionally use Playwright. To rebuild the shipped assets, use Python 3.12 with zlib, Clang and LLD 18.1.3. Only the initial dictionary source download requires network access during regeneration. The compiler checks [source hashes](tools/sources.sha256). Compression bytes can vary across zlib versions.

コアとRESTの試験にはNode.js 22以上とネイティブ版の前提ツールが必要です。ブラウザ試験は追加でPlaywrightを使用します。同梱資産の再生成にはPython 3.12とzlib、ClangとLLD 18.1.3を使います。辞書の再生成時は初回の原本取得に通信が必要です。[原本ハッシュ](tools/sources.sha256)を照合します。zlibの版により圧縮結果が変わる場合があります。

```sh
npm ci
npm run check
# Optional / 任意
npm install --no-save --package-lock=false playwright@1.63.0
npx playwright install chromium
node test/browser.mjs
docker run -i --rm --network none --read-only kanabridge sh -ec 'node server.mjs & sleep 2; node --input-type=module' < test/docker.mjs
# Rebuild / 再生成
make dictionary
make -B wasm WASM_CC=clang-18
npm run check
```

## Licenses / ライセンス

Original code and UI are [MIT](LICENSE). The [dictionary compiler](tools/dictionary.py) filters Mozc OSS dictionary00–09 and quantizes its connection matrix from [this revision](https://github.com/google/mozc/tree/09af99ec7bc6626a9b48a04a10cdf97f35b5ac1e/src/data/dictionary_oss). The derivative dictionary retains [all upstream notices](docs/MOZC-LICENSE.txt), including Google, NAIST/IPAdic, ICOT and the Okinawa dictionary. Include these notices with redistributed copies. No Mozc engine code is bundled.

自作コードとUIは[MIT](LICENSE)です。[辞書生成処理](tools/dictionary.py)は[Mozcの固定版](https://github.com/google/mozc/tree/09af99ec7bc6626a9b48a04a10cdf97f35b5ac1e/src/data/dictionary_oss)の辞書00～09を抽出し、接続行列を量子化します。派生辞書にはGoogle、NAIST/IPAdic、ICOT、沖縄辞書を含む[原文の表示](docs/MOZC-LICENSE.txt)を保持しています。再配布時にも同梱してください。Mozc本体のコードは含みません。
