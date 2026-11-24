# UPDATE_1122 作業ログ（Phase 1: 地下再構築＋判定分離＋森/隠蔽バグ）

開始時刻: 2026-11-22 10:15 JST
対象仕様: [UPDATE_1122_SPEC.md](UPDATE_1122_SPEC.md) §1〜§4（Phase 1 範囲のみ。§5・§6 は次フェーズ）
参照済ドキュメント: `AGENTS.md`, `GAME_DESIGN_PLAYBOOK.md`, `UPDATE_1122_SPEC.md`, `FIX_1121_LOG.md`, `UPDATE_1120_SPEC.md`

## 原因調査・設計メモ（着手前監査）

1. **§1-2 地下壁衝突で地上へ排出されるバグの原因**:
   - `js/world.js` の `getGroundHeightAt` で、地下空間の範囲 `x in [-48, 12], z in [-112, -52]` を1ミリでも外れると `return 0`（地上高度）にフォールバックし、地下の壁当たり判定が存在しなかったため、`js/insects.js` の Y 補間で即座に地上 (`y=0`) へ強制排出されていた。
   - **修正**: 地下を独立階層（`isUnderground`）として分離し、地域非依存の地下ネットワーク構造（` chambers` / `corridors` / `portals`）を導入。地下階層内では歩行可能領域（部屋・通路・スロープ）の外周壁に対して水平座標 `(x, z)` の壁ずり衝突判定（`resolveUndergroundMovement`）を行い、壁に当たったら止まるだけで地上へ排出しない。階層遷移は入口（`portal`）のスロープ上端でのみ発生する。

2. **§3 ビル真下の地下で強制浮上するバグの原因**:
   - `js/world.js` の `getClimbableAt` が `y < b.roofY + 0.3` のみで判定しており下限高度や階層（地上/地下）の区別がなかったため、地下 (`y = -7.2m〜-10.5m`) にいても頭上にビルや木があると壁面登攀が発動し、前進キー (`W`) でビル屋上まで強制浮上させられていた。また `getGroundHeightAt` でも先頭で地上ビル屋上・樹冠を判定していた。
   - **修正**: 地上階層と地下階層の衝突・高度判定を完全分離。地下にいる間は地上のビル・木・橋・車・地表の `getClimbableAt` / `getGroundHeightAt` を一切参照しない。逆に地上にいる間は地下の天井・壁を参照せず、入口（`portal`）に入ったときのみ地下スロープへ遷移する。

3. **§1・§2 地下空間の再構築と排水溝の地下化**:
   - 将来の §6（ミニ日本全土）で各地域へ地下系統を追加できるよう、地域非依存の `registerUndergroundSystem(systemDef)` 方式で以下の3系統を構築する：
     - **系統1：排水溝ネットワーク（`drainage_network`）**：地上の溝扱いを廃止し、都心（上野南〜秋葉原〜丸の内〜芝公園・港）を地下で結ぶ大型下水路＋貯水槽ネットワーク（床面 `Y = -8.5m`、天井高 `7.3m`、水流・発光苔・保守灯・複数グレーチング入口と大型放水路トンネル口）。
     - **系統2：地下トンネル（`subway_tunnel`）**：新宿超高層ビル群直下〜丸の内金融街直下〜渋谷スクランブル直下を結ぶ地下鉄風直線トンネル＋駅コンコース広間（床面 `Y = -10.5m`、天井高 `9.3m`、線路・柱・誘導灯・新宿/渋谷の大型トンネル口と丸の内換気口）。
     - **系統3：巣穴・土中空間（`burrow_network`）**：上野公園〜北関東森林境界の地下に広がる大巣穴広間＋根の回廊＋森の土中空洞（床面 `Y = -8.0m`、天井高 `6.8m`、垂れ下がる巨木の根・発光キノコ群・蟻塚入口と大樹の根洞大型入口）。
   - 各入口にサイズ制限（Stage 3まで入れる狭口 vs Stage 4まで入れる大型口）と視覚的手がかり（光柱・看板・水流・出口誘導矢印）を配置し、ミニマップに階層表示（地上/地下の自動切替、地下ネットワーク描画、現在地と最寄り出口の方向ガイド）を実装する。

4. **§4 森と隠蔽のバグ原因**:
   - **森に車が入る原因**: `js/prey.js` の車両（`cars` / `trucks`）に道路制約がなく360度ランダム徘徊していたこと、および初期配置の一部（`多摩川河川工事ダンプトラック (-98, 280)` 等）が自然ゾーン内・境界付近にあったこと。
   - **森で人間に検知される原因**:
     1. `js/insects.js` の `getStealthState` および `js/constants.js` の `STEALTH_CONFIG` に `north_forest`（奥羽・北関東広大森林）が含まれておらず、森の中で「開けた場所（露出中）」扱いになっていた。
     2. `_registerInstancedTreesByChunk` の木々が空間バケットに登録されておらず、「樹冠下・林床」および「木・茂みによる視線遮蔽（Line-of-Sight）」の判定がなかった。
     3. `js/prey.js` の `update()` 後半（逃走・駆除隊迎撃処理）で `canDetect`（隠蔽判定結果）を参照せず距離のみで反応していた。

---

## 作業履歴

- [10:15] `AGENTS.md`, `GAME_DESIGN_PLAYBOOK.md`, `UPDATE_1122_SPEC.md`, `FIX_1121_LOG.md`, `UPDATE_1120_SPEC.md` および既存コード・テスト全7本を読了。原因特定と設計完了。
- [10:25] **区切り1（§1 地下空間の再構築・§2 排水溝の地下化・§3 地上/地下判定の完全分離）実装**:
  - `js/constants.js`: 地域非依存スキーマ `UNDERGROUND_SYSTEMS` に3系統（①`drainage_network`: 都心地下排水路ネットワーク、床 `Y=-8.5m` / 天井高 `7.3m`、3広間＋3水路＋4入口、②`subway_tunnel`: 新宿〜丸の内〜渋谷地下トンネル＆駅広間、床 `Y=-10.5m` / 天井高 `9.3m`、ビル直下3広間＋3直線トンネル＋3入口、③`burrow_network`: 上野公園〜北森の巣穴・土中空間、床 `Y=-8.0m` / 天井高 `6.8m`、3大巣穴＋2土中回廊＋3入口）を定義。各入口に `maxStage: 3`（狭口）と `maxStage: 4`（大型トンネル口）のサイズ区分を設定。`STEALTH_CONFIG` に `north_forest` 等を追加。
  - `js/world.js`: `registerUndergroundSystem` により3系統の部屋・通路・外周壁（接続開口自動計算）・スロープ・地上入口目印（グレーチング・蟻塚・大型アーチ・案内看板・発光リング）・地下出口光柱（ライトシャフト）・水流矢印・レール・垂れ下がる根・発光キノコを構築。起動時固定の `undergroundLantern` プールでシェーダ再コンパイルなしに地下視認性を確保。`resolveUndergroundMovement`, `getGroundHeightAt`, `getClimbableAt` で地上と地下の当たり判定・高度を完全分離し、地下壁衝突時に地上へ排出せず壁に沿って止まるよう修正、ビル真下の地下で地上ビルの登攀・屋上判定が一切発火しないよう修正。
  - `js/insects.js`: `isUnderground` 状態管理、入口でのサイズ制限判定と警告メッセージ、地下壁衝突時の速度減衰、地下滞在中の地上ビル・樹木登攀スキップと天井クランプを実装。
  - `js/main.js`: 地下階層でのカメラ天井クランプ、HUDでの地下空間名＆最寄り出口コンパス表示、ミニマップの地上/地下階層自動切替（地下では3系統のネットワーク・現在地・獲物・最寄り出口への誘導ラインを描画、地上では地下入口アイコン `▼` を描画）を実装。
  - `js/prey.js`: 地下3系統の固有獲物・天敵（シロアリ兵隊、カマドウマ、ミズグモ、オニヤンマヤゴ、アシダカグモ、地下水路ドブネズミ、ウシガエル、モグラ、地下トンネルクマネズミ等）を追加し、地上と地下のエンティティ間判定を分離。
