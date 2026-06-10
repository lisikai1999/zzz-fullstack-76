<template>
  <div class="toolbar-panel">
    <h3>组件库</h3>
    <div class="section">
      <div class="section-title">基本门</div>
      <div
        v-for="type in gates" :key="type"
        class="component-item" draggable="true"
        @dragstart="onDragStart($event, type)"
      >{{ COMPONENT_DEFS[type]?.label || type }}</div>
    </div>
    <div class="section">
      <div class="section-title">复合组件</div>
      <div
        v-for="type in complex" :key="type"
        class="component-item" draggable="true"
        @dragstart="onDragStart($event, type)"
      >{{ COMPONENT_DEFS[type]?.label || type }}</div>
    </div>
    <div class="section">
      <div class="section-title">时序元件</div>
      <div
        v-for="type in sequential" :key="type"
        class="component-item" draggable="true"
        @dragstart="onDragStart($event, type)"
      >{{ COMPONENT_DEFS[type]?.label || type }}</div>
    </div>
    <div class="section">
      <div class="section-title">输入/输出</div>
      <div
        v-for="type in io" :key="type"
        class="component-item" draggable="true"
        @dragstart="onDragStart($event, type)"
      >{{ COMPONENT_DEFS[type]?.label || type }}</div>
    </div>

    <div class="section" v-if="store.customComponents.length">
      <div class="section-title">自定义组件</div>
      <div
        v-for="cc in store.customComponents" :key="cc.id"
        class="component-item custom" draggable="true"
        @dragstart="onDragStart($event, `CUSTOM:${cc.name}`)"
      >{{ cc.name }}</div>
    </div>

    <div class="section">
      <div class="section-title">封装操作</div>
      <button
        class="btn-action"
        @click="openEncapsulateSelected"
        :disabled="store.selectedIds.length < 2"
      >框选打包为子电路</button>
      <button class="btn-action secondary" @click="openEncapsulateAll">
        整体打包为子电路
      </button>
      <button class="btn-clear" @click="store.clearCircuit()">清空电路</button>
    </div>

    <!-- Encapsulate Selected Dialog -->
    <div v-if="showEncapDialog" class="dialog-overlay" @click.self="showEncapDialog = false">
      <div class="dialog wide">
        <h4>封装选中组件</h4>
        <p class="dialog-desc">已选中 {{ store.selectedIds.length }} 个组件，请定义对外端口名</p>

        <div class="dialog-field">
          <label>组件名称:</label>
          <input v-model="encapName" placeholder="如: HalfAdder" class="dialog-input" />
        </div>
        <div class="dialog-field">
          <label>描述:</label>
          <input v-model="encapDesc" placeholder="简要说明" class="dialog-input" />
        </div>

        <div v-if="detectedPorts.inputs.length" class="port-section">
          <div class="port-header">输入端口 ({{ detectedPorts.inputs.length }})</div>
          <div v-for="(p, i) in detectedPorts.inputs" :key="'in'+i" class="port-row">
            <span class="port-hint">{{ p.targetComponent }}.{{ p.targetPort }} →</span>
            <input v-model="p.userName" class="port-name-input" placeholder="端口名" />
          </div>
        </div>

        <div v-if="detectedPorts.outputs.length" class="port-section">
          <div class="port-header">输出端口 ({{ detectedPorts.outputs.length }})</div>
          <div v-for="(p, i) in detectedPorts.outputs" :key="'out'+i" class="port-row">
            <span class="port-hint">→ {{ p.sourceComponent }}.{{ p.sourcePort }}</span>
            <input v-model="p.userName" class="port-name-input" placeholder="端口名" />
          </div>
        </div>

        <div v-if="!detectedPorts.inputs.length && !detectedPorts.outputs.length" class="dialog-info">
          选中的组件没有与外部的连线，封装后无对外端口
        </div>

        <div class="dialog-actions">
          <button class="btn-cancel" @click="showEncapDialog = false">取消</button>
          <button class="btn-confirm" @click="doEncapsulateSelected" :disabled="!encapName.trim()">确认封装</button>
        </div>
        <div v-if="encapError" class="dialog-error">{{ encapError }}</div>
      </div>
    </div>

    <!-- Encapsulate All Dialog -->
    <div v-if="showEncapAllDialog" class="dialog-overlay" @click.self="showEncapAllDialog = false">
      <div class="dialog">
        <h4>整体封装为自定义组件</h4>
        <p class="dialog-desc">将当前完整电路（含I/O端口）打包为可复用子电路</p>
        <div class="dialog-field">
          <label>组件名称:</label>
          <input v-model="encapName" placeholder="如: FullAdder" class="dialog-input" />
        </div>
        <div class="dialog-field">
          <label>描述:</label>
          <input v-model="encapDesc" placeholder="简要说明" class="dialog-input" />
        </div>
        <div class="dialog-info">
          <span>输入: {{ store.circuitInputs.map(p => p.name).join(', ') || '无' }}</span><br/>
          <span>输出: {{ store.circuitOutputs.map(p => p.name).join(', ') || '无' }}</span>
        </div>
        <div class="dialog-actions">
          <button class="btn-cancel" @click="showEncapAllDialog = false">取消</button>
          <button class="btn-confirm" @click="doEncapsulateAll" :disabled="!encapName.trim()">确认</button>
        </div>
        <div v-if="encapError" class="dialog-error">{{ encapError }}</div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { COMPONENT_DEFS } from '../engine/layout.js'
