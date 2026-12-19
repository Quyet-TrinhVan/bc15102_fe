import type { Farm, FarmFilter, FarmInput, FarmSummary, ID, Region } from '@/types'

/** /regions, /farms */
export interface FarmService {
  listRegions(): Promise<Region[]>
  list(filter?: FarmFilter): Promise<FarmSummary[]>
  get(id: ID): Promise<FarmSummary>
  create(input: FarmInput): Promise<Farm>
  update(id: ID, input: FarmInput): Promise<Farm>
  updateImage(id: ID, imageRef: string): Promise<Farm>
  remove(id: ID): Promise<void>
}
