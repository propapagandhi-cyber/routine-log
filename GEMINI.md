# GEMINI.md — Antigravity（Gemini）への作業ルール — Routine（習慣きろく）

このリポジトリは **Claude Code と Antigravity が交代で作業する**。Antigravity は次のルールを守ること。
作成: 2026-12-12（Claude Code。`CLAUDE.md` と Claude Code のメモリをもとに作った）

---

## 0. いちばん大事なこと

1. **作業の前に `CLAUDE.md`（このフォルダ）を最後まで読む。** これがこのリポジトリのルールの正典。
   Personal 全体の共通ルールは `../CLAUDE.md`（要点は `../GEMINI.md`）。くいちがったら `CLAUDE.md` が正しい。
2. **次に `STATUS.md`**（今どこ・次に何を）を読む。そのあと関係する `spec/` を読む。
3. **わからないこと・ルールと違うことをしたいときは Ken にきく。**
4. **Claude Code と同時に作業しない。** 始める前に `git status` がきれいか、`main` 以外のブランチが残っていないかを見る。
5. **このアプリは公開中で、家族が毎日使っている。** `main` に push すると `.github/workflows/pages.yml` がすぐ GitHub Pages に出す。
   **push は Ken に言われたときだけ。**
6. 振る舞いの追加・変更は、**先に `spec/software.md` に Acceptance つきで書く**＝これが計画。
   終わったら `STATUS.md` を更新し、Antigravity が作業したと書く。

---

## 1. ハードルール（`CLAUDE.md` の 7つ・必ず守る）

1. **`spec/` の値をハードコードしない。** 既定値は `impl/src/config.js`、人ごとの項目は保存先の設定（`routine/config.json`）から読む。
2. **人・項目の違いは設定で吸収する。** 特定の人や項目の名前でコードを分岐させない。
3. **記録・名前・メモ・トークン・接続コードをこのリポジトリに入れない**（公開リポジトリ）。`original/` と `*.import.json` は
   `.gitignore` 済み。テストデータは作りものだけ。
4. **`piano-log`（`../Sheet-Music/練習記録アプリ/`）を壊さない。**
   - `ghstore.js` は両方のアプリで同じ内容に保つ。**正はこのリポジトリの `impl/src/ghstore.js`**。変えたら piano-log 側にも同じものを入れる。
   - データリポジトリ（`propapagandhi-cyber/Routine-data`、非公開）は piano-log と共有。**習慣きろくは `piano/` に書かない**（読むだけ）。
   - `piano/` のファイルの形を変えるときは `schema` を上げ、古い形も読めるようにする。
5. **画面の文字は日本語**、コード・コメント・ログ・コミットは英語。
6. **単位**: 日付 `YYYY-MM-DD`（端末の現地時間）、時刻 `HH:MM`（24時間）、ピアノは秒で持ち分で表示、更新日時は ISO 8601（UTC）。
7. **保存先との境界は `ghstore.js`（GitHub とのやりとり）と `sync.js`（何をどのファイルに）だけ。**
   `core.js`・`sync.js`・`ghstore.js` は DOM・localStorage を触らない。**トークンは `api.github.com` 以外に送らない。**

スタイル: `core.js` は純粋関数（日付・設定・記録は引数で受け取る）。画面は `app.js` の `h()` で作り、`innerHTML` に記録の文字列を入れない。

## 2. Git

- ブランチ **`vX.Y`** → 完了時 `git switch main` → `git merge --no-ff vX.Y -m "Merge vX.Y (要約)"` → `git tag vX.Y` → `git branch -d vX.Y`。worktree は使わない。
- 作成者は GitHub の noreply アドレス（local 設定済み。`git config` を変えない）。
- `core.autocrlf=true`。**改行コードを変えない。** コミット前に `git diff --stat`。

## 3. テスト・確認

- テスト: `node --test "impl/tests/*.test.js"`（保存先は `tests/fake-github.js` の偽の GitHub。ネットワーク不要）。
- 画面: `node impl/tests/mock-server.js --demo` → <http://localhost:8765/>（偽の GitHub つき。起動時に接続コードと設定用リンクが出る）。
- 本物の GitHub での確認（`tests/live-github.js`）は手動。トークンは Ken のもの。勝手に実行しない。
- 過去の記録の変換: `python impl/tools/convert_original.py`（`original/` は個人データ。コミットしない）。
- 実機（iPad／iPhone の Safari）での確認は Ken がする。

## 4. Claude Code のメモリにあった知識

- データの保存先は「公開リポジトリ＋非公開データリポジトリ＋接続コード」が Personal の標準（2026-12-12 Ken が決定。`../CLAUDE.md` 3章）。
  2026-11-16 に Claude Code が Google Sheets を提案したが、Ken は GitHub を選んだ。Sheets・Drive を提案しなおさない。
