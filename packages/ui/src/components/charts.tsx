'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn } from '../lib/utils';

const chartColors = [
  'hsl(var(--primary))',
  'hsl(var(--accent))',
  'hsl(var(--success))',
  'hsl(var(--warning))',
];

export interface ChartContainerProps {
  children: React.ReactNode;
  className?: string;
  height?: number;
}

export function ChartContainer({ children, className, height = 300 }: ChartContainerProps) {
  return (
    <div className={cn('w-full', className)} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        {children as React.ReactElement}
      </ResponsiveContainer>
    </div>
  );
}

export function SimpleBarChart({
  data,
  dataKey,
  xKey,
}: {
  data: Record<string, unknown>[];
  dataKey: string;
  xKey: string;
}) {
  return (
    <ChartContainer>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
        <XAxis dataKey={xKey} className="text-xs" />
        <YAxis className="text-xs" />
        <Tooltip />
        <Bar dataKey={dataKey} fill={chartColors[0]} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartContainer>
  );
}

export function SimpleLineChart({
  data,
  dataKey,
  xKey,
}: {
  data: Record<string, unknown>[];
  dataKey: string;
  xKey: string;
}) {
  return (
    <ChartContainer>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
        <XAxis dataKey={xKey} />
        <YAxis />
        <Tooltip />
        <Line type="monotone" dataKey={dataKey} stroke={chartColors[0]} strokeWidth={2} dot={false} />
      </LineChart>
    </ChartContainer>
  );
}

export function SimpleAreaChart({
  data,
  dataKey,
  xKey,
}: {
  data: Record<string, unknown>[];
  dataKey: string;
  xKey: string;
}) {
  return (
    <ChartContainer>
      <AreaChart data={data}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey={xKey} />
        <YAxis />
        <Tooltip />
        <Area type="monotone" dataKey={dataKey} stroke={chartColors[0]} fill={chartColors[0]} fillOpacity={0.2} />
      </AreaChart>
    </ChartContainer>
  );
}

export function SimplePieChart({ data }: { data: { name: string; value: number }[] }) {
  return (
    <ChartContainer>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80}>
          {data.map((_, i) => (
            <Cell key={i} fill={chartColors[i % chartColors.length]} />
          ))}
        </Pie>
        <Tooltip />
      </PieChart>
    </ChartContainer>
  );
}

export { Area, AreaChart, Bar, BarChart, Line, LineChart, Pie, PieChart, XAxis, YAxis };
