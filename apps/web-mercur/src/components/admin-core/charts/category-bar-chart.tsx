'use client';

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '../ui/chart';

/** Ported from OrbynAdmin src/components/charts/category-bar-chart.tsx (MIT) */
export interface CategoryBarDatum {
  category: string;
  value: number;
}

const config = {
  value: { label: 'Số lượng', color: 'var(--chart-1)' },
} satisfies ChartConfig;

export function CategoryBarChart({
  data,
  unitSuffix = '',
}: {
  data: CategoryBarDatum[];
  unitSuffix?: string;
}) {
  return (
    <ChartContainer config={config} className="aspect-auto h-[260px] w-full">
      <BarChart data={data} layout="vertical" margin={{ left: 8, right: 16, top: 4, bottom: 4 }}>
        <CartesianGrid horizontal={false} strokeDasharray="3 3" />
        <XAxis type="number" tickLine={false} axisLine={false} hide />
        <YAxis
          type="category"
          dataKey="category"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          width={110}
        />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              formatter={(v) => `${Number(v).toLocaleString('vi-VN')}${unitSuffix}`}
            />
          }
        />
        <Bar dataKey="value" fill="var(--chart-1)" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ChartContainer>
  );
}
