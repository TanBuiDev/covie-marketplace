import Link from 'next/link';
import { IconShieldLock, IconArrowLeft, IconBuildingStore } from '@tabler/icons-react';

export default function ForbiddenPage() {
  return (
    <div
      data-testid="admin-forbidden"
      className="flex min-h-svh w-full items-center justify-center bg-[#FAF7F2] px-4 py-12 text-[#1A1614] dark:bg-[#141210] dark:text-[#F5F0E8]"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E5DEC9] bg-white p-6 text-center shadow-sm dark:border-[#2E2924] dark:bg-[#1E1B18]">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-950/50 dark:text-red-400">
          <IconShieldLock className="size-6" />
        </div>
        <h1 className="text-xl font-semibold tracking-tight">
          Không có quyền truy cập (403)
        </h1>
        <p className="mt-2 text-sm text-[#5C544B] dark:text-[#A89F94]">
          Tài khoản hiện tại không có vai trò Quản trị viên (ADMIN) để truy cập CoVie Admin Console.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#166534] px-4 text-sm font-medium text-white transition hover:bg-[#14532D]"
          >
            <IconArrowLeft className="size-4" /> Về chợ CoVie
          </Link>
          <Link
            href="/seller"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#D8CEBC] bg-transparent px-4 text-sm font-medium transition hover:bg-[#F3EDE2] dark:border-[#3A342E] dark:hover:bg-[#2A2520]"
          >
            <IconBuildingStore className="size-4" /> Kênh người bán
          </Link>
        </div>
      </div>
    </div>
  );
}
