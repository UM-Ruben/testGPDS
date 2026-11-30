import {docId,packRecord,unpackRecord} from './vault.mjs';
function fail(status,message){throw Object.assign(new Error(message),{status})}
export function firestore(config){
 const base='https://firestore.googleapis.com/v1/projects/'+encodeURIComponent(config.projectId)+'/databases/(default)/documents';
 const resource='projects/'+config.projectId+'/databases/(default)/documents/';
 async function recordPath(key,label){
  const [scope,id]=await Promise.all([docId(key,'firestore-scope-v1'),docId(key,label)]);
  return 'misTestsVaults/'+scope+'/records/'+id;
 }
 let cached,authPending;
 async function session(){
  if(cached?.expires>Date.now()+60000)return cached.token;
  if(authPending)return authPending;
  authPending=(async()=>{
   const saved=localStorage.getItem('mt:transport:'+config.projectId);
   if(saved){const res=await fetch('https://securetoken.googleapis.com/v1/token?key='+config.apiKey,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:saved})});
    if(res.ok){const v=await res.json();cached={token:v.id_token,expires:Date.now()+Number(v.expires_in)*1000};localStorage.setItem('mt:transport:'+config.projectId,v.refresh_token);return cached.token}
    if(res.status!==400&&res.status!==401)fail(res.status,'Firebase no ha podido recuperar la sesión.')
   }
   const res=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signUp?key='+config.apiKey,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({returnSecureToken:true})});
   if(!res.ok)fail(res.status,'Firebase no ha permitido el acceso anónimo al proyecto testgpds.');
   const v=await res.json();cached={token:v.idToken,expires:Date.now()+Number(v.expiresIn)*1000};localStorage.setItem('mt:transport:'+config.projectId,v.refreshToken);return cached.token;
  })();try{return await authPending}finally{authPending=null}
 }
 async function call(url,init={}){
  const res=await fetch(url,{...init,cache:'no-store',headers:{Authorization:'Bearer '+await session(),'Content-Type':'application/json'}});
  if(!res.ok){
   const code=(await res.json().catch(()=>({}))).error?.status;
   if(res.status===404&&code==='NOT_FOUND'&&!init.method)return null;
   if(['ABORTED','ALREADY_EXISTS','FAILED_PRECONDITION'].includes(code))fail(409,'Hay cambios en otro dispositivo.');
   if(res.status===403)fail(403,'Firebase ha denegado la sincronización. Comprueba los permisos de Firestore en testgpds.');
   fail(res.status,'No se ha podido sincronizar con Firebase. Comprueba tu conexión e inténtalo de nuevo.');
  }
  return res.json()
 }
 return {
  async passwordBox(id){
   const record=await call(base+'/misTestsPasswordLogins/'+id);
   return record?.fields?.box?.stringValue||null;
  },
  async read(key,label){
   const id=await recordPath(key,label),r=await call(base+'/'+id);
   if(!r)return {data:null,version:null};
   if(!r.fields?.box?.stringValue)fail(422,'El registro guardado tiene un formato inesperado.');
   return {data:await unpackRecord(key,r.fields.box.stringValue,label),version:r.updateTime};
  },
  async commit(records){
   const writes=await Promise.all(records.map(async r=>{
    const id=await recordPath(r.key,r.label),box=await packRecord(r.key,r.data,r.label);
    if(box.length>980000)fail(413,'El registro supera el tamaño permitido.');
    return {update:{name:resource+id,fields:{box:{stringValue:box}}},currentDocument:r.version?{updateTime:r.version}:{exists:false}};
   }));
   return call(base+':commit',{method:'POST',body:JSON.stringify({writes})});
  }
 };
}
