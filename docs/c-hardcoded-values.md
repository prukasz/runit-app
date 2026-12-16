# Values from the C firmware in TypeScript — Status & Architecture

Audit of `runit-app` against `runit-esp`, updated 2026-12-16.

## Architecture: JSON-driven translation & runtime bundle

1. **Auto-generated `common/firmware.json` (`runit-esp/tools/descriptors/generate_firmware.py`, validated by `schemas/firmware.schema.json`)**:
   Extracts C constants, packed/aligned struct layouts (cross-checked against `_Static_assert`), VM expression opcode tables, VM object widths, screen template slot formats, and LVGL metadata directly from C headers/sources without modifying C code.
2. **Separated binary codec (`src/backend/catalog/structCodec.ts`)**:
   Generic `encodeStruct` / `decodeStruct` / `structSize` / `structOffset` algorithm driven solely by `firmware.json` (`app <-> packet <-> C struct`), keeping wire-layout data decoupled from application logic.
3. **Runtime-loadable descriptor bundle (`src/backend/bundle.ts`, `src/engine/generated/bundle.ts`, `src/engine/generated/firmware.ts`)**:
   Defaults to Vite's `@generated/` bundle and supports loading an external `descriptors/` folder at startup (`RUNIT_DESCRIPTORS_DIR` or `<app>/descriptors/bundle.json` in Electron via `descriptors:load` IPC) so JSON descriptors can be updated without rebuilding the app.

## A & B. Resolved — now loaded from `generated/` JSONs

| Location | Symbol / Layout | JSON Source |
| --- | --- | --- |
| `src/engine/wire/load/limits.ts` | `FRAME_OVERHEAD`, `frameCapacity`, `dataChunk` | `enums.json` (`CMD_HEAD`, `CMD_FRAME_MAX`) + `firmware.json` (`cmd_hdr_t`, `vm_wire_data_t`) |
| `src/backend/protocol/frame.ts` | `cmd_hdr_t` layout, `HELLO_BYTES` (`sys_session_hello_t`) | `firmware.json` + `structCodec.ts` |
| `src/app/boards/boards.ts` | `BOARD_NAME_MAX` (`BOARD_NAME_SIZE - 1`) | `firmware.json` |
| `src/app/devices/boardProfile.ts` | `BOARD_RECORD_ID` (`SYS_ACTIONS_CLASS_BOARD << 24`) | `enums.json` (`action_class`) |
| `src/app/devices/devices.ts` | `OPS_SIDE_BIT` (`SIDE_READ` / `SIDE_WRITE`) | `firmware.json` |
| `src/backend/session/bridge.ts`, `src/app/routing/routing.ts` | `UART_PROVIDER_BASE` (single source), `BRIDGE_DEVICE`, `BRIDGE_BLE_PROVIDER` | `firmware.json` |
| `src/backend/session/bridge.ts` | `decodeBleScan` (`sys_ble_scan_row_t`), `PROXY_WATCH_ID_OFFSET` | `firmware.json` + `structCodec.ts`, `limits.json` (`SYS_WATCH_CLIENT_MAX`) |
| `src/app/routing/routing.ts` | `decodeMatrixLinks` (`DATA_MATRIX.LIST`) | `services/contract_data_matrix.json` (`decodeAnswer`) |
| `src/backend/transport/mqttPlatform.ts` | `MQTT_PROVIDER_IDS`, `MQTT_PROVIDER_OPS`, `MQTT_TOPIC_WIRE_SIZE`, topic templates | `firmware.json` |
| `src/backend/protocol/errors.ts` | `CLOCK_SET_AFTER_MS`, `err_record_cmd_t`, `err_record_node_hdr` | `firmware.json` + `structCodec.ts` |
| `src/backend/catalog/codec.ts` | `PIN_REF_SIZE` (`sys_io_pin_t`) | `firmware.json` + `structCodec.ts` |
| `src/backend/session/records.ts` | CRC-32 polynomial (`CRC32_POLY`) | `firmware.json` |
| `src/app/screens/screenBindings.ts` | `TEMPLATE_SLOT_MARK`, `TEMPLATE_DECIMALS_MAX`, `SLOT_FORMAT_WIRE` | `firmware.json` |
| `src/app/screens/screens.ts` | `RADIUS_ROUND`, `LVGL_DPI`, `FONT_LINE`, `LED_BRIGHT.dimmest`, `CHART_POINTS` | `firmware.json` |
| `src/engine/wire/format/types.ts` | `OBJ_WIDTH`, `NAME_MAX`, `ID_NONE`, `OBJ_MEM_HEAD_SIZE`, `BLOCK_HEADER_SIZE`, `POINTER_SIZE`, `ACCESSOR_HEADER_SIZE`, `INDEX_STEP_SIZE` | `firmware.json` |
| `src/engine/catalog/layouts.ts` | `DEVICE_STATE` offsets & `fields` (`vm_block_device_data_t`) | `firmware.json` |
| `src/engine/wire/load/check.ts` | `RETAIN_RECORD_BASE`, `RETAIN_RECORD_PER_OBJECT` | `firmware.json` |
| `src/engine/wire/load/runtime.ts` | telemetry record headers (`vm_wire_data_t`, `vm_wire_obj_t`) | `firmware.json` |
| `src/engine/expression/syntax.ts` | `STACK_MAX`, `OP_INFO` (`vm_expr_ops`, `vm_bit_ops`) | `firmware.json` |

## Remaining intentional app-side policies & wire primitives

These are either app-side allocation policies (not C limits) or fixed integer widths (`u8`/`u16`):

| Location | Value | Notes |
| --- | --- | --- |
| `src/app/devices/boardSync.ts` | `PROJECT_PROGRAM_RECORD_BASE` (idx 1), `PROJECT_TAG` (idx `0xffffff`) | App-owned record index allocation inside `SYS_ACTIONS_CLASS_PROJECT` |
| `src/app/devices/devices.ts` | `USER_I2C_PORT = 1` | Board-design UX default |
| `src/app/interfaces/interfaces.ts` | `CONSOLE_UART = 0` | Hardware UART0 console convention |
| `src/app/settings/gatt.ts` | `FIRST_WAY_PROVIDER = 0x10`, `MAX_WAY_PROVIDER = 254` | App-side runtime provider ID range |
| `src/app/routing/routing.ts` | `makePort` / `parsePort` bit packing (`kind << 8 \| id`) | `DATA_MATRIX_PORT` 16-bit bit-packing algorithm (`DATA_MATRIX_PORT_*` values come from `enums.json`) |
| `src/backend/session/watches.ts` | `ID_LAST = 255` | `u8` watch ID upper bound |
| `src/backend/session/commands.ts` | `SEQ_COUNT = 0x10000` | `u16` sequence counter wrap-around |
| `src/engine/wire/load/limits.ts` | `DEFAULT_LIMITS` | Fallback defaults only when constructing `Engine` manually without `createEngine()` |
