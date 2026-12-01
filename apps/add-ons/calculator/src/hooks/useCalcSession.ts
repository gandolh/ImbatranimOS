import { useCallback, useState } from "react";
import { formatResult } from "../engine/evaluate";

export type TapeEntry = {
  id: number;
  expression: string;
  result: string;
  value: number;
};

export const MAX_TAPE_ENTRIES = 30;

export function useCalcSession() {
  const [memory, setMemory] = useState<number | null>(null);
  const [tape, setTape] = useState<TapeEntry[]>([]);

  const remember = useCallback((expression: string, value: number) => {
    if (!Number.isFinite(value)) return;
    setTape((prev) => {
      const entry: TapeEntry = {
        id: (prev[0]?.id ?? 0) + 1,
        expression,
        result: formatResult(value),
        value,
      };
      return [entry, ...prev].slice(0, MAX_TAPE_ENTRIES);
    });
  }, []);

  const clearTape = useCallback(() => setTape([]), []);

  const addToMemory = useCallback((value: number) => {
    setMemory((prev) => (prev ?? 0) + value);
  }, []);

  const subtractFromMemory = useCallback((value: number) => {
    setMemory((prev) => (prev ?? 0) - value);
  }, []);

  const storeMemory = useCallback((value: number) => setMemory(value), []);
  const clearMemory = useCallback(() => setMemory(null), []);

  return {
    memory,
    tape,
    remember,
    clearTape,
    addToMemory,
    subtractFromMemory,
    storeMemory,
    clearMemory,
  };
}

export type CalcSession = ReturnType<typeof useCalcSession>;
