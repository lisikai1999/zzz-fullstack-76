<template>
  <div class="waveform-container">
    <div class="waveform-header">
      <span class="title">波形查看器</span>
      <span v-if="store.simResult" class="info">
        关键路径: {{ store.simResult.critical_path_delay_ns.toFixed(2) }} ns |
        {{ store.simResult.num_cycles_simulated }} 周期
      </span>
      <div class="zoom-controls">
        <button @click="zoomIn">+</button>
        <button @click="zoomOut">−</button>
        <button @click="resetView">重置</button>
      </div>
    </div>
    <div class="waveform-body" @click="onCanvasClick" @wheel.prevent="onWheel">
      <canvas ref="waveCanvas" class="wave-canvas"></canvas>
      <div v-if="!store.simResult" class="no-data">运行仿真后显示波形</div>
      <div v-if="cursorTime !== null" class="cursor-info">
        游标: {{ cursorTime.toFixed(2) }} ns
        <span v-if="cursor2Time !== null"> | Δ = {{ Math.abs(cursor2Time - cursorTime).toFixed(2) }} ns</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, onMounted, nextTick } from 'vue'
import { useCircuitStore } from '../store/circuit.js'

const store = useCircuitStore()
const waveCanvas = ref(null)
const timeScale = ref(10)
const timeOffset = ref(0)
const cursorTime = ref(null)
const cursor2Time = ref(null)

const SIGNAL_HEIGHT = 28
const SIGNAL_GAP = 6
const LABEL_WIDTH = 110
const TOP_MARGIN = 28
const LEVEL_LABEL_WIDTH = 18

onMounted(() => {
  renderWaveforms()
})

watch(() => store.simResult, () => {
  nextTick(renderWaveforms)
}, { deep: true })

function renderWaveforms() {
  const canvas = waveCanvas.value
  if (!canvas) return
  const result = store.simResult
  if (!result || !result.waveforms.length) return

  const dpr = window.devicePixelRatio || 1
  canvas.width = canvas.clientWidth * dpr
  canvas.height = canvas.clientHeight * dpr
  const ctx = canvas.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const canvasW = canvas.clientWidth
  const canvasH = canvas.clientHeight
  ctx.clearRect(0, 0, canvasW, canvasH)

  const waveforms = result.waveforms
  const clockPeriod = store.clockPeriodNs
  const waveAreaLeft = LABEL_WIDTH + LEVEL_LABEL_WIDTH
  const waveAreaWidth = canvasW - waveAreaLeft

  // Draw time axis background
  ctx.fillStyle = '#fafafa'
  ctx.fillRect(0, 0, canvasW, TOP_MARGIN)

  // Draw clock cycle grid lines and labels
  _drawClockGrid(ctx, clockPeriod, waveAreaLeft, waveAreaWidth, canvasH, waveforms.length)

  // Draw each signal waveform
  for (let i = 0; i < waveforms.length; i++) {
    const wf = waveforms[i]
    const y = TOP_MARGIN + i * (SIGNAL_HEIGHT + SIGNAL_GAP)

    // Signal label
    ctx.fillStyle = '#333'
    ctx.font = '10px monospace'
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillText(truncLabel(wf.signal_name, 14), 4, y + SIGNAL_HEIGHT / 2)

    // H/L level labels
    ctx.fillStyle = '#999'
    ctx.font = '9px monospace'
    ctx.textAlign = 'center'
    ctx.fillText('H', LABEL_WIDTH + LEVEL_LABEL_WIDTH / 2, y + 6)
    ctx.fillText('L', LABEL_WIDTH + LEVEL_LABEL_WIDTH / 2, y + SIGNAL_HEIGHT - 4)

    // Draw waveform trace
    ctx.save()
    ctx.beginPath()
    ctx.rect(waveAreaLeft, y, waveAreaWidth, SIGNAL_HEIGHT)
    ctx.clip()

    // Signal background
    ctx.fillStyle = i % 2 === 0 ? '#fff' : '#f9f9f9'
    ctx.fillRect(waveAreaLeft, y, waveAreaWidth, SIGNAL_HEIGHT)

    // Draw mid-line (reference)
    ctx.strokeStyle = '#eee'
    ctx.lineWidth = 0.5
    ctx.beginPath()
    ctx.moveTo(waveAreaLeft, y + SIGNAL_HEIGHT / 2)
    ctx.lineTo(waveAreaLeft + waveAreaWidth, y + SIGNAL_HEIGHT / 2)
    ctx.stroke()

    // Draw the actual waveform
    ctx.strokeStyle = '#1565c0'
    ctx.lineWidth = 2
    ctx.beginPath()

    const points = wf.waveform
    let started = false
    for (let j = 0; j < points.length; j++) {
      const px = waveAreaLeft + (points[j].time - timeOffset.value) * timeScale.value
      const highY = y + 4
      const lowY = y + SIGNAL_HEIGHT - 4
      const py = points[j].value === 1 ? highY : (points[j].value === 0 ? lowY : y + SIGNAL_HEIGHT / 2)

      if (!started) {
        ctx.moveTo(px, py)
        started = true
      } else {
        // Vertical transition then horizontal
        const prevVal = points[j - 1].value
        const prevPy = prevVal === 1 ? highY : (prevVal === 0 ? lowY : y + SIGNAL_HEIGHT / 2)
        ctx.lineTo(px, prevPy)
        ctx.lineTo(px, py)
      }

      // Extend to next point or end
      const nextTime = j < points.length - 1 ? points[j + 1].time : points[j].time + clockPeriod
      const nextPx = waveAreaLeft + (nextTime - timeOffset.value) * timeScale.value
      ctx.lineTo(nextPx, py)
    }
    ctx.stroke()

    // Fill high regions with translucent blue
    ctx.globalAlpha = 0.08
    ctx.fillStyle = '#1565c0'
    for (let j = 0; j < points.length; j++) {
      if (points[j].value !== 1) continue
      const startPx = waveAreaLeft + (points[j].time - timeOffset.value) * timeScale.value
      const endTime = j < points.length - 1 ? points[j + 1].time : points[j].time + clockPeriod
      const endPx = waveAreaLeft + (endTime - timeOffset.value) * timeScale.value
      ctx.fillRect(startPx, y + 4, endPx - startPx, SIGNAL_HEIGHT - 8)
    }
    ctx.globalAlpha = 1.0

    ctx.restore()

    // Signal separator line
    ctx.strokeStyle = '#e0e0e0'
    ctx.lineWidth = 0.5
    ctx.beginPath()
    ctx.moveTo(0, y + SIGNAL_HEIGHT + SIGNAL_GAP / 2)
    ctx.lineTo(canvasW, y + SIGNAL_HEIGHT + SIGNAL_GAP / 2)
    ctx.stroke()
  }

  // Draw timing violation markers
  _drawViolationMarkers(ctx, result, clockPeriod, waveAreaLeft, waveAreaWidth, waveforms)

  // Draw critical path delay annotation
  _drawCriticalPathAnnotation(ctx, result, clockPeriod, waveAreaLeft, waveAreaWidth, waveforms.length)

  // Draw cursors
  if (cursorTime.value !== null) {
    _drawCursor(ctx, cursorTime.value, '#f44336', canvasH, waveAreaLeft)
  }
  if (cursor2Time.value !== null) {
    _drawCursor(ctx, cursor2Time.value, '#4caf50', canvasH, waveAreaLeft)
  }
}

