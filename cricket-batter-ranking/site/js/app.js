/* Modern Test Batters — static interactive site */
"use strict";

const FLABEL = {
  average:"Average", versatility_region:"Region versatility",
  versatility_bowling:"Pace/Spin versatility", away_avg:"Away & neutral",
  pressure_avg:"Under pressure (collapse)", vs_strong_avg:"vs Strong teams",
  impact_avg:"Match impact", era_index:"Era-adjusted",
  volume:"Longevity (runs)", hardpitch_avg:"Hard pitches", fourth_avg:"4th innings",
};
const FABBR = {
  average:"Avg", versatility_region:"Region", versatility_bowling:"Pace/Spin",
  away_avg:"Away", pressure_avg:"Pressure", vs_strong_avg:"vs Strong",
  impact_avg:"Impact", era_index:"Era", volume:"Longev.",
  hardpitch_avg:"HardP", fourth_avg:"4th",
};
const REGION_COUNTRIES = {
  Asia:["India","Pakistan","Sri Lanka","Bangladesh","United Arab Emirates"],
  Australasia:["Australia","New Zealand"],
  Africa:["South Africa","Zimbabwe"],
  Europe:["United Kingdom","Ireland"],
  "West Indies":["Jamaica","Trinidad and Tobago","Barbados","Guyana",
    "Antigua and Barbuda","Saint Lucia","Grenada","Dominica",
    "Saint Kitts and Nevis","Saint Vincent and the Grenadines"],
};
const ACCENT="#3ddc84", ACCENT2="#5b9dff", PACE="#5b9dff", SPIN="#f5a742";

const FONT={family:"Inter, sans-serif", color:"#cfd8e3"};
function baseLayout(extra={}){
  return Object.assign({
    paper_bgcolor:"rgba(0,0,0,0)", plot_bgcolor:"rgba(0,0,0,0)",
    font:FONT, margin:{l:48,r:18,t:14,b:40},
    xaxis:{gridcolor:"#222c3a", zerolinecolor:"#2c3748"},
    yaxis:{gridcolor:"#222c3a", zerolinecolor:"#2c3748"},
  }, extra);
}
const CONF={displayModeBar:false, responsive:true};

let RANK, PLAYERS, FACTORS, WEIGHTS, ORIG_WEIGHTS;
let cohort="min45", sortKey="rank", sortDir=1, expanded=null;
let curPlayer=null, curEntry=null;

init();
async function init(){
  [RANK, PLAYERS] = await Promise.all([
    fetch("data/rankings.json").then(r=>r.json()),
    fetch("data/players.json").then(r=>r.json()),
  ]);
  FACTORS = RANK.factors; WEIGHTS = RANK.weights;
  ORIG_WEIGHTS = {...RANK.weights};
  // remember the shipped ordering so we can show movement when weights change
  for(const c of ["min45","min80"]) RANK[c].forEach(r=>{ r.rank0=r.rank; r.score0=r.score; });
  setupTabs(); setupCohort(); buildTableHead(); buildWeightPanel(); renderTable();
  buildPlayerSelects(); buildAxisSelects(); buildWeights();
  document.getElementById("search").addEventListener("input", renderTable);
  document.getElementById("meta-count").textContent =
    RANK.min45.length+" qualified batters · 881 Tests · 1.7M balls";
  window.addEventListener("resize", ()=>{ if(activeView==="profile") drawProfile();
    if(activeView==="explore") drawScatter(); if(activeView==="entry") drawEntry(); });
}

/* ---------- navigation ---------- */
let activeView="rankings";
function setupTabs(){
  document.querySelectorAll(".tab").forEach(t=>t.onclick=()=>{
    document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
    t.classList.add("active");
    activeView=t.dataset.view; showView(activeView);
  });
}
function showView(v){
  document.querySelectorAll(".view").forEach(s=>s.classList.remove("active"));
  document.getElementById("view-"+v).classList.add("active");
  if(v==="profile") drawProfile();
  if(v==="explore") drawScatter();
  if(v==="entry") drawEntry();
}
function setupCohort(){
  document.querySelectorAll(".seg-btn").forEach(b=>b.onclick=()=>{
    document.querySelectorAll(".seg-btn").forEach(x=>x.classList.remove("active"));
    b.classList.add("active"); cohort=b.dataset.cohort; expanded=null;
    renderTable(); buildPlayerSelects(); drawScatter();
    if(activeView==="entry") drawEntry();
  });
}
function rows(){ return RANK[cohort]; }

