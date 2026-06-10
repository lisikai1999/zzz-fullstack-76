from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass, field

from .components import (
    LogicValue,
    PinState,
    ComponentDef,
    DFlipFlop,
    JKFlipFlop,
    GATE_REGISTRY,
    make_mux,
    make_decoder,
    make_adder,
)


@dataclass
class SimNode:
    instance_id: str
    component: ComponentDef | DFlipFlop | JKFlipFlop
    input_pins: dict[str, PinState] = field(default_factory=dict)
    output_pins: dict[str, PinState] = field(default_factory=dict)
    is_sequential: bool = False
    is_input: bool = False
    is_output: bool = False

    def __post_init__(self) -> None:
        if not self.input_pins:
            for p in self.component.input_pins:
                self.input_pins[p] = PinState()
        if not self.output_pins:
            for p in self.component.output_pins:
                self.output_pins[p] = PinState()


@dataclass
class SimEdge:
    source_node: str
    source_pin: str
    target_node: str
    target_pin: str


class CircuitGraph:
    def __init__(self) -> None:
        self.nodes: dict[str, SimNode] = {}
        self.edges: list[SimEdge] = []
        self.adjacency: dict[str, set[str]] = defaultdict(set)
        self.reverse_adj: dict[str, set[str]] = defaultdict(set)
        self._topo_order: list[str] | None = None

    def add_node(self, node: SimNode) -> None:
        self.nodes[node.instance_id] = node
        self._topo_order = None

    def add_edge(self, edge: SimEdge) -> None:
        self.edges.append(edge)
        self.adjacency[edge.source_node].add(edge.target_node)
        self.reverse_adj[edge.target_node].add(edge.source_node)
        self._topo_order = None

    def build_from_data(self, components: list[dict], wires: list[dict],
                        inputs: list[dict], outputs: list[dict]) -> None:
        input_comp = ComponentDef("INPUT", [], ["out"], 0.0, lambda x: x)
        output_comp = ComponentDef("OUTPUT", ["in"], [], 0.0, lambda x: x)

        for inp in inputs:
            node = SimNode(
                instance_id=inp["id"],
                component=input_comp,
                is_input=True,
            )
            node.input_pins = {}
            node.output_pins = {"out": PinState()}
            self.add_node(node)

        for out in outputs:
            node = SimNode(
                instance_id=out["id"],
                component=output_comp,
                is_output=True,
            )
            node.input_pins = {"in": PinState()}
            node.output_pins = {}
            self.add_node(node)

        for comp in components:
            comp_type = comp["type"]
            props = comp.get("properties", {})
            node = self._create_node(comp["id"], comp_type, props)
            self.add_node(node)

        for wire in wires:
            edge = SimEdge(
                source_node=wire["source_component"],
                source_pin=wire["source_port"],
                target_node=wire["target_component"],
                target_pin=wire["target_port"],
            )
            self.add_edge(edge)

    def _create_node(self, instance_id: str, comp_type: str, props: dict) -> SimNode:
        num_inputs = props.get("inputs", 2)

        if comp_type == "DFF":
            ff = DFlipFlop(
                setup_time_ns=props.get("setup_time_ns", 1.0),
                hold_time_ns=props.get("hold_time_ns", 0.5),
            )
            return SimNode(instance_id=instance_id, component=ff, is_sequential=True)
        elif comp_type == "JKFF":
            ff = JKFlipFlop(
                setup_time_ns=props.get("setup_time_ns", 1.0),
                hold_time_ns=props.get("hold_time_ns", 0.5),
            )
            return SimNode(instance_id=instance_id, component=ff, is_sequential=True)
        elif comp_type == "MUX":
            comp_def = make_mux(props.get("select_bits", 1))
            return SimNode(instance_id=instance_id, component=comp_def)
        elif comp_type == "DECODER":
            comp_def = make_decoder(props.get("input_bits", 2))
            return SimNode(instance_id=instance_id, component=comp_def)
        elif comp_type == "ADDER":
            comp_def = make_adder(props.get("bits", 1))
            return SimNode(instance_id=instance_id, component=comp_def)
        elif comp_type in GATE_REGISTRY:
            comp_def = GATE_REGISTRY[comp_type](num_inputs)
            return SimNode(instance_id=instance_id, component=comp_def)
        elif comp_type.startswith("CUSTOM:"):
            from .custom import get_custom_component, make_custom_component_def
            custom_name = comp_type[7:]
            custom_data = get_custom_component(custom_name)
            if custom_data:
                comp_def = make_custom_component_def(
                    custom_name, custom_data["data"],
                    custom_data["inputs"], custom_data["outputs"],
                )
                return SimNode(instance_id=instance_id, component=comp_def)
            comp_def = ComponentDef(comp_type, [f"in{i}" for i in range(num_inputs)],
                                    ["out"], 1.0, lambda x: {"out": LogicValue.UNDEFINED})
            return SimNode(instance_id=instance_id, component=comp_def)
        else:
            comp_def = ComponentDef(comp_type, [f"in{i}" for i in range(num_inputs)],
                                    ["out"], 1.0, lambda x: {"out": LogicValue.UNDEFINED})
            return SimNode(instance_id=instance_id, component=comp_def)

    def topological_order(self) -> list[str]:
        if self._topo_order is not None:
            return self._topo_order

        comb_nodes = {nid for nid, n in self.nodes.items() if not n.is_sequential}
        in_degree: dict[str, int] = {nid: 0 for nid in comb_nodes}

        for edge in self.edges:
            if edge.target_node in comb_nodes and edge.source_node in comb_nodes:
                in_degree[edge.target_node] = in_degree.get(edge.target_node, 0) + 1

        queue = deque([nid for nid, d in in_degree.items() if d == 0])
        order: list[str] = []

        while queue:
            nid = queue.popleft()
            order.append(nid)
            for neighbor in self.adjacency.get(nid, set()):
                if neighbor in comb_nodes:
                    in_degree[neighbor] -= 1
                    if in_degree[neighbor] == 0:
                        queue.append(neighbor)

        if len(order) != len(comb_nodes):
            loop_nodes = comb_nodes - set(order)
            raise ValueError(f"Combinational loop detected involving: {loop_nodes}")

        self._topo_order = order
        return order

    def get_sequential_nodes(self) -> list[str]:
        return [nid for nid, n in self.nodes.items() if n.is_sequential]

    def resolve_input(self, target_node: str, target_pin: str) -> tuple[str, str] | None:
        for edge in self.edges:
            if edge.target_node == target_node and edge.target_pin == target_pin:
                return edge.source_node, edge.source_pin
        return None

    def compute_critical_path(self) -> float:
        order = self.topological_order()
        dist: dict[str, float] = {nid: 0.0 for nid in order}

        for nid in order:
            node = self.nodes[nid]
            delay = node.component.propagation_delay_ns if hasattr(node.component, 'propagation_delay_ns') else 0.0
            current = dist[nid] + delay
            for neighbor in self.adjacency.get(nid, set()):
                if neighbor in dist:
                    if current > dist[neighbor]:
                        dist[neighbor] = current

        return max(dist.values()) if dist else 0.0
