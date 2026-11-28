new MutationObserver(()=>{for(const c of document.querySelectorAll('.stack td:not([data-l])')){let i=0,p=c;while(p=p.previousElementSibling)i+=p.colSpan;c.dataset.l=c.closest('table').rows[0].cells[i]?.textContent||''}}).observe(document,{childList:true,subtree:true})

{
const STAGES=["Enquiry","Proposal sent","Negotiation","Contract signed","Design and DPR","Procurement","Construction","Commissioning","Operations","Closed"];
const SERVICES=["PMC","Owner's Engineer","PMC and OE","EPC","O&M","FDPR / DPR","Feasibility","Advisory","BOOT","Supply","Own plant"];
const HEALTH={ok:["○","On track"],risk:["◐","At risk"],late:["●","Delayed"]};
const TST={todo:"To do",doing:"In progress",blocked:"Blocked",done:"Done"};
const PRI=["High","Normal","Low"];
const S={projects:[],tasks:[],members:[],updates:[],loaded:0,db:null,user:null,canWrite:true,me:null,f:{q:"",stage:"",health:"",svc:"",lead:""},tf:{who:"",proj:"",st:"open"},bq:"",tq:"",rq:"",open:null};
const app=document.getElementById('app'),modal=document.getElementById('modal');
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")};
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const fd=s=>{if(!s)return "";const p=String(s).slice(0,10).split("-");return p.length<3?esc(s):(+p[2])+" "+MON[+p[1]-1]+" "+p[0].slice(2)};
const fdt=s=>{if(!s)return "";const d=new Date(s);return d.getDate()+" "+MON[d.getMonth()]+" "+d.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})};
const mem=id=>S.members.find(m=>m.id===id);
const mname=id=>mem(id)?.name||"Unassigned";
const proj=id=>S.projects.find(p=>p.id===id);
const openT=t=>t.status!=="done";
const isOver=t=>openT(t)&&t.due&&t.due<today();
const active=()=>S.projects.filter(p=>(p.stage??0)<9);
const toast=m=>{const d=document.createElement('div');d.className='toast';d.textContent=m;document.body.appendChild(d);setTimeout(()=>d.remove(),2200)};
const hsym=h=>HEALTH[h]||HEALTH.ok;
const sortProj=a=>a.slice().sort((x,y)=>(x.name||"").localeCompare(y.name||""));
const matchesText=(q,...values)=>!q||values.some(v=>String(v??"").toLowerCase().includes(q));
const projectMatches=(p,q)=>matchesText(q,p.name,p.client,p.location,p.feedstock,p.nextStep,p.notes,p.capacity,p.service,STAGES[p.stage??0],hsym(p.health)[1],mname(p.lead),p.target);
function bindSearch(id,update){
  document.getElementById(id).addEventListener("input",e=>{
    const value=e.target.value,start=e.target.selectionStart,end=e.target.selectionEnd;
    update(value);
    const next=document.getElementById(id);
    if(next){next.focus();if(start!==null&&end!==null)next.setSelectionRange(start,end)}
  });
}

/* ---------- data ---------- */
async function boot(){
  const timer=setTimeout(()=>{if(!S.loaded){app.innerHTML='<div class="note">The shared data cannot be reached yet. Check that you are signed in to Claude, then wait a moment.</div>'}},10000);
  let db,user;
  try{[db,user]=await Promise.all([claude.use("db"),claude.use("user")])}
  catch(e){clearTimeout(timer);app.innerHTML='<div class="note">Could not connect to the shared database. '+esc(e.message||e)+'</div>';return}
  S.db=db;S.user=user;
  if(!db){clearTimeout(timer);app.innerHTML='<div class="note">Sign in to Claude to open the shared project desk. Your team sees the same data once the owner shares this page with them as Contributors.</div>';return}
  if(user){try{S.me=await user.id();const c=await user.can("data.write");if(c===false)S.canWrite=false}catch(e){}}
  for(const c of ["projects","tasks","members","updates"]){
    db.collection(c).onSnapshot(snap=>{S[c]=snap.docs.map(d=>({id:d.id,...d.data()}));if(!snap.metadata.fromCache){S.loaded|=1;clearTimeout(timer)}render()},err=>{clearTimeout(timer);app.insertAdjacentHTML('afterbegin','<div class="note">Could not load '+esc(c)+'. '+esc(err.message)+'</div>')});
  }
}
async function save(col,id,data){
  if(!S.canWrite){toast("You have view access only");return null}
  try{
    if(id){await S.db.collection(col).doc(id).update(data);return id}
    const ref=S.db.collection(col).doc();await ref.set(data);return ref.id;
  }catch(e){if(e.code==="invalid_argument"){S.canWrite=false;toast("Changes are not allowed with your access level")}else toast("Could not save: "+e.message);return null}
}
async function del(col,id){if(!S.canWrite)return;try{await S.db.collection(col).doc(id).delete()}catch(e){toast("Could not delete")}}
async function logU(pid,text){await save("updates",null,{projectId:pid,text,at:new Date().toISOString(),by:S.me||""})}

