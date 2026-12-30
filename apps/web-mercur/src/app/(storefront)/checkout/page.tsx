'use client';
import {Suspense} from 'react';
import {CheckoutWorkspace} from '@/components/checkout/CheckoutWorkspace';
import {CheckoutProgress} from '@/components/checkout/CheckoutProgress';

export default function CheckoutPage(){
  return <Suspense fallback={<CheckoutProgress title="Đang tải trang thanh toán…"/>}><CheckoutWorkspace/></Suspense>;
}
