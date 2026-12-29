'use client';
import {CartSelectionPanel,CartSelectionSummary} from '@/components/checkout/CartSelectionPanel';
import {useStorefront} from '@/components/enterprise/StorefrontContext';
import styles from '@/components/checkout/checkout.module.css';

export default function CartPage(){
  const {user,carts}=useStorefront();
  return <main id="main-content" className={'mercur-container py-6 sm:py-8 '+styles.shell}>
    <h1 className={styles.heading}>Giỏ hàng của bạn</h1>
    <p className={styles.muted}>Chọn những mặt hàng muốn mua. Mỗi chi nhánh xử lý đơn hàng độc lập.</p>
    <div className={user&&carts.length?styles.layout:'mt-5'}>
      <CartSelectionPanel/>
      {user&&carts.length>0&&<aside className={styles.panel+' '+styles.summary}><h2 className={styles.title+' mb-4'}>Tóm tắt giỏ hàng</h2><CartSelectionSummary/></aside>}
    </div>
  </main>;
}
