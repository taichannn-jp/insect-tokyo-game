#!/usr/bin/env python3
"""店と住まいの正面写真を作り、ゲームで使う1枚の絵(アトラス)と目録にまとめる。

写真はこのMacで動く画像生成モデル Z-Image-Turbo(Apache 2.0)で作る。看板の日本語は後から書き込む。
使い方:
  <mfluxを入れた仮想環境>/bin/python tools/gen_facades.py generate <作業フォルダ>   # 写真を作る(作り済みは飛ばす)
  <同上> tools/gen_facades.py pack <作業フォルダ>                                  # assets/facades/ にまとめる
店を増やす時は SHOPS に1行足して、generate と pack をやり直す。コードは書き換えなくてよい。
"""
import json
import random
import sys
import time
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont

MODEL = "mflux-community/z-image-turbo-mflux-q4"
GEN_W, GEN_H, STEPS = 640, 480, 6  # M4(24GB)で1枚1分半ほど
TILE_W, TILE_H = 512, 384
COLS, ROWS = 4, 4
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "facades"
FONT = "/System/Library/Fonts/ヒラギノ角ゴシック W7.ttc"
FONT_M = "/System/Library/Fonts/ヒラギノ明朝 ProN.ttc"

STYLE = ("Straight-on flat orthographic photograph of {what}, the whole facade fills the frame edge to edge, "
         "camera perfectly perpendicular to the wall, no sky, no road, no people, no vehicles, soft overcast daylight, "
         "photorealistic, sharp detail, ordinary Tokyo side street.")
# 上の階は1階分だけを大きく写す(何階分も写ると、貼った時に窓が潰れる)
CLOSE = ("Close-up straight-on flat photograph taken from very near, showing exactly one single storey and only about four meters of wall, "
         "large windows filling most of the frame, {what}, no other floors above or below, camera perfectly perpendicular, "
         "soft overcast daylight, photorealistic, sharp detail.")
SHOP = "one small Japanese {kind} storefront at street level, a plain empty band of wall above the entrance, {detail}"

