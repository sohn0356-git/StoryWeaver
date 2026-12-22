import {getFirestore,collection,doc,onSnapshot,getDocs,writeBatch} from 'firebase/firestore';
import {firebaseApp} from './firebase.js';
// Keep JSON chunks well below Firestore's 1 MiB document limit, including UTF-8 text.
const CHUNK_SIZE=180000;
export function chunkBook(book){const json=JSON.stringify(book),chunks=[];for(let start=0;start<json.length;){let end=Math.min(start+CHUNK_SIZE,json.length);const code=json.charCodeAt(end-1);if(end<json.length&&code>=0xD800&&code<=0xDBFF)end--;chunks.push(json.slice(start,end));start=end}return chunks}
// Store only compact fingerprints on the book document. Image bytes stay in chunks.
export function photoIds(book){
 const photos=new Set([book?.reference]);
 for(const page of book?.pages||[]){
  for(const image of [page.image,...(page.extraImages||[]),...Object.values(page.artwork||{})])
   if(image)photos.add(image);
 }
 return [...photos].filter(Boolean).map(image=>{
  let hash=2166136261;
  for(let i=0;i<image.length;i++)hash=Math.imul(hash^image.charCodeAt(i),16777619);
  return image.length+'-'+(hash>>>0);
 });
}
export function hasNewPhotos(meta,local){
 if(meta.deleted||!meta.photos?.length||local?.updated>meta.updated)return false;
 const existing=new Set(photoIds(local));
 return meta.photos.some(id=>!existing.has(id));
}
export function connectCloudLibrary(uid,{onBooks,onStatus,onError,getLocal,onPending},database=getFirestore(firebaseApp)){
 const db=database,root=collection(db,'users',uid,'books');
 let closed=false,chain=Promise.resolve(),known=new Map();
 const pending=new Map();
 async function readBook(snapshot){
  const meta=snapshot.data();
  if(meta.deleted)return {id:snapshot.id,updated:meta.updated,deleted:true};
  const chunks=await getDocs(collection(snapshot.ref,'revisions',meta.revision,'chunks'));
  const sorted=chunks.docs.map(d=>d.data()).sort((a,b)=>a.index-b.index);
  if(sorted.length!==meta.chunks)throw new Error('incomplete-cloud-book');
  return JSON.parse(sorted.map(c=>c.text).join(''));
 }
 function publish(){if(!closed)onPending?.(pending.size)}
 const stop=onSnapshot(root,{includeMetadataChanges:true},snap=>{
  if(snap.metadata.fromCache||snap.metadata.hasPendingWrites)return;
  chain=chain.then(async()=>{
   for(const snapshot of snap.docs){
    if(closed)return;
    const meta=snapshot.data(),id=snapshot.id;
    if(known.get(id)===meta.revision)continue;
    const local=getLocal?.(id);
    if(onPending&&!meta.deleted&&(pending.has(id)||hasNewPhotos(meta,local))){
     pending.set(id,{snapshot,baseline:pending.get(id)?.baseline??local?.updated});
     publish();
    }else{
     const book=await readBook(snapshot);
     pending.delete(id);
     if(!closed)onBooks([book]);
    }
    known.set(id,meta.revision);
   }
   publish();
   if(!closed)onStatus('ready');
  }).catch(e=>{if(!closed)onError(e)});
 },e=>{if(!closed)onError(e)});
 return {close(){closed=true;stop()},
  isPending:id=>pending.has(id),
  applyUpdates(){
   const task=chain.then(async()=>{
    for(const [id,{snapshot,baseline}] of pending){
     const book=await readBook(snapshot);
     if(closed)return;
     onBooks([book],{baseline});
     pending.delete(id);
     publish();
    }
   });
   chain=task.catch(()=>{});
   return task;
  },
  save(book){
  const task=chain.then(async()=>{
   if(closed||pending.has(book.id))return false;
   onStatus('uploading');
   const ref=doc(root,book.id),revision=crypto.randomUUID();let batch=writeBatch(db);
   if(book.deleted){batch.set(ref,{deleted:true,updated:book.updated,revision,chunks:0})}
   else{
    const parts=chunkBook(book),chunks=parts.length;
    if(chunks>450)throw new Error('cloud-book-too-large');
    for(let i=0;i<chunks;i++){batch.set(doc(ref,'revisions',revision,'chunks',String(i)),{index:i,text:parts[i]});if((i+1)%8===0){await batch.commit();batch=writeBatch(db)}}
    batch.set(ref,{deleted:false,updated:book.updated,revision,chunks,photos:photoIds(book)});
   }
   await batch.commit();known.set(book.id,revision);return true;
  });
  chain=task.catch(()=>{});return task;
 }};
}
export function cloudErrorMessage(error){
 if(error.code==='permission-denied')return '계정 동기화 권한이 없습니다. Firestore 데이터베이스와 보안 규칙을 확인해 주세요.';
 if(error.code==='unavailable')return '서버에 연결할 수 없습니다. 이 기기에 저장한 뒤 연결 시 다시 동기화합니다.';
 return '계정 동기화에 실패했습니다. Firestore 활성화와 보안 규칙을 확인해 주세요.';
}
