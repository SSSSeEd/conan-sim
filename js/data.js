"use strict";
// ================= データ =================
const DB={},DBU={};for(const c of window.CARD_DB){DB[c.n]=c;DBU[c.n.toUpperCase()]=c.n}
// MR（レアリティ。マニュアル §9）。カードIDで判定（再録・パラレルも同じID）。card_list.json の rarity=MR のキャラ
const MR_IDS=new Set(["0511", "0531", "0547", "0566", "0584", "0602", "0628", "0660", "0687", "0694", "0703", "0715", "0733", "0747", "0759", "0794", "0807", "0820", "0843", "0859", "0871", "0884", "0899", "0929", "0947", "0996", "1010", "1047", "1048", "1049", "1082", "1121", "1140", "1152", "1153", "1154", "1196", "1217", "1245", "1258", "1259", "1260"]);
const isMR=x=>!!x&&MR_IDS.has(C(x).i);
// 画像: 同じフォルダの images/ を優先し、無ければ公式サイトから読む
const IMG={local:location.protocol==="file:",bundle:location.protocol!=="file:",lok:0,lng:0,on:true,ok:0,ng:0};
const IMGB={};
function bundleKey(pk){pk=pk||"misc";return /^[A-Za-z0-9-]+$/.test(pk)?pk:pk.startsWith("SP")?"SP":"PR"}
function loadBundle(pk){
  if(IMGB[pk])return IMGB[pk].p;
  const e=IMGB[pk]={data:null};
  e.p=fetch(`img/${pk}.json`).then(r=>{if(!r.ok)throw 0;return r.json()}).then(d=>{e.data=d;return d}).catch(()=>{IMG.bundle=false;return null});
  return e.p;
}const IMG_BASE="https://www.takaratomy.co.jp/products/conan-cardgame/storage/card/";
const COLOR_VAR={"青":"--c-blue","赤":"--c-red","黄":"--c-yellow","緑":"--c-green","白":"--c-white","黒":"--c-black"};
const BANNED=["0208","0050"],LIMIT1=["0002","0624"];
const SAMPLE_DECK={name:"白（X3zM3U7m）",text:`パートナー B01042
事件 D03016
B06066 x3
B03046 x3
PR149 x3
B02038 x3
B04042 x2
B06055 x2
D03006 x1
D03015 x2
D06012 x3
B01055 x3
B02044 x3
B02049 x3
B10045 x3
D03005 x3
B04040 x3`};