/* ---------- views ---------- */
function view(){const h=location.hash.slice(1);return ["board","projects","tasks","team","report"].includes(h)?h:"board"}
function render(){
  const v=view();
  document.querySelectorAll('#nav a').forEach(a=>a.classList.toggle('on',a.getAttribute('href')==="#"+v));
  ({board:vBoard,projects:vProjects,tasks:vTasks,team:vTeam,report:vReport})[v]();
  if(S.open)drawRefresh();
}
function ro(){return S.canWrite?"":'<div class="note">You can view this desk. Ask Dr. Srinivas to share it with you as a Contributor to update projects and tasks.</div>'}

function vBoard(){
  const act=active(),late=act.filter(p=>p.health==="late"),risk=act.filter(p=>p.health==="risk");
  const ot=S.tasks.filter(openT),over=ot.filter(isOver),ver=act.filter(p=>p.verify);
  const q=S.bq.trim().toLowerCase(),matched=S.projects.filter(p=>projectMatches(p,q));
  const cols=STAGES.slice(0,9).map((s,i)=>{const ps=sortProj(matched.filter(p=>(p.stage??0)===i));
    return `<section class="col" data-stage="${i}"><div class="colh"><span>${esc(s)}</span><span>${ps.length}</span></div>${ps.map(pcard).join("")||'<span class="meta">No projects</span>'}</section>`}).join("");
  const attn=[...late,...risk].map(p=>`<li><span><button class="lnk" data-open="${esc(p.id)}">${esc(p.name)}</button> <span class="h">${hsym(p.health).join(" ")}</span><br><span class="meta">${esc(p.nextStep||"No next step recorded")}</span></span><span class="meta">${esc(mname(p.lead))}</span></li>`).join("");
  const overL=over.sort((a,b)=>a.due.localeCompare(b.due)).slice(0,12).map(t=>`<li><span>${esc(t.title)}<br><span class="meta">${esc(proj(t.projectId)?.name||"General")} · ${esc(mname(t.assignee))}</span></span><span class="over nw">Due ${fd(t.due)}</span></li>`).join("");
  app.innerHTML=`${ro()}<div class="head"><div><h1>${act.length} live projects, ${late.length+risk.length} need attention</h1><p class="sub">Drag a card to move its stage. Click any card for tasks, updates and the one line brief.</p></div>
  <div class="row"><button class="pri" data-act="newp">Add project</button><button data-act="newt">Assign task</button></div></div>
  <div class="view-search"><input id="bq" type="search" placeholder="Search projects on the board" value="${esc(S.bq)}" aria-label="Search projects on the board"><span class="meta">${q?matched.length+" matching projects":""}</span></div>
  <div class="board" id="board">${cols}</div>
  <div class="figs">
   <div class="fig1"><b>${act.length}</b><span>Live projects</span></div>
   <div class="fig1"><b>${late.length}</b><span>● Delayed</span></div>
   <div class="fig1"><b>${risk.length}</b><span>◐ At risk</span></div>
   <div class="fig1"><b>${ot.length}</b><span>Open tasks</span></div>
   <div class="fig1"><b>${over.length}</b><span>Overdue tasks</span></div>
   <div class="fig1"><b>${S.projects.filter(p=>(p.stage??0)===9).length}</b><span>Closed</span></div>
  </div>
  <div class="two"><div><h2>Needs attention</h2>${attn?`<ul class="list">${attn}</ul>`:'<p class="empty">No project is marked at risk or delayed.</p>'}
   ${ver.length?`<p class="meta" style="margin-top:16px">${ver.length} projects were loaded from earlier records and still carry the “verify” mark. Open each one, confirm the stage and next step, and save.</p>`:""}</div>
   <div><h2>Overdue tasks</h2>${overL?`<ul class="list">${overL}</ul>`:'<p class="empty">Nothing overdue.</p>'}<h2 style="margin-top:26px">Team load</h2>${teamLoad()}</div></div>`;
  bindSearch("bq",value=>{S.bq=value;vBoard()});
  dnd();
}
function pcard(p){
  const ot=S.tasks.filter(t=>t.projectId===p.id&&openT(t)).length;
  const cls=p.health==="late"?" d":p.health==="risk"?" r":"";
  return `<button class="pc${cls}" draggable="${S.canWrite}" data-open="${esc(p.id)}" data-id="${esc(p.id)}"><b>${esc(p.name)}</b><span>${[p.capacity?esc(p.capacity)+" TPD":"",esc(p.service||""),esc(p.location||"")].filter(Boolean).join(" · ")}</span><br><span>${hsym(p.health)[0]} ${esc(mname(p.lead))}${ot?" · "+ot+" open":""}${p.verify?" · verify":""}</span></button>`;
}
function teamLoad(){
  if(!S.members.length)return '<p class="empty">Add your team on the Team page.</p>';
  return '<ul class="list">'+S.members.filter(m=>m.active!==false).map(m=>{const ot=S.tasks.filter(t=>t.assignee===m.id&&openT(t)),cap=+m.capacity||8,pct=Math.min(100,Math.round(ot.length/cap*100));
   return `<li style="display:block"><div class="row" style="justify-content:space-between"><span><b>${esc(m.name)}</b> <span class="meta">${esc(m.role||"")}</span></span><span class="meta nw">${ot.length} of ${cap} · ${ot.filter(isOver).length} overdue</span></div><div class="bar"><i style="width:${pct}%"></i></div></li>`}).join("")+'</ul>';
}
function dnd(){
  if(!S.canWrite)return;
  const b=document.getElementById('board');let dragId=null;
  b.addEventListener('dragstart',e=>{const c=e.target.closest('.pc');if(c){dragId=c.dataset.id;e.dataTransfer.setData('text/plain',dragId)}});
  b.querySelectorAll('.col').forEach(col=>{
    col.addEventListener('dragover',e=>{e.preventDefault();col.classList.add('over')});
    col.addEventListener('dragleave',()=>col.classList.remove('over'));
    col.addEventListener('drop',async e=>{e.preventDefault();col.classList.remove('over');const st=+col.dataset.stage,p=proj(dragId);if(p&&(p.stage??0)!==st){await setStage(p,st)}});
  });
}
async function setStage(p,st){await save("projects",p.id,{stage:st,updatedAt:new Date().toISOString()});await logU(p.id,"Stage moved to "+STAGES[st]);toast(p.name+" moved to "+STAGES[st])}

