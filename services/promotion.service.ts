import { getSupabaseAdmin } from "@/lib/supabase/admin";

import {
  DutyLog,
  Member,
  PromotionCycle,
  PromotionResult,
} from "@/types";
import { PromotionEngine } from "./promotion-engine.service";

export const promotionService = {
  async getCycles(): Promise<PromotionCycle[]> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("promotion_cycles")
      .select("*")
      .order("start_date", { ascending: false });

    if (error) throw error;
    return data ?? [];
  },

  async getCycle(id: string): Promise<PromotionCycle | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("promotion_cycles")
      .select("*")
      .eq("id", id)
      .single();

    if (error) return null;
    return data;
  },

  async getActiveCycle(): Promise<PromotionCycle | null> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("promotion_cycles")
      .select("*")
      .eq("is_active", true)
      .single();

    console.log("=== ACTIVE CYCLE DEBUG ===");
    console.log("DATA:", data);
    console.log("ERROR:", error);
    console.log("==========================");

    if (error) return null;
    return data;
  },

  async getDutyLogs(cycleId: string): Promise<DutyLog[]> {
    const supabase = getSupabaseAdmin();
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

      if (error) throw error;

      const batch = (data ?? []) as DutyLog[];
      allLogs.push(...batch);

      if (batch.length < pageSize) break;
      from += pageSize;
    }

    return allLogs;
  },

  async getPromotionResults(cycleId: string): Promise<PromotionResult[]> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("promotion_results")
      .select("*")
      .eq("cycle_id", cycleId)
      .order("position", { ascending: true });

    if (error) throw error;
    return data ?? [];
  },

  async getMemberResult(
    cycleId: string,
    memberId: string
  ): Promise<PromotionResult | null> {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("promotion_results")
      .select("*")
      .eq("cycle_id", cycleId)
      .eq("member_id", memberId)
      .single();

    if (error) return null;
    return data;
  },

  async savePromotionResult(
    result: Omit<PromotionResult, "id" | "created_at" | "updated_at">
  ) {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("promotion_results")
      .upsert(result, { onConflict: "cycle_id,member_id" })
      .select()
      .single();

    if (error) throw error;
    return data;
  },

  async deleteCycleResults(cycleId: string) {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("promotion_results")
      .delete()
      .eq("cycle_id", cycleId);

    if (error) throw error;
  },

  async calculateCycleResults(cycleId: string) {
    const supabase = getSupabaseAdmin();
    const [logs, cycleRes] = await Promise.all([
      this.getDutyLogs(cycleId),
      supabase
        .from("promotion_cycles")
        .select("required_hours, required_days")
        .eq("id", cycleId)
        .single(),
    ]);

    const requiredHours = Number(cycleRes.data?.required_hours ?? 25);
    const requiredDays = Number(cycleRes.data?.required_days ?? 0);

    const { data: members, error } = await supabase
      .from("members")
      .select("id, rank");

    if (error) throw error;

    const memberRanks: Record<string, string> = {};

    (members as Pick<Member, "id" | "rank">[]).forEach((member) => {
      memberRanks[member.id] = member.rank;
    });

    return PromotionEngine.processCycle(
      cycleId,
      logs,
      memberRanks,
      requiredHours,
      requiredDays
    );
  },

  async saveCycleResults(cycleId: string) {
    const results = await this.calculateCycleResults(cycleId);

    await this.deleteCycleResults(cycleId);

    for (const result of results) {
      await this.savePromotionResult(result);
    }

    return results;
  },

  async calculateActiveCycle() {
    const cycle = await this.getActiveCycle();

    if (!cycle) {
      throw new Error("No active promotion cycle found.");
    }

    return this.saveCycleResults(cycle.id);
  },

  async refreshActiveCycle() {
    return this.calculateActiveCycle();
  },

  async getPromotionSummary(cycleId: string) {
    const results = await this.getPromotionResults(cycleId);
    return PromotionEngine.getSummary(results);
  },

  async getLeaderboard(cycleId: string) {
    const results = await this.getPromotionResults(cycleId);
    return PromotionEngine.sortResults(results);
  },
};