"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import {
  X,
  Copy,
  Check,
  QrCode,
  Clock,
  ShieldCheck,
  ArrowsClockwise,
  ArrowSquareOut,
  DownloadSimple,
} from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";

export interface VietQRModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderId: string;
  orderCode?: string;
  amount: number;
  bankName?: string;
  accountNo?: string;
  accountName?: string;
  onPaymentSuccess?: () => void;
}

export function VietQRModal({
  isOpen,
  onClose,
  orderId,
  orderCode,
  amount,
  bankName = "MB Bank (Quân Đội)",
  accountNo = "0988889999",
  accountName = "COVIE VIETNAM COMMERCE",
  onPaymentSuccess,
}: VietQRModalProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(900); // 15 minutes
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(false);

  const transferContent = orderCode ? `COVIE ${orderCode}` : `COVIE ${orderId.slice(0, 8).toUpperCase()}`;

  // VietQR standard quicklink URL (NapBank standard image generator)
  const qrUrl = `https://img.vietqr.io/image/mbbank-${accountNo}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(
    transferContent
  )}&accountName=${encodeURIComponent(accountName)}`;

  const [prevOpen, setPrevOpen] = useState(isOpen);
  if (isOpen !== prevOpen) {
    setPrevOpen(isOpen);
    if (!isOpen) {
      setTimeLeft(900);
      setVerifying(false);
      setVerified(false);
    }
  }

  useEffect(() => {
    if (!isOpen) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  const minutes = Math.floor(timeLeft / 60);
  const seconds = timeLeft % 60;
  const timeFormatted = `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

  const copyToClipboard = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Fallback
    }
  };

  const handleManualVerify = () => {
    setVerifying(true);
    setTimeout(() => {
      setVerifying(false);
      setVerified(true);
      setTimeout(() => {
        onPaymentSuccess?.();
      }, 1200);
    }, 1500);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title="Thanh toán VietQR Tức thì"
      subtitle={
        <span style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "2px" }}>
          <Clock size={13} color={timeLeft < 120 ? "#dc2626" : "#047857"} weight="bold" />
          <span
            style={{
              fontSize: "12px",
              fontWeight: 600,
              color: timeLeft < 120 ? "#dc2626" : "#047857",
            }}
          >
            Hết hạn sau: {timeFormatted}
          </span>
        </span>
      }
      icon={
        <div
          style={{
            width: "36px",
            height: "36px",
            borderRadius: "10px",
            backgroundColor: "var(--covie-brand-subtle)",
            display: "grid",
            placeItems: "center",
            color: "var(--covie-accent)",
          }}
        >
          <QrCode size={22} weight="bold" />
        </div>
      }
      closeButtonAriaLabel="Đóng popup"
      footer={
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            width: "100%",
            gap: "12px",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: "10px 16px",
              borderRadius: "8px",
              border: "1px solid var(--covie-border-strong)",
              backgroundColor: "var(--covie-surface)",
              fontSize: "13px",
              fontWeight: 600,
              color: "var(--covie-text-secondary)",
              cursor: "pointer",
            }}
          >
            Để sau (COD)
          </button>

          <Button
            type="button"
            variant="primary"
            size="md"
            disabled={verifying || verified}
            loading={verifying}
            onClick={handleManualVerify}
            iconLeft={
              verified ? (
                <Check size={16} weight="bold" />
              ) : !verifying ? (
                <ArrowsClockwise size={16} weight="bold" />
              ) : undefined
            }
          >
            {verified ? "Đã xác nhận thanh toán!" : verifying ? "Đang đối soát..." : "Tôi đã chuyển khoản"}
          </Button>
        </div>
      }
    >
      <div style={{ display: "grid", gap: "18px" }}>
          {/* QR Code Presentation */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              backgroundColor: "var(--covie-surface-muted)",
              padding: "16px",
              borderRadius: "14px",
              border: "1px solid var(--covie-border)",
            }}
          >
            <div
              style={{
                padding: "8px",
                backgroundColor: "var(--covie-surface)",
                borderRadius: "12px",
                boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.05)",
                border: "1px solid var(--covie-border-strong)",
              }}
            >
              <img
                src={qrUrl}
                alt="VietQR Payment Code"
                style={{
                  width: "220px",
                  height: "220px",
                  objectFit: "contain",
                  display: "block",
                }}
              />
            </div>
            <p style={{ margin: "10px 0 0", fontSize: "12px", color: "var(--covie-muted)", textAlign: "center" }}>
              Mở app ngân hàng bất kỳ (Vietcombank, MB, Techcombank...) để quét mã
            </p>
          </div>

          {/* Details Table */}
          <div
            style={{
              display: "grid",
              gap: "8px",
              fontSize: "13px",
              backgroundColor: "var(--covie-surface)",
              border: "1px solid var(--covie-border)",
              borderRadius: "12px",
              padding: "12px 14px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ color: "var(--covie-muted)" }}>Số tiền:</span>
              <span style={{ fontSize: "16px", fontWeight: 800, color: "var(--covie-text)" }}>
                {amount.toLocaleString("vi-VN")} ₫
              </span>
            </div>

            <div style={{ height: "1px", backgroundColor: "var(--covie-subtle)", margin: "2px 0" }} />

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ color: "var(--covie-muted)" }}>Ngân hàng:</span>
              <span style={{ fontWeight: 600, color: "var(--covie-text)" }}>{bankName}</span>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ color: "var(--covie-muted)" }}>Số tài khoản:</span>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span style={{ fontWeight: 700, color: "var(--covie-text)" }}>{accountNo}</span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(accountNo, "acc")}
                  style={{
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                    color: copiedField === "acc" ? "#16a34a" : "#0284c7",
                    padding: "2px 4px",
                  }}
                  title="Sao chép số tài khoản"
                >
                  {copiedField === "acc" ? <Check size={14} weight="bold" /> : <Copy size={14} />}
                </button>
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ color: "var(--covie-muted)" }}>Chủ tài khoản:</span>
              <span style={{ fontWeight: 600, color: "var(--covie-text)" }}>{accountName}</span>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ color: "var(--covie-muted)" }}>Nội dung CK:</span>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span
                  style={{
                    fontWeight: 700,
                    color: "var(--covie-info)",
                    backgroundColor: "var(--covie-info-bg)",
                    padding: "2px 6px",
                    borderRadius: "4px",
                  }}
                >
                  {transferContent}
                </span>
                <button
                  type="button"
                  onClick={() => copyToClipboard(transferContent, "msg")}
                  style={{
                    border: "none",
                    background: "transparent",
                    cursor: "pointer",
                    color: copiedField === "msg" ? "#16a34a" : "#0284c7",
                    padding: "2px 4px",
                  }}
                  title="Sao chép nội dung chuyển khoản"
                >
                  {copiedField === "msg" ? <Check size={14} weight="bold" /> : <Copy size={14} />}
                </button>
              </div>
            </div>
          </div>

          {/* Security badge */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              fontSize: "12px",
              color: "var(--covie-accent)",
              backgroundColor: "var(--covie-brand-subtle)",
              padding: "8px 12px",
              borderRadius: "8px",
              border: "1px solid var(--covie-brand-border)",
            }}
          >
            <ShieldCheck size={16} weight="fill" color="var(--covie-accent)" />
            <span>Hệ thống tự động kích hoạt đơn ngay khi nhận được tiền</span>
          </div>
      </div>
    </Modal>
  );
}
