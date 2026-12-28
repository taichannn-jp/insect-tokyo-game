// 食べられた人の人生。章ごとに「見出し・語り・撮り方」を持つ。組み合わせで一人ずつ違う話になる。
// 語りはすべて決まった文なので、tools/build_voices.mjs で先に音声を作れる。
// 撮り方: "セット 配置 しぐさ 小道具 時間 天気" を空白で区切る。無い所は -
//   配置: solo pair side group child walk run kids
// ほかのモジュールを読み込まない(v9people から読むため)

const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const pick = (list, n) => list[Math.floor(hash(n) * list.length) % list.length];
const pickN = (list, n, count) => {
  const rest = [...list];
  const out = [];
  for (let i = 0; i < count && rest.length; i++) out.push(rest.splice(Math.floor(hash(n + i * 7.3) * rest.length), 1)[0]);
  return out;
};
const rows = (text) => text.trim().split('\n').map((l) => l.split('|'));

/* ── はじめの紹介(どんな人か) ── */
export const INTROS = rows(`
靴の音|歩くのが速くて、いつも少し前を行く人だった。|street walk walk bag day -
笑い声|笑い声が大きくて、遠くからでも居場所が分かった。|cafe pair sittalk cup dusk -
朝の人|誰よりも早く起きて、窓を開けるのが好きだった。|apartment solo stand - dawn -
聞き役|自分の話より、人の話を聞く時間のほうが長かった。|cafe pair sit cup day -
傘|忘れ物の多い人で、傘は三本目だった。|busstop solo stand umbrella day rain
歌|考えごとをしながら、気づくと鼻歌が出ていた。|riverside walk walk - dusk -
几帳面|靴は必ず、つま先をそろえて脱いだ。|apartment solo crouch - night -
心配性|出かける前に、鍵を二度確かめる人だった。|street solo stand bag dawn -
甘党|疲れた日は、決まって甘いものを二つ買った。|shopfront solo stand bread dusk -
写真|空がきれいだと、立ち止まって写真を撮った。|rooftop solo lookUp camera dusk -
猫舌|猫舌のくせに、熱い汁物ばかり頼んでいた。|shop solo sit cup night -
手紙|大事なことは、手書きで伝える人だった。|apartment solo type letter night -
世話焼き|困っている人を見ると、声をかけずにいられなかった。|station pair talk bag day -
無口|口数は少ないが、約束は一度も破らなかった。|bridge solo stand - dawn -
花|道端の花の名前を、よく知っていた。|riverside solo crouch flower day petal
早歩き|信号が点滅すると、つい走ってしまう人だった。|street run run bag day -
本|鞄の中には、いつも読みかけの本があった。|library solo read book day -
手|手先が器用で、壊れた物はたいてい直した。|kitchen solo work tool dusk -
`);

/* ── 子どもの頃 ── */
export const CHILDHOOD = rows(`
虫捕り|夏休みは、朝から晩まで虫捕り網を持って走った。|park run run net day -
秘密基地|川のそばに、友だちと秘密の基地を作った。|riverside kids crouch - day -
自転車|補助輪を外した日、転んでも泣かずに何度も乗った。|park solo run bike dusk -
縁日|祖父に手を引かれて、縁日の金魚すくいに通った。|festival child crouch - night -
雪の日|雪が積もると、暗くなるまで雪だるまを作った。|snowtown kids work - day snow
ピアノ|ピアノの発表会で、途中で止まっても最後まで弾いた。|stage solo type - night -
海|初めて海を見た日のことを、大人になっても覚えていた。|sea child stand - day -
図鑑|寝る前に、昆虫図鑑を声に出して読んでいた。|apartment solo read book night -
鍵っ子|帰ると誰もいない家で、ラジオを相手に宿題をした。|apartment solo type - dusk rain
畑|祖母の畑で、もぎたてのトマトをかじるのが楽しみだった。|field child work - day -
犬|拾ってきた子犬を、家族に内緒で三日かくまった。|park solo crouch dog dusk -
鉄棒|逆上がりができるまで、毎日校庭に残った。|ground solo cheer - dusk -
転校|転校の初日、隣の席の子が消しゴムを半分くれた。|classroom pair sit - day -
紙飛行機|屋上から紙飛行機を飛ばして、先生に叱られた。|rooftop kids cheer - day -
花火|線香花火の最後の玉を、落とさないのが自慢だった。|riverside kids crouch - night -
通学路|片道四十分の通学路を、空想しながら歩いた。|field walk walk bag dawn -
お手伝い|踏み台に乗って、母の隣で卵を割る係だった。|kitchen child work - dawn -
野球|球拾いばかりの少年団を、六年間辞めなかった。|ground solo run ball dusk -
迷子|祭りの夜に迷子になって、知らない人の優しさを知った。|festival solo stand - night -
押し入れ|押し入れに懐中電灯を持ち込んで、漫画を読んだ。|apartment solo read book night -
絵|図工の時間に描いた町の絵が、駅に飾られた。|classroom solo cheer - day -
川遊び|浅瀬でサワガニを見つけては、そっと戻していた。|riverside solo crouch - day -
弟|泣き虫の弟を背負って、家まで帰ったことがある。|street child walk - dusk -
星|理科の宿題の星の観察に、一人だけ一年続けた。|rooftop solo lookUp - night -
`);

