# Claude 向けの作業規則

## 作業の規則
- 作業の進め方・確かめ方・Issue・コミットの規則は app-dev-workflow スキルに従う。ここにはこのリポジトリ固有のことだけを書く。
- コミットの作者・コミッタは `kotaooka <115392256+kotaooka@users.noreply.github.com>`。コミット前にこのリポジトリで次を実行する。
  ```
  git config user.name "kotaooka"
  git config user.email "115392256+kotaooka@users.noreply.github.com"
  ```

## 作業の前に
- `DEVELOPMENT.md` を読む（ファイル構成・単位・実装のメモ・公開の手順がある）。
- 画面・README の色・字体・文言・配置は kotaooka/kotaooka.github.io の `DESIGN.md` に従う。

## push する前に（CI と同じ確認。すべて通るまで push しない）
```
node tests/test.mjs
```

## 公開ファイルを更新したとき
- 公開しているファイル（ページ・JS・`vendor/`・アイコン・文言）を変えたら `sw.js` の `VERSION` を上げる。上げないと PWA で古い版が残る。
- 公開に新しいファイルを加えたら `sw.js` の `ASSETS` にも足す。
- 見た目を変えたら `docs/screenshots/` を撮り直す（手順は DEVELOPMENT.md の「ツールの使い方」）。アイコンと `og.png` は `tools/make_images.py` で作り直す（手順は DEVELOPMENT.md の「ツールの使い方」）。
