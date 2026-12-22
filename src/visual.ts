import * as T from 'three'

export function renderer(container: HTMLElement, alpha = false) {
  const engine = new T.WebGLRenderer({ antialias: true, alpha, powerPreference: 'high-performance' })
  engine.setPixelRatio(Math.min(devicePixelRatio, 1.6))
  container.append(engine.domElement)
  return engine
}

export function fit(container: HTMLElement, camera: T.PerspectiveCamera, engine: T.WebGLRenderer) {
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container
    if (w * h === 0) return
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    engine.setSize(w, h, false)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(container)
  resize()
  return () => {
    observer.disconnect()
    engine.dispose()
    engine.domElement.remove()
  }
}

export function dispose(obj: T.Object3D) {
  obj.traverse((o) => {
    if (o instanceof T.Mesh || o instanceof T.Points || o instanceof T.Sprite) {
      o.geometry?.dispose()
      if (o instanceof T.InstancedMesh) o.dispose()
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        m.map?.dispose()
        m.alphaMap?.dispose()
        m.dispose()
      }
    }
  })
  obj.removeFromParent()
}
export function sun(color: number, strength: number, x: number, y: number, z: number) {
  const light = new T.DirectionalLight(color, strength)
  light.position.set(x, y, z)
  return light
}
let sound: boolean = localStorage.getItem('sound') !== 'off'
let audio: AudioContext | undefined
export function chime(pitch = 520, volume = 0.05) {
  if (!sound || !window.AudioContext) return
  const a = (audio ??= new AudioContext())
  if (a.state === 'suspended') void a.resume()
  for (const [i, f] of [pitch, pitch * 1.496].entries()) {
    const osc = a.createOscillator(),
      gain = a.createGain()
    osc.frequency.value = f
    osc.type = i ? 'sine' : 'triangle'
    const t = a.currentTime + i * 0.05
    gain.gain.setValueAtTime(volume / (i + 1), t)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.4)
    osc.connect(gain).connect(a.destination)
    osc.start(t)
    osc.stop(t + 0.45)
  }
}
export function toggleSound() {
  sound = !sound
  localStorage.setItem('sound', sound ? 'on' : 'off')
  chime()
  return sound
}
export const hasSound = () => sound