function vProjects(){
  const f=S.f,q=f.q.trim().toLowerCase();
  const rows=sortProj(S.projects).filter(p=>projectMatches(p,q)&&(f.stage===""||String(p.stage??0)===f.stage)&&(!f.health||(p.health||"ok")===f.health)&&(!f.svc||p.service===f.svc)&&(!f.lead||p.lead===f.lead));
  app.innerHTML=`${ro()}<div class="head"><div><h1>Projects</h1><p class="sub">${rows.length} of ${S.projects.length} shown</p></div><button class="pri" data-act="newp">Add project</button></div>
  <div class="filters"><input id="fq" placeholder="Search name, client, place" value="${esc(f.q)}" aria-label="Search">
  ${sel("fstage","All stages",STAGES.map((s,i)=>[i,s]),f.stage)}${sel("fhealth","Any health",Object.entries(HEALTH).map(([k,v])=>[k,v.join(" ")]),f.health)}${sel("fsvc","All services",SERVICES.map(s=>[s,s]),f.svc)}${sel("flead","Any lead",S.members.map(m=>[m.id,m.name]),f.lead)}</div>
  ${rows.length?`<table class="stack"><thead><tr><th>Project</th><th>Capacity</th><th>Service</th><th>Stage</th><th>Health</th><th>Lead</th><th>Next step</th><th>Target</th><th>Tasks</th></tr></thead><tbody>
  ${rows.map(p=>{const ot=S.tasks.filter(t=>t.projectId===p.id&&openT(t));return `<tr class="click" data-open="${esc(p.id)}"><td><b>${esc(p.name)}</b><br><span class="meta">${esc([p.client,p.location].filter(Boolean).join(", "))}</span></td><td class="n">${p.capacity?esc(p.capacity)+" TPD":""}</td><td>${esc(p.service||"")}</td><td>${esc(STAGES[p.stage??0])}${p.verify?' <span class="tag">verify</span>':""}</td><td class="h">${hsym(p.health).join(" ")}</td><td>${esc(mname(p.lead))}</td><td>${esc(p.nextStep||"")}</td><td class="nw">${fd(p.target)}</td><td class="n">${ot.length}${ot.filter(isOver).length?" ("+ot.filter(isOver).length+" late)":""}</td></tr>`}).join("")}</tbody></table>`:'<p class="empty">No projects match these filters.</p>'}`;
  const bind=(id,k)=>document.getElementById(id).addEventListener(id==="fq"?"input":"change",e=>{S.f[k]=e.target.value;vProjects();if(id==="fq"){const i=document.getElementById('fq');i.focus();i.setSelectionRange(i.value.length,i.value.length)}});
  bind("fq","q");bind("fstage","stage");bind("fhealth","health");bind("fsvc","svc");bind("flead","lead");
}
function sel(id,all,opts,v){return `<select id="${id}" aria-label="${esc(all)}"><option value="">${esc(all)}</option>${opts.map(([k,l])=>`<option value="${esc(k)}"${String(k)===String(v)?" selected":""}>${esc(l)}</option>`).join("")}</select>`}