/* ---------- weight presets & recomputation ----------
   The composite is a weighted blend of the eleven 0-100 factor scores, rescaled
   min-max to 0-100 within the cohort — the same convention the shipped ranking used.
   Presets below are alternative *questions*, not corrections: each rewards a
   different idea of what makes a batsman good. */
const PRESETS = {
  original: null, // filled from the shipped weights at load
  // rewards pure batting quality against the hardest conditions; discounts longevity
  peak: {average:.22, versatility_region:.07, versatility_bowling:.08, away_avg:.13,
         pressure_avg:.10, vs_strong_avg:.13, impact_avg:.08, era_index:.06,
         volume:.02, hardpitch_avg:.07, fourth_avg:.04},
  // rewards sheer accumulated output and match impact
  runs: {average:.16, versatility_region:.06, versatility_bowling:.06, away_avg:.07,
         pressure_avg:.06, vs_strong_avg:.07, impact_avg:.16, era_index:.06,
         volume:.22, hardpitch_avg:.04, fourth_avg:.04},
  // rewards runs when it was hardest: collapses, away, strong attacks, bad pitches, 4th innings
  adversity: {average:.10, versatility_region:.06, versatility_bowling:.07, away_avg:.15,
              pressure_avg:.18, vs_strong_avg:.15, impact_avg:.07, era_index:.04,
              volume:.03, hardpitch_avg:.09, fourth_avg:.06},
  equal: null, // filled at load (1/n each)
};
function normWeights(w){
  const t=Object.values(w).reduce((a,b)=>a+b,0)||1;
  const o={}; for(const f of FACTORS) o[f]=(w[f]||0)/t; return o;
}
function sameWeights(a,b){ return FACTORS.every(f=>Math.abs((a[f]||0)-(b[f]||0))<1e-9); }
/* recompute composite + ranks for every cohort under the current weights */
function applyWeights(){
  const W=normWeights(WEIGHTS);
  for(const c of ["min45","min80"]){
    const rs=RANK[c];
    const comp=rs.map(p=>FACTORS.reduce((s,f)=>s+W[f]*(p.scores[f]??0),0));
    const mn=Math.min(...comp), mx=Math.max(...comp), span=(mx-mn)||1;
    rs.forEach((p,i)=>{ p.score=100*(comp[i]-mn)/span; });
    rs.slice().sort((a,b)=>b.score-a.score).forEach((p,i)=>{ p.rank=i+1; });
  }
  // keep the shipped values exactly when the weights are the shipped ones
  if(sameWeights(normWeights(ORIG_WEIGHTS),W))
    for(const c of ["min45","min80"]) RANK[c].forEach(p=>{ p.score=p.score0; p.rank=p.rank0; });
}
function buildWeightPanel(){
  PRESETS.original={...ORIG_WEIGHTS};
  const eq={}; FACTORS.forEach(f=>eq[f]=1/FACTORS.length); PRESETS.equal=eq;
  const box=document.getElementById("wsliders");
  box.innerHTML=FACTORS.map(f=>
    `<div class="wrow"><label for="w-${f}">${FLABEL[f]}</label>`+
    `<input type="range" id="w-${f}" data-f="${f}" min="0" max="30" step="1" `+
    `value="${Math.round((WEIGHTS[f]||0)*100)}"><span class="wpct" id="wp-${f}">`+
    `${Math.round((WEIGHTS[f]||0)*100)}%</span></div>`).join("");
  box.querySelectorAll("input[type=range]").forEach(sl=>sl.addEventListener("input",()=>{
    WEIGHTS[sl.dataset.f]=(+sl.value)/100;
    markPreset(null); refreshWeights();
  }));
  document.querySelectorAll(".wpreset").forEach(b=>b.onclick=()=>{
    WEIGHTS={...PRESETS[b.dataset.preset]};
    syncSliders(); markPreset(b.dataset.preset); refreshWeights();
  });
  applyWeights();
}
function syncSliders(){
  const W=normWeights(WEIGHTS);
  FACTORS.forEach(f=>{
    const sl=document.getElementById("w-"+f); if(sl) sl.value=Math.round(W[f]*100);
  });
}
function markPreset(name){
  document.querySelectorAll(".wpreset").forEach(b=>
    b.classList.toggle("active", b.dataset.preset===name));
  const note=document.getElementById("wpreset-note");
  const labels={original:"Original weighting", peak:"Peak quality", runs:"Weight of runs",
                adversity:"Adversity", equal:"Equal weights"};
  note.textContent = name ? labels[name] : "Custom weighting";
}
/* redraw everything that depends on the composite */
function refreshWeights(){
  const W=normWeights(WEIGHTS);
  FACTORS.forEach(f=>{
    const el=document.getElementById("wp-"+f);
    if(el) el.textContent=Math.round(W[f]*100)+"%";
  });
  applyWeights(); renderTable(); buildWeights();
  if(activeView==="explore") drawScatter();
  if(activeView==="profile") drawProfile();
}

