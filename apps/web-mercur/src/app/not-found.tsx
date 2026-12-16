import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="mercur-container flex min-h-[55vh] flex-col items-center justify-center py-16 text-center">
      <span className="rounded-full bg-[#ECFDF5] px-3 py-1 text-[12px] font-bold text-[#047857]">
        404
      </span>
      <h1 className="mt-4 text-[30px] font-extrabold tracking-[-0.03em] text-[#111827]">
        Không tìm thấy trang bạn yêu cầu
      </h1>
      <p className="mt-2 max-w-md text-[14px] text-[#6B7280]">
        Đường dẫn có thể đã thay đổi hoặc sản phẩm hiện không còn mở bán.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex h-11 items-center rounded-full bg-[#111827] px-6 text-[14px] font-semibold text-white hover:bg-[#1F2937]"
      >
        Về trang chủ CoVie
      </Link>
    </main>
  );
}