function vTasks(){
  const f=S.tf;
  const q=S.tq.trim().toLowerCase();
  let ts=S.tasks.filter(t=>(!f.who||t.assignee===f.who)&&(!f.proj||t.projectId===f.proj)&&(f.st==="all"||(f.st==="open"?openT(t):t.status===f.st))&&matchesText(q,t.title,t.notes,t.priority,TST[t.status],t.due,proj(t.projectId)?.name,mname(t.assignee)));
  ts.sort((a,b)=>(a.status==="done")-(b.status==="done")||(a.due||"9999").localeCompare(b.due||"9999")||PRI.indexOf(a.priority)-PRI.indexOf(b.priority));
  app.innerHTML=`${ro()}<div class="head"><div><h1>Tasks</h1><p class="sub">${ts.length} shown · ${S.tasks.filter(isOver).length} overdue across the firm</p></div><button class="pri" data-act="newt">Assign task</button></div>
  <div class="filters"><input id="tq" type="search" placeholder="Search tasks, notes, projects or people" value="${esc(S.tq)}" aria-label="Search tasks">${sel("tw","Everyone",S.members.map(m=>[m.id,m.name]),f.who)}${sel("tp","All projects",sortProj(S.projects).map(p=>[p.id,p.name]),f.proj)}
  <select id="ts" aria-label="Status">${[["open","Open tasks"],["todo","To do"],["doing","In progress"],["blocked","Blocked"],["done","Done"],["all","All tasks"]].map(([k,l])=>`<option value="${k}"${f.st===k?" selected":""}>${l}</option>`).join("")}</select></div>
  ${ts.length?ts.map(trow).join(""):'<p class="empty">No tasks here. Use “Assign task” to give someone work.</p>'}`;
  bindSearch("tq",value=>{S.tq=value;vTasks()});
  document.getElementById('tw').onchange=e=>{S.tf.who=e.target.value;vTasks()};
  document.getElementById('tp').onchange=e=>{S.tf.proj=e.target.value;vTasks()};
  document.getElementById('ts').onchange=e=>{S.tf.st=e.target.value;vTasks()};
}
function trow(t,noProj){
  return `<div class="tk${t.status==="done"?" done":""}"><button class="chk" data-done="${esc(t.id)}" aria-label="Mark done" title="Mark done">${t.status==="done"?"✓":""}</button>
  <div><span class="tt"><b>${esc(t.title)}</b></span>${t.priority==="High"?' <span class="tag k">High</span>':""}${t.status==="blocked"?' <span class="tag">Blocked</span>':""}<br><span class="meta">${noProj?"":esc(proj(t.projectId)?.name||"General")+" · "}${esc(mname(t.assignee))}${t.due?` · <span class="${isOver(t)?"over":""}">${isOver(t)?"Overdue, ":""}due ${fd(t.due)}</span>`:""}${t.notes?" · "+esc(t.notes):""}</span></div>
  <div class="row"><select class="tst" data-id="${esc(t.id)}" aria-label="Status" style="min-height:36px;padding:4px 8px;font-size:14px;width:auto">${Object.entries(TST).map(([k,l])=>`<option value="${k}"${t.status===k?" selected":""}>${l}</option>`).join("")}</select><button class="sm ghost" data-et="${esc(t.id)}">Edit</button></div></div>`;
}

function vTeam(){
  const ms=S.members;
  app.innerHTML=`${ro()}<div class="head"><div><h1>Team and workload</h1><p class="sub">Each bar shows open tasks against the person's comfortable load. Assign new work to whoever has room.</p></div><button class="pri" data-act="newm">Add team member</button></div>
  ${ms.length?`<div class="cards">${ms.map(m=>{const ot=S.tasks.filter(t=>t.assignee===m.id&&openT(t)),cap=+m.capacity||8,lead=S.projects.filter(p=>p.lead===m.id&&(p.stage??0)<9);
   const pct=Math.min(100,Math.round(ot.length/cap*100));
   return `<div class="card"><div class="row" style="justify-content:space-between"><h3>${esc(m.name)}</h3><button class="sm ghost" data-em="${esc(m.id)}">Edit</button></div><p class="meta" style="margin:2px 0 10px">${esc(m.role||"")}${m.active===false?" · inactive":""}${m.phone?" · "+esc(m.phone):""}</p>
   <div class="row" style="justify-content:space-between"><span>${ot.length} open of ${cap}</span><span class="${ot.filter(isOver).length?"over":"meta"}">${ot.filter(isOver).length} overdue</span></div><div class="bar"><i style="width:${pct}%"></i></div>
   <p class="meta" style="margin:10px 0 4px">Leads ${lead.length} live project${lead.length===1?"":"s"}${lead.length?": "+lead.slice(0,4).map(p=>esc(p.name)).join(", ")+(lead.length>4?" and "+(lead.length-4)+" more":""):""}</p>
   <div class="row" style="margin-top:10px"><button class="sm pri" data-assign="${esc(m.id)}">Assign task</button><button class="sm" data-seet="${esc(m.id)}">See tasks</button></div></div>`}).join("")}</div>`:'<p class="empty">No team members yet. Add each person once; then you can assign tasks and lead roles to them.</p>'}`;
}

