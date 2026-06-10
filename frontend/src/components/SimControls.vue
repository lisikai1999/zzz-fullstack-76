<template>
  <div class="sim-controls-bar">
    <button class="btn" @click="store.stepSimulation()" :disabled="store.simRunning || store.simContinuous">
      ⏭ 单步
    </button>
    <button class="btn btn-primary" @click="store.runSimulation()" :disabled="store.simRunning || store.simContinuous">
      ▶ 运行
    </button>
    <button
      :class="['btn', store.simContinuous ? 'btn-stop' : 'btn-continuous']"
      @click="toggleContinuous"
    >
      {{ store.simContinuous ? '⏹ 停止' : '⏩ 连续' }}
    </button>
    <div class="separator"></div>
    <label class="control-group">
      <span>时钟频率:</span>
      <input
        type="number"
        v-model.number="store.clockFrequencyHz"
        min="1"
        step="1000000"
        class="freq-input"
      />
      <span class="unit">Hz</span>
    </label>
    <label class="control-group">
      <span>周期数:</span>
      <input
        type="number"
        v-model.number="store.numCycles"
        min="1"
        max="1000"
        class="cycles-input"
      />
    </label>
    <div class="separator"></div>
    <div v-if="store.violations.length" class="violations-badge">
      ⚠ {{ store.violations.length }} 时序违例
    </div>
    <div v-if="store.simContinuous" class="running-indicator">连续仿真中...</div>
    <div v-else-if="store.simRunning" class="running-indicator">仿真中...</div>
  </div>
</template>

<script setup>
import { useCircuitStore } from '../store/circuit.js'
const store = useCircuitStore()

function toggleContinuous() {
  if (store.simContinuous) {
    store.stopContinuous()
  } else {
    store.startContinuous()
  }
}
</script>

<style scoped>
.sim-controls-bar {
  display: flex;
  align-items: center;
  padding: 8px 16px;
  gap: 10px;
  background: #f5f5f5;
}
.btn {
  padding: 6px 14px;
  border: 1px solid #ccc;
  border-radius: 4px;
  background: #fff;
  cursor: pointer;
  font-size: 12px;
}
.btn:hover:not(:disabled) {
  background: #e8e8e8;
}
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.btn-primary {
  background: #1a73e8;
  color: #fff;
  border-color: #1a73e8;
}
.btn-primary:hover:not(:disabled) {
  background: #1557b0;
}
.btn-continuous {
  background: #4caf50;
  color: #fff;
  border-color: #4caf50;
}
.btn-continuous:hover {
  background: #388e3c;
}
.btn-stop {
  background: #f44336;
  color: #fff;
  border-color: #f44336;
}
.btn-stop:hover {
  background: #d32f2f;
}
.separator {
  width: 1px;
  height: 24px;
  background: #ddd;
}
.control-group {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
}
.freq-input {
  width: 100px;
  padding: 4px 6px;
  border: 1px solid #ccc;
  border-radius: 3px;
  font-size: 12px;
}
.cycles-input {
  width: 60px;
  padding: 4px 6px;
  border: 1px solid #ccc;
  border-radius: 3px;
  font-size: 12px;
}
.unit {
  color: #888;
}
.violations-badge {
  padding: 4px 10px;
  background: #fff3e0;
  color: #e65100;
  border-radius: 12px;
  font-size: 11px;
  font-weight: 600;
}
.running-indicator {
  color: #1a73e8;
  font-size: 12px;
  animation: pulse 1s infinite;
}
@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}
</style>
