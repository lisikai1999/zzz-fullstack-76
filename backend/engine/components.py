from __future__ import annotations

from dataclasses import dataclass, field
from enum import IntEnum
from typing import Callable


class LogicValue(IntEnum):
    UNDEFINED = -1
    LOW = 0
    HIGH = 1


@dataclass
class PinState:
    value: LogicValue = LogicValue.UNDEFINED
    last_change_time: float = 0.0

    def set(self, value: LogicValue, time: float) -> None:
        if value != self.value:
            self.value = value
            self.last_change_time = time


@dataclass
class ComponentDef:
    type_name: str
    input_pins: list[str]
    output_pins: list[str]
    propagation_delay_ns: float
    evaluate: Callable[[dict[str, LogicValue]], dict[str, LogicValue]]
    is_sequential: bool = False


# ---------------------------------------------------------------------------
# Basic Gates
# ---------------------------------------------------------------------------

def _and(inputs: dict[str, LogicValue]) -> dict[str, LogicValue]:
    vals = list(inputs.values())
    if LogicValue.UNDEFINED in vals:
        return {"out": LogicValue.UNDEFINED}
    result = LogicValue.HIGH if all(v == LogicValue.HIGH for v in vals) else LogicValue.LOW
    return {"out": result}


def _or(inputs: dict[str, LogicValue]) -> dict[str, LogicValue]:
    vals = list(inputs.values())
    if LogicValue.UNDEFINED in vals:
        return {"out": LogicValue.UNDEFINED}
    result = LogicValue.HIGH if any(v == LogicValue.HIGH for v in vals) else LogicValue.LOW
    return {"out": result}


def _not(inputs: dict[str, LogicValue]) -> dict[str, LogicValue]:
    v = inputs["in"]
    if v == LogicValue.UNDEFINED:
        return {"out": LogicValue.UNDEFINED}
    return {"out": LogicValue.LOW if v == LogicValue.HIGH else LogicValue.HIGH}


def _nand(inputs: dict[str, LogicValue]) -> dict[str, LogicValue]:
    r = _and(inputs)
    if r["out"] == LogicValue.UNDEFINED:
        return r
    return {"out": LogicValue.LOW if r["out"] == LogicValue.HIGH else LogicValue.HIGH}


def _nor(inputs: dict[str, LogicValue]) -> dict[str, LogicValue]:
    r = _or(inputs)
    if r["out"] == LogicValue.UNDEFINED:
        return r
    return {"out": LogicValue.LOW if r["out"] == LogicValue.HIGH else LogicValue.HIGH}


def _xor(inputs: dict[str, LogicValue]) -> dict[str, LogicValue]:
    vals = list(inputs.values())
    if LogicValue.UNDEFINED in vals:
        return {"out": LogicValue.UNDEFINED}
    count_high = sum(1 for v in vals if v == LogicValue.HIGH)
    return {"out": LogicValue.HIGH if count_high % 2 == 1 else LogicValue.LOW}


def _make_gate(name: str, func, num_inputs: int = 2, delay: float = 1.0) -> ComponentDef:
    if name == "NOT":
        pins = ["in"]
    else:
        pins = [f"in{i}" for i in range(num_inputs)]
    return ComponentDef(
        type_name=name,
        input_pins=pins,
        output_pins=["out"],
        propagation_delay_ns=delay,
        evaluate=func,
    )


GATE_REGISTRY: dict[str, Callable[..., ComponentDef]] = {}


def _register_basic_gates() -> None:
    GATE_REGISTRY["AND"] = lambda n=2: _make_gate("AND", _and, n, 1.0)
    GATE_REGISTRY["OR"] = lambda n=2: _make_gate("OR", _or, n, 1.0)
    GATE_REGISTRY["NOT"] = lambda n=1: _make_gate("NOT", _not, 1, 0.5)
    GATE_REGISTRY["NAND"] = lambda n=2: _make_gate("NAND", _nand, n, 1.0)
    GATE_REGISTRY["NOR"] = lambda n=2: _make_gate("NOR", _nor, n, 1.0)
    GATE_REGISTRY["XOR"] = lambda n=2: _make_gate("XOR", _xor, n, 1.5)


