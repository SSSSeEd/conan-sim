"use strict";
// カード個別効果（共通）部品と DEF（カードID→効果の表）。効果は js/effects/ の複数ファイルに分かれ、DEF["カードID"]={...} を足している。再録・パラレルは同じID。
// 各スクリプトは async で、選択は pickCards / yes を通す（CPUは ai 関数、人は画面で選ぶ）。

// ================= 共通ヘルパー =================
const idOf=x=>C(x).i;
const fieldOf=p=>p.field;
const allChars=()=>[...G.P[0].field,...G.P[1].field];
const isOpp=(p,x)=>ownerOf(x)!==p;
const lvOf=x=>Math.max(0,(C(x).lv||0)+(x.lvT||0)+(window.FX&&G?FX.lvBonus(x):0));
function hasTrait(x,t){
  if(x.trD&&x.trD.includes(t))return false; // 効果で失った特徴（毛利小五郎 B05101）
  if(x.trA&&x.trA.includes(t))return true;
  if((C(x).ct||"").split(",").includes(t))return true;
  const p=ownerOf(x);
  if(window.FX&&p&&p.field.includes(x)&&FX.traitAura(p,x,t))return true; // 現場のキャラが与える特徴（毛利小五郎 B10015）
  if(t==="喫茶ポアロ"&&p&&p.poaroT===G.turnNo)return true; // 榎本梓誘拐事件 B06095: このターン、自分のすべてのキャラは［喫茶ポアロ］を持つ
  if(t==="サッカー選手"&&p&&p.field.includes(x)&&["1065","1066"].includes(idOf(x)))return true; // 現場にいるこのキャラは［サッカー選手］を持つ
  if(t==="鈴木財閥"&&p&&p.field.includes(x)&&["1213","0560"].includes(idOf(x)))return true; // 富沢雄三 B11047・B05058
  if(t==="長野県警"&&p&&p.field.includes(x)&&["0900"].includes(idOf(x)))return true; // 現場にいるこのキャラは［長野県警を持つ］を持つ
  return false;
}
const hasColor=(x,col)=>(C(x).c||"").includes(col);
const partnerIs=(p,col)=>condOk("パートナー"+col,p);
const faceDownSet=x=>(x.set||[]).filter(s=>!s.up);

// AI用の評価: 相手のカードほど・レベルが高いほど優先
const aiScoreTarget=(p,x,how)=>(isOpp(p,x)?1000:-1000)+(how&&window.aiTgtScore?aiTgtScore(p,x,how):lvOf(x)*10+apOf(x)/1000);
const tgtHow=t=>/スタン/.test(t||"")?"st":/デッキの下/.test(t||"")?"bt":/リムーブ/.test(t||"")?"rm":null; // chooseChar の title から除去の種類を読む
// 点数は1枚1回だけ計算してから並べる（比べるたびに計算し直すと重い。点数は盤面を変えない純粋な計算なので、並びは同じ）
const aiBestTargets=(p,n=1,how)=>cs=>{const sc=new Map(cs.map(x=>[x,aiScoreTarget(p,x,how)]));return cs.slice().sort((a,b)=>sc.get(b)-sc.get(a)).filter(x=>isOpp(p,x)).slice(0,n)};
const aiCardValue=(p,x)=>{const c=C(x);let v=lvOf(x);if(c.ci)v+=2;if(c.t==="キャラ"&&lvOf(x)<=p.file.length+2)v+=3;if(!canPlayColor(c,p))v-=5;
  if(typeof ai2==="function"&&ai2(p,"val2"))v+=aiCardValue2(p,x,c);return v};