function _drawViolationMarkers(ctx, result, clockPeriod, areaLeft, areaWidth, waveforms) {
  const violations = result.violations || []
  if (!violations.length) return

  for (const v of violations) {
    const cycle = v.cycle ?? 0
    const t = cycle * clockPeriod + clockPeriod / 2
    const x = areaLeft + (t - timeOffset.value) * timeScale.value
    if (x < areaLeft || x > areaLeft + areaWidth) continue

    // Find signal row for this violation's component
    let row = -1
    for (let i = 0; i < waveforms.length; i++) {
      if (waveforms[i].signal_id && waveforms[i].signal_id.includes(v.component_id)) {
        row = i
        break
      }
    }

    const yTop = TOP_MARGIN
    const yBot = TOP_MARGIN + waveforms.length * (SIGNAL_HEIGHT + SIGNAL_GAP)

    // Red translucent column highlight at the violation cycle
    ctx.save()
    ctx.globalAlpha = 0.12
    ctx.fillStyle = '#f44336'
    const colLeft = areaLeft + (cycle * clockPeriod - timeOffset.value) * timeScale.value
    const colWidth = clockPeriod * timeScale.value
    ctx.fillRect(Math.max(colLeft, areaLeft), yTop, Math.min(colWidth, areaWidth), yBot - yTop)
    ctx.globalAlpha = 1.0

    // Red triangle marker at the violation time point
    const triSize = 7
    ctx.fillStyle = '#d32f2f'
    ctx.beginPath()
    ctx.moveTo(x, yTop)
    ctx.lineTo(x - triSize, yTop - triSize - 2)
    ctx.lineTo(x + triSize, yTop - triSize - 2)
    ctx.closePath()
    ctx.fill()

    // "!" exclamation label
    ctx.fillStyle = '#fff'
    ctx.font = 'bold 8px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('!', x, yTop - triSize + 1)

    // Violation type label below the triangle
    ctx.fillStyle = '#d32f2f'
    ctx.font = '8px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    const label = v.violation_type === 'setup' ? 'Setup' : (v.violation_type === 'hold' ? 'Hold' : 'Viol.')
    ctx.fillText(label, x, yTop + 2)

    // If matched to a row, draw a red dot on that signal track
    if (row >= 0) {
      const signalY = TOP_MARGIN + row * (SIGNAL_HEIGHT + SIGNAL_GAP) + SIGNAL_HEIGHT / 2
      ctx.beginPath()
      ctx.arc(x, signalY, 4, 0, Math.PI * 2)
      ctx.fillStyle = '#d32f2f'
      ctx.fill()
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1
      ctx.stroke()
    }
    ctx.restore()
  }
}

