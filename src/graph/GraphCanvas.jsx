import { useEffect, useRef } from 'react'
import { drawScene, createStars, screenToWorld, worldToScreen, nodeScale, nodeScreenRadius } from './render.js'

const EXIT_MS = 340
const ZOOM_MIN = 0.06
const ZOOM_MAX = 2.5

export default function GraphCanvas({
  engine,
  clusterIds,
  path,
  pathPickIds,
  onNodeClick,
  onHoverChange,
  controlsRef,
}) {
  const canvasRef = useRef(null)
  const transformRef = useRef({ x: 0, y: 0, k: 1 })
  const cameraTargetRef = useRef(null) // { x, y, k } the camera glides toward
  const starsRef = useRef(createStars())
  const propsRef = useRef({})
  propsRef.current = { clusterIds, path, pathPickIds, onNodeClick, onHoverChange }
  const hoverRef = useRef(null)
  const pointerRef = useRef({ mode: null, id: null, startX: 0, startY: 0, moved: false })
  // every finger/mouse currently down — two at once means a pinch
  const touchesRef = useRef(new Map())

  // dev-only hook so browser automation can locate nodes on screen
  useEffect(() => {
    if (!import.meta.env.DEV) return
    window.__mm = {
      nodeScreenPositions: () => {
        const t = transformRef.current
        return [...engine.nodesRef.current.values()].map((n) => ({
          id: n.id,
          name: n.person.name,
          x: n.x * t.k + t.x,
          y: n.y * t.k + t.y,
          wx: n.x,
          wy: n.y,
        }))
      },
    }
    return () => {
      delete window.__mm
    }
  }, [engine])

  // center the world origin on first mount
  useEffect(() => {
    const canvas = canvasRef.current
    transformRef.current = {
      x: canvas.clientWidth / 2,
      y: canvas.clientHeight / 2,
      k: 1,
    }
  }, [])

  // ---- imperative camera controls for the UI ----
  useEffect(() => {
    if (!controlsRef) return
    const canvas = canvasRef.current

    const clampK = (k) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, k))

    controlsRef.current = {
      zoomBy(factor) {
        const t = cameraTargetRef.current ?? transformRef.current
        const w = canvas.clientWidth
        const h = canvas.clientHeight
        const k = clampK(t.k * factor)
        cameraTargetRef.current = {
          x: w / 2 - ((w / 2 - t.x) / t.k) * k,
          y: h / 2 - ((h / 2 - t.y) / t.k) * k,
          k,
        }
      },
      centerOn(id, kOverride) {
        const node = engine.nodesRef.current.get(id)
        if (!node) return
        const t = transformRef.current
        const w = canvas.clientWidth
        const h = canvas.clientHeight
        // if the node is already comfortably on screen, don't move the camera —
        // the map shifting under the cursor makes clicking feel chaotic
        if (kOverride == null) {
          const sx = node.x * t.k + t.x
          const sy = node.y * t.k + t.y
          if (Math.abs(sx - w / 2) < w * 0.3 && Math.abs(sy - h / 2) < h * 0.3) return
        }
        const k = clampK(kOverride ?? t.k)
        cameraTargetRef.current = {
          x: w / 2 - node.x * k,
          y: h / 2 - node.y * k,
          k,
        }
      },
      fit(ids) {
        let nodes = [...engine.nodesRef.current.values()]
        if (ids) nodes = nodes.filter((n) => ids.has(n.id))
        if (nodes.length === 0) return
        let minX = Infinity
        let maxX = -Infinity
        let minY = Infinity
        let maxY = -Infinity
        for (const n of nodes) {
          minX = Math.min(minX, n.x)
          maxX = Math.max(maxX, n.x)
          minY = Math.min(minY, n.y)
          maxY = Math.max(maxY, n.y)
        }
        const w = canvas.clientWidth
        const h = canvas.clientHeight
        const pad = 120
        const k = clampK(
          Math.min((w - pad * 2) / Math.max(1, maxX - minX), (h - pad * 2) / Math.max(1, maxY - minY), 1),
        )
        cameraTargetRef.current = {
          x: w / 2 - ((minX + maxX) / 2) * k,
          y: h / 2 - ((minY + maxY) / 2) * k,
          k,
        }
      },
    }
    return () => {
      if (controlsRef) controlsRef.current = null
    }
  }, [controlsRef, engine])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    let raf
    const dpr = window.devicePixelRatio || 1

    const resize = () => {
      canvas.width = canvas.clientWidth * dpr
      canvas.height = canvas.clientHeight * dpr
    }
    resize()
    window.addEventListener('resize', resize)
    // block the browser's own pinch-zoom/back-swipe so gestures drive the map
    const blockNative = (e) => e.preventDefault()
    canvas.addEventListener('wheel', blockNative, { passive: false })

    const loop = () => {
      const now = performance.now()
      const w = canvas.clientWidth
      const h = canvas.clientHeight
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

      // glide the camera toward its target, if one is set
      const target = cameraTargetRef.current
      if (target) {
        const t = transformRef.current
        t.x += (target.x - t.x) * 0.18
        t.y += (target.y - t.y) * 0.18
        t.k += (target.k - t.k) * 0.18
        if (
          Math.abs(target.x - t.x) < 0.5 &&
          Math.abs(target.y - t.y) < 0.5 &&
          Math.abs(target.k - t.k) < 0.002
        ) {
          t.x = target.x
          t.y = target.y
          t.k = target.k
          cameraTargetRef.current = null
        }
      }

      // drop fully-exited nodes
      engine.exitingRef.current = engine.exitingRef.current.filter(
        (n) => now - n.exitAt < EXIT_MS,
      )

      const { clusterIds, path, pathPickIds } = propsRef.current
      drawScene(ctx, {
        width: w,
        height: h,
        transform: transformRef.current,
        now,
        stars: starsRef.current,
        nodes: [...engine.nodesRef.current.values()],
        exiting: engine.exitingRef.current,
        links: engine.linksRef.current,
        expandedIds: engine.expandedRef.current,
        seedId: engine.seedId,
        hoverId: hoverRef.current,
        clusterIds,
        path,
        pathPickIds: pathPickIds ?? [],
      })
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      canvas.removeEventListener('wheel', blockNative)
    }
  }, [engine])

  const hitTest = (sx, sy) => {
    const t = transformRef.current
    const now = performance.now()
    let best = null
    let bestD = Infinity
    for (const n of engine.nodesRef.current.values()) {
      const s = worldToScreen(t, n.x, n.y)
      const r = nodeScreenRadius(t.k, nodeScale(n, now)) + 6
      const d = Math.hypot(sx - s.x, sy - s.y)
      if (d < r && d < bestD) {
        best = n
        bestD = d
      }
    }
    return best
  }

  const setHover = (node, sx, sy) => {
    const id = node?.id ?? null
    if (hoverRef.current !== id) {
      hoverRef.current = id
      propsRef.current.onHoverChange(node ? { person: node.person, x: sx, y: sy } : null)
    }
  }

  const onPointerDown = (e) => {
    cameraTargetRef.current = null // user takes over the camera
    const rect = e.currentTarget.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    e.currentTarget.setPointerCapture(e.pointerId)
    touchesRef.current.set(e.pointerId, { x: sx, y: sy })
    if (touchesRef.current.size === 2) {
      // second finger lands: whatever the first was doing becomes a pinch
      if (pointerRef.current.mode === 'node' && pointerRef.current.moved) {
        engine.getSim().alphaTarget(0)
      }
      pointerRef.current = { mode: 'pinch', id: null, moved: true }
      return
    }
    if (touchesRef.current.size > 2) return // extra fingers don't steer
    const node = hitTest(sx, sy)
    pointerRef.current = {
      mode: node ? 'node' : 'pan',
      id: node?.id ?? null,
      startX: sx,
      startY: sy,
      lastX: sx,
      lastY: sy,
      moved: false,
    }
    // note: no sim reheat here — a plain click must never move the map
  }

  const onPointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const p = pointerRef.current
    const t = transformRef.current

    if (p.mode === 'pinch') {
      const pts = touchesRef.current
      if (pts.size >= 2 && pts.has(e.pointerId)) {
        const [a, b] = [...pts.values()]
        const prevCx = (a.x + b.x) / 2
        const prevCy = (a.y + b.y) / 2
        const prevD = Math.hypot(a.x - b.x, a.y - b.y)
        pts.set(e.pointerId, { x: sx, y: sy })
        const [a2, b2] = [...pts.values()]
        const cx = (a2.x + b2.x) / 2
        const cy = (a2.y + b2.y) / 2
        const d = Math.hypot(a2.x - b2.x, a2.y - b2.y)
        const k = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, t.k * (prevD > 0 ? d / prevD : 1)))
        // keep the world point between the fingers pinned under them
        t.x = cx - ((prevCx - t.x) / t.k) * k
        t.y = cy - ((prevCy - t.y) / t.k) * k
        t.k = k
      }
      return
    }
    if (touchesRef.current.has(e.pointerId)) {
      touchesRef.current.set(e.pointerId, { x: sx, y: sy })
    }

    if (!p.mode) {
      const node = hitTest(sx, sy)
      setHover(node, sx, sy)
      e.currentTarget.style.cursor = node ? 'pointer' : 'grab'
      return
    }

    if (!p.moved && Math.hypot(sx - p.startX, sy - p.startY) > 5) {
      p.moved = true
      // only now does a node-press become a drag; a gentle reheat lets the
      // dragged node glide while everything else stays pinned
      if (p.mode === 'node') engine.getSim().alphaTarget(0.12).restart()
    }

    if (p.mode === 'pan') {
      t.x += sx - p.lastX
      t.y += sy - p.lastY
    } else if (p.mode === 'node') {
      const node = engine.nodesRef.current.get(p.id)
      if (node) {
        const wpt = screenToWorld(t, sx, sy)
        node.fx = wpt.x
        node.fy = wpt.y
      }
    }
    p.lastX = sx
    p.lastY = sy
  }

  const onPointerUp = (e) => {
    const p = pointerRef.current
    touchesRef.current.delete(e.pointerId)
    e.currentTarget.releasePointerCapture(e.pointerId)
    if (p.mode === 'pinch') {
      // one finger lifts: keep panning with whichever finger stayed down
      const rest = [...touchesRef.current.values()][0]
      pointerRef.current = rest
        ? { mode: 'pan', id: null, startX: rest.x, startY: rest.y, lastX: rest.x, lastY: rest.y, moved: true }
        : { mode: null, id: null, moved: false }
      return
    }
    if (p.mode === 'node') {
      if (p.moved) {
        // dragged: leave the node pinned exactly where it was dropped
        engine.getSim().alphaTarget(0)
      } else {
        // touch has no hover — a tap is also how you see someone's card
        if (e.pointerType === 'touch') {
          const node = engine.nodesRef.current.get(p.id)
          if (node) setHover(node, p.lastX, p.lastY)
        }
        propsRef.current.onNodeClick(p.id)
      }
    } else if (p.mode === 'pan' && !p.moved && e.pointerType === 'touch') {
      setHover(null) // tap on empty space dismisses the card
    }
    pointerRef.current = { mode: null, id: null, moved: false }
  }

  const onPointerCancel = (e) => {
    touchesRef.current.delete(e.pointerId)
    if (pointerRef.current.mode === 'node' && pointerRef.current.moved) {
      engine.getSim().alphaTarget(0)
    }
    pointerRef.current = { mode: null, id: null, moved: false }
  }

  const onWheel = (e) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    // Accumulate onto the camera target and let the render loop glide there —
    // this is what makes trackpad pinch/scroll zoom feel eased instead of
    // jumping frame to frame. Pinch gestures arrive as wheel events too.
    const base = cameraTargetRef.current ?? { ...transformRef.current }
    const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.008 : 0.0022))
    const k = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, base.k * factor))
    // keep the world point under the cursor fixed while zooming
    const wx = (sx - base.x) / base.k
    const wy = (sy - base.y) / base.k
    cameraTargetRef.current = { x: sx - wx * k, y: sy - wy * k, k }
  }

  return (
    <canvas
      ref={canvasRef}
      className="h-full w-full touch-none"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      // touch "leaves" on every finger-lift, which would dismiss a just-tapped card
      onPointerLeave={(e) => e.pointerType !== 'touch' && setHover(null)}
      onWheel={onWheel}
    />
  )
}
