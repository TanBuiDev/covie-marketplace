'use client';

import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { DEFAULT_LOCATION } from '@/lib/covie-api';
import type { GeoPoint } from '@/lib/buyer-address-location';

const pinIcon = L.divIcon({ className:'', html:'<span aria-hidden="true" style="display:block;width:26px;height:26px;background:#047857;border:3px solid white;transform:rotate(-45deg);border-radius:50% 50% 50% 0;box-shadow:0 2px 8px #0005"></span>',iconSize:[26,26],iconAnchor:[13,24] });

export default function BuyerAddressMap({point,onPoint,onUnavailable,disabled}: {
  point: GeoPoint | null;
  onPoint: (point: GeoPoint) => void;
  onUnavailable: () => void;
  disabled: boolean;
}) {
  const node=useRef<HTMLDivElement>(null);
  const map=useRef<L.Map|null>(null);
  const marker=useRef<L.Marker|null>(null);
  const lastCoordinate=useRef<L.LatLng|null>(null);
  const callbacks=useRef({onPoint,onUnavailable,disabled});
  const initial=useRef(point);
  const readyRef=useRef(false);
  const [ready,setReady]=useState(false);
  const [tileFailure,setTileFailure]=useState(false);

  useEffect(()=>{callbacks.current={onPoint,onUnavailable,disabled}},[onPoint,onUnavailable,disabled]);
  useEffect(()=>{
    if(!node.current)return;
    const viewer=L.map(node.current,{scrollWheelZoom:false,attributionControl:true,keyboard:true});
    map.current=viewer;
    const p=initial.current;
    // A city-wide starting viewport is not a selected/saved pin.
    viewer.setView(p?[p.latitude,p.longitude]:[DEFAULT_LOCATION.lat,DEFAULT_LOCATION.lng],p?16:12);
    const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
      referrerPolicy:'origin'
    });
    let notified=false;
    const notifyUnavailable=()=>{if(!notified&&!readyRef.current){notified=true;setTileFailure(true);callbacks.current.onUnavailable()}};
    const tileTimeout=setTimeout(notifyUnavailable,7000);
    tiles.on('tileload',()=>{readyRef.current=true;setReady(true)});
    tiles.on('tileerror',()=>setTileFailure(true));
    tiles.on('load',notifyUnavailable);
    tiles.addTo(viewer);
    viewer.on('click',e=>{
      if(readyRef.current&&!callbacks.current.disabled)callbacks.current.onPoint({latitude:e.latlng.lat,longitude:e.latlng.lng});
    });
    const resize=new ResizeObserver(()=>viewer.invalidateSize());
    resize.observe(node.current);
    return ()=>{
      clearTimeout(tileTimeout);resize.disconnect();tiles.off();viewer.remove();
      marker.current=null;map.current=null;readyRef.current=false;
    };
  },[]);
  const latitude=point?.latitude,longitude=point?.longitude;
  useEffect(()=>{
    const viewer=map.current;if(!viewer)return;
    if(latitude===undefined||longitude===undefined){
      marker.current?.remove();marker.current=null;lastCoordinate.current=null;return;
    }
    const coordinate=L.latLng(latitude,longitude);lastCoordinate.current=coordinate;
    if(!marker.current){
      const pin=L.marker(coordinate,{icon:pinIcon,draggable:true,keyboard:true,title:'Ghim địa chỉ nhận hàng',alt:'Ghim địa chỉ nhận hàng'}).addTo(viewer);
      pin.on('dragend',()=>{
        if(!callbacks.current.disabled&&readyRef.current){
          const p=pin.getLatLng();callbacks.current.onPoint({latitude:p.lat,longitude:p.lng});
        } else if(lastCoordinate.current) pin.setLatLng(lastCoordinate.current);
      });
      marker.current=pin;
    } else marker.current.setLatLng(coordinate);
    if(!viewer.getCenter().equals(coordinate)||viewer.getZoom()<16) viewer.setView(coordinate,Math.max(16,viewer.getZoom()),{animate:false});
  },[latitude,longitude]);
  useEffect(()=>{
    const pin=marker.current;
    if(!pin?.dragging)return;
    if(disabled||!ready)pin.dragging.disable();else pin.dragging.enable();
  },[disabled,ready,latitude,longitude]);

  return <div className="min-w-0 space-y-2">
    <div className="relative isolate overflow-hidden rounded-xl border border-stone-200 bg-stone-100 dark:border-stone-700 dark:bg-stone-800">
      <div ref={node} data-testid="buyer-address-map" aria-label="Bản đồ vị trí nhận hàng. Dùng phím mũi tên để di chuyển bản đồ."
        className="h-[245px] w-full sm:h-[285px]" />
    </div>
    {tileFailure&&<p role="status" className="text-xs text-amber-800 dark:text-amber-300">Bản đồ có phần chưa tải được. Bạn có thể dùng vị trí hiện tại hoặc nhập tọa độ thủ công.</p>}
    <button type="button" data-testid="address-pin-center" disabled={!ready||disabled} onClick={()=>{
      const c=map.current?.getCenter();if(c&&readyRef.current&&!disabled)onPoint({latitude:c.lat,longitude:c.lng});
    }} className="min-h-11 w-full rounded-xl border border-emerald-700 px-3 text-sm font-semibold text-emerald-800 disabled:opacity-50 dark:border-emerald-400 dark:text-emerald-300">
      Đặt ghim tại tâm bản đồ
    </button>
    <p className="text-xs text-stone-600 dark:text-stone-300">Chạm vào vị trí hoặc kéo ghim để điều chỉnh. Khi dùng bàn phím, di chuyển bản đồ rồi chọn tâm.</p>
  </div>;
}