/* ── 学生・若い頃 ── */
export const YOUTH = rows(`
部活|引退試合で外した一本を、長いあいだ忘れられなかった。|ground solo despair ball dusk -
受験|受験の朝、父が無言で握り飯を持たせてくれた。|station child stand bag dawn snow
上京|夜行バスの窓から、遠ざかる町の灯りを見ていた。|busstop solo wave bag night -
初任給|初めての給料で、母に小さな花束を買った。|shopfront pair hold flower dusk -
バンド|仲間とバンドを組んで、客が三人の夜も本気で歌った。|stage group cheer guitar night -
留学|言葉の通じない町で、半年かけて友だちを一人作った。|bridge pair talk bag day -
下宿|四畳半の下宿で、友人と鍋を囲んで朝まで話した。|apartment group sittalk - night snow
恋|図書館でいつも同じ席に座る人が、気になっていた。|library pair read book day -
失恋|振られた帰り道、わざと遠回りして川沿いを歩いた。|riverside solo walk - night rain
旅|切符一枚で海沿いの町まで行き、駅で一晩過ごした。|station solo sit bag night -
アルバイト|皿洗いのバイト先で、まかないの味を覚えた。|kitchen solo work - night -
友情|就職が決まらない友人の隣で、黙って缶コーヒーを飲んだ。|bridge side stand cup dusk -
登山|初めての山で足がつり、見知らぬ人に助けられた。|mountain pair sit bag day -
免許|免許を取った日に、家族を乗せて海まで走った。|sea group wave - dusk -
舞台|文化祭の劇で台詞を忘れ、即興で笑いを取った。|stage solo talk - night -
`);

/* ── 転機 ── */
export const TURNS = rows(`
病気|大きな病気をしてから、空を見る時間が増えた。|hospital solo sit - day -
辞表|辞表を書いて、三か月かばんに入れたまま働いた。|office solo despair letter night -
帰郷|親が倒れて、迷わず地元へ戻ることを選んだ。|station solo walk bag dusk -
借金|友人の保証人になって、五年かけて返し終えた。|apartment solo despair letter night rain
災害|大雨の夜、近所の人と土のうを積んで朝を迎えた。|riverside group work - dawn rain
出会い|たまたま隣に座った老人の一言で、生き方を変えた。|busstop pair sit - day -
挑戦|三度落ちた試験に、四度目で合格した。|library solo cheer book dawn -
別れ|看取った飼い犬の首輪を、今も引き出しにしまっていた。|apartment solo despair - dusk -
独立|貯金をはたいて、小さな店を持った。|shopfront solo cheer - day petal
失敗|大きな失敗をした日、叱らずに待ってくれた上司がいた。|office pair bow - night -
引っ越し|段ボール十二箱で、知り合いのいない町へ来た。|apartment solo work bag day -
再会|二十年ぶりに会った同級生と、始発まで話し込んだ。|station pair talk - dawn -
`);