# (id, 看板の文字, 看板の地の色, 文字の色, 書体, 何の店か, 見た目)
SHOPS = [
    ("flower", "花のあかね", "#1f5c49", "#f4f1e6", FONT_M, "flower shop", "glass sliding doors, buckets of colorful flowers, striped awning"),
    ("pharmacy", "ほりうち薬局", "#f4f4f0", "#c0262c", FONT, "pharmacy drugstore", "bright fluorescent interior, shelves of medicine boxes, frog mascot statue, glass doors"),
    ("ramen", "麺屋 北斗", "#8f1d18", "#ffe9a8", FONT, "ramen restaurant", "red noren curtain, wooden sliding door, paper lantern, food sample display case, ticket machine"),
    ("izakaya", "酒処 ひょうたん", "#2a1d14", "#f3d9a0", FONT_M, "izakaya pub", "dark wooden lattice front, indigo noren curtain, red paper lanterns, beer crates"),
    ("bakery", "こむぎパン工房", "#7a4a22", "#fff3da", FONT_M, "bakery", "large window showing bread on wooden shelves, warm interior light, chalkboard menu"),
    ("cafe", "喫茶 ルパン", "#3b2a20", "#e8c98a", FONT_M, "old retro coffee shop kissaten", "brown tiles, stained wood door, window with lace curtain, potted plants"),
    ("books", "文栄堂書店", "#1c3b6e", "#ffffff", FONT_M, "used bookstore", "open front, stacks of books and magazine racks outside, shelves inside"),
    ("hyakuen", "百円ひろば", "#d92b2b", "#ffffff", FONT, "one hundred yen discount shop", "open front crammed with colorful household goods, baskets, hanging items"),
    ("konbini", "コンビニ まいど", "#ffffff", "#1a7f4b", FONT, "convenience store", "full glass front, bright interior, magazine rack, drink coolers, automatic door"),
    ("tobacco", "たばこ 中村", "#2f6b3a", "#ffffff", FONT, "tiny tobacco stand", "small sliding service window, vending machine, old tiles"),
    ("barber", "理容サトウ", "#20407a", "#ffffff", FONT, "barber shop", "striped barber pole, large window with chairs inside, white tiles"),
    ("salon", "hair salon MORI", "#e9e2d8", "#3a3a3a", FONT_M, "modern hair salon", "minimal white front, large glass window, olive tree in pot"),
    ("laundry", "白洋クリーニング", "#2b6fb5", "#ffffff", FONT, "dry cleaning shop", "glass door, racks of hanging shirts in plastic covers, counter"),
    ("greengrocer", "八百辰", "#2c5e2e", "#fff6c9", FONT, "greengrocer", "open front with wooden crates of vegetables and fruit, handwritten price cards, hanging basket"),
    ("fish", "魚政", "#123a5c", "#ffffff", FONT_M, "fish monger shop", "open front with ice display of fresh fish, blue awning, styrofoam boxes"),
    ("meat", "肉のたかはし", "#9c2420", "#ffffff", FONT, "butcher shop", "glass meat display counter, fried croquette tray, red awning"),
    ("wagashi", "和菓子 松月", "#efe6d2", "#3c2a1a", FONT_M, "traditional Japanese sweets shop", "white noren curtain, wooden front, display case of sweets, bamboo"),
    ("tofu", "豆腐の山口屋", "#3f6f62", "#f7f3e8", FONT_M, "tofu shop", "stainless water tank, sliding glass doors, weathered tiles, simple awning"),
    ("liquor", "酒の丸正", "#5a3b1e", "#f7e3b0", FONT_M, "liquor shop", "sake bottles in window, stacked beer crates, vending machine"),
    ("bicycle", "サイクル吉田", "#e0a81c", "#1d1d1d", FONT, "bicycle repair shop", "open garage front, bicycles hanging and parked, tools on wall"),
    ("denki", "でんきのオオタ", "#1f7a8c", "#ffffff", FONT, "small family electronics shop", "window with fans, rice cookers and televisions, faded posters"),
    ("fashion", "洋装 ミドリ", "#6d2c5a", "#ffffff", FONT_M, "old ladies clothing boutique", "mannequins and racks of blouses, sale cards, awning"),
    ("shoes", "靴のアベ", "#414a58", "#ffffff", FONT, "shoe store", "open front with tiered shelves of shoes and sandals"),
    ("glasses", "メガネの林", "#e8eef2", "#1d4e89", FONT, "optician", "clean glass front, rows of eyeglass frames on lit shelves"),
    ("toys", "おもちゃのくま", "#f2b705", "#b3201b", FONT, "old toy store", "window full of boxed toys, capsule toy vending machines outside"),
    ("souvenir", "福招き堂", "#8a1c1c", "#ffd86b", FONT_M, "Japanese souvenir shop", "fully open front, red daruma dolls, maneki neko lucky cats, folding fans and wind chimes on wooden shelves, warm lights"),
    ("soba", "手打そば 藪下", "#20201c", "#efe7d0", FONT_M, "soba noodle restaurant", "black wooden front, white noren curtain, bamboo screen, stone step"),
    ("sushi", "鮨 はま田", "#e9dfc8", "#1d1d1d", FONT_M, "sushi restaurant", "light wood lattice, short white noren, small lamp, potted bamboo"),
    ("curry", "カレーの象", "#c8641e", "#fff7e0", FONT, "curry restaurant", "colorful front, menu photo boards, glass door, plastic food samples"),
    ("yakiniku", "炭火焼肉 牛若", "#1a1a1a", "#ff8a3d", FONT, "yakiniku barbecue restaurant", "black front, red lanterns, exhaust duct, menu stand"),
    ("dental", "いとう歯科", "#ffffff", "#2a8f9e", FONT, "dental clinic", "frosted glass doors, white clean wall, ramp and handrail, small plants"),
    ("estate", "駅前不動産", "#1e5631", "#ffffff", FONT, "real estate agency", "window covered with property floor plan flyers, glass door"),
    ("juku", "進学塾 明光台", "#0f4c81", "#ffd94a", FONT, "cram school", "glass front with posted exam results, bicycles stand empty, fluorescent light"),
    ("arcade", "GAME 流星", "#2b1055", "#7df9ff", FONT, "small game arcade", "claw crane machines with plush toys, neon lights, open front"),
    ("karaoke", "カラオケ歌丸", "#d81b60", "#ffffff", FONT, "karaoke parlor entrance", "bright signs, price board, glass automatic door, stairs"),
    ("vintage", "古着屋 RETRO", "#40513b", "#e9dcc3", FONT_M, "vintage clothing store", "racks of denim and jackets outside, weathered wood, hanging bulbs"),
    ("stationery", "文具 こばやし", "#2f5597", "#ffffff", FONT, "stationery shop", "window with notebooks and pens, rotating postcard rack"),
    ("shutter1", "", "#7d8288", "#ffffff", FONT, "closed shop", "rusty grey metal roller shutter pulled down, mailbox, peeling paint, potted plant"),
    ("shutter2", "山本商店", "#9a8f80", "#4a3c2c", FONT_M, "closed old shop", "brown metal roller shutter pulled down, faded wall, gas meter, pipes, stacked crates"),
    ("vacant", "テナント募集 03-0000-0000", "#e8e4da", "#c0262c", FONT, "vacant empty shop", "dark empty glass windows with paper notices, dust, concrete floor inside"),
]