/* ---------- rankings table ---------- */
function buildTableHead(){
  const head=document.querySelector("#rank-table thead");
  let h="<tr>";
  h+=`<th class="lft" data-k="rank">#</th>`;
  h+=`<th class="lft" data-k="batter">Player</th>`;
  h+=`<th data-k="debut">Debut</th>`;
  h+=`<th data-k="innings">Inns</th>`;
  h+=`<th data-k="runs">Runs</th>`;
  h+=`<th data-k="average">Avg</th>`;
  h+=`<th data-k="score">Score</th>`;
  h+=`<th data-k="delta" title="Rank movement vs the original weighting">Δ</th>`;
  FACTORS.forEach(f=> h+=`<th data-k="sc:${f}" title="${FLABEL[f]} (0–100)">${FABBR[f]}</th>`);
  h+=`<th></th></tr>`;
  head.innerHTML=h;
  head.querySelectorAll("th[data-k]").forEach(th=>th.onclick=()=>{
    const k=th.dataset.k;
    if(sortKey===k) sortDir*=-1;
    else { sortKey=k; sortDir = (k==="rank"||k==="batter")?1:-1; }
    renderTable();
  });
}
function getVal(r,k){
  if(k.startsWith("sc:")) return r.scores[k.slice(3)];
  if(k==="delta") return (r.rank0??r.rank)-r.rank;   // + = moved up
  return r[k];
}
function renderTable(){
  const q=(document.getElementById("search").value||"").toLowerCase();
  let data=rows().filter(r=>r.batter.toLowerCase().includes(q));
  data=data.slice().sort((a,b)=>{
    let x=getVal(a,sortKey), y=getVal(b,sortKey);
    if(typeof x==="string") return x.localeCompare(y)*sortDir;
    return ((x??-1)-(y??-1))*sortDir;
  });
  const tb=document.querySelector("#rank-table tbody");
  let html="";
  for(const r of data){
    const top = r.rank<=3 ? " top"+r.rank : "";
    html+=`<tr class="main${top}" data-b="${enc(r.batter)}">`;
    html+=`<td class="lft"><span class="rank-badge">${r.rank}</span></td>`;
    html+=`<td class="lft pname">${r.batter}</td>`;
    html+=`<td>${r.debut}</td><td>${r.innings}</td><td>${fmt(r.runs)}</td>`;
    html+=`<td>${r.average?.toFixed(1)??"–"}</td>`;
    html+=`<td><span class="score-pill">${r.score?.toFixed(1)??"–"}</span></td>`;
    const d=(r.rank0??r.rank)-r.rank;
    html+=`<td class="${d>0?"dup":d<0?"ddn":"dnil"}">${d>0?"▲"+d:d<0?"▼"+(-d):"–"}</td>`;
    FACTORS.forEach(f=> html+=`<td>${r.scores[f]?.toFixed(0)??"–"}</td>`);
    html+=`<td><button class="linkbtn" data-prof="${enc(r.batter)}">profile ↗</button></td>`;
    html+=`</tr>`;
    if(expanded===r.batter) html+=detailRow(r);
  }
  tb.innerHTML=html;
  tb.querySelectorAll("tr.main").forEach(tr=>tr.onclick=e=>{
    if(e.target.dataset.prof){ openProfile(dec(e.target.dataset.prof)); return; }
    const b=dec(tr.dataset.b); expanded = expanded===b?null:b; renderTable();
  });
  // header arrows
  document.querySelectorAll("#rank-table thead th").forEach(th=>{
    th.querySelector(".arrow")?.remove();
    if(th.dataset.k===sortKey){
      const s=document.createElement("span"); s.className="arrow";
      s.textContent= sortDir>0?"▲":"▼"; th.appendChild(s);
    }
  });
}
function detailRow(r){
  const span = 9+FACTORS.length;   // +1 for the Δ column
  const W=normWeights(WEIGHTS);
  let inner="";
  for(const f of FACTORS){
    const sc=r.scores[f]??0, raw=r.raw[f];
    inner+=`<div class="frow"><div class="flabel"><b>${FLABEL[f]}</b>`+
      `<span>${raw??"–"} · w ${(W[f]*100).toFixed(0)}%</span></div>`+
      `<div class="bar"><i style="width:${sc}%"></i></div></div>`;
  }
  return `<tr class="detail"><td colspan="${span}"><div class="detail-inner">${inner}</div></td></tr>`;
}

