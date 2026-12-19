import { CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { RISK_META } from '@/config/constants'
import type { RiskLevel } from '@/types'
import { AXIS_STYLE, GRID_COLOR, seriesColor } from './palette'

export interface TrendSeriesDef {
  key: string
  name: string
  colorIndex: number
}

interface TooltipEntry {
  dataKey?: string | number
  name?: string | number
  value?: number | string | null
  color?: string
}

function TrendTooltip({ active, payload, label, unit }: { active?: boolean; payload?: TooltipEntry[]; label?: string; unit: string }) {
  if (!active || !payload?.length) return null
  return (
    <div className="min-w-40 rounded-lg border bg-card px-3 py-2 text-xs shadow-md">
      <p className="mb-1.5 font-semibold text-foreground">{label}</p>
      {payload.map((p) => (
        <div key={String(p.dataKey)} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-0.5 w-3 rounded" style={{ backgroundColor: p.color }} />
            {p.name}
          </span>
          <span className="tabular font-semibold text-foreground">{p.value == null ? 'Không có ảnh' : `${p.value} ${unit}`}</span>
        </div>
      ))}
    </div>
  )
}

/**
 * Biểu đồ đường số lượng rầy theo kỳ, kèm đường ngưỡng cảnh báo (nét đứt, có nhãn chữ).
 */
export function TrendChart({
  data,
  series,
  xKey = 'label',
  thresholds = [],
  height = 300,
  unit = 'con',
}: {
  data: Record<string, unknown>[]
  series: TrendSeriesDef[]
  xKey?: string
  thresholds?: { level: RiskLevel; minCount: number; label: string }[]
  height?: number
  unit?: string
}) {
  const maxVal = Math.max(
    0,
    ...data.flatMap((d) => series.map((s) => (typeof d[s.key] === 'number' ? (d[s.key] as number) : 0))),
  )
  const visibleThresholds = thresholds.filter((t) => t.minCount <= Math.max(maxVal + 2, 4))
  const yMax = Math.max(maxVal, ...visibleThresholds.map((t) => t.minCount)) + 1
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 116, left: -12, bottom: 0 }}>
          <CartesianGrid stroke={GRID_COLOR} vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS_STYLE} tickLine={false} axisLine={{ stroke: '#E2E8E4' }} minTickGap={18} />
          <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} allowDecimals={false} domain={[0, yMax]} />
          <Tooltip content={<TrendTooltip unit={unit} />} cursor={{ stroke: '#94a3b8', strokeDasharray: '3 3' }} />
          {series.length > 1 && (
            <Legend verticalAlign="top" align="left" height={30} iconType="plainline" wrapperStyle={{ fontSize: 12, color: '#26352D', paddingLeft: 12 }} />
          )}
          {visibleThresholds.map((t) => (
            <ReferenceLine
              key={t.level}
              y={t.minCount}
              stroke={RISK_META[t.level].color}
              strokeDasharray="5 4"
              strokeOpacity={0.85}
              ifOverflow="extendDomain"
              label={{
                value: `${t.label} ≥ ${t.minCount}`,
                position: 'right',
                fill: RISK_META[t.level].text,
                fontSize: 11,
                fontWeight: 600,
              }}
            />
          ))}
          {series.map((s) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.name}
              stroke={seriesColor(s.colorIndex)}
              strokeWidth={2}
              dot={{ r: 3, strokeWidth: 2, fill: '#fff' }}
              activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff' }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
