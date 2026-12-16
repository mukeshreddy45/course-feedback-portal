"use client";

// Charts for the dashboards (Recharts). Colours come from the theme, so they
// work in light and dark mode.
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const axis = { stroke: "var(--subtle)", fontSize: 11, tickLine: false, axisLine: false } as const;
const tooltipStyle = {
  contentStyle: {
    background: "var(--surface-solid)",
    border: "1px solid var(--line-strong)",
    borderRadius: 12,
    fontSize: 12,
    color: "var(--ink)",
  },
  labelStyle: { color: "var(--muted)" },
  cursor: { fill: "var(--line)" },
};

export const METRIC_COLORS = {
  teaching: "#4F7CF7",
  content: "#14A38B",
  pace: "#A35CF0",
  overall: "#F26A21",
} as const;

const shortDate = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
};

export function WeeklyChart({ data }: { data: { week_start: string; avg_overall: number; responses: number }[] }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis dataKey="week_start" tickFormatter={shortDate} {...axis} />
          <YAxis yAxisId="rating" domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} {...axis} />
          <YAxis yAxisId="count" orientation="right" {...axis} />
          <Tooltip
            {...tooltipStyle}
            labelFormatter={(v) => `Week of ${shortDate(String(v))}`}
            formatter={(value, name) => (name === "Responses" ? [value, name] : [Number(value).toFixed(2), name])}
          />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <ReferenceLine yAxisId="rating" y={3} stroke="var(--danger)" strokeDasharray="4 4" strokeOpacity={0.5} />
          <Bar yAxisId="count" dataKey="responses" name="Responses" fill="var(--brand-dim)" radius={[6, 6, 0, 0]} barSize={22} />
          <Line yAxisId="rating" type="monotone" dataKey="avg_overall" name="Avg overall" stroke="var(--brand-ink)" strokeWidth={2.5} dot={{ r: 3, fill: "var(--surface-solid)", strokeWidth: 2 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

type MetricRow = { label: string; teaching: number | null; content: number | null; pace: number | null; overall: number | null };

export function MetricBars({ data, height = 280 }: { data: MetricRow[]; height?: number }) {
  return (
    <div className="w-full" style={{ height }}>
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis dataKey="label" {...axis} />
          <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} {...axis} />
          <Tooltip {...tooltipStyle} formatter={(value, name) => [value === null ? "—" : Number(value).toFixed(2), name]} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <ReferenceLine y={3} stroke="var(--danger)" strokeDasharray="4 4" strokeOpacity={0.5} />
          <Bar dataKey="teaching" name="Teaching" fill={METRIC_COLORS.teaching} radius={[4, 4, 0, 0]} />
          <Bar dataKey="content" name="Content" fill={METRIC_COLORS.content} radius={[4, 4, 0, 0]} />
          <Bar dataKey="pace" name="Pace" fill={METRIC_COLORS.pace} radius={[4, 4, 0, 0]} />
          <Bar dataKey="overall" name="Overall" fill={METRIC_COLORS.overall} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function TrendChart({ data }: { data: (MetricRow & { week_start: string })[] }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis dataKey="week_start" tickFormatter={shortDate} {...axis} />
          <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} {...axis} />
          <Tooltip {...tooltipStyle} labelFormatter={(v) => `Week of ${shortDate(String(v))}`} formatter={(value, name) => [Number(value).toFixed(2), name]} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <ReferenceLine y={3} stroke="var(--danger)" strokeDasharray="4 4" strokeOpacity={0.5} />
          <Line type="monotone" dataKey="teaching" name="Teaching" stroke={METRIC_COLORS.teaching} strokeWidth={2} dot={{ r: 2 }} />
          <Line type="monotone" dataKey="content" name="Content" stroke={METRIC_COLORS.content} strokeWidth={2} dot={{ r: 2 }} />
          <Line type="monotone" dataKey="pace" name="Pace" stroke={METRIC_COLORS.pace} strokeWidth={2} dot={{ r: 2 }} />
          <Line type="monotone" dataKey="overall" name="Overall" stroke={METRIC_COLORS.overall} strokeWidth={2.5} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
