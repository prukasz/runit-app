import { decodeFields, PayloadError, rawWidth, readValue } from '../catalog/codec'
import type { FieldRecord, FieldValue } from '../catalog/codec'
import type { CommandDef, Returns, Side } from '../catalog/services'

/*
 * Decodes a command's answer payload according to its descriptor (`returns` in `contract_*.json` / `device_*.json`).
 */

/** An answer whose descriptor has a `lead`: the number in front (a count, a total), then the rows. */
export interface LeadAnswer {
  readonly lead: number
  readonly rows: readonly FieldValue[] | readonly FieldRecord[]
}

export type Decoded = FieldValue | FieldRecord | readonly FieldValue[] | readonly FieldRecord[] | LeadAnswer

const chunks = (data: Uint8Array, size: number, what: string): Uint8Array[] => {
  if (size <= 0) throw new PayloadError(`${what}: an element of no size.`)
  if (data.length % size !== 0) throw new PayloadError(`${what}: ${data.length} bytes are not whole elements of ${size}.`)
  return Array.from({ length: data.length / size }, (_, i) => data.subarray(i * size, (i + 1) * size))
}

const rowsOf = (returns: Returns, data: Uint8Array, what: string): Decoded => {
  if (returns.kind === 'struct') {
    if (!returns.array) return decodeFields(returns.layout, data)
    if (returns.layout.variable) throw new PayloadError(`${what}: a list of structs that end in a field of any length.`)
    return chunks(data, returns.layout.fixed, what).map((c) => decodeFields(returns.layout, c))
  }
  const width = rawWidth(returns.rawType)
  const unscale = (v: FieldValue): FieldValue => (returns.scale && returns.scale !== 1 && typeof v === 'number' ? v / returns.scale : v)
  if (!returns.array || width === undefined) return unscale(readValue(data, 0, returns.rawType, width, returns.boolean))
  return chunks(data, width, what).map((c) => unscale(readValue(c, 0, returns.rawType, width, returns.boolean)))
}

/**
 * The answer as its descriptor describes it: a struct by field id, a value, or a list of either; with a `lead`, the number in
 * front and the rows after it.
 */
const decodeReturns = (returns: Returns, data: Uint8Array, what = 'answer'): Decoded => {
  if (!returns.lead) return rowsOf(returns, data, what)
  const width = rawWidth(returns.lead.rawType)!
  const lead = Number(readValue(data, 0, returns.lead.rawType, width))
  return { lead, rows: rowsOf(returns, data.subarray(width), what) as LeadAnswer['rows'] }
}

/** The decoded answer of a call; undefined when its side describes none. */
export const decodeAnswer = (call: { readonly command: CommandDef; readonly side: Side; readonly label: string }, data: Uint8Array): Decoded | undefined => {
  const returns = call.command[call.side]?.returns
  return returns ? decodeReturns(returns, data, call.label) : undefined
}
