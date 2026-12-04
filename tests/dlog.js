// 詳しい対戦ログ（js/dlog.js）: 1戦ずつ保存し、3戦を超えたら古い順に消える。テキスト化が通常ログと同じターン番号で読める
const assert=require("assert");const H=require("../tools/headless");
module.exports=[
  ["4戦すると直近3戦だけ残り、手札・ドロー・選択・ガード/カットイン・探索の記録が入る",async()=>{
    const w=H.load({seed:3,init:{SIM_SAVE:1}});const ds=w.ev("PRESETS").map(d=>w.parseDeckText(d.text));
    const starts=[];
    for(let i=0;i<4;i++){const r=await H.play(w,{decks:[ds[0],ds[1]],search:[true,true]});assert.ok(r.over,"決着");starts.push(w.__G().rec.start);await new Promise(r=>setTimeout(r,2))}
    const all=w.dlLoad();assert.strictEqual(all.length,3);
    assert.ok(!all.some(r=>r.start===starts[0])||new Set(starts).size<4,"最初の1戦が消えている");
    const r=all[2],kinds=new Set(r.ev.map(e=>e.k));
    for(const k of ["turnStart","turnEnd","draw","pick"])assert.ok(kinds.has(k),k+" の記録がない");
    const t=w.dlText(r);
    assert.ok(/— 1ターン目: /.test(t),"通常ログのターン番号");assert.ok(t.includes("【手番開始・盤面】")&&t.includes("【ドロー】")&&t.includes("【選択(CPU)】"));
    assert.ok(r.log.length>10&&r.winner!=null);
    // 手番開始の記録は通常ログの「— Nターン目 —」より後ろに入る
    assert.ok(t.indexOf("— 1ターン目")<t.indexOf("【手番開始・盤面】"));
    assert.ok(!w.warns.length,w.warns.slice(0,2).join("/"))}],
  ["探索の試しの手番や大量対戦（SIM_FAST）では記録しない",async()=>{
    const w=H.load({seed:4});const ds=w.ev("PRESETS").map(d=>w.parseDeckText(d.text));
    await H.play(w,{decks:[ds[0],ds[1]],search:[true,true]});
    assert.strictEqual(w.dlLoad().length,0);assert.strictEqual(w.__G().dlog.length,0)}],
];

