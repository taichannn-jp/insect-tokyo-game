# FIX_1121 作業ログ

開始時刻: 2026-11-21 23:36 JST
対象仕様: [FIX_1121_SPEC.md](FIX_1121_SPEC.md)

## 作業履歴
- [23:36] AGENTS.md, GAME_DESIGN_PLAYBOOK.md, FIX_1121_SPEC.md を読了。対象コード調査を開始。
- [23:42] `index.html`: 選択画面・ミニマップ見出し＆ガイド文言を「東京17地区＋ミニ日本」へ現行化、ミニマップ canvas を `540×504`（3300:3085 高解像度）へ拡大。
- [23:42] `style.css`: `.hud-bottom-bar` を縦積みコンパクトレイアウトへ修正、`#hud-event-log` の横書き・全幅・赤系警告バナー（`.danger-highlight` / `.has-danger`）を実装、`.hud-top-right` と `#minimap-canvas` 拡大＆コンボパネル位置調整。
- [23:42] `js/constants.js`: `WORLD_BOUNDS`（3300×3085）を正本として export。
- [23:42] `js/main.js`: `showEventBanner` の警告バナー連動、`_renderMinimap` の 3300×3085 全域投影・高解像度化・2D衝突回避ラベル間引き・方向付き大型プレイヤーマーカー実装、Stage 7 建物破壊イベントログ連動。
- [23:50] `js/world.js`: 全一般ビル・全ランドマーク（東京スカイツリー HP900 / 東京タワー / 東京都庁 / レインボーブリッジ / お台場球体ビル・大観覧車 / SHIBUYA109 / 渋谷駅ビル / 東京駅 / 雷門・五重塔 / 六本木ヒルズ / 豊洲市場・クレーン / サンシャイン60 / 多摩川大橋 / 墨田住宅群 / 西新宿ビル群 / 丸の内ツイン / 街路オブジェクト / PLATEAU InstancedMeshビル）を破壊レジストリへ登録。チャンク空間分割バケット（`destructibleBuckets` / `climbableBuckets`）を導入し毎フレーム全件走査を廃止。崩壊時の遠景プロキシ＆中距離LOD同時非表示化と滑らかな倒壊アニメーションを追加。
- [23:50] `js/insects.js`: Stage 7 建物破壊を `dt` 比例から衝突インパクト主体（カブトムシ突進 130 / カマキリ斬撃 150 / トンボダイブ 120 / アリダッシュ 110 / クモ衝撃 120 / パウンス 140 / 高速体当たり 75）へ刷新。Stage 7 攻撃中の壁面登攀吸着を回避し、GP報酬・イベントログ表示を連動。
- [23:52] `tests/fix_1121_qa.mjs`: 要件 A・B・C の実プレイ操作QAスクリプト（一般街区ビル崩壊録画、東京スカイツリー崩壊録画、通常／警告バナー計測＆スクショ、ミニマップ拡大スクショ、Stage 7 未満非破壊確認、DrawCalls/FPS 計測）を作成。
- [00:01] スクショ目視確認による視覚・体感修正:
  - `style.css`: 720p 画面で右上パネルが下部バーと接触しないよう `.hud-top-right` の縦余白を最適化し、`.hud-bottom-bar` 幅を `720px` に調整。`.hud-combo-panel` を左上ステータス直下 (`left: 14px; top: 230px;`) へ移動しミニマップとの重複を完全解消。
  - `js/juice.js`: 巨大化時の連続捕食でヒットストップが毎フレーム上書きされてゲーム全体が極低速化する問題を防ぐため `hitStopCooldown` (0.35s) を導入（建物崩壊は `force=true` で必ず発動）。