/* ---------- player selects ---------- */
function buildPlayerSelects(){
  const opts = rows().map(r=>`<option value="${enc(r.batter)}">${r.rank}. ${r.batter}</option>`).join("");
  const ps=document.getElementById("player-select");
  const es=document.getElementById("entry-select");
  ps.innerHTML=opts; es.innerHTML=opts;
  if(!curPlayer || !PLAYERS[curPlayer]) curPlayer=rows()[0].batter;
  if(!curEntry || !PLAYERS[curEntry]) curEntry=rows()[0].batter;
  ps.value=enc(curPlayer); es.value=enc(curEntry);
  ps.onchange=()=>{ curPlayer=dec(ps.value); drawProfile(); };
  es.onchange=()=>{ curEntry=dec(es.value); drawEntry(); };
}
function openProfile(name){
  curPlayer=name; activeView="profile";
  document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x.dataset.view==="profile"));
  document.getElementById("player-select").value=enc(name);
  showView("profile");
}

/* ---------- profile charts ---------- */
function drawProfile(){
  const p=PLAYERS[curPlayer]; if(!p) return;
  document.getElementById("p-name").textContent=curPlayer;
  document.getElementById("p-sub").innerHTML=
    `${p.teams} · debut ${p.debut} · ${p.innings} inns · ${fmt(p.runs)} runs · avg ${p.average?.toFixed(2)}`+
    ` · <b>#${p.rank45}</b> (≥45)` + (p.rank80?` · #${p.rank80} (≥80)`:" · n/a (≥80)");

  // radar
  const th=FACTORS.map(f=>FLABEL[f]), rr=FACTORS.map(f=>p.scores[f]??0);
  Plotly.react("radar",[{type:"scatterpolar",r:rr.concat(rr[0]),theta:th.concat(th[0]),
    fill:"toself",fillcolor:"rgba(61,220,132,.18)",line:{color:ACCENT,width:2},
    marker:{color:ACCENT,size:5},hovertemplate:"%{theta}: %{r:.0f}<extra></extra>"}],
    baseLayout({polar:{bgcolor:"rgba(0,0,0,0)",radialaxis:{range:[0,100],gridcolor:"#222c3a",
      tickfont:{size:9}},angularaxis:{gridcolor:"#222c3a",tickfont:{size:10}}},margin:{l:60,r:60,t:24,b:24}}),CONF);

  // region map
  const reg=Object.keys(p.region); const locs=[],z=[],txt=[];
  reg.forEach(rg=>{ if(p.region[rg].avg==null) return;
    (REGION_COUNTRIES[rg]||[]).forEach(c=>{locs.push(c);z.push(p.region[rg].avg);
      txt.push(`${rg}: avg ${p.region[rg].avg} (${p.region[rg].inns} inns)`);});});
  Plotly.react("map",[{type:"choropleth",locationmode:"country names",locations:locs,z,text:txt,
    colorscale:[[0,"#26303f"],[.5,ACCENT2],[1,ACCENT]],marker:{line:{color:"#0f1419",width:.5}},
    colorbar:{title:{text:"Avg",font:{size:10}},thickness:10,len:.7},
    hovertemplate:"%{text}<extra></extra>"}],
    baseLayout({geo:{bgcolor:"rgba(0,0,0,0)",showframe:false,showcoastlines:false,
      showland:true,landcolor:"#141b24",projection:{type:"natural earth"},
      lataxis:{range:[-50,60]}},margin:{l:0,r:0,t:0,b:0}}),CONF);

  // bowling
  const bk=[["pace","Pace",PACE],["spin","Spin",SPIN],["pace_right","Pace R",PACE],
    ["pace_left","Pace L","#8fc0ff"],["spin_right","Spin R",SPIN],["spin_left","Spin L","#ffcf87"]];
  const bx=[],by=[],bc=[];
  bk.forEach(([k,lab,col])=>{ if(p.bowling[k]){bx.push(lab);by.push(p.bowling[k].avg);bc.push(col);}});
  Plotly.react("bowling",[{type:"bar",x:bx,y:by,marker:{color:bc},
    text:by.map(v=>v.toFixed(0)),textposition:"outside",
    hovertemplate:"%{x}: avg %{y:.1f}<extra></extra>"}],
    baseLayout({yaxis:{title:{text:"Average",font:{size:11}},gridcolor:"#222c3a"}}),CONF);

  // entry bars
  drawEntryBars("entrybars",p);
  // home/away
  simpleBar("homeaway",p.home_away,["home","away","neutral"],["Home","Away","Neutral"],
    [ACCENT,ACCENT2,"#b07cff"]);
  // opposition
  simpleBar("opp",p.opposition,["weak","mid","strong"],["Weak","Mid","Strong"],
    ["#6b7a8d",ACCENT2,"#ff6b6b"]);
  // trajectory
  const tx=p.traj.map(t=>t.i), ty=p.traj.map(t=>t.cum_avg);
  Plotly.react("traj",[{type:"scatter",mode:"lines",x:tx,y:ty,line:{color:ACCENT,width:2},
    hovertemplate:"inns %{x}: cum avg %{y:.1f}<extra></extra>"}],
    baseLayout({xaxis:{title:{text:"Innings",font:{size:11}},gridcolor:"#222c3a"},
      yaxis:{title:{text:"Cumulative avg",font:{size:11}},gridcolor:"#222c3a"}}),CONF);
}
function drawEntryBars(id,p){
  const ord=["opening","collapse","rebuild","platform"];
  const lab={opening:"Opening",collapse:"Collapse",rebuild:"Rebuild",platform:"Platform"};
  const x=[],y=[],t=[],c=[];
  const cols={opening:"#6b7a8d",collapse:"#ff6b6b",rebuild:ACCENT2,platform:ACCENT};
  ord.forEach(k=>{ if(p.entry[k]){x.push(lab[k]);y.push(p.entry[k].avg);
    t.push(p.entry[k].inns+" inns");c.push(cols[k]);}});
  Plotly.react(id,[{type:"bar",x,y,marker:{color:c},text:t,textposition:"outside",
    hovertemplate:"%{x}: avg %{y:.1f}<br>%{text}<extra></extra>"}],
    baseLayout({yaxis:{title:{text:"Average",font:{size:11}},gridcolor:"#222c3a"}}),CONF);
}
function simpleBar(id,obj,keys,labels,colors){
  const x=[],y=[],c=[],t=[];
  keys.forEach((k,i)=>{ if(obj[k]){x.push(labels[i]);y.push(obj[k].avg);c.push(colors[i]);t.push(obj[k].inns+" inns");}});
  Plotly.react(id,[{type:"bar",x,y,marker:{color:c},text:t,textposition:"outside",
    hovertemplate:"%{x}: avg %{y:.1f}<br>%{text}<extra></extra>"}],
    baseLayout({yaxis:{gridcolor:"#222c3a"}}),CONF);
}

