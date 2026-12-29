'use client';
/** Optional PDP appointment preference; buyer + exact offer scoped and revalidated in SlotPicker. */
function key(owner:string,offer:string){return 'covie.service.pref.v2:'+owner+':'+offer}
export function saveServicePreference(owner:string,offer:string,start:string){
  if(!owner||!offer||!Number.isFinite(Date.parse(start)))return;
  try{sessionStorage.setItem(key(owner,offer),start)}catch{/* Checkout can choose a new appointment. */}
}
export function readServicePreference(owner:string,offer:string){
  try{const start=sessionStorage.getItem(key(owner,offer));return start&&Date.parse(start)>Date.now()?start:undefined}catch{return undefined}
}
export function clearServicePreference(owner:string,offer:string){
  try{sessionStorage.removeItem(key(owner,offer))}catch{/* Preference is optional. */}
}
