import axios from 'axios'

const client = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
})

export async function listCircuits() {
  const res = await client.get('/circuits')
  return res.data
}

export async function saveCircuit(name, description, data) {
  const res = await client.post('/circuits', { name, description, data })
  return res.data
}

export async function loadCircuit(id) {
  const res = await client.get(`/circuits/${id}`)
  return res.data
}

export async function updateCircuit(id, payload) {
  const res = await client.put(`/circuits/${id}`, payload)
  return res.data
}

export async function deleteCircuit(id) {
  await client.delete(`/circuits/${id}`)
}

export async function simulate(circuit, inputSignals, options = {}) {
  const res = await client.post('/simulate', {
    circuit,
    input_signals: inputSignals,
    num_cycles: options.numCycles || 20,
    clock_period_ns: options.clockPeriodNs || 10.0,
    setup_time_ns: options.setupTimeNs || 1.0,
    hold_time_ns: options.holdTimeNs || 0.5,
  })
  return res.data
}

export async function simulateStep(circuit, inputSignals, options = {}) {
  const res = await client.post('/simulate/step', {
    circuit,
    input_signals: inputSignals,
    ...options,
  })
  return res.data
}

export async function getComponents() {
  const res = await client.get('/components')
  return res.data
}

export async function listCustomComponents() {
  const res = await client.get('/custom-components')
  return res.data
}

export async function createCustomComponent(name, description, data, inputs, outputs) {
  const res = await client.post('/custom-components', { name, description, data, inputs, outputs })
  return res.data
}

export async function deleteCustomComponent(id) {
  await client.delete(`/custom-components/${id}`)
}
