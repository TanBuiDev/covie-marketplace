'use client';
import React,{useEffect,useRef} from 'react';
import Link from 'next/link';
import { ShoppingBag, Store, Ticket } from 'lucide-react';
import { useStorefront } from '@/components/enterprise/StorefrontContext';
import { getCartItemLineTotal,formatVnd } from '@/lib/covie-api';
import {checkoutWithinLimits} from '@/lib/checkout-pricing';
import { CheckoutLine } from './CheckoutLine';
import styles from './checkout.module.css';

function Check({label, checked, mixed, change, disabled}: {label:string;checked:boolean;mixed?:boolean;change:(v:boolean)=>void;disabled?:boolean}) {
  const ref=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(ref.current)ref.current.indeterminate=Boolean(mixed)},[mixed]);
  return <input type="checkbox" ref={ref} className={styles.checkbox} aria-label={label} aria-checked={mixed?'mixed':checked} checked={checked} onChange={e=>change(e.target.checked)} disabled={disabled}/>;
}
export function useCartSelection(){
  const context=useStorefront();
  const {carts,cartSelectedIds,setCartSelectedIds}=context;
  const allIds=carts.flatMap(c=>c.items.filter(i=>i.available!==false).map(i=>i.id));
  const selected=allIds.filter(id=>cartSelectedIds===null||cartSelectedIds.includes(id));
  const set=new Set(selected);
  const quantity=carts.reduce((n,c)=>n+c.items.filter(i=>set.has(i.id)).reduce((s,i)=>s+i.quantity,0),0);
  const groups=carts.filter(c=>c.items.some(i=>set.has(i.id))).length;
  const total=carts.reduce((n,c)=>n+c.items.filter(i=>set.has(i.id)).reduce((s,i)=>s+getCartItemLineTotal(i),0),0);
  const update=(ids:string[],on:boolean)=>{const next=new Set(selected);ids.forEach(id=>{if(on)next.add(id);else next.delete(id)});setCartSelectedIds([...next])};
  return { ...context,allIds,selected,set,quantity,groups,total,update,valid:checkoutWithinLimits(carts.map(c=>c.items.filter(i=>set.has(i.id)).length).filter(n=>n>0)) };
}
export function CartSelectionPanel({onClose}: {onClose?:()=>void}) {
  const cart=useCartSelection();
  if(cart.isAuthLoading) return <p role="status" className={styles.panel}>Đang tải giỏ hàng…</p>;
  if(cart.cartError) return <div className={styles.alert} role="alert">{cart.cartError} <button className={styles.link} onClick={()=>void cart.refreshCarts()}>Thử lại</button></div>;
  if(!cart.user||cart.carts.length===0) return <div className={styles.panel+" py-10 text-center"}>
    <ShoppingBag className="mx-auto mb-3" size={36}/>
    <h2 className="mb-3 font-bold">{cart.user?'Giỏ hàng đang trống':'Đăng nhập để quản lý giỏ hàng'}</h2>
    <Link onClick={onClose} className={styles.secondary} href={cart.user?'/categories':'/login?next=/cart'}>{cart.user?'Tiếp tục mua sắm':'Đăng nhập'}</Link>
  </div>;
  return <div className={styles.shell+" "+styles.stack}>
    <div className={styles.panel}><label className={styles.checkLabel}>
      <Check label="Chọn tất cả sản phẩm" checked={cart.allIds.length>0&&cart.selected.length===cart.allIds.length} mixed={cart.selected.length>0&&cart.selected.length<cart.allIds.length} change={on=>cart.update(cart.allIds,on)} disabled={cart.isMutatingCart}/>
      Chọn tất cả ({cart.allIds.length})
    </label></div>
    {cart.carts.map(c=>{
      const ids=c.items.filter(i=>i.available!==false).map(i=>i.id), count=ids.filter(id=>cart.set.has(id)).length;
      const label=c.merchantName||c.locationName||'Cửa hàng';
      return <section className={styles.panel} key={c.id} data-cart-group={c.id}>
        <header className={styles.groupHead}><div className="flex items-start gap-2">
          <Check label={'Chọn sản phẩm tại '+label+(c.locationName?' - '+c.locationName:'')+(c.cartType==='SERVICE'?' - dịch vụ':'')} checked={ids.length>0&&count===ids.length} mixed={count>0&&count<ids.length} change={on=>cart.update(ids,on)} disabled={cart.isMutatingCart||ids.length===0}/>
          <div><h2 className={styles.title}><Store/>{label}</h2>
            {c.locationName&&c.locationName!==label&&<p className={styles.muted}>{c.locationName}</p>}
            <p className={styles.muted}>{c.cartType==='SERVICE'?'Dịch vụ':'Sản phẩm'} · {count}/{ids.length} đã chọn</p>
          </div>
        </div></header>
        {c.items.map(i=><CheckoutLine key={i.id} cart={c} item={i}
          selection={<Check label={'Chọn '+(i.itemName||'mặt hàng')+(i.variantName?' - '+i.variantName:'')} checked={cart.set.has(i.id)} change={on=>cart.update([i.id],on)} disabled={cart.isMutatingCart||i.available===false}/>}
          control={{busy:cart.isMutatingCart,update:q=>void cart.updateCartItemQuantity(c.id,i.id,q,c.version),remove:()=>void cart.removeCartItem(c.id,i.id,c.version)}}/>)}
        {c.merchantId && <Link className={styles.link+" flex items-center gap-2 pt-3"} href={'/deals?merchantId='+encodeURIComponent(c.merchantId)} onClick={onClose}><Ticket size={16}/> Ưu đãi của cửa hàng</Link>}
      </section>
    })}
  </div>;
}
export function CartSelectionSummary({onClose,drawer=false}:{onClose?:()=>void;drawer?:boolean}){
  const cart=useCartSelection();
  if(!cart.user||cart.isAuthLoading||cart.carts.length===0)return null;
  const href='/checkout?items='+encodeURIComponent(cart.selected.join(','));
  return <div className={styles.shell+" space-y-3"}>
    <div className={styles.amountRow}><span>Tạm tính ({cart.quantity} sản phẩm / dịch vụ)</span><strong className={styles.price}>{formatVnd(cart.total)}</strong></div>
    <p className={styles.muted}>{cart.groups?cart.groups+' nhóm đặt hàng độc lập':'Chọn sản phẩm để mua'} · Chưa gồm ưu đãi và phí giao nhận</p>
    {(cart.groups>0&&!cart.valid)&&<p className={styles.notice}>Chọn tối đa 20 nhóm, 50 dòng mỗi cửa hàng/chi nhánh và 100 dòng mỗi lần đặt.</p>}
    {cart.valid&&!cart.isMutatingCart&&!cart.cartError?<Link className={styles.primary} href={href} onClick={onClose}>Mua hàng ({cart.quantity})</Link>:<button className={styles.primary} disabled>Mua hàng ({cart.quantity})</button>}
    {drawer&&<Link className={styles.secondary} href="/cart" onClick={onClose}>Xem chi tiết giỏ hàng</Link>}
  </div>;
}
