const enc=new TextEncoder(),dec=new TextDecoder();
export function encode64(input){const bytes=new Uint8Array(input);let value='';for(let i=0;i<bytes.length;i+=16000)value+=String.fromCharCode(...bytes.subarray(i,i+16000));return btoa(value).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')}
export const decode64=s=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const key=raw=>crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
export async function seal(raw,bytes,label){const iv=crypto.getRandomValues(new Uint8Array(12));const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(label)},await key(raw),bytes);const out=new Uint8Array(12+data.byteLength);out.set(iv);out.set(new Uint8Array(data),12);return out}
export async function unseal(raw,box,label){return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:box.slice(0,12),additionalData:enc.encode(label)},await key(raw),box.slice(12)))}
export async function docId(raw,name){const k=await crypto.subtle.importKey('raw',raw,{name:'HMAC',hash:'SHA-256'},false,['sign']);return 'mis_tests_'+encode64(await crypto.subtle.sign('HMAC',k,enc.encode(name)))}
export async function packRecord(key,data,label){return encode64(await seal(key,enc.encode(JSON.stringify(data)),label))}
export async function unpackRecord(key,text,label){return JSON.parse(dec.decode(await unseal(key,decode64(text),label)))}
