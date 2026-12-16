import { firmwareConst, firmwareString } from '@engine/generated/firmware'
import type { ServiceCatalog } from '../catalog/services'
import { encodeStruct, structSize } from '../catalog/structCodec'
import type { Request } from './frame'

/*
 * MQTT topic conventions (`runit_ids.h`) and wire helpers for `SYS_DATA_PROVIDER_TYPE_MQTT` own-ops
 * (`PROVIDER_MQTT_OP_PUB_TOPIC`, `PROVIDER_MQTT_OP_SUB_TOPIC`, `provider_mqtt_topic_t`).
 */

const MAC_DIGITS = 12
const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

/** A board's Bluetooth address (`AA:BB:CC:DD:EE:FF`, with `-` or none) as its topics write it (12 lower-case hex digits); undefined when it is not one. */
export const mqttMac = (address: string | undefined): string | undefined => {
  const digits = (address ?? '').replace(/[:-]/g, '').trim().toLowerCase()
  return digits.length === MAC_DIGITS && /^[0-9a-f]+$/.test(digits) ? digits : undefined
}

/** A random id for one connection of the app (the last level of its session topic): 8 lower-case hex digits. */
export const randomSessionId = (): string => {
  const bytes = new Uint8Array(4)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

const formatTopic = (templateName: string, mac: string): string => firmwareString(templateName).replace('%s', mac)

/** What a board listens on for its sessions (`RUNIT_MQTT_TOPIC_SESSION` in `runit_ids.h`). */
export const mqttSessionFilter = (mac: string): string => formatTopic('RUNIT_MQTT_TOPIC_SESSION', mac)

/** One session of an app with a board (`RUNIT_MQTT_TOPIC_SESSION` with `+` replaced by `{sid}`). */
export const mqttSessionTopic = (mac: string, sid: string): string => mqttSessionFilter(mac).replace(/\+$/, sid)

/** Raw logs topic for a board (`RUNIT_MQTT_TOPIC_LOGS` in `runit_ids.h`). */
export const mqttLogsTopic = (mac: string): string => formatTopic('RUNIT_MQTT_TOPIC_LOGS', mac)

/** Raw telemetry topic for a board (`RUNIT_MQTT_TOPIC_TELEMETRY` in `runit_ids.h`). */
export const mqttTelemetryTopic = (mac: string): string => formatTopic('RUNIT_MQTT_TOPIC_TELEMETRY', mac)

/** Board-to-board bridge topic for a board (`RUNIT_MQTT_TOPIC_BRIDGE` in `runit_ids.h`). */
export const mqttBridgeTopic = (mac: string): string => formatTopic('RUNIT_MQTT_TOPIC_BRIDGE', mac)

/** Fixed system MQTT provider IDs from `runit_ids.h` (`firmware.json`). */
export const MQTT_PROVIDER_IDS = {
  session: firmwareConst('RUNIT_PROVIDER_MQTT'),
  logs: firmwareConst('RUNIT_PROVIDER_MQTT_LOGS'),
  telemetry: firmwareConst('RUNIT_PROVIDER_MQTT_TELEMETRY'),
  bridge: firmwareConst('RUNIT_PROVIDER_MQTT_BRIDGE'),
} as const

/** MQTT provider own-op codes from `provider_mqtt.h` (`firmware.json`). */
export const MQTT_PROVIDER_OPS = {
  pubTopic: firmwareConst('PROVIDER_MQTT_OP_PUB_TOPIC'),
  subTopic: firmwareConst('PROVIDER_MQTT_OP_SUB_TOPIC'),
} as const

/** `PROVIDER_MQTT_TOPIC_MAX` (`provider_mqtt_topic_t`, from `firmware.json`): NUL-padded fixed topic field width on the wire. */
export const MQTT_TOPIC_WIRE_SIZE = firmwareConst('PROVIDER_MQTT_TOPIC_MAX')

export type MqttTopicDirection = 'pub' | 'sub'

export const encodeMqttTopic = (topic: string): Uint8Array => {
  const bytes = textEncoder.encode(topic.trim())
  if (bytes.length >= MQTT_TOPIC_WIRE_SIZE) {
    throw new RangeError(`MQTT topic "${topic}" exceeds ${MQTT_TOPIC_WIRE_SIZE - 1} bytes.`)
  }
  const out = new Uint8Array(MQTT_TOPIC_WIRE_SIZE)
  out.set(bytes, 0)
  return out
}

export const decodeMqttTopic = (raw: Uint8Array): string => {
  const zero = raw.indexOf(0)
  const slice = zero >= 0 ? raw.subarray(0, zero) : raw
  return textDecoder.decode(slice)
}

/** Builds a `PROVIDER` own-op request to read or write an MQTT provider's pub/sub topic. */
export const mqttProviderTopicRequest = (
  catalog: ServiceCatalog,
  providerId: number,
  which: MqttTopicDirection,
  side: 'read' | 'write',
  topic?: string,
): Request => {
  const entry = catalog.service('PROVIDER')
  const op = which === 'pub' ? MQTT_PROVIDER_OPS.pubTopic : MQTT_PROVIDER_OPS.subTopic
  const dir = catalog.dirs[side]
  const payload = side === 'write' ? encodeMqttTopic(topic ?? '') : new Uint8Array(0)
  const head = encodeStruct('cmd_addressed_body_hdr', { dir, target: providerId & 0xff, op })
  const headSize = structSize('cmd_addressed_body_hdr')
  const body = new Uint8Array(headSize + payload.length)
  body.set(head, 0)
  body.set(payload, headSize)
  return { key: entry.key!, body }
}