# 2階より上
UPPER = [
    "one floor of a Japanese apartment building: a concrete balcony with metal railing, laundry hanging, futon, sliding glass door, air conditioner unit",
    "one floor of a Japanese apartment building: white tiled balcony wall, frosted partition, potted plants, sliding windows with curtains",
    "one floor of an old Japanese apartment: rusty iron balcony, satellite dish, two sliding windows, stained mortar",
    "one floor of a beige tiled Japanese condominium wall with two aluminium sliding windows and small air conditioner units",
    "one floor of a brown tiled Japanese condominium wall with windows and narrow balcony",
    "upper floor of an old Japanese shop house: cream mortar wall, one wide wooden framed window with curtain, drain pipe, cables",
    "upper floor of a Japanese house: grey siding wall with one aluminium window with bars and a small hood vent",
    "upper floor of an old wooden Japanese house: dark weathered wood boards, paper screen window with wooden lattice",
    "one floor of a modern office building glass curtain wall with thin metal frames, blinds behind glass",
    "one floor of a concrete office building with a row of horizontal windows and blinds",
    "one floor of a red brick building with two tall white framed windows",
    "one floor of a white painted office building with square windows and exterior pipes",
    "upper floor wall made of blue corrugated metal sheet with a small window, rust stains",
    "one floor of a Japanese mansion: exposed concrete wall with two dark windows and a slatted balcony screen",
    "upper floor of a Japanese building with a large wall and small frosted bathroom windows, gas water heater, ducts",
    "one floor of a pastel pink Japanese apartment with arched windows and small iron balconies",
]

# 1階が住まい
HOUSE = [
    "ground floor of a Japanese detached house: entrance door with small roof, intercom, nameplate, potted plants",
    "ground floor of a Japanese house: concrete block wall with metal gate, shrubs behind",
    "ground floor of a Japanese house with a closed garage shutter and a side door, meter boxes",
    "ground floor of an old Japanese wooden house: sliding lattice door, wooden wall, many plant pots",
    "ground floor of a Japanese apartment entrance: glass door, rows of mailboxes, tiled wall",
    "ground floor of a modern Japanese house: dark siding, narrow vertical window, wooden slat door",
    "ground floor of a Japanese house: beige mortar wall, two small barred windows, air conditioner outdoor unit, pipes",
    "ground floor side wall of a Japanese building: electric meters, gas meters, drain pipes, small frosted window, weeds",
]