_register_basic_gates()


# ---------------------------------------------------------------------------
# Complex Combinational Components
# ---------------------------------------------------------------------------

def make_mux(select_bits: int = 1) -> ComponentDef:
    num_data = 2 ** select_bits
    data_pins = [f"d{i}" for i in range(num_data)]
    sel_pins = [f"sel{i}" for i in range(select_bits)]

    def evaluate(inputs: dict[str, LogicValue]) -> dict[str, LogicValue]:
        sel_val = 0
        for i in range(select_bits):
            bit = inputs.get(f"sel{i}", LogicValue.LOW)
            if bit == LogicValue.UNDEFINED:
                return {"out": LogicValue.UNDEFINED}
            sel_val |= (int(bit) << i)
        key = f"d{sel_val}"
        return {"out": inputs.get(key, LogicValue.UNDEFINED)}

    return ComponentDef(
        type_name=f"MUX_{num_data}to1",
        input_pins=data_pins + sel_pins,
        output_pins=["out"],
        propagation_delay_ns=2.0,
        evaluate=evaluate,
    )


def make_decoder(input_bits: int = 2) -> ComponentDef:
    num_outputs = 2 ** input_bits
    in_pins = [f"in{i}" for i in range(input_bits)]
    out_pins = [f"out{i}" for i in range(num_outputs)]

    def evaluate(inputs: dict[str, LogicValue]) -> dict[str, LogicValue]:
        val = 0
        for i in range(input_bits):
            bit = inputs.get(f"in{i}", LogicValue.LOW)
            if bit == LogicValue.UNDEFINED:
                return {p: LogicValue.UNDEFINED for p in out_pins}
            val |= (int(bit) << i)
        result = {}
        for i in range(num_outputs):
            result[f"out{i}"] = LogicValue.HIGH if i == val else LogicValue.LOW
        return result

    return ComponentDef(
        type_name=f"DECODER_{input_bits}to{num_outputs}",
        input_pins=in_pins,
        output_pins=out_pins,
        propagation_delay_ns=2.5,
        evaluate=evaluate,
    )


def make_adder(bits: int = 1) -> ComponentDef:
    if bits == 1:
        return ComponentDef(
            type_name="FULL_ADDER",
            input_pins=["a", "b", "cin"],
            output_pins=["sum", "cout"],
            propagation_delay_ns=2.0,
            evaluate=_full_adder_eval,
        )
    in_pins = [f"a{i}" for i in range(bits)] + [f"b{i}" for i in range(bits)] + ["cin"]
    out_pins = [f"sum{i}" for i in range(bits)] + ["cout"]

    def evaluate(inputs: dict[str, LogicValue]) -> dict[str, LogicValue]:
        carry = int(inputs.get("cin", LogicValue.LOW))
        result = {}
        for i in range(bits):
            a = int(inputs.get(f"a{i}", LogicValue.LOW))
            b = int(inputs.get(f"b{i}", LogicValue.LOW))
            s = a ^ b ^ carry
            carry = (a & b) | (b & carry) | (a & carry)
            result[f"sum{i}"] = LogicValue(s)
        result["cout"] = LogicValue(carry)
        return result

    return ComponentDef(
        type_name=f"ADDER_{bits}BIT",
        input_pins=in_pins,
        output_pins=out_pins,
        propagation_delay_ns=2.0 * bits,
        evaluate=evaluate,
    )


def _full_adder_eval(inputs: dict[str, LogicValue]) -> dict[str, LogicValue]:
    a = int(inputs.get("a", LogicValue.LOW))
    b = int(inputs.get("b", LogicValue.LOW))
    cin = int(inputs.get("cin", LogicValue.LOW))
    s = a ^ b ^ cin
    cout = (a & b) | (b & cin) | (a & cin)
    return {"sum": LogicValue(s), "cout": LogicValue(cout)}


# ---------------------------------------------------------------------------
# Sequential Components
# ---------------------------------------------------------------------------

@dataclass
class FlipFlopState:
    q: LogicValue = LogicValue.LOW
    prev_clk: LogicValue = LogicValue.LOW


