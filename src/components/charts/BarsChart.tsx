import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AXIS_STYLE, GRID_COLOR, seriesColor } from './palette'

export function BarsChart({
  data,
  xKey,
  series,
  height = 260,
  colors,
}: {
  data: Record<string, unknown>[]
  xKey: string
  series: { key: string; name: string }[]
  height?: number
  colors?: string[]
}) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 12, left: -16, bottom: 0 }} barGap={2} barCategoryGap="28%">
          <CartesianGrid stroke={GRID_COLOR} vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS_STYLE} tickLine={false} axisLine={{ stroke: '#E2E8E4' }} interval={0} />
          <YAxis tick={AXIS_STYLE} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: 'rgba(29,99,61,0.06)' }}
            contentStyle={{ borderRadius: 8, border: '1px solid #E2E8E4', fontSize: 12 }}
            labelStyle={{ fontWeight: 600, color: '#26352D' }}
          />
          {series.length > 1 && <Legend verticalAlign="top" align="left" height={30} iconType="circle" wrapperStyle={{ fontSize: 12 }} />}
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.name}
              fill={colors?.[i] ?? seriesColor(i)}
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
              stroke="#fff"
              strokeWidth={1}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