/* ── 家族と身近な人。一つの筋の中から順に使う ── */
export const FAMILIES = [
  { id: 'child', min: 0, max: 18, rows: rows(`
食卓|夕飯の席で、その日あったことを全部話す子だった。|kitchen group sittalk - night -
反抗|母と口をきかない日があっても、弁当は残さなかった。|classroom solo sit - day -
送り迎え|雨の日は、父が傘を持って迎えに来た。|street child walk umbrella dusk rain
約束|今度の日曜は、家族で水族館に行く約束だった。|apartment group talk - night -
`) },
  { id: 'married', min: 27, max: 99, rows: rows(`
式の日|小さな式場で、指輪を一度落としてから誓った。|wedding pair hold flower day petal
誕生|産まれたばかりの娘を、こわごわ両手で抱いた。|hospital pair hold baby dawn -
背くらべ|柱に毎年、子どもの背の高さを刻んだ。|apartment child stand - day -
けんか|夫婦げんかの翌朝は、黙ってみそ汁を二つ作った。|kitchen pair work cup dawn -
独り立ち|家を出る子を、角を曲がるまで見送った。|street pair wave bag dawn petal
`) },
  { id: 'couple', min: 24, max: 99, rows: rows(`
二人暮らし|狭い台所で肩をぶつけながら、二人で料理をした。|kitchen pair work - night -
散歩|休みの日は、二人で知らない道を選んで歩いた。|riverside side walk - day -
記念日|忘れたふりをして、毎年同じ店を予約していた。|cafe pair sittalk cup night -
看病|熱を出した相手の枕元で、夜通し本を読んだ。|hospital pair read book night -
`) },
  { id: 'single', min: 19, max: 99, rows: rows(`
母の電話|離れて暮らす母の長電話に、付き合うのが日課だった。|apartment solo talk phone night -
甥っ子|甥っ子にせがまれると、何時間でも相手をした。|park child run ball day -
植物|部屋の鉢植えに名前をつけて、朝に声をかけていた。|apartment solo talk flower dawn -
一人旅|連休には一人で列車に乗り、知らない駅で降りた。|station solo stand camera day -
仲間|金曜の夜は、気の合う三人で同じ店に集まった。|shop group sittalk cup night -
`) },
  { id: 'elder', min: 66, max: 99, rows: rows(`
連れ合い|亡くした連れ合いの湯のみを、毎朝並べていた。|kitchen solo sit cup dawn -
孫|孫が来る日は、朝から好物を作って待った。|kitchen child work - day -
縁側の会|近所の仲間と、将棋を指すのが午後の楽しみだった。|shrine group sittalk - day -
思い出話|同じ昔話を何度しても、最後は自分で笑った。|park pair sit - dusk petal
日記|寝る前に、三行だけの日記を四十年つけた。|apartment solo type book night -
`) }
];

/* ── 趣味。はじめた頃と、今 ── */
export const HOBBIES = [
  ['釣り|父の古い竿を譲り受けて、釣りを覚えた。|sea child stand rod dawn -', '朝の堤防|釣れない朝も、海の色が変わるのを眺めていた。|sea solo sit rod dawn -'],
  ['山歩き|健康診断をきっかけに、山を歩き始めた。|mountain solo walk bag day -', '百の山|登った山の名前を、手帳に一つずつ増やしていた。|mountain solo cheer bag dawn -'],
  ['写真|中古のカメラを買って、町の人を撮り始めた。|street solo stand camera day -', '一枚|撮りためた写真で、いつか小さな展示をするつもりだった。|library solo stand camera dusk -'],
  ['料理|失敗した煮物がくやしくて、料理を始めた。|kitchen solo despair - night -', '味見|日曜に作る料理は、隣の家にもおすそ分けした。|kitchen pair hold cup day -'],
  ['園芸|もらった一粒の種から、ベランダ菜園が始まった。|balcony solo crouch flower day -', '収穫|初なりの実は、必ず写真を撮ってから食べた。|balcony solo cheer flower dawn -'],
  ['将棋|近所の碁会所で、子どもに負けて将棋にのめり込んだ。|shrine pair sit - day -', '一手|寝る前に詰将棋を一問解くのが決まりだった。|apartment solo read book night -'],
  ['ギター|友人が置いていったギターを、独学で弾き始めた。|apartment solo sit guitar night -', '夜の公園|人の少ない公園で、小さな音で弾いて帰った。|park solo sit guitar night -'],
  ['走ること|一駅ぶんを走って帰る日から、始まった。|riverside solo run - dusk -', '大会|来月の大会に向けて、朝の川沿いを走っていた。|riverside solo run - dawn -'],
  ['絵を描く|退屈な会議の余白の落書きが、始まりだった。|office solo type - day -', 'スケッチ|休みの日は橋の上で、川の絵を描いた。|bridge solo work book day -'],
  ['編み物|不格好なマフラーを一本編んで、自信がついた。|apartment solo sit - night snow', '冬支度|今年の冬は、家族全員分の手袋を編む気でいた。|apartment solo work - dusk snow'],
  ['星を見る|停電の夜に見上げた空が、忘れられなかった。|rooftop solo lookUp - night -', '望遠鏡|分割払いで買った望遠鏡を、屋上へ担いで上がった。|rooftop solo stand camera night -'],
  ['自転車|通勤の電車賃を浮かせるために、自転車に乗り始めた。|street solo run bike dawn -', '遠乗り|天気のいい日は、海が見えるまで漕いだ。|sea solo stand bike day -'],
  ['合唱|断れずに入った合唱団に、気づけば一番通っていた。|stage group cheer - night -', '発表会|年末の発表会で、初めて独唱をもらっていた。|stage solo talk - night -'],
  ['鳥を見る|窓に来た一羽の鳥の名前を、調べたのが始まりだった。|balcony solo lookUp - dawn -', '双眼鏡|渡り鳥が来る週は、夜明けから河原にいた。|riverside solo lookUp camera dawn -']
].map(([a, b]) => [a.split('|'), b.split('|')]);

