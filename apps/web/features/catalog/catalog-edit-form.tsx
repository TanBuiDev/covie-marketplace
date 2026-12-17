"use client";

import type { components } from "@covie/api-client";
import Image from "next/image";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArrowLeft,
  ArrowsClockwise,
  ChatCircle,
  CheckCircle,
  CloudArrowUp,
  FloppyDisk,
  Images,
  Package,
  Pause,
  PlusCircle,
  Storefront,
  Tag,
  Trash,
  UploadSimple,
  Wrench,
  X,
} from "@phosphor-icons/react";
import { CovieApiError } from "@/lib/api/api-error";
import { Button } from "@/components/ui/button";
import { AlertDialog } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { SelectDropdown } from "@/components/ui/select-dropdown";
import { uploadImage } from "@/features/media/direct-image-upload";
import {
  createCatalogVariant,
  deleteCatalogVariant,
  getCategoryDetail,
  runCatalogLifecycleAction,
  updateCatalogItem,
  updateCatalogLocationOffer,
  updateCatalogVariant,
  type CatalogLifecycleAction,
} from "./catalog-api";
import { SellerBarcodeLookup } from "./seller-barcode-lookup";
import { SocialCaptionField } from "./social-caption-field";
import { CatalogSocialPreview } from "./catalog-social-preview";
import { SellerSocialComments } from "./seller-social-comments";
import { confirmSocialDraftDiscard } from "./use-social-draft-navigation";
import { CatalogMediaEditor, useCatalogGallery } from "./catalog-media-editor";
import { SocialVideo } from "@/features/marketplace-view/social-video";
import { isBillingSubscriptionRequiredError, SellerBillingGuardModal } from "@/features/seller/seller-billing-guard-modal";
import { CategoryMigrationModal } from "./category-migration-modal";

type Detail = components["schemas"]["CatalogItemManagementDetailResponse"];
type Category = components["schemas"]["CategorySummary"];
type CategoryDetail = components["schemas"]["CategoryDetail"];
type AttributeDefinition = components["schemas"]["AttributeDefinition"];
type AttributeRequest = components["schemas"]["AttributeValueRequest"];
type ItemAction = NonNullable<Detail["allowedActions"]>[number];
type CatalogTab = "general" | "media" | "pricing" | "variants";

const lifecycleLabels: Record<CatalogLifecycleAction, string> = {
  PUBLISH: "Đăng bán",
  PAUSE: "Tạm dừng",
  ACTIVATE: "Hiển thị lại",
  ARCHIVE: "Lưu trữ",
};

function listingLabel(value?: Detail["listingStatus"]) {
  switch (value) {
    case "DRAFT": return "Bản nháp";
    case "ACTIVE": return "Đang hiển thị";
    case "PAUSED": return "Tạm dừng";
    case "DELETED": return "Đã lưu trữ";
    default: return "Chưa rõ";
  }
}

function moderationLabel(value?: Detail["moderationStatus"]) {
  switch (value) {
    case "NOT_REQUIRED": return "Không cần kiểm duyệt";
    case "PENDING": return "Đang chờ kiểm duyệt";
    case "APPROVED": return "Đã duyệt";
    case "REJECTED": return "Bị từ chối";
    case "HIDDEN": return "Đã ẩn";
    default: return "Chưa rõ";
  }
}

function attributeValue(attribute: NonNullable<Detail["attributes"]>[number]) {
  if (attribute.valueText != null) return attribute.valueText;
  if (attribute.valueNumber != null) return String(attribute.valueNumber);
  if (attribute.valueBoolean != null) return attribute.valueBoolean ? "Có" : "Không";
  return attribute.optionId ?? "Chưa có giá trị";
}

function attributeFieldName(attributeKey: string) {
  return `attribute:${attributeKey}`;
}

function currentAttributeRequests(attributes: Detail["attributes"]): AttributeRequest[] {
  const values: AttributeRequest[] = [];
  for (const attribute of attributes ?? []) {
    if (!attribute.attributeKey) continue;
    if (attribute.valueText != null) values.push({ attributeKey: attribute.attributeKey, valueText: attribute.valueText });
    else if (attribute.valueNumber != null) values.push({ attributeKey: attribute.attributeKey, valueNumber: attribute.valueNumber });
    else if (attribute.valueBoolean != null) values.push({ attributeKey: attribute.attributeKey, valueBoolean: attribute.valueBoolean });
    else if (attribute.optionId != null) values.push({ attributeKey: attribute.attributeKey, optionId: attribute.optionId });
  }
  return values;
}

function submittedAttributeRequests(form: FormData, definitions: AttributeDefinition[]): AttributeRequest[] {
  const values: AttributeRequest[] = [];
  for (const definition of definitions) {
    const attributeKey = definition.attributeKey?.trim();
    if (!attributeKey || !definition.dataType) continue;
    const name = attributeFieldName(attributeKey);
    if (definition.dataType === "MULTI_SELECT") {
      const selected = form.getAll(name).map(String).filter(Boolean);
      for (const optionId of selected) values.push({ attributeKey, optionId });
      continue;
    }
    const raw = String(form.get(name) ?? "").trim();
    if (!raw) continue;
    switch (definition.dataType) {
      case "TEXT": values.push({ attributeKey, valueText: raw }); break;
      case "NUMBER": {
        const number = Number(raw);
        if (!Number.isFinite(number)) throw new Error(`${definition.name ?? attributeKey} phải là số hợp lệ.`);
        values.push({ attributeKey, valueNumber: number });
        break;
      }
      case "BOOLEAN": values.push({ attributeKey, valueBoolean: raw === "true" }); break;
      case "SINGLE_SELECT": values.push({ attributeKey, optionId: raw }); break;
    }
  }
  return values;
}

function requireCompleteChangedAttributes(definitions: AttributeDefinition[], values: AttributeRequest[]) {
  for (const definition of definitions) {
    if (!definition.required || !definition.attributeKey) continue;
    if (!values.some((value) => value.attributeKey === definition.attributeKey)) {
      throw new Error(`Vui lòng hoàn thiện ${definition.name ?? definition.attributeKey} trước khi lưu thuộc tính.`);
    }
  }
}

function sameAttributeRequests(left: AttributeRequest[], right: AttributeRequest[]) {
  const signature = (value: AttributeRequest) => JSON.stringify([
    value.attributeKey, value.valueText ?? null, value.valueNumber ?? null,
    value.valueBoolean ?? null, value.optionId ?? null,
  ]);
  return left.map(signature).sort().join("\u0000") === right.map(signature).sort().join("\u0000");
}