- [00:12] `style.css`: `.hud-bottom-bar` 幅を `670px` にして右上パネルとの横重複を完全解消 (0px)、`.hud-combo-panel` を `top: 268px` に微調整。
- [00:12] `js/world.js`: `_computeStreamingRadiiForGrowth` に Stage 7 無限巨大化時のチャンク半径上限 (`nearIn <= 2.15`, `midIn <= 3.55`) を設定し DrawCalls 爆発と FPS 低下を防止。
- [00:25] `js/insects.js`: Stage 7 の怪獣暴走テンポ改善のため Stage 7 固有能力クールダウン倍率を `0.30`（カブトムシ突進 1.5s）へ調整。
- [00:25] `tests/fix_1121_qa.mjs`: `try/finally` でブラウザ確実クローズ化、SwiftShader 高負荷時のクールダウン待機タイムアウト延長と衝突確認フレームキャプチャを強化。
- [00:47] パフォーマンス・テンポ最適化:
  - `js/main.js`: HUD獲物リストの毎フレームDOM再構築をステージ変化時のみへ最適化、高解像度ミニマップ描画を100ms間隔へスロットル。
  - `js/world.js`: 東京スカイツリー HP を `760`（カブトムシ突進 130×6発で崩壊）へ調整。
  - `js/insects.js`: Stage 7 のクールダウン倍率を `0.20`（カブトムシ突進 1.0s）へ調整し実プレイの爽快感を向上。
- [01:10] `tests/fix_1121_qa.mjs` 全項目合格！
  - コンソールエラー: `0`
  - 警告バナー: 横書き 644×30px、下部バー高 69px、操作ヒント＆右上パネルとの重なり `false`
  - ミニマップ: `540×504` 高解像度（CSS `258×241`）、全ワールド `3300×3085` 投影、旧「全8ゾーン／8つのゾーン」表記撤廃確認
  - Stage 6（7未満）非破壊確認: HP `220 → 220`（無傷維持）
  - 一般街区ビル実操作破壊（秋葉原ラジオ会館ビル）: 突進1回目 `cracked (HP 90/220)` → 2回目 `collapsed (HP 0/220, hits=2)`、崩壊後登攀＆屋上判定スキップ確認
  - 東京スカイツリー実操作破壊: 突進6発で `collapsed (HP 760 → 0, rotZ=0.88, scaleY=0.59)`
  - 破壊可能オブジェクト総数: 修正前 `8 (全レシピ23)` → 修正後 `92ロード / 全レシピ110`（23チャンクバケット空間分割）
  - SwiftShader パフォーマンス: スカイツリー付近 `FPS 20 / DrawCalls 123`、都心中央 Stage 7 `FPS 20 / DrawCalls 1236`
