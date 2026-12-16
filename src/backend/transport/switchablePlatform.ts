import type { BleChannel, BleDeviceRef, BlePlatform, OpenHandlers, OpenSpec } from './types'

export type TransportKind = 'ble' | 'mqtt'

/**
 * Delegates `BlePlatform` calls to whichever transport (`ble` or `mqtt`) is currently selected,
 * keeping one stable `RunitLink` instance across the whole app.
 */
export class SwitchablePlatform implements BlePlatform {
  private _mode: TransportKind = 'ble'

  constructor(
    readonly ble: BlePlatform,
    readonly mqtt: BlePlatform,
  ) {}

  get mode(): TransportKind {
    return this._mode
  }

  setMode(mode: TransportKind): void {
    this._mode = mode
  }

  private get active(): BlePlatform {
    return this._mode === 'mqtt' ? this.mqtt : this.ble
  }

  get available(): boolean {
    return this.active.available
  }

  requestDevice(): Promise<BleDeviceRef> {
    return this.active.requestDevice()
  }

  knownDevices(): Promise<readonly BleDeviceRef[]> {
    return this.active.knownDevices()
  }

  open(device: BleDeviceRef, spec: OpenSpec, handlers: OpenHandlers): Promise<BleChannel> {
    return this.active.open(device, spec, handlers)
  }
}
