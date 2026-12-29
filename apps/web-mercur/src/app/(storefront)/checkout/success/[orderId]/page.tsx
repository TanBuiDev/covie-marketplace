'use client';
import {useParams} from 'next/navigation';
import {OrderReceipt} from '@/components/checkout/OrderReceipt';
export default function CheckoutSuccessPage(){
  const params=useParams<{orderId:string}>();
  return <OrderReceipt ids={params?.orderId?[params.orderId]:[]}/>;
}