/* ── 友人と過ごす場所 ── */
const FRIEND_SPOTS = [
  'cafe pair sittalk cup dusk -', 'riverside side walk - dusk -', 'rooftop side stand cup night -', 'bridge pair talk - day -', 'shop pair sittalk cup night -',
  'park pair sit - day petal', 'station pair talk bag dusk -', 'sea side stand - dusk -', 'festival side walk - night -', 'ground pair cheer ball day -'
];

/* ── 仕事。町の仕事ごとの一場面 ── */
export const JOB_EPISODES = Object.fromEntries(rows(`
除雪車の運転手|夜中の二時に出て、町が起きる前に道を開けた。|snowtown solo work tool night snow
牛乳配達|瓶の音で起こさないように、そっと箱に置いた。|snowtown solo walk bag dawn snow
ラーメン店主|閉店後に一人でスープを味見して、首をひねった。|shop solo work cup night -
大学の研究員|三年分の失敗の記録が、棚に並んでいた。|library solo read book night -
笹かま職人|手のひらで形を整える速さは、町で一番だった。|factory solo work tool dawn -
市バスの運転手|降りる子どもに手を振るまで、扉を閉めなかった。|busstop pair wave - day -
塾の講師|解けた瞬間の顔を見るのが、何より好きだった。|classroom group talk book dusk -
造園業|切った枝の香りをつけたまま、家に帰った。|shrine solo work tool day -
米農家|夜明けに田の水を見回るのを、一日も欠かさなかった。|ricefield solo work tool dawn -
蔵人|冬の仕込みの間は、夜中も温度を確かめに起きた。|factory solo work tool night snow
漁協の職員|船が全部戻るまで、岸の灯りを消さなかった。|sea solo stand tool night -
看護師|夜勤明けの朝、患者の一言で疲れを忘れた。|hospital pair talk - dawn -
港湾クレーン操縦士|高い操縦席から、夕日の港を一人で見ていた。|harbor solo sit - dusk -
通訳|言葉の間の気持ちまで訳そうと、いつも悩んだ。|office group talk - day -
中華料理人|鍋を振る音が、通りの昼の合図だった。|shop solo work tool day -
船会社の事務|出港の汽笛を、窓口で数えていた。|harbor solo type - day -
自動車工場の班長|新人の手元を、黙って隣で見守った。|factory pair work tool day -
喫茶店主|常連の好みは、聞かなくても出せた。|cafe pair hold cup dawn -
信用金庫の職員|断るしかない日は、帰り道が長かった。|office solo despair letter dusk rain
金型職人|髪の毛より細い狂いを、指先で見つけた。|factory solo work tool night -
茶舗の女将|雨の日のお客には、熱いお茶を一杯余分に出した。|shopfront pair hold cup day rain
庭師|親方に認められるまで、落ち葉ばかり掃いた。|shrine solo work tool dusk petal
修学旅行の引率|点呼で一人足りない朝は、寿命が縮んだ。|shrine group talk bag day -
仏具の職人|誰も見ない裏側まで、同じように磨いた。|factory solo work tool dusk -
たこ焼き屋|並ぶ子どもには、一つおまけするのが癖だった。|festival pair hold - dusk -
漫才の卵|客席が静まり返った夜も、次の台本を書いた。|stage pair talk - night -
町工場の社長|給料日の前は、眠れない夜があった。|factory solo despair letter night -
保育士|泣き止んだ子の寝息を聞くと、ほっとした。|classroom child crouch - day -
パン職人|三時に起きて、生地の機嫌をうかがった。|kitchen solo work bread dawn -
灯台守の孫|祖父の点けた灯りを、今も毎晩見上げていた。|sea solo lookUp - night -
靴職人|直した靴で歩き出す背中を、見送るのが好きだった。|shopfront pair bow tool day -
客船の料理人|揺れる厨房で、三百人分の朝食を作った。|boat solo work tool dawn -
路面電車の運転士|お年寄りが座るまで、発車の鐘を鳴らさなかった。|station solo sit - day -
お好み焼き屋|鉄板の前で、客の身の上話をよく聞いた。|shop pair talk tool night -
牡蠣の養殖|冬の海に手を入れて、育ち具合を確かめた。|boat solo work tool dawn snow
語り部|聞く子どもが一人でも、同じ熱さで話した。|park group talk - day -
うどん職人|足で踏む生地の固さで、その日の天気が分かった。|kitchen solo work - dawn -
溜池の管理人|水の減り方を、毎朝ノートに書き続けた。|ricefield solo read book dawn -
フェリーの船員|島へ帰る人の顔を、ほとんど覚えていた。|boat pair wave - dusk -
盆栽農家|三十年先の枝ぶりを思って、鋏を入れた。|balcony solo work tool day -
温泉の番台|湯上がりの客の顔色で、体の具合を当てた。|shopfront pair talk - night snow
みかん農家|初物は、必ず仏壇に供えてから食べた。|mountain solo work bag day -
俳句の先生|季語が見つからない日は、町を二周した。|riverside solo read book day petal
旅館の板前|客が帰ったあとの空の器を見て、味を直した。|kitchen solo work cup night -
屋台の大将|雨でも屋台を出して、一人の客を待った。|festival pair talk cup night rain
システムエンジニア|深夜の不具合を直して、朝焼けを見ながら帰った。|office solo type - dawn -
明太子工場の職員|漬け加減の違いを、目で見分けられた。|factory solo work - day -
美容師|鏡越しに笑ってもらえると、立ち仕事も苦にならなかった。|salon pair work tool day -
石垣の修復士|一つの石の向きを、三日かけて決めた。|shrine solo work tool day -
馬の世話係|機嫌の悪い馬も、この人の声には耳を動かした。|field solo talk - dawn -
水道局員|漏水の音を聞き分けるために、夜道に耳を澄ませた。|street solo crouch tool night -
畳職人|張り替えた部屋の青い匂いを、深く吸った。|factory solo work tool day -
三線の先生|弦の音が合うまで、生徒と何度も付き合った。|shrine pair sit guitar dusk -
商店のおばぁ|お金が足りない子には、また今度でいいと笑った。|shopfront child talk - day -
ダイビング案内人|海の中では、身ぶりだけで安心させた。|sea pair wave - day -
泡盛の蔵人|古い甕の前では、自然と声を低くした。|factory solo stand - dusk -
会社員|満員電車に揺られながら、昼の献立を考えた。|station solo stand bag dawn -
パート店員|閉店前の値引きを待つ人の顔を、覚えていた。|shopfront pair talk - dusk -
自営業|帳簿が合わない夜は、何度も電卓を叩いた。|office solo type - night -
配送員|不在の荷物を抱えて、同じ階段を三度上った。|street solo walk box dusk -
公務員|窓口の長い話を、最後まで聞くことにしていた。|office pair sit - day -
料理人|まかないを褒められた日は、一日機嫌がよかった。|kitchen solo cheer - day -
整備士|油の落ちない指で、子どもの頭をそっとなでた。|factory child work tool dusk -
元大工|引退しても、建てた家の前を通ると足が止まった。|street solo lookUp - day -
惣菜屋のパート|揚げたての匂いをまとって、夕方の道を帰った。|shopfront solo walk bag dusk -
設備工事|狭い天井裏で、汗を拭きながら配線を追った。|factory solo crouch tool day -
在宅の事務|昼休みは五分だけ、窓を開けて外の音を聞いた。|apartment solo stand - day -
服屋の店員|似合わないものを、似合うとは言わなかった。|shopfront pair talk - day -
コンビニの夜勤|明け方に来る常連の体調を、ひそかに気にした。|shopfront pair hold bread night -
宅配の仕分け|重い荷物ほど、割れ物の印を丁寧に確かめた。|factory solo work box night -
年金暮らし|午前中の図書館が、いちばんの居場所だった。|library solo read book day -
小学生|宿題より先に、虫の図鑑を開いてしまう毎日だった。|apartment solo read book dusk -
学生|試験の前だけ、友人の家で徹夜をした。|apartment group sittalk book night -
店主|開店の札を裏返す瞬間が、一番好きだった。|shopfront solo work - dawn -
`).map(([job, text, scene]) => [job, [text, scene]]));