/* ---------- explore scatter ---------- */
function buildAxisSelects(){
  const o=FACTORS.map(f=>`<option value="${f}">${FLABEL[f]}</option>`).join("");
  const xs=document.getElementById("x-axis"), ys=document.getElementById("y-axis");
  xs.innerHTML=o; ys.innerHTML=o; xs.value="versatility_bowling"; ys.value="average";
  xs.onchange=drawScatter; ys.onchange=drawScatter;
}
function drawScatter(){
  const xk=document.getElementById("x-axis").value, yk=document.getElementById("y-axis").value;
  const d=rows();
  const trace={type:"scatter",mode:"markers+text",
    x:d.map(r=>r.raw[xk]), y:d.map(r=>r.raw[yk]),
    text:d.map(r=>r.batter.split(" ").slice(-1)[0]), textposition:"top center",
    textfont:{size:9,color:"#7d8aa0"}, customdata:d.map(r=>r.batter),
    marker:{size:d.map(r=>8+r.score/10),color:d.map(r=>r.score),colorscale:[[0,"#34506e"],[1,ACCENT]],
      showscale:true,colorbar:{title:{text:"Score",font:{size:10}},thickness:10,len:.6},
      line:{color:"#0f1419",width:1}},
    hovertemplate:"<b>%{customdata}</b><br>"+FLABEL[xk]+": %{x}<br>"+FLABEL[yk]+": %{y}<extra></extra>"};
  Plotly.react("scatter",[trace],baseLayout({
    xaxis:{title:{text:FLABEL[xk]},gridcolor:"#222c3a"},
    yaxis:{title:{text:FLABEL[yk]},gridcolor:"#222c3a"},margin:{l:60,r:18,t:14,b:50}}),CONF);
  const sc=document.getElementById("scatter");
  sc.removeAllListeners && sc.removeAllListeners("plotly_click");
  sc.on("plotly_click",e=>{
    const n=e.points[0].customdata; if(PLAYERS[n]) openProfile(n);
  });
}

