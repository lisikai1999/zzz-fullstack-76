from __future__ import annotations

from .components import LogicValue, DFlipFlop, JKFlipFlop
from .circuit import CircuitGraph
from .combinational import solve_combinational
from .waveform import WaveformCollector


def simulate_sequential(
    graph: CircuitGraph,
    input_signals: dict[str, list[int]],
    num_cycles: int = 20,
    clock_period_ns: float = 10.0,
    setup_time_ns: float = 1.0,
    hold_time_ns: float = 0.5,
) -> dict:
    collector = WaveformCollector(graph)
    violations: list[dict] = []
    half_period = clock_period_ns / 2.0
    sequential_nodes = graph.get_sequential_nodes()

    for ff_id in sequential_nodes:
        ff_node = graph.nodes[ff_id]
        ff_node.component.reset()

    for cycle in range(num_cycles):
        current_time = cycle * clock_period_ns

        _apply_inputs(graph, input_signals, cycle)
        _set_clock(graph, LogicValue.LOW, current_time)
        solve_combinational(graph, current_time)
        collector.sample(current_time)

        edge_time = current_time + half_period
        _set_clock(graph, LogicValue.HIGH, edge_time)
        solve_combinational(graph, edge_time)

        for ff_id in sequential_nodes:
            ff_node = graph.nodes[ff_id]
            ff = ff_node.component
            ff_inputs = _gather_ff_inputs(graph, ff_id)

            d_last_change = 0.0
            if isinstance(ff, DFlipFlop):
                src = graph.resolve_input(ff_id, "d")
                if src:
                    src_node = graph.nodes[src[0]]
                    if src[1] in src_node.output_pins:
                        d_last_change = src_node.output_pins[src[1]].last_change_time
                outputs, viols = ff.evaluate(ff_inputs, edge_time, d_last_change)
            elif isinstance(ff, JKFlipFlop):
                jk_last = 0.0
                for pin in ("j", "k"):
                    src = graph.resolve_input(ff_id, pin)
                    if src:
                        src_node = graph.nodes[src[0]]
                        if src[1] in src_node.output_pins:
                            jk_last = max(jk_last, src_node.output_pins[src[1]].last_change_time)
                outputs, viols = ff.evaluate(ff_inputs, edge_time, jk_last)
            else:
                continue

            for v in viols:
                violations.append({
                    "cycle": cycle,
                    "component_id": ff_id,
                    "violation_type": v,
                    "message": f"{v} time violation at {ff_id} on cycle {cycle}",
                })

            for pin_name, val in outputs.items():
                if pin_name in ff_node.output_pins:
                    ff_node.output_pins[pin_name].set(val, edge_time + ff.propagation_delay_ns)

        solve_combinational(graph, edge_time + 0.1)

        # Hold time check
        for ff_id in sequential_nodes:
            ff_node = graph.nodes[ff_id]
            ff = ff_node.component
            if isinstance(ff, DFlipFlop):
                src = graph.resolve_input(ff_id, "d")
                if src:
                    src_node = graph.nodes[src[0]]
                    if src[1] in src_node.output_pins:
                        d_change = src_node.output_pins[src[1]].last_change_time
                        if d_change > edge_time and ff.check_hold(d_change, edge_time):
                            violations.append({
                                "cycle": cycle,
                                "component_id": ff_id,
                                "violation_type": "hold",
                                "message": f"hold time violation at {ff_id} on cycle {cycle}",
                            })
            elif isinstance(ff, JKFlipFlop):
                for pin in ("j", "k"):
                    src = graph.resolve_input(ff_id, pin)
                    if src:
                        src_node = graph.nodes[src[0]]
                        if src[1] in src_node.output_pins:
                            change_t = src_node.output_pins[src[1]].last_change_time
                            if change_t > edge_time and ff.check_hold(change_t, edge_time):
                                violations.append({
                                    "cycle": cycle,
                                    "component_id": ff_id,
                                    "violation_type": "hold",
                                    "message": f"hold time violation at {ff_id} ({pin}) on cycle {cycle}",
                                })

        collector.sample(edge_time)
        collector.sample(current_time + clock_period_ns - 0.01)

    critical_path = graph.compute_critical_path()

    return {
        "waveforms": collector.get_waveforms(),
        "violations": violations,
        "critical_path_delay_ns": critical_path,
        "num_cycles_simulated": num_cycles,
    }


def _apply_inputs(graph: CircuitGraph, input_signals: dict[str, list[int]], cycle: int) -> None:
    for port_id, values in input_signals.items():
        if port_id in graph.nodes:
            node = graph.nodes[port_id]
            idx = min(cycle, len(values) - 1) if values else 0
            val = LogicValue(values[idx]) if values else LogicValue.LOW
            if "out" in node.output_pins:
                node.output_pins["out"].set(val, cycle * 10.0)


def _set_clock(graph: CircuitGraph, value: LogicValue, time: float) -> None:
    for node_id, node in graph.nodes.items():
        if node.is_sequential:
            if "clk" in node.input_pins:
                node.input_pins["clk"].set(value, time)


def _gather_ff_inputs(graph: CircuitGraph, ff_id: str) -> dict[str, LogicValue]:
    ff_node = graph.nodes[ff_id]
    inputs: dict[str, LogicValue] = {}
    for pin_name in ff_node.input_pins:
        if pin_name == "clk":
            inputs["clk"] = ff_node.input_pins["clk"].value
            continue
        src = graph.resolve_input(ff_id, pin_name)
        if src:
            src_node = graph.nodes[src[0]]
            if src[1] in src_node.output_pins:
                inputs[pin_name] = src_node.output_pins[src[1]].value
            else:
                inputs[pin_name] = LogicValue.UNDEFINED
        else:
            inputs[pin_name] = ff_node.input_pins[pin_name].value
    return inputs
