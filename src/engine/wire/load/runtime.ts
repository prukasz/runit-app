import { firmwareConst } from '../../generated/firmware'
import { decodeStruct, structSize } from '../format/structCodec'
import { decodeValue } from '../format/codec'
import type { WireDefinitions } from '../format/definitions'
import type { DataDef } from '../format/program'
import type { ObjType } from '../format/types'
import { dataRecords, pack } from './frames'
import type { LoadFrame } from './frames'
import { DEFAULT_LIMITS } from './limits'
import type { VmLimits } from './limits'

/*
 * The VM at run time. A value is written the way it is loaded: SET_DATA, which on a running program is a runtime write applied
 * at the start of the next pass (vm_core.md "Remote"). A value is read the way it is written: the board sends the changed
 * values of the subscribed objects as the same command without `seq` / `flags` and without the direction byte, a PUSH of the
 * stream `MODULE_ID_VM` (vm_core.md "Telemetry is the same command"); the data of that PUSH is
 *
 *
 *   values        [SET_DATA][u8 count] count x (id u16, start u16, byte length u16, data)
 *   heap objects  [ADD_OBJECTS][u8 count] count x (id u16, payload u16, type | name length << 4, flags, name)
 *
 * so one decoder reads both directions. A heap object is described before any value that refers to it.
 */

/**
 * The frames that write these values (element `start` of each object; `data` in wire bytes), split to fit the board's frame.
 * `types` (object id -> type) gives the width of an element, so a long value is cut between elements.
 */
export const writeFrames = (defs: WireDefinitions, writes: readonly DataDef[], types: ReadonlyMap<number, ObjType>, limits: VmLimits = DEFAULT_LIMITS): LoadFrame[] =>
  pack(defs.ops.setData, dataRecords(writes, types, limits), limits)

/** One object's value in a telemetry frame. */
export interface TelemetryValue {
  readonly id: number
  /** The first element the data covers. */
  readonly start: number
  readonly bytes: Uint8Array
  /** The object's type, when known (it was in the program, or announced by an ADD_OBJECTS record before). */
  readonly type?: ObjType
  /** `bytes` decoded by `type`: one element as a number (a boolean for `bool`), several as an array, text as bytes. Raw bytes without a type. */
  readonly value: number | boolean | number[] | boolean[] | Uint8Array
  /** The user's variable, when the reader was given the names. */
  readonly variable?: string
}

/** An object the board created at run time (a heap object), announced before its values. */
export interface TelemetryObject {
  readonly id: number
  readonly type: ObjType | undefined
  readonly name: string
  readonly payload: number
  readonly flags: number
}

export interface TelemetryUpdate {
  readonly values: readonly TelemetryValue[]
  readonly objects: readonly TelemetryObject[]
}

/**
 * Reads telemetry frames. It knows the type of an object from the program (`types`, object id -> type) and from the objects
 * the board announces; `names` (object id -> variable id) adds the user's variable to a value.
 */
export class TelemetryReader {
  private readonly types: Map<number, ObjType>
  private readonly typeOf: ReadonlyMap<number, ObjType>

  constructor(
    private readonly defs: WireDefinitions,
    types: ReadonlyMap<number, ObjType> = new Map(),
    private readonly names: ReadonlyMap<number, string> = new Map(),
  ) {
    this.types = new Map(types)
    this.typeOf = new Map(Object.entries(defs.objTypes).map(([name, number]) => [number, name as ObjType]))
  }

  /**
   * The data of one PUSH of the VM's stream (`[op][count]{records}`, after the frame's header). Undefined when it is not a
   * telemetry frame (another op) or it is cut short.
   */
  read(frame: Uint8Array): TelemetryUpdate | undefined {
    const frameHdr = decodeStruct('vm_sub_frame_hdr', frame, 0)
    if (!frameHdr) return undefined
    const op = Number(frameHdr.op)
    const count = Number(frameHdr.count)
    const values: TelemetryValue[] = []
    const objects: TelemetryObject[] = []
    let at = structSize('vm_sub_frame_hdr')
    if (op === this.defs.ops.setData) {
      const dataHead = structSize('vm_wire_data_t')
      for (let i = 0; i < count; i++) {
        const hdr = decodeStruct('vm_wire_data_t', frame, at)
        if (!hdr) return undefined
        const id = Number(hdr.id)
        const start = Number(hdr.start_idx)
        const length = Number(hdr.byte_len)
        at += dataHead
        if (at + length > frame.length) return undefined
        const bytes = frame.slice(at, at + length)
        at += length
        const type = this.types.get(id)
        const variable = this.names.get(id)
        values.push({ id, start, bytes, ...(type ? { type } : {}), value: type ? decodeValue(type, bytes) : bytes, ...(variable ? { variable } : {}) })
      }
    } else if (op === this.defs.ops.addObjects) {
      const objHead = structSize('vm_wire_obj_t')
      const nameShift = firmwareConst('VM_WIRE_HEAD_NAME_SHIFT')
      const typeMask = firmwareConst('VM_WIRE_HEAD_TYPE_MASK')
      for (let i = 0; i < count; i++) {
        const hdr = decodeStruct('vm_wire_obj_t', frame, at)
        if (!hdr) return undefined
        const id = Number(hdr.id)
        const payload = Number(hdr.payload_size)
        const typeAndName = Number(hdr.type_name)
        const flags = Number(hdr.flags)
        const nameLength = typeAndName >> nameShift
        at += objHead
        if (at + nameLength > frame.length) return undefined
        const type = this.typeOf.get(typeAndName & typeMask)
        if (type) this.types.set(id, type)
        objects.push({ id, type, name: new TextDecoder().decode(frame.subarray(at, at + nameLength)), payload, flags })
        at += nameLength
      }
    } else return undefined
    return { values, objects }
  }
}
