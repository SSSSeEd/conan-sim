"use strict";
// ================= 状態 =================
let G=null;let UID=1;
function inst(n){return {u:UID++,n,st:"a",fresh:false,apM:0,apT:0,apC:0,lpM:0,lpT:0,kw:[],set:[],used:{}}}
function C(x){return DB[x.n]}
function mkPlayer(idx,name,deck,cpu){
  const p={idx,name,cpu,deck:shuffle(deck.main.map(inst)),hand:[],field:[],partner:inst(deck.partner),pLoc:"area",
    pa:[],caseC:inst(deck.caseN),solved:false,level:7,file:[],ev:[],rm:[],usedHand:false,hinted:false,refreshed:false,lost:false};
  return p;
}
const opp=p=>G.P[1-p.idx];
const fieldMax=p=>window.FX&&FX.fieldMax?FX.fieldMax(p):5; // 現場に置けるキャラの上限（探偵の目 PR067 で4）
const cur=()=>G.P[G.turn];
function caseLevel(p,first){
  const t=C(p.caseC).df||"先攻7 後攻6";const m=t.match(/先攻\s*(\d+)\s*後攻\s*(\d+)/);
  if(!m)return 7;return first?+m[1]:+m[2];
}
function colorsOf(s){return [...(s||"")].filter(ch=>COLOR_VAR[ch])}
function apOf(x){const c=C(x);return (c.ap||0)+x.apM+x.apT+x.apC+(x.apA||0)+(window.FX?FX.apBonus(x):0)}
function lpOf(x){const c=C(x);return (c.lp||0)+x.lpM+x.lpT+(window.FX&&FX.lpBonus?FX.lpBonus(x):0)}
function ownerOf(x){for(const p of G.P){if(p.field.includes(x)||p.partner===x||(p.pa||[]).includes(x)||p.hand.includes(x)||p.caseC===x||p.file.includes(x)||p.ev.includes(x)||p.rm.includes(x)||p.deck.includes(x))return p}return null}
function zoneOf(x){const p=ownerOf(x);if(!p)return null;
  if(p.partner===x)return p.pLoc==="file"?"file":"partner";
  if((p.pa||[]).includes(x))return "pa";
  for(const z of ["field","hand","file","ev","rm","deck"])if(p[z].includes(x))return z;
  if(p.caseC===x)return "case";return null}
function detach(x){x._shown=null;x.kn=0;x.dz=0;const p=ownerOf(x);if(!p)return null;
  if(p.field.includes(x)&&G&&G.turn!==p.idx&&isMR(x))x.paPend=G.turnNo; // MRが相手ターン中に現場を離れた（行き先に置かれたあと runQueue がパートナーエリアへ移す。engine.js の mrSweep）
  if(p.field.includes(x)&&x.set&&x.set.length&&typeof dropSets==="function")dropSets(p,x); // 現場を離れるキャラにセットされていたカードは必ずリムーブ（個別処理で漏れた経路の保険。dropSets済みなら空）
  for(const z of ["field","pa","hand","file","ev","rm","deck"]){const i=(p[z]||[]).indexOf(x);if(i>=0){p[z].splice(i,1);
  if(z==="rm"&&G&&G.queue&&C(x).t==="キャラ")G.queue.push({rmLeft:true,x,p}); // リムーブエリアから離れたときの効果（effects.js の onLeave）
  return p}}return p}

// 条件タグの判定
function condOk(tag,p){
  let m;
  if((m=tag.match(/^パートナー(.+)$/))){const pc=window.FX&&FX.partnerColor?FX.partnerColor(p):C(p.partner).c;return colorsOf(m[1]).every(ch=>(pc||"").includes(ch))}
  if(tag==="事件編")return !p.solved; // 「事件(.+)」より先に判定する（先に判定しないと事件の色・特徴として比べられて常に偽になる）
  if((m=tag.match(/^事件(.+)$/))){const want=m[1];const cc=C(p.caseC);const cols=colorsOf(want.replace(/＆/g,""));
    if(cols.length&&cols.length===want.replace(/＆/g,"").length)return cols.every(ch=>(cc.c||"").includes(ch));
    return (cc.ct||"").includes(want)||cc.nm.includes(want)}
  if(tag==="自分ターン中")return G.turn===p.idx;
  if(tag==="相手ターン中")return G.turn!==p.idx;
  if(tag==="解決編")return p.solved;
  if(tag==="事件編")return !p.solved;
  if((m=tag.match(/^絆(.+)$/)))return p.field.some(y=>C(y).nm.includes(m[1]));
  if((m=tag.match(/^FILE(\d+)$/)))return p.file.length>=+m[1];
  return null; // 判定対象外のタグ
}
// 相手のアクティブ状態のキャラを指定してアクションできるか（与えられた能力・セットされたイベントも含める）
// 「レベルN以上のアクティブ状態のキャラを指定してアクションできる」は kw「アクティブ指定LvN」（target を渡すとレベルも見る）
function hitsActive(x,p,target){const ks=[...x.kw,...(window.FX&&FX.kwExtra?FX.kwExtra(x,p):[])];
  if(ks.includes("アクティブ指定セット")&&(!target||(target.set||[]).some(s=>!s.under)))return true; // 服部平次 B03032: カードがセットされているアクティブ状態のキャラ
  return ks.includes("アクティブ指定")||ks.some(k=>{const m=k.match(/^アクティブ指定Lv(\d+)$/);return !!m&&(!target||lvOf(target)>=+m[1])})}