const PRESETS=[SAMPLE_DECK,{"name": "黒試し（RVVutYH1）", "text": "パートナー B03107\n事件 B06105\nB05108 x3\nB06099 x2\nB10086 x3\nB10087 x3\nB03111 x3\nB06104 x3\nPR310 x3\nB03116 x3\nD07012 x3\nD07019 x3\nB08089 x2\nD07016 x3\nB04095 x3\nB03132 x3"},{"name": "サッカー4（hlxo2zIa）", "text": "パートナー B10002\n事件 B10019\nB10003 x3\nB10004 x3\nB10005 x2\nB10007 x2\nB10013 x3\nB10017 x1\nB10012 x3\nD01005 x3\nD01015 x2\nD01013 x2\nB03011 x1\nB10016 x3\nB01023 x2\nB09009 x1\nB10008 x3\nB10018 x3\nD01014 x3"},{"name": "青単SOSアグロ（sgsSBbDE）", "text": "パートナー B04002Sec1\n事件 B05024\nD01002 x3\nB01009 x3\nB01010 x3\nB03015 x3\nD01005 x3\nD01012 x3\nD01003 x3\nD01013 x3\nB04010 x2\nD01010 x2\nD08015 x1\nD08016 x2\nB05010 x2\nD01011 x1\nD08018 x1\nPR182 x3\nD01014 x2"},{"name":"スタンキッド11/20","text":"パートナー B01042\n事件 D03016\nB01055 x3\nB02038 x3\nB02045 x3\nB02049 x2\nB03046 x3\nB04038 x1\nB04040 x3\nB04042 x2\nB06055 x2\nB06066 x3\nB10045 x3\nD03003 x3\nD03005 x3\nD03006 x1\nD03015 x2\nPR149 x3"},{"name":"ジン＆ウォッカ11/20","text":"パートナー B03107\n事件 B06105\nB03111 x3\nB03112 x2\nB03116 x3\nB03132 x3\nB04095 x3\nB05106 x3\nB05108 x3\nB06104 x3\nB09099 x2\nB10086 x2\nD07012 x3\nD07016 x3\nD07019 x3\nD07022 x2\nPR310 x2"},{"name":"青単探偵団","text":"パートナー D08001\n事件 D01016\nB01016 x2\nB01022 x3\nB02014 x1\nB03006 x2\nB04005 x2\nB04014 x2\nB05005 x3\nB05010 x3\nB07008 x1\nB11003 x3\nB11007 x3\nB11008 x3\nB11009 x3\nB11017 x3\nD01011 x1\nD08003 x1\nD08007 x1\nD08008 x1\nD08018 x2"},{"name":"SeEd青白（WAEbfIhTM）","text":"パートナー B01042\n事件 B11098\nB02038 x3\nB03009 x1\nB03046 x3\nB04040 x3\nB04042 x2\nB06066 x3\nB06069 x2\nB10016 x1\nB10045 x2\nB11002 x1\nB11031 x1\nB11033 x1\nB11034 x3\nB11035 x2\nB11043 x2\nB11049 x1\nD03002 x3\nD03003 x1\nD03005 x3\nD03009 x1\nPR024 x1"},{"name":"検証用白緑（G0IWVLbz）","text":"パートナー B05043\n事件 B10101\nB10098 x3\nB02018 x3\nB06067 x3\nB10038 x3\nB10037 x3\nB10036 x3\nPR178 x3\nB06055 x3\nD03006 x3\nB10039 x3\nB02048 x3\nB03055 x2\nB04033 x2\nD03014 x3"},{"name":"白緑A（WAteWH2uV）","text":"パートナー B05043\n事件 B10101\nB02018 x3\nB02048 x3\nB03055 x2\nB04033 x2\nB06055 x3\nB06067 x3\nB10036 x3\nB10037 x3\nB10038 x3\nB10039 x3\nB10098 x3\nD03006 x3\nD03014 x3\nPR178 x3"},{"name":"白緑B（WCETtQrCN）","text":"パートナー B05043\n事件 B10101\nB02018 x3\nB02048 x2\nB03053 x2\nB03055 x2\nB04033 x1\nB06055 x3\nB06067 x3\nB08037 x2\nB10036 x3\nB10037 x3\nB10038 x3\nB10039 x2\nB10098 x3\nD03006 x2\nD03014 x3\nPR178 x3"},{"name":"青探偵団（Buf1KDlJY）","text":"パートナー B01001\n事件 B01100\nB01012 x3\nB01022 x3\nB02011 x2\nB02014 x2\nB03015 x2\nB04005 x1\nB11007 x3\nB11008 x3\nB11009 x3\nB11016 x3\nB11017 x3\nD01003 x3\nD01011 x2\nD01012 x3\nD01013 x1\nD08007 x3"}];
function parseDeckText(text){
  const res={partner:null,caseN:null,main:[],errors:[]};
  const tokens=[];
  for(let line of text.split(/\n|,|、/)){
    line=line.trim();if(!line)continue;
    const m=line.match(/([A-Z]{1,2}\d{2,3}[A-Z0-9]*|PR\d{3}[A-Z]?)/i);
    if(!m){continue}
    const n=DBU[m[1].toUpperCase()]||m[1].toUpperCase();
    let cnt=1;const rest=line.replace(m[1],"");
    const cm=rest.match(/[x×*]\s*(\d+)|(\d+)\s*枚|^\s*(\d+)\s|\s(\d+)\s*$/i);
    if(cm)cnt=parseInt(cm[1]||cm[2]||cm[3]||cm[4]);
    const pre=line.slice(0,line.indexOf(m[1]));
    const lead=pre.match(/^(\d+)\s*$/);if(lead)cnt=parseInt(lead[1]);
    tokens.push({n,cnt,hint:/パートナー/.test(line)?"p":/事件/.test(line)?"c":""});
  }
  for(const t of tokens){
    const c=DB[t.n];if(!c){res.errors.push(`不明なカードNo: ${t.n}`);continue}
    if(c.t==="パートナー"||t.hint==="p"&&c.t==="パートナー"){res.partner=t.n;continue}
    if(c.t==="事件"){res.caseN=t.n;continue}
    for(let i=0;i<t.cnt;i++)res.main.push(t.n);
  }
  return res;
}
function validateDeck(d){
  const w=[];
  if(!d.partner)w.push("パートナーがありません");
  if(!d.caseN)w.push("事件がありません");
  if(d.main.length!==40)w.push(`デッキが${d.main.length}枚です（40枚ちょうどが必要）`);
  const byId={};
  for(const n of d.main){const c=DB[n];byId[c.i]=(byId[c.i]||[]);byId[c.i].push(c)}
  for(const [id,cs] of Object.entries(byId)){
    const any=cs.some(c=>(c.f||"").includes("何枚でも"));
    if(BANNED.includes(id))w.push(`禁止カード: ${cs[0].nm}（${id}）`);
    if(LIMIT1.includes(id)&&cs.length>1)w.push(`制限カード（1枚まで）: ${cs[0].nm}`);
    if(cs.length>3&&!any)w.push(`同じIDが${cs.length}枚: ${cs[0].nm}（3枚まで）`);
  }
  return w;
}
function deckToText(d){
  const cnt={};for(const n of d.main)cnt[n]=(cnt[n]||0)+1;
  return `パートナー ${d.partner}\n事件 ${d.caseN}\n`+Object.entries(cnt).map(([n,k])=>`${n} x${k}`).join("\n");
}
// デッキの自動命名: 「主力カード名（8文字まで） 11/23」。主力カード＝枚数が多く、同数ならレベルが高いカード。既存の名前と被ったら末尾に 2, 3… を付ける
function autoDeckName(d,taken,now){
  const cnt={};for(const n of d.main||[])cnt[n]=(cnt[n]||0)+1;
  let key=null;for(const n in cnt){const c=DB[n];if(!c)continue;
    if(!key||cnt[n]>cnt[key]||cnt[n]===cnt[key]&&(c.lv||0)>((DB[key]||{}).lv||0))key=n}
  const dt=now||new Date();
  // 主力カード名だけ（括弧書きは省き、8文字まで）
  const base=key?[...DB[key].nm.replace(/[（(［\[【].*$/,"").trim()].slice(0,8).join("")||"デッキ":"デッキ";
  const head=`${base} ${dt.getMonth()+1}/${dt.getDate()}`;
  const used=new Set(taken||[]);let name=head;
  for(let k=2;used.has(name);k++)name=`${head} ${k}`;
  return name;
}
function takenDeckNames(){return deckGroups().flatMap(g=>g[2]).map(x=>x.name)}
// マイデッキ（リンクから登録したデッキ。端末に保存）
const MY_KEY="conan-sim-mydecks";
function loadMyDecks(){try{return JSON.parse(localStorage.getItem(MY_KEY)||"[]")}catch(e){return []}}
function saveMyDecks(a){try{localStorage.setItem(MY_KEY,JSON.stringify(a))}catch(e){}}
// 端末だけのプリセット（マイデッキの「プリセットに追加」で入る。コード側の PRESETS とは別に端末へ保存）。末尾に足すので既存プリセットの番号は変わらない
const UPRE_KEY="conan-sim-userpresets";
function loadUserPresets(){try{return JSON.parse(localStorage.getItem(UPRE_KEY)||"[]")}catch(e){return []}}
function saveUserPresets(a){try{localStorage.setItem(UPRE_KEY,JSON.stringify(a))}catch(e){}}
function shareIdOf(s){s=(s||"").trim();const m=s.match(/(?:deck\/|share_id=|deck=|d_code=)([A-Za-z0-9_-]{4,})/);return m?m[1]:s.replace(/[^A-Za-z0-9_-]/g,"")}
// 全49デッキ（プリセット＋noteの環境デッキ＋SeEd青白）の総当たり（CPU同士・探索あり・デッキ別CPUは既定のまま・1176組み合わせ×30戦、seed 11、2026-11-28。simulator/matchup-all49-2026-11-28.md）での各デッキの勝率(%)。
// 対戦タブのデッキ選択で、勝率の高い上位だけを出すのに使う。作り直し: node tools/gen_winrate.js 総当たり結果.jsonl（誤差は1組み合わせ±18%程度で、隣同士の順位差は誤差内）
const DECK_WR={"黄単警察学校組":70.9,"白黄キッド":68.3,"青黒灰原シェリー":67.3,"青単新一蘭":65.1,"白単キッド":64.9,"赤黒赤井ジン":64.7,"黄単松田ミッドレンジ":64.7,"黄単佐藤高木":62.6,"白単赤魔術":62.2,"赤単FBI":61.9,"青単少年探偵団":61.3,"黒青灰原シェリー":59.3,"黄単警視庁":58.4,"白青工藤家":56.9,"青緑新一平次":55.9,"赤白ワンショット":53.5,"黄単長野県警":53.3,"緑単平次和葉ミッドレンジ":52.7,"赤黄赤井安室":52.5,"緑白平次キッド":51.3,"赤単赤井家":50.6,"緑単警察":50.6,"黒単バーボンライ":50.1,"赤単赤井家FBI":49.9,"黒単キャンティコルン":49.6,"スタンキッド11/20":48.7,"青黒新一蘭":48.3,"黒単ジンウォッカ":48.2,"青単探偵団":48.1,"黄単婚活":48,"SeEd青白（WAEbfIhTM）":47.2,"青単シャッフルロマンス":47.2,"白単優作有希子":47,"緑単YAIBA":46.9,"青単SOS":43.1,"黄単疾風":43.1,"白単ビッグジュエル":42,"赤単ハンドレス":41.8,"緑単平次和葉":40.8,"ジン＆ウォッカ11/20":40.4,"黒試し（RVVutYH1）":39.4,"白単YAIBA":39.2,"白（X3zM3U7m）":38.8,"緑単紅葉伊織":38.1,"青単サッカー":36,"青単SOSアグロ（sgsSBbDE）":31.9,"緑単光本アグロ":31.6,"青単SOSアグロ":31.5,"サッカー4（hlxo2zIa）":24.5,"検証用白緑（G0IWVLbz）":34.2,"白緑A（WAteWH2uV）":42.1,"白緑B（WCETtQrCN）":40.1,"青探偵団（Buf1KDlJY）":31};
const DECK_TOP_N=15; // 上位15デッキ（2026-11-28の49デッキ総当たりで勝率55.9%以上）
function deckTopOnly(){try{return localStorage.getItem("conan-sim-decktop")!=="all"}catch(e){return true}}
function setDeckTopOnly(v){try{localStorage.setItem("conan-sim-decktop",v?"top":"all")}catch(e){}}
// 勝率の順位（0が一番高い）。表にないデッキ（マイデッキなど）は null
function deckRank(d){if(!(d.name in DECK_WR))return null;return Object.keys(DECK_WR).filter(n=>DECK_WR[n]>DECK_WR[d.name]).length}
// 「環境デッキ」分類: 勝率上位DECK_TOP_Nデッキ（DECK_WR順）＋ DECK_ENV_EXTRA（勝率表にまだ無い追加分）。同じデッキ（同じ名前）はプリセット・noteの欄からは外して重複を避ける
const DECK_ENV_EXTRA=["青単探偵団"]; // 勝率は上位15の外（2026-11-28で29位）だが、SeEdの希望で環境デッキに入れる（公式の優勝デッキ）
function deckGroups(){const pre=[...PRESETS,...loadUserPresets()],env=(window.ENV_DECKS&&ENV_DECKS.decks)||[];
  const all=[...pre,...env];const top=Object.keys(DECK_WR).sort((a,b)=>DECK_WR[b]-DECK_WR[a]).slice(0,DECK_TOP_N);
  const v=[...top,...DECK_ENV_EXTRA].map(n=>all.find(d=>d.name===n)).filter(Boolean);
  return [["マイデッキ","m",loadMyDecks()],["環境デッキ","v",v],["プリセット","p",pre],["noteの環境デッキ（10弾）","e",env]]}
// 効果の自動化率: 効果文のあるカード（枚数で数える。パートナー・事件も1枚）のうち自動で処理されるもの。CPUは100%のデッキだけ使う
function autoRate(d){let all=0,ok=0;const ng=[];
  for(const id of [...d.main,d.partner,d.caseN]){const c=DB[id];if(!c||!(c.f||c.hr||c.ci))continue;
    all++;if(window.FX&&FX.automated({n:id}))ok++;else ng.push(c)}
  return {all,ok,pct:all?Math.floor(ok/all*100):100,ng}}
function cpuReady(d){const r=autoRate(d);return r.ok===r.all}
function deckByKey(v){const [g,k]=String(v).split(":");const grp=deckGroups().find(x=>x[1]===g);return grp&&grp[2][+k]}
// 公式（タカラトミー）デッキレシピ。共有IDで見つからないとき、同じ文字列を公式のデッキコードとして取得する
async function fetchOfficialDeck(id){
  const r=await fetch(`https://www.takaratomy.co.jp/products/conan-cardgame/deckrecipe/show?d_code=${encodeURIComponent(id)}`);
  if(!r.ok)throw new Error("HTTP "+r.status);
  const h=await r.text();const m=h.match(/name=['"]deck['"]\s+value=['"]([^'"]+)['"]/);
  if(!m)return null;
  const j=JSON.parse(m[1].replace(/&quot;/g,'"').replace(/&amp;/g,"&"));
  if(!j||!j.partner||!j.partner[0]||!j.incident||!j.incident[0])return null;
  return {name:"公式レシピ",text:deckToText({partner:j.partner[0],caseN:j.incident[0],main:j.other||[]})};
}
async function fetchShareDeck(id){
  const r=await fetch(`https://conan-tcg-app.com/api/deck/share?share_id=${encodeURIComponent(id)}`,{headers:{Accept:"application/json"}});
  if(!r.ok)throw new Error("HTTP "+r.status);
  const j=await r.json();const k=j&&j.deck;
  if(k)return {name:k.name,text:deckToText({partner:k.partner_num,caseN:k.case_card_num,main:k.card_num_list})};
  let o=null;try{o=await fetchOfficialDeck(id)}catch(e){}
  if(o)return o;
  throw new Error("そのIDのデッキが見つかりません（共有リンクかIDを確認してください）");
}
function randomDeck(color){
  const pool=window.CARD_DB.filter(c=>(c.t==="キャラ"||c.t==="イベント")&&c.c===color&&!/P$/.test(c.n)&&!BANNED.includes(c.i));
  const byId={};for(const c of pool)if(!byId[c.i])byId[c.i]=c;
  const uniq=Object.values(byId);shuffle(uniq);
  const curve={1:2,2:3,3:3,4:3,5:3,6:2,7:2,8:2,9:1};
  const main=[];
  for(const [lv,k] of Object.entries(curve)){
    const xs=uniq.filter(c=>c.lv==lv&&(c.t==="キャラ"||Math.random()<.4)).slice(0,k);
    for(const c of xs)for(let i=0;i<3&&main.length<40;i++)main.push(c.n);
  }
  let i=0;const chars=uniq.filter(c=>c.t==="キャラ"&&c.lv<=6);
  while(main.length<40&&i<chars.length*3){const c=chars[i%chars.length];if(main.filter(x=>DB[x].i===c.i).length<3)main.push(c.n);i++}
  const partners=window.CARD_DB.filter(c=>c.t==="パートナー"&&c.c===color&&!/P$/.test(c.n));
  const cases=window.CARD_DB.filter(c=>c.t==="事件"&&c.c===color&&/先攻7/.test(c.df||"")&&!/P$/.test(c.n));
  return {name:`ランダム（${color}）`,text:deckToText({partner:pick(partners).n,caseN:pick(cases).n,main:main.slice(0,40)})};
}
function pick(a){return a[Math.floor(Math.random()*a.length)]}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  for(const y of a)if(y&&y.u)y.dz=1; // dz: 混ぜた後で、持ち主も順番を知らないカード（山札から出たら popDeck・detach で消える）。探索の ownShuf が、自分の山札のうちこの印のカードだけを混ぜ直す
  return a}