function _drawCriticalPathAnnotation(ctx, result, clockPeriod, areaLeft, areaWidth, numSignals) {
  const cpDelay = result.critical_path_delay_ns
  if (!cpDelay || cpDelay <= 0) return

  const yBase = TOP_MARGIN + numSignals * (SIGNAL_HEIGHT + SIGNAL_GAP) + 4
  const startT = 0
  const endT = cpDelay
  const x1 = areaLeft + (startT - timeOffset.value) * timeScale.value
  const x2 = areaLeft + (endT - timeOffset.value) * timeScale.value

  if (x2 < areaLeft || x1 > areaLeft + areaWidth) return

  const drawX1 = Math.max(x1, areaLeft)
  const drawX2 = Math.min(x2, areaLeft + areaWidth)
  const arrowY = yBase + 8

  ctx.save()
  // Dashed measurement line
  ctx.strokeStyle = '#e65100'
  ctx.lineWidth = 1.5
  ctx.setLineDash([4, 2])
  ctx.beginPath()
  ctx.moveTo(drawX1, arrowY)
  ctx.lineTo(drawX2, arrowY)
  ctx.stroke()
  ctx.setLineDash([])

  // Arrow endpoints
  const arrowSize = 4
  // Left arrow
  if (x1 >= areaLeft) {
    ctx.beginPath()
    ctx.moveTo(drawX1, arrowY)
    ctx.lineTo(drawX1 + arrowSize, arrowY - arrowSize)
    ctx.lineTo(drawX1 + arrowSize, arrowY + arrowSize)
    ctx.closePath()
    ctx.fillStyle = '#e65100'
    ctx.fill()
    // Vertical tick
    ctx.beginPath()
    ctx.moveTo(drawX1, arrowY - 5)
    ctx.lineTo(drawX1, arrowY + 5)
    ctx.stroke()
  }
  // Right arrow
  if (x2 <= areaLeft + areaWidth) {
    ctx.beginPath()
    ctx.moveTo(drawX2, arrowY)
    ctx.lineTo(drawX2 - arrowSize, arrowY - arrowSize)
    ctx.lineTo(drawX2 - arrowSize, arrowY + arrowSize)
    ctx.closePath()
    ctx.fillStyle = '#e65100'
    ctx.fill()
    // Vertical tick
    ctx.beginPath()
    ctx.moveTo(drawX2, arrowY - 5)
    ctx.lineTo(drawX2, arrowY + 5)
    ctx.stroke()
  }

  // Label
  const midX = (drawX1 + drawX2) / 2
  ctx.fillStyle = '#e65100'
  ctx.font = 'bold 10px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillText(`CP: ${cpDelay.toFixed(2)} ns`, midX, arrowY + 6)
  ctx.restore()
}

function _drawClockGrid(ctx, clockPeriod, areaLeft, areaWidth, canvasH, numSignals) {
  const totalSignalHeight = TOP_MARGIN + numSignals * (SIGNAL_HEIGHT + SIGNAL_GAP)
  const startCycle = Math.floor(timeOffset.value / clockPeriod)
  const endTime = timeOffset.value + areaWidth / timeScale.value
  const endCycle = Math.ceil(endTime / clockPeriod)

  for (let cycle = startCycle; cycle <= endCycle; cycle++) {
    const t = cycle * clockPeriod
    const x = areaLeft + (t - timeOffset.value) * timeScale.value
    if (x < areaLeft || x > areaLeft + areaWidth) continue

    // Cycle boundary line
    ctx.strokeStyle = '#e0e0e0'
    ctx.lineWidth = 1
    ctx.setLineDash([])
    ctx.beginPath()
    ctx.moveTo(x, TOP_MARGIN)
    ctx.lineTo(x, totalSignalHeight)
    ctx.stroke()

    // Half-cycle (rising edge) dashed line
    const halfX = areaLeft + (t + clockPeriod / 2 - timeOffset.value) * timeScale.value
    if (halfX > areaLeft && halfX < areaLeft + areaWidth) {
      ctx.strokeStyle = '#f0f0f0'
      ctx.lineWidth = 0.5
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.moveTo(halfX, TOP_MARGIN)
      ctx.lineTo(halfX, totalSignalHeight)
      ctx.stroke()
      ctx.setLineDash([])
    }

    // Cycle number label at top
    ctx.fillStyle = '#666'
    ctx.font = '9px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText(`${cycle}`, x + (clockPeriod * timeScale.value) / 2, 3)

    // Time label
    ctx.fillStyle = '#999'
    ctx.font = '8px monospace'
    ctx.textAlign = 'center'
    ctx.fillText(`${t.toFixed(0)}`, x, TOP_MARGIN - 10)
  }

  // Top axis line
  ctx.strokeStyle = '#ccc'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(areaLeft, TOP_MARGIN)
  ctx.lineTo(areaLeft + areaWidth, TOP_MARGIN)
  ctx.stroke()
}