// val2（段階⑥）: 人間の捨て方に寄せる足し引き。SeEd「被りを捨て名前違いを残す」（実況 11/22 T4）・人と差の表 2-3 の a/b/c
//   a 同名が手札に（自分以外で）1枚以上あれば −1（初版の −3 は 4000戦 48.9%（47.9〜49.8）で悪化。同じくらいの価値の札の間で被りを先に捨てる「決め手」にとどめる。拾うときは別の名前を優先。どちらか1枚が先に捨てられ、残った1枚は元の点に戻る）
//   b 当分出せない重いキャラ（レベルがFILE＋3を超える、解決編の前）は、超えた分だけ −（今は使えないものを抱えない）
//   c 今の事件の色で使えるイベント（除去・ドローなど）は ＋2（レベルが低いだけで真っ先に捨てない）
//   d 変装を持つキャラは ＋2（カットインと同じく、コンタクトで使える。変装 disg がオンのとき）
// 重いカードを捨ててよい場面（SeEd 11/25「基本捨てるけど、キーカードや、解決編に入る3ターン目以降に先に仕掛けたいとき、相手が仕掛けてきそうなら捨てずに持っとく」）:
//   自分の2ターン目まで・キーカードでない（デッキ別CPUの deckHook "key"）・相手が仕掛けてきそうでない（相手が解決編か、証拠が事件レベルまで2枚以内）
function heavyDiscardOk(p,x){const o=opp(p);
  if(Math.ceil((G.turnNo||0)/2)>=3)return false;
  if(typeof deckHook==="function"&&deckHook(p,"key",x))return false;
  if(o.solved||o.ev.length>=(o.level||7)-2)return false;
  return true}
function aiCardValue2(p,x,c){let d=0;
  if(p.hand.some(y=>y!==x&&C(y).nm===c.nm))d-=1; // 拾うときも、手札に同名があれば別の名前を取る
  if(ai2(p,"val3")){ // b・c・d は val3（a と合わせた初版は 4000戦 49.2%（48.1〜50.3）だったので分けて測る）
    if(c.t==="キャラ"&&!p.solved&&heavyDiscardOk(p,x)){const over=lvOf(x)-(p.file.length+3);if(over>0)d-=over}
    if(c.t==="イベント"&&canPlayColor(c,p))d+=2;
    if(c.dg&&ai2(p,"disg"))d+=2}
  return d}

async function pickCards(p,title,body,cards,{min=0,max=1,ai,faceUp=true,can=null,show=true}={}){
  if(!cards.length)return [];
  if(p.cpu){
    let r=ai?ai(can?cards.filter(can):cards):cards.filter(y=>!can||can(y)).slice(0,max);
    r=r.slice(0,max);
    if(r.length<min)r=cards.slice(0,min);
    dl("pick",{who:p.idx,cpu:true,title,min,max,cands:dlCards(can?cards.filter(can):cards),chose:dlCards(r)});
    // リムーブするカードをCPUが選んだら、動かす前に見せる（手札・現場・リムーブエリアなど、プレイヤーが確認できる札）
    if(show&&r.length&&/リムーブ/.test(title))await showCards(p,`${p.name}: ${title}`,r.map(y=>C(y).nm).join("、"),r);
    return r;
  }
  const hr=await chooseCards(`${p.name}: ${title}`,body,cards,{min,max,faceUp,can,okLabel:"決定"});
  dl("pick",{who:p.idx,cpu:false,title,min,max,cands:dlCards(can?cards.filter(can):cards),chose:dlCards(hr)});
  return hr;
}
async function yes(p,title,body,aiVal=true){
  if(p.cpu){const v=!!(typeof aiVal==="function"?aiVal():aiVal);
    const r=G.sim&&G.sim.explore?!!explore(p,"はい/いいえ",[false,true],+v,o=>`${o?"はい":"いいえ"}: ${title}／${String(body).slice(0,40)}`):v;
    dl("yes",{who:p.idx,cpu:true,title,body:String(body||"").slice(0,60),v:r});return r}
  const hv=await ask(`${p.name}: ${title}`,body,[{label:"はい",value:true,primary:true},{label:"いいえ",value:false}]);
  dl("yes",{who:p.idx,cpu:false,title,body:String(body||"").slice(0,60),v:!!hv});return hv;
}
// CPUのカードが選択なしでリムーブされるとき（ランダム・デッキの上など）も、動かす前に見せる
async function showRm(o,title,cards){if(o&&o.cpu&&cards&&cards.length)await showCards(o,title,cards.map(y=>C(y).nm).join("、"),cards)}
// 自分で手札をリムーブするときの点数（低い札から捨てる）。デッキ別CPUが discardVal で足し引きできる（aoRm: 青探偵団はリムーブエリアに無い名前の［少年探偵団］を先に）
const discVal=(p,x)=>aiCardValue(p,x)+(typeof deckHook==="function"?deckHook(p,"discardVal",x):0);
// 手札を1枚リムーブ（choosePlayer が選ぶ）
async function discard(p,n=1,title="手札をリムーブ",chooser=p,filter=null){
  for(let i=0;i<n;i++){
    const cands=filter?p.hand.filter(filter):p.hand;if(!cands.length)return [];
    const [x]=await pickCards(chooser,title,`${p.name} の手札から1枚リムーブします。`,cands,{min:1,max:1,
      ai:cs=>chooser===p?cs.slice().sort((a,b)=>discVal(p,a)-discVal(p,b)):cs.slice().sort((a,b)=>aiCardValue(p,b)-aiCardValue(p,a))});
    if(x){detach(x);p.rm.push(x);log(`　${p.name} は手札の ${C(x).nm} をリムーブ`);
      if(G.fxBy&&G.fxBy!==p&&G.turn!==p.idx&&def(x)&&def(x).onDiscardedByOpp)await def(x).onDiscardedByOpp(p,x); // 弁崎素江 B05115: 相手ターンに相手の効果で手札からリムーブされたとき
      if(n===1)return [x]}
  }
  return [];
}
function drawN(p,n=1){draw(p,n);log(`　${p.name} はカードを${n}枚引いた`,"n")}
function gainEv(p,n=1){gainEvidence(p,n);log(`　${p.name} は証拠を${n}つ得た（証拠${p.ev.length}）`)}
function stunC(x){if(FX.guarded(x,"stun",G.fxBy)){log(`　${C(x).nm} は相手の効果でスタンされない`,"n");return}x.st="x";log(`　${C(x).nm} をスタン`,"n")}
function sleepC(x){if(FX.guarded(x,"sleep",G.fxBy)){log(`　${C(x).nm} は相手の効果でスリープされない`,"n");return}noteSlept(x);if(x.st==="a")x.st="s";log(`　${C(x).nm} をスリープ`,"n")}
function activateC(x){x.st=x.st==="x"?"s":"a";log(`　${C(x).nm} を${x.st==="a"?"アクティブ":"スリープ（スタンから）"}に`,"n")}
function toDeckBottom(x){const p=ownerOf(x);const wasField=p.field.includes(x);
  if(wasField&&G.fxBy&&G.fxBy!==p&&FX.saveLeave(p,x))return;
  if(wasField)FX.noteLeftSets(p,x,"move");
  if(wasField)dropSets(p,x);
  detach(x);resetMods(x);p.deck.push(x);log(`　${p.name} の ${C(x).nm} をデッキの下へ`,"n")}
