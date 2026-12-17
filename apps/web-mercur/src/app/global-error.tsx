'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="vi">
      <body className="flex min-h-screen items-center justify-center bg-[#FAF8F4] p-6 text-[#252824]">
        <div
          data-testid="global-error"
          className="max-w-md rounded-2xl border border-[#DEDAD1] bg-white p-8 text-center shadow-sm"
        >
          <h2 className="text-[20px] font-semibold text-[#252824]">Đã xảy ra sự cố không mong muốn</h2>
          <p className="mt-2 text-[14px] text-[#555C54]">
            Vui lòng thử tải lại trang để tiếp tục mua sắm trên CoVie.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            data-testid="global-error-retry-button"
            className="mt-5 inline-flex h-10 items-center rounded-full bg-[#047857] px-6 text-[13px] font-semibold text-white hover:bg-[#065F46]"
          >
            Thử lại
          </button>
        </div>
      </body>
    </html>
  );
}