// ---- 短縮版を読み戻して、元のイベントと一致することを確かめる（情報が落ちていないことの確認）----
function expand(t){
  const L=t.split("\n"),di=L.indexOf("カード辞書:"),li=L.indexOf("## ログ"),D={};
  for(const l of L.slice(di+1,li)){const m=/^#(\d+)=(.*)$/.exec(l);D["#"+m[1]]=m[2]}
  const un=tok=>{const m=/^(#\d+)(?:x(\d+))?$/.exec(tok);return m?Array(+(m[2]||1)).fill(D[m[1]]):[tok]};
  const cl=s=>s==="-"?[]:s.split(" ").flatMap(un);
  const tl=s=>{const m=/^(#\d+)(.*)$/.exec(s);return D[m[1]]+m[2]};   // #n + 後ろ
  const fl=s=>{const m=/^(#\d+)(\([SX]\))?:(\d+)$/.exec(s);return D[m[1]]+(m[2]||"")+"AP"+m[3]};
  const S=" ¦ ",out=[],last={},log=[];
  for(let i=li+1;i<L.length;i++){const l=L[i];const f=l.split(S),h=f[0].split(" ");
    const pn=x=>+x[1];
    if(l==="[始]"||l==="[終]"){const k=l==="[始]"?"turnStart":"turnEnd",b=[];
      while(/^P\d /.test(L[i+1]||"")){i++;const fs=L[i].split(S),who=+fs[0][1];const o=last[who]||{hand:[],field:[],file:0,ev:0,level:0,solved:0,rm:0,deck:0,partner:""};const n={...o,hand:[...o.hand],field:[...o.field],who};
        let first=fs[0].slice(3);const parts=[first,...fs.slice(1)];
        for(const p of parts){const sp=p.indexOf(" "),key=p.slice(0,sp),v=p.slice(sp+1);
          if(key==="手"){if(!last[who])n.hand=cl(v);else for(const x of v.split(" ")){const [c]=un(x.slice(1));const sgn=x[0],name=D[x.slice(1)];const arr=n.hand;if(sgn==="+")arr.push(name);else arr.splice(arr.indexOf(name),1)}}
          else if(key==="場"){if(!last[who])n.field=v==="-"?[]:v.split(" ").map(fl);else for(const x of v.split(" ")){const s=fl(x.slice(1));if(x[0]==="+")n.field.push(s);else n.field.splice(n.field.indexOf(s),1)}}
          else n[{file:"file",ev:"ev",lv:"level",solved:"solved",rm:"rm",deck:"deck",pt:"partner"}[key]]=key==="pt"?v:+v}
        last[who]=n;b.push(n)}
      out.push({k,b:[0,1].filter(q=>last[q]).map(q=>last[q])});continue} // 変化のないプレイヤーは行が省かれる＝前回と同じ
    if(h[0]==="引")out.push({k:"draw",who:pn(h[1]),cards:cl(h.slice(2).join(" ")),tag:f[1]||""});
    else if(h[0]==="マリガン"){const m=/^マリガン P(\d) 手 (.*) 戻 (.*)$/.exec(l);out.push({k:"mull",who:+m[1],hand:cl(m[2]),back:cl(m[3])})}
    else if(h[0]==="選"){const [mn,mx]=f[2].split("-");out.push({k:"pick",who:pn(f[0].split(" ")[1]),cpu:f[0].endsWith("*"),title:f[1],min:+mn,max:+mx,cands:cl(f[3]),chose:cl(f[4])})}
    else if(h[0]==="諾否")out.push({k:"yes",who:pn(f[0].split(" ")[1]),cpu:f[0].endsWith("*"),title:f[1],body:f[2],v:f[3]==="1"});
    else if(h[0]==="ガード"){const o=f[7].split(" ").map(Number);out.push({k:"guard",who:pn(f[0].split(" ")[1]),cpu:f[0].endsWith("*"),atk:D[f[1]],apAtk:+f[2],target:f[3]==="事件"?"事件":tl(f[3]),cands:f[4]==="-"?[]:f[4].split(" ").map(tl),chose:f[5]==="-"?"":tl(f[5]),hand:cl(f[6]),oHand:o[0],oField:o[1],ev:o[2],oEv:o[3]})}
    else if(h[0]==="接触"){const o=f[9].split(" ").map(Number);out.push({k:"contact",who:pn(f[0].split(" ")[1]),cpu:f[0].endsWith("*"),tp:f[1]==="1",mine:tl(f[2]),theirs:tl(f[3]),need:+f[4],cuts:f[5]==="-"?[]:f[5].split(" ").map(tl),dis:cl(f[6]),
      chose:f[7]==="-"?"":tl(f[7].replace(/\((カ|変装)\)$/,""))+(/変装\)$/.test(f[7])?"(変装)":"(カットイン)"),hand:cl(f[8]),oHand:o[0],oRm:o[1]})}
    else if(h[0]==="探索")out.push({k:"search",who:pn(f[0].split(" ")[1]),pick:f[1],plans:f.slice(2).map(x=>{const j=x.indexOf(" ");return [x.slice(j+1),+x.slice(0,j)]})});
    else if(h[0]==="コンボ表")out.push({k:"combo",who:pn(f[0].split(" ")[1]),how:f[1]});
    else if(h[0]==="脅威")out.push({k:"threat",who:pn(f[0].split(" ")[1]),gainMax:+f[1],gainMin:+f[2],need:+f[3],lethal:f[4]==="1",parts:f[5]?f[5].split(","):[]});
    else if(h[0]==="人案")out.push({k:"humanPlan",who:pn(f[0].split(" ")[1]),...JSON.parse(f.slice(1).join(S))});
    else if(h[0]==="勝切")out.push({k:"fin",who:pn(f[0].split(" ")[1]),need:+f[1],mis:+f[2],swift:f[3]||""});
    else log.push(l)}
  return {ev:out,log}}
const norm=e=>{const o={};for(const k of Object.keys(e).sort())if(k!=="t"&&k!=="li")o[k]=e[k];for(const k of ["hand","cands","chose","cards","back"])if(Array.isArray(o[k]))o[k]=[...o[k]].sort();return o};
module.exports.push(["短縮版を読み戻すと、元のイベント(手札・ドロー・選択・ガード・カットイン・探索・盤面)とログが全部一致する",async()=>{
  const w=H.load({seed:11,init:{SIM_SAVE:1}});const ds=w.ev("PRESETS").map(d=>w.parseDeckText(d.text));
  for(let i=0;i<3;i++){await H.play(w,{decks:[ds[i%2],ds[(i+1)%2]],search:[true,i%2===0]});
    const r=w.dlLoad().pop(),t=w.dlCompact(r),x=expand(t),T=w.dlText(r);
    assert.strictEqual(x.log.join("\n"),r.log.map(l=>l[1]).join("\n"),"通常ログが同じ");
    const rev=w.dlEvs(r);
    assert.strictEqual(x.ev.length,rev.length,"イベント数");
    rev.forEach((e,j)=>{
      let a=e,b=x.ev[j];
      if(e.k==="turnStart"||e.k==="turnEnd"){ // 盤面は両者の全項目で比べる（辞書順は問わない）
        const nb=bs=>bs.map(q=>({who:q.who,hand:[...q.hand].sort(),field:[...q.field].sort(),file:q.file,ev:q.ev,level:q.level,solved:q.solved?1:0,rm:q.rm,deck:q.deck,partner:q.partner}));
        a={k:e.k,b:nb(e.b)};b={k:b.k,b:nb(b.b)}}
      assert.strictEqual(JSON.stringify(norm(b)),JSON.stringify(norm(a)),`${j}番目 ${e.k}`)});
    assert.ok(t.length<T.length,`短縮版が短い ${t.length} < ${T.length}`);console.log(`   (参考) ${i+1}戦目 テキスト版${T.length}字 → 短縮版${t.length}字`)}}]);
module.exports.push(["人の手番の盤面(snap)はJSONにだけ入り、tools/agree.js で同じ盤面からCPUが同じ手を再現できる（探索なしなら全項目一致）",async()=>{
  const {execFileSync}=require("child_process"),fs=require("fs"),os=require("os"),path=require("path");
  const w=H.load({seed:5,init:{SIM_SAVE:1}});const D=[...w.ev("PRESETS"),...w.ENV_DECKS.decks];
  // 席0を「人」として記録する（dlSnap は人の手番だけ残すので、テストでは席0の手番でも残すように差し替える）
  w.ev('dlSnap=function(p){if(!dlOn()||p.idx!==0)return;dl("snap",{who:p.idx,g:packRefs({cfg:G.cfg,P:G.P,turn:G.turn,turnNo:G.turnNo,first:G.first,queue:G.queue,phase:G.phase,showOppHand:G.showOppHand})})}');
  const out=[];
  for(let i=0;i<2;i++){await H.play(w,{decks:[w.parseDeckText(D[i*5].text),w.parseDeckText(D[i*11+3].text)],search:[false,false]});out.push(w.dlLoad().pop())}
  const r=out[0];assert.ok(r.ev.some(e=>e.k==="snap"),"snap がある");
  assert.ok(!/【snap】|"k":"snap"/.test(w.dlText(r))&&!/snap/.test(w.dlCompact(r)),"テキスト版・短縮版には出ない");
  const f=path.join(os.tmpdir(),`agree-test-${process.pid}.json`);fs.writeFileSync(f,JSON.stringify(out));
  const res=JSON.parse(execFileSync("node",[path.join(H.ROOT,"tools/agree.js"),f,"--nosearch","--runs","1"],{encoding:"utf8"}));fs.unlinkSync(f);
  assert.ok(res.turns>=5,"照合した手番 "+res.turns);assert.strictEqual(res["全項目一致"],"100.0%")}]);
module.exports.push(["対戦記録と詳しい対戦ログに、CPUの版（CPU_VER）が残る（tools/seed_stats.js が版ごとに集計する）",async()=>{
  const w=H.load({seed:7,init:{SIM_SAVE:1}});const D=[...w.ev("PRESETS"),...w.ENV_DECKS.decks];
  await H.play(w,{decks:[w.parseDeckText(D[0].text),w.parseDeckText(D[1].text)],search:[false,false]});
  const ver=w.ev("CPU_VER");assert.ok(/^\d{4}-\d{2}-\d{2}[a-z]?$/.test(ver),"CPU_VER は日付（同じ日の2つ目以降は末尾に b, c …） "+ver);
  assert.strictEqual(w.__G().rec.cpuVer,ver);assert.strictEqual(w.dlLoad().pop().cpuVer,ver)}]);
module.exports.push(["人の手番の終わりに、人の案（humanPlan: 出した札・アシスト・能力先・ヒント・候補内か）が残り、テキスト版・短縮版にも出る。CPUの手番には残らない",async()=>{
  const w=H.load({seed:9,init:{SIM_SAVE:1}});const D=[...w.ev("PRESETS"),...w.ENV_DECKS.decks];
  w.ev("dlIsHuman=p=>p.idx===0"); // 席0を「人」として扱う（中身はCPUが指す）
  let n=0,inC=0,ok=0;
  for(let i=0;i<3;i++){await H.play(w,{decks:[w.parseDeckText(D[i*3].text),w.parseDeckText(D[i*7+2].text)],search:[true,true]});
    const r=w.dlLoad().pop(),hp=r.ev.filter(e=>e.k==="humanPlan");
    assert.ok(hp.length>=2,"humanPlan がある");assert.ok(hp.every(e=>e.who===0&&!e.err),"席0だけ・エラーなし");
    // 手番ごとに1つ（決着した手番も含む）
    assert.strictEqual(new Set(hp.map(e=>e.t)).size,hp.length,"同じ手番に2つ無い");
    for(const e of hp){n++;const h=e.plan;
      assert.ok(typeof h.play==="string"&&[0,1].includes(h.assist)&&[0,1].includes(h.abFirst)&&typeof h.hint==="number","項目の形");
      assert.ok(["chara","case","不明"].includes(h.act)&&h.keep==="不明","act/keep");
      assert.ok(typeof e.inCands==="boolean"&&Array.isArray(e.out)&&e.inCands===!e.out.length,"候補内か");
      if(e.inCands)inC++;
      // 出した札は、その手番の通常ログの「登場させた／使用した」の最初の札と同じ
      const L=r.log.filter(([t])=>t===e.t).map(x=>x[1]),u=L.find(m=>new RegExp("^"+r.names[0]+" は (.+?)（Lv\\d+）を登場させた$|^"+r.names[0]+" はイベント (.+?) を使用した$").test(m));
      if(h.play==="none")assert.ok(!u,"出していない");else if(u&&u.includes(h.playNm))ok++}
    const T=w.dlText(r),c=w.dlCompact(r);assert.ok(T.includes("【人の案】")&&c.includes("人案 P0"),"テキスト版・短縮版に出る");
    // 短縮版から読み戻せる
    const x=expand(c).ev.filter(e=>e.k==="humanPlan"),y=w.dlEvs(r).filter(e=>e.k==="humanPlan");
    assert.strictEqual(JSON.stringify(x.map(norm)),JSON.stringify(y.map(norm)),"短縮版の読み戻し")}
  assert.ok(ok>=n*0.5,`出した札がログと合う ${ok}/${n}`);
  // 探索ありのCPUが席0なら、選ぶ案は turnPlans の中なので、ほとんど候補内
  assert.ok(inC>=n*0.6,`候補内 ${inC}/${n}`);console.log(`   (参考) 人の案 ${n}手番、候補内 ${inC}`)}]);
module.exports.push(["planOfHuman: 行動の並びから案を直す（アシスト先・能力先・アクション先・突撃の動かし方・候補外の理由）",async()=>{
  const w=H.load({seed:1});const f=w.ev("planOfHuman"),c=(k,n,tg)=>({kind:k,card:n?{n,nm:n}:null,target:tg});
  const eq=(a,b)=>assert.strictEqual(JSON.stringify(a),JSON.stringify(b));
  const ctx={partner:"P",plans:[{play:"A",assist:0,abFirst:0,ab:""},{play:"B",assist:1,abFirst:0,ab:""},{play:"none",assist:0,abFirst:0,ab:""},{play:"A",assist:0,abFirst:1,ab:""}]};
  let r=f([c("assist","P"),c("use","B"),c("action","B","事件"),c("reason","X")],ctx);
  eq([r.plan.play,r.plan.assist,r.plan.act,r.plan.order,r.plan.ab,r.inCands],["B",1,"case","","none",true]);
  r=f([c("reason","X"),c("ability:y","Z"),c("use","A"),c("hint"),c("hintUse","Q")],ctx);
  eq([r.plan.play,r.plan.order,r.plan.abFirst,r.plan.hint,r.plan.act,r.inCands],["A","act",1,1,"不明",true]);
  r=f([c("use","A"),c("assist","P")],ctx);eq([r.plan.assist,r.ex.assistAfter,r.inCands],[0,1,true]);
  r=f([c("assist","P"),c("use","A")],ctx);eq([r.inCands,r.out],[false,["アシストしてから出す案が無い"]]);
  r=f([c("use","C")],ctx);eq(r.out,["出した札が候補に無い"]);
  r=f([c("reason","P")],ctx);eq([r.plan.play,r.plan.order,r.inCands],["none","",true]);
  r=f([c("use","A")],{partner:"P",plans:null});assert.strictEqual(r.inCands,null);
  // 手番の途中で出た札の能力は「CPUが使わない能力」に数えない。手番の始めからある札の能力なら数える
  const c2={partner:"P",plans:ctx.plans.filter(pl=>!pl.abFirst),start:["A"]};
  r=f([c("use","A"),c("ability:x","H")],c2);eq([r.inCands,r.plan.ab],[true,""]);
  r=f([c("use","A"),c("ability:x","A")],c2);eq(r.out,["CPUが使わない能力を使った"])}]);
