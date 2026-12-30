import Link from 'next/link';
import styles from './checkout.module.css';

export function CheckoutProgress({title, message, receiptLink, showOrdersLink, onOrdersClick}: {
  title: string; message?: string; receiptLink?: string; showOrdersLink?: boolean; onOrdersClick?: () => void;
}) {
  return <main id="main-content" className={'mercur-container py-6 sm:py-8 '+styles.shell+' '+styles.progressShell}>
    <section data-testid="checkout-transaction-status" className={styles.panel+' '+styles.progressPanel}>
      <h1 className={styles.heading} role="status">{title}</h1>
      {message && <p className={styles.muted}>{message}</p>}
      {receiptLink && <Link href={receiptLink} className={styles.primary}>Xem đơn hàng vừa đặt</Link>}
      {(receiptLink||showOrdersLink) && <Link href="/orders" className={styles.link} onClick={onOrdersClick}>Xem đơn hàng của tôi</Link>}
    </section>
  </main>;
}
