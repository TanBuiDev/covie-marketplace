'use client';
import {Suspense} from 'react';
import {useSearchParams} from 'next/navigation';
import {OrderReceipt} from '@/components/checkout/OrderReceipt';
function Page(){const params=useSearchParams();const ids=[...new Set((params.get('orders')||'').split(',').filter(Boolean))];return <OrderReceipt ids={ids}/>;}
export default function CheckoutSuccessPage(){return <Suspense fallback={<p role="status">Đang tải đơn hàng…</p>}><Page/></Suspense>;}
