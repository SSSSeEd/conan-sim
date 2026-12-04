# 人の詳しい対戦ログ（一致度・逆強化学習の材料）
アプリの 記録タブ → 詳しい対戦ログ → 1戦を選ぶ → 「JSONで保存」したファイルをここに置く（拡張子 .json）。
`node tools/cycle.js run` / `agree` が、ここのログ全部を使って人間との一致度を測る（tools/agree.js）。

## ためかた（SeEd 向け）
- アプリは**直近3戦しか端末に残さない**。3戦ごと（できれば1戦ごと）に JSON で保存する
- 保存したファイル（`conan-sim-detail-YYYYMMDDHHMM.json`）は、名前を変えずにチャットに送ればよい（Claude がここに入れる）
- ここでの名前: `日付-時刻(日本時間)-自分のデッキ-vs-相手のデッキ.json`（例: `2026-12-04-2038-aoshiro-kid-vs-conan-ao.json`）

## 中身（12/04〜）
- `snap`: 人の手番の始めの盤面（JSONにだけ入る）
- `humanPlan`: 人の手番の終わりに、その手番を探索の「案」の形に直したもの（js/dlog.js の planOfHuman）。
  `plan.play`（最初に手札から出した札のID／"none"）・`assist`・`abFirst`・`ab`・`hint`・`order`・`act`（取れなければ "不明"）・`keep`（"不明"）、
  `inCands`（手番の始めの turnPlans に同じ案があるか）、`out`（候補外の理由）。候補外の手番＝CPUが思いつけない手の資料
- `cpuVer`: 相手CPUの版