function report(scope){
  const d=new Date(),act=sortProj(active());
  const L=[];L.push("TSEL PROJECT STATUS, "+d.getDate()+" "+MON[d.getMonth()]+" "+d.getFullYear());
  const late=act.filter(p=>p.health==="late"),risk=act.filter(p=>p.health==="risk"),ot=S.tasks.filter(openT),over=ot.filter(isOver);
  L.push(`${act.length} live projects · ${late.length} delayed · ${risk.length} at risk · ${ot.length} open tasks · ${over.length} overdue`);L.push("");
  if(late.length+risk.length){L.push("NEEDS ATTENTION");[...late,...risk].forEach(p=>L.push(`${hsym(p.health)[0]} ${p.name} (${STAGES[p.stage??0]}), ${hsym(p.health)[1]}. ${p.nextStep||"Next step not recorded"}. Lead: ${mname(p.lead)}`));L.push("")}
  if(scope!=="short"){
    STAGES.slice(0,9).forEach((s,i)=>{const ps=act.filter(p=>(p.stage??0)===i);if(!ps.length)return;L.push(s.toUpperCase()+" ("+ps.length+")");
      ps.forEach(p=>L.push(`${hsym(p.health)[0]} ${p.name}${p.capacity?", "+p.capacity+" TPD":""}${p.service?", "+p.service:""}. ${p.nextStep?"Next: "+p.nextStep+". ":""}Lead: ${mname(p.lead)}${p.target?". Target "+fd(p.target):""}`));L.push("")});
  }
  if(over.length){L.push("OVERDUE TASKS");over.sort((a,b)=>a.due.localeCompare(b.due)).forEach(t=>L.push(`${t.title} (${proj(t.projectId)?.name||"General"}), ${mname(t.assignee)}, due ${fd(t.due)}`));L.push("")}
  if(scope==="people"){L.push("WORK BY PERSON");S.members.filter(m=>m.active!==false).forEach(m=>{const mt=ot.filter(t=>t.assignee===m.id);L.push(m.name+" ("+mt.length+" open)");mt.sort((a,b)=>(a.due||"9").localeCompare(b.due||"9")).forEach(t=>L.push("  "+t.title+" · "+(proj(t.projectId)?.name||"General")+(t.due?" · due "+fd(t.due):"")))});}
  return L.join("\n").replace(/-/g," ");
}
let repScope="full";
function vReport(){
  app.innerHTML=`<div class="head"><div><h1>One click status report</h1><p class="sub">Copy and paste into WhatsApp, email or the Monday meeting. It is built live from the board.</p></div>
  <div class="row"><select id="rs" aria-label="Report type" style="width:auto">${[["full","Full portfolio"],["short","Attention only"],["people","Portfolio and work by person"]].map(([k,l])=>`<option value="${k}"${repScope===k?" selected":""}>${l}</option>`).join("")}</select><button class="pri" id="cp">Copy report</button></div></div>
  <div class="view-search"><input id="rq" type="search" placeholder="Search this status report" value="${esc(S.rq)}" aria-label="Search this status report"><span class="meta" id="rqc"></span></div>
  <pre class="rep" id="rep"></pre>`;
  const lines=report(repScope).split("\n"),q=S.rq.trim().toLowerCase();
  const matches=q?lines.filter(line=>line.toLowerCase().includes(q)):lines;
  document.getElementById('rep').textContent=matches.length?matches.join("\n"):"No matching report details.";
  document.getElementById('rqc').textContent=q?matches.length+" matching lines":"";
  bindSearch("rq",value=>{S.rq=value;vReport()});
  document.getElementById('rs').onchange=e=>{repScope=e.target.value;vReport()};
  document.getElementById('cp').onclick=()=>copy(report(repScope));
}
async function copy(t){try{await navigator.clipboard.writeText(t);toast("Copied")}catch(e){toast("Select the text and copy it by hand")}}

