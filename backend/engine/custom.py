from __future__ import annotations

from .components import LogicValue, ComponentDef


_custom_registry: dict[str, dict] = {}


def register_custom_component(name: str, data: dict, inputs: list[dict], outputs: list[dict]) -> None:
    _custom_registry[name] = {
        "data": data,
        "inputs": inputs,
        "outputs": outputs,
    }


def get_custom_component(name: str) -> dict | None:
    return _custom_registry.get(name)


def clear_custom_registry() -> None:
    _custom_registry.clear()


def make_custom_component_def(name: str, comp_data: dict, inputs: list[dict], outputs: list[dict]) -> ComponentDef:
    input_pins = [p["name"] for p in inputs]
    output_pins = [p["name"] for p in outputs]

    def evaluate(pin_values: dict[str, LogicValue]) -> dict[str, LogicValue]:
        from .circuit import CircuitGraph
        from .combinational import solve_combinational

        sub_graph = CircuitGraph()
        sub_graph.build_from_data(
            components=comp_data.get("components", []),
            wires=comp_data.get("wires", []),
            inputs=comp_data.get("inputs", []),
            outputs=comp_data.get("outputs", []),
        )

        for inp_def in comp_data.get("inputs", []):
            inp_id = inp_def["id"]
            inp_name = inp_def["name"]
            if inp_name in pin_values and inp_id in sub_graph.nodes:
                sub_graph.nodes[inp_id].output_pins["out"].set(pin_values[inp_name], 0)

        solve_combinational(sub_graph, 0)

        results: dict[str, LogicValue] = {}
        for out_def in comp_data.get("outputs", []):
            out_id = out_def["id"]
            out_name = out_def["name"]
            if out_id in sub_graph.nodes:
                src = sub_graph.resolve_input(out_id, "in")
                if src:
                    src_node = sub_graph.nodes[src[0]]
                    if src[1] in src_node.output_pins:
                        results[out_name] = src_node.output_pins[src[1]].value
                    else:
                        results[out_name] = LogicValue.UNDEFINED
                else:
                    results[out_name] = LogicValue.UNDEFINED
            else:
                results[out_name] = LogicValue.UNDEFINED

        return results

    # Compute propagation delay
    from .circuit import CircuitGraph
    sub_graph_temp = CircuitGraph()
    sub_graph_temp.build_from_data(
        components=comp_data.get("components", []),
        wires=comp_data.get("wires", []),
        inputs=comp_data.get("inputs", []),
        outputs=comp_data.get("outputs", []),
    )
    try:
        delay = sub_graph_temp.compute_critical_path()
    except ValueError:
        delay = 5.0

    return ComponentDef(
        type_name=f"CUSTOM:{name}",
        input_pins=input_pins,
        output_pins=output_pins,
        propagation_delay_ns=delay,
        evaluate=evaluate,
    )
