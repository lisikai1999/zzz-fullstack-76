const GATE_SHAPES = {
  AND: { width: 60, height: 40, inputs: 2 },
  OR: { width: 60, height: 40, inputs: 2 },
  NOT: { width: 50, height: 30, inputs: 1 },
  NAND: { width: 64, height: 40, inputs: 2 },
  NOR: { width: 64, height: 40, inputs: 2 },
  XOR: { width: 64, height: 40, inputs: 2 },
  DFF: { width: 70, height: 60, inputs: 3 },
  JKFF: { width: 70, height: 70, inputs: 4 },
  MUX: { width: 50, height: 60, inputs: 3 },
  DECODER: { width: 50, height: 60, inputs: 2 },
  ADDER: { width: 60, height: 50, inputs: 3 },
}

const PORT_RADIUS = 5
const GRID_SIZE = 20
const BUBBLE_RADIUS = 4

export function getComponentBounds(comp) {
  if (comp.type.startsWith('CUSTOM:')) {
    const ins = comp.properties?.customInputs || []
    const outs = comp.properties?.customOutputs || []
    const maxPorts = Math.max(ins.length, outs.length, 1)
    const height = Math.max(40, maxPorts * 20 + 10)
    return { x: comp.x, y: comp.y, width: 80, height }
  }
  const shape = GATE_SHAPES[comp.type] || { width: 60, height: 40 }
  return { x: comp.x, y: comp.y, width: shape.width, height: shape.height }
}

export function getPortPositions(comp) {
  // Custom component: align pins to actual defined inputs/outputs
  if (comp.type.startsWith('CUSTOM:')) {
    const ins = comp.properties?.customInputs || []
    const outs = comp.properties?.customOutputs || []
    const maxPorts = Math.max(ins.length, outs.length, 1)
    const height = Math.max(40, maxPorts * 20 + 10)
    const width = 80
    const { x, y } = comp
    const ports = { inputs: [], outputs: [] }
    for (let i = 0; i < ins.length; i++) {
      const py = y + (height / (ins.length + 1)) * (i + 1)
      ports.inputs.push({ name: ins[i], x: x, y: py })
    }
    for (let i = 0; i < outs.length; i++) {
      const py = y + (height / (outs.length + 1)) * (i + 1)
      ports.outputs.push({ name: outs[i], x: x + width, y: py })
    }
    return ports
  }

  const shape = GATE_SHAPES[comp.type] || { width: 60, height: 40, inputs: 2 }
  const { x, y } = comp
  const { width, height } = shape
  const ports = { inputs: [], outputs: [] }

  if (comp.type === 'DFF') {
    ports.inputs = [
      { name: 'd', x: x, y: y + 15 },
      { name: 'clk', x: x, y: y + 38 },
      { name: 'reset', x: x + width / 2, y: y + height },
    ]
    ports.outputs = [
      { name: 'q', x: x + width, y: y + 15 },
      { name: 'q_bar', x: x + width, y: y + 45 },
    ]
  } else if (comp.type === 'JKFF') {
    ports.inputs = [
      { name: 'j', x: x, y: y + 15 },
      { name: 'k', x: x, y: y + 55 },
      { name: 'clk', x: x, y: y + 35 },
      { name: 'reset', x: x + width / 2, y: y + height },
    ]
    ports.outputs = [
      { name: 'q', x: x + width, y: y + 15 },
      { name: 'q_bar', x: x + width, y: y + 55 },
    ]
  } else if (comp.type === 'NOT') {
    ports.inputs = [{ name: 'in', x: x, y: y + height / 2 }]
    ports.outputs = [{ name: 'out', x: x + width + BUBBLE_RADIUS * 2, y: y + height / 2 }]
  } else if (comp.type === 'NAND' || comp.type === 'NOR') {
    const numIn = shape.inputs
    for (let i = 0; i < numIn; i++) {
      const py = y + (height / (numIn + 1)) * (i + 1)
      ports.inputs.push({ name: `in${i}`, x: x, y: py })
    }
    ports.outputs = [{ name: 'out', x: x + width + BUBBLE_RADIUS * 2, y: y + height / 2 }]
  } else {
    const numIn = comp.type === 'MUX' ? 3 : (comp.type === 'DECODER' ? 2 : shape.inputs)
    for (let i = 0; i < numIn; i++) {
      const py = y + (height / (numIn + 1)) * (i + 1)
      ports.inputs.push({ name: getInputPinName(comp.type, i), x: x, y: py })
    }
    const numOut = comp.type === 'DECODER' ? 4 : (comp.type === 'ADDER' ? 2 : 1)
    for (let i = 0; i < numOut; i++) {
      const py = y + (height / (numOut + 1)) * (i + 1)
      ports.outputs.push({ name: getOutputPinName(comp.type, i), x: x + width, y: py })
    }
  }
  return ports
}

