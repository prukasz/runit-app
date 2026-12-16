import enumsJson from '@generated/common/enums.json'
import errorsJson from '@generated/common/errors.json'
import limitsJson from '@generated/common/limits.json'
import { getFirmware, setEngineBundle } from '@engine/generated'
import type { EnumTables, FirmwareSpec, GeneratedLimits, VmContract } from '@engine/generated'
import type { GeneratedInput } from '@engine/catalog/fromGenerated'
import type { DescriptorFile } from './catalog/services'

/*
 * Central runtime descriptor bundle for `runit-app`.
 *
 * By default every descriptor (enums, limits, firmware, errors, services, contracts, devices, providers, blocks, boards)
 * comes synchronously from Vite's `@generated/` bundle. Calling `setRuntimeBundle()` — or `initRuntimeBundle()` before
 * React mounts — swaps in an external `descriptors/` folder (e.g. via Electron IPC `descriptors:load` when
 * `RUNIT_DESCRIPTORS_DIR` or a sibling `descriptors/` folder is present) so descriptors can be updated without rebuilding.
 */

export interface RuntimeBundlePayload {
  readonly source: string
  readonly enums?: { readonly enums: EnumTables }
  readonly limits?: GeneratedLimits
  readonly firmware?: FirmwareSpec
  readonly errors?: unknown
  readonly services?: readonly DescriptorFile[]
  readonly contracts?: readonly DescriptorFile[]
  readonly devices?: readonly DescriptorFile[]
  readonly providers?: readonly DescriptorFile[]
  readonly blocks?: readonly DescriptorFile[]
  readonly boards?: Readonly<Record<string, unknown>>
}

export interface ActiveBundle {
  readonly source: string
  readonly enums: EnumTables
  readonly limits: GeneratedLimits
  readonly firmware: FirmwareSpec
  readonly errors: unknown
  readonly services: readonly DescriptorFile[]
  readonly contracts: readonly DescriptorFile[]
  readonly devices: readonly DescriptorFile[]
  readonly providers: readonly DescriptorFile[]
  readonly blocks: readonly DescriptorFile[]
  readonly boards: Readonly<Record<string, unknown>>
}

const descriptorFiles = (modules: Record<string, unknown>): DescriptorFile[] =>
  Object.keys(modules)
    .sort()
    .map((path) => ({ source: path.replace(/^.*\/generated\//, 'generated/'), json: modules[path] }))

const boardFiles = (modules: Record<string, unknown>): Record<string, unknown> => {
  const out: Record<string, unknown> = {}
  for (const [path, json] of Object.entries(modules)) {
    const file = path.split('/').pop() ?? path
    out[file] = json
  }
  return out
}

const listeners = new Set<() => void>()

let activeBundle: ActiveBundle = {
  source: 'bundled',
  enums: (enumsJson as unknown as { enums: EnumTables }).enums,
  limits: limitsJson as unknown as GeneratedLimits,
  firmware: getFirmware(),
  errors: errorsJson,
  services: descriptorFiles(import.meta.glob('@generated/services/contract_*.json', { eager: true, import: 'default' })),
  contracts: descriptorFiles(import.meta.glob('@generated/contracts/contract_*.json', { eager: true, import: 'default' })),
  devices: descriptorFiles(import.meta.glob('@generated/devices/device_*.json', { eager: true, import: 'default' })),
  providers: descriptorFiles(import.meta.glob('@generated/providers/provider_*.json', { eager: true, import: 'default' })),
  blocks: descriptorFiles(import.meta.glob('@generated/blocks/block_*.json', { eager: true, import: 'default' })),
  boards: boardFiles(import.meta.glob('@generated/common/board*.json', { eager: true, import: 'default' })),
}

/** The active descriptor bundle (bundled `@generated/` by default, or the runtime override). */
export const getRuntimeBundle = (): ActiveBundle => activeBundle

/** Subscribes to bundle swaps (used by `definitions.ts` to invalidate cached catalogs). */
export const onRuntimeBundleChange = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Replaces the active descriptor bundle at runtime and updates the engine bundle in lockstep. */
export const setRuntimeBundle = (payload: RuntimeBundlePayload): void => {
  const enums = payload.enums?.enums ?? activeBundle.enums
  const limits = payload.limits ?? activeBundle.limits
  const firmware = payload.firmware ?? activeBundle.firmware
  const services = payload.services ?? activeBundle.services
  const contracts = payload.contracts ?? activeBundle.contracts
  const devices = payload.devices ?? activeBundle.devices
  const providers = payload.providers ?? activeBundle.providers
  const blocks = payload.blocks ?? activeBundle.blocks
  const boards = payload.boards ?? activeBundle.boards
  const errors = payload.errors ?? activeBundle.errors

  activeBundle = { source: payload.source, enums, limits, firmware, errors, services, contracts, devices, providers, blocks, boards }

  const vmService = services.find((s) => s.source.endsWith('contract_vm.json'))
  setEngineBundle({
    enums,
    limits,
    firmware,
    ...(vmService ? { vmContract: vmService.json as VmContract } : {}),
    blocks: blocks.map((b) => b.json as GeneratedInput['blocks'][number]),
    contracts: contracts.map((c) => c.json as GeneratedInput['contracts'][number]),
    devices: devices.map((d) => d.json as GeneratedInput['devices'][number]),
  })

  for (const listener of listeners) listener()
}

/**
 * Loads an external descriptor bundle if the host environment provides one (Electron `window.runitDesktop.descriptors.load()`).
 * Safe to call unconditionally before mounting React: returns false and keeps the bundled JSONs when no override exists.
 */
export const initRuntimeBundle = async (): Promise<boolean> => {
  const loader = (globalThis as { runitDesktop?: { descriptors?: { load(): Promise<RuntimeBundlePayload | null> } } }).runitDesktop?.descriptors
  if (!loader) return false
  try {
    const external = await loader.load()
    if (!external) return false
    setRuntimeBundle(external)
    return true
  } catch (err) {
    console.warn('Failed to load external descriptor bundle, falling back to bundled descriptors:', err)
    return false
  }
}
