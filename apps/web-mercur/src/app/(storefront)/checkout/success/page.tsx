'use client';
import {Suspense} from 'react';
import {useSearchParams} from 'next/navigation';
import {OrderReceipt} from '@/components/checkout/OrderReceipt';
import {CheckoutProgress} from '@/components/checkout/CheckoutProgress';
function Page(){const params=useSearchParams();const ids=[...new Set((params.get('orders')||'').split(',').filter(Boolean))];return <OrderReceipt ids={ids}/>;}
export default function CheckoutSuccessPage(){return <Suspense fallback={<CheckoutProgress title="Đang xác minh đơn hàng…" message="Vui lòng chờ trong giây lát."/>}><Page/></Suspense>;}