- [01:14] 既存テスト 1/6 `tests/core_phase1_qa.mjs`: 合格（ERRORS = 0）
- [01:20] 既存テスト 2/6 `tests/full_spec_qa.mjs`: 合格（exit 0, ERRORS = 0, SwiftShader FPS=60 / DrawCalls=906 / Tris=71066 / climbables=56 / Building Destruction Charge=true, Slash=true）
- [01:27] VM再起動（01:22頃）からの再開。完了済み項目（`tests/fix_1121_qa.mjs`、既存テスト 1/6 `core_phase1_qa.mjs`、2/6 `full_spec_qa.mjs`、録画2本）を確認。残りの既存テスト 3/6 `tests/playtest_qa.mjs`、4/6 `tests/reward_growth_qa.mjs`、5/6 `tests/update_1120_full_qa.mjs`、6/6 `tests/weakness_fix_qa.mjs` および `game-harness/playtest.mjs` を順次同期実行する。
- [01:38] 既存テスト 3/6 `tests/playtest_qa.mjs` (full): 合格（exit 0, Total Errors = 0, Predation Juice Test = PASSED, 全17地区巡回完了）
- [01:47] 既存テスト 4/6 `tests/reward_growth_qa.mjs`: 1回目実行時に `UPDATE_1120_SPEC.md` §2-3 の成長カーブ引き上げ（Stage 2 `minGp: 100 → 450`, Stage 3 `minGp: 350 → 1800`）に対して旧GP閾値（4匹捕食 123GP / `+350 GP`）のまま検証していたため Stage 1→2・Stage 2→3 進化判定が未到達となる原因を特定。`tests/reward_growth_qa.mjs` の捕食数・Stage 3 昇格GP加算量を現行 `GROWTH_STAGES`（450 / 1800 GP）へ合わせて最小修正し再実行。
- [01:52] 既存テスト 4/6 `tests/reward_growth_qa.mjs`: 合格（exit 0, Total Errors = 0, Test 1/2/3 ALL PASSED）
- [01:58] 既存テスト 5/6 `tests/update_1120_full_qa.mjs`: 1回目実行時に `destructibleBuildings[0..1]` が FIX_1121 で先行登録された大型ランドマーク（東京都庁 HP780・東京駅 HP650）となり、旧固定ダメージ（45+90 / 150）では `cracked` 止まりとなる原因を特定。一般ビル対象選択および建物 `maxHp` 比例ダメージ（1発目 `0.45*maxHp` で `cracked` → 2発目で `collapsed`）へ最小修正し再実行。
- [02:04] 既存テスト 5/6 `tests/update_1120_full_qa.mjs`: 合格（exit 0, ERRORS = 0, (a)〜(e), §2, §6 全項目 PASSED）
- [02:08] 既存テスト 6/6 `tests/weakness_fix_qa.mjs`: 合格（exit 0, Total Errors = 0, Fix 1/1b/2/3 ALL PASSED）
- [02:15] 最終受け入れテスト `~/workspace/game-harness/playtest.mjs`: `Xvfb :99` 起動後に実行し合格（exit 0, `pass: true`, `titleReached: true`, `playingReached: true`, `consoleErrors: 0`, `pageErrors: 0`, `failedRequests: 0`, `httpErrors: 0`。結果JSON: `recordings/fix_1121/playtest_acceptance.json`、スクショ: `recordings/fix_1121/playtest-shots/01-title.png`, `02-ingame.png`, `03-after-play.png`）

---

## 最終報告（2026-11-22 02:15 JST）

### 1. 要件 A・B・C の達成状況

#### 要件 A：警告・イベント表示の可読性（達成）
- `.hud-bottom-bar` を縦積みコンパクトレイアウト（実測 `670×69px`）へ整理し、`#hud-event-log` に横書き（`writing-mode: horizontal-tb`）・全幅（実測 `644×30px`）・通常折り返しを明示定義。
- `⚠️` を含む警告文表示時は `.danger-highlight` および `.hud-bottom-bar.has-danger` を付与し、赤系グラデーション背景バナー（`linear-gradient(90deg, rgba(153, 27, 27, 0.92), rgba(220, 38, 38, 0.88), rgba(153, 27, 27, 0.92))`）＋赤枠強調で一目で判読可能に改修。既存の `#stage-up-banner` とも非競合。
- 下部操作ヒント（`.bottom-controls-hint`）および右上ミニマップパネル（`.hud-top-right`、下端 Y=684px）との重なり `0px`（`overlapWithHint: false`, `overlapWithRightPanel: false`）を実測＆目視確認。
- 証跡スクショ:
  - 通常時: `recordings/fix_1121/01_hud_normal_and_minimap.png`
  - 警告時: `recordings/fix_1121/02_hud_warning_banner.png`

