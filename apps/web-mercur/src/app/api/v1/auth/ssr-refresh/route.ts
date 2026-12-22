import { refreshServerSession } from '@/lib/auth/ssr-refresh';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  return refreshServerSession(request);
}

export async function POST(request: Request) {
  return refreshServerSession(request);
}