/* ---------- entry-context centrepiece ---------- */
function drawEntry(){
  const p=PLAYERS[curEntry]; if(!p) return;
  const ec=p.ec;
  Plotly.react("entryscatter",[{type:"scatter",mode:"markers",
    x:ec.map(e=>e.s), y:ec.map(e=>e.w),
    marker:{size:9,color:ec.map(e=>e.r),colorscale:[[0,"#ff6b6b"],[.4,"#ffd166"],[1,ACCENT]],
      showscale:true,colorbar:{title:{text:"Runs",font:{size:10}},thickness:10,len:.7},
      line:{color:"#0f1419",width:.6},opacity:.85},
    customdata:ec.map(e=>[e.r,e.sit]),
    hovertemplate:"Entered at %{x}/%{y}<br>Made %{customdata[0]} (%{customdata[1]})<extra></extra>"}],
    baseLayout({xaxis:{title:{text:"Team score at entry"},gridcolor:"#222c3a"},
      yaxis:{title:{text:"Wickets down at entry"},gridcolor:"#222c3a",dtick:1},
      margin:{l:55,r:18,t:14,b:50}}),CONF);
  drawSmallMultiples();
}
function drawSmallMultiples(){
  const host=document.getElementById("smallmult"); host.innerHTML="";
  const top=rows().slice(0,12);
  top.forEach(r=>{
    const p=PLAYERS[r.batter]; if(!p) return;
    const cell=document.createElement("div"); cell.className="sm-cell";
    cell.innerHTML=`<div class="sm-name">${r.rank}. ${r.batter}</div><div class="sm-chart" id="sm-${enc(r.batter)}"></div>`;
    host.appendChild(cell);
    const keys=["collapse","rebuild","platform"], labs=["Collapse","Rebuild","Platform"],
      cols=["#ff6b6b",ACCENT2,ACCENT];
    const x=[],y=[],c=[];
    keys.forEach((k,i)=>{ if(p.entry[k]){x.push(labs[i]);y.push(p.entry[k].avg);c.push(cols[i]);}});
    Plotly.newPlot(cell.querySelector(".sm-chart"),[{type:"bar",x,y,marker:{color:c},
      hovertemplate:"%{x}: %{y:.0f}<extra></extra>"}],
      baseLayout({margin:{l:28,r:6,t:6,b:22},xaxis:{tickfont:{size:9},gridcolor:"#222c3a"},
        yaxis:{tickfont:{size:9},gridcolor:"#222c3a"}}),
      {displayModeBar:false,responsive:true});
  });
  host.onclick=e=>{ const cell=e.target.closest(".sm-cell"); if(!cell)return;
    const id=cell.querySelector(".sm-chart").id.slice(3); curEntry=dec(id);
    document.getElementById("entry-select").value=id; drawEntry();
    window.scrollTo({top:0,behavior:"smooth"}); };
}

/* ---------- about weights ---------- */
function buildWeights(){
  const W=normWeights(WEIGHTS), O=normWeights(ORIG_WEIGHTS);
  const custom=!sameWeights(W,O);
  let h='<div class="wtable">';
  Object.entries(W).sort((a,b)=>b[1]-a[1]).forEach(([k,v])=>{
    const d=v-O[k], tag = custom && Math.abs(d)>=.005
      ? ` <span class="${d>0?"dup":"ddn"}">${d>0?"+":""}${(d*100).toFixed(0)}</span>` : "";
    h+=`<div class="wk">${FLABEL[k]}</div><div class="wv">${(v*100).toFixed(0)}%${tag}</div>`;
  });
  h+="</div>";
  if(custom) h+=`<p class="muted small">Showing <b>your</b> weighting; the figure after each `+
    `percentage is the change from the original. Reset on the Rankings tab.</p>`;
  document.getElementById("weights-table").innerHTML=h;
}

/* ---------- utils ---------- */
function fmt(n){ return n.toLocaleString("en-US"); }
function enc(s){ return encodeURIComponent(s); }
function dec(s){ return decodeURIComponent(s); }
