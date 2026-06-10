import { defineStore } from 'pinia'
import { simulate, simulateStep, listCustomComponents, createCustomComponent } from '../api/client'

let nextId = 1
function genId() {
  return `node_${nextId++}`
}

export const useCircuitStore = defineStore('circuit', {
  state: () => ({
    components: [],
    wires: [],
    circuitInputs: [],
    circuitOutputs: [],
    selectedId: null,
    selectedIds: [],
    selectionBox: null,
    wireDrawing: null,

    // Custom components
    customComponents: [],

    // Simulation
    simRunning: false,
    simContinuous: false,
    simResult: null,
    clockFrequencyHz: 1e8,
    numCycles: 20,
    accumulatedWaveforms: null,
    _continuousTimer: null,
    _continuousCycle: 0,

    // Viewport
    zoom: 1.0,
    panX: 0,
    panY: 0,
  }),

  getters: {
    circuitData(state) {
      return {
        components: state.components.map(c => ({
          id: c.id,
          type: c.type,
          x: c.x,
          y: c.y,
          properties: c.properties || {},
        })),
        wires: state.wires.map(w => ({
          id: w.id,
          source_component: w.sourceComponent,
          source_port: w.sourcePort,
          target_component: w.targetComponent,
          target_port: w.targetPort,
        })),
        inputs: state.circuitInputs.map(p => ({
          id: p.id,
          name: p.name,
          direction: 'input',
          bit_width: 1,
        })),
        outputs: state.circuitOutputs.map(p => ({
          id: p.id,
          name: p.name,
          direction: 'output',
          bit_width: 1,
        })),
      }
    },

    selectedComponent(state) {
      return state.components.find(c => c.id === state.selectedId)
        || state.circuitInputs.find(p => p.id === state.selectedId)
        || state.circuitOutputs.find(p => p.id === state.selectedId)
    },

    violations(state) {
      return state.simResult?.violations || []
    },

    clockPeriodNs(state) {
      return 1e9 / state.clockFrequencyHz
    },

    hasMultiSelection(state) {
      return state.selectedIds.length > 1
    },
  },

  actions: {
    addComponent(type, x, y, properties = {}) {
      const id = genId()
      this.components.push({ id, type, x, y, properties })
      return id
    },

    addInput(x, y, name = '') {
      const id = genId()
      const input = { id, name: name || `IN_${id}`, x, y, values: [0] }
      this.circuitInputs.push(input)
      return id
    },

    addOutput(x, y, name = '') {
      const id = genId()
      const output = { id, name: name || `OUT_${id}`, x, y }
      this.circuitOutputs.push(output)
      return id
    },

    addWire(sourceComponent, sourcePort, targetComponent, targetPort) {
      const id = genId()
      this.wires.push({ id, sourceComponent, sourcePort, targetComponent, targetPort })
      return id
    },

    removeSelected() {
      const idsToRemove = this.selectedIds.length > 0 ? [...this.selectedIds] : (this.selectedId ? [this.selectedId] : [])
      if (idsToRemove.length === 0) return
      this.components = this.components.filter(c => !idsToRemove.includes(c.id))
      this.circuitInputs = this.circuitInputs.filter(p => !idsToRemove.includes(p.id))
      this.circuitOutputs = this.circuitOutputs.filter(p => !idsToRemove.includes(p.id))
      this.wires = this.wires.filter(
        w => !idsToRemove.includes(w.sourceComponent) && !idsToRemove.includes(w.targetComponent)
      )
      this.selectedId = null
      this.selectedIds = []
    },

    moveComponent(id, x, y) {
      const comp = this.components.find(c => c.id === id)
        || this.circuitInputs.find(p => p.id === id)
        || this.circuitOutputs.find(p => p.id === id)
      if (comp) {
        comp.x = x
        comp.y = y
      }
    },

    setInputValues(inputId, values) {
      const inp = this.circuitInputs.find(p => p.id === inputId)
      if (inp) inp.values = values
    },

    // --- Custom Component Encapsulation ---
    async loadCustomComponents() {
      try {
        this.customComponents = await listCustomComponents()
      } catch (e) {
        console.error('Failed to load custom components:', e)
      }
    },

    /**
     * Encapsulate box-selected components into a custom component.
     * @param {string} name - Component name
     * @param {string} description - Description
     * @param {Array} portDefs - [{originalWireId, name, direction}] user-named ports
     */
    async encapsulateSelectedComponents(name, description, portDefs) {
      const selectedIds = [...this.selectedIds]
      if (selectedIds.length === 0) {
        throw new Error('没有选中组件')
      }

      const selectedComps = this.components.filter(c => selectedIds.includes(c.id))
      const internalWires = this.wires.filter(
        w => selectedIds.includes(w.sourceComponent) && selectedIds.includes(w.targetComponent)
      )
      const externalInputWires = this.wires.filter(
        w => !selectedIds.includes(w.sourceComponent) && selectedIds.includes(w.targetComponent)
      )
      const externalOutputWires = this.wires.filter(
        w => selectedIds.includes(w.sourceComponent) && !selectedIds.includes(w.targetComponent)
      )

      // Build inputs from portDefs (user-named)
      const inputs = externalInputWires.map((w, i) => {
        const userPort = portDefs.find(p => p.wireId === w.id && p.direction === 'input')
        return {
          id: `sub_in_${i}`,
          name: userPort ? userPort.name : `in${i}`,
          direction: 'input',
          bit_width: 1,
        }
      })
      const outputs = externalOutputWires.map((w, i) => {
        const userPort = portDefs.find(p => p.wireId === w.id && p.direction === 'output')
        return {
          id: `sub_out_${i}`,
          name: userPort ? userPort.name : `out${i}`,
          direction: 'output',
          bit_width: 1,
        }
      })

      const subWires = [
        ...internalWires.map(w => ({
          id: w.id,
          source_component: w.sourceComponent,
          source_port: w.sourcePort,
          target_component: w.targetComponent,
          target_port: w.targetPort,
        })),
        ...externalInputWires.map((w, i) => ({
          id: `sw_in_${i}`,
          source_component: `sub_in_${i}`,
          source_port: 'out',
          target_component: w.targetComponent,
          target_port: w.targetPort,
        })),
        ...externalOutputWires.map((w, i) => ({
          id: `sw_out_${i}`,
          source_component: w.sourceComponent,
          source_port: w.sourcePort,
          target_component: `sub_out_${i}`,
          target_port: 'in',
        })),
      ]

      const data = {
        components: selectedComps.map(c => ({
          id: c.id, type: c.type, x: c.x, y: c.y, properties: c.properties || {},
        })),
        wires: subWires,
        inputs,
        outputs,
      }

      const result = await createCustomComponent(name, description, data, inputs, outputs)
      this.customComponents.push(result)

      // Remove selected components and their external wires
      for (const id of selectedIds) {
        this.wires = this.wires.filter(
          w => w.sourceComponent !== id && w.targetComponent !== id
        )
      }
      this.components = this.components.filter(c => !selectedIds.includes(c.id))

      // Place new custom component instance
      const minX = Math.min(...selectedComps.map(c => c.x))
      const minY = Math.min(...selectedComps.map(c => c.y))
      const newId = this.addComponent(`CUSTOM:${name}`, minX, minY, {
        customInputs: inputs.map(p => p.name),
        customOutputs: outputs.map(p => p.name),
      })

      // Reconnect external wires
      externalInputWires.forEach((w, i) => {
        this.addWire(w.sourceComponent, w.sourcePort, newId, inputs[i].name)
      })
      externalOutputWires.forEach((w, i) => {
        this.addWire(newId, outputs[i].name, w.targetComponent, w.targetPort)
      })

      this.selectedIds = []
      this.selectedId = newId
      return result
    },

    async encapsulateAsCustom(name, description = '') {
      if (this.components.length === 0 && this.circuitInputs.length === 0) {
        throw new Error('电路为空')
      }
      if (this.circuitInputs.length === 0 || this.circuitOutputs.length === 0) {
        throw new Error('需要至少一个输入和一个输出端口')
      }

      const data = this.circuitData
      const inputs = data.inputs
      const outputs = data.outputs
      const result = await createCustomComponent(name, description, data, inputs, outputs)
      this.customComponents.push(result)
      return result
    },

    /**
     * Analyze selected components to find external ports for encapsulation dialog.
     */
    getExternalPorts() {
      const selectedIds = [...this.selectedIds]
      const externalInputWires = this.wires.filter(
        w => !selectedIds.includes(w.sourceComponent) && selectedIds.includes(w.targetComponent)
      )
      const externalOutputWires = this.wires.filter(
        w => selectedIds.includes(w.sourceComponent) && !selectedIds.includes(w.targetComponent)
      )
      return {
        inputs: externalInputWires.map(w => ({
          wireId: w.id,
          targetComponent: w.targetComponent,
          targetPort: w.targetPort,
          suggestedName: w.targetPort,
        })),
        outputs: externalOutputWires.map(w => ({
          wireId: w.id,
          sourceComponent: w.sourceComponent,
          sourcePort: w.sourcePort,
          suggestedName: w.sourcePort,
        })),
      }
    },

    // --- Simulation ---
    async runSimulation() {
      this.simRunning = true
      try {
        const inputSignals = {}
        for (const inp of this.circuitInputs) {
          inputSignals[inp.id] = inp.values || [0]
        }
        this.simResult = await simulate(this.circuitData, inputSignals, {
          numCycles: this.numCycles,
          clockPeriodNs: this.clockPeriodNs,
        })
        this.accumulatedWaveforms = this.simResult
      } catch (e) {
        console.error('Simulation failed:', e)
        this.simResult = null
      } finally {
        this.simRunning = false
      }
    },

    async stepSimulation() {
      this.simRunning = true
      try {
        const inputSignals = {}
        for (const inp of this.circuitInputs) {
          inputSignals[inp.id] = inp.values || [0]
        }
        this.simResult = await simulateStep(this.circuitData, inputSignals, {
          num_cycles: 1,
          clock_period_ns: this.clockPeriodNs,
        })
      } catch (e) {
        console.error('Step failed:', e)
      } finally {
        this.simRunning = false
      }
    },

    startContinuous() {
      if (this.simContinuous) return
      this.simContinuous = true
      this.accumulatedWaveforms = null
      this._continuousCycle = 0
      this._scheduleNextCycle()
    },

    stopContinuous() {
      this.simContinuous = false
      if (this._continuousTimer) {
        clearTimeout(this._continuousTimer)
        this._continuousTimer = null
      }
    },

    _scheduleNextCycle() {
      if (!this.simContinuous) return

      // Real-time interval: 1 clock period in wall-clock ms
      // Scale factor: 1ns of sim time = 1ms of wall time (1e6x slowdown for visibility)
      // At 100MHz (10ns period), that's 10ms per cycle — smooth animation
      // At 1MHz (1000ns period), that's 1000ms per cycle — slow but faithful
      // Clamp to [16ms, 2000ms] for usability
      const realIntervalMs = Math.max(16, Math.min(2000, this.clockPeriodNs / 1e6 * 10))

      this._continuousTimer = setTimeout(() => this._advanceOneCycle(), realIntervalMs)
    },

    async _advanceOneCycle() {
      if (!this.simContinuous) return

      try {
        const inputSignals = {}
        for (const inp of this.circuitInputs) {
          const vals = inp.values || [0]
          const idx = Math.min(this._continuousCycle, vals.length - 1)
          inputSignals[inp.id] = [vals[idx]]
        }

        const result = await simulate(this.circuitData, inputSignals, {
          numCycles: 1,
          clockPeriodNs: this.clockPeriodNs,
        })

        const offset = this._continuousCycle * this.clockPeriodNs
        if (this.accumulatedWaveforms) {
          for (const wf of result.waveforms) {
            const existing = this.accumulatedWaveforms.waveforms.find(w => w.signal_id === wf.signal_id)
            if (existing) {
              for (const pt of wf.waveform) {
                existing.waveform.push({ time: pt.time + offset, value: pt.value })
              }
            } else {
              this.accumulatedWaveforms.waveforms.push({
                ...wf,
                waveform: wf.waveform.map(pt => ({ time: pt.time + offset, value: pt.value })),
              })
            }
          }
          this.accumulatedWaveforms.num_cycles_simulated += 1
          this.accumulatedWaveforms.violations.push(...result.violations)
          this.accumulatedWaveforms.critical_path_delay_ns = result.critical_path_delay_ns
        } else {
          this.accumulatedWaveforms = { ...result }
        }
        this.simResult = { ...this.accumulatedWaveforms }
        this._continuousCycle++
      } catch (e) {
        console.error('Continuous sim error:', e)
        this.stopContinuous()
        return
      }

      this._scheduleNextCycle()
    },

    clearCircuit() {
      this.stopContinuous()
      this.components = []
      this.wires = []
      this.circuitInputs = []
      this.circuitOutputs = []
      this.selectedId = null
      this.selectedIds = []
      this.simResult = null
      this.accumulatedWaveforms = null
    },
  },
})
