import {matches,validChoice,incomplete,scoreAttempt,scoringRule,blankCount,authorshipRule,authorshipBlocks} from './quiz.mjs?v=15';
import {pastSlides} from './past-slides.mjs';
(function client(){
'use strict';
let draft=[],draftKey='';
const $=s=>document.querySelector(s),shell=$('#shell'),dlg=$('#dialog');
const labels={home:'Biblioteca',history:'Historial',retry:'Repaso de fallos',quiz:'Sesión de test',review:'Repaso del test'};
const icons={
 eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
 eyeOff:'<path d="m3 3 18 18M10.6 5.1A13 13 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3.2 4.1M6.5 6.5A19 19 0 0 0 2 12s3.5 7 10 7c1.9 0 3.6-.6 5.1-1.5M10 10a2.8 2.8 0 0 0 4 4"/>',
 book:'<path d="M3 4.5q5-2 9 1 4-3 9-1V19q-5-2-9 1-4-3-9-1zM12 5.5V20"/>',grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',retry:'<path d="M3 11a9 9 0 1 1 2 7M3 5v6h6"/>',folder:'<path d="M3 7a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',chart:'<path d="M4 20h17M7 16v-4m5 4V5m5 11V9"/>',check:'<path d="m5 12 4 4L19 6"/>',stack:'<path d="m3 7 9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4"/>',plus:'<path d="M12 5v14M5 12h14"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',user:'<circle cx="12" cy="8" r="3.5"/><path d="M5 21v-2a7 7 0 0 1 14 0v2"/>',switch:'<path d="m7 9 5-5 5 5m-10 6 5 5 5-5"/>',menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',x:'<path d="m6 6 12 12M6 18 18 6"/>',clip:'<rect x="5" y="5" width="14" height="16" rx="2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="m8 13 3 3 5-6"/>',play:'<path d="m8 4 12 8-12 8z"/>',upload:'<path d="M12 15V3m-4 4 4-4 4 4M4 16v4h16v-4"/>',leaf:'<path d="M20 3C8 3 3 8 5 14s13 6 15-11ZM4 21l10-12"/>'};
const ic=k=>`<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${icons[k]||''}</svg>`;
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const person=n=>n==='ruben'?'Rubén':n==='aaron'?'Aarón':'Elegir perfil';
const fmt=d=>new Intl.DateTimeFormat('es-ES',{dateStyle:'short',timeStyle:'short'}).format(new Date(d));
const formatPoints=n=>n.toLocaleString('es-ES',{maximumFractionDigits:2});
function scoringHint(subject){
 const rule=scoringRule(subject);
 return rule.deduction?'<p class="muted"><strong>'+rule.label+'</strong> Las preguntas en blanco no penalizan. La nota mínima es 0.</p>':'';
}
function historyGrade(a){
 return scoreAttempt(state.titlesById.get(a.bank)?.subject,a)?.grade;
}
function average(done){
 if(!done.length)return '—';
 const grades=done.map(historyGrade);
 if(grades.some(n=>n==null))return '—';
 return formatPoints(grades.reduce((sum,n)=>sum+n,0)/grades.length);
}
function authorshipBreakdown(a){
 const blocks=authorshipBlocks(a);
 if(!blocks.length)return '';
 const cards=blocks.map(b=>'<div><strong>'+b.name+' · '+b.status+'</strong><span class="block-grade">'+formatPoints(b.points)+' / 10</span><span>'+b.correct+' aciertos · '+b.wrong+' fallos · '+b.blank+' en blanco</span></div>');
 return '<div class="authorship-note"><strong>Resultado por bloques con la plantilla de la convocatoria</strong><p>'+authorshipRule(a).label+'</p><p>El historial conserva la nota general de ASO.</p></div><div class="exam-breakdown">'+cards.join('')+'</div>';
}
function examBreakdown(a,score){
 if(authorshipRule(a))return authorshipBreakdown(a);
 const practice=isClass(a)&&a.total===20;
 if(a.parent||(!practice&&a.total!==50)||!a.questions[0]?.examBlock)return '';
 const blocks=(practice?['Syscalls','xv6']:['Teoría','Práctica 3']).map(name=>{
  let hits=0,wrong=0,blank=0;
  a.questions.forEach((q,i)=>{
   if(q.examBlock!==name)return;
   if(a.answers[i]===null)blank++;
   else if(matches(a.answers[i],q))hits++;
   else wrong++;
  });
  const points=practice?hits-wrong:(3*hits-wrong)*10/(3*a.total);
  const label=practice?points+' netos de 10':formatPoints(points)+' / '+(hits+wrong+blank)*10/a.total;
  return '<div><strong>'+name+' · '+label+'</strong><span>'+hits+' aciertos · '+wrong+' fallos · '+blank+' en blanco</span></div>';
 });
 const breakdown='<div class="exam-breakdown">'+blocks.join('')+'</div>';
 if(practice)return breakdown;
 return breakdown+'<p class="exam-info">'+(score.grade>=4?'Has alcanzado el objetivo de 4 sobre 10.':'Para llegar al 4 necesitas 20 aciertos netos. Te faltan '+formatPoints(20-score.net)+'.')+'</p>';
}
function resultDetails(a,score){
 if(!scoringRule(a.subject).deduction)return '';
 return '<p class="muted">'+scoringRule(a.subject).label+' Puntuación neta · '+formatPoints(score.net)+' de '+a.total+(score.net<0?' (nota mínima de 0)':'')+'</p>';
}
const btn=(a,t,ico='',cls='plain',extra='')=>`<button type="button" class="${cls}" data-action="${a}" ${extra}>${ico?ic(ico):''}${t}</button>`;
let state={owner:null,banks:[],attempts:[],registered:[]},view='home',active=null,filter={text:'',subject:'',topic:''},busy=false,afterLogin=null,toastTimer,reviewFilter=false;
async function api(path,method='GET',body){if(window.studyCloud)return window.studyCloud.api(path,method,body);const img=body instanceof Blob;const res=await fetch('/api'+path,{method,headers:body&&!img?{'Content-Type':'application/json'}:{},body:body?(img?body:JSON.stringify(body)):undefined,cache:'no-store'});const v=await res.json();if(!res.ok)throw Object.assign(new Error(v.error||'No se ha podido completar la operación.'),{status:res.status});return v}
async function refresh(){
 const data=await api('/state');
 // Keep completed results readable without offering retired tests for study.
 state={...data,
  titlesById:new Map(data.banks.map(b=>[b.id,b])),
  banks:data.banks.filter(b=>!pastSlides.has(b.id)),
  attempts:data.attempts.filter(a=>a.finished||!pastSlides.has(a.bank))
 };
}
function notify(t){$('#toast').textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',4500)}
function nav(id,k){return btn('nav',labels[id],k,'nav '+(view===id?'active':''),`data-id="${id}" ${view===id?'aria-current="page"':''}`)}
let showClassOnce=new URLSearchParams(window.location?.search).get('grupo')==='aso-clase';
function render(){document.title=labels[view]+' · Mis tests';document.body.classList.remove('side-open');
shell.innerHTML=`<div class="shell"><aside><div class="brand"><img src="./icon.svg" alt=""><span>Mis<span> tests</span></span></div><div class="navcap">Espacio de estudio</div><nav aria-label="Principal">${nav('home','grid')}${nav('history','clock')}${nav('retry','retry')}</nav><div class="sidebar-foot"><button class="profile" data-action="profile"><span class="avatar">${state.owner?person(state.owner)[0]:ic('user')}</span><span><b>${person(state.owner)}</b><small>${state.owner?'Mi cuenta':'Rubén y Aarón'}</small></span>${ic('switch')}</button></div></aside><button class="overlay" aria-label="Cerrar menú" data-action="menu"></button><div class="body"><header class="topbar">${btn('menu','','menu','iconbtn menu','aria-label="Abrir menú"')}<span>Mi espacio</span><span class="sep">/</span><b>${labels[view]}</b></header><main id="main" class="main" tabindex="-1">${content()}</main></div></div>`;
 if(showClassOnce&&view==='home'){
  const folder=$('.class-folder');
  if(folder){
   folder.open=true;
   folder.scrollIntoView({block:'start'});
   showClassOnce=false;
  }
 }
}
function art(){return `<div class="art" aria-hidden="true"><div class="orbit"></div><div class="paperpile"><div class="sheet back"></div><div class="sheet mid"></div><div class="sheet front"><div class="sheethead"></div><div class="sheetline"></div>${['','checked',''].map(x=>`<div class="rowart"><i class="${x}">${x?'✓':''}</i><b></b></div>`).join('')}</div><div class="pencil"></div></div></div>`}
function metric(n,t,icon,color){return `<div class="metric"><span class="tile ${color}">${ic(icon)}</span><div><strong>${n}</strong><small>${t}</small></div></div>`}
function empty(icon,title,p,action=''){return `<div class="empty"><span class="tile">${ic(icon)}</span><h3>${title}</h3><p>${p}</p>${action}</div>`}
function content(){const done=state.attempts.filter(x=>x.finished);
 if(window.studyCloud&&!state.owner&&view==='home')return '<div class="title-line"><h1>Mis tests</h1></div><section class="hero"><div class="hero-copy"><div class="kicker">'+ic('book')+' ASO e INTU</div><h2>Tu espacio de estudio</h2><p>Abre tu enlace personal o introduce tu contraseña para recuperar tus tests y notas.</p>'+btn('profile','Acceder a mi perfil','user','btn lime')+'</div>'+art()+'</section>';
 if(view==='quiz'||view==='review')return active?sessionView():'';
 if(view==='history'||view==='retry'){
 const queue=view==='retry'?reviewQueue():state.attempts;
 return `<div class="title-line"><h1>${labels[view]}</h1></div><p class="muted spaced">${view==='retry'?'Practica las preguntas falladas o en blanco de tus tests.':'Consulta tus notas y respuestas o continúa un test pendiente.'}</p>${!state.owner?empty('user','Entra en tu perfil','Tu actividad se guarda por separado.',btn('profile','Elegir perfil','user')):queue.length?queue.map(historyRow).join(''):empty(view==='retry'?'retry':'clock',view==='retry'?'No tienes repasos pendientes':'Todavía no hay intentos',view==='retry'?'Al finalizar un test, aquí encontrarás las preguntas que puedes volver a practicar.':'Cuando empieces un test, aparecerá aquí.')}`;
 }
 const resume=state.attempts.find(a=>!a.finished),next=resume?state.banks.find(b=>b.id===resume.bank):null;
 const action=resume?btn('open','Continuar sesión','play','btn lime',`data-id="${resume.id}"`):state.banks.length?btn('catalog','Elegir un test','book','btn lime'):btn('import','Importar primer test','plus','btn lime');
 return `<div class="title-line"><h1>Biblioteca de tests</h1></div><section class="hero"><div class="hero-copy"><div class="kicker">${ic('book')} Sesión de estudio</div><h2>${next?'Continúa donde lo dejaste':'Tu próxima sesión'}</h2><p>${next?esc(next.title):state.banks.length?'Elige un test del catálogo para empezar.':'Importa tu primer test y empieza a practicar.'}</p>${action}</div>${art()}</section><div class="metrics">${metric(state.banks.length,'Tests disponibles','stack','')}${metric(done.length,'Tests completados','clip','blue')}${metric(average(done),'Nota media / 10','chart','gold')}</div><section id="catalog"><div class="section-line"><h2>Mis tests <span class="count">${state.banks.length}</span></h2>${btn('import','Importar','upload')}</div><div class="filters"><label class="search">${ic('search')}<input id="search" type="search" placeholder="Buscar un test…" aria-label="Buscar un test" value="${esc(filter.text)}"></label>${selector('subject','Asignaturas',state.banks.map(b=>b.subject))}${selector('topic','Temas',state.banks.filter(b=>!filter.subject||b.subject===filter.subject).map(b=>b.topic))}</div><div id="catalog-list">${catalogList()}</div></section>`;
}
function selector(k,t,vals){return `<select id="${k}" aria-label="${t}"><option value="">${t}</option>${[...new Set(vals)].sort().map(v=>`<option value="${esc(v)}" ${v===filter[k]?'selected':''}>${esc(v)}</option>`).join('')}</select>`}
const thisYearFolder='Diapositivas 2026/27';
const thisYear=b=>b.subject==='INTU'&&b.topic===thisYearFolder;
const isTheory=b=>b?.subject==='INTU'&&b.topic==='Teoría 2026/27';
const isExam=b=>b?.subject==='INTU'&&b.topic==='Exámenes INTU 2026/27';
const asoFolders=['Prácticas · Pruebas de autoría','Teoría · Exámenes de Isa','Teoría · Isa por temas','Prácticas de clase 2026/27'];
const asoGroup=b=>b?.subject==='ASO'?asoFolders.indexOf(b.topic):-1;
const classNotes={
 'xv6 1':'V2P, arranque, kvmalloc, IDT y primer proceso.',
 'xv6 2':'T_SYSCALL, interrupción 64, date, dup2 y exit/wait.',
 'xv6 3':'mappages, PTE_ADDR, switchuvm, CR3, sbrk y fallos de página.',
 'xv6 4':'Colas de prioridad, setprio, tprio y elección del siguiente PID.',
 'Syscalls 2':'fork, exec, redirecciones, waitpid y openpdf+.',
 'Syscalls 3':'read, write, escrituras parciales, mmap y munmap.',
 'Syscalls 4':'pipe, dup2, SIGPIPE, SIGINT y SIGCHLD.'
};
const isClass=b=>asoGroup(b)===3;
const classNote=b=>b.title.startsWith('Simulacro')?'10 de syscalls y 10 de xv6 al azar, con preguntas de los siete tests.':classNotes[b.title.split(' · ')[0]]||'Repaso de prácticas de ASO.';
const classBadge=b=>isClass(b)?'<span class="tag class-mark">Clase · 26/27</span>':'';
function examHint(b,full=false){
 const group=asoGroup(b);
 if(group===0){
  let note='10 de syscalls y 10 de xv6.';
  if(full)note+=' Al terminar verás también el resultado de cada bloque con sus reglas originales. '+authorshipRule(b).label;
  return '<p class="exam-info">'+note+'</p>';
 }
 if(group===1)return '<p class="exam-info">Temas 1, 3, 4 y 5 · Dos opciones por pregunta.</p>';
 if(group===2)return '<p class="exam-info">Repaso con las preguntas de los cinco exámenes de Isa.</p>';
 if(isClass(b)){
  const detail=full?' Entrenamiento basado en los materiales de clase. Cada solución indica dónde consultarla.':'';
  return '<p class="exam-info">'+classNote(b)+detail+'</p>';
 }
 if(!isExam(b))return '';
 let note=b.total===50?'5 preguntas de cada tema y 10 de presentaciones al azar.':'36 presentaciones en un solo test. Puedes continuar desde el historial.';
 if(full)note+=b.total===50?' Para llegar al 4 necesitas 20 aciertos netos. El reparto por tema es orientativo. Se excluyen i18n y las preguntas 17.08, 20.04 y 23.09.':' Incluye todas las preguntas, también las de idiomas y las pendientes de aclaración. En el primer intento se respeta el orden de las presentaciones.';
 return '<p class="exam-info">'+note+'</p>';
}
function bankGrid(banks) {
 return '<div class="banks">'+banks.map(b=>`<article class="bank"><div class="bank-tags"><span class="tag">${esc(b.subject)}</span>${classBadge(b)}</div><h3>${esc(b.title)}</h3><p class="meta">${esc(b.topic)} · ${b.total} preguntas</p>${examHint(b)}<div class="actions">${btn('start','Hacer test','play','btn',`data-id="${b.id}"`)}</div></article>`).join('')+'</div>';
}
function catalogList() {
 const normalize=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es');
 const query=normalize(filter.text.trim());
 const banks=state.banks.filter(b=>{
  if((filter.subject && b.subject!==filter.subject) || (filter.topic && b.topic!==filter.topic))return false;
  const fields=[b.title,b.subject,b.topic,b.total+' preguntas'];
  if(asoGroup(b)===0)fields.push('practicas autoria syscalls llamadas al sistema xv6',b.title.replace(' de ',' '));
  if(asoGroup(b)===1)fields.push('isa teoria temas 1 3 4 5');
  if(isClass(b))fields.push(classNote(b),'entrenamiento clase 26/27',b.title.replace(' · ',' '));
  if(isExam(b))fields.push(b.total===50?'40+10 simulacro 40 10 presentaciones':'practica 3 todas las diapositivas');
  if(isTheory(b))fields.push('teoria');
  if(thisYear(b))fields.push(b.title.replace('INTU ','INTU'),'presentaciones de este año 2026 2027');
  return fields.some(field=>normalize(field).includes(query));
 });
 if(!state.banks.length)return empty('folder','Tu biblioteca está vacía','Los tests que importes aparecerán aquí, organizados por asignatura y tema.');
 if(!banks.length)return empty('search','Sin coincidencias','Prueba con otro nombre, asignatura o tema.',btn('clear','Quitar filtros'));
 const order=(a,b)=>a.title.localeCompare(b.title,'es',{numeric:true});
 const recent=banks.filter(thisYear).sort(order),theory=banks.filter(isTheory).sort(order);
 const exams=banks.filter(isExam).sort((a,b)=>a.total-b.total);
 const grouped=asoFolders.map((_,i)=>banks.filter(b=>asoGroup(b)===i));
 const month=title=>title.includes('Febrero')?2:title.includes('Mayo')?5:6;
 grouped[0].sort((a,b)=>a.title.slice(-4).localeCompare(b.title.slice(-4))||month(a.title)-month(b.title));
 grouped[1].sort(order);grouped[2].sort(order);
 const classOrder=b=>b.title.startsWith('Simulacro')?0:b.title.startsWith('xv6')?1:2;
 grouped[3].sort((a,b)=>classOrder(a)-classOrder(b)||order(a,b));
 const current=banks.filter(b=>!thisYear(b)&&!isTheory(b)&&!isExam(b)&&asoGroup(b)<0);
 const folder=(title,group)=>group.length?`<details class="slide-folder${isClass(group[0])?' class-folder':''}" ${query||filter.topic?'open':''}><summary>${ic('folder')}<strong>${title}</strong><span class="slide-count">${group.length} tests</span></summary><section class="slide-section" aria-label="${esc(group[0].subject)} · ${title}">${bankGrid(group)}</section></details>`:'';
 const extra=exams.length?'<section class="exam-shelf" aria-label="Exámenes de INTU">'+bankGrid(exams)+'</section>':'';
 const aso=[3,0,1,2].map(i=>folder('ASO · '+asoFolders[i],grouped[i])).join('');
 return extra+aso+folder('Teoría 2026/27',theory)+folder(thisYearFolder,recent)+(current.length?bankGrid(current):'');
}
function reviewQueue(){return state.attempts.filter(a=>a.finished&&!pastSlides.has(a.bank)&&a.correct<a.total&&!state.attempts.some(r=>r.parent===a.id))}
function historyRow(a){const b=state.titlesById.get(a.bank),grade=historyGrade(a);return `<article class="result"><div class="optionsbar"><div><div class="meta">${esc(b?.subject)} · ${esc(b?.topic)} · ${fmt(a.finished||a.created)}</div><h3>${a.parent?'Repaso · ':''}${esc(b?.title)}</h3><p class="muted">${a.finished?`${a.correct} de ${a.total} aciertos · Nota ${grade==null?'pendiente':formatPoints(grade)+'/10'}`:`En curso · Pregunta ${a.pos+1} de ${a.total}`}</p></div>${view==='retry'?btn('retry','Practicar '+(a.total-a.correct)+' pendientes','retry','btn',`data-id="${a.id}" data-bank="${a.bank}"`):btn('open',a.finished?'Ver respuestas':'Continuar',a.finished?'book':'play','plain',`data-id="${a.id}"`)}</div></article>`}
const letter=n=>String.fromCharCode(65+n);
function questionSource(q){
 if(!q.section)return '';
 return '<div class="question-source">'+(q.examBlock&&!q.section.startsWith(q.examBlock+' ')?esc(q.examBlock)+' · ':'')+esc(q.section)+'</div>';
}
function questionNavigation(a){
 const total=a.questions.length,large=total>60,size=large?30:total;
 const start=Math.floor(a.pos/size)*size;
 const pages=large?Array.from({length:Math.ceil(total/size)},(_,n)=>{
  const from=n*size,to=Math.min(from+size,total);
  const blanks=blankCount(a.answers.slice(from,to));
  return '<option value="'+from+'" '+(start===from?'selected':'')+'>Preguntas '+(from+1)+'–'+to+' · '+blanks+' en blanco</option>';
 }).join(''):'';
 const first=a.answers.findIndex((v,i)=>i>a.pos&&v===null);
 const blank=first===-1?a.answers.indexOf(null):first;
 const controls=total>=50?'<div class="question-jump">'+
  (large?'<select id="jump" aria-label="Ir al grupo de preguntas">'+pages+'</select>':'')+
  (blank!==-1&&blank!==a.pos?btn('move','Siguiente en blanco','','plain','data-i="'+blank+'"'):'')+
  (a.pos<total-1?btn('finish','Finalizar test','check','plain'):'')+'</div>':'';
 return controls+`<div class="qnav" aria-label="Ir a pregunta">${a.questions.slice(start,start+size).map((_,j)=>j+start).map(i=>btn('move',i+1,'','chip '+(validChoice(a.answers[i],a.questions[i])?'done ':incomplete(a.questions[i],a.answers[i])?'partial ':'')+(a.pos===i?'current':''),`data-i="${i}" aria-label="Pregunta ${i+1}${incomplete(a.questions[i],a.answers[i])?', orden incompleto':''}"`)).join('')}</div>`;
}
function sessionView(){const a=active,total=a.questions.length,ans=a.answers[a.pos],q=a.questions[a.pos],answered=a.answers.filter((x,i)=>validChoice(x,a.questions[i])).length;
 if(a.finished){const missing=blankCount(a.answers),score=scoreAttempt(a.subject,a);return `<div class="title-line"><h1>Repaso del test</h1></div><section class="panel"><div class="meta">${esc(a.subject)} · ${esc(a.topic)}</div><h2>${esc(a.title)}</h2><div class="score">${formatPoints(score.grade)} / 10</div><p>${a.correct} aciertos · ${score.wrong} fallos · ${missing} en blanco</p>${resultDetails(a,score)}${examBreakdown(a,score)}<div class="actions">${a.correct<total&&!pastSlides.has(a.bank)?btn('retry',`Practicar ${total-a.correct} pendientes`,'retry','btn',`data-id="${a.id}" data-bank="${a.bank}"`):''}${btn('nav','Volver al historial','clock','plain','data-id="history"')}</div></section><div class="section-line"><h2>Respuestas</h2>${a.correct<total?btn('filterReview',reviewFilter?'Mostrar todas':'Solo pendientes'):''}</div>${a.questions.map((q,i)=>reviewFilter&&matches(a.answers[i],q)?'':`<article class="result"><div class="meta">Pregunta ${i+1} · ${a.answers[i]===null?'En blanco':incomplete(q,a.answers[i])?'Orden incompleto':matches(a.answers[i],q)?'Acierto':'Fallo'}</div>${questionSource(q)}<h3 class="wrap">${esc(q.prompt)}</h3>${image(q)}<p class="wrap">Tu respuesta · ${a.answers[i]===null?'En blanco':answerText(q,a.answers[i])}</p>${solution(q)}</article>`).join('')}`;}
 return `<div class="title-line"><h1>${esc(a.title)}</h1></div><div class="optionsbar"><p class="meta">${esc(a.subject)} · ${esc(a.topic)}</p><div class="mode" aria-label="Modo de test">${['practice','exam'].map(m=>btn('mode',m==='exam'?'Examen':'Práctica','',m===a.mode?'on':'',`data-id="${m}" aria-pressed="${m===a.mode}"`)).join('')}</div></div><div class="panel"><div class="optionsbar"><b>Pregunta ${a.pos+1} de ${total}</b><small class="muted">${answered}/${total} respondidas</small></div><div class="progress"><i style="width:${100*answered/total}%"></i></div>${questionSource(q)}<h2 class="wrap">${esc(q.prompt)}</h2>${image(q)}${answerOptions(a,q,ans)}${q.correct!==undefined?solution(q,matches(ans,q)?'Acierto':'Respuesta incorrecta'):a.mode==='exam'?'<p class="muted">Modo examen · Las soluciones se muestran al finalizar.</p>':''}<div class="optionsbar spaced">${btn('move','Anterior','','plain',`data-i="${a.pos-1}" ${a.pos===0?'disabled':''}`)}${a.pos===total-1?btn('finish','Finalizar test','check','btn'):btn('move','Siguiente','','btn',`data-i="${a.pos+1}"`)}</div></div>${questionNavigation(a)}`;
}
function answerBody(o){
 return o.includes('\n')?'<code class="answer-code">'+esc(o)+'</code>':esc(o);
}
function answerText(q,v){return (Array.isArray(v)?v:[v]).map(i=>letter(i)+'. '+answerBody(q.options[i])).join(q.kind==='order'?' → ':' · ')}
function media(id){return window.studyCloud?window.studyCloud.media(id):'/api/images/'+id}
function image(q){return (q.code?'<pre><code>'+esc(q.code)+'</code></pre>':'')+(q.image?'<img class="qimg" src="'+esc(media(q.image))+'" alt="Figura del enunciado">':'')}
function solution(q,title='Solución'){
 if(q.previousKey)title='Plantilla anterior';
 const key=q.originalOrder?.map((n,i)=>letter(n)+' → '+letter(i)).sort().join(' · ');
 return `<div class="feedback"><b>${title} · ${answerText(q,q.correct)}</b><p>${esc(q.explanation||'El archivo no incluye explicación para esta pregunta.')}</p>${(q.sources||[]).length?'<details><summary>Ver captura original</summary>'+(key?'<p>Letras de la captura → letras del test<br>'+key+'</p>':'')+q.sources.map(x=>'<img class="qimg" loading="lazy" src="'+esc(media(x))+'" alt="Corrección original del Wooclap">').join('')+'</details>':''}</div>`}
function answerOptions(a,q,ans){
 const many=q.kind==='multiple'||q.kind==='order',key=a.id+'/'+a.pos+'/'+a.rev;
 if(draftKey!==key){draftKey=key;draft=Array.isArray(ans)?[...ans]:[]}
 const chosen=many?draft:ans===null?[]:[ans],sol=q.correct===undefined?[]:Array.isArray(q.correct)?q.correct:[q.correct];
 const locked=a.mode==='practice'&&validChoice(ans,q);
 const controls=q.options.map((o,i)=>btn(many?'pick':'answer',`<span class="letter">${q.kind==='order'&&chosen.includes(i)?chosen.indexOf(i)+1:letter(i)}</span><span>${answerBody(o)}</span>`,'','option '+(chosen.includes(i)?'selected ':'')+(sol.includes(i)?'good':sol.length&&chosen.includes(i)?'bad':''),`data-i="${i}" aria-pressed="${chosen.includes(i)}" ${locked?'disabled':''}`)).join('');
 return (many?'<p class="muted spaced">'+(q.kind==='order'?'Pulsa los pasos en orden. Vuelve a pulsar un paso para quitarlo. · '+chosen.length+'/'+q.options.length+' pasos':'Selecciona todas las opciones correctas.')+'</p>':'')+'<div class="opts">'+controls+'</div>'+(a.mode==='exam'&&ans!==null?btn('clearChoice','Borrar selección','','plain'):'')+(many&&a.mode==='exam'?'<p class="muted" id="autosave" role="status">'+saveStatus()+'</p>':many&&!locked?btn('confirmChoice','Confirmar respuesta','check','btn',validChoice(draft,q)?'':'disabled'):'');
}
function modal(title,html){dlg.innerHTML=`<div class="section-line"><h2>${title}</h2>${btn('close','','x','iconbtn','aria-label="Cerrar"')}</div>${html}<div id="modal-error" class="error" role="alert"></div>`;if(!dlg.open)dlg.showModal()}
function login(){const n=state.owner==='aaron'?'aaron':'ruben';modal('Perfil de estudio',`<form id="login"><label>Estudiante<select id="login-name"><option value="ruben">Rubén</option><option value="aaron" ${n==='aaron'?'selected':''}>Aarón</option></select></label><p id="login-hint"></p><div class="password-field"><label for="password">Contraseña</label><div class="password-control"><input id="password" type="password" required minlength="8" maxlength="128"><button type="button" class="password-eye" data-action="togglePassword" aria-controls="password" aria-label="Mostrar contraseña" title="Mostrar contraseña">${ic('eye')}</button></div></div><div class="actions"><button id="login-submit" class="btn"></button>${state.owner?btn('logout','Cerrar sesión'):''}</div></form>`);loginHint()}
function loginHint(){if(window.studyCloud){$('#login-hint').textContent='Elige tu nombre e introduce tu contraseña.';$('#password').autocomplete='current-password';$('#login-submit').textContent='Abrir perfil';return}const exists=state.registered.includes($('#login-name').value);$('#login-hint').textContent=exists?'Introduce tu contraseña para acceder a tu historial.':'Primer acceso. Elige una contraseña de al menos 8 caracteres y úsala también en tus otros dispositivos.';$('#password').autocomplete=exists?'current-password':'new-password';$('#login-submit').textContent=exists?'Entrar':'Crear contraseña'}
function gated(fn){if(state.owner)return fn();afterLogin=fn;login()}
const example={titulo:'Nombre del test',asignatura:'Nombre de la asignatura',tema:'Nombre del tema',preguntas:[{enunciado:'Enunciado de la pregunta',opciones:['Opción A','Opción B'],correcta:0,explicacion:'Por qué la opción A es correcta.',imagen:'figura.png'}]};
function importModal(){modal('Importar un test',`<p>Añade un archivo JSON y las imágenes que menciona. El test aparecerá en el catálogo de ambos perfiles.</p><form id="import"><label>Archivo del test<input id="file" type="file" accept=".json,application/json" required></label><label>Imágenes opcionales · PNG, JPG o WebP<input id="files" type="file" accept="image/png,image/jpeg,image/webp" multiple></label><div class="grid2"><label>Asignatura<input id="sub" placeholder="Del JSON" maxlength="120"></label><label>Tema<input id="top" placeholder="Del JSON" maxlength="120"></label></div><details><summary>Ver formato JSON</summary><p>La respuesta correcta se numera desde 0. El campo «imagen» es opcional. Cada imagen admite hasta 800 KB.</p><pre>${esc(JSON.stringify(example,null,2))}</pre></details><button class="btn">Importar test</button></form>`)}
async function importBank(){const f=$('#file').files[0];if(!f||f.size>1500000)throw Error('Selecciona un JSON de hasta 1,5 MB.');let data;try{data=JSON.parse((await f.text()).replace(/^\uFEFF/,''))}catch{throw Error('El archivo no contiene un JSON válido.')}
const qs=Array.isArray(data)?data:data?.preguntas??data?.questions; if(!Array.isArray(qs)||!qs.length||qs.length>500)throw Error('El JSON debe incluir entre 1 y 500 preguntas.');
const bank={title:data.titulo||data.title||f.name.replace(/\.json$/i,''),subject:$('#sub').value.trim()||data.asignatura||data.subject,topic:$('#top').value.trim()||data.tema||data.topic,questions:[]};if(!bank.subject||!bank.topic)throw Error('Indica la asignatura y el tema.');
const files=Array.from($('#files').files),images=new Map();
for(const [i,q] of qs.entries()){if(!q||typeof q!=='object')throw Error('Pregunta no válida: '+(i+1));const imageName=q.imagen||q.image;let id=null;
if(imageName){const name=String(imageName).split(/[\\/]/).pop();if(!images.has(name)){const file=files.find(f=>f.name===name);if(!file)throw Error('Adjunta la imagen «'+name+'» de la pregunta '+(i+1)+'.');if(file.size>800000)throw Error('La imagen «'+name+'» supera los 800 KB.');images.set(name,(await api('/images','POST',file)).id)}id=images.get(name)}
bank.questions.push({prompt:q.enunciado??q.prompt,options:q.opciones??q.options,correct:q.correcta??q.correct,explanation:q.explicacion??q.explanation,image:id,kind:q.kind||q.tipo==='ordenacion'&&'order'||undefined})}
await api('/banks','POST',bank);await refresh();dlg.close();filter={text:'',subject:'',topic:''};view='home';render();notify('Test disponible en la biblioteca.')}
async function openAttempt(id){active=await api('/attempts/'+id);view=active.finished?'review':'quiz';reviewFilter=false;render();window.scrollTo(0,0)}
function begin(bank,parent=null){modal(parent?'Repasar preguntas pendientes':'Empezar test',`<h3>${esc(state.banks.find(b=>b.id===bank)?.title)}</h3>${scoringHint(state.titlesById.get(bank)?.subject)}${parent?'':examHint(state.titlesById.get(bank),true)}<p>En práctica verás la explicación al responder. En examen podrás cambiar tus respuestas antes de entregar. Puedes cambiar de modo durante el test. ${parent||state.attempts.some(a=>a.bank===bank)?'Se mezclarán las preguntas y las opciones en este intento.':''}</p><div class="actions">${['practice','exam'].map(m=>btn('launch',m==='practice'?'Práctica':'Examen',m==='practice'?'book':'clip',m==='practice'?'btn':'plain',`data-id="${bank}" data-parent="${parent||''}" data-mode="${m}"`)).join('')}</div>`)}
// Keep taps local while a save is in flight. A move or submission includes
// the most recent unsent choice in the same revision as the navigation.
let pending=null,saving=null,saveTimer,saveFailed=false;
function saveStatus(){
 return saveFailed?'No se ha guardado. Se reintentará al cambiar de pregunta o finalizar.':pending||saving?'Guardando…':'Guardado automático';
}
function showSaveStatus(){const el=$('#autosave');if(el)el.textContent=saveStatus()}
function queueChoice(){
 const choice=draft.length?[...draft]:null;
 active.answers[active.pos]=choice;
 pending={choice};saveFailed=false;
 clearTimeout(saveTimer);
 saveTimer=setTimeout(autosave,350);
}
async function recoverConflict(err){
 if(err.status===409){pending=null;saveFailed=false;draftKey='';await openAttempt(active.id);await refresh()}
}
async function autosave(){
 if(!pending||saving||busy)return;
 const sent=pending;
 saving=(async()=>{
  try{
   const updated=await api('/attempts/'+active.id,'PATCH',{rev:active.rev,...sent});
   active.rev=updated.rev;
   if(pending===sent)pending=null;
   saveFailed=false;
  }catch(err){
   saveFailed=true;
   await recoverConflict(err);
   throw err;
  }finally{saving=null;showSaveStatus()}
 })();
 try{await saving}catch(err){notify(err.message);return}
 if(pending&&!busy)autosave();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)autosave()});
async function patch(changes){
 clearTimeout(saveTimer);
 if(saving)await saving;
 try{
  active=await api('/attempts/'+active.id,'PATCH',{rev:active.rev,...pending,...changes});
  pending=null;saveFailed=false;
  if(active.finished){view='review';reviewFilter=false;await refresh()}
  render();
 }catch(e){if(pending)saveFailed=true;showSaveStatus();await recoverConflict(e);throw e}
}
async function running(fn){if(busy)return;busy=true;try{await fn()}catch(err){if(dlg.open&&$('#modal-error'))$('#modal-error').textContent=err.message;else notify(err.message)}finally{busy=false}}
document.addEventListener('submit',e=>{e.preventDefault();running(async()=>{if(e.target.id==='login'){const name=$('#login-name').value;if(window.studyCloud)await window.studyCloud.login(name,$('#password').value.trim());else await api('/login','POST',{name,password:$('#password').value,register:!state.registered.includes(name)});await refresh();dlg.close();active=null;view='home';render();const job=afterLogin;afterLogin=null;if(job)await job()}else if(e.target.id==='import')await importBank()})});
document.addEventListener('input',e=>{if(e.target.id==='search'){filter.text=e.target.value;$('#catalog-list').innerHTML=catalogList()}});
document.addEventListener('change',e=>{if(e.target.id==='jump')running(()=>patch({pos:Number(e.target.value)}));if(e.target.id==='login-name')loginHint();if(['subject','topic'].includes(e.target.id)){filter[e.target.id]=e.target.value;if(e.target.id==='subject')filter.topic='';render()}});
dlg.addEventListener('cancel',()=>{afterLogin=null});
document.addEventListener('click',e=>{const b=e.target.closest('[data-action]');if(!b)return;const {action,id,i,bank,parent,mode}=b.dataset;
if(action==='pick'){
 if(busy||b.disabled)return;
 const v=Number(i);
 draft=draft.includes(v)?draft.filter(x=>x!==v):[...draft,v];
 if(active.mode==='exam')queueChoice();
 render();return;
}
running(async()=>{
 if(['nav','profile','logout'].includes(action)&&(pending||saving)){
  if(saving)await saving;
  if(pending)await patch({});
 }
 switch(action){
case 'menu':document.body.classList.toggle('side-open');break;
case 'close':dlg.close();afterLogin=null;break;
case 'nav':await refresh();view=id;active=null;render();window.scrollTo(0,0);break;
case 'profile':afterLogin=null;login();break;
case 'togglePassword':{
 const input=$('#password');
 const show=input.type==='password';
 input.type=show?'text':'password';
 const label=show?'Ocultar contraseña':'Mostrar contraseña';
 b.setAttribute('aria-label',label);
 b.title=label;
 b.innerHTML=ic(show?'eyeOff':'eye');
 break;
}
case 'logout':await api('/logout','POST',{});await refresh();afterLogin=null;active=null;view='home';dlg.close();render();break;
case 'import':gated(importModal);break;
case 'catalog':$('#catalog').scrollIntoView();$('#search').focus();break;
case 'clear':filter={text:'',subject:'',topic:''};render();break;
case 'start':gated(()=>begin(id));break;
case 'retry':{const child=state.attempts.find(a=>a.parent===id&&!a.finished);if(child)await openAttempt(child.id);else begin(bank,id);break}
case 'launch':{const uid=typeof crypto.randomUUID==='function'?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(18)),n=>n.toString(16).padStart(2,'0')).join('');const r=await api('/attempts','POST',{id:uid,bank:id,parent:parent||null,mode});await refresh();dlg.close();await openAttempt(r.id);break}
case 'open':await openAttempt(id);break;
case 'mode':{
 if(active.mode===id)break;
 const q=active.questions[active.pos];
 if(id==='exam'&&(q.kind==='multiple'||q.kind==='order')&&q.correct===undefined){
  const selection=[...draft];
  await patch({mode:id});
  draft=selection;queueChoice();render();
 }else await patch({mode:id});
 break;
}
case 'confirmChoice':await patch({choice:[...draft]});break;
case 'answer':await patch({choice:Number(i)});break;
case 'clearChoice':await patch({choice:null});break;
case 'move':await patch({pos:Number(i)});break;
case 'finish':{
 const blank=blankCount(active.answers);
 const partial=active.answers.filter((x,i)=>incomplete(active.questions[i],x)).length;
 const warnings=[blank?('En blanco · '+blank):'',partial?('Orden incompleto · '+partial+' (cuenta como fallo)'):''].filter(Boolean);
 modal('Finalizar test',`${scoringHint(active.subject)}<p>${warnings.length?warnings.join('<br>')+'<br>Estas preguntas se incluirán en el repaso de pendientes.':'Has respondido todas las preguntas. Tu nota y las explicaciones quedarán en el historial.'}</p><div class="actions">${btn('deliver','Finalizar y ver repaso','check','btn')}${btn('close','Seguir con el test')}</div>`);break}
case 'deliver':dlg.close();await patch({finish:true});window.scrollTo(0,0);break;
case 'filterReview':reviewFilter=!reviewFilter;render();break;
case 'reload':location.reload();break;
}})});
async function init(){try{if(document.documentElement.dataset.host==='pages'){const {connect}=await import('./cloud.mjs?v=15');window.studyCloud=await connect()}await refresh();render();if(window.studyCloud?.loginError)notify(window.studyCloud.loginError)}catch(err){shell.innerHTML=`<main class="main"><h1>Mis tests</h1><p class="spaced">No se ha podido conectar con la biblioteca. ${esc(err.message)}</p>${btn('reload','Volver a intentar','retry')}</main>`}}
init();
})();