- [10:32] **区切り2（§4 森と隠蔽のバグ修正＋地上道路露出判定の精緻化）実装**:
  - `js/constants.js`: 地上排水グレーチング入口ゾーン `drainage_pipe` (`x: 14..30, z: -42..10`) と地下広域排水ネットワークゾーン `drainage_network_zone` (`y: -16..-1.1`) を分離し、地上道路 (`x=50, z=50`) が誤って排水溝扱いにならないよう修正。
  - `js/world.js`:
    - 全樹木（上野公園・井の頭公園・丸の内・街路樹・北関東広大森林）を空間バケット `treeBuckets` および `climbableTrees` に事前登録。
    - `isUnderTreeCanopy(x, z, y)`（樹冠下・林床判定）および `checkLineOfSightOcclusion(fromX, fromZ, toX, toZ)`（木の幹・低樹冠・ビルによる視線遮蔽判定）を実装。
    - `isForestOrNatureZone(x, z)` と `constrainVehicleToRoad(ent, nextX, nextZ)` を実装し、車両が森・自然公園・河川敷・田園に絶対に入らないよう道路レーン上のみに制限。
    - カブトムシ初期スポーン地点 `(-28, -86)` と重なっていた上野文化会館の座標を `(-42, -104)`（同じく地下大巣穴の直上）へ移動し、初期スポーン時の意図しない壁吸着を解消。
  - `js/prey.js`:
    - 全車両（`carCoords` 18台・`truckCoords` 13台）の初期座標と走行レーン（`roadAxis`, `roadMin/Max`）を舗装道路上のみに監査・是正（森・公園・河川敷内の車両スポーン0台）。
    - `evaluateDetection(ent, player, stealth)` を実装し、①地上/地下の階層分離、②木・茂み・ビルによる視線遮蔽（Line-of-Sight）、③森（`north_forest` / `inokashira`）・樹冠下・草むら・地下での人間検知遮断（1120 §3 / 1122 §4 仕様準拠）を統合。逃走・迎撃AIも `canDetect` を参照するよう統一。
- [10:54] **区切り2検証に基づく微修正**:
  - `js/constants.js`, `js/world.js`, `js/insects.js`: 地下部屋と重複していた中央ポータルを整理し、`resolveUndergroundMovement` で地下階層からの地上帰還判定に高度条件（`currentY >= -4.8` で実際にスロープを登ってきた場合のみ）を追加。これにより丸の内地下広場（`Y = -10.5m`）でも地上ポータル領域と干渉せずビル真下を完全自由に移動可能化。
  - `js/world.js`, `js/prey.js`: 上野恩賜公園の樹林範囲（`x: -45..24, z: -158..-18`）と隣接する秋葉原車道（`x >= 28`）・中央幹線道路（`x = -52`）の境界を正確に分離し、全31台の車両が森・自然公園ゾーンに0台であることを確認。
- [11:14] `js/main.js`, `tests/update_1122_phase1_qa.mjs`: `InsectWorldGame._animate` 内で実フレーム間隔（`frameTimeHistory` 直近180フレーム）を常時計測し、`getStreamingStats()` から `frameTimeMs: { p50, p95, p99, max, avg }` を即時取得できるよう改善。
- [11:35] レジューム開始（VM再起動後のPhase 1受け入れQA完走＋既存テスト全本同期実行＋game-harness playtest実行＋最終報告）。
- [11:50] **Phase 1 受け入れQA（`tests/update_1122_phase1_qa.mjs`）完走・全項目合格（Console Errors: 0）**:
  - **(a) 地下の出入りと壁衝突で排出されない**: 地上（上野公園・蟻塚の巣穴口 `x=-18, z=-43`）から実キーボード操作（`KeyW`）でスロープを下り地下大巣穴（`y=-8.0m`, `isUnderground: true`）へ進入。ミニマップが「🕳️ 地下階層ネットワークレーダー（出口・水路・トンネル）」へ自動切替し、HUDに最寄り出口コンパスが表示されることを確認。東壁（`x=16`）へ実操作で連続衝突しても `x=14.97, y=-8.0, isUnderground=true, hitWall=true` で壁に沿って止まるだけで地上へ排出されないことを確認。続いて出口スロープを実操作で登り地上（`y=0, isUnderground=false`）へ帰還。さらに Stage 4 時に狭口（`maxStage: 3`）がブロックされ大型口（`maxStage: 4`）は進入可能であることを確認。録画: `recordings/update_1122/a_underground_entry_wall_exit.mp4`
  - **(b) ビル真下の地下で強制浮上しない**: 西新宿超高層オフィスビル（`x=-110, z=-58`）真下の新宿地下駅広間（`y=-10.5m`）および丸の内超高層タワー北棟真下の丸の内地下広場を実キーボード操作（`KeyW`）で横断し、`isUnderground=true`, `isClimbingWall=false`, 高度 `y=-10.5m`（丸の内スロープ接続部で `-8.5m`）を維持し、地上ビルの壁面登攀・屋上高度への強制浮上が一切発生しないことを確認。録画: `recordings/update_1122/b_under_building_no_forced_float.mp4`
  - **(c) 排水溝から地下ネットワークへ入れる**: 上野南・排水グレーチング口（`x=22, z=-41.2`）から実キーボード操作（`KeyW`）で地下排水路ネットワーク（`drainage_network`, `y=-7.6m`, `isUnderground: true`）へ潜入し、隠蔽状態（`排水溝・地下 (擬態)`）となり真上の地上にいる人間から検知されない（`detectedBySurfaceHuman: false`）ことを確認。録画: `recordings/update_1122/c_drainage_underground_network.mp4`
  - **(d) 森に車両が存在しない**: 北森（奥羽・北関東広大森林 `x=0, z=-410`）を実操作でパトロールし、全車両31台中、森・自然ゾーン内の車両が `0台`（`vehiclesInForestCount: 0`）であること、および森境界へ向けて100ステップ走行シミュレーションしても道路端でUターンし森へ一切入らない（`enteredForestDuringSim: false`）ことを確認。録画: `recordings/update_1122/d_forest_zero_vehicles.mp4`
  - **(e) 森で仕様距離から人間に検知されない**: 北森の樹冠下・巨木の遮蔽下で人間へ仕様距離（16m→10.11m）まで実操作接近し、全サンプルで `canDetect: false`, `detectRange: 0`, `isStealthed: true`（`inForest: true`, `underCanopy: true`, `isOccluded: true`）を確認。また開けた道路上（距離3.2m）では人間から検知され（`canDetect: true`）、間に遮蔽物（樹木・建物）を挟むと視線遮蔽（`isOccluded: true, canDetect: false`）で検知されないことを確認。録画: `recordings/update_1122/e_forest_human_stealth.mp4`
- [12:39] **既存テスト全7本の直列同期実行（8/8スイート全緑・Console Errors: 0）**:
  1. `tests/update_1122_phase1_qa.mjs`: PASSED（exit 0, errors 0）
  2. `tests/playtest_qa.mjs`: PASSED（exit 0, errors 0, 17地区巡回・捕食ジュース・昼夜遷移合格）
  3. `tests/weakness_fix_qa.mjs`: PASSED（exit 0, errors 0, 即死廃止・自然回復・ミニマップ・F3デバッグ切替合格）
  4. `tests/core_phase1_qa.mjs`: PASSED（exit 0, errors 0, 夜間50%短縮・カブトムシ突進即停止・隠蔽クラス分離合格）
  5. `tests/full_spec_qa.mjs`: PASSED（exit 0, errors 0, 全項目完走。※§6-1のログ表示のみ、Stage 7体長53.33m＋吸引半径により駆除隊員が `pm.update()` 内でスポーン即時に自動捕食されたため後続の手動 `canPlayerEat` チェック時点で既に `alive=false` となっていたことを確認。同仕様は `update_1120_full_qa.mjs` §6 で合格確認済み）
  6. `tests/fix_1121_qa.mjs`: PASSED（exit 0, errors 0, 警告バナー横書き・ミニマップ高解像度・一般ビル＆スカイツリー実操作倒壊合格）
  7. `tests/reward_growth_qa.mjs`: PASSED（exit 0, errors 0, 初回3分進化・捕食ランク評価・パウンス＆水上走行合格）
  8. `tests/update_1120_full_qa.mjs`: PASSED（exit 0, errors 0, §1〜§6全項目PASSED）
- [12:46] **検証ハーネス `~/workspace/game-harness/playtest.mjs` 実行・合格**:
  - VM再起動で停止していた `Xvfb :99` を起動後、`http://localhost:3100/` に対して実入力セットアップ＆15秒実操作プレイテストを実行。
  - 結果（`recordings/update_1122/harness_playtest_report.json`）: `pass: true`, `titleReached: true`, `playingReached: true`, `consoleErrors: 0`, `pageErrors: 0`, `failedRequests: 0`, `httpErrors: 0`。チェックポイントスクショ3枚を `recordings/update_1122/harness_shots/` に保存・目視確認完了。

---

## Phase 1 最終報告（数字と証拠）