def jobs():
    out = []
    for s in SHOPS:
        out.append((f"shop_{s[0]}", STYLE.format(what=SHOP.format(kind=s[5], detail=s[6]))))
    for i, what in enumerate(UPPER):
        out.append((f"upper_{i:02d}", CLOSE.format(what=what)))
    for i, what in enumerate(HOUSE):
        out.append((f"house_{i:02d}", STYLE.format(what=what)))
    # 途中で pack しても街がそろうように、店・上の階・住まいを混ぜた順に作る
    kinds = {k: [j for j in out if j[0].startswith(k)] for k in ("shop_", "upper_", "house_")}
    mixed = []
    while any(kinds.values()):
        for k, n in (("shop_", 4), ("upper_", 2), ("house_", 1)):
            mixed += kinds[k][:n]
            del kinds[k][:n]
    return mixed


def generate(work: Path):
    work.mkdir(parents=True, exist_ok=True)
    todo = [(n, p) for n, p in jobs() if not (work / f"{n}.png").exists()]
    if not todo:
        return
    from mflux.models.common.config.model_config import ModelConfig
    from mflux.models.z_image.variants.z_image import ZImage

    model = ZImage(model_config=ModelConfig.z_image_turbo(), model_path=MODEL)
    for k, (name, prompt) in enumerate(todo):
        t = time.time()
        image = model.generate_image(seed=1000 + sum(map(ord, name)), prompt=prompt, width=GEN_W, height=GEN_H, num_inference_steps=STEPS)
        image.save(path=work / f"{name}.png")
        print(f"{k + 1}/{len(todo)} {name} {time.time() - t:.0f}s", flush=True)


