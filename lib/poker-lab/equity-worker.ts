/// <reference lib="webworker" />

import { calculateMathAnalysis } from "./math-analysis";

self.onmessage = async (event: MessageEvent<{ id: number; request: Parameters<typeof calculateMathAnalysis>[0] }>) => {
  try {
    const { id, request } = event.data;
    self.postMessage({ id, progress: 10 });
    const result = calculateMathAnalysis(request);
    self.postMessage({ id, progress: 100 });
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id: event.data.id, error: error instanceof Error ? error.message : "Equity calculation failed." });
  }
};

export {};