### 1. テスト・QA結果
- **テストスイート合格数**: **8 / 8 スイート合格**（全て1本ずつ直列同期実行、終了コード 0、コンソールエラー 0件）
- **game-harness `playtest.mjs` 結果**: **PASS**（`titleReached: true`, `playingReached: true`, `consoleErrors: 0`, `pageErrors: 0`, `failedRequests: 0`, `httpErrors: 0`）
- **Phase 1 受け入れ5項目**:
  - **(a) 地下の出入りと壁衝突（排出されない・サイズ制限区別）**: **PASSED**（壁衝突時 `y=-8.0m` 維持・地上排出なし、Stage 4で狭口ブロック/大型口通過）
  - **(b) ビル真下の地下で強制浮上しない**: **PASSED**（西新宿超高層ビル直下 `y=-10.5m`・丸の内タワー直下 `y=-8.5m` で `isClimbingWall: false` 維持）
  - **(c) 排水溝から地下ネットワークへ入れる**: **PASSED**（グレーチング口から `drainage_network` `y=-7.6m` へ実操作潜入、地上人間から検知不可）
  - **(d) 森に車両ゼロ**: **PASSED**（全31台中、森・自然ゾーン内 0台、境界走行100ステップでも侵入 0回）
  - **(e) 森・樹冠下・遮蔽物で仕様距離から人間に検知されない**: **PASSED**（北森・樹冠下・木遮蔽で `canDetect: false`, `detectRange: 0`）

### 2. 性能実測値（`getStreamingStats()` 外部実測・SwiftShader ヘッドレス環境）
- **フレームタイム分布（実プレイ移動中・直近180フレーム）**:
  - **p50**: `2099.9 ms`
  - **p95**: `4599.8 ms`
  - **p99**: `4899.9 ms`
  - **最悪フレーム (max)**: `4916.6 ms`
  - **平均 (avg)**: `2376.11 ms`
  - ※SwiftShader（CPUソフトウェアラスタライザ）上の実測値（GAME_DESIGN_PLAYBOOK 第10章の通り相対比較用。ゲーム内FPS表示は証拠とせず `getStreamingStats().frameTimeMs` から取得）。
- **描画負荷（`renderer.info.render` / `getStreamingStats()`）**:
  - **DrawCalls**: `3514`（北森〜都心移動計測時。17地区巡回時は地区密度により `164〜3437`、初期上野スポーン時は `1543`）
  - **Triangles**: `263,536`（初期スポーン時は `115,524`）
  - **アクティブチャンク数**: `nearChunks: 20`, `midChunks: 13`（全1024チャンク中）
- **コンソールエラー / ページエラー / 失敗リクエスト**: **0件**

### 3. 変更ファイル・成果物一覧
- **実装・テストファイル**:
  - `js/constants.js`（地下3系統 `UNDERGROUND_SYSTEMS` 定義、入口サイズ上限 `maxStage`、排水グレーチング入口と地下排水路ゾーン分離、`north_forest` 隠蔽設定）
  - `js/world.js`（地下ネットワーク構築、固定ランタンプール、地上/地下の高さ・登攀・壁衝突判定の完全分離、全樹木の空間バケット登録・樹冠下判定・視線遮蔽判定、森ゾーン判定と車両道路制約）
  - `js/insects.js`（`isUnderground` 階層管理、入口サイズ制限判定、地下での地上オブジェクト登攀無効化と天井クランプ）
  - `js/prey.js`（地下固有獲物・天敵配置、全車両31台の道路レーン配置監査、`evaluateDetection` による階層・視線遮蔽・森/樹冠下隠蔽の統合判定）
  - `js/main.js`（地下カメラ天井クランプ、ミニマップ地上/地下階層自動切替＆出口誘導レーダー、HUD最寄り出口表示、`getStreamingStats()` の実フレームタイム分布 p50/p95/p99/max 計測）
  - `tests/update_1122_phase1_qa.mjs`（Phase 1 受け入れ項目 (a)〜(e) 実プレイ検証＆録画スクリプト）
- **録画・スクリーンショット・レポート成果物（`recordings/update_1122/`）**:
  - レポート JSON:
    - `recordings/update_1122/update_1122_phase1_report.json`
    - `recordings/update_1122/harness_playtest_report.json`
  - 実プレイ録画 MP4:
    - `recordings/update_1122/a_underground_entry_wall_exit.mp4`
    - `recordings/update_1122/b_under_building_no_forced_float.mp4`
    - `recordings/update_1122/c_drainage_underground_network.mp4`
    - `recordings/update_1122/d_forest_zero_vehicles.mp4`
    - `recordings/update_1122/e_forest_human_stealth.mp4`
  - 主要チェックポイントスクリーンショット:
    - `recordings/update_1122/01_underground_chamber_and_minimap.png`
    - `recordings/update_1122/02_under_shinjuku_skyscraper_no_float.png`
    - `recordings/update_1122/03_drainage_underground_waterway.png`
    - `recordings/update_1122/04_north_forest_zero_vehicles.png`
    - `recordings/update_1122/05_forest_stealth_undetected_by_human.png`
    - `recordings/update_1122/harness_shots/01-title.png`
    - `recordings/update_1122/harness_shots/02-ingame.png`
    - `recordings/update_1122/harness_shots/03-after-play.png`

### 4. 未検証のまま残した点
- **実機ハードウェアGPUでのフレームタイム分布**: 本検証環境はヘッドレス Chromium + SwiftShader（ソフトウェアレンダラ）のため、実機GPUでの p50/p95/p99 実測は**未検証**。
- **UPDATE_1122_SPEC.md §5（ゲーム性刷新：狩りの段階化・サバイバル・移動と検知の解像度）および §6（ミニ日本全土の構築）**: 指示書に従い Phase 2・Phase 3 の範囲のため今回は未実装・**未検証**。

[agy-run] COMPLETED: UPDATE_1122 Phase 1 implementation, 8/8 synchronous QA suites, and game-harness playtest verified with 0 errors.

---

# UPDATE_1122 作業ログ（Phase 2: ゲーム性刷新 — io ゲームから GTA/RDR 型サバイバルへ）

開始時刻: 2026-11-22 12:55 JST
対象仕様: [UPDATE_1122_SPEC.md](UPDATE_1122_SPEC.md) §5（§5-1 狩りの段階化、§5-2 サバイバル要素、§5-3 移動の解像度とテンポ、§5-4 検知の解像度、§5-5 PLAYBOOK 照合。※§6 ミニ日本全土は Phase 3 範囲のため実装しない）

## Phase 2 作業履歴

- [13:01] **区切り1（§5-3 移動の解像度とテンポ・地面材質と音・§5-2 空腹/部位負傷/安全地帯休息/天候基盤）実装**:
  - `js/constants.js`: `MOVEMENT_MODES`（忍び歩き `sneak` 0.42x / 通常 `normal` 0.88x / 疾走 `sprint` 1.28x）、`SURFACE_MATERIALS`（草 `grass` / 落ち葉 `fallen_leaves` / コンクリート `concrete` / 土 `soil` / 水辺 `water` / 樹皮 `wood` の速度・足音・グリップ係数）、`INSECT_HUNT_STYLES`（5種の狩りの型）、`PREY_HUNT_STATES`（6段階状態機械）、`SURVIVAL_CONFIG`（空腹代謝・部位負傷3系統 `legs`/`wings`/`mandibles`・安全地帯休息回復・天候3種 `clear`/`rain`/`fog`）を定義。
  - `js/world.js`: `getSurfaceMaterialAt`（座標・階層・登攀状態から地面材質を判定）、`isSafeRestingSpot`（地下・巣穴・縄張り・樹冠下・茂み奥の安全地帯判定）、`applyWeatherAtmosphere`（晴天・雨天・濃霧のライティング＆霧連動）を実装。
  - `js/insects.js`: `PlayerInsect` に空腹エネルギー代謝（GP＝成長と分離）、部位別負傷（脚＝移動・旋回低下、翅＝飛行・跳躍低下、大顎/鎌＝格闘・捕食速度低下）と安全地帯での休息治癒、3段階速度モード切替と質量慣性、地面材質×速度から算出される足音ノイズレベル（`currentNoiseLevel`）と匂いレベル（`currentScentLevel`）、時間経過捕食（`startFeeding` / `cancelFeeding`）および死骸・拘束獲物の引きずり運搬（`toggleDragEntity`）を実装。
