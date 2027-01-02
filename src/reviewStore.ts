import {cleanName,type SavedReview} from './history'

const dbName='ifast-workbench-private-v1'
function open(){
 return new Promise<IDBDatabase>((resolve,reject)=>{
   const req=indexedDB.open(dbName,1)
   req.onupgradeneeded=()=>{
     const store=req.result.createObjectStore('reviews',{keyPath:'id',autoIncrement:true})
     store.createIndex('ref','ref')
     req.result.createObjectStore('seen')
   }
   req.onerror=()=>reject(req.error)
   req.onsuccess=()=>resolve(req.result)
 })
}
export async function loadLibrary(){
 const db=await open()
 try{
   return await new Promise<{reviews:SavedReview[],seen:string[]}>((resolve,reject)=>{
     const tx=db.transaction(['reviews','seen'])
     const all=tx.objectStore('reviews').getAll()
     const seen=tx.objectStore('seen').getAllKeys()
     tx.oncomplete=()=>resolve({reviews:all.result,seen:seen.result as string[]})
     tx.onabort=()=>reject(tx.error)
   })
 }finally{db.close()}
}
export async function saveReview(value:Omit<SavedReview,'id'>){
 const db=await open()
 try{
  return await new Promise<void>((resolve,reject)=>{
    const tx=db.transaction('reviews','readwrite'),store=tx.objectStore('reviews')
    const existing=store.index('ref').get(value.ref)
    let conflict=false
    existing.onsuccess=()=>{
      if(existing.result&&cleanName(existing.result.name)!==cleanName(value.name)){conflict=true;tx.abort();return}
      store.add(value)
    }
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(Error(conflict?'That reference belongs to another client.':'Save failed. Check available browser storage.'))
  })
 }finally{db.close()}
}
export async function markSeen(key:string,seen:boolean){
 const db=await open()
 try{
  await new Promise<void>((resolve,reject)=>{
   const tx=db.transaction('seen','readwrite'),store=tx.objectStore('seen')
   if(seen)store.put(true,key);else store.delete(key)
   tx.oncomplete=()=>resolve()
   tx.onabort=()=>reject(tx.error)
  })
 }finally{db.close()}
}
