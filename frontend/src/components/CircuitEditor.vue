<template>
  <div
    class="editor-container"
    @dragover.prevent="onDragOver"
    @drop.prevent="onDrop"
  >
    <canvas ref="canvasRef" class="editor-canvas"></canvas>
    <div class="hint" v-if="store.components.length === 0 && store.circuitInputs.length === 0">
      从左侧拖拽组件到画布上
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, watch } from 'vue'
import { useCircuitStore } from '../store/circuit.js'
import { CircuitRenderer } from '../engine/renderer.js'
import { InteractionHandler } from '../engine/interaction.js'

const store = useCircuitStore()
const canvasRef = ref(null)
let renderer = null
let interaction = null

onMounted(() => {
  const canvas = canvasRef.value
  renderer = new CircuitRenderer(canvas, store)
  interaction = new InteractionHandler(canvas, store, renderer)
  renderer.start()

  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('resize', () => renderer.requestRender())
})

onUnmounted(() => {
  if (renderer) renderer.stop()
  if (interaction) interaction.destroy()
  window.removeEventListener('keydown', onKeyDown)
})

watch(
  () => [store.components, store.wires, store.circuitInputs, store.circuitOutputs, store.selectedId],
  () => { if (renderer) renderer.requestRender() },
  { deep: true }
)

function onDragOver(e) {
  e.dataTransfer.dropEffect = 'copy'
}

function onDrop(e) {
  const type = e.dataTransfer.getData('componentType')
  if (!type) return
  const rect = canvasRef.value.getBoundingClientRect()
  const x = e.clientX - rect.left
  const y = e.clientY - rect.top
  interaction.handleDrop(type, x, y)
}

function onKeyDown(e) {
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (document.activeElement.tagName === 'INPUT') return
    store.removeSelected()
    if (renderer) renderer.requestRender()
  }
}
</script>

<style scoped>
.editor-container {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #fff;
}
.editor-canvas {
  width: 100%;
  height: 100%;
  display: block;
}
.hint {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  color: #bbb;
  font-size: 14px;
  pointer-events: none;
}
</style>
