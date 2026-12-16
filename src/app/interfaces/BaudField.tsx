import { PresetNumberField } from '@ui/framework'
import workspaceSpec from '../ui-specs/workspace.json'

/*
 * A UART's baud rate: thin wrapper over `PresetNumberField` with standard UART rates (`SYS_UART_BAUD_MIN..MAX` in the
 * descriptor's field: `min`, `max`).
 */

const BAUD_PRESETS: readonly number[] = workspaceSpec.baudPresets

export function BaudField({ value, min = 1200, max = 5000000, disabled = false, onChange }: {
  value: number | undefined
  min?: number
  max?: number
  disabled?: boolean
  onChange: (baud: number) => void
}) {
  return (
    <PresetNumberField
      label="Baud rate"
      presets={BAUD_PRESETS}
      value={value}
      min={min}
      max={max}
      disabled={disabled}
      placeholder="Choose rate"
      onChange={onChange}
    />
  )
}