import { useCircuitStore } from '../store/circuit.js'

const store = useCircuitStore()
const gates = ['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR']
const complex = ['MUX', 'DECODER', 'ADDER']
const sequential = ['DFF', 'JKFF']
const io = ['INPUT', 'OUTPUT']

const showEncapDialog = ref(false)
const showEncapAllDialog = ref(false)
const encapName = ref('')
const encapDesc = ref('')
const encapError = ref('')
const detectedPorts = reactive({ inputs: [], outputs: [] })

onMounted(() => { store.loadCustomComponents() })

function onDragStart(e, type) {
  e.dataTransfer.setData('componentType', type)
  e.dataTransfer.effectAllowed = 'copy'
}

function openEncapsulateSelected() {
  encapError.value = ''
  encapName.value = ''
  encapDesc.value = ''
  const ports = store.getExternalPorts()
  detectedPorts.inputs = ports.inputs.map(p => ({ ...p, userName: p.suggestedName }))
  detectedPorts.outputs = ports.outputs.map(p => ({ ...p, userName: p.suggestedName }))
  showEncapDialog.value = true
}

function openEncapsulateAll() {
  encapError.value = ''
  encapName.value = ''
  encapDesc.value = ''
  showEncapAllDialog.value = true
}

async function doEncapsulateSelected() {
  encapError.value = ''
  const portDefs = [
    ...detectedPorts.inputs.map(p => ({ wireId: p.wireId, name: p.userName || p.suggestedName, direction: 'input' })),
    ...detectedPorts.outputs.map(p => ({ wireId: p.wireId, name: p.userName || p.suggestedName, direction: 'output' })),
  ]
  try {
    await store.encapsulateSelectedComponents(encapName.value.trim(), encapDesc.value.trim(), portDefs)
    showEncapDialog.value = false
  } catch (e) {
    encapError.value = e.response?.data?.detail || e.message || '封装失败'
  }
}

async function doEncapsulateAll() {
  encapError.value = ''
  try {
    await store.encapsulateAsCustom(encapName.value.trim(), encapDesc.value.trim())
    showEncapAllDialog.value = false
  } catch (e) {
    encapError.value = e.response?.data?.detail || e.message || '封装失败'
  }
}
</script>

<style scoped>
.toolbar-panel { padding: 12px; }
h3 { font-size: 14px; margin-bottom: 12px; color: #333; }
.section { margin-bottom: 14px; }
.section-title { font-size: 11px; color: #888; margin-bottom: 6px; text-transform: uppercase; letter-spacing: 0.5px; }
.component-item { padding: 6px 10px; margin: 3px 0; background: #fff; border: 1px solid #ddd; border-radius: 4px; cursor: grab; font-size: 12px; transition: background 0.15s; }
.component-item:hover { background: #e3f2fd; border-color: #90caf9; }
.component-item.custom { background: #f3e5f5; border-color: #ce93d8; }
.component-item.custom:hover { background: #e1bee7; }
.btn-action { width: 100%; padding: 8px; margin-bottom: 6px; background: #1a73e8; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; }
.btn-action:hover:not(:disabled) { background: #1557b0; }
.btn-action:disabled { opacity: 0.4; cursor: not-allowed; }
.btn-action.secondary { background: #5c6bc0; }
.btn-action.secondary:hover { background: #3f51b5; }
.btn-clear { width: 100%; padding: 8px; background: #f44336; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; }
.btn-clear:hover { background: #d32f2f; }
.dialog-overlay { position: fixed; top: 0; left: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; z-index: 1000; }
.dialog { background: #fff; border-radius: 8px; padding: 24px; width: 360px; box-shadow: 0 8px 32px rgba(0,0,0,0.2); max-height: 80vh; overflow-y: auto; }
.dialog.wide { width: 440px; }
.dialog h4 { margin: 0 0 8px; font-size: 16px; }
.dialog-desc { font-size: 12px; color: #666; margin-bottom: 16px; }
.dialog-field { margin-bottom: 12px; }
.dialog-field label { display: block; font-size: 12px; color: #555; margin-bottom: 4px; }
.dialog-input { width: 100%; padding: 8px; border: 1px solid #ddd; border-radius: 4px; font-size: 13px; }
.dialog-info { font-size: 11px; color: #666; background: #f5f5f5; padding: 8px; border-radius: 4px; margin-bottom: 12px; }
.dialog-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 16px; }
.btn-cancel { padding: 8px 16px; background: #eee; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; }
.btn-confirm { padding: 8px 16px; background: #1a73e8; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-size: 12px; }
.btn-confirm:disabled { opacity: 0.5; cursor: not-allowed; }
.dialog-error { margin-top: 8px; font-size: 11px; color: #d32f2f; }
.port-section { margin: 12px 0; padding: 10px; background: #f9f9f9; border-radius: 6px; }
.port-header { font-size: 11px; font-weight: 600; color: #555; margin-bottom: 6px; }
.port-row { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.port-hint { font-size: 10px; color: #999; min-width: 100px; font-family: monospace; }
.port-name-input { flex: 1; padding: 4px 8px; border: 1px solid #ddd; border-radius: 3px; font-size: 12px; }
</style>
