import type { PlotService } from '../contracts'
import { ApiError, type Plot, type PlotInput } from '@/types'
import { normalizeText } from '@/utils/format'
import { uid } from '@/utils/random'
import { currentUser, db, handle, notFound, nowIso, requirePermission } from './core'

function assertCode(input: PlotInput, exceptId?: string) {
  if (
    db
      .read()
      .plots.some((p) => p.id !== exceptId && p.farmId === input.farmId && normalizeText(p.code) === normalizeText(input.code))
  )
    throw new ApiError('CONFLICT', 'Mã lô đã tồn tại trong vườn.', 409, { code: 'Mã lô đã tồn tại trong vườn' })
}

function apply(p: Plot, input: PlotInput) {
  p.farmId = input.farmId
  p.code = input.code.trim().toUpperCase()
  p.name = input.name.trim()
  p.areaHa = input.areaHa
  p.variety = input.variety.trim()
  p.plantingYear = input.plantingYear
  p.treeCount = input.treeCount
  p.note = input.note
  p.updatedAt = nowIso()
}

export const mockPlotService: PlotService = {
  list: (farmId) =>
    handle(() => {
      currentUser()
      return db
        .read()
        .plots.filter((p) => !farmId || p.farmId === farmId)
        .sort((a, b) => a.code.localeCompare(b.code))
    }),

  get: (id) =>
    handle(() => {
      currentUser()
      return db.read().plots.find((p) => p.id === id) ?? notFound('lô sản xuất')
    }),

  create: (input) =>
    handle(() => {
      requirePermission('farm:write')
      assertCode(input)
      return db.write((d) => {
        const farm = d.farms.find((f) => f.id === input.farmId) ?? notFound('vườn')
        const siblings = d.plots.filter((p) => p.farmId === farm.id).length
        const now = nowIso()
        const plot: Plot = {
          id: uid('plot'),
          farmId: farm.id,
          code: '',
          name: '',
          areaHa: 0,
          variety: '',
          plantingYear: 2020,
          treeCount: 0,
          schematic: {
            x: 0.06 + (siblings % 3) * 0.31,
            y: siblings < 3 ? 0.12 : 0.55,
            w: 0.27,
            h: siblings < 3 ? 0.76 : 0.35,
          },
          boundary: [],
          note: '',
          createdAt: now,
          updatedAt: now,
        }
        apply(plot, input)
        d.plots.push(plot)
        return plot
      })
    }),

  update: (id, input) =>
    handle(() => {
      requirePermission('farm:write')
      assertCode(input, id)
      return db.write((d) => {
        const p = d.plots.find((x) => x.id === id) ?? notFound('lô sản xuất')
        apply(p, input)
        return p
      })
    }),

  remove: (id) =>
    handle(() => {
      requirePermission('farm:delete')
      const s = db.read()
      if (!s.plots.some((p) => p.id === id)) notFound('lô sản xuất')
      if (s.stations.some((st) => st.plotId === id))
        throw new ApiError('CONFLICT', 'Lô đang có trạm giám sát, không thể xóa.', 409)
      db.write((d) => {
        d.plots = d.plots.filter((p) => p.id !== id)
      })
    }),
}