/* ---------- project drawer ---------- */
function openProject(id){S.open=id;drawRefresh()}
function closeDrawer(){S.open=null;modal.innerHTML=""}
function brief(p){return `${p.name}${p.capacity?", "+p.capacity+" TPD":""} (${p.service||""}). Stage: ${STAGES[p.stage??0]}. Health: ${hsym(p.health)[1]}. ${p.nextStep?"Next: "+p.nextStep+". ":""}Lead: ${mname(p.lead)}. Open tasks: ${S.tasks.filter(t=>t.projectId===p.id&&openT(t)).length}.`.replace(/-/g," ")}
function drawRefresh(){
  const p=proj(S.open);if(!p){closeDrawer();return}
  const st=p.stage??0,ts=S.tasks.filter(t=>t.projectId===p.id).sort((a,b)=>(a.status==="done")-(b.status==="done")||(a.due||"9").localeCompare(b.due||"9"));
  const ups=S.updates.filter(u=>u.projectId===p.id).sort((a,b)=>(b.at||"").localeCompare(a.at||"")).slice(0,25);
  const keep=modal.querySelector('#upd')?.value||"";
  modal.innerHTML=`<div class="shade" id="shade"><div class="drawer" role="dialog" aria-label="Project details">
  <div class="row" style="justify-content:space-between"><span class="meta">${esc(p.client||"")}${p.location?" · "+esc(p.location):""}</span><button class="sm ghost" data-close>Close</button></div>
  <h1 style="margin-top:8px">${esc(p.name)}</h1>
  <p class="sub">${[p.capacity?esc(p.capacity)+" TPD":"",esc(p.feedstock||""),esc(p.service||""),p.value?"Fee "+esc(p.value):""].filter(Boolean).join(" · ")}</p>
  ${p.verify?'<div class="note" style="margin-top:12px">Loaded from earlier records. Confirm the stage, lead and next step, then press Save details to clear this mark.</div>':""}
  <div class="steps">${STAGES.map((s,i)=>`<button data-stage="${i}" class="${i<st?"past":i===st?"now":""}">${esc(s)}</button>`).join("")}</div>
  <div class="grid2">
   <div><label for="ph">Health</label><select id="ph">${Object.entries(HEALTH).map(([k,v])=>`<option value="${k}"${(p.health||"ok")===k?" selected":""}>${v.join(" ")}</option>`).join("")}</select></div>
   <div><label for="pl">Project lead</label><select id="pl"><option value="">Unassigned</option>${S.members.map(m=>`<option value="${esc(m.id)}"${p.lead===m.id?" selected":""}>${esc(m.name)}</option>`).join("")}</select></div>
   <div class="w"><label for="pn">Next step</label><input id="pn" value="${esc(p.nextStep||"")}" placeholder="What has to happen next, and by when"></div>
   <div><label for="pt">Target date</label><input id="pt" type="date" value="${esc(p.target||"")}"></div>
   <div style="display:flex;align-items:end;gap:8px"><button class="pri" data-savep style="flex:1">Save details</button><button data-editp>Edit all</button></div>
  </div>
  <div class="row" style="margin:16px 0 4px;justify-content:space-between"><h2>Tasks</h2><button class="sm pri" data-act="newt" data-pid="${esc(p.id)}">Assign task</button></div>
  ${ts.length?ts.map(t=>trow(t,true)).join(""):'<p class="empty">No tasks yet.</p>'}
  <h2 style="margin:22px 0 8px">Updates</h2>
  <div class="row"><input id="upd" placeholder="Site visit done, PO received, client call notes…" style="flex:1 1 260px" value="${esc(keep)}"><button data-addu>Post update</button></div>
  <ul class="list" id="ul">${ups.map(u=>`<li><span>${esc(u.text)}</span><span class="meta nw" data-by="${esc(u.by||"")}">${fdt(u.at)}</span></li>`).join("")||'<li class="meta">No updates yet.</li>'}</ul>
  <div class="row" style="margin-top:22px"><button data-brief>Copy one line brief</button><button class="ghost" data-delp>Delete project</button></div>
  ${p.notes?`<h3 style="margin-top:20px">Notes</h3><p style="white-space:pre-wrap">${esc(p.notes)}</p>`:""}
  </div></div>`;
  names();
}
async function names(){
  if(!S.user)return;const els=[...modal.querySelectorAll('[data-by]')].filter(e=>e.dataset.by);if(!els.length)return;
  try{const ps=await S.user.profiles([...new Set(els.map(e=>e.dataset.by))]);els.forEach(e=>{const n=ps[e.dataset.by]?.name;if(n)e.textContent=e.textContent+" · "+n})}catch(e){}
}