function getInputPinName(type, index) {
  if (type === 'MUX') return ['d0', 'd1', 'sel0'][index] || `in${index}`
  if (type === 'DECODER') return `in${index}`
  if (type === 'ADDER') return ['a', 'b', 'cin'][index] || `in${index}`
  return `in${index}`
}

function getOutputPinName(type, index) {
  if (type === 'DECODER') return `out${index}`
  if (type === 'ADDER') return ['sum', 'cout'][index] || `out${index}`
  return 'out'
}

export function getIOPortPosition(port) {
  return { x: port.x + 15, y: port.y + 15 }
}

// ============================================================
// GATE SHAPE DRAWING FUNCTIONS (IEEE Standard Symbols)
// ============================================================

function drawANDBody(ctx, x, y, w, h) {
  const r = h / 2
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + w - r, y)
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2)
  ctx.lineTo(x, y + h)
  ctx.closePath()
}

function drawORBody(ctx, x, y, w, h) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  // Top curve
  ctx.bezierCurveTo(x + w * 0.5, y, x + w * 0.8, y + h * 0.15, x + w, y + h / 2)
  // Bottom curve
  ctx.bezierCurveTo(x + w * 0.8, y + h * 0.85, x + w * 0.5, y + h, x, y + h)
  // Left curve (concave)
  ctx.quadraticCurveTo(x + w * 0.2, y + h / 2, x, y)
  ctx.closePath()
}

function drawXORBody(ctx, x, y, w, h) {
  // Extra input curve offset
  const offset = 6
  ctx.beginPath()
  ctx.moveTo(x - offset, y)
  ctx.quadraticCurveTo(x - offset + w * 0.2, y + h / 2, x - offset, y + h)
  ctx.stroke()
  // Main OR body
  drawORBody(ctx, x, y, w, h)
}

function drawNOTBody(ctx, x, y, w, h) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + w, y + h / 2)
  ctx.lineTo(x, y + h)
  ctx.closePath()
}

function drawBubble(ctx, cx, cy) {
  ctx.beginPath()
  ctx.arc(cx, cy, BUBBLE_RADIUS, 0, Math.PI * 2)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.stroke()
}

function drawFFBody(ctx, x, y, w, h, type) {
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.fill()
  ctx.stroke()

  // Clock triangle indicator
  const clkY = type === 'JKFF' ? y + 35 : y + 38
  ctx.beginPath()
  ctx.moveTo(x, clkY - 5)
  ctx.lineTo(x + 8, clkY)
  ctx.lineTo(x, clkY + 5)
  ctx.stroke()

  // Labels inside
  ctx.fillStyle = '#333'
  ctx.font = '9px monospace'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  if (type === 'DFF') {
    ctx.fillText('D', x + 4, y + 15)
    ctx.textAlign = 'right'
    ctx.fillText('Q', x + w - 4, y + 15)
    ctx.fillText('Q̄', x + w - 4, y + 45)
  } else {
    ctx.fillText('J', x + 4, y + 15)
    ctx.fillText('K', x + 4, y + 55)
    ctx.textAlign = 'right'
    ctx.fillText('Q', x + w - 4, y + 15)
    ctx.fillText('Q̄', x + w - 4, y + 55)
  }

  // Reset label at bottom
  ctx.textAlign = 'center'
  ctx.fillText('R', x + w / 2, y + h - 8)
}

function drawMUXBody(ctx, x, y, w, h) {
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x + w, y + 10)
  ctx.lineTo(x + w, y + h - 10)
  ctx.lineTo(x, y + h)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = '#555'
  ctx.font = '9px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('MUX', x + w / 2, y + h / 2)
}

function drawDecoderBody(ctx, x, y, w, h) {
  ctx.beginPath()
  ctx.moveTo(x, y + 8)
  ctx.lineTo(x + w, y)
  ctx.lineTo(x + w, y + h)
  ctx.lineTo(x, y + h - 8)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.fillStyle = '#555'
  ctx.font = '8px monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('DEC', x + w / 2, y + h / 2)
}

function drawAdderBody(ctx, x, y, w, h) {
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.fill()
  ctx.stroke()

  // Sigma symbol
  ctx.fillStyle = '#333'
  ctx.font = '16px serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('Σ', x + w / 2, y + h / 2)
}

// ============================================================
// MAIN RENDERER
// ============================================================

