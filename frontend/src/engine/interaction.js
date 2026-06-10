import { getComponentBounds } from './renderer.js'

export class InteractionHandler {
  constructor(canvas, store, renderer) {
    this.canvas = canvas
    this.store = store
    this.renderer = renderer
    this.state = 'idle' // idle, dragging, wiring, panning, selecting
    this.dragTarget = null
    this.dragOffset = { x: 0, y: 0 }
    this.selectBox = null // { startX, startY, endX, endY } in world coords
    this._boundHandlers = {}
    this._bind()
  }

  _bind() {
    const h = (name, fn) => {
      const bound = fn.bind(this)
      this._boundHandlers[name] = bound
      this.canvas.addEventListener(name, bound)
    }
    h('mousedown', this._onMouseDown)
    h('mousemove', this._onMouseMove)
    h('mouseup', this._onMouseUp)
    h('wheel', this._onWheel)
    h('contextmenu', (e) => e.preventDefault())
  }

  destroy() {
    for (const [name, fn] of Object.entries(this._boundHandlers)) {
      this.canvas.removeEventListener(name, fn)
    }
  }

  _screenToWorld(sx, sy) {
    const { store } = this
    return {
      x: (sx - store.panX) / store.zoom,
      y: (sy - store.panY) / store.zoom,
    }
  }

  _onMouseDown(e) {
    const rect = this.canvas.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const world = this._screenToWorld(sx, sy)

    // Middle-click or alt+click for panning
    if (e.button === 1 || (e.button === 0 && e.altKey)) {
      this.state = 'panning'
      this.panStart = { x: e.clientX, y: e.clientY }
      this.panStartOffset = { x: this.store.panX, y: this.store.panY }
      return
    }

    const hit = this.renderer.hitTest(world.x, world.y)

    // Shift+click on empty space = start box selection
    if (!hit && e.shiftKey) {
      this.state = 'selecting'
      this.selectBox = { startX: world.x, startY: world.y, endX: world.x, endY: world.y }
      this.store.selectionBox = this.selectBox
      return
    }

    // Click empty = deselect
    if (!hit) {
      this.store.selectedId = null
      this.store.selectedIds = []
      this.store.selectionBox = null
      // Start box selection on empty click too (no shift required if nothing hit)
      this.state = 'selecting'
      this.selectBox = { startX: world.x, startY: world.y, endX: world.x, endY: world.y }
      this.store.selectionBox = this.selectBox
      this.renderer.requestRender()
      return
    }

    if (hit.type === 'port') {
      this.state = 'wiring'
      this.store.wireDrawing = {
        startComponent: hit.componentId,
        startPort: hit.portName,
        startDirection: hit.direction,
        startPos: { ...hit.pos },
        currentPos: { ...hit.pos },
      }
      return
    }

    if (hit.type === 'component' || hit.type === 'io') {
      // Shift+click adds to multi-selection
      if (e.shiftKey) {
        const ids = [...(this.store.selectedIds || [])]
        if (ids.includes(hit.id)) {
          this.store.selectedIds = ids.filter(i => i !== hit.id)
        } else {
          ids.push(hit.id)
          this.store.selectedIds = ids
        }
        this.store.selectedId = hit.id
        this.renderer.requestRender()
        return
      }

      this.state = 'dragging'
      this.store.selectedId = hit.id
      // If clicking an already multi-selected item, keep the multi-selection for group drag
      if (!this.store.selectedIds?.includes(hit.id)) {
        this.store.selectedIds = [hit.id]
      }
      this.dragTarget = hit.id
      const item = this.store.components.find(c => c.id === hit.id)
        || this.store.circuitInputs.find(p => p.id === hit.id)
        || this.store.circuitOutputs.find(p => p.id === hit.id)
      if (item) {
        this.dragOffset = { x: world.x - item.x, y: world.y - item.y }
      }
      this.renderer.requestRender()
    }
  }

  _onMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect()
    const sx = e.clientX - rect.left
    const sy = e.clientY - rect.top
    const world = this._screenToWorld(sx, sy)

