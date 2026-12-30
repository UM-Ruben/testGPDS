export function validChoice(value,q,partial=false) {
 const validIndex=i=>Number.isInteger(i)&&i>=0&&i<q.options.length;
 if(q.kind!=='multiple'&&q.kind!=='order')return validIndex(value);
 return Array.isArray(value)&&value.length>0&&value.every(validIndex)&&new Set(value).size===value.length&&(partial||q.kind!=='order'||value.length===q.options.length);
}
export function canAnswer(q,old,value,mode){
 if(mode==='practice')return !validChoice(old,q)&&validChoice(value,q);
 if(value===null)return mode==='exam';
 return validChoice(value,q,true);
}
export function incomplete(q,value){
 return q.kind==='order'&&Array.isArray(value)&&value.length<q.options.length;
}

// First attempts and historical records store plain bank indices. Repeats also
// store the original option index at each displayed position.
const indexOfItem=item=>typeof item==='number'?item:item.index;
function shuffle(values,previous){
 const result=[...values];
 for(let i=result.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [result[i],result[j]]=[result[j],result[i]];
 }
 if(previous&&result.length>1&&result.every((n,i)=>n===previous[i]))result.push(result.shift());
 return result;
}
function shuffleOptions(options,previous,requireChange){
 const indices=options.map((_,i)=>i),order=[];
 // An "anteriores" option must still refer to precisely the preceding set.
 let start=0;
 for(let i=0;i<=options.length;i++){
  if(i<options.length&&!/\bl[oa]s (?:dos |tres |opciones )?anteriores\b|^(?:ambas|todas) son correctas\.?$/i.test(options[i]))continue;
  order.push(...shuffle(indices.slice(start,i),requireChange?(previous||indices).slice(start,i):null));
  if(i<options.length)order.push(i);
  start=i+1;
 }
 return order;
}
export function composeExam(banks,parts){
 const byId=new Map(banks.map(b=>[b.id,b]));
 return parts.flatMap(({id,section,block,exclude=[]})=>{
  const bank=byId.get(id);
  if(!bank?.questions)throw Error('Falta el test de '+section);
  return bank.questions.flatMap((q,i)=>exclude.includes(i+1)?[]:[
   {...q,section,...(block?{examBlock:block}:{})}
  ]);
 });
}
function sample(group,n,seen){
 if(group.length<n)throw Error('No hay suficientes preguntas para el simulacro.');
 const fresh=group.filter(i=>!seen.has(i)),recent=group.filter(i=>seen.has(i));
 return [...shuffle(fresh),...shuffle(recent)].slice(0,n);
}
function drawAsoPractice(pool,before){
 const seen=new Set(before.map(indexOfItem));
 // Include every week's material and rotate the extra slots within each block.
 return ['Syscalls','xv6'].flatMap(block=>{
  const sections=new Map();
  pool.forEach((q,i)=>{
   if(q.examBlock!==block)return;
   if(!sections.has(q.section))sections.set(q.section,[]);
   sections.get(q.section).push(i);
  });
  const groups=shuffle([...sections.values()]);
  if(!groups.length)throw Error('Falta el bloque de '+block+'.');
  const n=Math.floor(10/groups.length),extra=10%groups.length;
  return shuffle(groups.flatMap((group,i)=>sample(group,n+(i<extra?1:0),seen)));
 });
}
function drawIntuExam(pool,before){
 const seen=new Set(before.map(indexOfItem)),topics=new Map(),slides=[];
 pool.forEach((q,i)=>{
  if(q.examBlock==='Práctica 3'){slides.push(i);return}
  if(!topics.has(q.section))topics.set(q.section,[]);
  topics.get(q.section).push(i);
 });
 if(topics.size!==8)throw Error('Faltan temas del simulacro.');
 return [...shuffle([...topics.values()].flatMap(group=>sample(group,5,seen))),...sample(slides,10,seen)];
}
export function createItems(pool,previous,retry=false,previousPool=pool){
 const all=pool.map((_,i)=>i);
 const block=retry?null:pool[0]?.examBlock;
 const draw=block==='Teoría'?drawIntuExam:['Syscalls','xv6'].includes(block)?drawAsoPractice:null;
 if(!previous&&!draw)return all;
 const before=previous?.items||[];
 // Select mistakes using the saved version, then serve the revised questions.
 const indices=retry?before.filter((item,i)=>!matches(previous.answers[i],attemptQuestion(previousPool,item))).map(indexOfItem):all;
 const prior=new Map(before.map(item=>[indexOfItem(item),item.order]));
 // Binary questions must not all flip predictably on every repeat.
 const sequence=draw?draw(pool,before):shuffle(indices,retry?indices:before.map(indexOfItem));
 const items=sequence.map(index=>{
  const options=pool[index].options;
  return {index,order:shuffleOptions(options,prior.get(index),options.length>2||indices.length===1)};
 });
 if(items.length&&items.every(({index,order})=>order.every((n,i)=>n===(prior.get(index)?.[i]??i)))){
  const item=items.find(({index})=>pool[index].options.length===2);
  if(item)item.order=shuffleOptions(pool[item.index].options,prior.get(item.index),true);
 }
 return items;
}
function relabelOption(text,letter){
 // Match option references, leaving identifiers and prose (including "a") alone.
 return text.replace(/(^|\s)([a-l])\)|\b([a-l])( (?:y|o) (?:la )?|, )([a-l])\b/gi,
  (_,space,one,a,join,b)=>one?space+letter(one)+')':letter(a)+join+letter(b));
}
function relabelExplanation(text,letter){
 // Only translate option labels, not variable names, Ctrl+C, ISO C, E/S, etc.
 return text?.replace(/((?:[Oo]pción|[Rr]espuesta|marca|elige|subraya|puntúa|marcaba la|documento es) )([A-L])\b|\(([A-L]) y ([A-L])\)|\b[A-L](?= (?:también es|describe|especifica|sí describe)\b|: )|^[A-L](?= · |\. )/gm,
  (match,prefix,label,a,b)=>{
   if(a)return '('+letter(a)+' y '+letter(b)+')';
   return prefix?prefix+letter(label):letter(match);
  });
}
export function attemptQuestion(pool,item){
 const q=pool[indexOfItem(item)],order=item.order;
 if(!order)return q;
 const position=n=>order.indexOf(n);
 const letter=c=>{
  const n=position(c.toUpperCase().charCodeAt(0)-65);
  return n<0?c:String.fromCharCode((c===c.toUpperCase()?65:97)+n);
 };
 const options=order.map(n=>relabelOption(q.options[n],letter));
 const correct=Array.isArray(q.correct)?q.correct.map(position):position(q.correct);
 const explanation=relabelExplanation(q.explanation,letter);
 return {...q,options,correct,explanation,originalOrder:order};
}
export function matches(value,q) {
 if(!Array.isArray(q.correct))return value===q.correct;
 if(!Array.isArray(value)||value.length!==q.correct.length)return false;
 return q.kind==='order'?q.correct.every((v,i)=>value[i]===v):q.correct.every(v=>value.includes(v));
}
export function visibleQuestion(q,reveal){
 if(reveal)return q;
 const {correct,explanation,sources,originalOrder,...publicFields}=q;
 return publicFields;
}
export function gradeAttempt(questions,answers){
 return questions.filter((q,i)=>matches(answers[i],q)).length;
}