#### 要件 B：ミニマップ（東京ワールドレーダー）の可読性（達成）
- 投影範囲を旧 `740×690` から現行ワールド正本 `WORLD_BOUNDS`（`3300×3085`、`js/constants.js`）へ更新し、中心部への密集潰れを解消。
- `#minimap-canvas` の内部解像度を `210×165` → `540×504`（CSS 表示サイズ `258×241px`）へ高解像度・大型化。
- プレイヤーマーカーを発光リング＋進行方向シェブロン付きの大型シアンマーカーに刷新。
- 2Dバウンディングボックス衝突回避によるスマートピルラベル間引き（最大5件）と半透明ゾーン描画順調整によりラベル重なりを防止。
- 選択画面およびミニマップ見出し・ガイドの旧「全8ゾーン／8つのゾーン」表記を撤廃し、「日本・東京ワールドレーダー（17地区＋ミニ日本）」「東京17地区＆広大なミニ日本を探検しよう！」へ現行化（`hasOldEightZones: false`, `hasOldLabel: false`）。
- 証跡スクショ:
  - 選択画面: `recordings/fix_1121/00_selection_screen.png`
  - ミニマップ拡大: `recordings/fix_1121/03_minimap_closeup.png`

#### 要件 C：Stage 7 で全オブジェクト破壊可能化（達成）
- Stage 7 到達後、一般街区ビル・住宅・郊外建造物・街路オブジェクト（信号機・道路看板・自販機・ベンチ）・PLATEAU InstancedMesh ビル群に加え、全16主要ランドマーク（東京スカイツリー HP760、東京タワー HP780、東京都庁 HP780、レインボーブリッジ HP720、お台場球体展望ビル HP650、お台場大観覧車 HP520、SHIBUYA 109 HP460、渋谷駅ビル HP540、東京駅赤レンガ駅舎 HP650、浅草寺・雷門 HP240、浅草寺・五重塔 HP580、六本木ヒルズ森タワー HP780、豊洲市場・水産仲卸棟 HP650、豊洲埠頭ガントリークレーン HP520、池袋サンシャイン60 HP780、多摩川大橋 HP520）をすべて破壊レジストリへ登録。
- ダメージ方式を `dt` 比例接触のみから衝突インパクト主体（カブトムシ突進 130 / カマキリ斬撃 150 / トンボ急降下 120 / アリダッシュ 110 / クモ衝撃 120 / パウンス 140 / 高速体当たり 75）へ刷新。Stage 7 未満（Stage 1〜6）では従来どおり非破壊（Stage 6 突進実測: HP `220 → 220` 無傷維持）。
- 実プレイ操作による検証：
  - 一般街区ビル（秋葉原ラジオ会館ビル HP220）：カブトムシ突進1発目で `cracked (HP 90/220)` → 2発目で `collapsed (HP 0/220, hits=2, scaleY=0.28)`。崩壊後に壁面登攀・屋上接地判定から除外されることを確認（`climbSkipped: true`, `roofSkipped: true`）。
  - 東京スカイツリー（HP760）：カブトムシ突進 6発で `collapsed (HP 760 → 0, hits=6, rotZ=0.88, scaleY=0.59)`、大きく傾倒・沈降する崩壊アニメーションと遠景プロキシ同時非表示を確認。
- 空間分割最適化：チャンク単位の空間バケット（`destructibleBuckets` / `climbableBuckets`、23アクティブバケット）を導入し毎フレームの全件走査を廃止。
- 証跡録画・スクショ:
  - 一般ビル崩壊録画: `recordings/fix_1121_general_building_collapse.mp4`
  - スカイツリー崩壊録画: `recordings/fix_1121_skytree_collapse.mp4`
  - スカイツリー崩壊スクショ: `recordings/fix_1121/04_skytree_collapsed.png`

---

### 2. 数値報告（修正前後比較・パフォーマンス・エラー数）

