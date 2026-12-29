'use client';

import Link from 'next/link';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { CatalogMediaImage } from '@/components/commerce/CatalogMediaImage';
import { CovieCart, CovieCartItem, formatVnd, getCartItemUnitPrice, getCartItemLineTotal } from '@/lib/covie-api';
import styles from './checkout.module.css';

export interface LineControl {
  busy: boolean;
  update: (quantity:number) => void;
  remove: () => void;
}

export function CheckoutLine({item, cart, selection, control, quoted}: {item:CovieCartItem;cart:CovieCart;selection?:React.ReactNode;control?:LineControl;quoted?:{unitPrice:number;lineTotal:number;quantity:number}}) {
  const name=item.itemName || 'Mặt hàng chưa có tên';
  const known=item.available!==false&&(quoted!=null||typeof item.unitPrice?.amount==='number'||typeof item.priceSnapshot==='number');
  const itemPath=item.catalogItemId&&item.variantId&&cart.merchantLocationId ? '/products/'+encodeURIComponent(item.catalogItemId)+'?location='+encodeURIComponent(cart.merchantLocationId)+'&variant='+encodeURIComponent(item.variantId) : null;
  return <div className={styles.line} data-cart-line={item.id}>
    {selection || <span aria-hidden="true"/>}
    <div className={styles.lineCore}>
      <div className={styles.thumb}>
        <CatalogMediaImage src={item.primaryMedia?.url || ''} mediaId={item.primaryMedia?.id} alt={name} surface="thumbnail" sizes="80px" className="h-full w-full"/>
      </div>
      <div className="min-w-0">
        {itemPath ? <Link href={itemPath} className={styles.itemName}>{name}</Link> : <p className={styles.itemName}>{name}</p>}
        {item.available===false&&<p className={styles.notice}>Mặt hàng không còn khả dụng.</p>}{item.variantName && <p className={styles.muted}>{item.variantName}</p>}
        {item.listingKind==='RESALE' && <p className={styles.muted}>Đồ thanh lý</p>}
        <p className={styles.muted}>{known ? formatVnd((quoted?.unitPrice??getCartItemUnitPrice(item)))+' / '+(cart.cartType==='SERVICE'?'dịch vụ':'món'):'Chưa xác minh giá'}</p>
        {control && cart.cartType!=='SERVICE' ? <div className={styles.qty}>
          <button type="button" className={styles.control} disabled={control.busy||item.quantity<=1} aria-label={'Giảm số lượng '+name} onClick={()=>control.update(item.quantity-1)}><Minus size={15}/></button>
          <span className="min-w-5 text-center text-sm tabular-nums">{item.quantity}</span>
          <button type="button" className={styles.control} disabled={control.busy||item.available===false||(item.availableQuantity!=null&&item.quantity>=item.availableQuantity)} aria-label={'Tăng số lượng '+name} onClick={()=>control.update(item.quantity+1)}><Plus size={15}/></button>
        </div>:<p className={styles.muted}>Số lượng: {quoted?.quantity??item.quantity}</p>}
      </div>
    </div>
    <div className={styles.lineEnd}>
      <span className={styles.price}>{known ? formatVnd((quoted?.lineTotal??getCartItemLineTotal(item))):'Chưa có giá'}</span>
      {control && <button type="button" className={styles.control} disabled={control.busy} aria-label={'Xóa '+name+' khỏi giỏ'} onClick={control.remove}><Trash2 size={16}/></button>}
    </div>
  </div>;
}
