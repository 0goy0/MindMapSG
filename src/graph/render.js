import { polygonHull } from 'd3-polygon'
import { REL_TYPES } from '../data/graph.js'

export const NODE_R = 26

// Nodes shrink as you zoom out but never vanish — far away they stay as
// readable dots, like town markers on a map.
export function nodeScreenRadius(k, scale) {
  return Math.max(NODE_R * k, 6) * scale
}

const ENTER_MS = 550
const EXIT_MS = 320
const PATH_HOP_MS = 420

const INK = 'oklch(0.28 0.03 60)'
const HONEY = 'oklch(0.842 0.165 91.3)'

function easeOutBack(t) {
  const c1 = 1.70158
  const c3 = c1 + 1
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2)
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3)
}

export function worldToScreen(t, x, y) {
  return { x: x * t.k + t.x, y: y * t.k + t.y }
}

export function screenToWorld(t, x, y) {
  return { x: (x - t.x) / t.k, y: (y - t.y) / t.k }
}

export function nodeScale(node, now) {
  if (node.exitAt != null) {
    return Math.max(0, 1 - (now - node.exitAt) / EXIT_MS)
  }
  const t = Math.min(1, Math.max(0, (now - node.enterAt) / ENTER_MS))
  return easeOutBack(t)
}

// kept for API compatibility; the warm theme draws a paper dot-grid instead
export function createStars() {
  return []
}