/* ── 学校に通っていた人の場面 ── */
export const SCHOOL = rows(`
給食|苦手な牛乳を、最後まで残さず飲む練習をしていた。|classroom solo sit cup day -
放課後|放課後は、校庭の隅でずっと一輪車の練習をした。|ground solo run - dusk -
係|生き物係として、教室の水槽を毎朝のぞいた。|classroom solo crouch - dawn -
友だち|けんかした友だちに、先に手を振る勇気を持っていた。|street pair wave bag dusk -
発表|人前が苦手なのに、今年は発表の役に手を挙げた。|classroom group talk book day -
図書室|図書室の貸し出しカードが、もう三枚目だった。|library solo read book day -
`);

/* ── その日の朝 ── */
export const MORNINGS = rows(`
寝坊|その朝は少し寝坊して、朝食を立ったまま食べた。|kitchen solo stand bread dawn -
空|その朝の空は高くて、何度も見上げた。|street solo lookUp bag dawn -
靴ひも|出がけに靴ひもが切れて、笑ってから結び直した。|apartment solo crouch - dawn -
挨拶|隣の人と、いつもより長く立ち話をした。|street pair talk - dawn -
電話|昼に折り返すと言って、電話を短く切った。|apartment solo talk phone dawn -
洗濯|晴れそうだからと、洗濯物を外に干してきた。|balcony solo work - dawn -
占い|テレビの占いは、珍しく一番だった。|apartment solo cheer - dawn -
忘れ物|弁当を忘れて、一度家まで取りに戻った。|street solo run bag dawn -
花|道端の花が咲いたのを見つけて、足を止めた。|riverside solo crouch flower dawn petal
いつも通り|何も変わらない朝で、行ってきますだけ言った。|apartment pair wave bag dawn -
雨|降りそうで降らない空に、傘を持つか迷った。|busstop solo lookUp umbrella dawn rain
予定|手帳の今日の欄には、小さな丸がついていた。|cafe solo read book dawn -
`);

