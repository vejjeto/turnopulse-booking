"use client";

import type { DailyAnalyticsPoint } from "@/core/booking";
import { formatUtcDateLabel } from "@/core/format";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useUiStore } from "./providers";

interface AnalyticsChartProps {
  series: DailyAnalyticsPoint[];
}

export function AnalyticsChart({ series }: AnalyticsChartProps) {
  const locale = useUiStore((s) => s.locale);
  const theme = useUiStore((s) => s.theme);

  const chartData = series.map((item) => ({
    label: formatUtcDateLabel(item.date, locale),
    revenueUsd: Math.round(item.revenueCents) / 100,
    depositsUsd: Math.round(item.depositsCents) / 100,
    occupancyPct: item.occupancyPct,
    appointments: item.appointments,
  }));

  const isDark = theme === "dark";
  const gridColor = isDark ? "#27272a" : "#e4e4e7";
  const axisColor = isDark ? "#a1a1aa" : "#71717a";

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart
          data={chartData}
          margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
        >
          <CartesianGrid
            strokeDasharray="3 3"
            stroke={gridColor}
            vertical={false}
          />
          <XAxis
            dataKey="label"
            stroke={axisColor}
            fontSize={12}
            tickLine={false}
            axisLine={false}
          />
          <YAxis
            yAxisId="left"
            stroke={axisColor}
            fontSize={12}
            tickLine={false}
            axisLine={false}
            tickFormatter={(val: number) => `$${val}`}
          />
          <YAxis
            yAxisId="right"
            orientation="right"
            stroke={axisColor}
            fontSize={12}
            tickLine={false}
            axisLine={false}
            domain={[0, 100]}
            tickFormatter={(val: number) => `${val}%`}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: isDark ? "#18181b" : "#ffffff",
              borderColor: isDark ? "#27272a" : "#e4e4e7",
              borderRadius: "12px",
              color: isDark ? "#f4f4f5" : "#18181b",
              fontSize: "12px",
            }}
          />
          <Bar
            yAxisId="left"
            dataKey="revenueUsd"
            name={
              locale === "es"
                ? "Ingreso Proyectado ($)"
                : "Projected Revenue ($)"
            }
            fill="#6366f1"
            radius={[6, 6, 0, 0]}
            maxBarSize={42}
          />
          <Bar
            yAxisId="left"
            dataKey="depositsUsd"
            name={locale === "es" ? "Anticipos ($)" : "Deposits ($)"}
            fill="#10b981"
            radius={[6, 6, 0, 0]}
            maxBarSize={42}
          />
          <Line
            yAxisId="right"
            type="monotone"
            dataKey="occupancyPct"
            name={locale === "es" ? "Ocupación (%)" : "Occupancy (%)"}
            stroke="#f59e0b"
            strokeWidth={2.5}
            dot={{ r: 4, fill: "#f59e0b" }}
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