function setTop(p,x){const c=popDeck(p);if(!c)return;x.set=x.set||[];x.set.push({c,up:false});log(`　${C(x).nm} にデッキの上から1枚を裏向きでセット`,"n");noteSetOn(ownerOf(x)||p,x)}

// 「スリープさせる」「スタンさせる」と題した選択では、すでにその状態のキャラは選べない（スリープはアクティブのみ、スタンはスタン中を除く）
function stateOkFor(title,y){
  if(/セット/.test(title))return true; // 「セットしてスリープさせる」は、セットも効果なので状態は問わない
  if(/スタン／スリープさせる/.test(title))return y.st!=="x";
  if(/スタンさせる/.test(title))return y.st!=="x";
  if(/スリープさせる/.test(title))return y.st==="a";
  return true}
// 現場のキャラを選ぶ（両者の現場から）
async function chooseChar(p,title,filter=()=>true,{ai,min=0}={}){
  let cs=allChars().filter(y=>filter(y)&&!immune(p,y)&&!FX.guardedFor(p,y,title)&&stateOkFor(title,y));
  if(G.evtBy===p){const f=cs.filter(y=>isOpp(p,y)&&def(y)&&def(y).forceByEvt);if(f.length)cs=f} // 吞口重彦 B08087: 相手はイベントの効果で選べるなら必ず選ぶ
  if(!cs.length){log(`　（対象なし）`,"n");return null}
  const [x]=await pickCards(p,title,"",cs,{min,max:1,ai:ai||aiBestTargets(p,1,tgtHow(title))});
  if(x&&(FX.negateBySet(p,x)||await negateChosen(p,x)))return null;
  if(x&&G.fxSrc&&isMR(G.fxSrc)&&ownerOf(G.fxSrc)===ownerOf(x))x.mrPick=G.turnNo; // 自分のMRの能力によって選ばれた（毛利蘭 B08014）
  return x||null;
}
// 毛利蘭 B10011【絆工藤新一】: 相手のイベントの効果では選べない（リムーブされない）
function immune(p,y){const q=ownerOf(y);if(!q||q===p||!q.field.includes(y))return false;
  {const d=def(y);if(d&&d.unselectable&&d.unselectable(q,y))return true} // 伊織無我 B03030【絆大岡紅葉】相手の能力や効果によって選ばれない
  if(q.field.some(z=>{const d=def(z);return d&&d.protectAlly&&d.protectAlly(q,z,y)}))return true; // 黒羽快斗 B05048: 自分の［中森青子］は選ばれない
  if(["0002","0514"].includes(idOf(y))&&condOk("絆江戸川コナン",q))return true; // 灰原哀【絆江戸川コナン】相手の能力や効果によって選ばれない
  if(q.field.some(h=>setEvents(h).some(s=>def(s)&&def(s).setShield&&def(s).setShield(q,h,y))))return true; // セットされたイベントが与える「相手のイベントでは選ばれない」
  return !!(G.evtBy===p&&idOf(y)==="1073"&&condOk("絆工藤新一",q))}