/* ── このごろ ── */
export const RECENT_SCENES = rows(`
帰り道|street walk walk bag dusk -
窓の外|apartment solo stand - night -
川沿い|riverside walk walk - dusk -
いつもの席|cafe solo sit cup dusk -
屋上|rooftop solo lookUp - dusk -
橋の上|bridge solo stand - dusk -
停留所|busstop solo sit bag dusk rain
境内|shrine solo stand - dusk petal
`);
export const PLANS = [
  '帰りに豆腐を買う約束をしていた', '週末に旧友と会う予定だった', '来月の旅行の切符を、もう買っていた', '返事を書きかけた手紙が机に残った', '夕飯は好物のはずだった', '明日こそ早く寝ると言っていた',
  '次の休みに、海を見に行くと決めていた', '借りた本の返却日が、三日後だった', '誕生日の贈り物を、押し入れに隠していた', '習い事の月謝を、払ったばかりだった', '春になったら、引っ越すつもりでいた', '歯医者の予約を、二度延ばしていた',
  '冷蔵庫には、二人分のプリンが冷えていた', '録画した番組を、楽しみに取っておいた', '来年こそは、富士山に登ると言っていた', '仲直りの言葉を、ずっと考えていた'
];

/* ── 残されたもの ── */
export const AFTERS = rows(`
机の上|机の上には、読みかけの本が伏せたままになっている。|apartment empty - book dawn -
玄関|玄関には、そろえた靴が一足だけ残った。|apartment empty - - dawn -
店の戸|店の戸には、手書きの「臨時休業」が貼られている。|shopfront empty - letter day -
いつもの席|いつもの席は、しばらく誰も座らなかった。|cafe empty - cup dusk -
花束|現場の道端に、名前を書かない花束が置かれた。|street pair bow flower dusk petal
電話|家族は、留守番電話の声を消せずにいる。|apartment pair despair phone night -
鉢植え|鉢植えには、近所の人が水をやり続けた。|balcony solo crouch flower day -
自転車|駅前の自転車は、夕方になっても動かなかった。|station empty - bike dusk -
約束|待ち合わせの相手は、日が暮れるまで立っていた。|station solo stand flower dusk rain
仲間|仲間は、次の集まりでも席を一つ空けた。|shop group sit cup night -
手帳|手帳の来週の欄は、予定で埋まっていた。|office empty - book day -
歌|よく口ずさんでいた歌を、誰かがふと歌った。|park solo sit guitar dusk -
道具|使い込んだ道具は、後輩が黙って引き継いだ。|factory pair bow tool dawn -
写真|撮りかけの写真は、現像されて家に届いた。|apartment solo sit camera night -
`);