def sign(img: Image.Image, text: str, bg: str, fg: str, font_path: str, seed: int) -> Image.Image:
    """写真の上の帯に、汚れと影のある看板を書き込む"""
    w, h = img.size
    top, height = int(h * 0.035), int(h * 0.165)
    left, right = int(w * 0.035), int(w * 0.965)
    # 下の写真の凹凸を薄く移して、貼り紙のように浮かないようにする
    under = img.crop((left, top, right, top + height)).convert("L").filter(ImageFilter.GaussianBlur(0.6))
    grain = Image.merge("RGB", [under.point(lambda v: 205 + v // 5)] * 3)
    board = ImageChops.multiply(Image.new("RGB", under.size, bg), grain)
    d = ImageDraw.Draw(board)
    if text:
        size = int(height * 0.66)
        font = ImageFont.truetype(font_path, size)
        while d.textlength(text, font=font) > board.width * 0.9:
            size -= 2
            font = ImageFont.truetype(font_path, size)
        d.text((board.width / 2, board.height / 2), text, font=font, fill=fg, anchor="mm")
    d.rectangle((0, 0, board.width - 1, board.height - 1), outline="#3a3a36", width=2)
    rnd = random.Random(seed)
    # 雨だれの汚れは、うっすら乗せる
    streak = board.copy()
    s = ImageDraw.Draw(streak)
    for _ in range(9):
        x = rnd.randrange(board.width)
        s.line((x, 0, x + rnd.randrange(-2, 3), rnd.randrange(6, height // 2 + 8)), fill=(90, 82, 70), width=2)
    board = Image.blend(board, streak.filter(ImageFilter.GaussianBlur(1.2)), 0.3)
    board = Image.blend(board, ImageEnhance.Brightness(board).enhance(0.93), 0.5)
    shadow = img.crop((left, top + height, right, top + height + 7))
    img.paste(ImageEnhance.Brightness(shadow).enhance(0.55), (left, top + height))
    img.paste(board, (left, top))
    return img


def grade(img: Image.Image) -> Image.Image:
    """全部の写真の明るさと彩度をそろえる(ばらつくと安っぽく見える)"""
    stat = sorted(img.convert("L").resize((64, 48)).getdata())
    median = stat[len(stat) // 2] or 1
    img = ImageEnhance.Brightness(img).enhance(min(1.45, max(0.8, 130 / median)))
    return ImageEnhance.Color(img).enhance(0.94)


def night(img: Image.Image, kind: str, seed: int) -> Image.Image:
    """夜に光る所。店は中の明かり、住まいは暗い窓のいくつか"""
    if kind == "shop":
        lit = img.point(lambda v: max(0, v - 40))
        mask = Image.new("L", img.size, 0)
        ImageDraw.Draw(mask).rectangle((0, int(img.height * 0.24), img.width, img.height), fill=210)
        return Image.composite(lit, Image.new("RGB", img.size), mask.filter(ImageFilter.GaussianBlur(10)))
    dark = img.convert("L").point(lambda v: 255 if v < 72 else 0).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(5))
    rnd = random.Random(seed)
    on = Image.new("L", img.size, 0)
    d = ImageDraw.Draw(on)
    for i in range(3):
        for j in range(2):
            if rnd.random() < 0.4:
                d.rectangle((i * img.width // 3, j * img.height // 2, (i + 1) * img.width // 3, (j + 1) * img.height // 2), fill=255)
    return Image.composite(Image.new("RGB", img.size, "#ffcf8a"), Image.new("RGB", img.size), ImageChops.multiply(dark, on))


def pack(work: Path):
    OUT.mkdir(parents=True, exist_ok=True)
    groups = {
        "shop": [(f"shop_{s[0]}", s) for s in SHOPS],
        "upper": [(f"upper_{i:02d}", None) for i in range(len(UPPER))],
        "house": [(f"house_{i:02d}", None) for i in range(len(HOUSE))],
    }
    manifest = {"cols": COLS, "rows": ROWS, "model": MODEL, "pages": [], "shop": [], "upper": [], "house": []}
    slot, page, glow = COLS * ROWS, None, None

    def flush():
        if page is None:
            return
        n = len(manifest["pages"])
        page.save(OUT / f"page{n}.webp", quality=80, method=6)
        glow.resize((glow.width // 2, glow.height // 2)).save(OUT / f"page{n}_night.webp", quality=60, method=6)
        manifest["pages"].append(f"page{n}")

    for kind, items in groups.items():
        for name, shop in items:
            path = work / f"{name}.png"
            if not path.exists():
                print("まだ無い:", name)
                continue
            if slot == COLS * ROWS:
                flush()
                page = Image.new("RGB", (COLS * TILE_W, ROWS * TILE_H), "#777")
                glow = Image.new("RGB", page.size)
                slot = 0
            img = grade(Image.open(path).convert("RGB").resize((TILE_W, TILE_H), Image.LANCZOS))
            seed = sum(map(ord, name))
            if shop:
                img = sign(img, shop[1], shop[2], shop[3], shop[4], seed)
            x, y = (slot % COLS) * TILE_W, (slot // COLS) * TILE_H
            page.paste(img, (x, y))
            glow.paste(night(img, kind, seed), (x, y))
            entry = {"id": name, "page": len(manifest["pages"]), "slot": slot, "name": shop[1] if shop else ""}
            if shop:
                entry.update(bg=shop[2], fg=shop[3])
            manifest[kind].append(entry)
            slot += 1
    flush()
    (OUT / "facades.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")
    print({k: len(manifest[k]) for k in ("shop", "upper", "house")}, "pages", len(manifest["pages"]))


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in ("generate", "pack"):
        sys.exit(__doc__)
    (generate if sys.argv[1] == "generate" else pack)(Path(sys.argv[2]))
