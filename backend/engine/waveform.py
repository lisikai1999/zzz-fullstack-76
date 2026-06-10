from __future__ import annotations

from .components import LogicValue
from .circuit import CircuitGraph


class WaveformCollector:
    def __init__(self, graph: CircuitGraph):
        self.graph = graph
        self.signals: dict[str, list[dict]] = {}
        self._init_signals()

    def _init_signals(self) -> None:
        for node_id, node in self.graph.nodes.items():
            for pin_name in node.output_pins:
                sig_id = f"{node_id}.{pin_name}"
                self.signals[sig_id] = []

    def sample(self, time: float) -> None:
        for node_id, node in self.graph.nodes.items():
            for pin_name, pin_state in node.output_pins.items():
                sig_id = f"{node_id}.{pin_name}"
                points = self.signals[sig_id]
                value = int(pin_state.value)
                if not points or points[-1]["value"] != value:
                    points.append({"time": time, "value": value})

    def get_waveforms(self) -> list[dict]:
        result = []
        for sig_id, points in self.signals.items():
            if points:
                result.append({
                    "signal_id": sig_id,
                    "signal_name": sig_id,
                    "waveform": points,
                })
        return result
