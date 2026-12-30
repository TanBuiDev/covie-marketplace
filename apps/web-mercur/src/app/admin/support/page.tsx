'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  IconCheck,
  IconHelpCircle,
  IconLifebuoy,
  IconMessage,
  IconPlus,
  IconRefresh,
  IconSend,
  IconTrash,
  IconAlertTriangle,
  IconCash,
} from '@tabler/icons-react';
import { toast } from '@/lib/notifications';

import { clientApi, formatVnd } from '@/lib/covie-api';
import { PageHeader } from '@/components/admin-core/page-header';
import { StatCard, type AdminStatItem } from '@/components/admin-core/stat-card';
import {
  AdminErrorBanner,
  AdminStatusBadge,
  formatDateTimeVi,
} from '@/components/admin-core/admin-helpers';
import { Button } from '@/components/admin-core/ui/button';
import { Badge } from '@/components/admin-core/ui/badge';
import { Input } from '@/components/admin-core/ui/input';
import { Label } from '@/components/admin-core/ui/label';
import { Textarea } from '@/components/admin-core/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/admin-core/ui/tabs';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/admin-core/ui/card';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/admin-core/ui/sheet';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/admin-core/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/admin-core/ui/table';

interface SupportCaseSummary {
  id: string;
  caseCode: string;
  orderId: string;
  orderCode: string;
  orderStatus: string;
  paymentMethod: string;
  orderSubtotalVnd: number;
  shippingFeeType?: string | null;
  shippingFeeVnd?: number | null;
  orderKnownTotalVnd: number;
  orderTotalVnd?: number | null;
  buyerUserId: string;
  buyerName: string;
  merchantProfileId: string;
  merchantName: string;
  policyGroup: string;
  policyGroupLabelVi: string;
  policyWindowHours: number;
  policyAnchorType?: string | null;
  policyAnchorAt?: string | null;
  policyDeadlineAt?: string | null;
  windowStatus: string;
  manualReviewRequired: boolean;
  category: string;
  subject: string;
  description: string;
  requestedRemedy: string;
  status: string;
  resolutionType?: string | null;
  resolutionSummary?: string | null;
  resolvedByName?: string | null;
  resolvedAt?: string | null;
  refundAgreedAmountVnd?: number | null;
  refundAgreedByName?: string | null;
  refundAgreedAt?: string | null;
  refundAgreedBasis?: string | null;
  refundConfirmedByName?: string | null;
  refundConfirmedAt?: string | null;
  refundConfirmedBasis?: string | null;
  updatedAt: string;
}

interface SupportCaseDetail {
  supportCase: SupportCaseSummary;
  messages: Array<{
    id: string;
    senderName: string;
    senderRole: string;
    visibility: 'PUBLIC' | 'INTERNAL';
    body: string;
    createdAt: string;
  }>;
  events: Array<{
    id: string;
    eventType: string;
    actorName?: string | null;
    actorRole: string;
    summary: string;
    createdAt: string;
  }>;
}

interface SupportFaq {
  id: string;
  category: string;
  question: string;
  answer: string;
  published: boolean;
  sortOrder: number;
  updatedAt: string;
}

interface CannedReply {
  id: string;
  code: string;
  title: string;
  category: string;
  body: string;
  active: boolean;
  updatedAt: string;
}

const STATUS_LABELS: Record<string, string> = {
  OPEN: 'Mới mở',
  WAITING_SELLER: 'Chờ cửa hàng',
  SELLER_RESPONDED: 'Cửa hàng đã trả lời',
  IN_REVIEW: 'CSKH đang xử lý',
  RESOLVED: 'Đã chốt kết quả',
  CLOSED: 'Đã đóng',
};

