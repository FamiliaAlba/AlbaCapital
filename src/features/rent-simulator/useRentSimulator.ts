import { useCallback, useMemo, useState } from "react";
import { createDefaultInput } from "./defaults";
import { simulate, type SimulationOutcome, type SimulatorInput } from "./engine";

/** Estado del simulador: los datos, el resultado recalculado al instante y el restablecimiento. */
export function useRentSimulator(initial?: SimulatorInput) {
  const [input, setInput] = useState<SimulatorInput>(() => initial ?? createDefaultInput());
  const outcome: SimulationOutcome = useMemo(() => simulate(input), [input]);
  const reset = useCallback(() => setInput(createDefaultInput()), []);
  return { input, setInput, outcome, reset };
}
