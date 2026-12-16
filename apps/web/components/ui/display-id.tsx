"use client";

import { useState } from "react";
import { Check, Copy } from "@phosphor-icons/react";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/toast-provider";

export interface DisplayIdProps {
  id: string;
  prefix?: string;
  tailLength?: number;
  label?: string;
  className?: string;
}

/**
 * Ported & upgraded from 01-mercur@fd2167a
 * (packages/dashboard-shared/src/components/common/display-id/display-id.tsx).
 * Upgrades clickable <span> to an accessible keyboard-navigable <Button> with
 * native Clipboard API copy, full-ID tooltip, and CoVie Toast feedback.
 */
export function DisplayId({
  id,
  prefix = "#",
  tailLength = 7,
  label = "Sao chép mã",
  className,
}: DisplayIdProps) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  const shortId = id.length > tailLength ? id.slice(-tailLength) : id;

  async function handleCopy() {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(id);
      }
      setCopied(true);
      toast.success(`Đã sao chép mã ${shortId}`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Không thể sao chép vào khay nhớ tạm.");
    }
  }

  return (
    <Tooltip content={id}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={className}
        onClick={handleCopy}
        aria-label={`${label} ${id}`}
        iconRight={
          copied ? (
            <Check size={14} weight="bold" aria-hidden="true" />
          ) : (
            <Copy size={14} weight="regular" aria-hidden="true" />
          )
        }
      >
        <span className="tabular-nums" style={{ fontFamily: "ui-monospace, monospace" }}>
          {prefix}
          {shortId}
        </span>
      </Button>
    </Tooltip>
  );
}