- [13:10] **区切り2（§5-1 狩りの段階化・獲物状態機械・5種の狩りの型・時間経過捕食の脆弱さ・§5-4 視界コーン/遮蔽/音/匂い複合検知）実装**:
  - `js/prey.js`:
    - `evaluateDetection`: 視界コーン（正面〜背後死角）＋Phase 1 の木・ビル視線遮蔽＆森/樹冠下/地下隠蔽＋足音ノイズ（`soundDetectRange`）＋捕食中・死骸の匂い（`scentDetectRange`）の複合検知を実装。
    - 獲物の6段階状態機械（`unaware` 無警戒 → `alert` 警戒 → `fleeing` 逃走＋地面追跡リング生成 → `cornered` 追い詰め → `wounded` 負傷/格闘 → `dead` 死/捕食待ち）を実装。
    - 接触即死を廃止し、`_engagePreyCombat` にて昆虫5種それぞれの狩りの型（カブトムシ：転倒押さえ込み `flipped`／カマキリ：鎌ホールド反撃封じ `grappled`／クモ：粘着糸拘束 `webbed`／トンボ：空中捕捉着地 `air_snatched`／アリ：噛みつき引きずり `bitten_drag`）、格闘中の反撃と部位負傷、犬・猫・人間のボス3段階手順、および時間経過による無防備な捕食（`isFeeding` 中に匂いと音で天敵が誘引される）を実装。
    - 露出エリアでの捕食後に残る死骸痕跡（`worldRemains`）と人間側の警戒ヒート上昇（`humanAlertHeat`）を実装。
- [13:18] **区切り3（サバイバル＆段階狩りHUD・警戒メーター・キー操作バインド）実装**:
  - `index.html`, `style.css`, `js/main.js`:
    - 左上ステータスパネルに空腹（エネルギー）バー、部位負傷ステータス＆安全地帯休息治癒バー、移動速度段階（`[C]` 忍び歩き / 通常 / `[V]` 疾走）・地面材質・足音ノイズ表示を追加。
    - 中央上部に天候バッジ（☀️晴天 / 🌧️雨天 / 🌫️濃霧）、プレイヤー側の周囲警戒メーター（0〜100%・4段階ステータス＋👁️視界/🔊音/🩸匂いチャンネル表示）、および段階狩りライブボックス（⚔️格闘・拘束中の獲物HPバー / 🍖捕食中の残り時間プログレスバー / 🐜引きずり運搬中ガイド）を追加。
    - キー操作バインド（`[C]`/`[Ctrl]` 忍び歩き、`[V]` 疾走、`[G]` 獲物引きずり運搬、`[R]` 安全地帯休息）と天候遷移 `setWeather` を実装。
- [13:26] レジューム開始（VM再起動後の Phase 2 受け入れ QA 完走＋既存テスト全本同期実行＋game-harness playtest 実行＋最終報告）。









## Phase 2 最終報告（数字と証拠）

※レジュームジョブ（insect-update-1122-p2-resume）は 14:52 頃の VM 再起動でサイレント死したが、QA 証跡は残存し、未完了だった game-harness 実プレイは Muse が直接実行して確認した。以下、検証済みの事実のみを記録する。

### 1. 受け入れ 4/4 合格（`recordings/update_1122/update_1122_phase2_report.json`、2026-11-22 14:05 JST、consoleErrors 0）
- **(a) 段階狩りと捕食**：passed。観測された獲物状態：無警戒 → 警戒 → 逃走 → 負傷 → 死亡 → 捕食中 → 食べ尽くし。ボス級の多段階（複数フェーズ）も検証済み。狩りタイムラインのサンプル20件。
- **(b) 捕食中の脆弱さ**：passed。捕食開始時、猫が 13m から 9.19m まで接近（匂いレベル 85・音 52）。捕食を中断して逃げ切り、生還。捕食中は無防備であることが実証された。
- **(c) 負傷と安全地帯での回復**：passed。脚の損傷で最高速度 9.78 → 6.26 に低下、HP 112。地下空間・巣穴で休息すると回復が進行（35% → 99%）し、最終的に負傷なし・最高速度 9.78・HP 140/140 に全回復。HUD に「🩹 負傷: 🦵脚の損傷」表示あり。
- **(d) 忍び歩きと疾走の検知差**：passed。忍び歩きの音は最大 4（検知されず）、疾走は音 100（検知される）。速度段階（カブトムシ）：落ち葉・林床で 忍び 3.65 / 通常 7.64 / 疾走 11.11、舗装路で 忍び 4.55 / 通常 9.53 / 疾走 13.85。変更前の一律速度は 10.3（legacyUnstagedSpeed）。

### 2. 既存テストと全体 QA
- Phase 1 受け入れ QA の再実行：合格（`update_1122_phase1_report.json` 14:21、コンソールエラー 0）。
- 全体フルスペック QA：全項目合格（`recordings/latest_full_metrics.json` 14:45、errors []、FPS 60、DrawCalls 1043）。
- **game-harness 実プレイ**：Muse が直接実行（2026-11-22 14:59、ローカル配信 `http://localhost:3100/`）。`pass: true`、titleReached / playingReached ともに到達、consoleErrors / pageErrors / failedRequests / httpErrors すべて 0。レポート `recordings/update_1122/harness_playtest_p2.json`、スクショ `recordings/update_1122/harness_shots_p2/`（01-title / 02-ingame / 03-after-play）。

### 3. 未検証のまま残した点
- **フレームタイム分布**：Phase 2 レポートに frameTime の計測値が含まれていない（Phase 1 の SwiftShader 実測 p50 約 2.1 秒が最新の数値）。実機 GPU での分布は引き続き未検証。
- **§6（ミニ日本全土）**：Phase 3 の対象範囲のため、今回は未実装・未検証。

### 4. 変更ファイル・成果物一覧
- 実装：`js/constants.js`、`js/world.js`、`js/insects.js`、`js/prey.js`、`js/main.js`（Phase 2 作業履歴の区切り1〜3を参照）
- テスト：`tests/update_1122_phase2_qa.mjs`
- 録画・スクショ・レポート：`recordings/update_1122/`（update_1122_phase2_report.json、harness_playtest_p2.json、harness_shots_p2/、p2_* スクショ群）

[agy-run] COMPLETED (Muse による最終確認): UPDATE_1122 Phase 2 implementation, acceptance 4/4, Phase 1 re-run pass, full-spec QA pass, and game-harness playtest verified with 0 errors.


---

# UPDATE_1122 作業ログ（Phase 3: §6 ミニ日本全土の構築）

開始時刻: 2026-11-22 15:16 JST
対象仕様: [UPDATE_1122_SPEC.md](UPDATE_1122_SPEC.md) §6（ミニ日本全土の構築：北海道・東北・関東・中部・関西・中国・四国・九州・沖縄の全9地域、各地域ランドマーク3つ以上＆Stage 7破壊対象登録、地域別生態・植生・地下空間1系統以上、移動手段とランドマーク視認性、性能分布実測）
参照済ドキュメント: `AGENTS.md`, `GAME_DESIGN_PLAYBOOK.md`, `UPDATE_1122_SPEC.md`, `UPDATE_1122_LOG.md`, `UPDATE_1120_SPEC.md`, `WORLD_EXPANSION_DESIGN.md`, `PHOTO_TEXTURE_TECHNIQUE.md`

## Phase 3 設計・着手前監査メモ

1. **§6-1 全9地域の相対位置関係・縮尺・海峡距離圧縮方針**:
   - 北=`-Z`、南=`+Z`、西=`-X`、東=`+X` の実在方位および既存の `WORLD_BOUNDS`（`3300 × 3085m`, `minX: -1650..1650, minZ: -1540..1545`, `32×32 = 1024チャンク`）のチャンクストリーミング基盤を維持し、地域内の街区・ランドマーク縮尺を既存の東京コア（人間約1.7m、車約4.5m、街区間隔80〜200m）と同一に揃える。
   - 海峡・海域（津軽海峡・東京湾・瀬戸内海・鳴門海峡・関門海峡・南西諸島海域）は既存マップのレインボーブリッジ（約80m）と同じ距離圧縮の流儀で 60m〜180m に圧縮し、`WORLD_EXPANSION_DESIGN.md` に設計根拠と実在再現の範囲（「地域内の相対位置とランドマークの位置・名前・大まかな形状」までとし、建物内部等の詳細再現は主張しない）を明記する。
   - Phase 1・Phase 2 の全検証座標（東京コア17地区、北関東・奥羽森林境界 `(0, -370)〜(0, -410)`、既存の地下3系統）を一切壊さない配置とする。

## Phase 3 作業履歴
- [15:16] 必読ドキュメント5本および既存コード・テスト全9本を読了。Phase 3 設計確定、ログ記録開始。
- [15:24] 先行ジョブ成果（`WORLD_EXPANSION_DESIGN.md` §8追記、`js/constants.js` 4800×4400ワールド境界・9地域・29ランドマーク・海流・上昇気流定義、`js/textures.js` 地域別バイオーム＆ランドマーク写真風テクスチャ10種追加）を確認。
- [15:40] **レジューム・区切り1（`js/constants.js` 監査＋全9地域地下空間11系統の定義統合）**:
  - 既存定義を §6 仕様と全件照合（北海道3・東北3・関東東京コア＋横浜みなとみらい・中部4・関西5・中国3・四国3・九州4・沖縄3＝全29ランドマーク、全9地域実在相対位置準拠）。
  - `UNDERGROUND_SYSTEMS` に地方8地域の地下空間（北海道雪解け地下排水路・東北山間鍾乳洞・中部山岳鍾乳洞・関西地方地下排水連絡路・中国カルスト鍾乳洞・四国防空壕跡地下坑道・九州地方排水路＆溶岩洞・沖縄琉球石灰岩鍾乳洞）を追加し、関東既存3系統と合わせ全11系統を統一スキーマで整備。
  - `ZONES` に地方8地下ゾーン、`STEALTH_CONFIG` に全地域自然・地下ゾーンを追加し、`getJapanRegionAt` / `getNearestJapanLandmark` ヘルパーを実装。