// 工藤新一 B04003【絆毛利蘭】【相手ターン中】【ターン1】: 自分の［毛利蘭］が相手の能力や効果で選ばれたら、相手は手札を1枚リムーブしないと無効
async function negateChosen(p,y){const q=ownerOf(y);
  if(q&&q!==p&&G.turn===p.idx)for(const z of q.field.slice()){const d=def(z);if(d&&d.onOppChoose&&z!==y&&await d.onOppChoose(q,z,y,p))return true} // 広田雅美 B08081: 選ばれたとき、相手が手札をリムーブしなければ無効
  if(!q||q===p||G.turn!==p.idx||!C(y).nm.includes("毛利蘭"))return false;
  const s=q.field.find(z=>idOf(z)==="0408"&&def(z)&&!turnCount(z,"shinRan")&&condOk("絆毛利蘭",q));if(!s)return false;useTurn(s,"shinRan");
  if(p.hand.length&&await yes(p,"工藤新一の効果",`手札を1枚リムーブしないと、${C(y).nm} を選んだ効果は無効になります。リムーブしますか？`,()=>p.hand.length>=2)){await discard(p,1);return false}
  log(`　${C(s).nm}: 効果は無効になった`,"n");return true}
// 効果で現場に出す（登場時が発動する）
async function enterByEffect(p,x,state="a"){
  if(p.field.length>=fieldMax(p)){
    const [t]=await pickCards(p,"スイッチ","現場が5体です。リムーブするキャラを選んでください。",p.field,{min:1,max:1,ai:cs=>cs.slice().sort((a,b)=>lvOf(a)-lvOf(b))});
    if(!t)return false;removeCard(t,"スイッチ");
  }
  detach(x);resetMods(x);x.st=FX.entersSleeping(x)?"s":state;x.fresh=true;x.viaAb=!G.evtBy;x.byFxT=G.turnNo;x.entSrc=G.fxSrc?{lv:C(G.fxSrc).lv||0,t:C(G.fxSrc).t}:null;p.field.push(x);mrReplace(p,x); // byFxT: 能力や効果によって登場した（阿笠博士 B01012）
  log(`　${p.name} は ${C(x).nm} を${state==="s"?"スリープ状態で":""}登場させた`);
  render();
  await FX.enter(p,x);
  return true;
}
// デッキの上からn枚見て、条件に合うカードを max 枚まで手札に。残りはデッキの下
async function lookTop(p,n,filter,{max=1,toField=null,title}={}){
  const xs=p.deck.slice(0,n);if(!xs.length)return [];
  const ok=xs.filter(filter);
  log(`　${p.name} はデッキの上から${xs.length}枚を見た`,"n");
  let got=[];
  if(!p.cpu){
    got=await chooseCards(`${p.name}: ${title||"デッキの上から見る"}`,ok.length?`デッキの上から${xs.length}枚。暗くなっているカードは条件に合わないので選べません。`:`デッキの上から${xs.length}枚。条件に合うカードはありません。`,xs,{min:0,max,can:y=>ok.includes(y),okLabel:toField?"登場させる":"手札に加える"});
  }else got=ok.slice().sort((a,b)=>aiCardValue(p,b)-aiCardValue(p,a)).slice(0,max);
  for(const x of got){detach(x);
    if(toField)await enterByEffect(p,x,toField);
    else{p.hand.push(x);x.kn=1;log(`　${p.name} は ${C(x).nm} を${toField?"登場させた":"手札に加えた"}`)}}
  let rest=xs.filter(x=>!got.includes(x));
  if(!p.cpu&&rest.length>1&&!G.over)rest=await orderCards(`${p.name}: 残りを好きな順番でデッキの下へ`,rest);
  for(const x of rest){detach(x);p.deck.push(x)}
  if(rest.length)log(`　残り${rest.length}枚をデッキの下へ`,"n");
  checkDeck(p);
  return got;
}
// 手札から条件に合うキャラを1枚まで登場
async function playFromHand(p,filter,title="手札から登場"){
  const cs=p.hand.filter(x=>C(x).t==="キャラ"&&filter(x));
  if(!cs.length)return null;
  const [x]=await pickCards(p,title,"登場させるキャラを選べます。",cs,{min:0,max:1,ai:c=>c.slice().sort((a,b)=>lvOf(b)-lvOf(a))});
  if(!x)return null;
  await enterByEffect(p,x,"a");return x;
}
async function moveSet(p,from){
  const fd=faceDownSet(from);if(!fd.length)return;
  const to=await chooseChar(p,"セットを移すキャラ",y=>p.field.includes(y)&&y!==from&&hasTrait(y,"サッカー選手")&&!faceDownSet(y).length,{ai:cs=>cs.slice(0,1)});
  if(!to)return;
  const s=fd[0];from.set.splice(from.set.indexOf(s),1);to.set=to.set||[];to.set.push(s);
  log(`　${C(from).nm} の裏向きのカードを ${C(to).nm} に移した`,"n");noteSetOn(p,to);
}
function removeSetCost(p,x){const fd=faceDownSet(x);if(!fd.length)return false;const s=fd[0];x.set.splice(x.set.indexOf(s),1);p.rm.push(s.c);log(`　${C(x).nm} の裏向きのカードを1枚リムーブ（コスト）`,"n");noteSetOff(p,x,s.c,true);return true}
function flipEvidence(p,n){const fd=p.ev.filter(e=>!e.up);if(fd.length<n)return false;for(let i=0;i<n;i++)fd[fd.length-1-i].up=true;log(`　${p.name} は裏向きの証拠を${n}つ表向きにした`,"n");return true}
const lookFilterColor=col=>x=>hasColor(x,col);
const turnCount=(x,key)=>(x.used&&x.used[key]&&x.used[key].t===G.turnNo)?x.used[key].n:0;
const useTurn=(x,key)=>{x.used=x.used||{};const n=turnCount(x,key)+1;x.used[key]={t:G.turnNo,n};return n};

