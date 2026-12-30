'use client';

import { CatalogMediaImage } from '@/components/commerce/CatalogMediaImage';
import React, { useEffect, useRef, useState } from 'react';

import { ArrowLeft, ArrowRight, Plus, Trash } from '@medusajs/icons';
import { toast } from '@/lib/notifications';

import {ImageLightbox} from '@/components/commerce/ImageLightbox'
import { Button } from '@/components/atoms/Button/Button';
import { clientApi } from '@/lib/covie-api';

export interface UploadedCatalogMedia {
  id: string;
  url: string;
  status?: string;
  localPreview?: boolean;
}

interface MediaUploadInitResponse {
  mediaId: string;
  method?: string;
  uploadUrl: string;
  requiredHeaders?: Record<string, string>;
}

interface MediaCompleteResponse {
  id: string;
  url?: string;
  status?: string;
}

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Seller Catalog Media Uploader (S19) wired to CoVie 3-step presigned media lifecycle:
 *  1. POST /api/v1/media/uploads (purpose=CATALOG_IMAGE)
 *  2. PUT <presigned uploadUrl> with requiredHeaders
 *  3. POST /api/v1/media/{mediaId}/complete (probe & mark READY)
 * Revokes local object URLs cleanly on removal/unmount; zero mock fallback.
 */