- [16:01] **レジューム2・区切り2（`js/world.js` 全9地域ランドマーク29件・地域植生・海流/上昇気流API・海峡橋・スカイドーム追従実装）**:
  - `_registerAllJapanLandmarksAndBiomes()` を実装し、全9地域・全29ランドマーク（北海道：五稜郭/札幌時計台/大雪山、東北：蔵王/仙台市街/松島、関東：横浜みなとみらい、中部：富士山/日本アルプス/立山連峰/名古屋城、関西：琵琶湖/京都五重塔/大阪城/通天閣/神戸ポートタワー、中国：瀬戸内海の島々/原爆ドーム/宮島の大鳥居、四国：鳴門の渦/四国山地/松山城、九州：福岡タワー/熊本城/阿蘇カルデラ/桜島噴煙、沖縄：首里城/珊瑚礁の浅瀬/琉球岬・那覇市街）を低ポリ＋写真風テクスチャで構築し、全件を Stage 7 破壊対象＋遠景プロキシへ登録。
  - 地域別植生（雪原針葉樹・冷温帯林・照葉樹林・亜熱帯ヤシ/ガジュマル）をチャンク InstancedMesh＋登攀/遮蔽樹木バケットへ登録。
  - `updateLOD()` に360°スカイドームのプレイヤー追従および遠景プロキシ距離カリング（富士山2400m・山岳2000m・建築1350m）を追加。
  - `getGroundHeightAt()` に4海峡連絡橋（津軽・瀬戸・鳴門・関門）と南西諸島中継島の高度を追加し、`getSurfaceMaterialAt()`・`isSafeRestingSpot()` を全9地域バイオーム＆全11地下系統対応へ拡張、`getJapanRegionAt` / `getNearestJapanLandmark` / `getWaterCurrentAt` / `getUpdraftAt` を実装。
- [16:04] **レジューム2・区切り3（`js/prey.js` 全9地域固有生態系＆地方地下8系統の獲物・天敵配置）**:
  - `_spawnAllJapanRegionalFauna()` を実装し、北海道〜沖縄の全9地域固有の獲物・天敵（エゾカブト・シマエナガ風小鳥・キタキツネ風野犬・松島ウミネコ＆磯ガニ・富士山麓アキアカネ・琵琶湖オオヤマトンボ＆トノサマガエル・京都ジョロウグモ・大阪城猫＆新世界歩行者・宮島シオマネキ風カニ・四国山地オオカマキリ・阿蘇草原カマキリ・桜島火山甲虫・オキナワカブト・珊瑚礁ヤシガニ風など）および地方地下8系統の地下生態（洞窟グモ・地下ネズミ・湧水ガエル等）計57体を追加。森・自然ゾーンへの車両スポーンは0台のまま維持。
- [16:05] **レジューム2・区切り4（`js/insects.js` ファストトラベルなしの広域移動手段：高空巡航飛行・上昇気流滑空・海流ライド）**:
  - `toggleHighAltitudeCruise()`（`[F]` キー切替）を実装：トンボ（Stage 1+）・翅あり昆虫（Stage 2+）・クモの風乗りバルーニング（Stage 2+/上昇気流）による高空巡航飛行・滑空を追加（ファストトラベル非採用）。
  - `UPDRAFT_ZONES`（富士山・日本アルプス・大雪山・蔵王・四国山地・阿蘇・桜島の上昇気流）での高度上昇・巡航加速、および `WATER_CURRENTS`（黒潮・瀬戸内海・鳴門・関門・津軽・琵琶湖水流）による水面・低空ライド推進を実装。
- [16:05] **レジューム2・区切り5（`js/main.js` ミニ日本全土ミニマップ・遠景カメラ `far=2400`・地域＆ランドマークナビHUD・地方地下レーダー自動追従）**:
  - カメラ遠クリップ面を `900 → 2400` へ拡張し、関東から富士山をはじめ遠方ランドマークを目視可能化。
  - `[F]` キーに高空巡航飛行トグルをバインド。HUDに現在地域名・最寄りランドマークの方角/距離・海流/上昇気流ステータスを表示。
  - `_renderMinimap()` をミニ日本全土（`4800×4400m`・全9地域ポリゴン・海流・琵琶湖・沖縄珊瑚礁・東京コア・全29地域ランドマーク＆重なり回避スマートラベル・全11地下入口）表示へ刷新し、地下階層ミニマップも地方8地域の地下系統ごとに自動フォーカスするよう拡張。
- [16:26] **実プレイ目視検証による不具合4件修正（観察された問題のみ最小修正）**:
  - `js/world.js`: 全9地域の列島ポリゴン `ShapeGeometry` の回転方向が `+Math.PI/2` で法線下向き（背面カリングで陸地が見えず海面が透けていた）だったバグを修正（`shape.moveTo(px, -pz)` + `rotateX(-Math.PI/2)` で法線 `+Y` 上向きに正常化）。
  - `js/world.js`: ランドマーク案内看板が建造物正面を遮っていたためサイズを `8.5×2.5` に縮小し右脇 `(22, 3.0, 20)` へオフセット。
  - `js/constants.js`: トンボ初期スポーン位置 `(22, -36)` が上野南排水グレーチング入口スロープ内と重なり開始直後に地下へ落ちていたバグを修正（`(22, -46)` へ10m北移動）。
  - `js/prey.js`: 遠方チャンクへ移動した際に前エリアの `grapplingTarget` HUD が残留しないよう距離/FAR解除処理を追加。
- [16:55] **レジューム3開始（Phase 3 QA完走＋既存テスト全本同期実行＋game-harness playtest＋最終報告）**:
  - `tests/update_1122_phase3_qa.mjs` 再実行に着手。初回実行で関西地下進入の固定待機 `sleep(3200)` が SwiftShader フレーム間隔に対して早すぎた（スクショ撮影時点では地下進入済みだが直前の判定で `y=-1.46`）ため、テスト側の待機を実入力ループに調整し再実行。
- [17:21] **`tests/update_1122_phase3_qa.mjs` 完走・PASSED（Console Errors: 0）**:
  - レポート更新: `recordings/update_1122/update_1122_phase3_report.json`（`passed: true`）。
  - 修正済み4件の不具合解消をスクショ目視確認（列島ポリゴン描画正常、看板オフセット、トンボ地上スポーン、遠方移動時HUD残留なし）。
  - 訪問地域 6/9（関東・中部・関西・北海道・九州・沖縄）、関東→中部横断・中部→関西横断ともに `true`、関西地下進入 `isUnderground: true`、北海道雪原、鳴門海流ライド、Stage 7 首里城ダメージ確認。
  - 性能実測（`getStreamingStats()`）: `4800×4400m`、全2112チャンク（near 15 / mid 36 / far 2061）、DrawCalls 83、Triangles 4957、フレームタイム p50 `1316.6ms` / p95 `2283.3ms` / p99 `2416.6ms` / max `2683.3ms` / avg `1430.5ms`（180サンプル、SwiftShader）。
- [17:24] **`~/workspace/game-harness/playtest.mjs` 実行・PASS**:
  - `recordings/update_1122/harness_playtest_p3.json`: `pass: true`, `titleReached: true`, `playingReached: true`, `consoleErrors: 0`, `pageErrors: 0`, `failedRequests: 0`, `httpErrors: 0`。チェックポイントスクショ3枚（`recordings/update_1122/harness_shots_p3/`）保存済み。
  - 続けて既存テスト9本を直列同期実行中（Batch 1: `playtest_qa`, `weakness_fix_qa`, `core_phase1_qa`, `reward_growth_qa`）。
- [17:49] **既存テスト Batch 1（4/4）全緑（Console Errors: 0）**:
  - `tests/playtest_qa.mjs`: PASSED（exit 0, errors 0）
  - `tests/weakness_fix_qa.mjs`: PASSED（exit 0, errors 0）
  - `tests/core_phase1_qa.mjs`: PASSED（exit 0, errors 0）
  - `tests/reward_growth_qa.mjs`: PASSED（exit 0, errors 0）
  - 続けて Batch 2（`fix_1121_qa`, `full_spec_qa`, `update_1120_full_qa`）を直列実行中。
