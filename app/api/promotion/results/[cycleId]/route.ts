import { NextRequest, NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { promotionService } from "@/services/promotion.service";
import { getMemberLeaveSummary, type MemberLeaveEntry } from "@/data/member-leaves";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ cycleId: string }> }
) {
  try {
    const { cycleId } = await params;

    const supabase = getSupabaseAdmin();

    // Calculate live results from duty_logs so leaderboard stays in sync
    // with member dashboard & management dashboard hours without manual refresh.
    let results: Array<Record<string, unknown> & { member_id: string }> = [];

    try {
      const liveResults = await promotionService.calculateCycleResults(cycleId);
      results = liveResults.map((result) => ({
        ...result,
        id: `${cycleId}-${result.member_id}`,
      }));
    } catch (calcError) {
      console.warn(
        "Live promotion calculation failed, falling back to stored results:",
        calcError
      );

      const { data: storedResults, error } = await supabase
        .from("promotion_results")
        .select("*")
        .eq("cycle_id", cycleId)
        .order("position", { ascending: true });

      if (error) {
        throw error;
      }

      results = storedResults ?? [];
    }

    if (!results || results.length === 0) {
      return NextResponse.json({
        success: true,
        data: [],
      });
    }

    const memberIds = results.map((result) => result.member_id);

    const [{ data: members, error: memberError }, { data: leaveSettings }] =
      await Promise.all([
        supabase
          .from("members")
          .select("id, full_name, discord_id")
          .in("id", memberIds),
        supabase
          .from("settings")
          .select("data")
          .eq("category", "member_leaves")
          .maybeSingle(),
      ]);

    if (memberError) {
      throw memberError;
    }

    const syncedLeaves = (
      (leaveSettings?.data as { entries?: Array<MemberLeaveEntry & { discordId?: string }> } | null)
        ?.entries ?? []
    );

    const memberMap = new Map(
      (members ?? []).map((member) => [
        member.id,
        { fullName: member.full_name, discordId: member.discord_id },
      ])
    );

    const data = results.map((result) => {
      const memberInfo = memberMap.get(result.member_id);
      const fullName = memberInfo?.fullName ?? "Unknown Member";
      const discordId = memberInfo?.discordId ?? null;

      // Static leaves from data/member-leaves.ts
      const staticLeave = getMemberLeaveSummary(fullName);

      // Live leaves auto-synced from Discord leave channel (1525461406890197042)
      const normalizedFullName = fullName.trim().toUpperCase().replace(/\s+/g, " ");
      const matchingSynced = syncedLeaves.filter((entry) => {
        if (discordId && entry.discordId && entry.discordId === discordId) {
          return true;
        }
        return (
          (entry.memberName ?? "").trim().toUpperCase().replace(/\s+/g, " ") ===
          normalizedFullName
        );
      });

      const mergedMap = new Map<string, { startDate: string; endDate: string; days: number; reason: string }>();
      for (const entry of staticLeave.entries) {
        const key = `${entry.startDate}|${entry.endDate}`;
        mergedMap.set(key, {
          startDate: entry.startDate,
          endDate: entry.endDate,
          days: entry.days,
          reason: entry.reason,
        });
      }
      for (const entry of matchingSynced) {
        const key = `${entry.startDate}|${entry.endDate}`;
        if (!mergedMap.has(key)) {
          mergedMap.set(key, {
            startDate: entry.startDate,
            endDate: entry.endDate,
            days: Number(entry.days ?? 0),
            reason: entry.reason,
          });
        }
      }

      const leaveDetails = [...mergedMap.values()];
      const leaveDays = leaveDetails.reduce((sum, l) => sum + Number(l.days ?? 0), 0);

      return {
        ...result,
        full_name: fullName,
        leave_days: leaveDays,
        leave_details: leaveDetails,
      };
    });

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    console.error(error);

    return NextResponse.json(
      {
        success: false,
        error: "Failed to load promotion results.",
      },
      {
        status: 500,
      }
    );
  }
}