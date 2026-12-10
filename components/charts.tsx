"use client";
import { Bar, BarChart, Cell, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

const config = { count: { label: "Applications", color: "var(--chart-1)" } } satisfies ChartConfig;

/** Vertical bars with value labels; the highlighted bar (today / this week) uses the accent colour. */
export function ColumnChart({ data, highlight, label }: { data: { label: string; count: number }[]; highlight?: number; label: string }) {
  return (
    <figure>
      <ChartContainer config={config} className="aspect-auto h-40 w-full">
        <BarChart data={data} margin={{ top: 18, left: 0, right: 0, bottom: 0 }} accessibilityLayer>
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={6} fontSize={12} interval={0} />
          <ChartTooltip cursor={false} content={<ChartTooltipContent hideIndicator />} />
          <Bar dataKey="count" radius={4} maxBarSize={28} minPointSize={3}>
            {data.map((_, i) => <Cell key={i} fill={i === highlight ? "var(--chart-2)" : "var(--color-count)"} />)}
            <LabelList dataKey="count" position="top" fontSize={12} className="fill-foreground" formatter={(v: unknown) => (Number(v) ? String(v) : "")} />
          </Bar>
        </BarChart>
      </ChartContainer>
      <figcaption className="sr-only">{label}: {data.map((d) => `${d.label} ${d.count}`).join(", ")}</figcaption>
    </figure>
  );
}

/** Horizontal bars for categories such as status or source. */
export function RowChart({ data, label }: { data: { label: string; count: number }[]; label: string }) {
  return (
    <figure>
      <ChartContainer config={config} className="aspect-auto w-full" style={{ height: Math.max(80, data.length * 26) }}>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 28, top: 0, bottom: 0 }} accessibilityLayer>
          <YAxis dataKey="label" type="category" tickLine={false} axisLine={false} width={96} fontSize={12} />
          <XAxis type="number" hide />
          <ChartTooltip cursor={false} content={<ChartTooltipContent hideIndicator />} />
          <Bar dataKey="count" fill="var(--color-count)" radius={3} maxBarSize={14} minPointSize={2}>
            <LabelList dataKey="count" position="right" fontSize={12} className="fill-foreground" />
          </Bar>
        </BarChart>
      </ChartContainer>
      <figcaption className="sr-only">{label}: {data.map((d) => `${d.label} ${d.count}`).join(", ")}</figcaption>
    </figure>
  );
}
