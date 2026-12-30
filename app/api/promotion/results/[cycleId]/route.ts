import { NextRequest, NextResponse } from "next/server";

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { promotionService } from "@/services/promotion.service";
import { getMemberLeaveSummary } from "@/data/member-leaves";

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

    const { data: members, error: memberError } = await supabase
      .from("members")
      .select("id, full_name")
      .in("id", memberIds);

    if (memberError) {
      throw memberError;
    }

    const memberMap = new Map(
      (members ?? []).map((member) => [
        member.id,
        member.full_name,
      ])
    );

    const data = results.map((result) => {
      const fullName =
        memberMap.get(result.member_id) ?? "Unknown Member";
      const leave = getMemberLeaveSummary(fullName);

      return {
        ...result,
        full_name: fullName,
        leave_days: leave.totalDays,
        leave_details: leave.entries.map((entry) => ({
          startDate: entry.startDate,
          endDate: entry.endDate,
          days: entry.days,
          reason: entry.reason,
        })),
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