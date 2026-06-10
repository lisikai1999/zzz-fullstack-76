from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class PortDef(BaseModel):
    id: str
    name: str
    direction: Literal["input", "output"]
    bit_width: int = 1


class ComponentInstance(BaseModel):
    id: str
    type: str
    x: float = 0.0
    y: float = 0.0
    properties: dict = Field(default_factory=dict)


class Wire(BaseModel):
    id: str
    source_component: str
    source_port: str
    target_component: str
    target_port: str


class CircuitData(BaseModel):
    components: list[ComponentInstance] = Field(default_factory=list)
    wires: list[Wire] = Field(default_factory=list)
    inputs: list[PortDef] = Field(default_factory=list)
    outputs: list[PortDef] = Field(default_factory=list)


class CircuitCreate(BaseModel):
    name: str
    description: str = ""
    data: CircuitData


class CircuitUpdate(BaseModel):
    name: str | None = None
    description: str | None = None
    data: CircuitData | None = None


class CircuitResponse(BaseModel):
    id: str
    name: str
    description: str
    data: CircuitData
    created_at: str
    updated_at: str


class SimulationRequest(BaseModel):
    circuit: CircuitData
    input_signals: dict[str, list[int]] = Field(default_factory=dict)
    num_cycles: int = 20
    clock_period_ns: float = 10.0
    setup_time_ns: float = 1.0
    hold_time_ns: float = 0.5


class WaveformPoint(BaseModel):
    time: float
    value: int


class SignalWaveform(BaseModel):
    signal_id: str
    signal_name: str
    waveform: list[WaveformPoint]


class TimingViolation(BaseModel):
    cycle: int
    component_id: str
    violation_type: Literal["setup", "hold"]
    message: str


class SimulationResult(BaseModel):
    waveforms: list[SignalWaveform]
    violations: list[TimingViolation]
    critical_path_delay_ns: float
    num_cycles_simulated: int


class CustomComponentCreate(BaseModel):
    name: str
    description: str = ""
    data: CircuitData
    inputs: list[PortDef]
    outputs: list[PortDef]


class CustomComponentResponse(BaseModel):
    id: str
    name: str
    description: str
    data: CircuitData
    inputs: list[PortDef]
    outputs: list[PortDef]
    created_at: str
