'use client';

import React, { useEffect, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { clientApi } from '@/lib/covie-api';

interface PublicFaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

export function PublicSupportFaqs() {
  const [faqs, setFaqs] = useState<PublicFaqItem[]>([]);

  useEffect(() => {
    let active = true;
    clientApi<PublicFaqItem[]>('/support/faqs').then((res) => {
      if (active && res.ok && Array.isArray(res.data)) {
        setFaqs(res.data);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  if (faqs.length === 0) return null;

  return (
    <section
      data-testid="public-support-faqs"
      className="mt-10 rounded-2xl border border-[#DEDAD1] bg-[#FAF8F4] p-6"
    >
      <h2 className="flex items-center gap-2 text-[20px] font-bold tracking-[-0.02em] text-[#252824]">
        <HelpCircle className="h-5 w-5 text-[#047857]" aria-hidden="true" />
        <span>Câu hỏi thường gặp</span>
      </h2>
      <div className="mt-4 divide-y divide-[#DEDAD1]">
        {faqs.map((faq) => (
          <div key={faq.id} className="py-3.5 first:pt-0 last:pb-0">
            <h3 className="text-[15px] font-semibold text-[#252824]">{faq.question}</h3>
            <p className="mt-1 text-[14px] leading-relaxed text-[#555C54]">{faq.answer}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