// White paper with a faint warm dot-grid that pans/zooms with the world —
// gives the "big map" feel without competing with the graph.
function drawBackground(ctx, w, h, transform) {
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)

  const k = transform.k
  const gridAlpha = Math.min(1, Math.max(0, (k - 0.25) / 0.5)) * 0.55
  if (gridAlpha <= 0.02) return

  const step = 64 // world units
  const x0 = Math.floor(-transform.x / k / step) * step
  const y0 = Math.floor(-transform.y / k / step) * step
  const x1 = (w - transform.x) / k
  const y1 = (h - transform.y) / k

  ctx.save()
  ctx.globalAlpha = gridAlpha
  ctx.fillStyle = 'oklch(0.88 0.015 85)'
  for (let gx = x0; gx <= x1; gx += step) {
    for (let gy = y0; gy <= y1; gy += step) {
      ctx.beginPath()
      ctx.arc(gx * k + transform.x, gy * k + transform.y, 1.4, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}

function edgeGeometry(t, sn, tn) {
  const a = worldToScreen(t, sn.x, sn.y)
  const b = worldToScreen(t, tn.x, tn.y)
  const mx = (a.x + b.x) / 2
  const my = (a.y + b.y) / 2
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.hypot(dx, dy) || 1
  // gentle perpendicular bow so parallel edges don't stack into straight rods
  const bow = Math.min(26, len * 0.09)
  const cx = mx - (dy / len) * bow
  const cy = my + (dx / len) * bow
  return { a, b, cx, cy, len, midX: 0.25 * a.x + 0.5 * cx + 0.25 * b.x, midY: 0.25 * a.y + 0.5 * cy + 0.25 * b.y }
}

function roundedPill(ctx, x, y, w, h) {
  const r = h / 2
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function drawClusterHull(ctx, t, members) {
  if (members.length === 0) return
  const pts = members.map((n) => {
    const s = worldToScreen(t, n.x, n.y)
    return [s.x, s.y]
  })
  let cx = 0
  let cy = 0
  for (const [x, y] of pts) {
    cx += x
    cy += y
  }
  cx /= pts.length
  cy /= pts.length
  const pad = 48 * Math.min(1.4, t.k)

  ctx.save()
  ctx.fillStyle = 'oklch(0.842 0.165 91.3 / 0.14)'
  ctx.strokeStyle = 'oklch(0.72 0.14 88 / 0.6)'
  ctx.lineWidth = 1.5

  const hull = pts.length >= 3 ? polygonHull(pts) : null
  if (hull) {
    ctx.beginPath()
    hull.forEach(([x, y], i) => {
      const dx = x - cx
      const dy = y - cy
      const d = Math.hypot(dx, dy) || 1
      const px = x + (dx / d) * pad
      const py = y + (dy / d) * pad
      if (i === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    })
    ctx.closePath()
  } else {
    let maxD = 0
    for (const [x, y] of pts) maxD = Math.max(maxD, Math.hypot(x - cx, y - cy))
    ctx.beginPath()
    ctx.arc(cx, cy, maxD + pad, 0, Math.PI * 2)
  }
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

export function drawScene(ctx, view) {
  const {
    width: w,
    height: h,
    transform: t,
    now,
    nodes,
    exiting,
    links,
    expandedIds,
    seedId,
    hoverId,
    clusterIds,
    path, // { nodes, nodeSet, edgeIds, order, startedAt } | null
    pathPickIds,
  } = view

  drawBackground(ctx, w, h, t)

  const nodeById = new Map(nodes.map((n) => [n.id, n]))
  const dimmedNode = (id) => {
    if (path) return !path.nodeSet.has(id)
    if (clusterIds && clusterIds.size > 0) return !clusterIds.has(id)
    return false
  }

  if (!path && clusterIds && clusterIds.size >= 2) {
    drawClusterHull(
      ctx,
      t,
      nodes.filter((n) => clusterIds.has(n.id)),
    )
  }

  const labelCandidates = []

  // ---- edges ----
  for (const link of links) {
    const sn = nodeById.get(link.source.id ?? link.source)
    const tn = nodeById.get(link.target.id ?? link.target)
    if (!sn || !tn) continue
    const sScale = nodeScale(sn, now)
    const tScale = nodeScale(tn, now)
    const appear = Math.min(sScale, tScale)
    if (appear <= 0) continue

    const geo = edgeGeometry(t, sn, tn)
    const color = REL_TYPES[link.type].color
    const onPath = path?.edgeIds.has(link.id)
    const isHoverEdge = hoverId && (sn.id === hoverId || tn.id === hoverId)
    const isSpoke = expandedIds.has(sn.id) || expandedIds.has(tn.id)
    let alpha = isSpoke ? 0.8 * appear : 0.35 * appear
    if (dimmedNode(sn.id) || dimmedNode(tn.id)) alpha = 0.08
    else if (clusterIds && clusterIds.size > 0) alpha = 0.9
    if (isHoverEdge) alpha = 1
    if (path && !onPath) alpha = 0.06

    if (onPath) {
      const idx = path.order.get(link.id)
      const lit = easeOutCubic(
        Math.min(1, Math.max(0, (now - path.startedAt - idx * PATH_HOP_MS) / PATH_HOP_MS)),
      )
      if (lit > 0) {
        ctx.save()
        ctx.globalAlpha = lit
        ctx.strokeStyle = color
        ctx.lineWidth = 5
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(geo.a.x, geo.a.y)
        ctx.quadraticCurveTo(geo.cx, geo.cy, geo.b.x, geo.b.y)
        ctx.stroke()
        // flowing ink core marks direction of the story
        ctx.strokeStyle = 'oklch(0.28 0.03 60 / 0.55)'
        ctx.lineWidth = 1.6
        ctx.setLineDash([9, 13])
        ctx.lineDashOffset = -now / 18
        ctx.stroke()
        ctx.restore()
        labelCandidates.push({ geo, link, color, alpha: lit, forced: true })
      } else {
        ctx.save()
        ctx.globalAlpha = 0.15
        ctx.strokeStyle = color
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(geo.a.x, geo.a.y)
        ctx.quadraticCurveTo(geo.cx, geo.cy, geo.b.x, geo.b.y)
        ctx.stroke()
        ctx.restore()
      }
      continue
    }

    ctx.save()
    ctx.globalAlpha = alpha
    ctx.strokeStyle = color
    ctx.lineWidth = isHoverEdge ? 3 : 2
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(geo.a.x, geo.a.y)
    ctx.quadraticCurveTo(geo.cx, geo.cy, geo.b.x, geo.b.y)
    ctx.stroke()
    ctx.restore()

    const labelWorthy = alpha > 0.25 && geo.len > 130 && (t.k > 0.3 || isHoverEdge)
    if (labelWorthy) labelCandidates.push({ geo, link, color, alpha })
  }

  // ---- edge labels (screen space, decluttered) ----
  ctx.font = '600 11px "Plus Jakarta Sans", system-ui, sans-serif'
  const placed = []
  labelCandidates.sort((a, b) => (b.forced ? 1 : 0) - (a.forced ? 1 : 0) || b.alpha - a.alpha)
  for (const { geo, link, color, alpha, forced } of labelCandidates) {
    const text = link.label
    const tw = ctx.measureText(text).width
    const bw = tw + 16
    const bh = 19
    const x = geo.midX - bw / 2
    const y = geo.midY - bh / 2
    if (!forced && placed.some((p) => Math.abs(p.x - x) < (p.w + bw) / 2 && Math.abs(p.y - y) < 21))
      continue
    placed.push({ x, y, w: bw })
    ctx.save()
    ctx.globalAlpha = Math.min(1, alpha + 0.25)
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = color
    ctx.lineWidth = 1.2
    roundedPill(ctx, x, y, bw, bh)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, geo.midX, geo.midY + 0.5)
    ctx.restore()
  }

  // ---- nodes (exiting first, then live) ----
  const drawNode = (n, scale) => {
    if (scale <= 0.01) return
    const s = worldToScreen(t, n.x, n.y)
    const r = nodeScreenRadius(t.k, scale)
    const hue = n.person.avatarHue
    const dim = dimmedNode(n.id)
    const isHover = n.id === hoverId
    const isSeed = n.id === seedId
    const isExpanded = expandedIds.has(n.id)
    const isPicked = pathPickIds.includes(n.id)
    const onPath = path?.nodeSet.has(n.id)

    ctx.save()
    ctx.globalAlpha = dim ? 0.15 : 1

    // soft paper shadow instead of a glow
    ctx.save()
    ctx.shadowColor = 'oklch(0.4 0.05 70 / 0.28)'
    ctx.shadowBlur = isHover ? 18 : 10
    ctx.shadowOffsetY = 3
    ctx.fillStyle = `hsl(${hue}, 58%, 54%)`
    ctx.beginPath()
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    // subtle top-light so discs feel like stickers, not flat dots
    const shine = ctx.createRadialGradient(
      s.x - r * 0.3,
      s.y - r * 0.4,
      r * 0.1,
      s.x,
      s.y,
      r * 1.05,
    )
    shine.addColorStop(0, 'rgba(255,255,255,0.28)')
    shine.addColorStop(1, 'rgba(255,255,255,0)')
    ctx.fillStyle = shine
    ctx.beginPath()
    ctx.arc(s.x, s.y, r, 0, Math.PI * 2)
    ctx.fill()

    // rings mark state: seed, expanded, picked, on-path
    if (isSeed || isExpanded || isPicked || onPath) {
      ctx.strokeStyle = isPicked || onPath ? INK : `hsl(${hue}, 45%, 38%)`
      ctx.lineWidth = isPicked || onPath ? 2.5 : 1.8
      ctx.beginPath()
      ctx.arc(s.x, s.y, r + (isPicked || onPath ? 4.5 : 3), 0, Math.PI * 2)
      ctx.stroke()
    }
    if (isHover) {
      ctx.strokeStyle = HONEY
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(s.x, s.y, r + 5.5, 0, Math.PI * 2)
      ctx.stroke()
    }

    // initials
    if (r > 7) {
      const initials = n.person.name
        .split(' ')
        .slice(0, 2)
        .map((p) => p[0])
        .join('')
      ctx.fillStyle = 'rgba(255,255,255,0.97)'
      ctx.font = `700 ${Math.max(8, r * 0.6)}px "Plus Jakarta Sans", system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(initials, s.x, s.y + r * 0.04)
    }

    // name label: ink with a white halo so it stays readable over edges
    if ((r > 10 && !dim) || isHover) {
      ctx.font = `${isHover ? 700 : 600} 12.5px "Plus Jakarta Sans", system-ui, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      ctx.lineWidth = 4
      ctx.strokeStyle = 'rgba(255,255,255,0.92)'
      ctx.strokeText(n.person.name, s.x, s.y + r + 7)
      ctx.fillStyle = INK
      ctx.fillText(n.person.name, s.x, s.y + r + 7)
    }
    ctx.restore()
  }

  for (const n of exiting) {
    const scale = nodeScale(n, now)
    const p = 1 - scale
    // slide back toward the collapsing parent as it shrinks
    n.x = n.x + (n.exitTo.x - n.x) * p * 0.2
    n.y = n.y + (n.exitTo.y - n.y) * p * 0.2
    drawNode(n, scale)
  }
  for (const n of nodes) drawNode(n, nodeScale(n, now))
}