export function CatalogMediaUploader({
  items,
  onChange,
  disabled = false,
  onBusy
}: {
  items: UploadedCatalogMedia[];
  onChange: (next: UploadedCatalogMedia[]) => void;
  disabled?: boolean;
  onBusy?: (busy: boolean) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      for (const u of urls) {
        URL.revokeObjectURL(u);
      }
      urls.clear();
    };
  }, []);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || disabled) return;
    setUploadError(null);
    if (items.length + fileList.length > 10) {
      setUploadError('Tối đa 10 ảnh. Bạn có thể thêm ' + (10 - items.length) + ' ảnh nữa.');
      return;
    }
    setUploading(true);
    onBusy?.(true);
    const next = [...items];

    for (const file of Array.from(fileList)) {
      const head=new Uint8Array(await file.slice(0,12).arrayBuffer())
      if ((file.type==='image/png'&&head[0]!==137)||(file.type==='image/jpeg'&&head[0]!==255)) {
       setUploadError(file.name+' không khớp định dạng. Vui lòng xuất lại đúng định dạng JPG hoặc PNG.')
       continue
      }
      if (!ALLOWED_TYPES.has(file.type)) {
        setUploadError(`Định dạng "${file.type || file.name}" không hợp lệ. Chỉ chấp nhận JPG, PNG, WebP.`);
        continue;
      }
      if (file.size <= 0 || file.size > MAX_BYTES) {
        setUploadError(`Ảnh "${file.name}" vượt quá giới hạn 10 MB.`);
        continue;
      }

      const initRes = await clientApi<MediaUploadInitResponse>('/media/uploads', {
        method: 'POST',
        body: {
          purpose: 'CATALOG_IMAGE',
          contentType: file.type,
          fileSize: file.size
        }
      });
      if (!initRes.ok || !initRes.data?.mediaId || !initRes.data.uploadUrl) {
        const msg = initRes.error || `Không thể khởi tạo tải ảnh (HTTP ${initRes.status})`;
        setUploadError(msg);
        toast.error(msg);
        continue;
      }

      const { mediaId, method, uploadUrl, requiredHeaders } = initRes.data;
      try {
        const putRes = await fetch(uploadUrl, {
          method: method || 'PUT',
          headers: requiredHeaders || { 'Content-Type': file.type },
          body: file
        });
        if (!putRes.ok) {
          throw new Error(`Tải tệp lên bộ nhớ lưu trữ thất bại (HTTP ${putRes.status})`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Lỗi tải ảnh lên bộ nhớ lưu trữ.';
        setUploadError(msg);
        toast.error(msg);
        continue;
      }

      const compRes = await clientApi<MediaCompleteResponse>(
        `/media/${encodeURIComponent(mediaId)}/complete`,
        {
          method: 'POST',
          headers: { 'Idempotency-Key': crypto.randomUUID() }
        }
      );
      if (!compRes.ok || !compRes.data) {
        const msg = compRes.error || `Xác thực ảnh tải lên thất bại (HTTP ${compRes.status})`;
        setUploadError(msg);
        toast.error(msg);
        continue;
      }

      const previewUrl = URL.createObjectURL(file);
      objectUrlsRef.current.add(previewUrl);

      next.push({
        id: compRes.data.id || mediaId,
        url: previewUrl,
        status: compRes.data.status || 'READY',
        localPreview: true
      });
      toast.success(`Đã tải và xác thực ảnh "${file.name}".`);
    }

    onChange(next);
    setUploading(false);
    onBusy?.(false);
    if (inputRef.current) inputRef.current.value = '';
  };

  const move = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const [picked] = copy.splice(idx, 1);
    copy.splice(target, 0, picked);
    onChange(copy);
  };

  const remove = (idx: number) => {
    const target = items[idx];
    if (target?.localPreview && objectUrlsRef.current.has(target.url)) {
      URL.revokeObjectURL(target.url);
      objectUrlsRef.current.delete(target.url);
    }
    onChange(items.filter((_, i) => i !== idx));
  };

  return (
    <div
      className="space-y-3"
      data-testid="catalog-media-uploader"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12px] text-[var(--ms-fg-subtle)]">
          Hỗ trợ JPG, PNG, WebP (tối đa 10 MB/ảnh). Tối đa 10 ảnh. Ảnh bìa hiển thị đầu tiên.
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          disabled={disabled || uploading}
          onChange={e => void handleFiles(e.target.files)}
          data-testid="catalog-media-file-input"
          className="hidden"
        />
        <button
          type="button"
          disabled={disabled || uploading}
          onClick={() => inputRef.current?.click()}
          data-testid="catalog-media-upload-btn"
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)] px-3 text-[12px] font-medium text-[var(--ms-fg-base)] hover:bg-[var(--ms-bg-base-hover)] disabled:opacity-50"
        >
          <Plus className="size-3.5" />
          <span>{uploading ? 'Đang tải lên...' : 'Tải ảnh mặt hàng'}</span>
        </button>
      </div>

      {uploadError && (
        <div
          data-testid="catalog-media-error"
          className="rounded-md border border-[var(--ms-tag-red-border)] bg-[var(--ms-tag-red-bg)] px-3 py-2 text-[12px] text-[var(--ms-tag-red-text)]"
        >
          {uploadError}
        </div>
      )}

      {items.length>0&&<details className="text-[13px]">
        <summary className="cursor-pointer font-medium text-[var(--ms-brand)]">Xem thử bộ ảnh ({items.length}/10)</summary>
        <div className="mt-3 max-w-xl"><ImageLightbox key={items.map(i=>i.id).join()} src={items[0].url} images={items.map(i=>i.url)} alt="sản phẩm"/></div>
      </details>}
      {items.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[var(--ms-border-strong)] bg-[var(--ms-bg-subtle)] p-6 text-center text-[12px] text-[var(--ms-fg-muted)]">
          Chọn nhiều ảnh cùng lúc để giới thiệu sản phẩm. Chưa có ảnh thật được lưu.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {items.map((m, idx) => (
            <div
              key={m.id}
              data-testid={`catalog-media-item-${m.id}`}
              className="overflow-hidden rounded-lg border border-[var(--ms-border-base)] bg-[var(--ms-bg-base)]"
            >
              <div className="relative aspect-[4/3] w-full bg-[var(--ms-bg-subtle)]">
                <CatalogMediaImage
                  src={m.url}
                  mediaId={m.id}
                  surface="seller-preview"
                  alt={`Ảnh mặt hàng ${idx + 1}`}
                  className="h-full w-full"
                />
                {idx === 0 && (
                  <span className="absolute left-1.5 top-1.5 rounded bg-[var(--ms-brand)] px-1.5 py-0.5 text-[10px] font-medium text-white">
                    Ảnh bìa
                  </span>
                )}
              </div>
              {idx > 0 && !disabled && !uploading && (
                <Button
                  type="button"
                  variant="text"
                  className="w-full text-xs"
                  onClick={() => onChange([m, ...items.filter((_, i) => idx !== i)])}
                >
                  Đặt làm ảnh bìa
                </Button>
              )}
              {!disabled && !uploading && (
                <div className="flex items-center justify-between border-t border-[var(--ms-border-base)] px-2 py-1.5">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => move(idx, -1)}
                      aria-label="Đưa ảnh lên trước"
                      className="rounded p-1 text-[var(--ms-fg-subtle)] hover:bg-[var(--ms-bg-base-hover)] disabled:opacity-30"
                    >
                      <ArrowLeft className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === items.length - 1}
                      onClick={() => move(idx, 1)}
                      aria-label="Đưa ảnh ra sau"
                      className="rounded p-1 text-[var(--ms-fg-subtle)] hover:bg-[var(--ms-bg-base-hover)] disabled:opacity-30"
                    >
                      <ArrowRight className="size-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => remove(idx)}
                    aria-label="Gỡ ảnh"
                    className="rounded p-1 text-[var(--ms-fg-error)] hover:bg-[var(--ms-tag-red-bg)]"
                  >
                    <Trash className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
