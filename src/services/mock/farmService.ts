import type { FarmService } from '../contracts'
import { ApiError, type Farm, type FarmInput } from '@/types'
import { matchesSearch, normalizeText } from '@/utils/format'
import { uid } from '@/utils/random'
import { currentUser, db, handle, notFound, nowIso, requirePermission } from './core'
import { farmSummary } from './selectors'
import type { FarmSummary } from '@/types'

function assertCode(code: string, exceptId?: string) {
  if (db.read().farms.some((f) => f.id !== exceptId && normalizeText(f.code) === normalizeText(code)))
    throw new ApiError('CONFLICT', 'Mã vườn đã tồn tại.', 409, { code: 'Mã vườn đã tồn tại' })
}

function apply(f: Farm, input: FarmInput) {
  f.code = input.code.trim().toUpperCase()
  f.name = input.name.trim()
  f.address = input.address.trim()
  f.province = input.province.trim()
  f.areaHa = input.areaHa
  f.crop = input.crop.trim()
  f.varieties = input.varieties
  f.ownerName = input.ownerName.trim()
  f.ownerPhone = input.ownerPhone.trim()
  f.status = input.status
  f.description = input.description
  f.location = { lat: input.lat, lng: input.lng }
  f.updatedAt = nowIso()
}

export const mockFarmService: FarmService = {
  listRegions: () =>
    handle(() => {
      currentUser()
      return db.read().regions
    }),

  list: (filter = {}) =>
    handle(() => {
      currentUser()
      const s = db.read()
      return s.farms
        .filter((f) => (!filter.status || filter.status === 'ALL' ? true : f.status === filter.status))
        .filter((f) => matchesSearch(filter.search, f.name, f.code, f.address, f.ownerName))
        .map((f) => farmSummary(s, f.id))
        .filter((x): x is FarmSummary => !!x)
        .sort((a, b) => a.farm.code.localeCompare(b.farm.code))
    }),

  get: (id) =>
    handle(() => {
      currentUser()
      return farmSummary(db.read(), id) ?? notFound('vườn')
    }),

  create: (input) =>
    handle(() => {
      requirePermission('farm:write')
      assertCode(input.code)
      return db.write((d) => {
        const now = nowIso()
        const farm: Farm = {
          id: uid('farm'),
          regionId: d.regions[0]?.id ?? 'reg_caophong',
          code: '',
          name: '',
          address: '',
          province: '',
          areaHa: 0,
          crop: '',
          varieties: [],
          ownerName: '',
          ownerPhone: '',
          status: 'ACTIVE',
          location: { lat: input.lat, lng: input.lng },
          imageRef: `illustration:orchard-${(d.farms.length % 3) + 1}`,
          description: '',
          createdAt: now,
          updatedAt: now,
        }
        apply(farm, input)
        d.farms.push(farm)
        d.users.forEach((u) => {
          if (u.roleCode === 'ADMIN' && !u.farmIds.includes(farm.id)) u.farmIds.push(farm.id)
        })
        d.activities.unshift({
          id: uid('act'),
          kind: 'SYSTEM',
          title: `Thêm vườn ${farm.name}`,
          description: `Mã vườn ${farm.code}, diện tích ${farm.areaHa} ha.`,
          farmId: farm.id,
          link: `/farms/${farm.id}`,
          actorName: currentUser().user.fullName,
          createdAt: now,
        })
        return farm
      })
    }),

  update: (id, input) =>
    handle(() => {
      requirePermission('farm:write')
      assertCode(input.code, id)
      return db.write((d) => {
        const f = d.farms.find((x) => x.id === id) ?? notFound('vườn')
        apply(f, input)
        return f
      })
    }),

  updateImage: (id, imageRef) =>
    handle(() => {
      requirePermission('farm:write')
      return db.write((d) => {
        const f = d.farms.find((x) => x.id === id) ?? notFound('vườn')
        f.imageRef = imageRef
        f.updatedAt = nowIso()
        return f
      })
    }),

  remove: (id) =>
    handle(() => {
      requirePermission('farm:delete')
      const s = db.read()
      if (!s.farms.some((f) => f.id === id)) notFound('vườn')
      if (s.stations.some((st) => st.farmId === id))
        throw new ApiError(
          'CONFLICT',
          'Vườn đang có trạm giám sát và dữ liệu giám sát. Hãy gỡ các trạm trước khi xóa vườn.',
          409,
        )
      db.write((d) => {
        d.farms = d.farms.filter((f) => f.id !== id)
        d.plots = d.plots.filter((p) => p.farmId !== id)
        d.journals = d.journals.filter((j) => j.farmId !== id)
        d.users.forEach((u) => (u.farmIds = u.farmIds.filter((x) => x !== id)))
      })
    }),
}
