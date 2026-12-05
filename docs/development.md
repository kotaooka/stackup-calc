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
tests/cases.js             例題をエンジンで計算して tests/out.json に書き出す
tests/verify.py            結果を Python で独立に計算し直して照合する（ワーストケースの総当たり、判定、逆算の境界を含む）
tests/analytic.js          答えが数学的に分かっている例題（正規分布の裾、Irwin–Hall 分布、三角分布）と照合する
docs/index.html            ビルド結果（GitHub Pages の公開対象）
docs/sw.js                 オフライン用のキャッシュ処理（Service Worker）
docs/manifest.webmanifest  アプリとして追加するための設定
docs/icons/                アプリアイコン
docs/screenshots/          README 用のスクリーンショット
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

### `tools/screenshots.py`

README 用のスクリーンショット（`docs/screenshots/*.png`）を撮り直します。Google Fonts が読めない環境で撮ると、日本語に中国語字形などの代替フォントが当たります。これを防ぐため、Google Fonts への要求を fontsource のローカルファイルに差し替え、読み込みを確かめてから撮影します（読めていなければ中断します）。例題を読み込んだ状態を、ダーク表示・1440×900・1.5 倍で撮ります。

```powershell
# 任意の作業フォルダで
npm pack @fontsource/biz-udpgothic @fontsource/ibm-plex-mono
Get-ChildItem *.tgz | ForEach-Object { tar -xzf $_.Name --one-top-level }
pip install playwright pillow
python -m playwright install chromium
# リポジトリのフォルダで
python tools/build.py
python tools/screenshots.py <フォント展開先フォルダ>
python tools/make_icons.py
```

Chromium の場所を指定するときは、環境変数 `CHROME_PATH` に入れます。
