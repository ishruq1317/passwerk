import { useEffect, useRef, useState, type RefObject } from 'react'

type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> }

let detectorPromise: Promise<Detector> | null = null
/** The browser's BarcodeDetector where it exists, else the zxing-based ponyfill with a self-hosted wasm file. */
function getDetector(): Promise<Detector> {
  return (detectorPromise ??= (async () => {
    const native = (window as unknown as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector
    if (native && (await native.getSupportedFormats()).includes('qr_code')) return new native({ formats: ['qr_code'] })
    const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
      import('barcode-detector/ponyfill'),
      import('zxing-wasm/reader/zxing_reader.wasm?url'),
    ])
    prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } })
    return new BarcodeDetector({ formats: ['qr_code'] }) as unknown as Detector
  })())
}

export type CameraState = 'starting' | 'running' | 'denied' | 'unavailable' | 'paused'

/** Camera frames are decoded on the device and never leave it. */
export function useQrScanner(video: RefObject<HTMLVideoElement | null>, active: boolean, onCode: (text: string) => void) {
  const [state, setState] = useState<CameraState>('starting')
  const [torch, setTorch] = useState<{ supported: boolean; on: boolean }>({ supported: false, on: false })
  const track = useRef<MediaStreamTrack | null>(null)
  const cb = useRef(onCode)
  cb.current = onCode

  useEffect(() => {
    if (!active) { setState('paused'); return }
    let stop = false
    let stream: MediaStream | null = null
    let timer = 0
    setState('starting')
    ;(async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setState('unavailable'); return }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } }, audio: false })
      } catch (e) {
        setState((e as DOMException).name === 'NotAllowedError' ? 'denied' : 'unavailable')
        return
      }
      if (stop) { stream.getTracks().forEach((t) => t.stop()); return }
      const v = video.current!
      v.srcObject = stream
      await v.play().catch(() => {})
      track.current = stream.getVideoTracks()[0] ?? null
      const caps = (track.current?.getCapabilities?.() ?? {}) as { torch?: boolean }
      setTorch({ supported: Boolean(caps.torch), on: false })
      setState('running')
      const detector = await getDetector()
      const tick = async () => {
        if (stop) return
        if (v.readyState >= 2) {
          try {
            const codes = await detector.detect(v)
            if (codes[0]?.rawValue && !stop) { cb.current(codes[0].rawValue); return }
          } catch { /* keep scanning */ }
        }
        timer = window.setTimeout(tick, 120)
      }
      void tick()
    })()
    return () => {
      stop = true
      clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
      track.current = null
    }
  }, [active, video])

  const toggleTorch = async () => {
    const on = !torch.on
    await track.current?.applyConstraints({ advanced: [{ torch: on } as MediaTrackConstraintSet] }).catch(() => {})
    setTorch((t) => ({ ...t, on }))
  }
  return { state, torch, toggleTorch }
}

/** Keeps the screen on while showing the card to a checker (where the Wake Lock API exists). */
export function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    const request = () => nav.wakeLock?.request('screen').then((l) => { lock = l }).catch(() => {})
    void request()
    const onVis = () => { if (document.visibilityState === 'visible') void request() }
    document.addEventListener('visibilitychange', onVis)
    return () => { document.removeEventListener('visibilitychange', onVis); void lock?.release() }
  }, [])
}
