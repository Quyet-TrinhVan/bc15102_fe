import type { DetectionService, SampleImage } from '../contracts'
import { DETECTION_TARGET } from '@/config/constants'
import { avgConfidence, buildDemoBoxes, buildSimulatedBoxes, countBoxes } from '@/mocks/detection'
import { makeTrapRef, parseTrapRef, TRAP_IMAGE_HEIGHT, TRAP_IMAGE_WIDTH } from '@/mocks/trapImage'
import { ApiError, type CaptureImage, type DetectionResult, type LatestDetectionItem, type MonitoringRecord } from '@/types'
import { hashString, uid } from '@/utils/random'
import { levelForCount } from '@/utils/risk'
import { inRange } from '@/utils/date'
import { currentUser, db, handle, notFound, nowIso, requirePermission } from './core'
import { maybeCreateAlert, pushActivity } from './events'
import { snapshotOf } from './selectors'

/** Dọn các lượt phân tích chưa lưu quá 2 giờ để tránh đầy LocalStorage. */
function cleanupOrphans() {
  const s = db.read()
  const saved = new Set(s.records.map((r) => r.detectionId))
  const cutoff = Date.now() - 2 * 3_600_000
  const orphan = s.detections.filter(
    (x) => !saved.has(x.id) && x.verification === 'PENDING' && new Date(x.createdAt).getTime() < cutoff,
  )
  if (orphan.length === 0) return
  const ids = new Set(orphan.map((o) => o.id))
  const imageIds = new Set(orphan.map((o) => o.imageId))
  db.write((d) => {
    d.detections = d.detections.filter((x) => !ids.has(x.id))
    d.images = d.images.filter((i) => !imageIds.has(i.id) || d.records.some((r) => r.imageId === i.id))
  })
}

function buildSamples(): SampleImage[] {
      const s = db.read()
      const samples: SampleImage[] = []
      for (const st of s.stations) {
        const snap = snapshotOf(s, st.id)
        const session = snap?.currentSession
        if (!snap || !session) continue
        const isFirst = st.code === 'CP-01'
        const expected = Math.min(40, snap.latestCount + (isFirst ? 3 : 1))
        samples.push({
          key: `latest:${st.id}`,
          title: `Ảnh bẫy mới — ${st.code}`,
          description: `Ảnh chụp mới từ tấm bẫy hiện tại (${session.code}), chưa phân tích.`,
          stationId: st.id,
          imageRef: makeTrapRef(session.imageSeed ?? 1, expected, Math.min(12, 5 + (isFirst ? 2 : 0))),
          width: TRAP_IMAGE_WIDTH,
          height: TRAP_IMAGE_HEIGHT,
          expectedCount: expected,
        })
      }
      const first = s.stations[0]
      if (first) {
        samples.push(
          {
            key: 'mixed',
            title: 'Bẫy lẫn nhiều côn trùng khác',
            description: 'Ảnh mẫu có ruồi nhỏ, muỗi và bụi bẩn — mô hình chỉ đếm rầy chổng cánh.',
            stationId: first.id,
            imageRef: makeTrapRef(424242, 5, 12),
            width: TRAP_IMAGE_WIDTH,
            height: TRAP_IMAGE_HEIGHT,
            expectedCount: 5,
          },
          {
            key: 'dense',
            title: 'Bẫy mật độ cao',
            description: 'Ảnh mẫu mật độ rầy cao dùng để trình diễn cảnh báo.',
            stationId: first.id,
            imageRef: makeTrapRef(777001, 14, 4),
            width: TRAP_IMAGE_WIDTH,
            height: TRAP_IMAGE_HEIGHT,
            expectedCount: 14,
          },
          {
            key: 'clean',
            title: 'Bẫy sạch, mật độ thấp',
            description: 'Ảnh mẫu tấm bẫy mới thay, gần như chưa có rầy.',
            stationId: first.id,
            imageRef: makeTrapRef(915003, 1, 2),
            width: TRAP_IMAGE_WIDTH,
            height: TRAP_IMAGE_HEIGHT,
            expectedCount: 1,
          },
        )
      }
      return samples
}

/** Chế độ mock: đọc ảnh tải lên thành data URL (không gửi đi đâu). */
async function readUpload(file: File) {
  const { readFileAsDataUrl, loadImage } = await import('@/utils/file')
  const dataUrl = await readFileAsDataUrl(file)
  const img = await loadImage(dataUrl)
  return { dataUrl, width: img.naturalWidth, height: img.naturalHeight }
}