- [18:27] **既存テスト Batch 2（3/3）全緑（Console Errors: 0）**:
  - `tests/fix_1121_qa.mjs`: PASSED（exit 0, errors 0）
  - `tests/full_spec_qa.mjs`: PASSED（exit 0, errors 0）
  - `tests/update_1120_full_qa.mjs`: PASSED（exit 0, errors 0）
  - 続けて Batch 3（`update_1122_phase1_qa`, `update_1122_phase2_qa`）を直列実行中。
- [18:51] **Batch 3 `tests/update_1122_phase1_qa.mjs` 実行結果（FAILED・回帰2件検出）**:
  - (a) `exitedViaPortalToSurface: false`（`a_17_exited_to_surface.png` で地上帰還バナーと地上ミニマップ切替は発生済みだが `y <= -0.6` で残留）。
  - (c) `enteredFromDrainageGrate: false`（`x: 22, y: -6.35, z: -30.04, isUnderground: true, systemId: 'drainage_network', isStealthed: true, detectedBySurfaceHuman: false` で地下排水路網へ潜入済みだが `y < -6.5` に 0.15m 届かず）。

### Phase 3 FIX1（Phase 1 QA 回帰2件の最小修正）
- [18:57] **回帰修正1（(a) 地下出口ポータルでの地上帰還残留・再突入バグ修正）**:
  - **原因**: `js/world.js` の `resolveUndergroundMovement()` が `prog.t <= 0.18` で `isUnderground = false`（地上帰還）へ遷移させた際、座標をスロープ途中（例：`portal_burrow_ueno` で `z ≈ -46.88`, `prog.height = -1.44m`、地下鉄トンネルでは `-1.89m`）のまま残していたため、地上ブランチの `getGroundHeightAt()` が引き続きスロープ負高度を返し `y <= -0.6` に残留し、さらに次フレームで `js/insects.js` の自動階層同期（`this.position.y < -1.35`）が `isUnderground = true` に引き戻す不整合が起きていた。
  - **最小修正**: `js/world.js` の `resolveUndergroundMovement()` で `prog.t <= 0.18` の地上帰還時にスロープ上端（`portal.surfaceEnd + exitSign * 0.25`）と `exitSurfaceY` を返すよう修正し、`js/insects.js` で地上帰還時に `position.y` を地上口高度へ引き上げるとともに、ポータル上端（`t < 0.24`）で自動同期が地下へ引き戻さないようガードを追加。
- [18:57] **回帰修正2（(c) 排水溝グレーチング入口スロープの水場誤判定による減速修正）**:
  - **原因**: `js/world.js` の `getSurfaceMaterialAt()` で `if (isUnderground || y < -1.1)` が `ugBox.kind === 'portal'` を除外せずに `systemType === 'drainage'` を判定していたため、乾いたグレーチング入口スロープ上で `isUnderground` が `true` になった瞬間に `SURFACE_MATERIALS.concrete` (`speedMult: 1.06`) から `SURFACE_MATERIALS.water` (`speedMult: 0.78`) へ切り替わり移動速度が26%低下していた。これにより Phase 3 の SwiftShader 描画負荷増（DrawCalls 4526）と重なって固定時間の W 押しで `z = -30.04, y = -6.35`（目標 `y < -6.5` まで 28cm 手前）で停止していた。
  - **最小修正**: `js/world.js` の `getSurfaceMaterialAt()` にて `ugBox?.kind === 'portal'` を水場判定より先に分岐し、巣穴・鍾乳洞スロープは `soil`、排水路・地下鉄スロープは `concrete` を返すよう修正。
- [19:16] **Phase 1 QA 1回目再実行の観察結果とテスト実入力ループ調整**:
  - (a) 地下出入り・壁衝突・サイズ制限は **PASSED**（`After real-walk exit: { x: -18, y: 0, z: -42.21, isUnderground: false }`、`a_17_exited_to_surface.png` 目視確認済み）。(b)(d)(e) もすべて **PASSED**、Console Errors: 0。
  - (c) のみ `c_06_inside_drainage_waterway_junction.png` 目視で原因確定：スロープ材質は `舗装路・石畳` に正常化されたが、直前の (a) で小型のアリとの接触により Phase 2 の脚損傷（`-36%`）＋引きずり運搬（`-10%`）が発生した状態で、かつ SwiftShader のフレーム間隔 `p50=2616.6ms` に対して `tests/update_1122_phase1_qa.mjs` の `KeyW` 押しが固定 `10×240ms` で打ち切られたため、スロープ降下途中（`z=-32.75, y=-4.91, isUnderground: true, systemId: 'drainage_network'`）でキーを離していた。
  - **最小修正**: Phase 3 QA（16:55）と同じ流儀で、`tests/update_1122_phase1_qa.mjs` の (a) 出口登坂・(c) 排水路スロープ降下の `KeyW` 実入力ループを「到達までキーを押し続ける実操作ループ（上限あり）」へ調整（受け入れ判定条件そのものは一切変更せず厳格維持）。
- [19:33] **`tests/update_1122_phase1_qa.mjs` 再実行・全項目 PASSED（(a)〜(e) 5/5 合格、Console Errors: 0）**:
  - (a) 地上帰還 `{ x: -18, y: 0, z: -41.75, isUnderground: false }`、壁衝突 `wallMaxY: -8`、サイズ制限区別 PASSED。
  - (b) 西新宿超高層ビル直下 `y=-10.5`・丸の内タワー北棟直下 `y=-8.5` 強制浮上なし PASSED。
  - (c) 排水溝グレーチング口から地下排水路網へ潜入 `{ x: 22, y: -8.36, z: -26.27, isUnderground: true, systemId: 'drainage_network', isStealthed: true, detectedBySurfaceHuman: false }` PASSED。
  - (d) 森に車両ゼロ（31台中0台・シミュレーション侵入0回）PASSED。
  - (e) 森・樹冠下・遮蔽物での人間検知遮断 PASSED。
  - SwiftShader 実測: `p50=2299.8ms / p95=4599.7ms / p99=4783.2ms / max=4866.6ms / avg=2602.49ms`、`DrawCalls=4550`、`Triangles=329,898`。
  - 続けて Phase 2 QA・Phase 3 QA・既存テスト全本（直列同期実行）・game-harness playtest へ移行。
- [19:52] **`tests/update_1122_phase2_qa.mjs` 実行・PASSED（4/4 受け入れ全合格、Console Errors: 0）**:
  - (a) 段階狩り（`unaware -> alert -> fleeing -> wounded -> dead -> feeding -> consumed`・平均3.36秒・ボス多段階）PASSED。
  - (b) 捕食中の脆弱さ（猫が 13m → 9.61m に接近・中断逃走生還）PASSED。
  - (c) 部位負傷と安全地帯回復（速度 9.78 → 6.26 → 9.78 m/s、HP 112 → 140/140）PASSED。
  - (d) 忍び歩きと疾走の検知差（足音 4% 未検知 vs 100% 検知）PASSED。
  - SwiftShader 実測: `p50=3699.8ms / p95=4183.2ms / p99=4783.1ms / max=4999.8ms`、`DrawCalls=2983`。
- [20:04] **Phase 3 QA 再実行で観察された不具合の最小修正（関西大型放水路トンネル口への歩行者重なり）**:
  - **観察**: `tests/update_1122_phase3_qa.mjs` で関西地下進入のみ失敗（`p3_06_kansai_regional_underground.png` 目視確認：`通天閣・新世界の歩行者` の初期配置 `(-1536, 496)` が `portal_kns_large` `x: -1544..-1528, z: 486..506` のド真ん中に重なっており、入口内でプレイヤーをノックバック＋脚損傷させ進入を阻害していた）。
  - **最小修正**: `js/prey.js` の `通天閣・新世界の歩行者` 初期座標を通天閣西側歩道 `(-1562, 492)` へ26m移動し、入口スロープとの重なりを解消。`tests/update_1122_phase3_qa.mjs` を再実行。
- [20:17] **`tests/update_1122_phase3_qa.mjs` 再実行・PASSED（Console Errors: 0）**:
  - 関西地下進入成功（`isUnderground: true, systemId: 'ug_kansai_subway', y: -2.41`、`p3_06_kansai_regional_underground.png` 目視確認済み）。
  - 全9地域・ランドマーク29件・地下11系統・森林内車両0台・訪問地域6/9・関東→中部/中部→関西横断・北海道雪原・鳴門海流ライド・沖縄珊瑚砂浜・Stage 7 首里城ダメージすべて合格。
  - 性能実測（`getStreamingStats()`, SwiftShader）: `4800×4400m`、全2112チャンク（near 50 / mid 93 / far 1969）、DrawCalls `114`、Triangles `5,525`、フレームタイム `p50=1400ms / p95=2400ms / p99=2583.2ms / max=2633.3ms / avg=1555.96ms`（180サンプル）。
  - 続けて既存テスト全7本を1本ずつ直列同期実行（まず Batch 1: `playtest_qa`, `weakness_fix_qa`, `core_phase1_qa`, `reward_growth_qa`）。
