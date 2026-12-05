# 開発者向け情報（stackup-calc）

利用者向けの説明は [README.md](../README.md) にあります。

## ファイル構成

```
src/template.html          画面（HTML・CSS）
src/engine.js              計算エンジン（画面に依存しない。Node・Web Worker からも読み込む）
src/ui.js                  画面の処理・図の描画・ドラッグ操作・逆算・ケース比較・共有URL・レポート
tools/build.py             src/ をまとめて docs/index.html を作る
tools/screenshots.py       docs/screenshots/ を撮り直す
tools/make_icons.py        docs/icons/ を作る
tools/make_og.py           docs/og.png（SNS 共有用の画像）を作る
tests/cases.js             例題をエンジンで計算して tests/out.json に書き出す
tests/verify.py            結果を Python で独立に計算し直して照合する（ワーストケースの総当たり、判定、逆算の境界を含む）
tests/analytic.js          答えが数学的に分かっている例題（正規分布の裾、Irwin–Hall 分布、三角分布）と照合する
docs/index.html            ビルド結果（GitHub Pages の公開対象）
docs/sw.js                 オフライン用のキャッシュ処理（Service Worker）
docs/manifest.webmanifest  アプリとして追加するための設定
docs/icons/                アプリアイコン
docs/screenshots/          README 用のスクリーンショット
docs/og.png                SNS 共有用の画像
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
node tests/cases.js
python tests/verify.py
node tests/analytic.js
```

push すると GitHub Actions（`.github/workflows/test.yml`）で同じ手順が自動で実行され、`docs/index.html` がビルド結果と一致しているかも確かめます。

## ツールの使い方

Python 3.11 以上で動かします（QC Workbench のほかのツールの `tools/build.py` が使う markdown の最新版が 3.10 以下では入らないため、そろえています）。スクリーンショットと og 画像の作り方は、QC Workbench のほかのツールと共通です（qc-workbench-new-tool スキルの `references/images.md`）。

### `tools/screenshots.py`

- README 用のスクリーンショットを撮り直す（`docs/screenshots/` に保存）。例題を読み込んだ状態を、ダーク表示・1440×900・1.5 倍で撮る。`docs/index.html` を撮るので、`src/` を直したら先に `python tools/build.py` を走らせる
- スクリプトが自分で一時的な HTTP サーバーを立てて `docs/index.html` を開く（別のウィンドウで `python -m http.server` を起動しなくてよい）。Service Worker は止めて撮る
- 画面と同じ字体（BIZ UDPゴシック・IBM Plex Mono）で撮るため、Google Fonts への要求を FONT_DIR の字体で返す。字体が読めていなければ中断する

```
pip install playwright pillow && python -m playwright install chromium
npm pack @fontsource/biz-udpgothic @fontsource/ibm-plex-mono  → 展開した fontsource-biz-udpgothic-*/package と fontsource-ibm-plex-mono-*/package を 1 つのフォルダ（FONT_DIR）に置く
python tools/screenshots.py FONT_DIR
```

アイコンを作り直すときは `python tools/make_icons.py`（`docs/icons/`）。

### `tools/make_og.py`

- SNS 共有用の og 画像（`docs/og.png`、1200×630）を作り直す。ツール名・説明・札を変えたら走らせ直す
- 字体は BIZ UDPゴシック。`BIZUDPGothic-Regular.ttf`・`BIZUDPGothic-Bold.ttf`（Google Fonts の `ofl/bizudpgothic`）を置いたフォルダを引数で渡す。Windows に BIZ UDPゴシックが入っていれば引数は要らない
- 文言と右の図はファイルの上の「ツールごとに変えるところ」で変える。下の共通部分は QC Workbench のほかのツールと同じなので、このリポジトリだけで直さない（直すときは references/images.md を先に直す）

```
pip install pillow
python tools/make_og.py [TTF のフォルダ]
```