    if (this.state === 'panning') {
      this.store.panX = this.panStartOffset.x + (e.clientX - this.panStart.x)
      this.store.panY = this.panStartOffset.y + (e.clientY - this.panStart.y)
      this.renderer.requestRender()
      return
    }

    if (this.state === 'selecting' && this.selectBox) {
      this.selectBox.endX = world.x
      this.selectBox.endY = world.y
      this.store.selectionBox = { ...this.selectBox }
      this.renderer.requestRender()
      return
    }

    if (this.state === 'dragging' && this.dragTarget) {
      const nx = Math.round((world.x - this.dragOffset.x) / 20) * 20
      const ny = Math.round((world.y - this.dragOffset.y) / 20) * 20
      this.store.moveComponent(this.dragTarget, nx, ny)
      this.renderer.requestRender()
      return
    }

    if (this.state === 'wiring') {
      this.store.wireDrawing.currentPos = { x: world.x, y: world.y }
      this.renderer.requestRender()
    }
  }

  _onMouseUp(e) {
    if (this.state === 'selecting' && this.selectBox) {
      const box = this._normalizeBox(this.selectBox)
      const selected = []

      for (const comp of this.store.components) {
        const b = getComponentBounds(comp)
        if (this._boxContains(box, b.x, b.y, b.width, b.height)) {
          selected.push(comp.id)
        }
      }

      this.store.selectedIds = selected
      this.store.selectedId = selected.length > 0 ? selected[0] : null
      this.selectBox = null
      this.store.selectionBox = null
      this.renderer.requestRender()
      this.state = 'idle'
      return
    }

    if (this.state === 'wiring') {
      const rect = this.canvas.getBoundingClientRect()
      const sx = e.clientX - rect.left
      const sy = e.clientY - rect.top
      const world = this._screenToWorld(sx, sy)
      const hit = this.renderer.hitTest(world.x, world.y)

      if (hit && hit.type === 'port') {
        const wd = this.store.wireDrawing
        if (wd.startDirection === 'output' && hit.direction === 'input') {
          this.store.addWire(wd.startComponent, wd.startPort, hit.componentId, hit.portName)
        } else if (wd.startDirection === 'input' && hit.direction === 'output') {
          this.store.addWire(hit.componentId, hit.portName, wd.startComponent, wd.startPort)
        }
      }
      this.store.wireDrawing = null
      this.renderer.requestRender()
    }

    this.state = 'idle'
    this.dragTarget = null
  }

  _onWheel(e) {
    e.preventDefault()
    const delta = e.deltaY > 0 ? 0.9 : 1.1
    const newZoom = Math.max(0.2, Math.min(5, this.store.zoom * delta))

    const rect = this.canvas.getBoundingClientRect()
    const mx = e.clientX - rect.left
    const my = e.clientY - rect.top

    const worldX = (mx - this.store.panX) / this.store.zoom
    const worldY = (my - this.store.panY) / this.store.zoom

    this.store.zoom = newZoom
    this.store.panX = mx - worldX * newZoom
    this.store.panY = my - worldY * newZoom

    this.renderer.requestRender()
  }

  _normalizeBox(box) {
    return {
      x: Math.min(box.startX, box.endX),
      y: Math.min(box.startY, box.endY),
      w: Math.abs(box.endX - box.startX),
      h: Math.abs(box.endY - box.startY),
    }
  }

  _boxContains(box, cx, cy, cw, ch) {
    return cx >= box.x && cy >= box.y && cx + cw <= box.x + box.w && cy + ch <= box.y + box.h
  }

  handleDrop(type, x, y) {
    const world = this._screenToWorld(x, y)
    const snappedX = Math.round(world.x / 20) * 20
    const snappedY = Math.round(world.y / 20) * 20

    if (type === 'INPUT') {
      this.store.addInput(snappedX, snappedY)
    } else if (type === 'OUTPUT') {
      this.store.addOutput(snappedX, snappedY)
    } else {
      this.store.addComponent(type, snappedX, snappedY)
    }
    this.renderer.requestRender()
  }
}