/** 町の住人の自己紹介。仕事と近況の言い方を人ごとに変える */
export const TRAITS = [
  'よく笑う人。', '朝に強い人。', '少し心配性。', '甘いものに目がない。', '歩くのが速い。', '聞き上手で知られる。', '忘れ物が多い。', '花にくわしい。',
  '無口だが面倒見がいい。', '声の大きい人気者。', '約束に几帳面。', '写真を撮るのが好き。', '猫に好かれる。', '方向音痴で有名。', '手先が器用。', '早寝早起きを守っている。'
];
export const INTRO_FORMS = [
  (j, p, t) => `${j}。${t}${p}。`,
  (j, p, t) => `${t}仕事は${j}。${p}。`,
  (j, p, t) => `${p}。${t}${j}をしている。`,
  (j, p, t) => `${t}${p}。本業は${j}。`,
  (j, p, t) => `この町の${j}。${p}。${t}`
];
export const introduce = (seed, job, past) => pick(INTRO_FORMS, seed + 23)(job, past, pick(TRAITS, seed + 29));

export const during = (doing) => (/[るうた]$/.test(doing) ? `${doing}ところで、` : `${doing}の途中で、`);

const yearOf = (born, age) => `${born + age}年`;
const ch = (scene, title, text, spec, extra) => ({ scene, title, text, spec, ...extra });