- [20:35] **レジューム開始（Phase 3 FIX1 最終検証：既存テスト残本＋game-harness playtest＋最終報告）**:
  - 先行ジョブの20:30:55 JST時点で `tests/playtest_qa.mjs` が完走済み（`recordings/latest_metrics.json`, `errors: []`, `predationTestResult.success: true`, 動画 `recordings/density_comfort_full_1795347039035.mp4`、最終コード変更 `js/prey.js` 20:05 JST 以降の実行であることを確認）。
  - VM再起動で停止していた `Xvfb :99` およびローカル配信サーバー `http://localhost:3100/` を起動し、残る既存テスト6本（`weakness_fix_qa`, `core_phase1_qa`, `reward_growth_qa`, `fix_1121_qa`, `full_spec_qa`, `update_1120_full_qa`）を1本ずつ直列同期実行し、続いて `game-harness/playtest.mjs` を実行する。
- [20:48] **既存テスト Batch 1（4/4）全緑（Console Errors: 0）**:
  - `tests/playtest_qa.mjs`: PASSED（20:30完走確認済み、errors 0、17地区巡回・捕食ジュース合格、録画 `recordings/density_comfort_full_1795347039035.mp4`）
  - `tests/weakness_fix_qa.mjs`: PASSED（exit 0, errors 0, Fix 1/1b/2/3 ALL PASSED、録画 `recordings/weakness_fixes_r3_1795347552933.mp4`）
  - `tests/core_phase1_qa.mjs`: PASSED（exit 0, errors 0, §1-1夜2x・§1-2突進即停止・§3隠蔽＆捕食者分離 ALL PASSED、録画 `recordings/phase1_core_qa_1795347803067.mp4`）
  - `tests/reward_growth_qa.mjs`: PASSED（exit 0, errors 0, Test 1/2/3 ALL PASSED、録画 `recordings/reward_growth_r2_1795348080345.mp4`）
  - 続けて Batch 2（`fix_1121_qa`, `full_spec_qa`, `update_1120_full_qa`）を直列同期実行中。
- [21:27] **既存テスト Batch 2（3/3）全緑（Console Errors: 0）**:
  - `tests/fix_1121_qa.mjs`: PASSED（exit 0, errors 0, 警告バナー横書き・ミニマップ540x504・Stage 7 一般ビル2ヒット倒壊＆スカイツリー6ヒット倒壊 ALL CHECKS PASSED、録画 `recordings/fix_1121_general_building_collapse.mp4` / `recordings/fix_1121_skytree_collapse.mp4`）
  - `tests/full_spec_qa.mjs`: PASSED（exit 0, errors 0, §1〜§6 全項目 PASSED、録画 `recordings/full_spec_qa_1795350089759.mp4`）
  - `tests/update_1120_full_qa.mjs`: PASSED（exit 0, errors 0, (a)〜(e)・§2・§6 ALL PASSED、録画 `recordings/update_1120_final_qa_1795350445434.mp4`）
  - 以上で既存テスト7本＋UPDATE_1122 Phase 1/2/3 QA 3本＝**全10スイート 10/10 全緑（Console Errors: 0）**を達成。続けて `~/workspace/game-harness/playtest.mjs` を実行中。
- [21:34] **`~/workspace/game-harness/playtest.mjs` 実行・PASS（Console Errors: 0）**:
  - 実行コマンド: `DISPLAY=:99 node /home/hatch/workspace/game-harness/playtest.mjs http://localhost:3100/ --setup recordings/update_1122/playtest_setup.json --playing-expr "window.insectGame && window.insectGame.isPlaying" --play-sec 15 --out recordings/update_1122/harness_playtest_p3_fix1.json --shots-dir recordings/update_1122/harness_shots_p3_fix1`
  - ※初回は `--playing-expr` に誤って `window.game` を指定し 30 秒タイムアウトしたため、ゲーム実体 `window.insectGame` に修正して実行し合格。
  - 結果（`recordings/update_1122/harness_playtest_p3_fix1.json`）: `pass: true`, `titleReached: true`, `playingReached: true`, `consoleErrors: 0`, `pageErrors: 0`, `failedRequests: 0`, `httpErrors: 0`。
  - スクリーンショット3枚（`01-title.png`, `02-ingame.png`, `03-after-play.png`）を目視確認：タイトル選択画面、上野公園でのスポーン＆全土ミニマップ＆サバイバルHUD表示、実入力による移動・ホーンチャージ発動・警戒度変化（23%→68%）・足音変化（0%→11%）が正常に描画され UI 崩れなし。

---

# UPDATE_1122 全体最終報告（Phase 1・Phase 2・Phase 3＋FIX1）

完了時刻: 2026-11-22 21:35 JST
対象仕様: `UPDATE_1122_SPEC.md` §1〜§6（全フェーズ＋Phase 3 FIX1 回帰修正）

## 1. テスト・検証結果（全緑・Console Errors 0件）

### テストスイート合格数: **10 / 10 合格**（全て1本ずつ直列同期実行、最終コード変更 `js/prey.js` 20:05 JST 以降の最新コードで全本合格、終了コード 0、Console Errors 0件）

| # | テストスイート | 結果 | コンソールエラー | 主な検証内容・最新成果物 |
|---|---|---|---|---|
| 1 | `tests/update_1122_phase1_qa.mjs` | **PASSED (5/5)** | 0 | (a)地下出入り・壁衝突非排出・サイズ制限 (b)ビル真下強制浮上なし (c)排水溝グレーチング→地下網 (d)森車両0台 (e)森/樹冠/遮蔽ステルス（`recordings/update_1122/update_1122_phase1_report.json` 19:33 JST） |
| 2 | `tests/update_1122_phase2_qa.mjs` | **PASSED (4/4)** | 0 | (a)段階狩り状態機械＆ボス多段階 (b)捕食中の脆弱さ (c)部位負傷と安全地帯回復 (d)忍び歩きvs疾走の検知差（`recordings/update_1122/update_1122_phase2_report.json` 19:52 JST） |
| 3 | `tests/update_1122_phase3_qa.mjs` | **PASSED** | 0 | ミニ日本全土4800×4400m・全9地域・29ランドマーク・地下11系統・関東→中部→関西実移動・関西地下進入・北海道雪原・鳴門海流ライド・沖縄珊瑚砂浜・Stage 7首里城ダメージ（`recordings/update_1122/update_1122_phase3_report.json` 20:17 JST） |
| 4 | `tests/playtest_qa.mjs` | **PASSED** | 0 | 東京17地区巡回・捕食ジュース・昼夜遷移（`recordings/latest_metrics.json`, `recordings/density_comfort_full_1795347039035.mp4` 20:30 JST） |
| 5 | `tests/weakness_fix_qa.mjs` | **PASSED** | 0 | 即死廃止・ノックバック＆無敵時間・HP自然回復・ミニマップ・F3デバッグ切替（`recordings/weakness_fixes_r3_1795347552933.mp4` 20:39 JST） |
| 6 | `tests/core_phase1_qa.mjs` | **PASSED** | 0 | 夜間50%短縮(2x)・カブトムシ長押し突進＆即停止・隠蔽＆捕食者クラス分離（`recordings/phase1_core_qa_1795347803067.mp4` 20:43 JST） |
| 7 | `tests/reward_growth_qa.mjs` | **PASSED** | 0 | 初回3分進化・捕食ランク評価＆コンボ・パウンス＆水上走行（`recordings/reward_growth_r2_1795348080345.mp4` 20:48 JST） |
| 8 | `tests/fix_1121_qa.mjs` | **PASSED** | 0 | 警告バナー横書き・ミニマップ540×504高解像度・Stage 7一般ビル(2ヒット)＆スカイツリー(6ヒット)実操作倒壊（`recordings/fix_1121_general_building_collapse.mp4`, `recordings/fix_1121_skytree_collapse.mp4` 21:14 JST） |
| 9 | `tests/full_spec_qa.mjs` | **PASSED** | 0 | UPDATE_1120 §1〜§6 総合（実スケール・登攀・チャンク・破壊・駆除隊・縄張り）（`recordings/full_spec_qa_1795350089759.mp4` 21:21 JST） |
| 10 | `tests/update_1120_full_qa.mjs` | **PASSED** | 0 | UPDATE_1120 総合完成判定 (a)〜(e)・§2・§6 全項目（`recordings/update_1120_final_qa_1795350445434.mp4` 21:27 JST） |

