# UPDATE_1122 Phase 2 レジュームプロンプト（QA完走＋最終報告）

## 最初に読むもの（順番に全部）
1. ~/workspace/insect-game/AGENTS.md
2. ~/workspace/insect-game/GAME_DESIGN_PLAYBOOK.md（特に第10章）
3. ~/workspace/insect-game/UPDATE_1122_SPEC.md の §5（Phase 2 の範囲）
4. ~/workspace/insect-game/UPDATE_1122_LOG.md（Phase 2 作業ログ。区切り1・区切り2・区切り3 まで完了済み）

## 状況
- 先行ジョブ（insect-update-1122-p2）は 2026-11-22 13:22 頃の VM 再起動でサイレント死した。実装自体はほぼ完了している（区切り1：移動の解像度・空腹・部位負傷・安全地帯休息・天候基盤／区切り2：狩りの段階化・獲物状態機械・5種の狩りの型・複合検知／区切り3：HUD・警戒メーター・キー操作）。残っているのは Phase 2 受け入れ QA の完走と最終報告だけ。
- **実装をやり直さない**。UPDATE_1122_LOG.md を監査し、不足があれば最小限の補完だけする。

## やること
1. 現行ビルドで Phase 2 QA スクリプト `tests/update_1122_phase2_qa.mjs` を完走させる。受け入れ項目 (a) 警戒→逃走→追跡→格闘→捕食の一連 (b) 捕食中の脆弱さ（捕食中に天敵が来る） (c) 負傷と安全地帯での回復 (d) 忍び歩きと疾走の検知差。実プレイ操作での確認を必須とし、録画・スクショを `recordings/update_1122/` に置く。
2. 既存テスト（tests/ の全本）を1本ずつ同期実行し、全緑を確認する。失敗があれば修正して再実行する。
3. 最終受け入れとして ~/workspace/game-harness/playtest.mjs をローカル配信に対して実行し、結果を記録する（console error / pageerror / 失敗リクエスト 0、playing 到達）。
4. コンソールエラー0を確認し、数値報告：狩り1件の平均所要時間（変更前後）、移動速度の段階値、フレームタイム分布（p50/p95/p99、getStreamingStats() から取得。ゲーム内 FPS 表示は証拠にしない）。
5. 結果を UPDATE_1122_LOG.md に最終報告として書き、完了したら `[agy-run]` の完了行を残す。未検証の点は正直に「未検証」と書く。

## 禁止・注意
- GitHub へ push しない（公開は Muse が行う）。
- §6（ミニ日本全土）は今回実装しない。
- テストは1本ずつ同期実行する（並行実行禁止）。
