# Claude 向けの作業規則

## 作業の規則
- 作業の進め方・確かめ方・Issue・コミットの規則は app-dev-workflow スキルに従う。ここにはこのリポジトリ固有のことだけを書く。
- コミットの作者・コミッタは `kotaooka <115392256+kotaooka@users.noreply.github.com>`。コミット前にこのリポジトリで次を実行する。
  ```
  git config user.name "kotaooka"
  git config user.email "115392256+kotaooka@users.noreply.github.com"
  ```

## 作業の前に
- `docs/development.md` を読む（ファイル構成・テスト・公開の手順がある）。
- 画面・README の色・字体・文言・配置は kotaooka/qc-workbench の `DESIGN.md` に従う。

## push する前に（CI と同じ確認。すべて通るまで push しない）
```
python tools/build.py && git diff --exit-code docs/index.html docs/en/index.html docs/en/manifest.webmanifest
python tests/i18n.py
node tests/cases.js
python tests/verify.py
node tests/analytic.js
```
- push の前に、qc-workbench-new-tool スキルの「push の前の確認」（`references/verify.md`）を行う（上の検査に加え、docs/sw.js の更新漏れ、README の「計算の検証」、スクリーンショットと og 画像、計算・規格の表・期待値を変えたときの規格の照合をまとめて確かめる）。
- `git diff --exit-code` は埋め込みが最新かの確認。`python tools/build.py` で差分が出たら、その結果をコミットに含める。

## 検算の原則
- 期待値は規格の表・公表資料・独立した実装（別の言語・ライブラリで計算した値）の値にする。Claude 自身が計算した値を期待値にしない。

## 公開ファイルを更新したとき
- `src/` を変えたら `python tools/build.py` で `docs/index.html` と `docs/en/index.html` を作り直す。`docs/manifest.webmanifest` を変えたときも同じく走らせて `docs/en/manifest.webmanifest` を作り直す（手で直さない）。
- 画面の文を変えたら `src/i18n-en.json` に訳を足す（`docs/en/index.html` は手で直さない）。`src/ui.js` の文は `T()` で囲む。手順は docs/development.md の「英語版」。英語版の画面を確かめるときは `node tools/check-en.js` も走らせる。
- `docs/` の中を変えたら `docs/sw.js` の `VERSION` を上げる（上げないと PWA で古い版が残る）。
- 新しいファイルを公開に加えたら `docs/sw.js` の `ASSETS` にも足す。
- 見た目を変えたら `docs/screenshots/` を `tools/screenshots.py` で、ツール名・説明・札を変えたら og 画像を `tools/make_og.py`（英語は `--en`）で作り直す（手順は docs/development.md の「ツールの使い方」と、qc-workbench-new-tool の `references/images.md`）。
