'use client';
import React,{useState} from 'react';
import {ImageOff,Package,Wrench,Tag} from 'lucide-react';
import {formatVnd} from '@/lib/covie-api';
import {kindLabel,needKind,needStatus,needDate,needDay,referenceImagePath,type NeedRecord,type NeedKind} from '@/lib/need-ui';
import styles from './needs.module.css';

export function NeedIcon({kind,size=22}:{kind:NeedKind;size?:number}){return kind==='SERVICE'?<Wrench size={size} aria-hidden="true"/>:kind==='RESALE'?<Tag size={size} aria-hidden="true"/>:<Package size={size} aria-hidden="true"/>}
export function NeedStatusBadge({need}:{need:NeedRecord}){const s=needStatus(need);return <span className={styles.badge+' '+styles[s.tone]}>{s.label}</span>}
export function Budget({need}:{need:NeedRecord}){
 const min=need.budgetMinVnd,max=need.budgetMaxVnd;
 if(min==null&&max==null)return null;
 return <span>Ngân sách: {min!=null&&max!=null?min===max?formatVnd(min):formatVnd(min)+' – '+formatVnd(max):min!=null?'Từ '+formatVnd(min):'Tối đa '+formatVnd(max)}</span>;
}
export function NeedMeta({need,includeType=true}:{need:NeedRecord;includeType?:boolean}){
 return <div className={styles.meta+' '+styles.sub}>
 {includeType&&<span>{kindLabel(needKind(need))}</span>}
 <Budget need={need}/>{need.requestedQuantity!=null&&<span>Số lượng: {need.requestedQuantity}</span>}
 {need.areaLabel&&<span>Khu vực: {need.areaLabel}</span>}{need.desiredOn&&<span>Mong muốn: {needDay(need.desiredOn)}</span>}
 {need.createdAt&&<span>Đăng {needDate(need.createdAt)}</span>}
 </div>;
}
function PrivateReference({src,alt}:{src:string;alt:string}){
 const [failed,setFailed]=useState('');
 return failed===src?<span role="img" aria-label="Ảnh tham khảo không tải được" title="Ảnh tham khảo không tải được" style={{color:'var(--covie-ink-secondary)'}}><ImageOff size={22} aria-hidden="true"/></span>:<img src={src} alt={alt} loading="lazy" decoding="async" onError={()=>setFailed(src)} referrerPolicy="same-origin"/>;
}
export function NeedImages({need,merchantId,locationId,single=false}:{need:NeedRecord;merchantId?:string;locationId?:string;single?:boolean}){
 const count=Math.min(single?1:3,Math.max(0,need.imageCount??0));
 if(!count||(merchantId&&!locationId))return null;
 if(single)return <PrivateReference src={referenceImagePath(need.id,0,merchantId,locationId)} alt="Ảnh tham khảo"/>;
 return <div className={styles.imageGrid}>{Array.from({length:count},(_,i)=><a className={styles.imageTile} key={i} href={referenceImagePath(need.id,i,merchantId,locationId)} target="_blank" rel="noopener noreferrer" aria-label={"Xem ảnh tham khảo "+(i+1)+" kích thước lớn"}><PrivateReference src={referenceImagePath(need.id,i,merchantId,locationId)} alt={'Ảnh tham khảo '+(i+1)}/></a>)}</div>
}
