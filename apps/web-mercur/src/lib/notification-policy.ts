import type { ReactNode } from 'react';
import type { ExternalToast } from 'sonner';

export type NotificationKind = 'success' | 'info' | 'warning' | 'error';
export type NotificationMessage = ReactNode | (()=>ReactNode);
type Id = string | number;
export interface NotificationEntry {
  id: Id; kind: NotificationKind; message: NotificationMessage; options: ExternalToast;
}
export const MAX_VISIBLE_NOTIFICATIONS = 2;
const DEDUP_WINDOW_MS = 1500;

export function notificationDuration(kind: NotificationKind, interactive: boolean) {
  if(interactive)return 12000;
  switch(kind){
    case 'success': return 2500;
    case 'info': return 4500;
    default:return 7500;
  }
}
const priority = (e: NotificationEntry) => e.kind==='error'||e.kind==='warning'||Boolean(e.options.action||e.options.cancel);
const dedupKey = (kind: NotificationKind,message:NotificationMessage,o:ExternalToast) =>
  typeof message==='string' && (o.description===undefined||typeof o.description==='string')
  && !o.action && !o.cancel && o.id===undefined && !o.onDismiss && !o.onAutoClose
    ? JSON.stringify([kind,message,o.description??'']) : null;

/** One bounded display lane. Errors/actions wait for a slot rather than expiring in a hidden stack. */
export function createNotificationQueue(deliver: (entry:NotificationEntry,done:()=>void)=>void, now:()=>number=Date.now) {
  let ready=false,sequence=0,drainScheduled=false,capacity=MAX_VISIBLE_NOTIFICATIONS;
  const active=new Map<Id,NotificationEntry>();
  const pending:NotificationEntry[]=[];
  const recent=new Map<string,{id:Id;at:number}>();
  function finish(entry:NotificationEntry){
    if(active.get(entry.id)!==entry)return;
    active.delete(entry.id);
    // Give Sonner a turn to mark the outgoing item removed before delivering another.
    if(!drainScheduled){
      drainScheduled=true;
      queueMicrotask(()=>{drainScheduled=false;drain()});
    }
  }
  function show(entry:NotificationEntry){
    active.set(entry.id,entry);
    deliver(entry,()=>finish(entry));
  }
  function drain(){
    if(!ready||drainScheduled)return;
    while(active.size<capacity&&pending.length){
      const idx=pending.findIndex(priority);
      const [entry]=pending.splice(idx<0?0:idx,1);
      show(entry);
    }
  }
  function notify(kind:NotificationKind,message:NotificationMessage,options:ExternalToast={}):Id {
    const at=now();
    for(const [key,value] of recent)if(at-value.at>DEDUP_WINDOW_MS)recent.delete(key);
    const key=dedupKey(kind,message,options), duplicate=key?recent.get(key):undefined;
    if(duplicate)return duplicate.id;
    const id=options.id??'covie-notification-'+(++sequence);
    const entry={id,kind,message,options};
    if(key)recent.set(key,{id,at});
    // Preserve intentional Sonner ID updates; only implicit identical passive messages dedup.
    if(active.has(id)){show(entry);return id}
    const waiting=pending.findIndex(e=>e.id===id);
    if(waiting>=0)pending[waiting]=entry;
    else pending.push(entry);
    drain();
    return id;
  }
  function cancel(id:Id){
    const waiting=pending.findIndex(e=>e.id===id);
    if(waiting>=0)pending.splice(waiting,1);
    const current=active.get(id);if(current)finish(current); // Explicit dismiss also releases its slot.
  }
  return {notify,cancel,setReady:(value:boolean)=>{ready=value;drain()},setEmbedded:(embedded:boolean)=>{capacity=embedded?1:MAX_VISIBLE_NOTIFICATIONS;drain()},counts:()=>({active:active.size,pending:pending.length})};
}
