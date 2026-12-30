import {decode64,encode64,unseal,docId} from './vault.mjs';
import {resolveAccess} from './password.mjs';
import {firestore} from './cloud-store.mjs?v=3';
import {validChoice,canAnswer,visibleQuestion,gradeAttempt,createItems,attemptQuestion,blankCount,composeExam} from './quiz.mjs?v=15';
const utf8=new TextDecoder();
function error(status,message){throw Object.assign(new Error(message),{status})}
const info=b=>({id:b.id,title:b.title,subject:b.subject,topic:b.topic,total:b.parts?b.total:b.questions.length});
const summarize=a=>({id:a.id,bank:a.bank,parent:a.parent,mode:a.mode,pos:a.pos,finished:a.finished,correct:a.correct,created:a.created,total:a.items.length,blank:blankCount(a.answers)});
const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
export function makeCloud({config,store=firestore(config),loadCatalog}){
 let owner=null,personal,shared,banks=new Map(),assets=new Map(),summaries=[],imports=[];
 // Persisted attempts retain the exact question set they were graded against.
 // Resolve its successor only for navigation, new attempts and retries.
 const currentId=id=>banks.get(id)?.supersededBy??id;
 const forDisplay=s=>({...s,bank:currentId(s.bank)});
 function clear(){owner=null;personal=null;shared=null;banks.clear();for(const url of assets.values())URL.revokeObjectURL(url);assets.clear();summaries=[];imports=[]}
 async function unlock(name,secret){
  if(!['ruben','aaron'].includes(name))error(401,'Perfil desconocido.');
  const raw=decode64(secret);let catalogKey;
  const pair=await store.passwordBox(await docId(raw,'profile-catalog-v1'));
  if(!pair)error(401,'El acceso no corresponde al perfil.');
  try{catalogKey=await unseal(raw,decode64(pair),name)}catch{error(401,'El código no pertenece a este perfil. Abre tu enlace personal.')}
  const pack=await loadCatalog(catalogKey);clear();owner=name;personal=raw;shared=catalogKey;
  for(const bank of pack.banks){
   banks.set(bank.id,bank);
   for(const prior of bank.previousVersions||[])banks.set(prior.id,{...prior,supersededBy:bank.id});
  }
  const all=[...banks.values()];
  for(const bank of all)if(bank.parts)bank.questions=composeExam(all,bank.parts);
  for(const [id,img] of Object.entries(pack.images))assets.set(id,URL.createObjectURL(new Blob([decode64(img.data)],{type:img.mime})));
 }
 async function completeHistory(history){
  const rows=history.data||[];
  const pending=rows.filter(s=>s.finished&&s.blank==null);
  if(!pending.length)return rows;
  const profile=personal;
  let changed=false;
  async function fill(){
   while(pending.length){
    const s=pending.pop();
    if(s.correct===s.total)s.blank=0;
    else{
     let data;
     try{data=(await store.read(profile,'attempt/'+s.id)).data}
     catch{continue} // Keep the rest of the catalog usable if one record is unavailable.
     if(!data?.finished||data.bank!==s.bank||data.answers?.length!==s.total)continue;
     s.blank=blankCount(data.answers);
    }
    changed=true;
   }
  }
  await Promise.all(Array.from({length:Math.min(6,pending.length)},fill));
  if(changed){
   try{await store.commit([{key:profile,label:'history',data:rows,version:history.version}])}
   catch(e){
    if(e.status!==409)return rows; // The counts are still usable until the next sync.
    // Keep concurrent updates made on another device.
    const counts=new Map(rows.map(s=>[s.id,s.blank]));
    return (await store.read(profile,'history')).data.map(s=>({...s,blank:s.blank??counts.get(s.id)}));
   }
  }
  return rows;
 }
 async function state(){
  if(!owner)return {owner:null,banks:[],attempts:[],registered:[]};
  let [history,catalog]=await Promise.all([store.read(personal,'history'),store.read(shared,'imports')]);
  if(history.data===null){
   try{await store.commit([{key:personal,label:'history',data:[],version:null}])}catch(e){if(e.status!==409)throw e}
   history=await store.read(personal,'history');
  }
  summaries=await completeHistory(history);imports=catalog.data||[];
  return {owner,banks:[...banks.values()].filter(b=>!b.imported&&!b.supersededBy).map(info).concat(imports),attempts:summaries.map(forDisplay),registered:['ruben','aaron']};
 }
 async function bank(id){if(!banks.has(id)){const result=await store.read(shared,'bank/'+id);if(!result.data)error(404,'Test desconocido.');banks.set(id,{...result.data,id,imported:true})}return banks.get(id)}
 async function loadAsset(id){if(!id||assets.has(id))return;const meta=(await store.read(shared,'image/'+id)).data;if(!meta)error(404,'Imagen no encontrada.');const segments=await Promise.all(Array.from({length:meta.parts},(_,i)=>store.read(shared,'image/'+id+'/'+i)));assets.set(id,URL.createObjectURL(new Blob(segments.map(s=>decode64(s.data)),{type:meta.mime})))}
 async function present(a){const b=await bank(a.bank);const questions=a.items.map(item=>attemptQuestion(b.questions,item)).map((q,i)=>visibleQuestion(q,a.finished||(a.mode==='practice'&&validChoice(a.answers[i],q))));await Promise.all([...new Set(questions.flatMap(q=>[q.image,...(q.sources||[])].filter(Boolean)))].map(loadAsset));
 return {...forDisplay(summarize(a)),rev:a.rev,title:b.title+(b.supersededBy?' · Versión anterior':''),subject:b.subject,topic:b.topic,answers:a.answers,questions}}
 async function appendRecord(key,index,label,id,data,summary){
  for(let n=0;n<4;n++){
   const [list,existing]=await Promise.all([store.read(key,index),store.read(key,label)]);
   if(existing.data)return;
   try{await store.commit([{key,label,data,version:null},{key,label:index,data:[summary,...(list.data||[]).filter(s=>s.id!==id)],version:list.version}]);return}catch(e){if(e.status!==409||n===3)throw e}
  }
 }
 async function patchAttempt(id,body){
  for(let n=0;n<4;n++){
   const [record,idx]=await Promise.all([store.read(personal,'attempt/'+id),store.read(personal,'history')]);
   const a=record.data;if(!a)error(404,'Intento no encontrado.');
   if(a.rev!==body.rev||a.finished)error(409,'Este intento ha cambiado en otro dispositivo.');
   const b=await bank(a.bank),qs=a.items.map(item=>attemptQuestion(b.questions,item));
   if(body.choice!==undefined){if(!canAnswer(qs[a.pos],a.answers[a.pos],body.choice,a.mode))error(400,'Respuesta no válida.');a.answers[a.pos]=body.choice}
   if(body.pos!==undefined){if(!Number.isInteger(body.pos)||body.pos<0||body.pos>=qs.length)error(400,'Pregunta no disponible.');a.pos=body.pos}
   if(body.mode!==undefined){if(!['practice','exam'].includes(body.mode))error(400,'Modo desconocido.');a.mode=body.mode}
   if(body.finish){a.finished=new Date().toISOString();a.correct=gradeAttempt(qs,a.answers)}a.rev++;
   const next=(idx.data||[]).map(s=>s.id===id?summarize(a):s);
   try{await store.commit([{key:personal,label:'attempt/'+id,data:a,version:record.version},{key:personal,label:'history',data:next,version:idx.version}]);summaries=next;return present(a)}catch(e){if(e.status!==409||n===3)throw e}
  }
 }
 async function api(path,method='GET',body={}){
  if(path==='/state')return state();if(path==='/logout'){clear();return {}}
  if(!owner)error(401,'Abre el enlace privado de tu perfil.');
  if(path==='/attempts'&&method==='POST'){
   const b=await bank(currentId(body.bank));
   const last=body.parent||(await store.read(personal,'history')).data?.find(s=>currentId(s.bank)===b.id&&!s.parent)?.id;
   const previous=last?(await store.read(personal,'attempt/'+last)).data:null;
   if(body.parent&&(!previous?.finished||currentId(previous.bank)!==b.id))error(400,'Repaso no disponible.');
   const oldPool=body.parent?(await bank(previous.bank)).questions:b.questions;
   const items=createItems(b.questions,previous,!!body.parent,oldPool);
   if(!items.length)error(400,'Ya acertaste todas.');
   const a={id:body.id,bank:b.id,parent:body.parent||null,items,answers:items.map(()=>null),rev:0,pos:0,correct:null,finished:null,created:new Date().toISOString(),mode:body.mode==='exam'?'exam':'practice'};
   await appendRecord(personal,'history','attempt/'+a.id,a.id,a,summarize(a));return {id:a.id};
  }
  if(path.startsWith('/attempts/')){const id=path.slice(10);if(method==='PATCH')return patchAttempt(id,body);const a=(await store.read(personal,'attempt/'+id)).data;if(!a)error(404,'Intento no encontrado.');return present(a)}
  if(path==='/images'&&method==='POST'){
   const bytes=new Uint8Array(await body.arrayBuffer());if(!['image/png','image/jpeg','image/webp'].includes(body.type)||bytes.length>800000)error(400,'Imagen no válida.');
   const id=await digest(bytes),label='image/'+id;
   if(!(await store.read(shared,label)).data){
    const records=[{key:shared,label,data:{mime:body.type,parts:Math.ceil(bytes.length/150000)},version:null}];
    for(let i=0;i<bytes.length;i+=150000)records.push({key:shared,label:label+'/'+(i/150000),data:encode64(bytes.slice(i,i+150000)),version:null});
    try{await store.commit(records)}catch(e){if(e.status!==409)throw e}
   }return {id};
  }
  if(path==='/banks'&&method==='POST'){
   if(!body.title||!body.subject||!body.topic||!Array.isArray(body.questions)||!body.questions.length||body.questions.length>500)error(400,'Revisa el título, la asignatura, el tema y las preguntas.');
   for(const q of body.questions){if(Array.isArray(q.correct)&&!q.kind)q.kind='multiple';if(typeof q.prompt!=='string'||!q.prompt.trim()||!Array.isArray(q.options)||q.options.length<2||q.options.length>12||!q.options.every(s=>typeof s==='string'&&s.trim())||!validChoice(q.correct,q))error(400,'Hay preguntas u opciones sin completar.')}
   const id=await digest(new TextEncoder().encode(JSON.stringify(body))),b={...body,id};await appendRecord(shared,'imports','bank/'+id,id,b,info(b));return {id};
  }
  error(404,'Operación desconocida.');
 }
 return {unlock,api,media:id=>assets.get(id)||'',clear};
}
export async function connect(){
 const res=await fetch('./cloud-config.json',{cache:'no-store'});if(!res.ok)throw Error('Falta la configuración de publicación.');
 const config=await res.json();
 const store=firestore(config);
 async function loadPack(file,key){
  const r=await fetch('./'+file);if(!r.ok)throw Error('No se pudo cargar el catálogo.');
  const gzip=await unseal(key,new Uint8Array(await r.arrayBuffer()),'catalog-v1');
  return new Response(new Blob([gzip]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
 }
 const cloud=makeCloud({config,store,loadCatalog:async key=>{
  const {catalog,supplement,exams,aso}=document.documentElement.dataset;
  const packs=await Promise.all([catalog||config.bundle,supplement,exams,aso].filter(Boolean).map(file=>loadPack(file,key)));
  return {banks:packs.flatMap(pack=>pack.banks),images:Object.assign({},...packs.map(pack=>pack.images))};
 }});
 const prefix='mis-tests:invite:'+config.projectId+':'+location.pathname;
 const unlock=cloud.unlock.bind(cloud);cloud.login=async(name,input)=>{const secret=await resolveAccess(config.projectId,store,name,input);await unlock(name,secret);localStorage.setItem(prefix,JSON.stringify({name,secret}))};
 const invoke=cloud.api.bind(cloud);cloud.api=async(path,...args)=>{if(path==='/logout')localStorage.removeItem(prefix);return invoke(path,...args)};
 const params=new URLSearchParams(location.hash.slice(1));let credentials=null;
 if(params.has('perfil')&&params.has('acceso')){credentials={name:params.get('perfil'),secret:params.get('acceso')};history.replaceState(null,'',location.pathname+location.search)}
 else{try{credentials=JSON.parse(localStorage.getItem(prefix))}catch{}}
 if(credentials){try{await cloud.login(credentials.name,credentials.secret)}catch(e){localStorage.removeItem(prefix);cloud.loginError=e.message}}
 return cloud;
}
