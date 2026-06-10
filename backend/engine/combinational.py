from __future__ import annotations

from .components import LogicValue, PinState
from .circuit import CircuitGraph


def solve_combinational(graph: CircuitGraph, current_time: float = 0.0) -> None:
    order = graph.topological_order()

    for node_id in order:
        node = graph.nodes[node_id]
        if node.is_input:
            continue
        if node.is_sequential:
            continue

        inputs: dict[str, LogicValue] = {}
        for pin_name in node.input_pins:
            source = graph.resolve_input(node_id, pin_name)
            if source:
                src_node_id, src_pin = source
                src_node = graph.nodes[src_node_id]
                if src_pin in src_node.output_pins:
                    inputs[pin_name] = src_node.output_pins[src_pin].value
                else:
                    inputs[pin_name] = LogicValue.UNDEFINED
            else:
                inputs[pin_name] = node.input_pins[pin_name].value

        if hasattr(node.component, 'evaluate') and not node.is_sequential:
            outputs = node.component.evaluate(inputs)
            for pin_name, val in outputs.items():
                if pin_name in node.output_pins:
                    node.output_pins[pin_name].set(val, current_time)
