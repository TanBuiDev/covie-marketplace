export type PublicSlot = { start: string; end: string; remaining: number };
export type PublicAvailability = { configured: boolean; minutes: number; capacity: number; slots: PublicSlot[] };

/** A rejected or incomplete public response is not evidence that scheduling is optional. */
export function readPublicAvailability(value:unknown):PublicAvailability|undefined {
  if(!value||typeof value!=='object')return undefined;
  const data=value as PublicAvailability;
  if(typeof data.configured!=='boolean'||!Number.isInteger(data.minutes)||data.minutes<=0
    ||!Number.isInteger(data.capacity)||data.capacity<=0||!Array.isArray(data.slots)
    ||!data.slots.every(slot=>slot&&typeof slot.start==='string'&&typeof slot.end==='string'
      &&Number.isFinite(Date.parse(slot.start))&&Date.parse(slot.end)>Date.parse(slot.start)
      &&Number.isInteger(slot.remaining)&&slot.remaining>=0))return undefined;
  return data;
}

export function publicSlotErrorMessage(status:number){
  if(status===429)return 'Đang có nhiều yêu cầu kiểm tra lịch. Vui lòng chờ một chút rồi thử lại.';
  if(status===404||status===410||status===409||status===422)
    return 'Chưa có lịch thực hiện phù hợp. Hãy chọn ngày khác hoặc thử lại.';
  return 'Chưa thể tải lịch thực hiện. Vui lòng thử lại.';
}
