'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Toaster } from 'sonner';
import { MAX_VISIBLE_NOTIFICATIONS } from '@/lib/notification-policy';
import { setNotificationHostReady, setNotificationHostEmbedded } from '@/lib/notifications';

const modalSelector='[role="dialog"],[role="alertdialog"],dialog';

function activeSlot(): HTMLElement | null {
  const visible=Array.from(document.querySelectorAll<HTMLElement>('[data-covie-toast-slot][data-toast-active="true"]'))
    .filter(slot=>{
      const modal=slot.closest<HTMLElement>(modalSelector);
      return Boolean(modal&&modal.getClientRects().length&&modal.dataset.state!=='closed'
        && !modal.closest('[aria-hidden="true"],[inert]')
        && (!(modal instanceof HTMLDialogElement)||modal.open));
    });
  // Native modal dialogs occupy the browser top layer, not ordinary DOM z-order.
  const native=visible.filter(slot=>slot.closest('dialog[open]'));
  return native.at(-1)??visible.at(-1)??null;
}
function headerOffset(){
  let bottom=0;
  for(const header of document.querySelectorAll<HTMLElement>('[data-covie-toast-header]')){
    const r=header.getBoundingClientRect();
    if(r.top<=Math.min(100,window.innerHeight*.2)&&r.bottom>0&&r.height<window.innerHeight*.45)bottom=Math.max(bottom,r.bottom);
  }
  return Math.round(bottom)+12;
}
function subscribeTheme(onChange:()=>void){
  const observer=new MutationObserver(onChange);
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
  return ()=>observer.disconnect();
}
const theme=()=>document.documentElement.classList.contains('dark')?'dark' as const:'light' as const;
const serverTheme=()=> 'light' as const;

function MountedToaster(){
  const mode=useSyncExternalStore(subscribeTheme,theme,serverTheme);
  useEffect(()=>{
    setNotificationHostReady(true);
    return ()=>setNotificationHostReady(false);
  },[]);
  return <Toaster position="top-center" richColors expand visibleToasts={MAX_VISIBLE_NOTIFICATIONS}
    gap={8} duration={2500} theme={mode} containerAriaLabel="Thông báo"
    toastOptions={{closeButtonAriaLabel:'Đóng thông báo'}} />;
}

/**
 * Keep the same Sonner/portal instance while moving its private host between
 * the regular top lane and the active modal's reserved inline notification slot.
 * No modal focus trap is bypassed and no notifications are remounted/dropped.
 */
export function NotificationHost(){
  const [host,setHost]=useState<HTMLElement|null>(null);
  useEffect(()=>{
    const root=document.getElementById('covie-notification-root');
    if(!root)return;
    const element=document.createElement('div');
    element.dataset.covieToastHost='';
    let disposed=false;
    let frame=0;
    function place(){
      const slot=activeSlot();
      const parent=slot??root!;
      element.dataset.toastMode=slot?'embedded':'global';
      if(element.parentElement!==parent)parent.appendChild(element);
      setNotificationHostEmbedded(Boolean(slot));
      if(!slot)element.style.setProperty('--covie-toast-top',headerOffset()+'px');
    }
    const onLayout=()=>{
      if(frame)return;
      frame=requestAnimationFrame(()=>{frame=0;place()});
    };
    place();
    const observer=new MutationObserver(place);
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,
      attributeFilter:['data-toast-active','open','data-state','aria-hidden','inert']});
    window.addEventListener('resize',onLayout);
    window.addEventListener('scroll',onLayout,{capture:true,passive:true});
    queueMicrotask(()=>{if(!disposed)setHost(element)});
    return ()=>{
      disposed=true;observer.disconnect();cancelAnimationFrame(frame);
      window.removeEventListener('resize',onLayout);window.removeEventListener('scroll',onLayout,true);
      element.remove();
    };
  },[]);
  return <><div id="covie-notification-root"/>{host&&createPortal(<MountedToaster/>,host)}</>;
}

/** Insert this slot below modal headers and before scrollable content/footer. */
export function NotificationSlot({active=true,className=''}:{active?:boolean;className?:string}){
  return <div data-covie-toast-slot="" data-toast-active={active?'true':'false'} className={className}
    onClick={e=>e.stopPropagation()} />;
}
