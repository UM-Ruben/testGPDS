import {decode64,encode64,docId,unseal} from './vault.mjs';

export async function passwordLookup(projectId,name,password){
 const text=new TextEncoder();
 const material=await crypto.subtle.importKey('raw',text.encode(password.normalize('NFC')),'PBKDF2',false,['deriveBits']);
 const salt=text.encode('mis-tests:login:v1:'+projectId+':'+name);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,256);
 const key=new Uint8Array(bits);
 return {key,id:await docId(key,'password-document')};
}

export async function resolveAccess(projectId,store,name,input){
 if(/^[A-Za-z0-9_-]{43}$/.test(input))return input;
 const {key,id}=await passwordLookup(projectId,name,input);
 const box=await store.passwordBox(id);
 if(box){
  try{return encode64(await unseal(key,decode64(box),'mis-tests:password:v1:'+name))}catch{}
 }
 throw new Error('Contraseña incorrecta para el perfil seleccionado.');
}
