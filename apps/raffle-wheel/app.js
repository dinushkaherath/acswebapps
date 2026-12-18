"use strict";
/* Raffle Wheel — offline only. Data arrives by file/paste; nothing is sent anywhere. */
const SAMPLE={title:"Sample raffle",entries:[{name:"Abigail",weight:3},{name:"Ben",weight:1},{name:"Chloe",weight:2},{name:"Daniel",weight:1},{name:"Esther",weight:4},{name:"Felix",weight:1},{name:"Grace",weight:2},{name:"Hannah",weight:1}]};
const THEMES={
 clean:{colors:["#082b46","#b98a2f","#2e7d6b","#7a8b99","#33566e","#c4a35a","#4f7a6a","#94a7b5"],label:"#ffffff",center:"#fffdf8",ring:"#b98a2f",stroke:"rgba(255,253,248,.85)"},
 festive:{colors:["#d81b60","#ff9800","#00acc1","#7c4dff","#43a047","#fdd835","#fb8c00","#8e24aa","#1e88e5","#e53935"],label:"#ffffff",center:"#ffffff",ring:"#d81b60",stroke:"rgba(255,255,255,.9)"},
 dark:{colors:["#ffd54f","#4fc3f7","#ba68c8","#81c784","#ff8a65","#90a4ae","#f06292","#aed581"],label:"#0b1120",center:"#101623",ring:"#ffd54f",stroke:"rgba(5,7,13,.9)"}};
let theme="clean";
function palette(){return THEMES[theme]||THEMES.clean}
function applyTheme(t){theme=THEMES[t]?t:"clean";document.documentElement.dataset.theme=theme;
  const sel=$("theme");if(sel)sel.value=theme;
  try{localStorage.setItem("raffle-wheel-theme",theme)}catch(_){} draw()}