// ================= カード定義 =================
const DEF={};

// ================= 環境デッキのカード（2026-10-30 追加） =================
// 共通の小さな処理
const nameOf=x=>x.nmT||C(x).nm;
const ALIAS={"0782":"怪盗キッド","0450":"本堂瑛海"}; // ロボット黒羽快斗: 現場にいるこのキャラは［怪盗キッド］としても扱う
const ALIAS_ALL={"1193":"伊織無我"}; // 和田進一 B11026: すべてのエリアで［伊織無我］としても扱う
const ALIAS_OFF={"1180":"工藤新一"}; // 日原誠人 B11012: 現場以外のエリアにあるこのキャラは［工藤新一］としても扱う
const namesOf=x=>{const n=[nameOf(x)];const p=ownerOf(x);if(ALIAS[idOf(x)]&&p&&p.field.includes(x))n.push(ALIAS[idOf(x)]);
  if(ALIAS_OFF[idOf(x)]&&!(p&&p.field.includes(x)))n.push(ALIAS_OFF[idOf(x)]);
  if(ALIAS_ALL[idOf(x)])n.push(ALIAS_ALL[idOf(x)]);
  for(const m of n.slice())if(/[＆&]/.test(m))n.push(...m.split(/\s*[＆&]\s*/).filter(Boolean)); // 複数名カード《A＆B》は全ての名前を持つ（ルール）
  return n};
const sameName=(a,b)=>namesOf(a).some(n=>namesOf(b).includes(n));
const named=(...ns)=>y=>namesOf(y).some(n=>ns.some(m=>n.includes(m)));
const isChar=y=>C(y).t==="キャラ";
const hasLeave=y=>/【現場リムーブ時】/.test(C(y).f||"");
function apTurn(x,v){x.apT+=v;log(`　${C(x).nm} をターン終了時までAP${v>=0?"＋":"－"}${Math.abs(v)}`,"n")}
// 手札から条件に合うカードを1枚公開（してもよい）。公開したら FX.onReveal（毛利蘭 B09004 など）
async function revealFromHand(p,filter,title,{must=false,ai}={}){
  const cs=p.hand.filter(filter);if(!cs.length)return null;
  const [y]=await pickCards(p,title,"公開するカードを選びます（公開したカードは手札に戻ります）。",cs,{min:must?1:0,max:1,ai:ai||(c=>c.slice(0,1)),show:false});
  if(!y)return null;y.kn=1;log(`　${p.name} は手札の ${C(y).nm} を公開`,"n");
  if(p.cpu)await showCards(p,`${p.name} が手札を公開`,C(y).nm,[y]);await FX.onReveal(p,y);return y}