export const mockDetectionService: DetectionService = {
  listSamples: () =>
    handle(() => {
      currentUser()
      return buildSamples()
    }, 250),

  analyze: async (payload) => {
    const sample = payload.sampleId ? buildSamples().find((x) => x.key === payload.sampleId) : undefined
    if (payload.sampleId && !sample) throw new ApiError('NOT_FOUND', 'Không tìm thấy ảnh mẫu.', 404)
    const upload = payload.file ? await readUpload(payload.file) : undefined
    const src = sample
      ? { source: 'SAMPLE' as const, imageRef: sample.imageRef, fileName: `${sample.key}.svg`, width: sample.width, height: sample.height }
      : upload && payload.file
        ? { source: 'UPLOAD' as const, imageRef: upload.dataUrl, fileName: payload.file.name, width: upload.width, height: upload.height }
        : undefined
    if (!src) throw new ApiError('VALIDATION', 'Chọn ảnh tải lên hoặc ảnh mẫu.', 422)
    return handle(() => {
      requirePermission('detection:run')
      cleanupOrphans()
      const s = db.read()
      const station = s.stations.find((x) => x.id === payload.stationId)
      if (!station) throw new ApiError('VALIDATION', 'Vui lòng chọn trạm giám sát.', 400, { stationId: 'Chưa chọn trạm' })
      const isDemo = src.source === 'SAMPLE' && !!parseTrapRef(src.imageRef)
      if (src.source === 'UPLOAD' && !src.imageRef.startsWith('data:image/'))
        throw new ApiError('VALIDATION', 'Định dạng ảnh không hợp lệ.', 400)
      const now = nowIso()
      const imageId = uid('img')
      const detectionId = uid('det')
      const boxes = isDemo
        ? buildDemoBoxes(src.imageRef, detectionId)
        : buildSimulatedBoxes(hashString(src.imageRef.slice(-2048) + now), detectionId)
      const image: CaptureImage = {
        id: imageId,
        stationId: station.id,
        trapSessionId: station.currentTrapSessionId ?? undefined,
        source: src.source,
        imageRef: src.imageRef,
        fileName: src.fileName,
        width: src.width,
        height: src.height,
        capturedAt: now,
        syncedAt: now,
        createdAt: now,
      }
      const detection: DetectionResult = {
        id: detectionId,
        imageId,
        stationId: station.id,
        trapSessionId: station.currentTrapSessionId ?? undefined,
        modelName: DETECTION_TARGET.modelName,
        mode: isDemo ? 'DEMO_SEED' : 'SIMULATED',
        targetName: DETECTION_TARGET.name,
        scientificName: DETECTION_TARGET.scientificName,
        boxes,
        count: countBoxes(boxes),
        rawCount: boxes.length,
        avgConfidence: avgConfidence(boxes),
        processingMs: 900 + Math.floor(Math.random() * 700),
        verification: 'PENDING',
        note: isDemo
          ? 'Kết quả demo dựng sẵn cho ảnh mẫu.'
          : 'Kết quả MÔ PHỎNG cho ảnh tải lên — không phải kết quả của mô hình AI thật.',
        createdAt: now,
      }
      db.write((d) => {
        d.images.push(image)
        d.detections.push(detection)
      })
      return { image, detection }
    }, 300)
  },

  save: (payload) =>
    handle(() => {
      const { user } = requirePermission('detection:verify')
      return db.write((d) => {
        const det = d.detections.find((x) => x.id === payload.detectionId) ?? notFound('kết quả nhận diện')
        const image = d.images.find((i) => i.id === payload.imageId) ?? notFound('ảnh')
        if (d.records.some((r) => r.detectionId === det.id))
          throw new ApiError('CONFLICT', 'Kết quả này đã được lưu vào lịch sử giám sát.', 409)
        const station = d.stations.find((x) => x.id === det.stationId) ?? notFound('trạm giám sát')
        const now = nowIso()
        const boxes = payload.boxes.map((b, i) => ({
          id: b.id ?? `mb_${det.id}_${i}`,
          x: b.x,
          y: b.y,
          w: b.w,
          h: b.h,
          label: b.label ?? DETECTION_TARGET.name,
          confidence: b.confidence ?? null,
          source: b.source ?? 'MANUAL',
          rejected: b.rejected,
        }))
        det.boxes = boxes
        det.count = countBoxes(boxes)
        det.avgConfidence = avgConfidence(boxes)
        det.verification = payload.verification
        det.verifiedBy = user.id
        det.verifiedAt = now
        det.note = [det.note, payload.note].filter(Boolean).join(' — ')

        if (payload.verification === 'REJECTED') {
          pushActivity(d, {
            kind: 'DETECTION',
            title: `Loại bỏ ảnh không hợp lệ — ${station.code}`,
            description: payload.note || 'Ảnh không đạt chất lượng để nhận diện.',
            stationId: station.id,
            farmId: station.farmId,
            actorName: user.fullName,
          })
          // Bản ghi "ảo" để thỏa kiểu trả về — không lưu vào lịch sử giám sát
          const placeholder: MonitoringRecord = {
            id: '',
            stationId: station.id,
            farmId: station.farmId,
            plotId: station.plotId,
            trapSessionId: station.currentTrapSessionId ?? '',
            imageId: image.id,
            detectionId: det.id,
            capturedAt: image.capturedAt,
            syncedAt: now,
            trapCount: 0,
            newCount: null,
            riskLevel: 'NORMAL',
            verification: 'REJECTED',
            createdAt: now,
          }
          return { record: placeholder, detection: det }
        }

        const sessionId = station.currentTrapSessionId
        if (!sessionId) throw new ApiError('CONFLICT', 'Trạm chưa có phiên bẫy đang hoạt động.', 409)
        const prev = d.records
          .filter((r) => r.trapSessionId === sessionId)
          .sort((a, b) => b.capturedAt.localeCompare(a.capturedAt))[0]
        const diff = prev ? det.count - prev.trapCount : det.count
        const record: MonitoringRecord = {
          id: uid('rec'),
          stationId: station.id,
          farmId: station.farmId,
          plotId: station.plotId,
          trapSessionId: sessionId,
          imageId: image.id,
          detectionId: det.id,
          capturedAt: image.capturedAt,
          syncedAt: now,
          trapCount: det.count,
          // Nếu số đếm giảm so với ảnh trước trong cùng phiên → không xác định được số mới
          newCount: diff >= 0 ? diff : null,
          riskLevel: levelForCount(det.count, d.settings.thresholds),
          verification: payload.verification,
          createdAt: now,
        }
        d.records.push(record)
        image.trapSessionId = sessionId
        det.trapSessionId = sessionId
        station.lastCaptureAt = image.capturedAt
        station.lastSyncAt = now
        station.syncStatus = 'SYNCED'
        station.updatedAt = now
        pushActivity(d, {
          kind: 'DETECTION',
          title: `Hoàn thành nhận diện AI — ${station.code}`,
          description: `${det.count} rầy chổng cánh trên tấm bẫy (${det.mode === 'SIMULATED' ? 'kết quả mô phỏng' : 'ảnh mẫu demo'}), đã ${payload.verification === 'ADJUSTED' ? 'hiệu chỉnh' : 'xác nhận'} bởi ${user.fullName}.`,
          stationId: station.id,
          farmId: station.farmId,
          link: `/stations/${station.id}?tab=detections`,
          actorName: user.fullName,
        })
        const alert = maybeCreateAlert(d, record, station, user.fullName)
        return { record, detection: det, alert }
      })
    }),

  discard: (detectionId) =>
    handle(() => {
      currentUser()
      db.write((d) => {
        const det = d.detections.find((x) => x.id === detectionId)
        if (!det || d.records.some((r) => r.detectionId === detectionId) || det.verification !== 'PENDING') return
        d.detections = d.detections.filter((x) => x.id !== detectionId)
        d.images = d.images.filter((i) => i.id !== det.imageId)
      })
    }, 100),

  list: (filter = {}) =>
    handle(() => {
      currentUser()
      const s = db.read()
      const recordByDet = new Map(s.records.map((r) => [r.detectionId, r]))
      const items: LatestDetectionItem[] = []
      for (const det of s.detections) {
        const record = recordByDet.get(det.id)
        if (!record && det.verification !== 'REJECTED') continue
        if (filter.stationId && det.stationId !== filter.stationId) continue
        const station = s.stations.find((x) => x.id === det.stationId)
        if (filter.farmId && station?.farmId !== filter.farmId) continue
        if (filter.plotId && station?.plotId !== filter.plotId) continue
        if (filter.verification && filter.verification !== 'ALL' && det.verification !== filter.verification) continue
        if (!inRange(det.createdAt, filter.from, filter.to)) continue
        const image = s.images.find((i) => i.id === det.imageId)
        if (!image) continue
        items.push({ detection: det, image, station, record })
      }
      items.sort((a, b) => b.image.capturedAt.localeCompare(a.image.capturedAt))
      return filter.limit ? items.slice(0, filter.limit) : items
    }),

  get: (id) =>
    handle(() => {
      currentUser()
      const s = db.read()
      const detection = s.detections.find((x) => x.id === id) ?? notFound('kết quả nhận diện')
      const image = s.images.find((i) => i.id === detection.imageId) ?? notFound('ảnh')
      return {
        detection,
        image,
        record: s.records.find((r) => r.detectionId === id),
        station: s.stations.find((x) => x.id === detection.stationId),
      }
    }),
}