/* ---------- forms ---------- */
function form(title,fields,vals,onSave,onDelete){
  const back=S.open;
  modal.innerHTML=`<div class="shade"><div class="drawer" role="dialog" aria-label="${esc(title)}"><div class="row" style="justify-content:space-between"><h2>${esc(title)}</h2><button class="sm ghost" data-fclose>Cancel</button></div>
  <form id="frm" class="grid2" style="margin-top:16px">${fields.map(f=>{const v=vals[f.k]??f.def??"";const id="f_"+f.k;
   const inp=f.t==="sel"?`<select id="${id}">${f.o.map(([k,l])=>`<option value="${esc(k)}"${String(k)===String(v)?" selected":""}>${esc(l)}</option>`).join("")}</select>`:f.t==="area"?`<textarea id="${id}">${esc(v)}</textarea>`:`<input id="${id}" type="${f.t||"text"}" value="${esc(v)}"${f.req?" required":""}${f.ph?` placeholder="${esc(f.ph)}"`:""}>`;
   return `<div class="${f.w?"w":""}"><label for="${id}">${esc(f.l)}${f.req?" *":""}</label>${inp}${f.hint?`<p class="meta" style="margin:4px 0 0">${f.hint}</p>`:""}</div>`}).join("")}
  <div class="w row" style="margin-top:8px"><button class="pri" type="submit">Save</button>${onDelete?'<button type="button" class="ghost" data-fdel>Delete</button>':""}</div></form></div></div>`;
  const done=()=>{modal.innerHTML="";if(back){S.open=back;drawRefresh()}};
  modal.querySelector('[data-fclose]').onclick=done;
  if(onDelete)modal.querySelector('[data-fdel]').onclick=async()=>{const b=modal.querySelector('[data-fdel]');if(b.dataset.sure){await onDelete();done()}else{b.dataset.sure=1;b.textContent="Press again to delete"}};
  modal.querySelector('#frm').onsubmit=async e=>{e.preventDefault();const o={};fields.forEach(f=>{let v=document.getElementById("f_"+f.k).value.trim();if(f.num)v=v===""?"":+v;o[f.k]=v});if(await onSave(o)!==false)done()};
  const first=modal.querySelector('input,select');first&&first.focus();
}
const memOpts=()=>[["","Unassigned"],...S.members.filter(m=>m.active!==false).map(m=>[m.id,m.name+" ("+S.tasks.filter(t=>t.assignee===m.id&&openT(t)).length+" open)"])];
function suggest(){const ms=S.members.filter(m=>m.active!==false);if(!ms.length)return "";let best=ms[0],r=9;ms.forEach(m=>{const x=S.tasks.filter(t=>t.assignee===m.id&&openT(t)).length/(+m.capacity||8);if(x<r){r=x;best=m}});return best}
function projForm(p){
  p=p||{};
  form(p.id?"Edit project":"Add project",[
   {k:"name",l:"Project name",req:1,w:1,ph:"Client and plant, for example Nisarga Chitradurga 12 TPD"},
   {k:"client",l:"Client"},{k:"location",l:"Location"},
   {k:"capacity",l:"Capacity (TPD CBG)",t:"number",num:1},{k:"feedstock",l:"Feedstock"},
   {k:"service",l:"TSEL service",t:"sel",o:SERVICES.map(s=>[s,s]),def:"PMC"},
   {k:"stage",l:"Stage",t:"sel",o:STAGES.map((s,i)=>[i,s]),def:0,num:1},
   {k:"health",l:"Health",t:"sel",o:Object.entries(HEALTH).map(([k,v])=>[k,v.join(" ")]),def:"ok"},
   {k:"lead",l:"Project lead",t:"sel",o:memOpts()},
   {k:"start",l:"Start date",t:"date"},{k:"target",l:"Target date",t:"date"},
   {k:"value",l:"Fee or contract value",ph:"For example ₹18 lakh plus GST"},
   {k:"nextStep",l:"Next step",w:1},{k:"notes",l:"Notes",t:"area",w:1}
  ],p,async o=>{o.updatedAt=new Date().toISOString();o.verify=false;if(!p.id)o.createdAt=o.updatedAt;const id=await save("projects",p.id,o);if(id&&!p.id){await logU(id,"Project created");S.open=id}return !!id},p.id?async()=>{await del("projects",p.id);S.open=null}:null);
}
function taskForm(t,pre){
  t=t||{};const sg=suggest();
  form(t.id?"Edit task":"Assign task",[
   {k:"title",l:"Task",req:1,w:1,ph:"For example Prepare BOQ for digester civil works"},
   {k:"projectId",l:"Project",t:"sel",o:[["","General (no project)"],...sortProj(S.projects).map(p=>[p.id,p.name])],def:pre?.projectId||""},
   {k:"assignee",l:"Assign to",t:"sel",o:memOpts(),def:pre?.assignee??(sg?sg.id:""),hint:sg&&!t.id&&!pre?.assignee?"Preselected "+esc(sg.name)+", who has the most room right now.":""},
   {k:"due",l:"Due date",t:"date"},
   {k:"priority",l:"Priority",t:"sel",o:PRI.map(x=>[x,x]),def:"Normal"},
   {k:"status",l:"Status",t:"sel",o:Object.entries(TST),def:"todo"},
   {k:"notes",l:"Notes",t:"area",w:1}
  ],t,async o=>{if(!t.id)o.createdAt=new Date().toISOString();if(o.status==="done"&&t.status!=="done")o.doneAt=new Date().toISOString();const id=await save("tasks",t.id,o);if(id&&o.projectId&&!t.id)await logU(o.projectId,"Task assigned to "+mname(o.assignee)+": "+o.title);return !!id},t.id?()=>del("tasks",t.id):null);
}
function memForm(m){
  m=m||{};
  form(m.id?"Edit team member":"Add team member",[
   {k:"name",l:"Name",req:1},{k:"role",l:"Role",ph:"Site Manager, Process Engineer…"},
   {k:"phone",l:"Phone"},{k:"email",l:"Email",t:"email"},
   {k:"capacity",l:"Comfortable open tasks",t:"number",num:1,def:8,hint:"Used for the workload bar."},
   {k:"active",l:"Status",t:"sel",o:[["yes","Active"],["no","Inactive"]],def:m.active===false?"no":"yes"}
  ],{...m,active:m.active===false?"no":"yes"},async o=>{o.active=o.active!=="no";return !!(await save("members",m.id,o))},m.id?()=>del("members",m.id):null);
}

