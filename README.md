

## 地図データ

遊ぶ世界は、実際の地図を自分の周りだけ読み込んで建てています。インターネット接続が必要です。

- 日本の地図・空中写真・標高・住所検索: [国土地理院](https://maps.gsi.go.jp/development/ichiran.html)
- 海外の地図: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors / [OpenFreeMap](https://openfreemap.org/)
- 海外の標高: [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)

以前の作り物の街は、URLの末尾に `?map=classic` を付けると遊べます。

## 虫の目線で遊ぶ

実寸の地図の上で、主人公の周りだけを虫の大きさで細かく作っています。側溝の中、換気扇や室外機の上、花の上、開いた店の中へ行けます。初めて着いた場所は発見帖に記録されます。人の足音が近づいたら、側溝か壁へ逃げてください。

## 素材

- 店と住まいの正面写真: 画像生成モデル [Z-Image-Turbo](https://huggingface.co/Tongyi-MAI/Z-Image-Turbo)(Apache 2.0)で、このゲーム用に作りました。実在の店ではありません。作り直しは `tools/gen_facades.py`
- アスファルト、コンクリート、土の質感: [Poly Haven](https://polyhaven.com/)(CC0)の asphalt_02、concrete_floor_02、brown_mud_leaves_01
- 苔、落ち葉、樹皮、葉の質感: Squirrel View の素材(MIT License, Copyright (c) 2026 Zambrini)。全文は `assets/micro/LICENSE-squirrel-view.txt`

公開前の確認は `node tools/qa_world.mjs` で行います。

