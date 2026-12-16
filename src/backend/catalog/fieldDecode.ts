import { decodePinRefField } from './fieldPins'
import { PayloadError, rawWidth } from './fieldTypes'
import type { FieldRecord, FieldValue, Layout, RawType, WireField } from './fieldTypes'

/*
 * Decodes packed little-endian command answers into structured field records according to a descriptor `Layout`.
 */

const textDecoder = new TextDecoder()

const readNumber = (view: DataView, at: number, raw: RawType): number | bigint => {
  switch (raw) {
    case 'u8': return view.getUint8(at)
    case 'i8': return view.getInt8(at)
    case 'u16': return view.getUint16(at, true)
    case 'i16': return view.getInt16(at, true)
    case 'u32': return view.getUint32(at, true)
    case 'i32': return view.getInt32(at, true)
    case 'float': return view.getFloat32(at, true)
    case 'double': return view.getFloat64(at, true)
    case 'u64': case 'i64': {
      const big = raw === 'u64' ? view.getBigUint64(at, true) : view.getBigInt64(at, true)
      return big >= BigInt(Number.MIN_SAFE_INTEGER) && big <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(big) : big
    }
    default: throw new PayloadError(`${raw} is not a number.`)
  }
}

const readText = (bytes: Uint8Array): string => {
  const end = bytes.indexOf(0)
  return textDecoder.decode(end < 0 ? bytes : bytes.subarray(0, end))
}

/** One value of a raw type at `at` (a list when `size` holds several); `boolean` turns a number into true / false. */
export const readValue = (data: Uint8Array, at: number, raw: RawType, size: number | undefined, boolean = false): FieldValue => {
  const end = size === undefined ? data.length : at + size
  if (end > data.length) throw new PayloadError(`The answer is ${data.length} bytes; a ${raw} at ${at} needs ${end}.`)
  if (raw === 'bytes') return data.slice(at, end)
  if (raw === 'string') return readText(data.subarray(at, end))
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength)
  const width = rawWidth(raw)!
  const one = (offset: number) => {
    const value = readNumber(view, offset, raw)
    return boolean ? value !== 0 && value !== 0n : value
  }
  const count = (end - at) / width
  return count === 1 ? one(at) : Array.from({ length: count }, (_, i) => one(at + i * width))
}

/** The fields of a payload by id. */
export const decodeFields = (layout: Layout, data: Uint8Array): FieldRecord => {
  if (data.length < layout.fixed) throw new PayloadError(`The answer is ${data.length} bytes; its layout needs ${layout.fixed}.`)
  const shown = (f: WireField, v: FieldValue): FieldValue =>
    f.scale === undefined || f.scale === 1 ? v : typeof v === 'number' ? v / f.scale : Array.isArray(v) ? (v as unknown[]).map((x) => (typeof x === 'number' ? x / f.scale! : x)) as FieldValue : v
  return Object.fromEntries(layout.fields.map((f) => [f.id, f.pinRef ? decodePinRefField(data, f) : shown(f, readValue(data, f.offset, f.rawType, f.size, f.type === 'boolean'))]))
}
