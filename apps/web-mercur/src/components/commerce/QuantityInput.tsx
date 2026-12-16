'use client';

/**
 * Adapted from Stackzero Labs Commerce UI `quantity-input-basic` (MIT License).
 * Unified under CoVie Brand Foundation v1.1 tokens with 44px touch targets and branch stock clamping.
 */
import React, { useState } from 'react';
import { Minus, Plus } from 'lucide-react';

interface QuantityInputProps {
  quantity: number;
  min?: number;
  max?: number | null;
  disabled?: boolean;
  onChange: (nextQty: number) => void;
  itemLabel?: string;
}

export function QuantityInput({
  quantity,
  min = 1,
  max = 99,
  disabled = false,
  onChange,
  itemLabel = 'sản phẩm',
}: QuantityInputProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const displayValue = draft !== null ? draft : String(quantity);

  const dec = () => {
    if (disabled || quantity <= min) return;
    setDraft(null);
    onChange(quantity - 1);
  };

  const inc = () => {
    if (disabled || (max !== null && quantity >= max)) return;
    setDraft(null);
    onChange(quantity + 1);
  };

  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^\d]/g, '');
    setDraft(raw);
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed) && parsed >= min && (max === null || parsed <= max)) {
      onChange(parsed);
    }
  };

  const handleBlur = () => {
    if (draft === null) return;
    const parsed = parseInt(draft, 10);
    setDraft(null);
    if (Number.isNaN(parsed) || parsed < min) {
      onChange(min);
    } else if (max !== null && parsed > max) {
      onChange(max);
    } else {
      onChange(parsed);
    }
  };

  return (
    <div className="inline-flex h-12 shrink-0 items-center rounded-full border border-[#E2E8F0] bg-white px-1">
      <button
        type="button"
        onClick={dec}
        disabled={disabled || quantity <= min}
        aria-label={`Giảm số lượng ${itemLabel}`}
        className="flex h-10 w-10 items-center justify-center rounded-full text-[#0F172A] transition-colors duration-150 hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Minus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        value={displayValue}
        onChange={handleInput}
        onBlur={handleBlur}
        disabled={disabled}
        aria-label={`Số lượng ${itemLabel}`}
        className="w-10 bg-transparent text-center text-[15px] font-bold tabular-nums text-[#0F172A] outline-none"
      />
      <button
        type="button"
        onClick={inc}
        disabled={disabled || (max !== null && quantity >= max)}
        aria-label={`Tăng số lượng ${itemLabel}`}
        className="flex h-10 w-10 items-center justify-center rounded-full text-[#0F172A] transition-colors duration-150 hover:bg-[#F1F5F9] disabled:cursor-not-allowed disabled:opacity-35"
      >
        <Plus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
      </button>
    </div>
  );
}
