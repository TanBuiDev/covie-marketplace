'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Megaphone } from 'lucide-react';
import { clientApi, type CovieCmsBlock } from '@/lib/covie-api';

interface PublicCmsSnapshot {
  blocks: CovieCmsBlock[];
}

export function StorefrontCmsNotice({
  initialNotice = null,
}: {
  initialNotice?: CovieCmsBlock | null;
}) {
  const [notice, setNotice] = useState<CovieCmsBlock | null>(
    initialNotice && initialNotice.enabled ? initialNotice : null
  );

  useEffect(() => {
    let active = true;
    clientApi<PublicCmsSnapshot>('/storefront/cms').then((res) => {
      if (!active || !res.ok || !res.data?.blocks) return;
      const found = res.data.blocks.find((b) => b.slotKey === 'SITE_NOTICE' && b.enabled);
      setNotice(found || null);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!notice) return null;

  return (
    <div
      data-testid="storefront-cms-site-notice"
      className="border-b border-[#DEDAD1] bg-[#FAF4E8] py-2.5 text-[13px] text-[#252824]"
    >
      <div className="mercur-container flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Megaphone className="h-4 w-4 shrink-0 text-[#047857]" aria-hidden="true" />
          <span className="font-semibold">{notice.title}</span>
          {notice.subtitle && <span className="text-[#555C54]">— {notice.subtitle}</span>}
        </div>
        {notice.ctaLabel && notice.ctaHref && (
          <Link
            href={notice.ctaHref}
            className="font-semibold text-[#047857] underline underline-offset-2"
          >
            {notice.ctaLabel}
          </Link>
        )}
      </div>
    </div>
  );
}
