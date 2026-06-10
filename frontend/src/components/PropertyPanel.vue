<template>
  <div class="property-panel">
    <h3>属性</h3>
    <div v-if="!store.selectedComponent" class="no-selection">
      选中组件查看属性
    </div>
    <div v-else class="props-content">
      <div class="prop-row">
        <label>ID:</label>
        <span class="prop-value">{{ store.selectedComponent.id }}</span>
      </div>
      <div class="prop-row" v-if="store.selectedComponent.type">
        <label>类型:</label>
        <span class="prop-value">{{ store.selectedComponent.type }}</span>
      </div>
      <div class="prop-row" v-if="store.selectedComponent.name !== undefined">
        <label>名称:</label>
        <input
          v-model="store.selectedComponent.name"
          class="prop-input"
          placeholder="信号名"
        />
      </div>
      <div class="prop-row">
        <label>X:</label>
        <span class="prop-value">{{ store.selectedComponent.x }}</span>
      </div>
      <div class="prop-row">
        <label>Y:</label>
        <span class="prop-value">{{ store.selectedComponent.y }}</span>
      </div>

      <!-- Input signal values -->
      <div v-if="isInput" class="signal-section">
        <div class="section-title">输入信号序列</div>
        <div class="signal-help">每个值表示一个时钟周期的电平 (0/1)</div>
        <input
          :value="valuesString"
          @change="onValuesChange"
          class="prop-input wide"
          placeholder="0,1,0,1,1,0"
        />
      </div>

      <!-- Timing properties for FFs -->
      <div v-if="isSequential" class="signal-section">
        <div class="section-title">时序参数</div>
        <div class="prop-row">
          <label>建立时间(ns):</label>
          <input
            type="number"
            :value="store.selectedComponent.properties?.setup_time_ns || 1.0"
            @change="e => setProp('setup_time_ns', parseFloat(e.target.value))"
            class="prop-input small"
            step="0.1"
          />
        </div>
        <div class="prop-row">
          <label>保持时间(ns):</label>
          <input
            type="number"
            :value="store.selectedComponent.properties?.hold_time_ns || 0.5"
            @change="e => setProp('hold_time_ns', parseFloat(e.target.value))"
            class="prop-input small"
            step="0.1"
          />
        </div>
      </div>

      <button class="btn-delete" @click="store.removeSelected()">删除</button>
    </div>

    <!-- Violations list -->
    <div v-if="store.violations.length" class="violations-section">
      <div class="section-title">时序违例</div>
      <div v-for="(v, i) in store.violations" :key="i" class="violation-item">
        <span class="viol-type">{{ v.violation_type }}</span>
        <span class="viol-msg">{{ v.message }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useCircuitStore } from '../store/circuit.js'

const store = useCircuitStore()

const isInput = computed(() => {
  return store.circuitInputs.some(p => p.id === store.selectedId)
})

const isSequential = computed(() => {
  const comp = store.selectedComponent
  return comp && (comp.type === 'DFF' || comp.type === 'JKFF')
})

const valuesString = computed(() => {
  const inp = store.circuitInputs.find(p => p.id === store.selectedId)
  return inp?.values?.join(',') || '0'
})

function onValuesChange(e) {
  const values = e.target.value.split(',').map(v => parseInt(v.trim()) ? 1 : 0)
  store.setInputValues(store.selectedId, values)
}

function setProp(key, value) {
  const comp = store.selectedComponent
  if (comp && comp.properties) {
    comp.properties[key] = value
  }
}
</script>

<style scoped>
.property-panel {
  padding: 12px;
}
h3 {
  font-size: 14px;
  margin-bottom: 12px;
  color: #333;
}
.no-selection {
  color: #aaa;
  font-size: 12px;
}
.props-content {
  font-size: 12px;
}
.prop-row {
  display: flex;
  align-items: center;
  margin-bottom: 6px;
  gap: 6px;
}
.prop-row label {
  color: #666;
  min-width: 60px;
  font-size: 11px;
}
.prop-value {
  color: #333;
  font-family: monospace;
  font-size: 11px;
}
.prop-input {
  flex: 1;
  padding: 3px 6px;
  border: 1px solid #ddd;
  border-radius: 3px;
  font-size: 11px;
}
.prop-input.wide {
  width: 100%;
  margin-top: 4px;
}
.prop-input.small {
  width: 70px;
}
.signal-section {
  margin-top: 12px;
  padding-top: 8px;
  border-top: 1px solid #eee;
}
.section-title {
  font-size: 11px;
  color: #888;
  margin-bottom: 6px;
  text-transform: uppercase;
}
.signal-help {
  font-size: 10px;
  color: #aaa;
  margin-bottom: 4px;
}
.btn-delete {
  margin-top: 16px;
  width: 100%;
  padding: 6px;
  background: #ffebee;
  color: #c62828;
  border: 1px solid #ef9a9a;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
}
.btn-delete:hover {
  background: #ffcdd2;
}
.violations-section {
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px solid #eee;
}
.violation-item {
  padding: 4px 0;
  font-size: 10px;
  border-bottom: 1px solid #f5f5f5;
}
.viol-type {
  display: inline-block;
  padding: 1px 5px;
  background: #fff3e0;
  color: #e65100;
  border-radius: 3px;
  font-weight: 600;
  margin-right: 4px;
}
.viol-msg {
  color: #666;
}
</style>
