<template>
  <div class="app-layout">
    <Toolbar class="toolbar" />
    <div class="main-area">
      <div class="editor-row">
        <CircuitEditor class="editor" />
        <PropertyPanel class="properties" />
      </div>
      <SimControls class="sim-controls" />
      <WaveformViewer class="waveform" />
    </div>
  </div>
</template>

<script setup>
import Toolbar from './components/Toolbar.vue'
import CircuitEditor from './components/CircuitEditor.vue'
import PropertyPanel from './components/PropertyPanel.vue'
import SimControls from './components/SimControls.vue'
import WaveformViewer from './components/WaveformViewer.vue'
</script>

<style scoped>
.app-layout {
  display: flex;
  width: 100%;
  height: 100%;
}
.toolbar {
  width: 180px;
  border-right: 1px solid #ddd;
  overflow-y: auto;
  background: #fafafa;
}
.main-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.editor-row {
  flex: 1;
  display: flex;
  min-height: 0;
}
.editor {
  flex: 1;
  min-width: 0;
}
.properties {
  width: 220px;
  border-left: 1px solid #ddd;
  overflow-y: auto;
  background: #fafafa;
}
.sim-controls {
  height: 48px;
  border-top: 1px solid #ddd;
  border-bottom: 1px solid #ddd;
}
.waveform {
  height: 200px;
  min-height: 100px;
}
</style>