export function CatalogEditForm({ merchantId, item, etag, categories, socialAuthoringEnabled = false }: {
  merchantId: string;
  item: Detail;
  etag: string | null;
  categories: Category[];
  socialAuthoringEnabled?: boolean;
}) {
  const router = useRouter();
  const hydrated = useSyncExternalStore(() => () => undefined, () => true, () => false);
  const mediaAuthoringEnabled = socialAuthoringEnabled || process.env.NEXT_PUBLIC_COVIE_SOCIAL_V2_VIDEO_ENABLED === "true";
  const socialHydrating = mediaAuthoringEnabled && !hydrated;
  const gallery = useCatalogGallery(item.media ?? []);
  const [pending, setPending] = useState(false);
  const [stale, setStale] = useState(false);
  const [message, setMessage] = useState<string>();
  const [showBillingGuard, setShowBillingGuard] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const previewUrls = useMemo(
    () =>
      files.map((file) => {
        const raw = URL.createObjectURL(file);
        try {
          const parsed = new URL(raw);
          return parsed.protocol === "blob:" ? parsed.href : "";
        } catch {
          return "";
        }
      }),
    [files],
  );
  useEffect(() => {
    return () => {
      previewUrls.forEach((url) => {
        if (url) URL.revokeObjectURL(url);
      });
    };
  }, [previewUrls]);

  const [currentCategoryId, setCurrentCategoryId] = useState<string>(item.categoryId ?? "");
  const [isMigrationModalOpen, setIsMigrationModalOpen] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "dirty" | "saving" | "saved" | "error">("idle");
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: "error" | "warning" | "info" | "success";
    onConfirm: () => void;
  }>({
    open: false,
    title: "",
    description: "",
    onConfirm: () => {},
  });

  const currentEtagRef = useRef<string | null>(etag);
  const isSavingRef = useRef(false);
  const hasPendingSaveRef = useRef(false);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);

  useEffect(() => {
    currentEtagRef.current = etag;
  }, [etag]);

  const [categoryDetail, setCategoryDetail] = useState<CategoryDetail>();
  const [categoryStatus, setCategoryStatus] = useState<"loading" | "ready" | "error">("loading");
  const [categoryAttempt, setCategoryAttempt] = useState(0);
  const itemId = item.id ?? "";
  const itemActions = new Set(item.allowedActions ?? []);
  const canEditItem = itemActions.has("UPDATE");
  const [name, setName] = useState(item.name ?? "");
  const [previewCaption, setPreviewCaption] = useState(item.socialCaption ?? "");
  const [activeTab, setActiveTab] = useState<CatalogTab>("general");
  const [prevItemName, setPrevItemName] = useState(item.name);

  if (item.name !== prevItemName) {
    setPrevItemName(item.name);
    setName(item.name ?? "");
  }

  useEffect(() => {
    if (!canEditItem || !currentCategoryId) return;
    let active = true;
    void getCategoryDetail(currentCategoryId).then((detail) => {
      if (active) { setCategoryDetail(detail); setCategoryStatus("ready"); }
    }).catch(() => {
      if (active) { setCategoryDetail(undefined); setCategoryStatus("error"); }
    });
    return () => { active = false; };
  }, [canEditItem, currentCategoryId, categoryAttempt]);

  async function mutate(action: () => Promise<unknown>, savesSocialDraft = false) {
    if (pending || stale) return;
    if (mediaAuthoringEnabled && !savesSocialDraft && !confirmSocialDraftDiscard()) return;
    setPending(true);
    setMessage(undefined);
    try {
      await action();
      router.refresh();
    } catch (error) {
      if (error instanceof CovieApiError && error.code === "RESOURCE_VERSION_CONFLICT") {
        setStale(true);
        setMessage("Dữ liệu đã thay đổi ở nơi khác. Tải dữ liệu mới trước khi tiếp tục.");
      } else if (isBillingSubscriptionRequiredError(error)) {
        setShowBillingGuard(true);
        setMessage("Cửa hàng chưa có gói mở bán hoặc gói đã hết hạn. Vui lòng kích hoạt gói để tiếp tục.");
      } else {
        setMessage(error instanceof Error ? error.message : "Không thể lưu thay đổi. Vui lòng thử lại.");
      }
    } finally {
      setPending(false);
    }
  }

  const executeAutoSave = useCallback(async () => {
    if (!formRef.current || !canEditItem || pending || stale) return;
    const activeEtag = currentEtagRef.current ?? etag;
    if (!activeEtag) return;

    if (isSavingRef.current) {
      hasPendingSaveRef.current = true;
      return;
    }

    isSavingRef.current = true;
    setSaveStatus("saving");

    try {
      const form = new FormData(formRef.current);
      const patch: components["schemas"]["UpdateCatalogItemRequest"] = {};
      const formName = String(form.get("name") ?? "").trim();
      if (formName && formName !== item.name) patch.name = formName;
      const description = String(form.get("description") ?? "").trim();
      if (description !== (item.description ?? "")) patch.description = description;

      if (currentCategoryId && currentCategoryId !== item.categoryId) {
        patch.primaryCategoryId = currentCategoryId;
      }

      if (socialAuthoringEnabled) {
        const caption = String(form.get("socialCaption") ?? "");
        if (caption.length <= 3000 && caption.trim() !== (item.socialCaption ?? "")) {
          patch.socialCaption = caption.trim() || null;
        }
      }

      const tags = String(form.get("tags") ?? "").split(",").map((v) => v.trim()).filter(Boolean);
      if (tags.join("\u0000") !== (item.tags ?? []).join("\u0000")) patch.tags = tags;

      if (categoryDetail && categoryDetail.id === currentCategoryId) {
        const submitted = submittedAttributeRequests(form, categoryDetail.attributes ?? []);
        if (currentCategoryId !== item.categoryId || !sameAttributeRequests(submitted, currentAttributeRequests(item.attributes))) {
          try {
            requireCompleteChangedAttributes(categoryDetail.attributes ?? [], submitted);
            patch.attributes = submitted;
          } catch {
            // Required attributes not completed yet; skip attributes until valid
          }
        }
      }

      if (Object.keys(patch).length > 0) {
        const updatedEtag = await updateCatalogItem(merchantId, itemId, activeEtag, patch);
        if (updatedEtag) {
          currentEtagRef.current = updatedEtag;
        }
        setSaveStatus("saved");
        setLastSavedTime(new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
      } else {
        setSaveStatus("idle");
      }
    } catch (error) {
      if (error instanceof CovieApiError && error.code === "RESOURCE_VERSION_CONFLICT") {
        setStale(true);
        setSaveStatus("error");
      } else if (isBillingSubscriptionRequiredError(error)) {
        setShowBillingGuard(true);
        setSaveStatus("error");
      } else {
        setSaveStatus("error");
      }
    } finally {
      isSavingRef.current = false;
      if (hasPendingSaveRef.current) {
        hasPendingSaveRef.current = false;
        void executeAutoSave();
      }
    }
  }, [merchantId, itemId, canEditItem, pending, stale, etag, item, currentCategoryId, socialAuthoringEnabled, categoryDetail]);

  const scheduleAutoSave = useCallback(() => {
    if (!canEditItem || pending || stale) return;
    setSaveStatus("dirty");
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = setTimeout(() => {
      void executeAutoSave();
    }, 1500);
  }, [canEditItem, pending, stale, executeAutoSave]);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (autoSaveTimerRef.current) {
          clearTimeout(autoSaveTimerRef.current);
        }
        void executeAutoSave();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [executeAutoSave]);

  function submitItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    const activeEtag = currentEtagRef.current ?? etag;
    if (!activeEtag) return setMessage("Thiếu phiên bản dữ liệu. Hãy tải dữ liệu mới.");
    const form = new FormData(event.currentTarget);
    void mutate(async () => {
      const patch: components["schemas"]["UpdateCatalogItemRequest"] = {};
      const formName = String(form.get("name") ?? "").trim();
      if (formName !== item.name) patch.name = formName;
      const description = String(form.get("description") ?? "").trim();
      if (description !== (item.description ?? "")) patch.description = description;
      if (currentCategoryId && currentCategoryId !== item.categoryId) {
        patch.primaryCategoryId = currentCategoryId;
      }
      if (socialAuthoringEnabled) {
        const caption = String(form.get("socialCaption") ?? "");
        if (caption.length > 3000) throw new Error("Caption không được vượt quá 3.000 UTF-16 units.");
        if (caption.trim() !== (item.socialCaption ?? "")) patch.socialCaption = caption.trim() || null;
      }
      const tags = String(form.get("tags") ?? "").split(",").map((value) => value.trim()).filter(Boolean);
      if (tags.join("\u0000") !== (item.tags ?? []).join("\u0000")) patch.tags = tags;
      if (categoryDetail && categoryDetail.id === currentCategoryId) {
        const submitted = submittedAttributeRequests(form, categoryDetail.attributes ?? []);
        if (currentCategoryId !== item.categoryId || !sameAttributeRequests(submitted, currentAttributeRequests(item.attributes))) {
          requireCompleteChangedAttributes(categoryDetail.attributes ?? [], submitted);
          patch.attributes = submitted;
        }
      }
      if (mediaAuthoringEnabled && gallery.changed) patch.mediaIds = await gallery.resolveMediaIds();
      if (!mediaAuthoringEnabled && files.length) {
        const mediaIds = (item.media ?? []).map((media) => media.id).filter((id): id is string => Boolean(id));
        for (const file of files) {
          const uploaded = await uploadImage(file, "CATALOG_IMAGE");
          if (!uploaded.mediaId) throw new Error("Ảnh tải lên không có mã hợp lệ.");
          mediaIds.push(uploaded.mediaId);
        }
        patch.mediaIds = mediaIds;
      }
      if (!Object.keys(patch).length) return;
      const updatedEtag = await updateCatalogItem(merchantId, itemId, activeEtag, patch);
      if (updatedEtag) {
        currentEtagRef.current = updatedEtag;
      }
      setSaveStatus("saved");
      setLastSavedTime(new Date().toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    }, true);
  }

  function lifecycle(action: CatalogLifecycleAction) {
    const activeEtag = currentEtagRef.current ?? etag;
    if (!activeEtag) return setMessage("Thiếu phiên bản dữ liệu. Hãy tải dữ liệu mới.");
    if (action === "ARCHIVE") {
      setConfirmDialog({
        open: true,
        title: "Xác nhận lưu trữ nội dung",
        description: "Bạn có chắc chắn muốn lưu trữ nội dung này? Bài đăng sẽ bị ẩn khỏi gian hàng.",
        confirmLabel: "Lưu trữ",
        cancelLabel: "Hủy bỏ",
        variant: "warning",
        onConfirm: () => {
          setConfirmDialog((prev) => ({ ...prev, open: false }));
          void mutate(() => runCatalogLifecycleAction(merchantId, itemId, action, activeEtag));
        },
      });
      return;
    }
    void mutate(() => runCatalogLifecycleAction(merchantId, itemId, action, activeEtag));
  }

  const currentCategoryName = categories.find((c) => c.id === currentCategoryId)?.name ?? (categoryDetail?.id === currentCategoryId ? categoryDetail.name : undefined) ?? currentCategoryId ?? "Chưa rõ";

  return (
    <section className="seller-catalog-editor" aria-busy={pending}>
      {/* COMPACT INTEGRATED HEADER (Eliminates Red Zones 3, 4, 5, 6) */}
      <header className="seller-catalog-header">
        <div className="seller-catalog-header__main">
          <Link
            className="seller-catalog-header__back-btn"
            href={`/seller/${encodeURIComponent(merchantId)}/catalog`}
            title="Quay lại danh mục"
            aria-label="Quay lại danh mục"
          >
            <ArrowLeft size={16} weight="bold" aria-hidden="true" />
            <span>Quay lại</span>
          </Link>

          <div className="seller-catalog-header__divider" aria-hidden="true" />

          <div className="seller-catalog-header__title-group">
            <h1 className="seller-catalog-header__title">{item.name ?? "Nội dung catalog"}</h1>
            <div className="seller-catalog-header__states">
              <span className={`status-chip ${item.listingStatus === "ACTIVE" ? "status-chip--success" : item.listingStatus === "PAUSED" ? "status-chip--warning" : "status-chip--neutral"}`}>
                {listingLabel(item.listingStatus)}
              </span>
              <span className={`status-chip ${item.moderationStatus === "APPROVED" ? "status-chip--success" : item.moderationStatus === "REJECTED" ? "status-chip--danger" : "status-chip--neutral"}`}>
                {moderationLabel(item.moderationStatus)}
              </span>
              {canEditItem && (
                <span
                  className="seller-autosave-indicator"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "12px",
                    padding: "3px 10px",
                    borderRadius: "9999px",
                    backgroundColor:
                      saveStatus === "saving" ? "#e0f2fe"
                      : saveStatus === "dirty" ? "#fef3c7"
                      : saveStatus === "saved" ? "#f0fdf4"
                      : saveStatus === "error" ? "#fee2e2"
                      : "#f1f5f9",
                    color:
                      saveStatus === "saving" ? "#0369a1"
                      : saveStatus === "dirty" ? "#b45309"
                      : saveStatus === "saved" ? "#15803d"
                      : saveStatus === "error" ? "#b91c1c"
                      : "#64748b",
                    fontWeight: 600,
                  }}
                  aria-live="polite"
                >
                  {saveStatus === "saving" && (
                    <>
                      <ArrowsClockwise size={13} className="spin" />
                      <span>Đang lưu...</span>
                    </>
                  )}
                  {saveStatus === "dirty" && (
                    <>
                      <span style={{ width: "7px", height: "7px", borderRadius: "50%", backgroundColor: "#f59e0b" }} />
                      <span>Đang chỉnh sửa...</span>
                    </>
                  )}
                  {saveStatus === "saved" && (
                    <>
                      <CheckCircle size={14} weight="bold" />
                      <span>Đã lưu {lastSavedTime ? `lúc ${lastSavedTime}` : ""}</span>
                    </>
                  )}
                  {saveStatus === "error" && (
                    <span>Lỗi tự lưu</span>
                  )}
                  {saveStatus === "idle" && (
                    <span>Tự động lưu bật</span>
                  )}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="seller-catalog-header__meta">
          <span className="seller-catalog-meta-pill">
            <span className="seller-catalog-meta-pill__label">Phân loại:</span>
            <strong>{item.type === "PRODUCT" ? "Sản phẩm" : "Dịch vụ"}</strong>
          </span>
          <span className="seller-catalog-meta-pill">
            <span className="seller-catalog-meta-pill__label">Danh mục:</span>
            <strong>{currentCategoryName}</strong>
          </span>
        </div>
      </header>

      {socialAuthoringEnabled && item.moderationReasonCode ? <p className="warning-banner" role="note" aria-label="Lý do kiểm duyệt">
        <strong>Lý do kiểm duyệt:</strong> {item.moderationReasonCode}
      </p> : null}

      {message ? (
        <p className="warning-banner" role="alert">
          {message}
        </p>
      ) : null}

      {stale ? (
        <div className="seller-catalog-editor__stale-bar">
          <Button
            type="button"
            variant="secondary"
            size="md"
            iconLeft={<ArrowsClockwise size={16} weight="bold" />}
            onClick={() => {
              if (!mediaAuthoringEnabled || confirmSocialDraftDiscard()) router.refresh();
            }}
          >
            Tải dữ liệu mới
          </Button>
        </div>
      ) : null}

      {/* TABS NAVIGATION */}
      <nav className="seller-catalog-tabs" role="tablist" aria-label="Các phần cấu hình mặt hàng">
        <button
          type="button"
          role="tab"
          id="catalog-tab-general"
          aria-selected={activeTab === "general"}
          aria-controls="catalog-tabpanel-general"
          className={`seller-catalog-tab-btn ${activeTab === "general" ? "seller-catalog-tab-btn--active" : ""}`}
          onClick={() => setActiveTab("general")}
        >
          <Package size={18} weight={activeTab === "general" ? "fill" : "duotone"} aria-hidden="true" />
          <span>Thông tin chung</span>
        </button>

        <button
          type="button"
          role="tab"
          id="catalog-tab-media"
          aria-selected={activeTab === "media"}
          aria-controls="catalog-tabpanel-media"
          className={`seller-catalog-tab-btn ${activeTab === "media" ? "seller-catalog-tab-btn--active" : ""}`}
          onClick={() => setActiveTab("media")}
        >
          <Images size={18} weight={activeTab === "media" ? "fill" : "duotone"} aria-hidden="true" />
          <span>Hình ảnh & Social</span>
          {((item.media ?? []).length + files.length) > 0 && (
            <span className="seller-catalog-tab-badge">{(item.media ?? []).length + files.length}</span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          id="catalog-tab-pricing"
          aria-selected={activeTab === "pricing"}
          aria-controls="catalog-tabpanel-pricing"
          className={`seller-catalog-tab-btn ${activeTab === "pricing" ? "seller-catalog-tab-btn--active" : ""}`}
          onClick={() => setActiveTab("pricing")}
        >
          <Storefront size={18} weight={activeTab === "pricing" ? "fill" : "duotone"} aria-hidden="true" />
          <span>Điểm bán & Giá</span>
          {(item.locationOffers ?? []).length > 0 && (
            <span className="seller-catalog-tab-badge">{(item.locationOffers ?? []).length}</span>
          )}
        </button>

        <button
          type="button"
          role="tab"
          id="catalog-tab-variants"
          aria-selected={activeTab === "variants"}
          aria-controls="catalog-tabpanel-variants"
          className={`seller-catalog-tab-btn ${activeTab === "variants" ? "seller-catalog-tab-btn--active" : ""}`}
          onClick={() => setActiveTab("variants")}
        >
          {item.type === "SERVICE" ? (
            <Wrench size={18} weight={activeTab === "variants" ? "fill" : "duotone"} aria-hidden="true" />
          ) : (
            <Tag size={18} weight={activeTab === "variants" ? "fill" : "duotone"} aria-hidden="true" />
          )}
          <span>{item.type === "SERVICE" ? "Gói dịch vụ" : "Biến thể"}</span>
          {(item.variants ?? []).length > 0 && (
            <span className="seller-catalog-tab-badge">{(item.variants ?? []).length}</span>
          )}
        </button>
      </nav>

      {/* TWO-COLUMN STUDIO LAYOUT */}
      <div className="seller-catalog-edit-layout">
        <div className="seller-catalog-edit-main">
          {itemActions.has("UPDATE") ? (
            <form
              ref={formRef}
              className="seller-catalog-form"
              onSubmit={submitItem}
              onInput={scheduleAutoSave}
            >
              {/* TAB 1: THÔNG TIN CHUNG */}
              <div
                role="tabpanel"
                id="catalog-tabpanel-general"
                aria-labelledby="catalog-tab-general"
                className={`seller-catalog-tab-pane ${activeTab === "general" ? "seller-catalog-tab-pane--active" : "seller-catalog-tab-pane--hidden"}`}
              >
                <section className="seller-catalog-editor__panel">
                  <div className="seller-catalog-editor__panel-title">
                    <Package size={20} weight="duotone" aria-hidden="true" />
                    <h2>Thông tin chung</h2>
                  </div>

                  {item.type === "PRODUCT" ? (
                    <SellerBarcodeLookup
                      mode="edit"
                      canApply={itemActions.has("UPDATE") && !pending && !stale}
                      disabled={pending || stale}
                      currentProductName={name}
                      onApplyProductName={(appliedName) => {
                        setName(appliedName);
                        scheduleAutoSave();
                      }}
                    />
                  ) : null}

                  <Input
                    label="Tên"
                    name="name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      scheduleAutoSave();
                    }}
                    maxLength={240}
                    required
                    disabled={pending || stale}
                  />

                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                      <span className="seller-field-title">Danh mục</span>
                      {canEditItem && !pending && !stale && (
                        <button
                          type="button"
                          className="seller-category-migrate-btn"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                            padding: "4px 10px",
                            fontSize: "12px",
                            fontWeight: 600,
                            borderRadius: "6px",
                            border: "1px solid var(--covie-border-strong)",
                            backgroundColor: "var(--covie-surface-muted)",
                            color: "var(--covie-info)",
                            cursor: "pointer",
                          }}
                          onClick={() => setIsMigrationModalOpen(true)}
                        >
                          <ArrowsClockwise size={13} weight="bold" />
                          <span>Đổi danh mục</span>
                        </button>
                      )}
                    </div>
                    <Input readOnly value={currentCategoryName} disabled={pending || stale} aria-label="Danh mục hiện tại" />
                  </div>

                  <label>
                    <span className="seller-field-title">Mô tả chi tiết</span>
                    <textarea name="description" defaultValue={item.description} maxLength={4000} disabled={pending || stale} />
                  </label>

                  <Input
                    label="Thẻ tìm kiếm (Tags)"
                    name="tags"
                    defaultValue={(item.tags ?? []).join(", ")}
                    disabled={pending || stale}
                  />

                  {categoryDetail && categoryDetail.id === currentCategoryId ? (
                    <fieldset className="seller-attribute-fields" disabled={pending || stale}>
                      <legend>Thuộc tính danh mục</legend>
                      {(categoryDetail.attributes ?? []).length ? (
                        <>
                          <p className="seller-contract-note">Thuộc tính bắt buộc cần hoàn thiện trước khi đăng bán; bản nháp vẫn có thể sửa thông tin chung.</p>
                          {(categoryDetail.attributes ?? []).map((definition) => {
                        const attributeKey = definition.attributeKey?.trim();
                        if (!attributeKey || !definition.dataType) return null;
                        const values = (item.attributes ?? []).filter((attribute) => attribute.categoryAttributeId === definition.id || (attribute.attributeKey && attribute.attributeKey === definition.attributeKey));
                        const current = values[0];
                        const name = attributeFieldName(attributeKey);
                        const label = definition.name?.trim() || attributeKey;

                        if (definition.dataType === "MULTI_SELECT") {
                          const selected = new Set(values.map((value) => value.optionId));
                          return (
                            <fieldset className="seller-attribute-options" key={definition.id ?? attributeKey}>
                              <legend>{label}</legend>
                              {(definition.options ?? []).map((option) => option.id ? (
                                <label className="seller-check-row" key={option.id}>
                                  <input type="checkbox" name={name} value={option.id} defaultChecked={selected.has(option.id)} />
                                  <span>{option.value ?? "Giá trị"}</span>
                                </label>
                              ) : null)}
                            </fieldset>
                          );
                        }

                        if (definition.dataType === "SINGLE_SELECT") {
                          return (
                            <SelectDropdown<string>
                              key={definition.id ?? attributeKey}
                              label={label}
                              name={name}
                              defaultValue={current?.optionId ?? ""}
                              radius="md"
                              size="md"
                              options={[
                                { value: "", label: definition.required ? "Chọn một giá trị" : "Không chọn" },
                                ...(definition.options ?? []).filter((opt) => Boolean(opt.id)).map((opt) => ({
                                  value: opt.id!,
                                  label: opt.value ?? "Giá trị",
                                })),
                              ]}
                            />
                          );
                        }

                        if (definition.dataType === "BOOLEAN") {
                          return (
                            <SelectDropdown<string>
                              key={definition.id ?? attributeKey}
                              label={label}
                              name={name}
                              defaultValue={current?.valueBoolean != null ? String(current.valueBoolean) : ""}
                              radius="md"
                              size="md"
                              options={[
                                { value: "", label: definition.required ? "Chọn một giá trị" : "Không chọn" },
                                { value: "true", label: "Có" },
                                { value: "false", label: "Không" },
                              ]}
                            />
                          );
                        }

                        return (
                          <Input
                            key={definition.id ?? attributeKey}
                            label={label}
                            name={name}
                            type={definition.dataType === "NUMBER" ? "number" : "text"}
                            step={definition.dataType === "NUMBER" ? "any" : undefined}
                            defaultValue={definition.dataType === "NUMBER" ? current?.valueNumber ?? "" : current?.valueText ?? ""}
                          />
                        );
                      })}
                        </>
                      ) : (
                        <p className="seller-muted" style={{ margin: 0, fontSize: "13.5px" }}>
                          Danh mục này hiện không yêu cầu thuộc tính bổ sung.
                        </p>
                      )}
                    </fieldset>
                  ) : categoryStatus === "error" ? (
                    <div className="seller-contract-note">
                      <p>Không tải được định nghĩa thuộc tính. Bạn vẫn có thể sửa thông tin chung; thuộc tính sẽ giữ nguyên.</p>
                      <button
                        type="button"
                        className="seller-button seller-button--secondary"
                        disabled={pending || stale}
                        onClick={() => {
                          setCategoryStatus("loading");
                          setCategoryAttempt((attempt) => attempt + 1);
                        }}
                      >
                        Thử tải lại thuộc tính
                      </button>
                    </div>
                  ) : (
                    <p className="seller-muted">Đang tải thuộc tính danh mục…</p>
                  )}

                  <div hidden={mediaAuthoringEnabled} style={{ marginTop: "16px", marginBottom: "16px" }}>
                    <label className="seller-catalog-upload-zone">
                      <UploadSimple size={24} weight="bold" color="var(--covie-accent)" aria-hidden="true" />
                      <div>
                        <span className="seller-media-btn" style={{ display: "inline-flex" }}>
                          <UploadSimple size={16} weight="bold" aria-hidden="true" />
                          <span>Thêm ảnh vào catalog</span>
                        </span>
                        <p className="seller-muted" style={{ margin: "4px 0 0" }}>JPEG, PNG hoặc WebP; tối đa 10 MB mỗi ảnh. Hỗ trợ chọn nhiều ảnh.</p>
                      </div>
                      <input
                        type="file"
                        aria-label="Thêm ảnh"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        disabled={pending || stale}
                        onChange={(event) => {
                          const newFiles = Array.from(event.target.files ?? []);
                          setFiles((prev) => [...prev, ...newFiles]);
                          event.target.value = "";
                        }}
                      />
                    </label>

                    {files.length ? (
                      <div style={{ marginTop: "10px" }}>
                        <p role="status" style={{ fontSize: "12px", fontWeight: 600, color: "var(--covie-accent)", marginBottom: "6px" }}>
                          Sẽ bổ sung {files.length} ảnh mới sau khi lưu:
                        </p>
                        <div className="seller-catalog-staged-grid">
                          {files.map((file, idx) => (
                            <div key={`${file.name}-${idx}`} className="seller-catalog-staged-item">
                              {previewUrls[idx]?.startsWith("blob:") ? (
                                <img src={previewUrls[idx]} alt={file.name} />
                              ) : null}
                              <button
                                type="button"
                                className="seller-catalog-staged-item__remove"
                                aria-label={`Xoá ảnh ${file.name}`}
                                onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                              >
                                <X size={14} weight="bold" aria-hidden="true" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={pending || stale || socialHydrating}
                    loading={pending}
                    iconLeft={!pending ? <FloppyDisk size={16} weight="bold" /> : undefined}
                  >
                    Lưu thông tin
                  </Button>

                  <dl className="seller-catalog-editor__attributes">
                    {(item.attributes ?? []).map((attribute) => (
                      <div key={`${attribute.categoryAttributeId}-${attribute.optionId ?? "value"}`}>
                        <dt>{attribute.attributeKey}</dt>
                        <dd>{attribute.attributeKey}: {attributeValue(attribute)}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              </div>

              {/* TAB 2: HÌNH ẢNH & SOCIAL */}
              <div
                role="tabpanel"
                id="catalog-tabpanel-media"
                aria-labelledby="catalog-tab-media"
                className={`seller-catalog-tab-pane ${activeTab === "media" ? "seller-catalog-tab-pane--active" : "seller-catalog-tab-pane--hidden"}`}
              >
                <section className="seller-catalog-editor__panel">
                  <div className="seller-catalog-editor__panel-title">
                    <Images size={20} weight="duotone" aria-hidden="true" />
                    <h2>Hình ảnh & Video</h2>
                  </div>

                  {mediaAuthoringEnabled && canEditItem ? (
                    <CatalogMediaEditor gallery={gallery} disabled={pending || stale || socialHydrating} />
                  ) : (item.media ?? []).length ? (
                    <div className="seller-catalog-editor__media">
                      {(item.media ?? []).filter(media => !media.contentType?.startsWith("video/") || gallery.videoEnabled).map((media, index) => media.id ? (
                        <figure key={media.id} className="seller-catalog-media-card">
                          {media.contentType?.startsWith("video/") ? (
                            <div style={{ width: 160, height: 120 }}>
                              {media.status === "READY" && media.url ? (
                                <SocialVideo key={media.id} url={media.url} name={item.name ?? "Catalog"} />
                              ) : (
                                <span aria-label={`Video ${index + 1} chưa sẵn sàng`}>Video chưa sẵn sàng</span>
                              )}
                            </div>
                          ) : media.url ? (
                            <Image src={media.url} alt={`${item.name ?? "Catalog"} — ảnh ${index + 1}`} width={160} height={120} unoptimized />
                          ) : (
                            <div className="seller-catalog-placeholder" aria-label={`Ảnh ${index + 1} chưa sẵn sàng`} />
                          )}
                          <figcaption>
                            <span className="seller-media-status">{media.status ?? "UNKNOWN"}</span>
                            {media.primary ? <span className="seller-media-primary-badge"> · Ảnh chính</span> : null}
                          </figcaption>
                        </figure>
                      ) : null)}
                    </div>
                  ) : (
                    <p className="seller-muted">Chưa có ảnh. Có thể bổ sung ảnh trong lần cập nhật nội dung tiếp theo.</p>
                  )}

                  {socialAuthoringEnabled && (
                    <div style={{ marginTop: "24px" }}>
                      <SocialCaptionField
                        key={etag ?? String(item.version)}
                        initialValue={item.socialCaption ?? ""}
                        disabled={pending || stale || socialHydrating}
                        onChange={setPreviewCaption}
                      />
                    </div>
                  )}

                  <div style={{ marginTop: "20px" }}>
                    <Button
                      type="submit"
                      variant="primary"
                      size="md"
                      disabled={pending || stale || socialHydrating}
                      loading={pending}
                      iconLeft={!pending ? <FloppyDisk size={16} weight="bold" /> : undefined}
                    >
                      Lưu hình ảnh & Social
                    </Button>
                  </div>
                </section>
              </div>
            </form>
          ) : (
            <>
              {/* READONLY VIEW WHEN NOT UPDATE-CAPABLE */}
              <div
                role="tabpanel"
                id="catalog-tabpanel-general"
                aria-labelledby="catalog-tab-general"
                className={`seller-catalog-tab-pane ${activeTab === "general" ? "seller-catalog-tab-pane--active" : "seller-catalog-tab-pane--hidden"}`}
              >
                <section className="seller-catalog-editor__panel">
                  <div className="seller-catalog-editor__panel-title">
                    <Package size={20} weight="duotone" aria-hidden="true" />
                    <h2>Thông tin chung</h2>
                  </div>
                  <p className="seller-muted">Bạn có quyền xem nhưng không có quyền sửa cấu trúc nội dung này.</p>
                  <dl className="seller-catalog-editor__attributes">
                    {(item.attributes ?? []).map((attribute) => (
                      <div key={`${attribute.categoryAttributeId}-${attribute.optionId ?? "value"}`}>
                        <dt>{attribute.attributeKey}</dt>
                        <dd>{attribute.attributeKey}: {attributeValue(attribute)}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              </div>

              <div
                role="tabpanel"
                id="catalog-tabpanel-media"
                aria-labelledby="catalog-tab-media"
                className={`seller-catalog-tab-pane ${activeTab === "media" ? "seller-catalog-tab-pane--active" : "seller-catalog-tab-pane--hidden"}`}
              >
                <section className="seller-catalog-editor__panel">
                  <div className="seller-catalog-editor__panel-title">
                    <Images size={20} weight="duotone" aria-hidden="true" />
                    <h2>Hình ảnh</h2>
                  </div>
                  {(item.media ?? []).length ? (
                    <div className="seller-catalog-editor__media">
                      {(item.media ?? []).filter(media => !media.contentType?.startsWith("video/") || gallery.videoEnabled).map((media, index) => media.id ? (
                        <figure key={media.id} className="seller-catalog-media-card">
                          {media.contentType?.startsWith("video/") ? (
                            <div style={{ width: 160, height: 120 }}>
                              {media.status === "READY" && media.url ? (
                                <SocialVideo key={media.id} url={media.url} name={item.name ?? "Catalog"} />
                              ) : (
                                <span aria-label={`Video ${index + 1} chưa sẵn sàng`}>Video chưa sẵn sàng</span>
                              )}
                            </div>
                          ) : media.url ? (
                            <Image src={media.url} alt={`${item.name ?? "Catalog"} — ảnh ${index + 1}`} width={160} height={120} unoptimized />
                          ) : (
                            <div className="seller-catalog-placeholder" aria-label={`Ảnh ${index + 1} chưa sẵn sàng`} />
                          )}
                          <figcaption>
                            <span className="seller-media-status">{media.status ?? "UNKNOWN"}</span>
                            {media.primary ? <span className="seller-media-primary-badge"> · Ảnh chính</span> : null}
                          </figcaption>
                        </figure>
                      ) : null)}
                    </div>
                  ) : (
                    <p className="seller-muted">Chưa có ảnh. Có thể bổ sung ảnh trong lần cập nhật nội dung tiếp theo.</p>
                  )}
                </section>
              </div>
            </>
          )}

          {/* TAB 3: ĐIỂM BÁN & GIÁ */}
          <div
            role="tabpanel"
            id="catalog-tabpanel-pricing"
            aria-labelledby="catalog-tab-pricing"
            className={`seller-catalog-tab-pane ${activeTab === "pricing" ? "seller-catalog-tab-pane--active" : "seller-catalog-tab-pane--hidden"}`}
          >
            <section className="seller-catalog-editor__panel">
              <div className="seller-catalog-editor__panel-title">
                <Storefront size={20} weight="duotone" aria-hidden="true" />
                <h2>Điểm bán & giá</h2>
              </div>

              {(item.locationOffers ?? []).length ? (
                (item.locationOffers ?? []).map((offer) => (
                  <form
                    className="seller-catalog-editor__resource"
                    key={offer.id}
                    onSubmit={(event) => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      if (!offer.id || offer.version == null) return;
                      const preparationRaw = String(form.get("preparationTimeMinutes") ?? "").trim();
                      void mutate(() => updateCatalogLocationOffer(merchantId, itemId, offer.id!, offer.version!, {
                        price: Number(form.get("price")),
                        available: form.get("available") === "on",
                        ...(item.type === "PRODUCT" ? {
                          inventoryMode: String(form.get("inventoryMode")) as components["schemas"]["UpdateLocationOfferRequest"]["inventoryMode"],
                        } : {}),
                        ...(preparationRaw ? { preparationTimeMinutes: Number(preparationRaw) }
                          : offer.preparationTimeMinutes != null ? { preparationTimeMinutes: null } : {}),
                      }));
                    }}
                  >
                    <h3>{offer.merchantLocationName ?? "Điểm bán"}</h3>

                    <Input
                      label={`Giá tại ${offer.merchantLocationName ?? "điểm bán"}`}
                      name="price"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={offer.price}
                      disabled={pending || stale || !(offer.allowedActions ?? []).includes("UPDATE")}
                    />

                    <label className="seller-check-row">
                      <input
                        name="available"
                        type="checkbox"
                        defaultChecked={offer.available}
                        disabled={pending || stale || !(offer.allowedActions ?? []).includes("UPDATE")}
                      />
                      <span>Đang nhận đơn</span>
                    </label>

                    <Input
                      label="Thời gian chuẩn bị (phút)"
                      name="preparationTimeMinutes"
                      type="number"
                      min="0"
                      step="1"
                      defaultValue={offer.preparationTimeMinutes ?? ""}
                      disabled={pending || stale || !(offer.allowedActions ?? []).includes("UPDATE")}
                    />

                    {item.type === "PRODUCT" ? (
                      <div>
                        <SelectDropdown<"UNTRACKED" | "TRACKED">
                          label="Quản lý tồn kho"
                          name="inventoryMode"
                          defaultValue={offer.inventoryMode as "UNTRACKED" | "TRACKED"}
                          disabled={pending || stale || !(offer.allowedActions ?? []).includes("UPDATE")}
                          radius="md"
                          size="md"
                          options={[
                            { value: "UNTRACKED", label: "Không theo dõi" },
                            { value: "TRACKED", label: "Theo dõi tồn kho" },
                          ]}
                        />
                        {offer.inventoryMode === "TRACKED" ? (
                          <p className="seller-muted" style={{ fontSize: "0.8125rem", marginTop: "6px", lineHeight: "1.4" }}>
                            Để xem và cập nhật số lượng tồn kho khả dụng, hãy truy cập{" "}
                            <a
                              href={`/seller/${encodeURIComponent(merchantId)}/inventory`}
                              style={{ textDecoration: "underline", color: "var(--covie-accent)" }}
                            >
                              Quản lý tồn kho
                            </a>.
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {(offer.allowedActions ?? []).includes("UPDATE") ? (
                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={pending || stale}
                        iconLeft={<FloppyDisk size={14} weight="bold" />}
                      >
                        {`Lưu ${offer.merchantLocationName ?? "điểm bán"}`}
                      </Button>
                    ) : null}
                  </form>
                ))
              ) : (
                <p className="seller-muted">Chưa có giá tại điểm bán.</p>
              )}
            </section>
          </div>

          {/* TAB 4: BIẾN THỂ HOẶC GÓI DỊCH VỤ */}
          <div
            role="tabpanel"
            id="catalog-tabpanel-variants"
            aria-labelledby="catalog-tab-variants"
            className={`seller-catalog-tab-pane ${activeTab === "variants" ? "seller-catalog-tab-pane--active" : "seller-catalog-tab-pane--hidden"}`}
          >
            <section className="seller-catalog-editor__panel">
              <div className="seller-catalog-editor__panel-title">
                {item.type === "SERVICE" ? (
                  <Wrench size={20} weight="duotone" aria-hidden="true" />
                ) : (
                  <Package size={20} weight="duotone" aria-hidden="true" />
                )}
                <h2>{item.type === "SERVICE" ? "Gói dịch vụ" : "Biến thể"}</h2>
              </div>

              {(item.optionGroups ?? []).map((group) => (
                <p className="seller-muted" key={group.id}>
                  {group.name}: {(group.values ?? []).map((value) => value.value).join(", ")}
                </p>
              ))}

              {(item.variants ?? []).length ? (
                (item.variants ?? []).map((variant) => (
                  <form
                    className="seller-catalog-editor__resource"
                    key={variant.id}
                    onSubmit={(event) => {
                      event.preventDefault();
                      const form = new FormData(event.currentTarget);
                      if (!variant.id || variant.version == null) return;
                      void mutate(() => updateCatalogVariant(merchantId, itemId, variant.id!, variant.version!, {
                        sku: String(form.get("sku") ?? "").trim(),
                        variantName: String(form.get("variantName") ?? "").trim(),
                        variantStatus: String(form.get("variantStatus") ?? variant.status) as components["schemas"]["UpdateVariantRequest"]["variantStatus"],
                      }));
                    }}
                  >
                    <Input
                      label="Tên biến thể"
                      name="variantName"
                      defaultValue={variant.name}
                      disabled={pending || stale || !(variant.allowedActions ?? []).includes("UPDATE")}
                    />

                    <Input
                      label="SKU"
                      name="sku"
                      defaultValue={variant.sku}
                      disabled={pending || stale || !(variant.allowedActions ?? []).includes("UPDATE")}
                    />

                    <SelectDropdown<"ACTIVE" | "PAUSED">
                      label="Trạng thái biến thể"
                      name="variantStatus"
                      defaultValue={variant.status as "ACTIVE" | "PAUSED"}
                      disabled={pending || stale || !(variant.allowedActions ?? []).includes("UPDATE")}
                      radius="md"
                      size="md"
                      options={[
                        { value: "ACTIVE", label: "Hoạt động" },
                        { value: "PAUSED", label: "Tạm ngưng" },
                      ]}
                    />

                    <div className="seller-catalog-resource__actions">
                      {(variant.allowedActions ?? []).includes("UPDATE") ? (
                        <Button
                          type="submit"
                          variant="secondary"
                          size="sm"
                          disabled={pending || stale}
                          iconLeft={<FloppyDisk size={14} weight="bold" />}
                        >
                          Lưu biến thể {variant.name}
                        </Button>
                      ) : null}

                      {(variant.allowedActions ?? []).includes("DELETE") ? (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          disabled={pending || stale}
                          iconLeft={<Trash size={14} weight="bold" />}
                          onClick={() => {
                            if (variant.id == null || variant.version == null) return;
                            setConfirmDialog({
                              open: true,
                              title: "Xác nhận xóa biến thể",
                              description: `Bạn có chắc chắn muốn xóa biến thể '${variant.name}'? Thao tác này không thể hoàn tác.`,
                              confirmLabel: "Xóa biến thể",
                              cancelLabel: "Hủy bỏ",
                              variant: "warning",
                              onConfirm: () => {
                                setConfirmDialog((prev) => ({ ...prev, open: false }));
                                void mutate(() => deleteCatalogVariant(merchantId, itemId, variant.id!, variant.version!));
                              },
                            });
                          }}
                        >
                          Xóa biến thể {variant.name}
                        </Button>
                      ) : null}
                    </div>
                  </form>
                ))
              ) : (
                <p className="seller-muted">Chưa có biến thể.</p>
              )}

              {itemActions.has("CREATE_VARIANT") ? (
                <form
                  className="seller-catalog-editor__resource seller-catalog-editor__resource--create"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    void mutate(() => createCatalogVariant(merchantId, itemId, {
                      sku: String(form.get("newSku") ?? "").trim() || undefined,
                      variantName: String(form.get("newVariantName") ?? "").trim(),
                      optionValueIds: (item.optionGroups ?? []).map((_, index) => String(form.get(`newOption:${index}`) ?? "")).filter(Boolean),
                    }));
                  }}
                >
                  <h3>Thêm biến thể</h3>
                  <Input
                    label="Tên biến thể mới"
                    name="newVariantName"
                    required
                    disabled={pending || stale}
                  />
                  <Input
                    label="SKU mới"
                    name="newSku"
                    disabled={pending || stale}
                  />
                  {(item.optionGroups ?? []).map((group, index) => {
                    const options = (group.values ?? [])
                      .filter((value) => Boolean(value.id))
                      .map((value) => ({
                        value: value.id!,
                        label: value.value ?? "Giá trị",
                      }));
                    return (
                      <SelectDropdown<string>
                        key={group.id}
                        label={group.name}
                        name={`newOption:${index}`}
                        required
                        defaultValue={options[0]?.value}
                        disabled={pending || stale}
                        radius="md"
                        size="md"
                        options={options}
                      />
                    );
                  })}
                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    disabled={pending || stale}
                    iconLeft={<PlusCircle size={15} weight="bold" />}
                  >
                    Thêm biến thể
                  </Button>
                </form>
              ) : null}

              {(item.optionGroups ?? []).length ? (
                <p className="seller-contract-note">Cấu trúc lựa chọn hiện chỉ đọc để bảo toàn các tổ hợp đang dùng.</p>
              ) : null}
            </section>
          </div>
        </div>

        {/* RIGHT COLUMN: STICKY ASIDE STUDIO */}
        <aside className="seller-catalog-edit-aside">
          {mediaAuthoringEnabled && (
            <CatalogSocialPreview name={name} caption={previewCaption} entries={gallery.entries} />
          )}
          {socialAuthoringEnabled && item.id ? (
            <SellerSocialComments key={item.id} itemId={item.id} />
          ) : null}
        </aside>
      </div>

      {/* LIFECYCLE ACTION BAR */}
      <div className="seller-catalog-editor__actions" aria-label="Hành động vòng đời">
        {(["PUBLISH", "PAUSE", "ACTIVATE", "ARCHIVE"] as const).map((action) =>
          itemActions.has(action as ItemAction) ? (
            <Button
              type="button"
              key={action}
              variant={action === "PUBLISH" || action === "ACTIVATE" ? "primary" : action === "ARCHIVE" ? "danger" : "secondary"}
              size="md"
              disabled={pending || stale}
              onClick={() => lifecycle(action)}
              iconLeft={
                action === "PUBLISH" ? (
                  <CloudArrowUp size={18} weight="bold" />
                ) : action === "PAUSE" ? (
                  <Pause size={18} weight="bold" />
                ) : action === "ACTIVATE" ? (
                  <CheckCircle size={18} weight="bold" />
                ) : (
                  <Archive size={18} weight="bold" />
                )
              }
            >
              {lifecycleLabels[action]}
            </Button>
          ) : null
        )}
      </div>

      <SellerBillingGuardModal
        merchantId={merchantId}
        isOpen={showBillingGuard}
        onClose={() => setShowBillingGuard(false)}
      />

      <CategoryMigrationModal
        isOpen={isMigrationModalOpen}
        onClose={() => setIsMigrationModalOpen(false)}
        currentCategoryId={currentCategoryId}
        currentCategoryName={currentCategoryName}
        currentDefinitions={categoryDetail?.attributes ?? []}
        categories={categories}
        onConfirmMigration={(newCat) => {
          if (newCat.id) {
            setCurrentCategoryId(newCat.id);
            setCategoryDetail(newCat);
            setCategoryStatus("ready");
            scheduleAutoSave();
          }
        }}
      />

      <AlertDialog
        open={confirmDialog.open}
        title={confirmDialog.title}
        description={confirmDialog.description}
        variant={confirmDialog.variant ?? "warning"}
        confirmLabel={confirmDialog.confirmLabel ?? "Xác nhận"}
        cancelLabel={confirmDialog.cancelLabel ?? "Hủy bỏ"}
        confirmLoading={pending}
        onConfirm={() => confirmDialog.onConfirm()}
        onClose={() => setConfirmDialog((prev) => ({ ...prev, open: false }))}
      />
    </section>
  );
}