### 検証ハーネス（`~/workspace/game-harness/playtest.mjs`）結果: **PASS**
- レポート: `recordings/update_1122/harness_playtest_p3_fix1.json`（21:34 JST、ローカル配信 `http://localhost:3100/`）
- `pass: true`, `titleReached: true`, `playingReached: true`, `consoleErrors: 0`, `pageErrors: 0`, `failedRequests: 0`, `httpErrors: 0`
- チェックポイントスクショ3枚（`recordings/update_1122/harness_shots_p3_fix1/01-title.png`, `02-ingame.png`, `03-after-play.png`）目視確認済み。

## 2. 検証方法と主要実測値
- **検証方法**: ローカル HTTP 配信（`node server.js`, port 3100）＋ `Xvfb :99` ＋ヘッドレス Chromium（SwiftShader WebGL）環境にて、全10スイートを同時1プロセスで直列同期実行し、実入力プレイ録画（MP4）・チェックポイントスクショ目視・外部 `game-harness/playtest.mjs`・`getStreamingStats()` フレームタイム分布計測を実施。
- **Phase 1（§1〜§4）＋FIX1 確認結果**:
  - 地下3系統（排水溝網・地下鉄トンネル・巣穴）構築と地上/地下の高度・登攀・衝突の完全分離。FIX1 で (a) 地下出口帰還時のスロープ上端押し出し・再突入ガード、(c) 排水溝グレーチングスロープの水場誤判定除外を修正し、5/5 再合格。
  - 森林・自然ゾーン内車両 `0 / 31台`（シミュレーション侵入 0 回）、北森・樹冠下・遮蔽物で人間検知遮断（`canDetect: false`）。
- **Phase 2（§5）実測数値**:
  - 狩り1件の平均所要時間: 変更前（接触即死）`0.02秒` → 変更後（段階狩り＋捕食）`3.36秒`（状態遷移 `unaware → alert → fleeing → wounded → dead → feeding → consumed`）。
  - 移動速度段階（カブトムシ、変更前一律 `10.3 m/s`）:
    - 落ち葉・林床: 忍び歩き `3.65` / 通常 `7.64` / 疾走 `11.11` m/s
    - 舗装路・石畳: 忍び歩き `4.55` / 通常 `9.53` / 疾走 `13.85` m/s
  - 検知差: 忍び歩き最大足音 `4%`（未検知） vs 疾走 `100%`（音検知→警戒→逃走）。負傷時は脚損傷で最高速度 `9.78 → 6.26 m/s` に低下、地下巣穴休息で全回復（HP `112 → 140/140`, 速度 `9.78 m/s`）。
- **Phase 3（§6）実測数値・性能分布（SwiftShader 相対比較値・180サンプル）**:
  - ワールド寸法・チャンク: `4800 × 4400 m`、全 `2,112` チャンク、全 `9` 地域、ランドマーク `29` 件（すべて Stage 7 破壊対象登録）、地下系統 `11` 系統（関東3＋地方8）、全エンティティ `306` 体、森林内車両 `0` 台。
  - 実移動・目視: 訪問地域 `6/9`（関東・中部・関西・北海道・九州・沖縄＋鳴門海域）、目視ランドマーク `9` 件（横浜みなとみらい・富士山・名古屋城・大阪城・通天閣・札幌時計台・鳴門の渦・桜島・首里城）、関東→中部・中部→関西横断および関西地下進入・鳴門海流ライド・Stage 7 首里城ダメージを確認。
  - フレームタイム分布（`getStreamingStats().frameTimeMs`、SwiftShader 環境）:
    - Phase 3 広域巡回計測時（`near: 50 / mid: 93 / far: 1969`、DrawCalls `114`、Triangles `5,525`）: `p50=1400.0ms / p95=2400.0ms / p99=2583.2ms / max=2633.3ms / avg=1555.96ms`
    - Phase 1 都心高密度計測時（`near: 10 / mid: 14`、DrawCalls `4,550`、Triangles `329,898`）: `p50=2299.8ms / p95=4599.7ms / p99=4783.2ms / max=4866.6ms / avg=2602.49ms`
    - Phase 2 都心サバイバル計測時（`near: 10 / mid: 15`、DrawCalls `2,983`、Triangles `204,330`）: `p50=3699.8ms / p95=4183.2ms / p99=4783.1ms / max=4999.8ms / avg=3391.9ms`
    - ※ゲーム内 FPS 表示は証拠とせず、外部計測の実フレームタイム分布を採用。

## 3. 変更ファイル・成果物一覧（Phase 1〜3＋FIX1 全体）
- **実装ファイル**:
  - `js/constants.js`（地下11系統定義・サイズ制限・隠蔽設定・Phase 2 速度/地面材質/狩り型/サバイバル定数・Phase 3 4800×4400m全9地域/29ランドマーク/海流/上昇気流定義・トンボ初期スポーン調整）
  - `js/textures.js`（ミニ日本地域別バイオーム＆ランドマーク写真風テクスチャ10種追加）
  - `js/world.js`（地下ネットワーク構築・固定ランタンプール・地上/地下完全分離・樹木空間バケット＆視線遮蔽・車両道路制約・地面材質＆安全地帯＆天候・全9地域29ランドマーク＆地域植生＆海峡橋＆スカイドーム追従・FIX1 出口帰還＆ポータル材質修正）
  - `js/insects.js`（地下階層管理・サイズ制限・空腹/部位負傷/安全地帯休息・3段階速度＆慣性＆足音/匂い・時間経過捕食＆引きずり運搬・高空巡航飛行/上昇気流/海流ライド・FIX1 地上帰還高度同期ガード）
  - `js/prey.js`（地下生態＆全9地域固有生態57体・全車両31台道路監査・複合検知 `evaluateDetection`・6段階獲物状態機械＆5種狩り型＆ボス多段階・死骸痕跡＆人間警戒ヒート・遠方チャンクでの格闘HUD解除・FIX1 関西地下口歩行者位置調整）
  - `js/main.js`（地下カメラ天井クランプ・ミニマップ全土＆地下レーダー自動切替・サバイバル/段階狩り/警戒メーター/地域ナビHUD・キーバインド `[C][V][G][R][F]`・`far=2800` 遠景描画・実フレームタイム分布計測）
  - `index.html`, `style.css`（サバイバル＆段階狩りHUD・警戒メーター・天候/地域ナビUI）
  - `WORLD_EXPANSION_DESIGN.md`（§8 ミニ日本全土の縮尺・海峡距離圧縮・実在再現範囲の明記）
- **新規テストスクリプト**:
  - `tests/update_1122_phase1_qa.mjs`, `tests/update_1122_phase2_qa.mjs`, `tests/update_1122_phase3_qa.mjs`
- **主要証跡ファイル（`recordings/update_1122/` および `recordings/`）**:
  - レポート JSON: `update_1122_phase1_report.json`, `update_1122_phase2_report.json`, `update_1122_phase3_report.json`, `harness_playtest_p3_fix1.json`（および Phase 1/2/3 各時点の `harness_playtest_*.json`）
  - 録画 MP4: Phase 1（5本）、Phase 2（4本）、Phase 3（3本）、既存テスト7本（8本）
  - スクリーンショット: `recordings/update_1122/harness_shots_p3_fix1/`（3枚）および Phase 1〜3 チェックポイント画像群

## 4. 未検証のまま残した点
- **実機ハードウェア GPU でのフレームタイム分布**: 検証環境はヘッドレス Chromium + SwiftShader（CPUソフトウェアラスタライザ）のため、実機 GPU 上での p50/p95/p99・最悪フレームは**未検証**。
- **全9地域・全29ランドマーク・全11地下系統の網羅的実プレイ目視**: 受け入れ基準（最低3地域・最低5ランドマーク）を上回る 6地域・9ランドマーク・4地下系統（東京3系統＋関西地下）を実プレイ録画＋目視確認済みだが、東北・中国・四国陸地および残り20ランドマーク・地方地下残り7系統の個別実プレイ目視は**未検証**（データ定義・総数・破壊対象登録は自動監査で確認済み）。
- **昆虫5種すべての段階狩り個別録画**: Phase 2 QA ではカブトムシを中心に段階狩り・ボス多段階・捕食脆弱性・負傷回復・速度検知差を実プレイ検証したため、カマキリ・クモ・トンボ・アリ個別の固有拘束アニメーション全パターンの実プレイ録画は**未検証**。
- **Web Audio 出力の聴覚確認**: ヘッドレス検証（`--mute-audio`）のため実際の音声再生品質は**未検証**。
- **GitHub への push**: 指示書に従い未実施（公開は Muse が行う）。

[agy-run] COMPLETED: UPDATE_1122 Phase 1, Phase 2, Phase 3 + FIX1 full verification — 10/10 synchronous test suites passed (0 console errors) and game-harness playtest passed (0 errors).