// リムーブエリアから条件に合うキャラを1枚まで登場
async function enterFromRm(p,filter,title){
  const cs=p.rm.filter(y=>isChar(y)&&filter(y));if(!cs.length)return null;
  const [y]=await pickCards(p,title,"",cs,{ai:c=>c.slice().sort((a,b)=>lvOf(b)-lvOf(a)).slice(0,1)});
  if(!y)return null;await enterByEffect(p,y,"a");return y}
function millSelf(p,n){const xs=p.deck.slice(0,n);for(const y of xs){detach(y);p.rm.push(y)}if(xs.length)log(`　${p.name} はデッキの上から${xs.length}枚をリムーブ: ${xs.map(y=>C(y).nm).join("、")}`,"n");checkDeck(p);return xs}
// 〚捜査N〛: 相手はデッキの上からN枚を公開し、デッキの下に移す
function investigate(p,n){const o=opp(p);const xs=o.deck.slice(0,n);for(const y of xs){detach(y);o.deck.push(y)}
  log(`　〚捜査${n}〛${o.name} のデッキの上: ${xs.map(y=>`${C(y).nm}(Lv${C(y).lv||0})`).join("、")||"なし"}`,"n");return xs}
const rmBy=(p,t)=>{if(t)removeCard(t,"効果",{by:p,effect:true})};
const oppHas=(p,f)=>opp(p).field.some(y=>f(y)&&!immune(p,y));
// 「AP8000以下のキャラを1枚まで選び、リムーブする」などをまとめて
async function rmChar(p,f,title="リムーブするキャラ"){const t=await chooseChar(p,title,f);rmBy(p,t);return t}
async function bottomChar(p,f,title="デッキの下に移すキャラ"){const t=await chooseChar(p,title,f);if(t)toDeckBottom(t);return t}
const apLe=v=>y=>apOf(y)<=v,lvLe=v=>y=>lvOf(y)<=v;
// 宣言能力の部品: 【スリープ】コスト
// G.costFree={x}: 楠川探偵 B05033 など「コストを支払う代わりに」宣言したとき、x のスリープのコストは払わない（hooks.js の abilities）
const sleepCost=(x)=>{if(G.costFree&&G.costFree.x===x){log(`　（コストの代わりに支払い済み: ${C(x).nm} はスリープしない）`,"n");return}noteSlept(x);x.st="s";log(`　コスト: ${C(x).nm} をスリープ`,"n")};
const myTurn=p=>G.turn===p.idx;

// 色をまたいで使う部品（各デッキの所にあったものをここへ移した）
const giveKw=(y,k)=>{if(!y.kw.includes(k))y.kw.push(k);log(`　${C(y).nm} はターン終了時まで〚${k}〛`,"n")};
const setCardsAll=()=>allChars().filter(y=>faceDownSet(y).length);
async function removeAnySet(p,title){const cs=setCardsAll();const [y]=await pickCards(p,title,"",cs,{min:1,max:1,ai:c=>c.slice().sort((a,b)=>isOpp(p,b)-isOpp(p,a))});if(!y)return null;removeSetCost(ownerOf(y),y);return y}
function toHandFromField(t){const q=ownerOf(t);if(G.fxBy&&G.fxBy!==q&&FX.saveLeave(q,t))return;FX.noteLeftSets(q,t,"move");dropSets(q,t);detach(t);resetMods(t);q.hand.push(t);log(`　${q.name} の ${C(t).nm} を手札に移した`,"n")}
const setTotal=cs=>cs.reduce((n,y)=>n+faceDownSet(y).length,0);
async function pickRmToHand(p,f,title){const [y]=await pickCards(p,title,"",p.rm.filter(f),{max:1,ai:c=>c.slice().sort((a,b)=>lvOf(b)-lvOf(a)).slice(0,1)});rmToHand(p,y);return y}
