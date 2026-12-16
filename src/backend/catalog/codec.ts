/*
 * Payload codec facade: re-exports the dedicated field type, range, pin-ref, encoder and decoder modules.
 *
 * Nothing here knows a command: every layout comes from the catalog (`services.ts`) or `firmware.json`.
 */

export { PIN_REF_SIZE, PayloadError, RAW_TYPES, rawWidth } from './fieldTypes'
export type { Choice, EnabledWhen, FieldInput, FieldRecord, FieldValue, FieldValues, Layout, PinRef, RawType, WireField } from './fieldTypes'
export { parseRanges, rangesForConfig, withRanges } from './fieldRanges'
export type { FieldRanges, RangeByConfig } from './fieldRanges'
export { encodePinRefField, decodePinRefField } from './fieldPins'
export { encodeFields } from './fieldEncode'
export { decodeFields, readValue } from './fieldDecode'
