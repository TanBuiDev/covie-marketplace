'use client';

import { toast as sonner, type Action, type ExternalToast } from 'sonner';
import { createNotificationQueue, notificationDuration, type NotificationEntry, type NotificationKind, type NotificationMessage } from './notification-policy';

function isAction(value: ExternalToast['action']): value is Action {
  return Boolean(value && typeof value === 'object' && 'onClick' in value && typeof value.onClick === 'function');
}
function deliver(entry:NotificationEntry,done:()=>void){
  const {id,kind,message,options}=entry;
  const hasAction=Boolean(options.action||options.cancel);
  const action=options.action,cancel=options.cancel;
  sonner[kind](message,{
    ...options,id,position:'top-center',
    duration:options.duration??notificationDuration(kind,hasAction),
    closeButton:options.closeButton??(hasAction||kind==='warning'||kind==='error'),
    onAutoClose:item=>{try{options.onAutoClose?.(item)}finally{done()}},
    onDismiss:item=>{try{options.onDismiss?.(item)}finally{done()}},
    action:isAction(action)?{...action,onClick:event=>{
      try{action.onClick(event)}finally{if(!event.defaultPrevented)done()}
    }}:action,
    cancel:isAction(cancel)?{...cancel,onClick:event=>{try{cancel.onClick(event)}finally{done()}}}:cancel,
  });
}
const queue=createNotificationQueue(deliver);
export function setNotificationHostReady(ready:boolean){queue.setReady(ready)}
export function setNotificationHostEmbedded(embedded:boolean){queue.setEmbedded(embedded)}
const notify = (kind:NotificationKind)=>(message:NotificationMessage,options?:ExternalToast)=>queue.notify(kind,message,options);
export const toast = {
  success:notify('success'),
  info:notify('info'),
  warning:notify('warning'),
  error:notify('error'),
  dismiss:(id:string|number)=>{queue.cancel(id);return sonner.dismiss(id)},
};
