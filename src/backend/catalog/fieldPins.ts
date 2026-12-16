import { decodeStruct, encodeStruct } from './structCodec'
import { PayloadError, PIN_REF_SIZE } from './fieldTypes'
import type { FieldInput, FieldValue, PinRef, WireField } from './fieldTypes'

/*
 * Codec for `pin_ref` fields (`sys_io_pin_t` from `firmware.json`): `{ device, pin }`, or `null` for an unused pin.
 */

const isPinRef = (input: unknown): input is PinRef =>
  typeof input === 'object' && input !== null && !(input instanceof Uint8Array) && !Array.isArray(input) && 'device' in input && 'pin' in input

/** Encodes a pin reference field: one `sys_io_pin_t`, or a list of them when its size holds several. */
export const encodePinRefField = (field: WireField, input: FieldInput): Uint8Array => {
  const count = field.size! / PIN_REF_SIZE
  const items: unknown = count === 1 && !Array.isArray(input) ? [input] : input
  if (!Array.isArray(items) || items.length !== count) throw new PayloadError(`${field.id} takes ${count} pins.`)
  const out = new Uint8Array(field.size!)
  items.forEach((item: unknown, i: number) => {
    let pin: PinRef
    if (item === null) {
      if (!field.pinNone) throw new PayloadError(`${field.id}: the unused pin is not published (io_pin_none in enums.json).`)
      pin = field.pinNone
    } else if (isPinRef(item)) pin = item
    else throw new PayloadError(`${field.id} takes { device, pin }, or null for no pin.`)
    if (!Number.isInteger(pin.device) || pin.device < 0 || pin.device > 0xff) throw new PayloadError(`${field.id}: device ${pin.device} is not a u8.`)
    if (!Number.isInteger(pin.pin) || pin.pin < 0 || pin.pin > 0xff) throw new PayloadError(`${field.id}: pin ${pin.pin} is not a u8.`)
    out.set(encodeStruct('sys_io_pin_t', { device: pin.device, pin: pin.pin }), i * PIN_REF_SIZE)
  })
  return out
}

/** Decodes a pin reference field: `{ device, pin }`, `null` for an unused pin, or a list when its size holds several. */
export const decodePinRefField = (data: Uint8Array, field: WireField): FieldValue => {
  const count = field.size! / PIN_REF_SIZE
  const pins = Array.from({ length: count }, (_, i): PinRef | null => {
    const row = decodeStruct('sys_io_pin_t', data, field.offset + i * PIN_REF_SIZE)
    if (!row) throw new PayloadError(`${field.id}: answer truncated inside sys_io_pin_t.`)
    const device = Number(row.device)
    const pin = Number(row.pin)
    return field.pinNone && device === field.pinNone.device ? null : { device, pin }
  })
  return count === 1 ? pins[0]! : pins
}
