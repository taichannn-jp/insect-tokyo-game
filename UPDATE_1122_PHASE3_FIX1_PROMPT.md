# UPDATE_1122 Phase 3 FIX1 プロンプト（Phase 1 QA 回帰2件の修正＋全QA再実行＋最終報告）

## 最初に読むもの（順番に全部）
1. ~/workspace/insect-game/AGENTS.md
2. ~/workspace/insect-game/GAME_DESIGN_PLAYBOOK.md（特に第10章の進め方と完成判定チェックリスト）
3. ~/workspace/insect-game/UPDATE_1122_SPEC.md の §1〜§6（受け入れ条件の確認用）
4. ~/workspace/insect-game/UPDATE_1122_LOG.md（Phase 1〜3 の到達点と、16:26 の不具合4件修正を必ず読むこと）

## 状態（実装は Phase 3 まで完了。今回は回帰修正のみ）
- Phase 3 QA は PASSED（`recordings/update_1122/update_1122_phase3_report.json` 17:21、コンソールエラー0、全9地域・ランドマーク29件・地下11系統・森林内車両0台）。
- game-harness playtest は PASS（`recordings/update_1122/harness_playtest_p3.json` 17:24、エラー類すべて0）。
- 既存テスト Batch 1（4/4）・Batch 2（3/3）は全緑。
- **しかし Batch 3 の Phase 1 QA 再実行（18:51、Muse が直接実行）が FAILED**。Phase 1 受け入れは 14:21 には全合格していたため、Phase 3 の変更による回帰である。Phase 2 QA（`tests/update_1122_phase2_qa.mjs`）は未再実行。

## 修正する回帰2件（証拠付き）
### (a) 地下から地上への出口ポータルで出られない
- レポート：`recordings/update_1122/update_1122_phase1_report.json`（18:51）
- `acceptance.a_undergroundEntryWallExit`：enteredUnderground=true、minimapSwitchedToUnderground=true、hudShowsExitCompass=true、wallCollisionDidNotEjectToSurface=true（wallMaxY=-8）、portalSizeLimitDistinguished=true — **exitedViaPortalToSurface=false のみ失敗**。
- 録画：`recordings/update_1122/a_underground_entry_wall_exit.mp4`
- 調査の手がかり：地下への入場・壁衝突・出口コンパス・サイズ制限は正常。出口ポータルを通る瞬間の判定だけが失敗している。Phase 3 で `js/world.js`（地域ポリゴン・ミニマップ刷新）・`js/constants.js`（全9地域地下11系統統合）に触れているため、出口ポータルの地上Y解決や地域判定が疑わしい。観察された問題だけを最小修正すること。

### (c) 排水溝グレーチングからの入場が判定されない
- レポート：同上
- `acceptance.c_drainageUndergroundNetwork`：**enteredFromDrainageGrate=false**。ただし details は `x:22, y:-6.35, z:-30.04, isUnderground:true, systemId:'drainage_network', isStealthed:true, detectedBySurfaceHuman:false` — プレイヤーは排水路網の地下に到達し、隠蔽も成立している。グレーチング経由の入場フラグだけが立っていない。
- 録画：`recordings/update_1122/c_drainage_underground_network.mp4`
- 調査の手がかり：16:26 の修正でトンボ初期スポーン位置を `(22,-36)` → `(22,-46)` に移した（上野南排水グレーチング入口スロープとの重なり回避のため）。テストの歩行経路・入場判定との相互作用を疑うこと。入場フラグの判定条件と、実際の入場経路を実プレイで確認し、観察された問題だけを最小修正すること。

## 今回やること
1. 上記2件を実プレイで再現・原因特定し、最小修正する。修正は1件ずつ UPDATE_1122_LOG.md へ即記録する。
2. `tests/update_1122_phase1_qa.mjs` を再実行し、(a)〜(e) 全合格を確認する。
3. `tests/update_1122_phase2_qa.mjs` を実行し、Phase 2 受け入れ 4/4 が維持されていることを確認する。
4. `tests/update_1122_phase3_qa.mjs` を再実行し、PASSED を維持することを確認する。
5. 既存テスト（`tests/` の全本）を1本ずつ同期実行し、全緑を確認する。
6. ~/workspace/game-harness/playtest.mjs をローカル配信に対して実行し、結果を記録する（console error / pageerror / 失敗リクエスト 0、playing 到達）。
7. 数値を記録する：ワールド寸法、チャンク数、DrawCalls、フレームタイム分布（p50/p95/p99、最悪フレーム、getStreamingStats() から取得。ゲーム内 FPS 表示は証拠にしない）。
8. 最後に UPDATE_1122_LOG.md に Phase 3 最終報告（テスト結果・検証方法・変更ファイル一覧・未検証の点）を記録してから終わること。途中で止まる場合は、完了分と残りをログに残してから止まる。

## 注意
- モデルはラッパーが選ぶ（Argon は 2026-11-28 まで枯渇、Sonnet/Opus は 2026-11-23 14:53 JST まで枯渇中）。ラッパーの切り替えを自分でいじらないこと。
- GitHub へ push しない（公開は Muse が行う）。
- 推測で埋めない。分からない点はログに「未確認」と書いて残す。