function _drawCursor(ctx, time, color, height, areaLeft) {
  const x = areaLeft + (time - timeOffset.value) * timeScale.value
  if (x < areaLeft) return
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = 1.5
  ctx.setLineDash([5, 3])
  ctx.beginPath()
  ctx.moveTo(x, TOP_MARGIN)
  ctx.lineTo(x, height)
  ctx.stroke()
  ctx.setLineDash([])

  // Cursor time label
  ctx.fillStyle = color
  ctx.font = '9px monospace'
  ctx.textAlign = 'center'
  ctx.fillText(`${time.toFixed(1)}ns`, x, TOP_MARGIN - 2)
  ctx.restore()
}

function truncLabel(name, maxLen) {
  if (name.length <= maxLen) return name
  const parts = name.split('.')
  if (parts.length > 1) {
    const short = parts[0].slice(0, 6) + '.' + parts[1]
    return short.length <= maxLen ? short : short.slice(0, maxLen - 1) + '…'
  }
  return name.slice(0, maxLen - 1) + '…'
}

function onCanvasClick(e) {
  const rect = waveCanvas.value.getBoundingClientRect()
  const x = e.clientX - rect.left
  const areaLeft = LABEL_WIDTH + LEVEL_LABEL_WIDTH
  if (x < areaLeft) return
  const time = (x - areaLeft) / timeScale.value + timeOffset.value

  if (e.shiftKey) {
    cursor2Time.value = time
  } else {
    cursorTime.value = time
    cursor2Time.value = null
  }
  renderWaveforms()
}

function onWheel(e) {
  const rect = waveCanvas.value.getBoundingClientRect()
  const mx = e.clientX - rect.left
  const areaLeft = LABEL_WIDTH + LEVEL_LABEL_WIDTH
  const worldTime = (mx - areaLeft) / timeScale.value + timeOffset.value

  const delta = e.deltaY > 0 ? 0.8 : 1.25
  const newScale = Math.max(0.1, Math.min(200, timeScale.value * delta))
  timeOffset.value = worldTime - (mx - areaLeft) / newScale
  timeScale.value = newScale
  renderWaveforms()
}

function zoomIn() {
  timeScale.value = Math.min(200, timeScale.value * 1.5)
  renderWaveforms()
}

function zoomOut() {
  timeScale.value = Math.max(0.1, timeScale.value / 1.5)
  renderWaveforms()
}

function resetView() {
  timeScale.value = 10
  timeOffset.value = 0
  cursorTime.value = null
  cursor2Time.value = null
  renderWaveforms()
}
</script>

<style scoped>
.waveform-container {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #fafafa;
  border-top: 1px solid #ddd;
}
.waveform-header {
  display: flex;
  align-items: center;
  padding: 4px 12px;
  gap: 12px;
  border-bottom: 1px solid #eee;
  background: #f0f0f0;
  flex-shrink: 0;
}
.title {
  font-size: 12px;
  font-weight: 600;
  color: #333;
}
.info {
  font-size: 11px;
  color: #666;
}
.zoom-controls {
  margin-left: auto;
  display: flex;
  gap: 4px;
}
.zoom-controls button {
  padding: 2px 8px;
  border: 1px solid #ccc;
  border-radius: 3px;
  background: #fff;
  cursor: pointer;
  font-size: 11px;
}
.zoom-controls button:hover {
  background: #e8e8e8;
}
.waveform-body {
  flex: 1;
  position: relative;
  overflow: hidden;
}
.wave-canvas {
  width: 100%;
  height: 100%;
  display: block;
}
.no-data {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: #bbb;
  font-size: 13px;
}
.cursor-info {
  position: absolute;
  bottom: 4px;
  right: 8px;
  font-size: 10px;
  color: #333;
  background: rgba(255,255,255,0.95);
  padding: 3px 8px;
  border-radius: 4px;
  border: 1px solid #ddd;
  font-family: monospace;
}
</style>