/* ---------- events ---------- */
document.addEventListener('click',async e=>{
  if(e.target.id==="shade"){closeDrawer();return}
  const t=e.target.closest('button,[data-open],a');if(!t)return;const d=t.dataset;
  if(d.open&&!t.closest('.drawer')){openProject(d.open);return}
  if(d.close!==undefined){closeDrawer();return}
  if(d.act==="newp")return projForm();
  if(d.act==="newt")return taskForm(null,d.pid?{projectId:d.pid}:null);
  if(d.act==="newm")return memForm();
  if(d.assign)return taskForm(null,{assignee:d.assign});
  if(d.seet){S.tf={who:d.seet,proj:"",st:"open"};location.hash="tasks";return}
  if(d.em)return memForm(mem(d.em));
  if(d.et)return taskForm(S.tasks.find(x=>x.id===d.et));
  if(d.done){const tk=S.tasks.find(x=>x.id===d.done);if(tk){const nd=tk.status!=="done";await save("tasks",tk.id,nd?{status:"done",doneAt:new Date().toISOString()}:{status:"todo"});if(nd&&tk.projectId)await logU(tk.projectId,"Done: "+tk.title)}return}
  const p=proj(S.open);if(!p)return;
  if(d.stage!==undefined&&t.closest('.steps')){const st=+d.stage;if(st!==(p.stage??0))await setStage(p,st);return}
  if(d.savep!==undefined){const o={health:document.getElementById('ph').value,lead:document.getElementById('pl').value,nextStep:document.getElementById('pn').value.trim(),target:document.getElementById('pt').value,verify:false,updatedAt:new Date().toISOString()};
    const ch=[];if(o.health!==(p.health||"ok"))ch.push("Health "+HEALTH[o.health][1]);if(o.nextStep!==(p.nextStep||""))ch.push("Next step: "+o.nextStep);if(o.lead!==(p.lead||""))ch.push("Lead "+mname(o.lead));
    if(await save("projects",p.id,o)){if(ch.length)await logU(p.id,ch.join(". "));toast("Saved")}return}
  if(d.editp!==undefined)return projForm(p);
  if(d.addu!==undefined){const i=document.getElementById('upd');const v=i.value.trim();if(!v)return;i.value="";await logU(p.id,v);await save("projects",p.id,{updatedAt:new Date().toISOString()});return}
  if(d.brief!==undefined)return copy(brief(p));
  if(d.delp!==undefined){if(t.dataset.sure){await del("projects",p.id);closeDrawer()}else{t.dataset.sure=1;t.textContent="Press again to delete"}}
});
document.addEventListener('change',async e=>{const s=e.target;if(s.classList.contains('tst')){const tk=S.tasks.find(x=>x.id===s.dataset.id);if(!tk)return;const o={status:s.value};if(s.value==="done")o.doneAt=new Date().toISOString();await save("tasks",tk.id,o);if(tk.projectId&&s.value!==tk.status)await logU(tk.projectId,TST[s.value]+": "+tk.title)}});
document.addEventListener('keydown',e=>{if(e.key==="Escape"&&modal.innerHTML){closeDrawer()}if(e.key==="Enter"&&e.target.id==="upd"){modal.querySelector('[data-addu]')?.click()}});
addEventListener('hashchange',()=>{closeDrawer();render()});
render();boot();
}
