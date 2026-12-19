import type { ID, Plot, PlotInput } from '@/types'

/** /plots?farmId= */
export interface PlotService {
  list(farmId?: ID): Promise<Plot[]>
  get(id: ID): Promise<Plot>
  create(input: PlotInput): Promise<Plot>
  update(id: ID, input: PlotInput): Promise<Plot>
  remove(id: ID): Promise<void>
}
