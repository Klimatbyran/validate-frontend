import { useState, useEffect, useRef } from "react";
import type { MunicipalityMeasures } from "../lib/measures-types";
import { fetchPipelineMeasures } from "../lib/pipeline-measures";

/** Loads every scored plan's full measures (one GET /plans/:id per plan).
 * Starts only once `enabled` is true -- the Explore tab doesn't use this
 * data, and loading it alongside Explore's own batches doubled the API's
 * load -- and then loads once; switching tabs doesn't refetch. */
export function useMeasures(enabled = true) {
  const [data, setData] = useState<MunicipalityMeasures[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!enabled || started.current) return;
    started.current = true;
    fetchPipelineMeasures()
      .then((pipelineResults) => {
        if (mounted.current) setData(pipelineResults);
      })
      .catch((err: unknown) => {
        if (mounted.current)
          setError(err instanceof Error ? err.message : "Unknown error");
      })
      .finally(() => {
        if (mounted.current) setIsLoading(false);
      });
  }, [enabled]);

  return { data, isLoading, error };
}
