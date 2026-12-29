'use client';
import { ShoppingBag } from 'lucide-react';
import { AccessibleDialog } from './AccessibleDialog';
import { useStorefront } from './StorefrontContext';
import { CartSelectionPanel, CartSelectionSummary } from '@/components/checkout/CartSelectionPanel';

export function CartDrawer(){
  const {isCartOpen,closeCart,user,carts}=useStorefront();
  return <AccessibleDialog open={isCartOpen} onClose={closeCart} title="Giỏ hàng của bạn" icon={<ShoppingBag className="h-5 w-5" />} maxWidthClass="max-w-[530px]" testId="enterprise-cart-drawer"
    footer={user&&carts.length>0?<CartSelectionSummary drawer onClose={closeCart}/>:undefined}>
    <CartSelectionPanel onClose={closeCart}/>
  </AccessibleDialog>;
}
