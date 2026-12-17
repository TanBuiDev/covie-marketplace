'use client';

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '../ui/chart';

/** Ported from OrbynAdmin src/components/charts/revenue-area-chart.tsx (MIT) */
export interface RevenueSeriesPoint {
  label: string;
  gmv: number;
  orders: number;
}

const config = {
  gmv: { label: 'GMV hợp lệ (nghìn ₫)', color: 'var(--chart-1)' },
  orders: { label: 'Đơn tạo mới (đơn)', color: 'var(--chart-2)' },
} satisfies ChartConfig;

export function RevenueAreaChart({
  data,
  metric = 'gmv',
}: {
  data: RevenueSeriesPoint[];
  metric?: 'gmv' | 'orders';
}) {
  const isOrders = metric === 'orders';

  return (
    <ChartContainer config={config} className="aspect-auto h-[260px] w-full">
      <AreaChart data={data} margin={{ left: 4, right: 8, top: 8, bottom: 0 }}>
        <defs>
          <linearGradient id="covieFillGmv" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0.02} />
          </linearGradient>
          <linearGradient id="covieFillOrders" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.32} />
            <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0.02} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="label"
          tickLine={false}
          axisLine={false}
          tickMargin={10}
          minTickGap={24}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          width={54}
          allowDecimals={false}
          tickFormatter={(v) =>
            isOrders
              ? `${Number(v).toLocaleString('vi-VN')}`
              : `${Number(v).toLocaleString('vi-VN')}k`
          }
        />
        <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="dot" />} />
        <Area
          dataKey={isOrders ? 'orders' : 'gmv'}
          type="monotone"
          fill={isOrders ? 'url(#covieFillOrders)' : 'url(#covieFillGmv)'}
          stroke={isOrders ? 'var(--chart-2)' : 'var(--chart-1)'}
          strokeWidth={2}
        />
      </AreaChart>
    </ChartContainer>
  );
}
