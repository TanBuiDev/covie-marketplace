'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="vi">
      <body className="flex min-h-screen items-center justify-center bg-white p-6 text-[#111827]">
        <div
          data-testid="global-error"
          className="max-w-md rounded-2xl border border-[#E5E7EB] bg-[#F8F9FB] p-8 text-center"
        >
          <h2 className="text-[20px] font-bold">Đã xảy ra sự cố không mong muốn</h2>
          <p className="mt-2 text-[14px] text-[#6B7280]">
            Vui lòng thử tải lại trang để tiếp tục mua sắm trên CoVie.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            data-testid="global-error-retry-button"
            className="mt-5 inline-flex h-10 items-center rounded-full bg-[#111827] px-6 text-[13px] font-semibold text-white hover:bg-[#1F2937]"
          >
            Thử lại
          </button>
        </div>
      </body>
    </html>
  );
}
