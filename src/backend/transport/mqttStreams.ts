/*
 * Byte-stream adapters for `MqttClient`:
 *   - Electron raw TCP socket IPC (`tcpMqttStream`, port 1883 — exact same broker port as the ESP32)
 *   - Browser WebSocket (`wsMqttStream`, `ws://` / `wss://` with the `'mqtt'` subprotocol)
 */

export interface MqttByteStream {
  write(data: Uint8Array): Promise<void>
  close(): void
  onData(handler: (chunk: Uint8Array) => void): () => void
  onClosed(handler: (reason?: string) => void): () => void
}

/** Structural match for `DesktopMqttBridge` (kept independent of `app/`). */
export interface TcpSocketBridge {
  connect(host: string, port: number): Promise<number>
  write(id: number, data: Uint8Array): Promise<void>
  close(id: number): void
  onData(handler: (id: number, data: Uint8Array) => void): () => void
  onClosed(handler: (id: number) => void): () => void
  onError(handler: (id: number, message: string) => void): () => void
}

/** Opens a raw TCP byte stream via the Electron desktop bridge. */
export const tcpMqttStream = async (bridge: TcpSocketBridge, host: string, port: number): Promise<MqttByteStream> => {
  const socketId = await bridge.connect(host, port)
  let closed = false
  let lastError: string | undefined
  const dataHandlers = new Set<(chunk: Uint8Array) => void>()
  const closedHandlers = new Set<(reason?: string) => void>()
  const offData = bridge.onData((id, data) => {
    if (id !== socketId) return
    const bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
    dataHandlers.forEach((h) => h(bytes))
  })
  const offError = bridge.onError((id, msg) => {
    if (id === socketId) lastError = msg
  })
  const offClosed = bridge.onClosed((id) => {
    if (id !== socketId || closed) return
    closed = true
    cleanup()
    closedHandlers.forEach((h) => h(lastError ?? 'Connection closed by broker'))
  })
  const cleanup = () => {
    offData()
    offError()
    offClosed()
  }
  return {
    write: (data) => bridge.write(socketId, data),
    close: () => {
      if (closed) return
      closed = true
      cleanup()
      bridge.close(socketId)
    },
    onData: (h) => { dataHandlers.add(h); return () => dataHandlers.delete(h) },
    onClosed: (h) => { closedHandlers.add(h); return () => closedHandlers.delete(h) },
  }
}

/** Opens an MQTT-over-WebSocket byte stream (`ws://` or `wss://`). */
export const wsMqttStream = (url: string, timeoutMs = 10_000): Promise<MqttByteStream> =>
  new Promise((resolve, reject) => {
    let ws: WebSocket
    try {
      ws = new WebSocket(url, 'mqtt')
    } catch (error) {
      reject(error instanceof Error ? error : new Error(String(error)))
      return
    }
    ws.binaryType = 'arraybuffer'
    let settled = false
    let closed = false
    const dataHandlers = new Set<(chunk: Uint8Array) => void>()
    const closedHandlers = new Set<(reason?: string) => void>()
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      try { ws.close() } catch { /* ignore */ }
      reject(new Error(`Timed out connecting to ${url}`))
    }, timeoutMs)

    ws.onopen = () => {
      clearTimeout(timer)
      if (settled) return
      settled = true
      resolve({
        write: (data) => {
          if (ws.readyState !== WebSocket.OPEN) return Promise.reject(new Error('WebSocket is closed'))
          ws.send(data.slice().buffer)
          return Promise.resolve()
        },
        close: () => {
          if (closed) return
          closed = true
          try { ws.close() } catch { /* ignore */ }
        },
        onData: (h) => { dataHandlers.add(h); return () => dataHandlers.delete(h) },
        onClosed: (h) => { closedHandlers.add(h); return () => closedHandlers.delete(h) },
      })
    }
    ws.onerror = () => {
      if (!settled) {
        clearTimeout(timer)
        settled = true
        reject(new Error(`Could not connect to WebSocket broker at ${url}`))
      }
    }
    ws.onmessage = (event) => {
      if (event.data instanceof ArrayBuffer) {
        const bytes = new Uint8Array(event.data)
        dataHandlers.forEach((h) => h(bytes))
      }
    }
    ws.onclose = (event) => {
      clearTimeout(timer)
      if (!settled) {
        settled = true
        reject(new Error(event.reason || `WebSocket closed (${event.code})`))
        return
      }
      if (closed) return
      closed = true
      closedHandlers.forEach((h) => h(event.reason || 'WebSocket connection closed'))
    }
  })
