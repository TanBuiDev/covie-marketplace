'use client';
import {Suspense} from 'react';
import {CheckoutWorkspace} from '@/components/checkout/CheckoutWorkspace';

export default function CheckoutPage(){
  return <Suspense fallback={<main className="mercur-container py-10" role="status">Đang tải trang thanh toán…</main>}><CheckoutWorkspace/></Suspense>;
}