| 項目 | 測定値・結果 | 備考 |
|---|---|---|
| **破壊可能オブジェクト総数** | 修正前: **8棟（全レシピ23棟）** → 修正後: **初期＋主要チャンク92棟ロード / 全チャンクレシピ合計110棟（＋PLATEAU InstancedMeshビル群）** | 全16主要ランドマーク＋全一般ビル＋街路物を網羅、23チャンクバケット空間分割 |
| **一般街区ビル崩壊ヒット数** | **突進 2発**（HP 220 → 90 `cracked` → 0 `collapsed`） | 小型〜中型ビル（HP 80〜130）は突進 1発で崩壊 |
| **東京スカイツリー崩壊ヒット数** | **突進 6発**（HP 760 → 0 `collapsed`, 130ダメージ×6） | `rotZ=0.88, scaleY=0.59` へ傾倒崩壊 |
| **DrawCalls / FPS（SwiftShader 明記）** | ・通常時（Stage 1 上野スポーン）: **DrawCalls 1,239〜1,277 / FPS 60**（SwiftShader 内部計測）<br>・Stage 7 スカイツリー周辺: **DrawCalls 123 (Tris 8,888) / FPS 20**（SwiftShader）<br>・Stage 7 都心中央: **DrawCalls 906〜1,236 (Tris 71,066〜82,968) / FPS 20〜60**（SwiftShader） | Headless Chromium + **SwiftShader（ソフトウェアWebGL描画）** 実測値。Stage 7 チャンク半径上限（`nearIn <= 2.15, midIn <= 3.55`）により巨大化時のDrawCalls爆発を抑制 |
| **コンソールエラー数** | **0件**（全7テスト＋`game-harness/playtest.mjs` すべてで `consoleErrors: 0, pageErrors: 0, failedRequests: 0, httpErrors: 0`） | |

---

### 3. 全テスト実行結果（新規1本＋既存6本＋最終受け入れ1本＝8/8合格）

1. **新規QA**: `tests/fix_1121_qa.mjs` — **合格**（exit 0, ERRORS = 0、レポート: `recordings/fix_1121/fix_1121_qa_report.json`）
2. **既存テスト 1/6**: `tests/core_phase1_qa.mjs` — **合格**（exit 0, ERRORS = 0）
3. **既存テスト 2/6**: `tests/full_spec_qa.mjs` — **合格**（exit 0, ERRORS = 0）
4. **既存テスト 3/6**: `tests/playtest_qa.mjs` — **合格**（exit 0, Total Errors = 0, 全17地区巡回・捕食ジュース PASSED）
5. **既存テスト 4/6**: `tests/reward_growth_qa.mjs` — **合格**（exit 0, Total Errors = 0, Test 1/2/3 ALL PASSED ※`UPDATE_1120` §2-3 の Stage 2/3 GP閾値 450/1800 にテスト側期待値を整合）
6. **既存テスト 5/6**: `tests/update_1120_full_qa.mjs` — **合格**（exit 0, ERRORS = 0, (a)〜(e), §2, §6 全項目 PASSED ※一般ビル対象選択および建物 `maxHp` 基準ダメージにテスト側を整合）
7. **既存テスト 6/6**: `tests/weakness_fix_qa.mjs` — **合格**（exit 0, Total Errors = 0, Fix 1/1b/2/3 ALL PASSED）
8. **最終受け入れテスト**: `~/workspace/game-harness/playtest.mjs` — **合格**（exit 0, `pass: true`, `titleReached: true`, `playingReached: true`, `consoleErrors: 0`, `pageErrors: 0`, `failedRequests: 0`, `httpErrors: 0`、結果JSON: `recordings/fix_1121/playtest_acceptance.json`）

---

### 4. 変更ファイル一覧

