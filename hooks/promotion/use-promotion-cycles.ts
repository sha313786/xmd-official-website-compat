"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

import { promotionCycleService } from "@/services/promotion-cycle.service";

import {
  DutyLog,
  PromotionCycle,
  PromotionResult,
} from "@/types";

export function usePromotionCycles() {
  const [cycles, setCycles] = useState<PromotionCycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const data = await promotionCycleService.getCycles();
      setCycles(data);
    } catch (err) {
      console.error(err);
      setError("Failed to load promotion cycles.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void refresh();
    });

    return () => cancelAnimationFrame(id);
  }, [refresh]);

  async function createCycle(data: {
    name: string;
    start_date: string;
    end_date: string;
    required_hours?: number;
    required_days?: number;
  }) {
    await promotionCycleService.createCycle(data);
    await refresh();
  }

  async function updateCycle(
    id: string,
    data: {
      name: string;
      start_date: string;
      end_date: string;
      required_hours?: number;
      required_days?: number;
    }
  ) {
    await promotionCycleService.updateCycle(id, data);
    await refresh();
  }

  async function deleteCycle(id: string) {
    await promotionCycleService.deleteCycle(id);
    await refresh();
  }

  async function activateCycle(id: string) {
    await promotionCycleService.setActiveCycle(id);
    await refresh();
  }

  return {
    cycles,
    loading,
    error,
    refresh,
    createCycle,
    updateCycle,
    deleteCycle,
    activateCycle,
  };
}

export function useActivePromotionCycle() {
  const [cycle, setCycle] = useState<PromotionCycle | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadCycle() {
      try {
        const response = await fetch("/api/promotion/active-cycle", {
          cache: "no-store",
        });
        const result = await response.json();

        if (result.success) {
          setCycle(result.data);
        } else {
          setCycle(null);
        }
      } catch (error) {
        console.error(error);
        setCycle(null);
      } finally {
        setLoading(false);
      }
    }

    loadCycle();
  }, []);

  return {
    cycle,
    loading,
  };
}

export function useDutyLogs(cycleId?: string) {
  const [logs, setLogs] = useState<DutyLog[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!cycleId) {
      setLogs([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();
      const pageSize = 1000;
      const allLogs: DutyLog[] = [];
      let from = 0;

      while (true) {
        const { data, error } = await supabase
          .from("duty_logs")
          .select("*")
          .eq("cycle_id", cycleId)
          .order("normalized_duty_date", { ascending: true })
          .order("id", { ascending: true })
          .range(from, from + pageSize - 1);

        if (error) {
          console.error(error);
          setLogs([]);
          return;
        }

        const batch = (data ?? []) as DutyLog[];
        allLogs.push(...batch);

        if (batch.length < pageSize) break;
        from += pageSize;
      }

      setLogs(allLogs);
    } catch (error) {
      console.error(error);
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [cycleId]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void refresh();
    });

    return () => cancelAnimationFrame(id);
  }, [refresh]);

  return {
    logs,
    loading,
    refresh,
  };
}

export function usePromotionResults(cycleId?: string) {
  const [results, setResults] = useState<PromotionResult[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!cycleId) {
      setResults([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `/api/promotion/results/${cycleId}`,
        { cache: "no-store" }
      );

      const result = await response.json();

      if (result.success) {
        setResults(result.data);
      } else {
        setResults([]);
      }
    } catch (error) {
      console.error(error);
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, [cycleId]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void refresh();
    });

    if (!cycleId) {
      return () => cancelAnimationFrame(id);
    }

    const supabase = createClient();
    const channelName = `promotion-results-live-${cycleId}-${Math.random()
      .toString(36)
      .slice(2, 9)}`;
    const channel = supabase
      .channel(channelName)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "duty_logs",
          filter: `cycle_id=eq.${cycleId}`,
        },
        () => {
          void refresh();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "promotion_results",
          filter: `cycle_id=eq.${cycleId}`,
        },
        () => {
          void refresh();
        }
      )
      .subscribe();

    return () => {
      cancelAnimationFrame(id);
      void supabase.removeChannel(channel);
    };
  }, [cycleId, refresh]);

  return {
    results,
    loading,
    refresh,
  };
}