/** 名前のある人の人生。最後の章が「この昆虫に食べられた日」 */
export function lifeStory(p, { year = 2026, hour = 12, place = '', insect = '虫', size = '' } = {}) {
  const seed = (p.seed || p.age * 31) + p.age * 0.37;
  const born = year - p.age;
  const adult = p.age >= 19;
  const job = String(p.job || '').replace('避難してきた', '');
  const when = hour < 5 ? '真夜中' : hour < 11 ? '朝' : hour < 16 ? '昼' : hour < 19 ? '夕方' : '夜';
  const row = ([t, text, spec], age, stage) => ch('ep', `${age === null ? '' : `${yearOf(born, age)}　`}${t}`, text, spec, { stage });

  const [introRow] = pickN(INTROS, seed + 1, 1);
  const intro = ch('ep', `${p.name.split('（')[0]}という人　${introRow[0]}`, introRow[1], introRow[2], { stage: 'now' });
  const picked = pickN(CHILDHOOD, seed + 2, adult ? 1 : 2);
  if (p.bugLover) picked[0] = ['虫かご', '虫かごを手放さない子どもだった。', 'park run run net day -'];
  const childhood = picked.map((r, i) => row(r, Math.min(p.age, 6 + i * 2 + Math.floor(hash(seed + 3) * 3)), 'child'));
  const hobby = pick(HOBBIES, seed + 4);
  const families = FAMILIES.filter((f) => p.age >= f.min && p.age <= f.max && (p.age < 66 || f.id === 'elder' || f.id === 'married'));
  const family = pick(families, seed + 5);
  const familyRows = pickN(family.rows.map((r, i) => ({ r, i })), seed + 6, 2).sort((a, b) => a.i - b.i).map((x) => x.r);

  const past = [];
  if (adult) {
    past.push(row(pick(YOUTH, seed + 7), 17 + Math.floor(hash(seed + 8) * 5), 'youth'));
    const [jobText, jobSpec] = JOB_EPISODES[job] || JOB_EPISODES.会社員;
    const startAge = Math.min(p.age, 19 + Math.floor(hash(seed + 9) * 8));
    past.push(ch('ep', `${yearOf(born, startAge)}　${job}になる`, jobText, jobSpec, { stage: 'now', job: true }));
    past.push(ch('ep', hobby[0][0], hobby[0][1], hobby[0][2], { stage: 'youth' }));
    if (p.age >= 28 && hash(seed + 10) < 0.6) past.push(row(pick(TURNS, seed + 11), Math.floor(25 + hash(seed + 12) * (Math.min(p.age, 60) - 25)), 'mid'));
  } else {
    past.push(...pickN(SCHOOL, seed + 7, 1).map((r) => row(r, Math.min(p.age, 9), 'child')));
    past.push(ch('ep', hobby[1][0], hobby[1][1], hobby[1][2], { stage: 'now' }));
  }
  const now = familyRows.map((r) => ch('ep', r[0], r[1], r[2], { stage: family.id === 'child' ? 'child' : 'now' }));
  if (p.friend) now.push(ch('ep', `${p.relation}の${p.friend.name.split('（')[0]}`, '長い時間を一緒に過ごした。その人の癖を、いちばん知っている人。', pick(FRIEND_SPOTS, seed + 18), { stage: 'now', mate: p.friend }));
  if (adult) now.push(ch('ep', hobby[1][0], hobby[1][1], hobby[1][2], { stage: 'now' }));
  const scene = pick(RECENT_SCENES, seed + 13);
  now.push(ch('ep', `このごろ　${scene[0]}`, `${p.past}。${pick(PLANS, seed + 14)}。`, scene[1], { stage: 'now' }));

  const morning = pick(MORNINGS, seed + 15);
  const doing = p.doing || 'いつもの道を歩いている';
  const after = pick(AFTERS, seed + 16);
  const tail = [
    ch('ep', `その日の朝　${morning[0]}`, morning[1], morning[2], { stage: 'now' }),
    ch('last', `その日の${when}`, `${during(doing)}${size}の${insect}に出会った。`, null, { say: `${during(doing)}${insect}に出会った。` }),
    ch('ep', after[0], after[1], after[2], { stage: 'now' }),
    ch('end', `${p.name}　享年${p.age}`, `${place || p.town}にて。同じ人は、もう現れない。`, null, {})
  ];

  // 語りの順番も人ごとに変える
  const order = Math.floor(hash(seed + 17) * 3);
  const story = order === 0 ? [intro, ...childhood, ...past, ...now] // 生まれた順
    : order === 1 ? [intro, ...now, ...childhood, ...past] // 今から昔へ戻る
      : [childhood[0], intro, ...childhood.slice(1), ...past, ...now]; // 子どもの日から始める
  return [...story, ...tail];
}

/** 語りになりうる文を全部返す(音声を作る道具が使う) */
export function lifeLines() {
  const out = ['虫かごを手放さない子どもだった。', '長い時間を一緒に過ごした。その人の癖を、いちばん知っている人。'];
  for (const list of [INTROS, CHILDHOOD, YOUTH, TURNS, SCHOOL, MORNINGS, AFTERS, ...FAMILIES.map((f) => f.rows), HOBBIES.flat()]) out.push(...list.map((r) => r[1]));
  out.push(...Object.values(JOB_EPISODES).map((v) => v[0]));
  out.push(...PLANS.map((x) => `${x}。`));
  out.push(...TRAITS);
  return out;
}
