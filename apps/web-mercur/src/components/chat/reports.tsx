'use client';

import { useEffect, useState } from 'react';
import { toast } from '@/lib/notifications';
import { clientApi } from '@/lib/covie-api';
import { Button } from '@/components/admin-core/ui/button';
import { History } from './messages';
import type { Message } from './messages';

type Report = {
  id: string;
  room: string;
  subject: string;
  reporter: string;
  reason: string;
  decision?: string;
  rationale?: string;
  createdAt: string;
};

function Evidence({ report, refresh }: { report: Report; refresh: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    clientApi<Message[]>(`/chat/rooms/${report.room}/messages?reportId=${report.id}`, {
      signal: controller.signal,
    }).then(res => {
      if (controller.signal.aborted) return;
      if (res.ok && res.data) setMessages(res.data);
      else toast.error('Không thể tải bằng chứng.');
    });
    return () => controller.abort();
  }, [report]);

  async function decide(decision: 'FREEZE' | 'DISMISS') {
    setBusy(true);
    const result = await clientApi('/chat/reports/' + report.id, {
      method: 'PUT', body: { decision, rationale: reason },
    });
    setBusy(false);
    if (!result.ok) toast.error(result.error || 'Không thể xử lý báo cáo.');
    else toast.success('Đã lưu quyết định kiểm duyệt.');
    refresh();
  }
  return (
    <div className="space-y-3 py-3">
      <p className="whitespace-pre-wrap break-words">{report.reporter} · {report.reason}</p>
      <div className="flex h-80 flex-col">
        <History messages={messages} id={report.room} report={report.id} />
      </div>
      {report.decision ? <p>{report.rationale}</p> : <>
        <textarea aria-label="Căn cứ xử lý" className="w-full rounded-lg border bg-background p-3" placeholder="Căn cứ xử lý"
          maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || !reason.trim() || !messages.length} onClick={() => decide('DISMISS')}>Bác báo cáo</Button>
          <Button variant="destructive" disabled={busy || !reason.trim() || !messages.length} onClick={() => decide('FREEZE')}>Khóa hội thoại</Button>
        </div>
      </>}
    </div>
  );
}

export function ChatReports() {
  const [reports, setReports] = useState<Report[]>([]);
  const [selected, setSelected] = useState('');
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    clientApi<Report[]>('/chat/reports', { signal: controller.signal }).then(res => {
      if (controller.signal.aborted) return;
      setError(res.ok ? '' : 'Không tải được báo cáo hội thoại.');
      setReports(res.ok && res.data ? res.data : []);
    });
    return () => controller.abort();
  }, [revision]);
  return (
    <details className="rounded-xl border bg-card p-4 text-sm" onToggle={e => {
      if (e.currentTarget.open) setRevision(n => n + 1);
    }}>
      <summary className="cursor-pointer font-semibold">Báo cáo hội thoại · {reports.filter(r => !r.decision).length} chờ xử lý</summary>
      {!reports.length && <p className="pt-3">{error || 'Chưa có báo cáo.'}</p>}
      {reports.map(report => (
        <div key={report.id} className="mt-3 border-t pt-3">
          <button className="flex w-full flex-wrap justify-between gap-2 text-left" onClick={() => setSelected(selected === report.id ? '' : report.id)}>
            <strong>{report.subject} · {new Date(report.createdAt).toLocaleString('vi-VN')}</strong>
            {report.decision === 'FREEZE' ? 'Đã khóa' : report.decision ? 'Đã bác' : 'Xem và xử lý'}
          </button>
          {selected === report.id && <Evidence report={report} refresh={() => setRevision(v => v + 1)} />}
        </div>
      ))}
    </details>
  );
}
