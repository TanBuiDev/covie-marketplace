import * as React from 'react';
import Link from 'next/link';
import { IconTrendingUp, IconTrendingDown, IconMinus } from '@tabler/icons-react';
import { Card, CardContent } from './ui/card';
import { cn } from '@/lib/utils';

/** Ported from OrbynAdmin src/components/stat-card.tsx (MIT) */
export interface AdminStatItem {
  label: string;
  value: string;
  badgeText?: string;
  trend?: 'up' | 'down' | 'neutral';
  hint: string;
  href?: string;
}

export function StatCard({ stat }: { stat: AdminStatItem }) {
  const inner = (
    <Card className={cn(stat.href && 'transition-colors hover:border-foreground/25')}>
      <CardContent className="space-y-2.5">
        <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
        <div className="flex items-end justify-between gap-2">
          <span className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">
            {stat.value}
          </span>
          {stat.badgeText && (
            <span
              className={cn(
                'flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
                stat.trend === 'up' &&
                  'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
                stat.trend === 'down' && 'bg-rose-500/10 text-rose-600 dark:text-rose-400',
                (!stat.trend || stat.trend === 'neutral') &&
                  'bg-muted text-muted-foreground'
              )}
            >
              {stat.trend === 'up' && <IconTrendingUp className="size-3.5" />}
              {stat.trend === 'down' && <IconTrendingDown className="size-3.5" />}
              {(!stat.trend || stat.trend === 'neutral') && <IconMinus className="size-3.5" />}
              {stat.badgeText}
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{stat.hint}</p>
      </CardContent>
    </Card>
  );

  if (stat.href) {
    return (
      <Link href={stat.href} className="block focus-visible:outline-none">
        {inner}
      </Link>
    );
  }
  return inner;
}