let entries=[],winners=[],rotation=0,spinning=false,title="Raffle";
const $=id=>document.getElementById(id);
function parseCSV(text){
  const rows=[];let row=[],cell="",q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
    else if(c==='"')q=true;else if(c===","){row.push(cell);cell=""}
    else if(c==="\n"||c==="\r"){if(c==="\r"&&text[i+1]==="\n")i++;row.push(cell);cell="";if(row.some(x=>x.trim()))rows.push(row);row=[]}
    else cell+=c}
  row.push(cell);if(row.some(x=>x.trim()))rows.push(row);return rows;
}
function normalize(list){
  return list.map(e=>{
    if(typeof e==="string")return{name:e.trim(),weight:1};
    return{name:String(e.name??e.Name??"").trim(),weight:Math.max(0,Number(e.weight??e.entries??e.count??1)||0)};
  }).filter(e=>e.name&&e.weight>0);
}
function parseImport(text){
  text=text.trim();if(!text)throw new Error("Nothing to import.");
  if(text.startsWith("{")||text.startsWith("[")){
    const data=JSON.parse(text);
    const list=Array.isArray(data)?data:(data.entries||data.raffle?.entries);
    if(!Array.isArray(list))throw new Error('JSON needs an "entries" array.');
    return{title:data.title||"Raffle",entries:normalize(list)};
  }
  const rows=parseCSV(text);
  const head=rows[0].map(h=>h.trim().toLowerCase());
  const ni=head.indexOf("name"),wi=head.findIndex(h=>["weight","entries","count"].includes(h));
  const body=ni>=0?rows.slice(1):rows;
  return{title:"Raffle",entries:normalize(body.map(r=>({name:r[ni>=0?ni:0],weight:wi>=0?r[wi]:(r[1]??1)})))};
}
function totalWeight(){return entries.reduce((s,e)=>s+e.weight,0)}
function pickWinner(rand=Math.random){
  let r=rand()*totalWeight();
  for(const e of entries){r-=e.weight;if(r<0)return e}
  return entries[entries.length-1];
}
/* Angle (radians, 0 = pointer at top, clockwise) of the centre of entry i's segment. */
function segmentCentre(i){
  const total=totalWeight();let before=0;
  for(let j=0;j<i;j++)before+=entries[j].weight;
  return ((before+entries[i].weight/2)/total)*Math.PI*2;
}
function draw(){
  const cv=$("wheel"),ctx=cv.getContext("2d"),S=cv.width,c=S/2,R=c-8;
  ctx.clearRect(0,0,S,S);
  if(!entries.length){ctx.fillStyle="#888";ctx.font="28px system-ui";ctx.textAlign="center";ctx.fillText("Import entries to begin",c,c);return}
  const total=totalWeight();let a=rotation-Math.PI/2;
  entries.forEach((e,i)=>{
    const sweep=(e.weight/total)*Math.PI*2;
    ctx.beginPath();ctx.moveTo(c,c);ctx.arc(c,c,R,a,a+sweep);ctx.closePath();
    const pal=palette();ctx.fillStyle=pal.colors[i%pal.colors.length];ctx.fill();
    ctx.strokeStyle=pal.stroke;ctx.lineWidth=2;ctx.stroke();
    if(sweep>0.12){
      ctx.save();ctx.translate(c,c);ctx.rotate(a+sweep/2);
      ctx.fillStyle=pal.label;ctx.font=`600 ${Math.max(15,Math.min(26,R/11))}px system-ui`;
      ctx.textAlign="right";ctx.textBaseline="middle";
      const label=e.name.length>18?e.name.slice(0,17)+"…":e.name;
      ctx.fillText(label,R-14,0);ctx.restore();
    }
    a+=sweep;
  });
  ctx.beginPath();ctx.arc(c,c,R*0.16,0,Math.PI*2);ctx.fillStyle=palette().center;ctx.fill();
  ctx.strokeStyle=palette().ring;ctx.lineWidth=4;ctx.stroke();
}
function render(){
  $("title").textContent=title;
  $("count").textContent=entries.length?`${entries.length} people · ${totalWeight()} entries`:"";
  $("entryList").innerHTML=entries.map((e,i)=>`<li>${escapeHtml(e.name)} <span class="muted">×${e.weight}</span> <button data-remove="${i}" aria-label="Remove ${escapeHtml(e.name)}">×</button></li>`).join("");
  $("winnerList").innerHTML=winners.map((w,i)=>`<li>${escapeHtml(w.name)} <span class="muted">${escapeHtml(w.at)}</span></li>`).join("")||'<li class="muted">No winners yet</li>';
  $("spin").disabled=spinning||!entries.length;
  draw();save();
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function save(){try{localStorage.setItem("raffle-wheel-v1",JSON.stringify({title,entries,winners}))}catch(_){}}
function load(){try{const d=JSON.parse(localStorage.getItem("raffle-wheel-v1"));if(d){title=d.title||title;entries=d.entries||[];winners=d.winners||[]}}catch(_){}}
function setData(d){title=d.title||"Raffle";entries=d.entries;winners=[];rotation=0;$("winner").textContent="";render()}
function spin(){
  if(spinning||!entries.length)return;
  spinning=true;render();
  const winner=pickWinner(),idx=entries.indexOf(winner);
  const target=-(segmentCentre(idx))+Math.PI*2*(6+Math.floor(Math.random()*3));
  const start=rotation,startAt=performance.now(),dur=5200;
  const ease=t=>1-Math.pow(1-t,4);
  (function frame(now){
    const t=Math.min(1,(now-startAt)/dur);
    rotation=start+(target-start)*ease(t);draw();
    if(t<1)requestAnimationFrame(frame);
    else{
      spinning=false;rotation=target%(Math.PI*2);
      winners.push({name:winner.name,at:new Date().toLocaleTimeString()});
      $("winner").textContent="🎉 "+winner.name;
      if($("removeWinner").checked)entries=entries.filter(e=>e!==winner);
      render();
    }
  })(startAt);
}
function download(name,text,type){
  const a=document.createElement("a");
  a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function wire(){
  $("theme").onchange=e=>applyTheme(e.target.value);
  $("spin").onclick=spin;
  $("sample").onclick=()=>setData(structuredClone(SAMPLE));
  $("importPaste").onclick=()=>{try{setData(parseImport($("paste").value));$("status").textContent="Imported."}catch(e){$("status").textContent="Import failed: "+e.message}};
  $("file").onchange=async e=>{const f=e.target.files[0];if(!f)return;
    try{setData(parseImport(await f.text()));$("status").textContent="Imported "+f.name}catch(err){$("status").textContent="Import failed: "+err.message}};
  $("entryList").onclick=e=>{const i=e.target.dataset?.remove;if(i!==undefined){entries.splice(+i,1);render()}};
  $("addEntry").onclick=()=>{const n=$("newName").value.trim(),w=Math.max(1,Number($("newWeight").value)||1);
    if(!n)return;const ex=entries.find(e=>e.name.toLowerCase()===n.toLowerCase());
    if(ex)ex.weight+=w;else entries.push({name:n,weight:w});$("newName").value="";render()};
  $("exportJson").onclick=()=>download("winners.json",JSON.stringify({title,winners},null,2),"application/json");
  $("exportCsv").onclick=()=>download("winners.csv","name,at\n"+winners.map(w=>`"${w.name.replace(/"/g,'""')}","${w.at}"`).join("\n"),"text/csv");
  $("clearWinners").onclick=()=>{winners=[];$("winner").textContent="";render()};
  $("present").onclick=async()=>{
    document.body.classList.add("presenting");
    try{await document.documentElement.requestFullscreen()}catch(_){}
    draw();
  };
  document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement)document.body.classList.remove("presenting");draw()});
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape")document.body.classList.remove("presenting");
    if(e.key===" "&&document.body.classList.contains("presenting")){e.preventDefault();spin()}
  });
  window.addEventListener("resize",draw);
}
if(typeof document!=="undefined"){theme=document.documentElement.dataset.theme||"clean";load();wire();applyTheme(theme);render();ACSDeepLink.load(m=>{$("status").textContent=m}).then(d=>{if(d&&Array.isArray(d.entries)){setData({title:d.title,entries:normalize(d.entries)});$("status").textContent="Loaded from link."}})}
if(typeof module!=="undefined")module.exports={parseImport,parseCSV,normalize,pickWinner,segmentCentre,THEMES,setEntriesForTest:list=>{entries=list}};
