import { ArrowRight, Camera, Map as MapIcon, RefreshCw, WifiOff, Workflow } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { CircleMarker, MapContainer, Polygon, Popup, TileLayer, Tooltip as LTooltip, useMap } from 'react-leaflet'
import { Link } from 'react-router'
import { RiskBadge } from '@/components/common/Badges'
import { Button } from '@/components/ui/button'
import { RISK_LEVELS, RISK_META } from '@/config/constants'
import { useOnlineStatus } from '@/hooks/useMediaQuery'
import type { Farm, Plot, StationSnapshot } from '@/types'
import { cn } from '@/utils/cn'
import { formatDateTime, formatRelative } from '@/utils/date'

export function StationPopupCard({ snap, compact }: { snap: StationSnapshot; compact?: boolean }) {
  const s = snap.station
  return (
    <div className={cn('min-w-[220px] text-[13px]', compact && 'min-w-0')}>
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-foreground">{s.name}</p>
          <p className="text-xs text-muted-foreground">
            {s.code} · {snap.plot?.name}
          </p>
        </div>
        <RiskBadge level={snap.riskLevel} />
      </div>
      <dl className="space-y-1 text-xs">
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Số rầy ảnh mới nhất</dt>
          <dd className="tabular font-semibold text-foreground">{snap.hasCurrentData === false ? 'Chưa có dữ liệu' : `${snap.latestCount} con`}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Thời gian chụp</dt>
          <dd className="font-medium text-foreground">{formatDateTime(s.lastCaptureAt)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-muted-foreground">Đồng bộ gần nhất</dt>
          <dd className="font-medium text-foreground">{s.lastSyncAt ? formatRelative(s.lastSyncAt) : 'Chưa đồng bộ'}</dd>
        </div>
      </dl>
      <Link
        to={`/stations/${s.id}`}
        className="mt-3 flex items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium !text-white hover:bg-primary/90"
      >
        Xem chi tiết <ArrowRight className="size-3.5" />
      </Link>
    </div>
  )
}

function FitBounds({ points }: { points: [number, number][] }) {
  const map = useMap()
  useEffect(() => {
    if (points.length === 0) return
    if (points.length === 1) map.setView(points[0] ?? [20.7, 105.33], 16)
    else map.fitBounds(points, { padding: [30, 30], maxZoom: 18 })
  }, [map, points])
  return null
}

function LeafletMap({ snaps, plots, onTileError }: { snaps: StationSnapshot[]; plots: Plot[]; onTileError: () => void }) {
  const points = useMemo<[number, number][]>(() => {
    const pts: [number, number][] = snaps.map((x) => [x.station.location.lat, x.station.location.lng])
    plots.forEach((p) => p.boundary.forEach((b) => pts.push([b.lat, b.lng])))
    return pts
  }, [snaps, plots])
  const [errors, setErrors] = useState(0)
  useEffect(() => {
    if (errors >= 4) onTileError()
  }, [errors, onTileError])
  return (
    <MapContainer center={[20.7047, 105.3288]} zoom={16} scrollWheelZoom={false} className="h-full w-full" attributionControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
        eventHandlers={{ tileerror: () => setErrors((e) => e + 1) }}
      />
      <FitBounds points={points} />
      {plots
        .filter((p) => p.boundary.length > 2)
        .map((p) => (
          <Polygon
            key={p.id}
            positions={p.boundary.map((b) => [b.lat, b.lng] as [number, number])}
            pathOptions={{ color: '#1D633D', weight: 1.5, fillColor: '#87B85A', fillOpacity: 0.18, dashArray: '4 4' }}
          >
            <LTooltip direction="top" sticky>
              {p.name}
            </LTooltip>
          </Polygon>
        ))}
      {snaps.map((x) => (
        <CircleMarker
          key={x.station.id}
          center={[x.station.location.lat, x.station.location.lng]}
          radius={x.riskLevel === 'CRITICAL' ? 13 : 11}
          pathOptions={{ color: '#ffffff', weight: 3, fillColor: RISK_META[x.riskLevel].color, fillOpacity: 1 }}
        >
          <LTooltip direction="top" offset={[0, -10]}>
            {x.station.code} · {x.hasCurrentData === false ? 'chưa có dữ liệu' : `${x.latestCount} con`} · {RISK_META[x.riskLevel].label}
          </LTooltip>
          <Popup>
            <StationPopupCard snap={x} />
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}

/** Sơ đồ vùng trồng minh họa — phương án dự phòng khi không có kết nối bản đồ trực tuyến. */
export function SchematicMap({ snaps, plots, farm }: { snaps: StationSnapshot[]; plots: Plot[]; farm?: Farm }) {
  const [selected, setSelected] = useState<string | null>(snaps.find((s) => s.riskLevel === 'CRITICAL')?.station.id ?? null)
  const sel = snaps.find((s) => s.station.id === selected)
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#eef4ea]">
      <svg viewBox="0 0 1000 600" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <pattern id="rows" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="11" cy="11" r="6" fill="#7fb069" opacity="0.55" />
          </pattern>
        </defs>
        <rect width="1000" height="600" fill="#eef4ea" />
        <path d="M0 520 C200 480 380 560 560 520 S880 470 1000 500 V600 H0Z" fill="#cfe3f0" />
        <path d="M-10 70 C250 40 520 110 1010 60" stroke="#d6cdb6" strokeWidth="16" fill="none" />
        <text x="24" y="58" fontSize="14" fill="#8a7f63">Đường liên xã</text>
        <text x="24" y="575" fontSize="14" fill="#4f7c98">Suối</text>
      </svg>
      {plots.flatMap((p) => (p.schematic ? [{ ...p, schematic: p.schematic }] : [])).map((p) => (
        <div
          key={p.id}
          className="absolute rounded-xl border-2 border-dashed border-primary/45"
          style={{
            left: `${p.schematic.x * 100}%`,
            top: `${p.schematic.y * 100}%`,
            width: `${p.schematic.w * 100}%`,
            height: `${p.schematic.h * 100}%`,
            backgroundImage:
              'radial-gradient(circle at 50% 50%, rgba(56,138,78,0.55) 0 5px, transparent 6px)',
            backgroundSize: '20px 20px',
            backgroundColor: 'rgba(135,184,90,0.15)',
          }}
        >
          <span className="absolute top-2 left-2 rounded bg-card/90 px-1.5 py-0.5 text-[11px] font-semibold text-primary shadow-xs">
            {p.name} · {p.areaHa.toLocaleString('vi-VN')} ha
          </span>
        </div>
      ))}
      {snaps.flatMap((x) => (x.station.schematic ? [{ ...x, pos: x.station.schematic }] : [])).map((x) => (
        <button
          key={x.station.id}
          type="button"
          onClick={() => setSelected(x.station.id)}
          className={cn(
            'absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center focus-visible:outline-none',
            selected === x.station.id && 'z-10',
          )}
          style={{ left: `${x.pos.x * 100}%`, top: `${x.pos.y * 100}%` }}
          aria-label={`${x.station.code}: ${x.hasCurrentData === false ? 'chưa có dữ liệu' : `${x.latestCount} con`}, ${RISK_META[x.riskLevel].label}`}
        >
          {x.riskLevel === 'CRITICAL' && (
            <span className="absolute top-0 size-8 animate-ping rounded-full opacity-40" style={{ backgroundColor: RISK_META[x.riskLevel].color }} />
          )}
          <span
            className={cn('relative flex size-8 items-center justify-center rounded-full border-[3px] border-white text-[11px] font-bold text-white shadow-md', selected === x.station.id && 'ring-2 ring-foreground/60')}
            style={{ backgroundColor: RISK_META[x.riskLevel].color }}
          >
            {x.hasCurrentData === false ? '–' : x.latestCount}
          </span>
          <span className="mt-1 rounded bg-card px-1.5 text-[11px] font-semibold shadow-xs">{x.station.code}</span>
        </button>
      ))}
      {sel && (
        <div className="absolute right-3 bottom-3 z-20 w-[250px] rounded-xl border bg-card p-3 shadow-lg">
          <StationPopupCard snap={sel} compact />
        </div>
      )}
      {farm && (
        <span className="absolute top-3 left-3 rounded-md bg-card/90 px-2 py-1 text-xs font-semibold shadow-xs">{farm.name}</span>
      )}
    </div>
  )
}

export function MapLegend({ className }: { className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground', className)}>
      {RISK_LEVELS.map((l) => (
        <span key={l} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ backgroundColor: RISK_META[l].color }} />
          {RISK_META[l].label}
        </span>
      ))}
    </div>
  )
}

/**
 * Bản đồ giám sát: Leaflet (OpenStreetMap) khi có mạng; tự chuyển sang sơ đồ minh họa
 * khi mất kết nối hoặc không tải được nền bản đồ. Người dùng cũng có thể chuyển tay.
 */
export function MonitoringMap({
  snaps,
  plots,
  farm,
  className,
}: {
  snaps: StationSnapshot[]
  plots: Plot[]
  farm?: Farm
  className?: string
}) {
  const online = useOnlineStatus()
  const [mode, setMode] = useState<'map' | 'schematic'>('map')
  const [tileFailed, setTileFailed] = useState(false)
  const effective = !online || tileFailed ? 'schematic' : mode
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <MapLegend />
        <div className="flex items-center gap-1 rounded-lg bg-muted p-0.5">
          <Button
            size="sm"
            variant={effective === 'map' ? 'outline' : 'ghost'}
            className="h-7"
            disabled={!online}
            onClick={() => {
              setTileFailed(false)
              setMode('map')
            }}
          >
            <MapIcon /> Bản đồ
          </Button>
          <Button size="sm" variant={effective === 'schematic' ? 'outline' : 'ghost'} className="h-7" onClick={() => setMode('schematic')}>
            <Workflow /> Sơ đồ
          </Button>
        </div>
      </div>
      <div className="relative min-h-[320px] flex-1 overflow-hidden rounded-lg border">
        {effective === 'map' ? (
          <LeafletMap snaps={snaps} plots={plots} onTileError={() => setTileFailed(true)} />
        ) : (
          <SchematicMap snaps={snaps} plots={plots} farm={farm} />
        )}
        {(tileFailed || !online) && (
          <div className="absolute top-3 right-3 z-[500] flex items-center gap-2 rounded-md bg-card/95 px-2.5 py-1.5 text-xs shadow-sm">
            <WifiOff className="size-3.5 text-warning" /> Không có kết nối bản đồ — đang dùng sơ đồ minh họa
            {online && (
              <button type="button" className="text-primary" onClick={() => setTileFailed(false)} aria-label="Thử lại bản đồ">
                <RefreshCw className="size-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <Camera className="size-3" /> Màu điểm trạm theo mức cảnh báo của ảnh mới nhất trên tấm bẫy hiện tại. Tọa độ là dữ liệu demo.
      </p>
    </div>
  )
}