export class CircuitRenderer {
  constructor(canvas, store) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d')
    this.store = store
    this._animId = null
  }

  start() {
    this._render()
  }

  stop() {
    if (this._animId) cancelAnimationFrame(this._animId)
  }

  requestRender() {
    if (!this._animId) {
      this._animId = requestAnimationFrame(() => {
        this._animId = null
        this._render()
      })
    }
  }

  _render() {
    const { ctx, canvas, store } = this
    const dpr = window.devicePixelRatio || 1
    canvas.width = canvas.clientWidth * dpr
    canvas.height = canvas.clientHeight * dpr
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight)
    ctx.save()
    ctx.translate(store.panX, store.panY)
    ctx.scale(store.zoom, store.zoom)

    this._drawGrid()
    this._drawWires()
    this._drawComponents()
    this._drawIOPorts()
    this._drawWireInProgress()
    this._drawSelectionBox()
    this._drawMultiSelectHighlights()

    ctx.restore()
  }

  _drawGrid() {
    const { ctx, canvas, store } = this
    const w = canvas.clientWidth / store.zoom
    const h = canvas.clientHeight / store.zoom
    ctx.strokeStyle = '#f0f0f0'
    ctx.lineWidth = 0.5
    const startX = -store.panX / store.zoom
    const startY = -store.panY / store.zoom

    for (let x = Math.floor(startX / GRID_SIZE) * GRID_SIZE; x < startX + w; x += GRID_SIZE) {
      ctx.beginPath()
      ctx.moveTo(x, startY)
      ctx.lineTo(x, startY + h)
      ctx.stroke()
    }
    for (let y = Math.floor(startY / GRID_SIZE) * GRID_SIZE; y < startY + h; y += GRID_SIZE) {
      ctx.beginPath()
      ctx.moveTo(startX, y)
      ctx.lineTo(startX + w, y)
      ctx.stroke()
    }
  }

  _drawComponents() {
    for (const comp of this.store.components) {
      const isSelected = comp.id === this.store.selectedId
      this._drawGate(comp, isSelected)
    }
  }

  _drawGate(comp, isSelected) {
    const { ctx } = this
    const bounds = getComponentBounds(comp)
    const { x, y, width, height } = bounds

    ctx.save()
    ctx.strokeStyle = isSelected ? '#1a73e8' : '#333'
    ctx.lineWidth = isSelected ? 2.5 : 1.5
    ctx.fillStyle = '#fff'

    const type = comp.type.startsWith('CUSTOM:') ? 'CUSTOM' : comp.type

    switch (type) {
      case 'AND':
        drawANDBody(ctx, x, y, width, height)
        ctx.fill()
        ctx.stroke()
        break
      case 'OR':
        drawORBody(ctx, x, y, width, height)
        ctx.fill()
        ctx.stroke()
        break
      case 'XOR':
        ctx.strokeStyle = isSelected ? '#1a73e8' : '#333'
        drawXORBody(ctx, x, y, width, height)
        ctx.fill()
        ctx.stroke()
        break
      case 'NOT':
        drawNOTBody(ctx, x, y, width, height)
        ctx.fill()
        ctx.stroke()
        drawBubble(ctx, x + width + BUBBLE_RADIUS, y + height / 2)
        break
      case 'NAND':
        drawANDBody(ctx, x, y, width, height)
        ctx.fill()
        ctx.stroke()
        drawBubble(ctx, x + width + BUBBLE_RADIUS, y + height / 2)
        break
      case 'NOR':
        drawORBody(ctx, x, y, width, height)
        ctx.fill()
        ctx.stroke()
        drawBubble(ctx, x + width + BUBBLE_RADIUS, y + height / 2)
        break
      case 'DFF':
      case 'JKFF':
        drawFFBody(ctx, x, y, width, height, type)
        break
      case 'MUX':
        drawMUXBody(ctx, x, y, width, height)
        break
      case 'DECODER':
        drawDecoderBody(ctx, x, y, width, height)
        break
      case 'ADDER':
        drawAdderBody(ctx, x, y, width, height)
        break
      case 'CUSTOM':
        // Custom component: rounded rect with name
        ctx.beginPath()
        this._roundRect(ctx, x, y, width, height, 6)
        ctx.fillStyle = '#f3e5f5'
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#6a1b9a'
        ctx.font = '10px monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        const label = comp.type.replace('CUSTOM:', '')
        ctx.fillText(label.length > 8 ? label.slice(0, 7) + '…' : label, x + width / 2, y + height / 2)
        break
      default:
        ctx.beginPath()
        ctx.rect(x, y, width, height)
        ctx.fill()
        ctx.stroke()
        ctx.fillStyle = '#333'
        ctx.font = '10px monospace'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(comp.type, x + width / 2, y + height / 2)
    }

    // Draw ports
    const ports = getPortPositions(comp)
    for (const p of ports.inputs) {
      ctx.beginPath()
      ctx.arc(p.x, p.y, PORT_RADIUS, 0, Math.PI * 2)
      ctx.fillStyle = '#4caf50'
      ctx.fill()
      ctx.strokeStyle = '#333'
      ctx.lineWidth = 1
      ctx.stroke()
    }
    for (const p of ports.outputs) {
      ctx.beginPath()
      ctx.arc(p.x, p.y, PORT_RADIUS, 0, Math.PI * 2)
      ctx.fillStyle = '#f44336'
      ctx.fill()
      ctx.strokeStyle = '#333'
      ctx.lineWidth = 1
      ctx.stroke()
    }
    ctx.restore()
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y)
    ctx.lineTo(x + w - r, y)
    ctx.quadraticCurveTo(x + w, y, x + w, y + r)
    ctx.lineTo(x + w, y + h - r)
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
    ctx.lineTo(x + r, y + h)
    ctx.quadraticCurveTo(x, y + h, x, y + h - r)
    ctx.lineTo(x, y + r)
    ctx.quadraticCurveTo(x, y, x + r, y)
  }

  _drawIOPorts() {
    const { ctx, store } = this
    for (const port of store.circuitInputs) {
      this._drawIOPin(port, 'input', port.id === store.selectedId)
    }
    for (const port of store.circuitOutputs) {
      this._drawIOPin(port, 'output', port.id === store.selectedId)
    }
  }

  _drawIOPin(port, direction, isSelected) {
    const { ctx } = this
    ctx.save()
    ctx.strokeStyle = isSelected ? '#1a73e8' : '#555'
    ctx.lineWidth = isSelected ? 2 : 1.5

    if (direction === 'input') {
      // Arrow pointing right
      ctx.fillStyle = '#e3f2fd'
      ctx.beginPath()
      ctx.moveTo(port.x, port.y + 5)
      ctx.lineTo(port.x + 22, port.y + 5)
      ctx.lineTo(port.x + 30, port.y + 15)
      ctx.lineTo(port.x + 22, port.y + 25)
      ctx.lineTo(port.x, port.y + 25)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    } else {
      // Arrow pointing right (output receptor)
      ctx.fillStyle = '#fce4ec'
      ctx.beginPath()
      ctx.moveTo(port.x + 8, port.y + 5)
      ctx.lineTo(port.x + 30, port.y + 5)
      ctx.lineTo(port.x + 30, port.y + 25)
      ctx.lineTo(port.x + 8, port.y + 25)
      ctx.lineTo(port.x, port.y + 15)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    }

    // Label
    ctx.fillStyle = '#333'
    ctx.font = '9px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const label = port.name || (direction === 'input' ? 'IN' : 'OUT')
    ctx.fillText(label.length > 4 ? label.slice(0, 4) : label, port.x + 15, port.y + 15)

    // Connection port dot
    const px = direction === 'input' ? port.x + 30 : port.x
    ctx.beginPath()
    ctx.arc(px, port.y + 15, PORT_RADIUS, 0, Math.PI * 2)
    ctx.fillStyle = direction === 'input' ? '#f44336' : '#4caf50'
    ctx.fill()
    ctx.strokeStyle = '#333'
    ctx.lineWidth = 1
    ctx.stroke()
    ctx.restore()
  }

  _drawWires() {
    for (const wire of this.store.wires) {
      this._drawWire(wire, wire.id === this.store.selectedId)
    }
  }

  _drawWire(wire, isSelected) {
    const { ctx } = this
    const srcPos = this._getPortWorldPos(wire.sourceComponent, wire.sourcePort, 'output')
    const tgtPos = this._getPortWorldPos(wire.targetComponent, wire.targetPort, 'input')
    if (!srcPos || !tgtPos) return

    ctx.save()
    ctx.strokeStyle = isSelected ? '#1a73e8' : '#444'
    ctx.lineWidth = isSelected ? 2.5 : 2
    ctx.beginPath()
    const midX = (srcPos.x + tgtPos.x) / 2
    ctx.moveTo(srcPos.x, srcPos.y)
    ctx.lineTo(midX, srcPos.y)
    ctx.lineTo(midX, tgtPos.y)
    ctx.lineTo(tgtPos.x, tgtPos.y)
    ctx.stroke()
    ctx.restore()
  }

  _drawWireInProgress() {
    const { ctx, store } = this
    if (!store.wireDrawing) return
    const { startPos, currentPos } = store.wireDrawing
    ctx.save()
    ctx.strokeStyle = '#1a73e8'
    ctx.lineWidth = 2
    ctx.setLineDash([5, 3])
    ctx.beginPath()
    const midX = (startPos.x + currentPos.x) / 2
    ctx.moveTo(startPos.x, startPos.y)
    ctx.lineTo(midX, startPos.y)
    ctx.lineTo(midX, currentPos.y)
    ctx.lineTo(currentPos.x, currentPos.y)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.restore()
  }

  _getPortWorldPos(componentId, portName, direction) {
    const { store } = this
    const comp = store.components.find(c => c.id === componentId)
    if (comp) {
      const ports = getPortPositions(comp)
      const list = direction === 'output' ? ports.outputs : ports.inputs
      const p = list.find(pp => pp.name === portName)
      return p || null
    }
    const ioInput = store.circuitInputs.find(p => p.id === componentId)
    if (ioInput) {
      return { x: ioInput.x + 30, y: ioInput.y + 15 }
    }
    const ioOutput = store.circuitOutputs.find(p => p.id === componentId)
    if (ioOutput) {
      return { x: ioOutput.x, y: ioOutput.y + 15 }
    }
    return null
  }

  _drawSelectionBox() {
    const { ctx, store } = this
    if (!store.selectionBox) return
    const { startX, startY, endX, endY } = store.selectionBox
    const x = Math.min(startX, endX)
    const y = Math.min(startY, endY)
    const w = Math.abs(endX - startX)
    const h = Math.abs(endY - startY)
    ctx.save()
    ctx.fillStyle = 'rgba(26, 115, 232, 0.08)'
    ctx.strokeStyle = '#1a73e8'
    ctx.lineWidth = 1
    ctx.setLineDash([4, 3])
    ctx.fillRect(x, y, w, h)
    ctx.strokeRect(x, y, w, h)
    ctx.setLineDash([])
    ctx.restore()
  }

  _drawMultiSelectHighlights() {
    const { ctx, store } = this
    if (!store.selectedIds || store.selectedIds.length < 2) return
    ctx.save()
    ctx.strokeStyle = '#1a73e8'
    ctx.lineWidth = 1.5
    ctx.setLineDash([5, 3])
    for (const id of store.selectedIds) {
      const comp = store.components.find(c => c.id === id)
      if (!comp) continue
      const b = getComponentBounds(comp)
      ctx.strokeRect(b.x - 4, b.y - 4, b.width + 8, b.height + 8)
    }
    ctx.setLineDash([])
    ctx.restore()
  }

  hitTest(worldX, worldY) {
    const { store } = this
    for (const comp of store.components) {
      const b = getComponentBounds(comp)
      if (worldX >= b.x - 5 && worldX <= b.x + b.width + 10 &&
          worldY >= b.y - 5 && worldY <= b.y + b.height + 5) {
        // Check ports first (higher priority)
        const ports = getPortPositions(comp)
        for (const p of [...ports.inputs, ...ports.outputs]) {
          if (Math.hypot(worldX - p.x, worldY - p.y) <= PORT_RADIUS + 4) {
            const dir = ports.inputs.includes(p) ? 'input' : 'output'
            return { type: 'port', componentId: comp.id, portName: p.name, direction: dir, pos: p }
          }
        }
        return { type: 'component', id: comp.id }
      }
    }
    for (const port of store.circuitInputs) {
      if (worldX >= port.x && worldX <= port.x + 30 && worldY >= port.y && worldY <= port.y + 30) {
        const outPortX = port.x + 30
        if (Math.hypot(worldX - outPortX, worldY - (port.y + 15)) <= PORT_RADIUS + 4) {
          return { type: 'port', componentId: port.id, portName: 'out', direction: 'output', pos: { x: outPortX, y: port.y + 15 } }
        }
        return { type: 'io', id: port.id }
      }
    }
    for (const port of store.circuitOutputs) {
      if (worldX >= port.x && worldX <= port.x + 30 && worldY >= port.y && worldY <= port.y + 30) {
        const inPortX = port.x
        if (Math.hypot(worldX - inPortX, worldY - (port.y + 15)) <= PORT_RADIUS + 4) {
          return { type: 'port', componentId: port.id, portName: 'in', direction: 'input', pos: { x: inPortX, y: port.y + 15 } }
        }
        return { type: 'io', id: port.id }
      }
    }
    return null
  }
}
