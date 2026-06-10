from __future__ import annotations

from fastapi import APIRouter, HTTPException

from models import SimulationRequest, SimulationResult, SignalWaveform, WaveformPoint, TimingViolation
from engine.circuit import CircuitGraph
from engine.combinational import solve_combinational
from engine.sequential import simulate_sequential
from engine.components import GATE_REGISTRY
from engine.custom import register_custom_component, clear_custom_registry, get_custom_component

router = APIRouter(prefix="/api", tags=["simulation"])


@router.post("/simulate", response_model=SimulationResult)
async def run_simulation(request: SimulationRequest):
    await _load_custom_components_for_circuit(request)

    try:
        graph = _build_graph(request)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    has_sequential = len(graph.get_sequential_nodes()) > 0

    if has_sequential:
        result = simulate_sequential(
            graph,
            input_signals={k: v for k, v in request.input_signals.items()},
            num_cycles=request.num_cycles,
            clock_period_ns=request.clock_period_ns,
            setup_time_ns=request.setup_time_ns,
            hold_time_ns=request.hold_time_ns,
        )
    else:
        result = _run_combinational(graph, request)

    return SimulationResult(
        waveforms=[
            SignalWaveform(
                signal_id=w["signal_id"],
                signal_name=w["signal_name"],
                waveform=[WaveformPoint(time=p["time"], value=p["value"]) for p in w["waveform"]],
            )
            for w in result["waveforms"]
        ],
        violations=[
            TimingViolation(**v) for v in result.get("violations", [])
        ],
        critical_path_delay_ns=result.get("critical_path_delay_ns", 0.0),
        num_cycles_simulated=result.get("num_cycles_simulated", 0),
    )


@router.post("/simulate/step", response_model=SimulationResult)
async def step_simulation(request: SimulationRequest):
    request.num_cycles = 1
    return await run_simulation(request)


@router.get("/components")
async def list_components():
    gates = list(GATE_REGISTRY.keys())
    from database import get_db
    db = await get_db()
    cursor = await db.execute("SELECT name FROM custom_components ORDER BY name")
    rows = await cursor.fetchall()
    await db.close()
    custom = [row["name"] for row in rows]
    return {
        "gates": gates,
        "sequential": ["DFF", "JKFF"],
        "complex": ["MUX", "DECODER", "ADDER"],
        "custom": custom,
    }


def _build_graph(request: SimulationRequest) -> CircuitGraph:
    graph = CircuitGraph()
    graph.build_from_data(
        components=[c.model_dump() for c in request.circuit.components],
        wires=[w.model_dump() for w in request.circuit.wires],
        inputs=[p.model_dump() for p in request.circuit.inputs],
        outputs=[p.model_dump() for p in request.circuit.outputs],
    )
    return graph


def _run_combinational(graph: CircuitGraph, request: SimulationRequest) -> dict:
    from engine.waveform import WaveformCollector
    from engine.components import LogicValue

    collector = WaveformCollector(graph)
    num_steps = max(len(v) for v in request.input_signals.values()) if request.input_signals else 1

    for step in range(num_steps):
        time = step * request.clock_period_ns
        for port_id, values in request.input_signals.items():
            if port_id in graph.nodes:
                idx = min(step, len(values) - 1)
                val = LogicValue(values[idx])
                graph.nodes[port_id].output_pins["out"].set(val, time)

        solve_combinational(graph, time)
        collector.sample(time)

    return {
        "waveforms": collector.get_waveforms(),
        "violations": [],
        "critical_path_delay_ns": graph.compute_critical_path(),
        "num_cycles_simulated": num_steps,
    }


async def _load_custom_components_for_circuit(request: SimulationRequest) -> None:
    """Pre-load all custom component definitions needed by this circuit."""
    import json
    from database import get_db

    custom_types = set()
    for comp in request.circuit.components:
        if comp.type.startswith("CUSTOM:"):
            custom_types.add(comp.type[7:])

    if not custom_types:
        return

    db = await get_db()
    for name in custom_types:
        if get_custom_component(name):
            continue
        cursor = await db.execute("SELECT * FROM custom_components WHERE name = ?", (name,))
        row = await cursor.fetchone()
        if row:
            from models import CircuitData
            data = CircuitData.model_validate_json(row["data"]).model_dump()
            inputs = json.loads(row["inputs"])
            outputs = json.loads(row["outputs"])
            register_custom_component(name, data, inputs, outputs)
    await db.close()
