import {
  memberService,
  notificationService,
} from "@/services";

import { dutyService } from "@/services/duty-service";
import { PromotionEngine } from "@/services/promotion-engine.service";
import { PromotionResult } from "@/types";

import {
  MemberActivity,
  MemberDashboardData,
  MemberPromotionType,
} from "@/types/member-dashboard";

function formatDuration(start: string): string {
  const diff = Date.now() - new Date(start).getTime();

  const totalSeconds = Math.max(
    Math.floor(diff / 1000),
    0
  );

  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor(
    (totalSeconds % 3600) / 60
  );
  const seconds = totalSeconds % 60;

  return [
    hours.toString().padStart(2, "0"),
    minutes.toString().padStart(2, "0"),
    seconds.toString().padStart(2, "0"),
  ].join(":");
}

export const memberDashboardService = {
  async getDashboard(
    memberId: string
  ): Promise<MemberDashboardData | null> {
    try {
      const member =
        await memberService.getById(memberId);

      if (!member) {
        return null;
      }

      const dutyStats =
        await dutyService.getMemberDutyStats(
          memberId
        );

      let promotionResult: PromotionResult | null = null;

      try {
        if (dutyStats.cycleId) {
          const response = await fetch(
            `/api/promotion/results/${dutyStats.cycleId}`,
            { cache: "no-store" }
          );

          if (response.ok) {
            const payload = (await response.json()) as {
              success?: boolean;
              data?: PromotionResult[];
            };

            if (payload.success && Array.isArray(payload.data)) {
              promotionResult =
                payload.data.find(
                  (result) => result.member_id === memberId
                ) ?? null;
            }
          }
        }
      } catch (error) {
        console.warn(
          "Unable to load promotion result.",
          error
        );
      }

      const notifications =
        await notificationService.getNotifications(
          memberId
        );

      const activities: MemberActivity[] =
        notifications
          .slice(0, 5)
          .map((notification) => ({
            id: notification.id,

            type: "NOTIFICATION",

            title: notification.title,

            description:
              notification.message,

            createdAt:
              notification.createdAt,
          }));

      return {
        profile: {
          id: member.id,
          memberId: member.badgeNumber,
          discordId: member.discordId,
          name: member.fullName,
          callsign: member.badgeNumber,
          rank: member.rank,
          department: member.department,
          avatar: member.avatar,
          joinedAt: member.joinedAt,
          status: member.status,
        },

        statistics: {
          totalDutyHours:
            dutyStats.dutyHours,

          totalDutyDays:
            dutyStats.dutyDays,

          attendancePercentage: 100,

          promotionProgress:
            dutyStats.progress,

          remainingHours:
            dutyStats.remainingHours,

          remainingDays:
            dutyStats.remainingDays,

          lastDuty:
            dutyStats.lastDuty,

          isOnDuty:
            dutyStats.isOnDuty,

          currentDutyDuration:
            dutyStats.dutyStart
              ? formatDuration(
                  dutyStats.dutyStart
                )
              : "--",

          cycleName:
            dutyStats.cycleName,

          eligible:
            dutyStats.eligible,

          currentRank:
            promotionResult?.current_rank ??
            member.rank,

          nextRank:
            promotionResult?.new_rank && promotionResult.new_rank !== member.rank
              ? promotionResult.new_rank
              : PromotionEngine.isManagement(member.rank)
              ? member.rank
              : PromotionEngine.nextRank(
                  member.rank,
                  promotionResult?.promotion_type === "DOUBLE" ||
                  (promotionResult?.position && promotionResult.position <= 3 && PromotionEngine.canReceiveDoublePromotion(member.rank))
                    ? "DOUBLE"
                    : "SINGLE"
                ),

          promotionType:
            (promotionResult?.promotion_type && promotionResult.promotion_type !== "NONE"
              ? (promotionResult.promotion_type as MemberPromotionType)
              : null) ??
            (PromotionEngine.isManagement(member.rank)
              ? "MANAGEMENT_REWARD"
              : (promotionResult?.position && promotionResult.position <= 3 && PromotionEngine.canReceiveDoublePromotion(member.rank))
              ? "DOUBLE"
              : "SINGLE"),

          leaderboardPosition:
            promotionResult?.position ??
            null,
        },

        activities,
      };
    } catch (error) {
      console.error(
        "MEMBER DASHBOARD ERROR:",
        error
      );

      return null;
    }
  },
};