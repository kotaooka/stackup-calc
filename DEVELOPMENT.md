# 開発メモ

使い方と計算の検証は README.md にある。ここには開発用のツールの使い方を置く。

## ツールの使い方

### `tools/screenshots.py`

- README 用スクリーンショット（docs/images/*.png）を撮り直す
- Google Fonts が読めない環境で撮ると日本語フォントが当たらず、中国語字形などの代替フォントで写る。
- これを防ぐため、Google Fonts への要求を fontsource のローカルファイルに差し替え、
- 読み込みを確認してから撮影する（読めていなければ中断）。
- 準備（任意の作業フォルダで）:

```
npm pack @fontsource/biz-udpgothic @fontsource/ibm-plex-mono
上の2つの .tgz を展開（tar -xzf <ファイル> --one-top-level）
pip install playwright && python -m playwright install chromium
```

- 実行（先に python tools/build.py で docs/index.html を作っておく）:

```
python tools/screenshots.py <フォント展開先フォルダ>
（Chromium の場所を指定する場合は環境変数 CHROME_PATH）
```
