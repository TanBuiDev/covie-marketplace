'use client';

import { useEffect, useRef, useState } from 'react';

import L from 'leaflet';

import 'leaflet/dist/leaflet.css';

import type { Hit, Point } from '@/lib/nearby';

export default function BranchMap({
  origin,
  radius,
  branches,
  selected,
  onPick,
  onPoint
}: {
  origin: Point;
  radius: number;
  branches: Hit[];
  selected?: string;
  onPick: (id: string) => void;
  onPoint: (p: Point) => void;
}) {
  const node = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const [error, fail] = useState(false);
  useEffect(() => {
    if (!node.current) return;
    const m = L.map(node.current, { scrollWheelZoom: false, attributionControl: true });
    map.current = m;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
    })
      .on('tileerror', () => fail(true))
      .addTo(m);
    m.on('click', e => onPoint({ lat: e.latlng.lat, lng: e.latlng.lng }));
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(node.current);
    return () => {
      resize.disconnect();
      m.remove();
      map.current = null;
    };
  }, [onPoint]);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const center = L.latLng(origin.lat, origin.lng);
    const circle = L.circle(center, {
      radius,
      color: '#047857',
      fillOpacity: 0.045,
      weight: 1.5,
      dashArray: '6 5',
      interactive: false
    }).addTo(m);
    const pin = L.circleMarker(center, {
      color: 'white',
      fillColor: '#2563eb',
      fillOpacity: 1,
      radius: 8,
      weight: 3
    })
      .addTo(m)
      .bindTooltip('Điểm tìm kiếm');
    m.fitBounds(center.toBounds(radius * 2), { padding: [10, 10], maxZoom: 16, animate: false });
    return () => {
      circle.remove();
      pin.remove();
    };
  }, [origin.lat, origin.lng, radius]);
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const layer = L.layerGroup().addTo(m);
    const chosen = branches.find(b => b.branchId === selected);
    if (chosen) m.setView([chosen.lat, chosen.lng], Math.max(m.getZoom(), 16), { animate: false });
    function redraw() {
      if (!m) return;
      layer.clearLayers();
      const groups: { point: L.Point; members: number[] }[] = [];
      branches.forEach((b, i) => {
        const point = m.latLngToLayerPoint([b.lat, b.lng]);
        const group = groups.find(g => g.point.distanceTo(point) < 36);
        if (group) group.members.push(i);
        else groups.push({ point, members: [i] });
      });
      for (const { members } of groups) {
        const active = members.find(i => branches[i].branchId === selected);
        const index = active ?? members[0];
        const b = branches[index];
        const cluster = members.length > 1;
        const title = cluster ? members.length + ' chi nhánh gần nhau · Phóng to' : b.branch;
        const badge = document.createElement('span');
        badge.style.cssText =
          'display:grid;place-items:center;background:' +
          (active != null ? '#9a4b13' : '#046749') +
          ';color:white;border:2px solid white;width:32px;height:32px;font:bold 13px system-ui;box-shadow:0 3px 10px #0004;';
        badge.style.borderRadius = cluster ? '50%' : '50% 50% 50% 10%';
        if (cluster) badge.style.boxShadow = '0 0 0 6px #04785744,0 2px 10px #0003';
        badge.textContent = cluster ? String(members.length) : String(index + 1);
        const icon = L.divIcon({
          className: '',
          html: badge,
          iconSize: [32, 32],
          iconAnchor: cluster ? [16, 16] : [2, 32]
        });
        const marker = L.marker([b.lat, b.lng], {
          icon,
          title,
          alt: title,
          zIndexOffset: active != null ? 1000 : 0
        }).addTo(layer);
        const label = document.createElement('span');
        label.textContent = title;
        marker
          .bindTooltip(label, { direction: 'top', offset: cluster ? [0, -16] : [12, -30] })
          .on('click', () => {
            if (cluster && m.getZoom() < 19) {
              m.fitBounds(
                L.latLngBounds(members.map(i => L.latLng(branches[i].lat, branches[i].lng))),
                { padding: [40, 40], maxZoom: 19, animate: false }
              );
            } else {
              const next = active == null ? index : members[(members.indexOf(active) + 1) % members.length];
              onPick(branches[next].branchId);
            }
          });
        if (active != null) marker.openTooltip();
      }
    }
    redraw();
    m.on('zoomend', redraw);
    return () => {
      m.off('zoomend', redraw);
      layer.remove();
    };
  }, [branches, selected, onPick]);
  return (
    <div className="relative isolate overflow-hidden rounded-2xl border border-[#dedad1] bg-[#f1eee8]">
      <div
        ref={node}
        aria-label="Bản đồ chi nhánh"
        className="h-[340px] w-full lg:h-[510px]"
      />
      {error && (
        <p
          role="status"
          className="bg-white p-3 text-xs"
        >
          Một số ô bản đồ chưa tải được. Bạn vẫn có thể chọn cửa hàng trong danh sách.
        </p>
      )}
    </div>
  );
}
