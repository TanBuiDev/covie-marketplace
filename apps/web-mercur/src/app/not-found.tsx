import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mercur-container flex min-h-[55vh] flex-col items-center justify-center py-16 text-center">
      <span className="rounded-full border border-[#C3E2CB] bg-[#E6F3EB] px-3 py-1 text-[12px] font-semibold text-[#065F46]">
        404
      </span>
      <h1 className="mt-4 text-[28px] font-semibold tracking-[-0.02em] text-[#252824]">
        Không tìm thấy trang bạn yêu cầu
      </h1>
      <p className="mt-2 max-w-md text-[14px] text-[#555C54]">
        Đường dẫn có thể đã thay đổi hoặc sản phẩm hiện không còn mở bán.
      </p>
      <Link
        href="/"
        className="covie-btn-primary mt-6 inline-flex h-11 items-center rounded-full bg-[#047857] px-6 text-[14px] font-semibold text-white transition-colors duration-150 hover:bg-[#065F46] active:bg-[#064E3B]"
      >
        Về trang chủ CoVie
      </Link>
    </main>
  );
}
