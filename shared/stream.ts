import type { View } from './protocol.js'

// WebSocket delivery is ordered and reliable. Only advance the cache for a
// frame actually enqueued on this connection. Reconnects start a new stream.
export class SnapshotStream {
  private sections = new Map<string, string>()
  private lastFull = 0
  private zone = -1
  encode(v: View) {
    const full = v.me.zone !== this.zone || v.now - this.lastFull >= 2000
    if (full) {
      this.zone = v.me.zone
      this.lastFull = v.now
      this.sections.clear()
    }
    const fields: string[] = []
    for (const [name, value] of Object.entries(v)) {
      const data = JSON.stringify(value)
      if (name !== 'me' && name !== 'now') {
        if (this.sections.get(name) === data) continue
        this.sections.set(name, data)
      }
      fields.push('"' + name + '":' + data)
    }
    return '{' + fields.join(',') + '}'
  }
}
export function readFrame(prev: View | undefined, text: string): View {
  const next = JSON.parse(text)
  // me always replaces the previous object, including cleared optional fields.
  return prev ? { ...prev, ...next } : next
}