// 効果文を行ごとに「行頭の条件タグ」と「残り」に分けたもの（文字列だけで決まるので、同じ効果文は1回だけ分ける。速さのため）
const KW_LINES=new Map();
function kwLines(f){f=f||"";let r=KW_LINES.get(f);if(r)return r;r=[];
  for(const line of f.split("\n")){let s=line.trim(),m;const tags=[];while((m=s.match(/^【([^】]+)】/))){tags.push(m[1]);s=s.slice(m[0].length)}r.push({tags,rest:s})}
  KW_LINES.set(f,r);return r}
// 常在キーワード（行頭の条件タグを満たした〚〛）
function staticKw(x,p){
  const out={rush:false,rushC:false,rushE:false,swift:false,bullet:false,misread:0,noGuard:false,guardSleep:false,mustGuard:false};
  const c=C(x);
  for(const {tags,rest} of kwLines(c.f)){
    let s=rest,ok=true,m;
    for(const t of tags){const r=condOk(t,p);if(r===false){ok=false}else if(r===null){ok=false}}
    if(!ok)continue;
    if((m=s.match(/^〚([^〛]+)〛/))){const k=m[1];
      if(k==="突撃")out.rush=true;else if(k==="突撃［キャラ］")out.rushC=true;else if(k==="突撃［事件］")out.rushE=true;else if(k==="突撃［レベル4以下のキャラ］")out.rushC4=true;
      else if(k==="迅速")out.swift=true;else if(k==="ブレット")out.bullet=true;
      else if((m=k.match(/^ミスリード(\d+)/)))out.misread+=+m[1];}
    if(/^このキャラは[^「」（]*ガードできない/.test(s))out.noGuard=true;
    if(/^このキャラはスリープ状態でもガードできる/.test(s))out.guardSleep=true;
  }
  for(const k of [...x.kw,...(window.FX&&FX.kwExtra?FX.kwExtra(x,p):[])]){if(k==="突撃")out.rush=true;if(k==="突撃［キャラ］")out.rushC=true;if(k==="突撃［事件］")out.rushE=true;if(k==="迅速")out.swift=true;if(k==="ブレット")out.bullet=true;if(k==="必ずガード")out.mustGuard=true;if(k==="突撃［キャラ］喪失")out.rushC=false}
  return out;
}
// カットインのAP。他のカードから与えられたカットイン（工藤新一 B07003 など）も含めて一番大きい値
function cutinAp(x,p){
  const own=ownCutinAp(x,p),g=window.FX?FX.grantedCutin(p,x):null;
  return g!=null&&(own==null||g>own)?g:own;
}
// 今使えるカットインか（行頭の条件タグを満たす行があるか）
function cutinUsable(x,p){
  if(window.FX&&FX.grantedCutin(p,x)!=null)return true;
  return ownCutinOk(x,p);
}
function ownCutinOk(x,p){
  const t=C(x).ci;if(!t)return false;
  return t.split("\n").some(line=>{if(!line.includes("【カットイン】"))return false;
    let s=line.replace("【カットイン】",""),m;while((m=s.match(/^【([^】]+)】/))){if(condOk(m[1],p)===false)return false;s=s.slice(m[0].length)}return true});
}
function ownCutinAp(x,p){
  const t=C(x).ci;if(!t)return null;
  let best=null;
  for(const line of t.split("\n")){
    let s=line.replace("【カットイン】",""),ok=true,m;
    while((m=s.match(/^【([^】]+)】/))){const r=condOk(m[1],p);if(r===false)ok=false;s=s.slice(m[0].length)}
    if(!ok)continue;
    const a=s.match(/^AP[＋+](\d+)/);if(a)best=Math.max(best||0,+a[1]);
    // 世良真純 B10058: 自分の手札が2枚以下の場合、代わりにAP＋3000（このカードは手札に数えない）
    const h=s.match(/^AP[＋+]\d+、自分の手札が(\d)枚以下の場合、代わりにAP[＋+](\d+)/);
    if(h&&p.hand.filter(y=>y!==x).length<=+h[1])best=Math.max(best||0,+h[2]);
    // 島袋弥琴 B11024・毛利蘭 B11015: AP＋1000、〚カード名［X］〛に【カットイン】する場合、代わりにAP＋3000
    const r=s.match(/^AP[＋+]\d+、((?:〚(?:カード名)?［[^］]+］〛か?)+)に【カットイン】する場合、代わりにAP[＋+](\d+)/);
    const mn=G&&G.contact&&(p.field.includes(G.contact.a)?G.contact.a:G.contact.d);
    if(r&&mn&&[...r[1].matchAll(/［([^］]+)］/g)].some(q=>C(mn).nm.includes(q[1])))best=Math.max(best||0,+r[2]);
    // 犯人 PR158: リムーブエリアにある［犯人］1枚につきAP＋2000（このカードも含める）
    const b=s.match(/^自分のリムーブエリアにある〚カード名［([^］]+)］〛1枚につき、AP[＋+](\d+)（このカードも含める）/);
    if(b)best=Math.max(best||0,+b[2]*(p.rm.filter(y=>y!==x&&C(y).nm===b[1]).length+1));
    // 黒田兵衛 B05095: 自分の現場にいる［特徴］のキャラ1枚につき
    const t=s.match(/^自分の現場にいる〚特徴［([^］]+)］〛のキャラ1枚につき、AP[＋+](\d+)/);
    if(t)best=Math.max(best||0,+t[2]*p.field.filter(y=>(C(y).ct||"").split(",").includes(t[1])).length);
    // 〚カード名［A］〛か〚［B］〛／〚特徴［T］〛のキャラ に【カットイン】する場合（今コンタクトしている自分のキャラで判定）
    const mine=G&&G.contact&&(p.field.includes(G.contact.a)?G.contact.a:G.contact.d);
    const u=s.match(/^((?:〚(?:カード名)?［[^］]+］〛か?)+)に【カットイン】する場合、AP[＋+](\d+)/);
    if(u&&mine&&[...u[1].matchAll(/［([^］]+)］/g)].some(m=>C(mine).nm.includes(m[1])))best=Math.max(best||0,+u[2]);
    const v=s.match(/^〚特徴［([^］]+)］〛のキャラに【カットイン】する場合、AP[＋+](\d+)/);
    const w=line.match(/【(青|赤|黄|緑|白|黒)】のキャラに【カットイン】する場合、AP[＋+](\d+)/); // バーボン PR087（効果の後ろに続く）・テキーラ B08086（行頭。条件タグと同じ形なので line で見る）
    // 仮面ヤイバー B02006: AP＋1000、レベル5以下の〚特徴［少年探偵団］〛のキャラに【カットイン】する場合、代わりにAP＋3000
    const lt=s.match(/^AP[＋+]\d+、レベル(\d+)以下の〚特徴［([^］]+)］〛のキャラに【カットイン】する場合、代わりにAP[＋+](\d+)/);
    if(lt&&mine&&lvOf(mine)<=+lt[1]&&(C(mine).ct||"").split(",").includes(lt[2]))best=Math.max(best||0,+lt[3]);
    if(w&&mine&&(C(mine).c||"").includes(w[1]))best=Math.max(best||0,+w[2]);
    if(v&&mine&&(C(mine).ct||"").split(",").includes(v[1]))best=Math.max(best||0,+v[2]);
  }
  return best;
}
function disguiseOk(x,p){
  const t=C(x).dg;if(!t)return false;
  if(p.noDisg===G.turnNo)return false; // 茶木神太郎 B11045 のヒラメキ: このターン中は【変装】を使用できない
  const tags=[...t.matchAll(/【([^】]+)】/g)].map(m=>m[1]).filter(s=>s!=="変装");
  return tags.every(tg=>condOk(tg,p)!==false);
}
function canPlayColor(card,p,viaHint){if(window.FX&&FX.ignoreCaseColor&&FX.ignoreCaseColor(card,p,viaHint))return true;const cc=C(p.caseC).c||"";return colorsOf(card.c).every(ch=>cc.includes(ch))}

// ================= ログ =================
// 記録に残してから画面に出す（画面への表示は ui.js の uiLog）
function log(msg,cls){if(G&&G.rec){G.rec.log.push([G.turnNo,msg]);(G.logC=G.logC||[]).push(cls||"")} // logC: 再開したときにログの色を戻す用
  if(G&&G.sim)return; // 探索中の試しの手番は画面に出さない
  uiLog(msg,cls)}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