/** Live CSKH Support Center wired 100% to Phase 05 Spring Boot APIs (POL-03, K01-K07) */
export default function AdminSupportPage() {
  const [cases, setCases] = useState<SupportCaseSummary[]>([]);
  const [faqs, setFaqs] = useState<SupportFaq[]>([]);
  const [canned, setCanned] = useState<CannedReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQ, setSearchQ] = useState('');

  const [selectedDetail, setSelectedDetail] = useState<SupportCaseDetail | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  // Case actions state
  const [replyBody, setReplyBody] = useState('');
  const [internalNote, setInternalNote] = useState(false);
  const [agreeAmount, setAgreeAmount] = useState('');
  const [agreeBasis, setAgreeBasis] = useState('');
  const [confirmBasis, setConfirmBasis] = useState('');
  const [resolutionType, setResolutionType] = useState('DIRECT_REFUND');
  const [resolutionSummary, setResolutionSummary] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // FAQ form
  const [faqCategory, setFaqCategory] = useState('RETURNS');
  const [faqQuestion, setFaqQuestion] = useState('');
  const [faqAnswer, setFaqAnswer] = useState('');

  // Canned reply form
  const [cannedCode, setCannedCode] = useState('');
  const [cannedTitle, setCannedTitle] = useState('');
  const [cannedCategory, setCannedCategory] = useState('RETURNS');
  const [cannedBody, setCannedBody] = useState('');

  const loadAll = useCallback(async (manual = false) => {
    setError(null);
    const [cRes, fRes, rRes] = await Promise.all([
      clientApi<SupportCaseSummary[]>('/admin/support-cases'),
      clientApi<SupportFaq[]>('/admin/support/faqs'),
      clientApi<CannedReply[]>('/admin/support/canned-replies'),
    ]);
    if (cRes.ok && Array.isArray(cRes.data)) {
      setCases(cRes.data);
    } else {
      setError(cRes.error || 'Không thể tải danh sách hồ sơ CSKH (cần quyền SUPPORT hoặc SYSTEM_ADMIN).');
    }
    if (fRes.ok && Array.isArray(fRes.data)) setFaqs(fRes.data);
    if (rRes.ok && Array.isArray(rRes.data)) setCanned(rRes.data);
    if (manual && cRes.ok) toast.success('Đã làm mới dữ liệu CSKH');
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      clientApi<SupportCaseSummary[]>('/admin/support-cases'),
      clientApi<SupportFaq[]>('/admin/support/faqs'),
      clientApi<CannedReply[]>('/admin/support/canned-replies'),
    ]).then(([cRes, fRes, rRes]) => {
      if (!active) return;
      if (cRes.ok && Array.isArray(cRes.data)) {
        setCases(cRes.data);
        setError(null);
      } else {
        setError(cRes.error || 'Không thể tải danh sách hồ sơ CSKH.');
      }
      if (fRes.ok && Array.isArray(fRes.data)) setFaqs(fRes.data);
      if (rRes.ok && Array.isArray(rRes.data)) setCanned(rRes.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const openCaseDetail = async (caseId: string) => {
    setSheetOpen(true);
    const res = await clientApi<SupportCaseDetail>(`/admin/support-cases/${caseId}`);
    if (res.ok && res.data) {
      setSelectedDetail(res.data);
      setAgreeAmount(
        res.data.supportCase.refundAgreedAmountVnd
          ? String(res.data.supportCase.refundAgreedAmountVnd)
          : String(res.data.supportCase.orderSubtotalVnd)
      );
    } else {
      toast.error(res.error || 'Không thể tải chi tiết hồ sơ.');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDetail || !replyBody.trim()) return;
    setActionBusy(true);
    const res = await clientApi<SupportCaseDetail>(
      `/admin/support-cases/${selectedDetail.supportCase.id}/messages`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { body: replyBody.trim(), internalNote },
      }
    );
    setActionBusy(false);
    if (!res.ok || !res.data) {
      toast.error(res.error || 'Không thể gửi tin nhắn.');
      return;
    }
    setSelectedDetail(res.data);
    setReplyBody('');
    toast.success(internalNote ? 'Đã lưu ghi chú nội bộ CSKH' : 'Đã gửi phản hồi công khai');
    await loadAll();
  };

  const handleRecordRefundAgreed = async () => {
    if (!selectedDetail) return;
    const amount = Number(agreeAmount);
    if (!amount || amount <= 0 || !agreeBasis.trim()) {
      toast.error('Vui lòng nhập số tiền đồng ý hoàn và căn cứ thỏa thuận.');
      return;
    }
    setActionBusy(true);
    const res = await clientApi<SupportCaseDetail>(
      `/admin/support-cases/${selectedDetail.supportCase.id}/refund-agreement`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { amountVnd: amount, basis: agreeBasis.trim() },
      }
    );
    setActionBusy(false);
    if (!res.ok || !res.data) {
      toast.error(res.error || 'Không thể ghi nhận mốc Đã đồng ý hoàn.');
      return;
    }
    setSelectedDetail(res.data);
    setAgreeBasis('');
    toast.success('Đã ghi nhận mốc 1: Đã đồng ý hoàn trực tiếp (đã ghi audit)');
    await loadAll();
  };

  const handleRecordRefundConfirmed = async () => {
    if (!selectedDetail) return;
    if (!confirmBasis.trim()) {
      toast.error('Vui lòng nhập căn cứ xác nhận hoàn tiền trực tiếp.');
      return;
    }
    setActionBusy(true);
    const res = await clientApi<SupportCaseDetail>(
      `/admin/support-cases/${selectedDetail.supportCase.id}/refund-confirmation`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: { basis: confirmBasis.trim() },
      }
    );
    setActionBusy(false);
    if (!res.ok || !res.data) {
      toast.error(res.error || 'Không thể ghi nhận mốc Đã xác nhận hoàn.');
      return;
    }
    setSelectedDetail(res.data);
    setConfirmBasis('');
    toast.success('Đã ghi nhận mốc 2: Đã xác nhận hoàn tiền trực tiếp (đã ghi audit)');
    await loadAll();
  };

  const handleResolveCase = async () => {
    if (!selectedDetail) return;
    if (!resolutionSummary.trim()) {
      toast.error('Vui lòng nhập tóm tắt kết quả xử lý.');
      return;
    }
    setActionBusy(true);
    const res = await clientApi<SupportCaseDetail>(
      `/admin/support-cases/${selectedDetail.supportCase.id}/resolve`,
      {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        body: {
          resolutionType,
          resolutionSummary: resolutionSummary.trim(),
          closeCase: false,
        },
      }
    );
    setActionBusy(false);
    if (!res.ok || !res.data) {
      toast.error(res.error || 'Không thể chốt kết quả hồ sơ.');
      return;
    }
    setSelectedDetail(res.data);
    setResolutionSummary('');
    toast.success('Đã chốt kết quả xử lý khiếu nại và lưu nhật ký kiểm toán');
    await loadAll();
  };

  const handleCreateFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await clientApi<SupportFaq>('/admin/support/faqs', {
      method: 'POST',
      body: {
        category: faqCategory,
        question: faqQuestion.trim(),
        answer: faqAnswer.trim(),
        published: true,
        sortOrder: faqs.length + 1,
      },
    });
    if (!res.ok) {
      toast.error(res.error || 'Không thể tạo FAQ.');
      return;
    }
    toast.success('Đã lưu FAQ mới (hiển thị ngay trên trang /policies/returns)');
    setFaqQuestion('');
    setFaqAnswer('');
    await loadAll();
  };

  const handleDeleteFaq = async (id: string) => {
    const res = await clientApi(`/admin/support/faqs/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      toast.error(res.error || 'Không thể xóa FAQ.');
      return;
    }
    toast.success('Đã xóa FAQ.');
    await loadAll();
  };

  const handleCreateCanned = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await clientApi<CannedReply>('/admin/support/canned-replies', {
      method: 'POST',
      body: {
        code: cannedCode.trim().toUpperCase(),
        title: cannedTitle.trim(),
        category: cannedCategory,
        body: cannedBody.trim(),
        active: true,
      },
    });
    if (!res.ok) {
      toast.error(res.error || 'Không thể tạo mẫu phản hồi.');
      return;
    }
    toast.success('Đã lưu mẫu phản hồi CSKH mới.');
    setCannedCode('');
    setCannedTitle('');
    setCannedBody('');
    await loadAll();
  };

  const handleDeleteCanned = async (id: string) => {
    const res = await clientApi(`/admin/support/canned-replies/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      toast.error(res.error || 'Không thể xóa mẫu phản hồi.');
      return;
    }
    toast.success('Đã xóa mẫu phản hồi.');
    await loadAll();
  };

  const filteredCases = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return cases.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (
        q &&
        !c.caseCode.toLowerCase().includes(q) &&
        !c.orderCode.toLowerCase().includes(q) &&
        !c.subject.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [cases, statusFilter, searchQ]);

  const kpis: AdminStatItem[] = useMemo(() => {
    const activeCount = cases.filter((c) => !['RESOLVED', 'CLOSED'].includes(c.status)).length;
    const manualReview = cases.filter((c) => c.manualReviewRequired).length;
    return [
      {
        label: 'Tổng hồ sơ khiếu nại',
        value: cases.length.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Gắn trực tiếp với đơn hàng thật trên CoVie',
      },
      {
        label: 'Hồ sơ đang xử lý',
        value: activeCount.toLocaleString('vi-VN'),
        badgeText: activeCount > 0 ? 'Cần phản hồi' : 'Ổn định',
        trend: activeCount > 0 ? 'down' : 'up',
        hint: 'Chờ cửa hàng, cửa hàng đã trả lời hoặc CSKH đang xem',
      },
      {
        label: 'Thiếu mốc thời gian (xem thủ công)',
        value: manualReview.toLocaleString('vi-VN'),
        trend: 'neutral',
        hint: 'Không tự từ chối theo ngày tạo đơn (POL-03)',
      },
      {
        label: 'FAQ & Mẫu phản hồi thật',
        value: `${faqs.length} / ${canned.length}`,
        badgeText: 'Live DB',
        trend: 'up',
        hint: 'FAQ hiển thị trực tiếp trên /policies/returns',
      },
    ];
  }, [cases, faqs.length, canned.length]);

  const sc = selectedDetail?.supportCase;

  return (
    <div className="space-y-6" data-testid="admin-support-page">
      <PageHeader
        title="Trung tâm Chăm sóc khách hàng (CSKH)"
        description="Xử lý khiếu nại gắn đơn hàng thật theo chính sách /policies/returns, quản lý FAQ công khai và mẫu phản hồi CSKH."
      >
        <Button variant="outline" size="sm" onClick={() => void loadAll(true)}>
          <IconRefresh className="size-4" /> Làm mới
        </Button>
        <Button variant="outline" size="sm" asChild>
          <Link href="/policies/returns" target="_blank">
            Xem trang chính sách &amp; FAQ
          </Link>
        </Button>
      </PageHeader>

      {error && <AdminErrorBanner message={error} onRetry={() => void loadAll(true)} />}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((stat) => (
          <StatCard key={stat.label} stat={stat} />
        ))}
      </div>

      <Tabs defaultValue="cases">
        <TabsList>
          <TabsTrigger value="cases">
            <IconLifebuoy className="size-4" /> Hồ sơ khiếu nại ({cases.length})
          </TabsTrigger>
          <TabsTrigger value="faqs">
            <IconHelpCircle className="size-4" /> Câu hỏi thường gặp ({faqs.length})
          </TabsTrigger>
          <TabsTrigger value="canned">
            <IconMessage className="size-4" /> Mẫu phản hồi ({canned.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="cases" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Input
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder="Tìm theo mã hồ sơ, mã đơn, tiêu đề..."
              className="max-w-xs"
            />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-52">
                <SelectValue placeholder="Tất cả trạng thái" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                <SelectItem value="WAITING_SELLER">Chờ cửa hàng</SelectItem>
                <SelectItem value="SELLER_RESPONDED">Cửa hàng đã trả lời</SelectItem>
                <SelectItem value="IN_REVIEW">CSKH đang xử lý</SelectItem>
                <SelectItem value="RESOLVED">Đã chốt kết quả</SelectItem>
                <SelectItem value="CLOSED">Đã đóng</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <Card>
            <CardContent className="px-0 pt-2">
              <Table data-testid="admin-support-cases-table">
                <TableHeader>
                  <TableRow>
                    <TableHead className="pl-4">Mã hồ sơ / Đơn</TableHead>
                    <TableHead>Khách &amp; Cửa hàng</TableHead>
                    <TableHead>Nhóm chính sách</TableHead>
                    <TableHead>Trạng thái</TableHead>
                    <TableHead className="pr-4 text-right">Thao tác</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">
                        Đang tải hồ sơ CSKH...
                      </TableCell>
                    </TableRow>
                  ) : filteredCases.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-6 text-center text-sm text-muted-foreground">
                        Chưa có hồ sơ khiếu nại nào phù hợp.
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredCases.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="pl-4">
                          <div className="font-mono text-xs font-semibold text-foreground">
                            {c.caseCode}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            Đơn: {c.orderCode} · {c.subject}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div className="font-medium text-foreground">{c.buyerName}</div>
                          <div className="text-muted-foreground">{c.merchantName}</div>
                        </TableCell>
                        <TableCell className="text-xs">
                          <div>{c.policyGroupLabelVi}</div>
                          {c.manualReviewRequired ? (
                            <Badge variant="outline" className="mt-1 text-[10px] text-amber-700">
                              Thiếu mốc — xem thủ công
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">Trong hạn ({c.policyWindowHours}h)</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <AdminStatusBadge
                            status={c.status}
                            label={STATUS_LABELS[c.status] || c.status}
                          />
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void openCaseDetail(c.id)}
                            data-testid={`admin-open-case-${c.caseCode}`}
                          >
                            Xử lý
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="faqs" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Thêm câu hỏi thường gặp (FAQ)</CardTitle>
              <CardDescription>
                Các mục FAQ xuất bản tại đây được đọc trực tiếp trên trang công khai /policies/returns.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateFaq} className="space-y-3" data-testid="admin-faq-form">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label>Nhóm</Label>
                    <Select value={faqCategory} onValueChange={setFaqCategory}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="RETURNS">Đổi trả &amp; Khiếu nại</SelectItem>
                        <SelectItem value="PAYMENT">Thanh toán trực tiếp</SelectItem>
                        <SelectItem value="DELIVERY">Giao nhận nội khu</SelectItem>
                        <SelectItem value="GENERAL">Chung</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label htmlFor="faq-q">Câu hỏi</Label>
                    <Input
                      id="faq-q"
                      value={faqQuestion}
                      onChange={(e) => setFaqQuestion(e.target.value)}
                      required
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="faq-a">Câu trả lời</Label>
                  <Textarea
                    id="faq-a"
                    rows={2}
                    value={faqAnswer}
                    onChange={(e) => setFaqAnswer(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" size="sm">
                  <IconPlus className="size-4" /> Xuất bản FAQ
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-2" data-testid="admin-faqs-list">
            {faqs.map((f) => (
              <Card key={f.id}>
                <CardContent className="flex items-start justify-between gap-4 p-4">
                  <div className="space-y-1 text-sm">
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{f.category}</Badge>
                      <span className="font-semibold text-foreground">{f.question}</span>
                    </div>
                    <p className="text-muted-foreground">{f.answer}</p>
                  </div>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => void handleDeleteFaq(f.id)}
                    aria-label="Xóa FAQ"
                  >
                    <IconTrash className="size-4 text-destructive" />
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="canned" className="mt-4 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Thêm mẫu phản hồi nhanh CSKH</CardTitle>
              <CardDescription>
                Dùng để chèn nhanh khi nhân viên CSKH trả lời hồ sơ khiếu nại.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateCanned} className="space-y-3" data-testid="admin-canned-form">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label htmlFor="canned-code">Mã mẫu</Label>
                    <Input
                      id="canned-code"
                      value={cannedCode}
                      onChange={(e) => setCannedCode(e.target.value)}
                      placeholder="FOLLOW_UP_01"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="canned-title">Tiêu đề</Label>
                    <Input
                      id="canned-title"
                      value={cannedTitle}
                      onChange={(e) => setCannedTitle(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Nhóm</Label>
                    <Select value={cannedCategory} onValueChange={setCannedCategory}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="RETURNS">Khiếu nại</SelectItem>
                        <SelectItem value="PAYMENT">Hoàn trực tiếp</SelectItem>
                        <SelectItem value="DELIVERY">Giao nhận</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="canned-body">Nội dung mẫu</Label>
                  <Textarea
                    id="canned-body"
                    rows={2}
                    value={cannedBody}
                    onChange={(e) => setCannedBody(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" size="sm">
                  <IconPlus className="size-4" /> Lưu mẫu phản hồi
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-2" data-testid="admin-canned-list">
            {canned.map((r) => (
              <Card key={r.id}>
                <CardContent className="flex items-start justify-between gap-3 p-4">
                  <div className="space-y-1 text-sm">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="font-mono text-xs">
                        {r.code}
                      </Badge>
                      <span className="font-semibold text-foreground">{r.title}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{r.body}</p>
                  </div>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => void handleDeleteCanned(r.id)}
                    aria-label="Xóa mẫu phản hồi"
                  >
                    <IconTrash className="size-4 text-destructive" />
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      {/* Case Detail & Resolution Sheet */}
      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl">
          {sc ? (
            <div className="space-y-5 pb-8" data-testid="admin-support-case-sheet">
              <SheetHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <SheetTitle className="font-mono text-base">{sc.caseCode}</SheetTitle>
                  <AdminStatusBadge
                    status={sc.status}
                    label={STATUS_LABELS[sc.status] || sc.status}
                  />
                </div>
                <SheetDescription>
                  Đơn {sc.orderCode} · Khách: {sc.buyerName} · Cửa hàng: {sc.merchantName}
                </SheetDescription>
              </SheetHeader>

              <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs space-y-1">
                <p className="font-semibold text-foreground">
                  Chính sách: {sc.policyGroupLabelVi} ({sc.policyWindowHours} giờ)
                </p>
                <p className="text-muted-foreground">
                  Tiền hàng: {formatVnd(sc.orderSubtotalVnd)} ·{' '}
                  {sc.shippingFeeType === 'NEGOTIATED'
                    ? 'Phí giao hàng đang thỏa thuận'
                    : `Phí giao: ${formatVnd(sc.shippingFeeVnd ?? 0)}`}
                </p>
                {sc.manualReviewRequired && (
                  <p className="flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                    <IconAlertTriangle className="size-3.5" />
                    Thiếu mốc nhận hàng/thực hiện dịch vụ — cần CSKH kiểm tra thủ công (POL-03).
                  </p>
                )}
              </div>

              {/* Conversation */}
              <div className="space-y-2">
                <p className="text-sm font-semibold">Trao đổi &amp; Ghi chú nội bộ</p>
                <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                  {selectedDetail.messages.map((m) => (
                    <div
                      key={m.id}
                      className={`rounded-lg border p-2.5 text-xs ${
                        m.visibility === 'INTERNAL'
                          ? 'border-amber-500/40 bg-amber-500/10'
                          : 'border-border bg-card'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          {m.senderName} ({m.senderRole})
                          {m.visibility === 'INTERNAL' && ' · Nội bộ CSKH'}
                        </span>
                        <span>{formatDateTimeVi(m.createdAt)}</span>
                      </div>
                      <p className="mt-1 text-foreground">{m.body}</p>
                    </div>
                  ))}
                </div>

                {/* 1-click Canned Reply picker */}
                {canned.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {canned.slice(0, 4).map((r) => (
                      <Button
                        key={r.id}
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => setReplyBody(r.body)}
                      >
                        Chèn: {r.title}
                      </Button>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSendMessage} className="space-y-2" data-testid="cskh-message-form">
                  <Textarea
                    rows={2}
                    value={replyBody}
                    onChange={(e) => setReplyBody(e.target.value)}
                    placeholder="Nhập phản hồi công khai hoặc ghi chú nội bộ..."
                    data-testid="cskh-message-body"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={internalNote}
                        onChange={(e) => setInternalNote(e.target.checked)}
                        data-testid="cskh-internal-note-checkbox"
                      />
                      Chỉ hiển thị nội bộ CSKH (ẩn với Buyer/Seller)
                    </label>
                    <Button
                      type="submit"
                      size="sm"
                      disabled={actionBusy || !replyBody.trim()}
                      data-testid="cskh-send-message-btn"
                    >
                      <IconSend className="size-3.5" /> Gửi
                    </Button>
                  </div>
                </form>
              </div>

              {/* POL-03 Separate Refund Agreement vs Refund Confirmation */}
              <div className="space-y-3 rounded-lg border border-border p-3.5">
                <div className="flex items-center gap-2">
                  <IconCash className="size-4 text-primary" />
                  <p className="text-sm font-semibold">
                    Theo dõi hoàn tiền trực tiếp (POL-03 · Không tạo lệnh chuyển tiền)
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-2 rounded-md border border-border p-2.5 text-xs">
                    <p className="font-semibold">Mốc 1: Đã đồng ý hoàn</p>
                    {sc.refundAgreedAt ? (
                      <div className="space-y-0.5 text-muted-foreground">
                        <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {formatVnd(sc.refundAgreedAmountVnd ?? 0)}
                        </p>
                        <p>Người ghi nhận: {sc.refundAgreedByName}</p>
                        <p>Lúc: {formatDateTimeVi(sc.refundAgreedAt)}</p>
                        <p>Căn cứ: {sc.refundAgreedBasis}</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <Input
                          type="number"
                          value={agreeAmount}
                          onChange={(e) => setAgreeAmount(e.target.value)}
                          placeholder="Số tiền hoàn (VND)"
                          data-testid="cskh-refund-agree-amount"
                        />
                        <Input
                          value={agreeBasis}
                          onChange={(e) => setAgreeBasis(e.target.value)}
                          placeholder="Căn cứ thỏa thuận hai bên..."
                          data-testid="cskh-refund-agree-basis"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={actionBusy}
                          onClick={() => void handleRecordRefundAgreed()}
                          data-testid="cskh-refund-agree-btn"
                        >
                          Ghi nhận đã đồng ý hoàn
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 rounded-md border border-border p-2.5 text-xs">
                    <p className="font-semibold">Mốc 2: Đã xác nhận hoàn</p>
                    {sc.refundConfirmedAt ? (
                      <div className="space-y-0.5 text-muted-foreground">
                        <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                          Đã xác nhận hoàn trực tiếp
                        </p>
                        <p>Người xác nhận: {sc.refundConfirmedByName}</p>
                        <p>Lúc: {formatDateTimeVi(sc.refundConfirmedAt)}</p>
                        <p>Căn cứ: {sc.refundConfirmedBasis}</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <Input
                          value={confirmBasis}
                          onChange={(e) => setConfirmBasis(e.target.value)}
                          placeholder="Mã biên lai / xác nhận của khách..."
                          disabled={!sc.refundAgreedAt}
                          data-testid="cskh-refund-confirm-basis"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={actionBusy || !sc.refundAgreedAt}
                          onClick={() => void handleRecordRefundConfirmed()}
                          data-testid="cskh-refund-confirm-btn"
                        >
                          Ghi nhận đã xác nhận hoàn
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Final Resolution */}
              <div className="space-y-2 rounded-lg border border-border p-3.5">
                <p className="text-sm font-semibold">Chốt kết quả xử lý hồ sơ</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Select value={resolutionType} onValueChange={setResolutionType}>
                    <SelectTrigger data-testid="cskh-resolution-select">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="DIRECT_REFUND">Hoàn tiền trực tiếp bởi cửa hàng</SelectItem>
                      <SelectItem value="EXCHANGE">Đổi hàng trực tiếp</SelectItem>
                      <SelectItem value="REDO_SERVICE">Làm lại dịch vụ</SelectItem>
                      <SelectItem value="REJECTED">Từ chối khiếu nại</SelectItem>
                      <SelectItem value="CLOSED_NO_ACTION">Đóng hồ sơ không phát sinh</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button
                    type="button"
                    size="sm"
                    disabled={actionBusy || !resolutionSummary.trim()}
                    onClick={() => void handleResolveCase()}
                    data-testid="cskh-resolve-case-btn"
                  >
                    <IconCheck className="size-4" /> Chốt kết quả
                  </Button>
                </div>
                <Textarea
                  rows={2}
                  value={resolutionSummary}
                  onChange={(e) => setResolutionSummary(e.target.value)}
                  placeholder="Tóm tắt kết quả xử lý hiển thị chung cho Người mua và Cửa hàng..."
                  data-testid="cskh-resolution-summary"
                />
              </div>
            </div>
          ) : (
            <p className="py-10 text-center text-sm text-muted-foreground">Đang tải hồ sơ...</p>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
