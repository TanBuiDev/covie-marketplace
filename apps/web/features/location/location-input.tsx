"use client";

import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import type { DiscoveryLocation } from "./location-context";

export function LocationInput({ value, onChange }: { value?: DiscoveryLocation; onChange: (location: DiscoveryLocation) => void }) {
  const [kind, setKind] = useState<DiscoveryLocation["kind"]>(value?.kind ?? "coordinates");
  const [lat, setLat] = useState(value?.kind === "coordinates" ? String(value.lat) : "");
  const [lng, setLng] = useState(value?.kind === "coordinates" ? String(value.lng) : "");
  const [addressId, setAddressId] = useState(value?.kind === "saved-address" ? value.addressId : "");
  const [message, setMessage] = useState<string>();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (kind === "saved-address") {
      if (!addressId.trim()) { setMessage("Nhập mã địa chỉ đã lưu để khám phá."); return; }
      setMessage(undefined);
      onChange({ kind, addressId: addressId.trim() });
      return;
    }
    const latitude = Number(lat);
    const longitude = Number(lng);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      setMessage("Nhập vĩ độ và kinh độ hợp lệ."); return;
    }
    setMessage(undefined);
    onChange({ kind, lat: latitude, lng: longitude });
  }

  return (
    <form onSubmit={submit} aria-label="Ngữ cảnh vị trí khám phá">
      <SelectDropdown<DiscoveryLocation["kind"]>
        label="Định vị theo"
        aria-label="Định vị theo"
        value={kind}
        radius="md"
        size="md"
        options={[
          { value: "coordinates", label: "Tọa độ hiện tại" },
          { value: "saved-address", label: "Địa chỉ đã lưu" },
        ]}
        onChange={(val) => {
          setKind(val);
          setMessage(undefined);
        }}
      />
      {kind === "coordinates" ? (
        <>
          <Input label="Vĩ độ" name="lat" inputMode="decimal" value={lat} onChange={(event) => setLat(event.target.value)} />
          <Input label="Kinh độ" name="lng" inputMode="decimal" value={lng} onChange={(event) => setLng(event.target.value)} />
        </>
      ) : (
        <Input label="Mã địa chỉ" name="addressId" value={addressId} onChange={(event) => setAddressId(event.target.value)} />
      )}
      {message && <p role="alert">{message}</p>}
      <Button variant="primary" type="submit">Dùng vị trí này</Button>
    </form>
  );
}