export function blankCount(answers){
 return answers.filter(v=>v===null).length;
}

// Keep the ASO grade used by both profiles. Also show the two original,
// independently assessed authorship tests when a full session has finished.
export function authorshipRule(b){
 if(b?.subject!=='ASO'||b.topic!=='Prácticas · Pruebas de autoría')return null;
 if(b.title.endsWith('2024'))return {pass:7,cost:0,blankCost:0,required:false,label:'En 2024 se pedían 7 aciertos por bloque. Los fallos no restaban.'};
 if(b.title.includes('Febrero'))return {pass:5,cost:0.5,blankCost:0,required:true,label:'En esta convocatoria se exigía contestar todo. Cada fallo restaba medio acierto y el mínimo era 5 por bloque.'};
 return {pass:5,cost:0.5,blankCost:0.5,required:true,label:'En esta convocatoria había que responder a todo. Los fallos y los blancos restaban medio acierto. El mínimo era 5 por bloque.'};
}
export function authorshipBlocks(a){
 const rule=authorshipRule(a);
 if(!rule||a.parent||a.questions.length!==20)return [];
 return ['Syscalls','xv6'].map(name=>{
  let correct=0,wrong=0,blank=0;
  a.questions.forEach((q,i)=>{
   if(!q.section?.startsWith(name))return;
   if(a.answers[i]===null)blank++;
   else if(matches(a.answers[i],q))correct++;
   else wrong++;
  });
  const points=correct-rule.cost*wrong-rule.blankCost*blank;
  const status=rule.required&&blank?'Incompleto':points>=rule.pass?'Superado':'No superado';
  return {name,correct,wrong,blank,points,status};
 });
}

// Work in integer units (thirds for INTU) until the final division.
export function scoringRule(subject){
 switch(subject?.trim().toUpperCase()){
  case 'ASO':return {units:1,deduction:1,label:'Cada fallo resta un acierto.'};
  case 'INTU':return {units:3,deduction:1,label:'Cada fallo resta ⅓ de un acierto.'};
  default:return {units:1,deduction:0,label:'Los fallos no restan.'};
 }
}

export function scoreAttempt(subject,{correct,total,answers,blank}){
 const {units,deduction}=scoringRule(subject);
 const missing=answers?blankCount(answers):blank;
 if(!total||correct==null)return null;
 // A missing legacy record must never turn skipped questions into errors.
 if(missing==null&&deduction&&correct!==total)return null;
 const wrong=total-correct-(missing??0);
 const points=correct*units-wrong*deduction;
 return {wrong,net:points/units,grade:Math.max(0,points)*10/(total*units)};
}