- `index.html`: 選択画面リード文・ミニマップ見出し＆ガイド文言を「17地区＋ミニ日本」へ現行化、`#minimap-canvas` を `540×504` へ拡大。
- `style.css`: `.hud-bottom-bar` と `#hud-event-log` の横書き・全幅・赤系警告バナー（`.danger-highlight` / `.has-danger`）レイアウト定義、`.hud-top-right` / `#minimap-canvas` サイズ拡大と `.hud-combo-panel` 位置調整（重複解消）。
- `js/constants.js`: `WORLD_BOUNDS`（3300×3085）を export。
- `js/main.js`: `showEventBanner` の警告クラス連動、`_renderMinimap` の `3300×3085` 全域投影・高解像度描画・2D衝突回避ラベル間引き・方向シェブロン付き大型プレイヤーマーカー・100ms描画スロットル、HUD獲物リストのステージ変化時のみDOM更新最適化。
- `js/world.js`: 全一般ビル・全16主要ランドマーク・街路オブジェクト・PLATEAU InstancedMesh ビルを破壊レジストリへ登録、チャンク空間バケット（`destructibleBuckets` / `climbableBuckets`）導入、崩壊時の遠景プロキシ＆中距離LOD同時非表示と倒壊アニメーション、Stage 7 チャンク半径上限の適正化。
- `js/insects.js`: Stage 7 建物破壊を衝突インパクトダメージ主体へ刷新、Stage 7 攻撃中の壁面登攀吸着回避、Stage 7 固有能力クールダウン倍率調整（`0.20`）。
- `js/juice.js`: 巨大化時の連続捕食によるヒットストップ常時ロックを防ぐ `hitStopCooldown` (0.35s) 導入（建物崩壊は `force=true` で毎回発動）。
- `tests/fix_1121_qa.mjs`: 要件 A・B・C の実プレイ操作検証・録画・計測スクリプト（新規作成）。
- `tests/reward_growth_qa.mjs`: `UPDATE_1120` §2-3 の現行成長カーブ（Stage 2: 450 GP, Stage 3: 1800 GP）に合わせて進化検証GP閾値を更新。
- `tests/update_1120_full_qa.mjs`: 建物破壊テストの対象選択を一般ビル（および建物 `maxHp` 比例2段階ダメージ）へ更新。
- `FIX_1121_LOG.md`: 作業ログおよび本最終報告。

---

### 5. 未検証のまま残した点（正直な報告）

- **実機GPU（Mac / PC ハードウェアWebGL）での実測FPS・フレームタイム分布**: 本VM環境は GPU 非搭載の `SwiftShader`（CPUソフトウェアレンダラ、実GPU比約1/40の速度）であるため、報告した FPS（20〜60 FPS）はすべて SwiftShader 下の計測値であり、実機GPUでの 60fps 張り付きや実フレーム提示間隔は未検証。
- **実機モバイル／タッチデバイスでの表示・F3デバッグトグル代替操作**: 検証は `1280×720` デスクトップビューポート（マウス／キーボード入力）のみで実施しており、狭小スマートフォン画面でのHUD折り返しやタッチ操作は未検証。
- **全1,024チャンクの外周末端すべてにおける個別ビル破壊の目視確認**: 都心主要地区（秋葉原・墨田スカイツリー・新宿・東京駅等）および空間バケット登録110レシピは検証済みだが、外周ミニ日本エリアの全棟を1棟ずつ巡回して崩壊を目視確認するテストまでは実施していない。
- **GitHub（main / gh-pages）への push・公開**: 指示に従い未実施（Muse 側で実施）。

## 公開記録（2026-11-22、Muse）
- ユーザー承認（09:41「公開して」）を受けて公開。gh-pages: b93780ab（ランタイム11ファイル）、main: 879e37b1（69ファイル。favicon行も main に反映され、1121公開時の main/gh-pages の1行差異は解消）。
- 公開検証（verify_published_builds 手順）：公開版一式（11ファイル＋three×2＋テクスチャ20）をダウンロードし、push対象11ファイルはローカルソースとバイト一致を確認。ローカル配信＋ヘッドレスChromeで選択画面（5カード＋3Dプレビュー＋新文案「東京17地区＆広大なミニ日本」）が描画され、consoleErrors/pageErrors/failedRequests/badResponses すべて0。スクショ: ~/workspace/jobs/insect-publish-1122/published-verify.png。
- 未検証のまま残る点：実機GPUのFPS・フレームタイム分布、モバイル/タッチ表示、外周ミニ日本エリアの全棟破壊の目視。
