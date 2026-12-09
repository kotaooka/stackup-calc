# 開発者向け情報（stackup-calc）

利用者向けの説明は [README.md](../README.md) にあります。

## ファイル構成

```
src/template.html          画面（HTML・CSS）
src/engine.js              計算エンジン（画面に依存しない。Node・Web Worker からも読み込む）
src/ui.js                  画面の処理・図の描画・ドラッグ操作・逆算・ケース比較・共有URL・レポート
src/i18n.js                I18N.t('日本語の文', 値…)。英語版では window.I18N_EN の訳を返し、{0} に値を差し込む
src/i18n-en.json           英語版の辞書（日本語の文 → 英語の文）
tools/build.py             src/ をまとめて docs/index.html（日本語版）と docs/en/index.html（英語版）を作る。docs/manifest.webmanifest から docs/en/manifest.webmanifest も作る
tools/i18n_scan.py         JS の文字列を集める（英語版の訳の漏れの検査に使う）
tools/check-en.js          日本語版と英語版に同じ入力を入れて数値が一致し、英語版に日本語が残らないことを Playwright で確かめる
tools/screenshots.py       docs/screenshots/ を撮り直す
tools/make_icons.py        docs/icons/ を作る
tools/make_og.py           docs/og.png（SNS 共有用の画像）を作る
tests/cases.js             例題をエンジンで計算して tests/out.json に書き出す
tests/verify.py            結果を Python で独立に計算し直して照合する（ワーストケースの総当たり、判定、逆算の境界を含む）
tests/analytic.js          答えが数学的に分かっている例題（正規分布の裾、Irwin–Hall 分布、三角分布）と照合する
tests/i18n.py              英語版の検査（訳の漏れ・生成したファイルの食い違い・日本語の残り・使っていない訳・差し込み・head・t() の動き）
docs/index.html            ビルド結果（GitHub Pages の公開対象）
docs/en/index.html         英語版のビルド結果（https://kotaooka.github.io/stackup-calc/en/）
docs/sw.js                 オフライン用のキャッシュ処理（Service Worker）
docs/manifest.webmanifest  アプリとして追加するための設定
docs/en/manifest.webmanifest 英語版をアプリとして追加するための設定。tools/build.py が docs/manifest.webmanifest と src/i18n-en.json から作る（手で直さない）
docs/icons/                アプリアイコン
docs/screenshots/          README 用のスクリーンショット
docs/og.png                SNS 共有用の画像（英語版は docs/og-en.png）
docs/development.md        この文書
```

## 更新して公開するとき

- GitHub Pages は main ブランチの `docs/` を公開しています
- `src/` を直したら `python tools/build.py` で `docs/index.html` を作り直し、両方をコミットします
- 公開するファイル（`docs/` の中）を変えたら、`docs/sw.js` の `VERSION` を上げます（上げないと、インストール済みの PWA に古い版が残ります）。公開するファイルを増やしたら `ASSETS` にも足します
- ほかの計算ツールと違ってビルドが要るのは、計算エンジンを Web Worker でも動かすためです。画面は `docs/index.html` の中の `<script id="engine-src">` の中身から Worker を作るので、エンジンをページに埋め込んでおく必要があります

## テスト

```
python tools/build.py
python tests/i18n.py
node tests/cases.js
python tests/verify.py
node tests/analytic.js
```

push すると GitHub Actions（`.github/workflows/test.yml`）で同じ手順が自動で実行され、`docs/index.html`・`docs/en/index.html`・`docs/en/manifest.webmanifest` がビルド結果と一致しているかも確かめます。

## 英語版

- 英語版は `docs/en/index.html`（https://kotaooka.github.io/stackup-calc/en/）。`python tools/build.py` が、`src/template.html` の文を `src/i18n-en.json` で置き換えて作る。手で直さない
- 英語版の `docs/en/manifest.webmanifest` も `python tools/build.py` が作る。`docs/manifest.webmanifest` の name・short_name・description を同じ辞書で訳し、`lang` を `en`、`id`・`start_url`・`scope` を `./`、アイコンを `../icons/…` にする。英語版の `<link rel="manifest">` はこれを指す
- `src/ui.js` で画面に出す文は、すべて `T('日本語の文')` で囲む。値を入れる文は `T('{0}行目…', x)` の形にし、テンプレート文字列（`` ` ``）の中に日本語を直接書かない（`tests/i18n.py` が落ちる）
- 文を足したり変えたりしたら `src/i18n-en.json` に訳を足す。訳の無い文があると `tools/build.py` は終了コード 1 で止まる。訳の文言は qc-workbench の DESIGN.md 6 章（用語表 6.6）に合わせる。数値と単位（mm・%・ppm）の間の空白は、ビルドで改行しない空白（U+00A0）に置き換わる
- 入力の保存（`stackup-calc-v2`・`stackup-calc-cases`）と表示切替の保存キーは日本語版と共通。保存・読み込みする JSON の中身も同じ
- 例題の名前（ハウジング内幅など）と出力の名前の初期値は、開いた言語で入る
- 英語版の確認：`python tests/i18n.py` と、Playwright を入れた環境で `node tools/check-en.js`（日英で数値が一致すること、種類・分布・モード・ボタンの後で英語版に日本語が残らないことを確かめる）

## ツールの使い方

Python 3.11 以上で動かします（QC Workbench のほかのツールの `tools/build.py` が使う markdown の最新版が 3.10 以下では入らないため、そろえています）。スクリーンショットと og 画像の作り方は、QC Workbench のほかのツールと共通です（qc-workbench-new-tool スキルの `references/images.md`）。

### `tools/screenshots.py`

- README 用のスクリーンショットを撮り直す（`docs/screenshots/` に保存。英語版は `en-` を付けた名前）。例題を読み込んだ状態を、ダーク表示・1440×900・1.5 倍で撮る。`docs/index.html` を撮るので、`src/` を直したら先に `python tools/build.py` を走らせる
- スクリプトが自分で一時的な HTTP サーバーを立てて `docs/index.html` を開く（別のウィンドウで `python -m http.server` を起動しなくてよい）。Service Worker は止めて撮る
- 画面と同じ字体（BIZ UDPゴシック・IBM Plex Mono）で撮るため、Google Fonts への要求を FONT_DIR の字体で返す。字体が読めていなければ中断する

```
pip install playwright pillow && python -m playwright install chromium
npm pack @fontsource/biz-udpgothic @fontsource/ibm-plex-mono  → 展開した fontsource-biz-udpgothic-*/package と fontsource-ibm-plex-mono-*/package を 1 つのフォルダ（FONT_DIR）に置く
python tools/screenshots.py FONT_DIR
```

アイコンを作り直すときは `python tools/make_icons.py`（`docs/icons/`）。

### `tools/make_og.py`

- SNS 共有用の og 画像（`docs/og.png`、1200×630）を作り直す。`--en` を付けると英語版の `docs/og-en.png` を作る。ツール名・説明・札を変えたら両方を走らせ直す
- 字体は BIZ UDPゴシック。`BIZUDPGothic-Regular.ttf`・`BIZUDPGothic-Bold.ttf`（Google Fonts の `ofl/bizudpgothic`）を置いたフォルダを引数で渡す。Windows に BIZ UDPゴシックが入っていれば引数は要らない
- 文言と右の図はファイルの上の「ツールごとに変えるところ」で変える。下の共通部分は QC Workbench のほかのツールと同じなので、このリポジトリだけで直さない（直すときは references/images.md を先に直す）

```
pip install pillow
python tools/make_og.py [TTF のフォルダ]
python tools/make_og.py --en [TTF のフォルダ]
```