class DFlipFlop:
    type_name = "DFF"
    is_sequential = True

    def __init__(self, setup_time_ns: float = 1.0, hold_time_ns: float = 0.5):
        self.state = FlipFlopState()
        self.setup_time_ns = setup_time_ns
        self.hold_time_ns = hold_time_ns
        self.input_pins = ["d", "clk", "reset"]
        self.output_pins = ["q", "q_bar"]
        self.propagation_delay_ns = 1.5

    def reset(self) -> None:
        self.state = FlipFlopState()

    def evaluate(
        self,
        inputs: dict[str, LogicValue],
        current_time: float,
        d_last_change: float = 0.0,
    ) -> tuple[dict[str, LogicValue], list[str]]:
        violations: list[str] = []
        clk = inputs.get("clk", LogicValue.LOW)
        rst = inputs.get("reset", LogicValue.LOW)

        if rst == LogicValue.HIGH:
            self.state.q = LogicValue.LOW
            self.state.prev_clk = clk
            return self._outputs(), violations

        rising_edge = self.state.prev_clk == LogicValue.LOW and clk == LogicValue.HIGH
        if rising_edge:
            if current_time - d_last_change < self.setup_time_ns:
                violations.append("setup")
            self.state.q = inputs.get("d", LogicValue.UNDEFINED)

        self.state.prev_clk = clk
        return self._outputs(), violations

    def check_hold(self, d_change_time: float, edge_time: float) -> bool:
        return (d_change_time - edge_time) < self.hold_time_ns

    def _outputs(self) -> dict[str, LogicValue]:
        q = self.state.q
        q_bar = LogicValue.LOW if q == LogicValue.HIGH else LogicValue.HIGH
        if q == LogicValue.UNDEFINED:
            q_bar = LogicValue.UNDEFINED
        return {"q": q, "q_bar": q_bar}


class JKFlipFlop:
    type_name = "JKFF"
    is_sequential = True

    def __init__(self, setup_time_ns: float = 1.0, hold_time_ns: float = 0.5):
        self.state = FlipFlopState()
        self.setup_time_ns = setup_time_ns
        self.hold_time_ns = hold_time_ns
        self.input_pins = ["j", "k", "clk", "reset"]
        self.output_pins = ["q", "q_bar"]
        self.propagation_delay_ns = 1.5

    def reset(self) -> None:
        self.state = FlipFlopState()

    def evaluate(
        self,
        inputs: dict[str, LogicValue],
        current_time: float,
        jk_last_change: float = 0.0,
    ) -> tuple[dict[str, LogicValue], list[str]]:
        violations: list[str] = []
        clk = inputs.get("clk", LogicValue.LOW)
        rst = inputs.get("reset", LogicValue.LOW)

        if rst == LogicValue.HIGH:
            self.state.q = LogicValue.LOW
            self.state.prev_clk = clk
            return self._outputs(), violations

        rising_edge = self.state.prev_clk == LogicValue.LOW and clk == LogicValue.HIGH
        if rising_edge:
            if current_time - jk_last_change < self.setup_time_ns:
                violations.append("setup")
            j = inputs.get("j", LogicValue.LOW)
            k = inputs.get("k", LogicValue.LOW)
            if j == LogicValue.HIGH and k == LogicValue.HIGH:
                self.state.q = LogicValue.LOW if self.state.q == LogicValue.HIGH else LogicValue.HIGH
            elif j == LogicValue.HIGH and k == LogicValue.LOW:
                self.state.q = LogicValue.HIGH
            elif j == LogicValue.LOW and k == LogicValue.HIGH:
                self.state.q = LogicValue.LOW

        self.state.prev_clk = clk
        return self._outputs(), violations

    def check_hold(self, input_change_time: float, edge_time: float) -> bool:
        return (input_change_time - edge_time) < self.hold_time_ns

    def _outputs(self) -> dict[str, LogicValue]:
        q = self.state.q
        q_bar = LogicValue.LOW if q == LogicValue.HIGH else LogicValue.HIGH
        if q == LogicValue.UNDEFINED:
            q_bar = LogicValue.UNDEFINED
        return {"q": q, "q_bar": q_bar}
