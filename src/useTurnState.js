import { useReducer } from "react";

// A stale playback callback must never clear a newer listening state.
export function phaseReducer(current, { phase, active }) {
  if (active) return phase;
  return current === phase ? "idle" : current;
}
export function useTurnState() {
  const [phase, dispatch] = useReducer(phaseReducer, "idle");
  const transition = (phase) => (active) => dispatch({ phase, active });
  return {
    talk: phase === "speaking",
    listening: phase === "listening",
    thinking: phase === "thinking",
    speak: transition("speaking"),
    listen: transition("listening"),
    think: transition("thinking"),
  };
}
