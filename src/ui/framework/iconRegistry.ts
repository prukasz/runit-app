import {
  Activity,
  Bluetooth,
  Cable,
  CircuitBoard,
  Code2,
  Cpu,
  FolderOpen,
  Gauge,
  HardDrive,
  Monitor,
  MonitorSmartphone,
  Network,
  Plug,
  Plus,
  Radar,
  Radio,
  RefreshCw,
  ScrollText,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Terminal,
  Waypoints,
  Wifi,
  Zap,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

/*
 * Flat string -> LucideIcon registry so JSON descriptors (`contract_*.json`, `device_*.json`, layout specs) can declare
 * icons by name without importing icons in application logic.
 */

const ICONS: Readonly<Record<string, LucideIcon>> = {
  activity: Activity,
  bluetooth: Bluetooth,
  cable: Cable,
  'circuit-board': CircuitBoard,
  'code-2': Code2,
  cpu: Cpu,
  'folder-open': FolderOpen,
  gauge: Gauge,
  'hard-drive': HardDrive,
  i2c: Radar,
  monitor: Monitor,
  'monitor-smartphone': MonitorSmartphone,
  network: Network,
  plug: Plug,
  plus: Plus,
  radar: Radar,
  radio: Radio,
  refresh: RefreshCw,
  'scroll-text': ScrollText,
  settings: Settings,
  'sliders-horizontal': SlidersHorizontal,
  sparkles: Sparkles,
  spi: CircuitBoard,
  terminal: Terminal,
  uart: Cable,
  waypoints: Waypoints,
  wifi: Wifi,
  zap: Zap,
}

/** Resolves a JSON icon name (case-insensitive) to a Lucide icon component, with fallback. */
export const resolveIcon = (name: string | undefined, fallback: LucideIcon = SlidersHorizontal): LucideIcon =>
  (name ? ICONS[name.toLowerCase()] : undefined) ?? fallback
