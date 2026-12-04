# 引き継ぎメモ（2026-11-15 に整理）

古い経過（各弾の自動化の詳細・個別の判断）は SeEd の許可を得てこのファイルから外した。必要なら `git log -p HANDOFF.md`（整理前は 175 行）か、各 js/effects/*.js 先頭のコメント、tests/effects.js のテスト名を見る。

## 現状
- 効果のある全カード1333種が自動化済み（`node tools/coverage.js` の未自動化は0）。環境デッキ45個はすべて100%で、CPUが使える。
- 画面は下部タブ（対戦／デッキ／記録／フィードバック）。「デッキ」タブにマイデッキ登録（名前変更つき）とデッキ補完（事件を選ぶ→主力カードをタップ→40枚に補完。DECKFILL.md）がある。対戦タブのデッキ欄は事件・パートナー・主力カードの表示（コード欄は hidden で残している）。
- 効果の対象選び: `chooseChar`（js/effects/core.js）の題名に「スリープさせる」「スタンさせる」「リムーブする」があると、すでにその状態のキャラや効かない相手を候補から外す。新しく書くときは題名をその形にする。

- 圧縮コピーはCS2（10戦ずつに分割+deflate+base64url）。アプリはチャンクごとのコピーとテキスト保存。分析側の復元は `node tools/feedback.js --unpack 圧縮.txt 出力.json`（js/feedback.js の packChunks / unpackAny）。CS1も読める。

## 次にやること（SeEd の指示待ち）
- デッキ補完の精度の調整（補完したデッキをCPU同士で回して勝率で比べる。DECKFILL.md の「今後」）。
- 対戦記録からのフィードバック（js/feedback.js）の改善、CPUの強化（js/cpu.js。コンボ探索は tools/combo_lab.js・combo_gate.js、採用表は js/combo_table.js）。
- 近似で済ませた効果の見直し（js/effects/ の「近似」「判断した読み」コメント。例: 松田陣平 B01092・フィリップ王子 B07049・和田進一 B03040）。

## 進め方
1. 変更は小さく PR にする。`node tools/test.js` を通す（tests/ にテストを足す）。
2. カード効果は js/effects/ の色・弾ごとのファイルに `DEF["カードID"]={...}` を書く（auto.js の正規表現で自動生成されるものは手書き DEF があるとそちらが優先）。新ファイルは index.html と sw.js の CORE の両方に登録する（テストが確認する）。
3. SeEd は JS 初心者（C系経験あり）。コードの意味は短く説明する。API使用量を抑えるため、SeEd が自分で書く「バイト方式」の穴埋め問題を出すこともある。書いたコードは必ず差分を見る（`x.st` の "a"/"s" の取り違えなど）。
4. 画面の確認は Playwright（390px幅など）で行う。UI 系ファイル（ui.js・dialogs.js・show.js・setup.js）は tools/headless.js では読まれないので、テストしたい処理は非UIファイル（deckfill.js など）に置く。

## 注意（コードの決まりごと）
- セットを足す・外すコードを書くときは `noteSetOn` / `noteSetOff` を呼ぶ（セットのトリガーが動く。重ねる＝`under` は対象外）。
- 「相手の効果で」の判定は `G.fxBy`（hooks.js の `resolving`）。新しいフックを足すときは fxIf か resolving で包む。
- tests の `board()` で作ったカードは `lvT` が undefined。`t.lvT=(t.lvT||0)-1` と書く。
- `condOk` のタグ判定は順序が大事（「事件編」は「事件(.+)」より先）。
- 事件の「解決編になったとき手札をリムーブ」は DEF 側に書く（solvedTrigger）。
- カード名の指定・比較は `namesOf`（複数名カード《A＆B》対応）で見る。
- 新しい localStorage の項目は読み書きとも try/catch で包む（対戦記録・保存・マイデッキなど既存と同じ）。
- Vault の Status/ は書き込み済み（PCに届くときだけ更新）。

## 2026-11-15 追記: CPUの新基準を既定で採用（PR #88・#90）
- 回答フォーム30問の基準を採用。対象選び（tgt2、cpu.js の aiTgtScore）と場面判断（sit2: FILE優先のアシスト、FILE4でヒントしない、ミスリード複数は先にパートナー推理、ガードは強さと手札で判断）。
- 勝率は旧CPUと同じ（各1200戦で47.7〜50.1%、対照約49%）。SeEdの決定: 人間の動きに近づくので勝率が変わらなくても採用。
- 旧の動きに戻すときは AI_OFF に "tgt2" / "sit2" を足す。tools/vs.js は base が旧、名前に tgt / sit を含めると新基準（例: node tools/vs.js 300 11 sit+tgt base）。（2026-11-24 に tgt2/sit2 のスイッチと vs.js は削除。下の追記を参照）
- 記録の圧縮コピー(2026-11-15): js/feedback.js の `pack`/`unpack`（先頭行 `CS1`）。対戦記録を開いて「圧縮コピー」（ログ付き）・「圧縮コピー（ログなし）」、記録タブの「全記録を圧縮コピー（ログなし）」。読み込み画面と tools/feedback.js は貼り付けた圧縮形式もそのまま読める。
- 対戦タブのデッキ選択(2026-11-15): 「勝率上位15デッキだけ」のチェック（既定オン・端末に記憶）。勝率は js/data.js の `DECK_WR`（2026-11-12 の総当たり。作り直しは tools/gen_winrate.js）。環境デッキを増やしたら、総当たりをやり直して DECK_WR に足す（表にないデッキは上位のみでは出ない）。

## 2026-11-20 追記: プリセットと検証の方針
- SeEdの指示: 検証（総当たり・CPU比較）の対象は基本的にプリセットのデッキ。デッキを追加したら、色・カードを見て「スタンキッド11/20」「ジン＆ウォッカ11/20」のように名前＋日付を付けてプリセット（js/data.js の PRESETS）に足す。
- 追加済み: スタンキッド11/20（公式レシピ W8J9PM7QO）、ジン＆ウォッカ11/20（KcXAwJu5O）。DECK_WR は 11/20 の47デッキ総当たりに更新（simulator/matchup-all45-2026-11-20.md）。

## 2026-11-22 追記: 詳しい対戦ログ（js/dlog.js）
- 1戦ごとに、通常ログ＋詳細（手番の始め・終わりの両者の盤面と手札、ドローで引いたカード、マリガン、`pickCards`/`yes` の候補と選んだ札、ガード・カットイン/変装の判断材料、探索の点数）を `G.dlog` に積み、終了時に端末の `conan-sim-dlogs` へ保存。直近3戦（`DLOG_MAX`）を超えたら古い順に消える。圧縮コピー（CS1/CS2）とは別。
- 短縮版（`dlCompact`）: 情報は同じで約3割短い。カード名の辞書(#n)・盤面と手札の差分・同名の枚数まとめ・短いキー。コピーの既定はこの短縮版（分析はClaudeが読む前提）。`tests/dlog.js` が短縮版を読み戻して元のイベントと一致することを確かめる。新しいイベントを足すときは `dlFmt`（通常テキスト）と `dlCompact`、テストの `expand` の3か所に足す。
- 見る/取り出す: 記録タブの下の「詳しい対戦ログ」（コピー・テキスト保存・JSON保存）、対戦終了メニューの「詳しいログをコピー」。ターン番号は通常ログの「— Nターン目 —」と同じ。
- 新しい判断場面を足すときは `dl("種類",{...})` を呼び、`dlFmt`（js/dlog.js）にテキスト化を足す。探索の試しの手番（`G.sim`）と SIM_FAST では記録されない（テストは `SIM_SAVE:1`）。
- CPUは相手の手札を推定していない。ガード/カットイン判断には、CPUが実際に見ている材料（相手の手札枚数・現場・証拠・リムーブエリア枚数）を残している。

## 2026-11-23 追記: 「環境デッキ」分類と青単探偵団
- デッキ一覧に「環境デッキ」分類（js/data.js の deckGroups の "v"）を新設: DECK_WR 上位15（2026-11-20総当たり）＋ `DECK_ENV_EXTRA`（勝率表にまだ無い追加分）。同じデッキはプリセット・noteの欄から外れる（setup.js の deckOptions）。
- プリセットに「青単探偵団」（公式レシピ B2RISJY2P。共有APIでは取れず公式デッキレシピから取得）を追加。次に総当たりをやり直すときに DECK_WR へ足し、DECK_ENV_EXTRA から外す。

## 2026-11-24 追記: CPUの設計の見直し（段階1・2）
- 全体の方針: 共有フォルダ notes/cpu-architecture-plan-2026-11-24.md（SeEd承認済みの順番: 測定ツール → cpuTurn分解とフラグ整理 → 探索の複数回試し → 構えを探索に → デッキ別の載せ替え → 捨て札・変装など）。
- 測定は `node tools/bench.js`（ペア比較・4並列・95%の幅）。vs.js / vs_off.js / vs_ab.js は削除。小さい改良も 2000組（4000戦）以上で判定する。
- 動きを変えない整理は `node tools/golden.js 300 save 前.json` → 変更 → `check 前.json` で全試合一致を確かめる。
- js/cpu.js: cpuTurn を段階の関数（choosePlan / abilityPhase / handPhase / rushPhase / attackPhase / actorPhase / partnerPhase）と判定の関数（finishCheck / defenseCheck / waryNow / caseFirst / bestHand / canAssist / holdForHeavy）に分けた。
- 実験スイッチは AI_SWITCH の5つ（fin2, threat2, resist, wary, combo2。既定オン）だけ。新しい実験は AI_OFF0 に入れて既定オフで足し、bench の +名前 で測る。不採用の14個と定着した13個のスイッチは削除（歴史は notes/cpu-flag-history-2026-11-24.md）。cfg.ai1（旧CPU）も削除。
- 段階3（2026-11-24）: 探索で案ごとに相手の手札の配り直しを変えて3回試し、平均で選ぶ（search.js の rolloutN、スイッチ multi、回数は window.ROLL_K）。bench 4000戦で54.1%（1回比）。5回は54.3%で差なし。CPUの考える時間は約2倍。

## 2026-11-24 追記: 評価軸は「人間の動きに近いか」が第一（SeEd）
- SeEdの方針: CPU改良の採否は、勝率より「人間の判断に近いか」を優先。勝率が下がっても人間に近ければ採用。報告は一致度と勝率を並べる。
- 一致度の物差し: 詳しい対戦ログに「人の手番の始めの盤面」（snap、js/dlog.js の dlSnap。テキスト版・短縮版には出さずJSON保存にだけ入る）を残し、`node tools/agree.js ログ.json` で同じ盤面からCPUに指させて照合する。探索なしのCPU同士なら100%一致（tests/dlog.js）。探索ありのCPUは自分自身とも約6割しか一致しない（配り直しの乱数）。

## 2026-11-27 追記: 対戦後の振り返り（定型文レビュー、js/review.js・tools/review.js）
- SeEd の要望: 白黄キッドCPUスレッドが3戦目ログに書いたような「勝てそうだった動き」を、AI APIを使わずアプリで出す。まず定型文だけで試した。
- 入口: 記録タブ →「詳しい対戦ログ」→ 振り返り（対戦中は不可）。CLI: `node tools/review.js ログ.json [--nosearch]`、動作確認は `--self`。
- 作り: 人の手番の始めの盤面（snap）ごとに、①盤面からの定型の判定（相手があと2つ以下なのに推理も事件アクションもない／アクティブなキャラが何もしていない／手番終了時のガード役が threatNext の最大獲得に足りない）②人の席をCPUとして chooseTurnPlan を回し、人の手に近い案（1枚目に出した札・アシスト・ヒント）と最善案の点数差。差が大きい手番を最大5つ、テンプレートの文で出す。
- 再現できる: 「証拠を増やす／削る行動の取りこぼし」「ガード不足」「出すカード・アシストの選び方の点数差」。
- 再現できない: 「園子をスリープさせず残せば青子を守れた」のような因果の説明（コスト付き能力の使い方）、相手の手札の推測、効果テキストを読んだうえの指摘（リムーブから戻される等）、複数枚出しの順序。文章は型にはまった言い回しだけ。
- 点数は「CPUの探索の基準」での差なので、CPUの癖がそのまま出る（証拠1つ≒60点）。差が出るのは、人の手がCPUと違うとき。
- 2026-11-27 見やすさ改善（SeEd「見づらい」）: 振り返りを手番ごとのカード表示に変更（左にターン、右に重要度バッジ［大・中・小］＋太字の見出し＋短い説明）。reviewGame は cards/head/note も返す。コピーは1行1指摘のテキスト。

## 2026-11-28 追記: 全49デッキ総当たり（デッキ最強決定戦）と環境デッキの入れ替え
- SeEd の依頼: SeEdの青白（公式レシピ WAEbfIhTM、B03015→B11002 に差し替え）＋プリセット＋noteの環境デッキで総当たりし、上位15を環境デッキに登録し直す。
- 1176組×30戦、seed 11、両席探索、デッキ別CPUは既定のまま。結果は共有フォルダ simulator/matchup-all49-2026-11-28.md、生データは data/roundrobin-2026-11-28/（all.jsonl、各組1戦の詳しい対戦ログ dlog.jsonl＝各デッキ48戦。デッキ別CPUを作るときの材料にする、SeEd 談）。
- DECK_WR を49デッキで作り直した。青単探偵団は29位で上位15の外だが、SeEdの希望で DECK_ENV_EXTRA に残して環境デッキに入れる（11/28）。プリセットに「SeEd青白（WAEbfIhTM）」を追加。
- 注意: クラウドの実行マシンは手番を終えて数分放置すると止まる（初回は35組で止まった）。長い総当たりは Bash の run_in_background か Monitor で見張りながら回す。rr.js は終わった組を飛ばして続きから再開できる。

## 2026-11-30 追記: CPU開発の1周の回し方（CPULOG.md・tools/cycle.js）
- CPU改良は「仮説 → 既定オフで実装 → 事前測定 → 回帰チェック → 本測定 → 採否」で1周ずつ回し、1周＝CPULOG.md の表に1行。手順は CPULOG.md の先頭。
- `node tools/cycle.js pre +名前`（300戦、案が選ばれる頻度）／`check`（test.js＋同じCPU同士200戦が全組1勝1敗）／`run +名前 --log "仮説" "変更"`（seed 1・環境16・4000戦、結果JSONは bench-results/）。
- 一致度: human-logs/ に人の詳しい対戦ログ（JSON）を置くと、run が既定→新CPUの一致度も測る（`agree +名前` で単独）。5周ごとに `review`（直近の採用をまとめて切って seed 2 で比較）。仮説の候補と打ち切り基準も CPULOG.md。
- 2026-11-30: CPU開発の記録の正本は CPULOG.md（以降の周・方針はそこに書く）。CPUの版 `CPU_VER`（js/cpu.js）を対戦記録に残し、`node tools/seed_stats.js 記録.json` で版ごと・週ごとの人の勝率を見る。
- 2026-11-30: 夜の定期実行「CPU夜間測定」（毎晩1:53）が CPUQUEUE.txt の行を `cycle.js queue` で本測定してPRにする。整理だけの変更は `cycle.js check --same`（main と全ログ一致）。

## 2026-12-02 追記: 検証タブ（手札公開の対戦動画を再現する）
- 下部タブ「検証」（js/setup.js の renderVerify）。対戦タブで選んだ2デッキを、2人とも人が操作で開始（cfg.verify）。再現元メモ（動画URLなど）を cfg.note に入れる。
- 初手・マリガン・毎ターンのドローの前に `verifyArrange`（js/dialogs.js）で山札から次に来るカードを選び、山の上に並べる。効果で引くときはデッキの手動操作「【検証】次に来るカードを選ぶ…」。探索中（G.sim）と通常の対戦では呼ばれない。
- 記録の `verify`: note・picks（選んだカード）・seq（popDeck で実際に山札から出た順。who/t/カード名）。決着前も毎ターン `conan-sim-verify-cur` に保存。検証タブの「検証データを書き出す」で {kind:"conan-sim-verify",games:[記録…]} のJSONになる。
- FILEは架空のカード（`VF_DUMMY`、engine.js）。本物は p.vfPool に隠して中身を決めない（山札の枚数はふつうに減る）。ネクストヒントで手札に来たら `verifyHint` で中身を選ぶ。効果でFILEから出たものはターンの始め・リフレッシュ前に `vfFix` が vfPool から自動で決める。選ぶ画面の候補は山札＋vfPool（`vfUnseen`）。
- 手札・証拠のカードを山札と入れ替える手動操作（`verifySwap`）。
- 選ぶ画面は `chooseStack`（同じカードを束にして ×残り枚数）。
- 手札が見えない動画（cfg.vfHidden、記録の verify.hidden=true）: draw() も手札に裏向き（VF_DUMMY）を置き、本物は vfPool。手札の裏向きをタップ→`verifyHand` で中身を選ぶ（場に出す・公開したとき）。初手・ドローの選択画面は出さない。分析では hidden の記録の手札は参考にしない。
- 山札から公開して手札に加えたカード（効果の候補に vfPool のカードが出ないとき）は、デッキの手動操作「【検証】公開して手札に加える…」（`verifyReveal`）。
- デッキ未公開の動画: 選ぶ画面（`pickUnseen`）の下の「デッキに無いカードを名前で探す」で、`vfAddOutside`（engine.js）が山札のまだ見えていない1枚とランダムに差し替える。記録の verify.edits に {add, addN, out}。

## 2026-12-04 追記: 対戦と探索を速くする（指示書 T1〜T5、PR #185）
- 速さ: tools/headless.js の vm の箱を `DONT_CONTEXTIFY` に（普通の箱はグローバルの読み出しが約60倍遅かった）。ほか対象選びの点数の計算を1回に、盤面コピーを `cloneState` に。1戦 3.5秒→約1.2秒、動きは同じ（golden 一致）。内訳は notes/profile-2026-12-04.md。
- 乱数（T3）: headless では試しの中（G.sim）の Math.random は CPU 側の線（reseed で両方決まる、reseedCpu で CPU 側だけ）。CPU の判断が変わってもゲームの乱数はずれない。
- bench（T3・T5）: 1組＝先攻固定×席入れ替えの4戦、既定1000組＝4000戦（`BENCH_PAIR2=1` で以前の2戦）。打ち切りは SPRT（`--stop sprt` 既定 p1=0.52、`--stop old`、差なしでも止める（SeEd 12/04、`--no-h0` で止めない））。結果に pairScores（届いた順の組の点）を残す。再生は tools/sprt_replay.js。
- ownShuf（T2、既定オン、CPU_VER 2026-12-04b）: 試しの中で自分の山札の順番を知らないカード（印 `dz`、shuffle で付き popDeck・detach で消える）だけ混ぜ直す。山札から抜き出して（splice）戻す効果を書くときは、見たカードの dz を 0 にする（main.js の kidLook2 が例）。
- crn（T4、既定オン CPU_VER 2026-12-04c）: 案どうしで k 回目の試しに同じ種の乱数。自己一致率は tools/selfagree.js（40%→65%）。本測定 49.8%（差なし）。roll6（試し6回）は既定オフの道具。軽い条件（ふるい分け・強化学習の自己対戦）で +roll6 を使い、最終判定は10回で。
- CPU_VER は日付。同じ日の2つ目以降は末尾に b, c …（tests/dlog.js）。
## 2026-12-04 追記: 強化学習（自己対戦の勝敗から評価の重みを学習）は不採用、道具は残す
- `node tools/rl_collect.js 出力.jsonl 2000 --seed 101`: 両席同じCPUで環境16デッキの自己対戦。探索が点数を付ける時点（手番を終える直前）の盤面の特徴（js/search.js の `evalFeat`、自分17・相手17）と今の点数・勝敗を記録。続きから再開できる。
- `node tools/rl_fit.js 出力.json データ.jsonl… [--l2 30] [--base] [--sym] [--drop 自分.act,…]`: ロジスティック回帰（デッキの強さは学習のときだけ固定効果で吸収）。`--base` は今の点数で足りない分だけ学ぶ形。勝敗の当たり具合を今の点数と比べて出す。
- 結果（cpulog/2026-12.md）: 当たり具合は手調整より良いのに、CPUに入れると全部弱くなった（本測定 46.4%、事前測定 40〜51%）。勝っている側に多い盤面を高く見て、推理より場を残す。学習し直すと重みの符号が変わる。スイッチ rlEval は削除（差分は共有フォルダ notes/rleval-experiment-2026-12-04.patch、データは data/rl-2026-12-04/）。
- `evalFeatsNamed(me)` は名前つきの特徴（指示書T6、逆強化学習の下準備）。今の点数（evalState）には使っていない。

## 2026-12-04 追記: 人の案（humanPlan）を詳しい対戦ログに残す（T8、回答11章の手順7）
- 人の手番の終わり（endTurn、手番中の決着なら dlSave）に `dl("humanPlan")`。材料は通常ログの行ではなく `G.rec.acts`（カードID・順番・一手戻すと一緒に巻き戻る）。
- 手番の始め（dlSnap の直後、`dlHpStart`）に `turnPlans(p)` の一覧を取っておき、人の案（play・assist・abFirst）が一覧に無ければ `inCands:false` と `out` に理由。
- `act` は出したキャラがその手番にアクションしたときだけ（chara/case）、それ以外と `keep` は "不明"。
- CPUの手番・探索の試しでは何もしない（golden 300戦一致）。テストで席0を人として扱うときは `dlIsHuman` を差し替える（tests/dlog.js）。
- 保存の仕方とファイル名の決まりは human-logs/README.md。
