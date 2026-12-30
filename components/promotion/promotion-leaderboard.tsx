"use client";

import { Trophy } from "lucide-react";

import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {
  Badge,
} from "@/components/ui/badge";

import {
  useActivePromotionCycle,
  usePromotionResults,
} from "@/hooks/promotion/use-promotion-cycles";

export function PromotionLeaderboard() {
  const { cycle } = useActivePromotionCycle();

  const { results, loading } = usePromotionResults(
    cycle?.id
  );

  function getBadge(type: string, eligible: boolean) {
    switch (type) {
      case "DOUBLE":
        return (
          <div className="flex items-center gap-2">
            <Badge className="bg-yellow-500 hover:bg-yellow-500 text-black font-semibold">
              🏆 DOUBLE PROMOTION
            </Badge>
            {!eligible && (
              <Badge variant="outline" className="border-amber-500/40 text-amber-400 text-xs">
                PENDING
              </Badge>
            )}
          </div>
        );

      case "SINGLE":
        return (
          <div className="flex items-center gap-2">
            <Badge className="bg-green-600 hover:bg-green-600 font-semibold">
              SINGLE PROMOTION
            </Badge>
            {!eligible && (
              <Badge variant="outline" className="border-amber-500/40 text-amber-400 text-xs">
                PENDING
              </Badge>
            )}
          </div>
        );

      case "MANAGEMENT_REWARD":
        return (
          <Badge className="bg-blue-600 hover:bg-blue-600 font-semibold">
            MANAGEMENT ROLE
          </Badge>
        );

      default:
        return (
          <Badge variant="secondary">
            {eligible ? "ELIGIBLE" : "PENDING"}
          </Badge>
        );
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-yellow-500" />
          Promotion Leaderboard
        </CardTitle>
      </CardHeader>

      <CardContent>
        {loading ? (
          <p>Loading...</p>
        ) : results.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No promotion results available.
          </p>
        ) : (
          <div className="space-y-3">
            {results.map((result) => (
              <div
                key={result.id}
                className="flex items-center justify-between rounded-lg border p-4"
              >
                <div>
                  <p className="font-semibold text-lg">
                    #{result.position}
                  </p>

                  <p className="font-medium">
                    {result.full_name ?? "Unknown Member"}
                  </p>

                  <p className="text-sm text-muted-foreground">
                    {result.current_rank}
                    {result.new_rank &&
                    result.new_rank !== result.current_rank
                      ? ` → ${result.new_rank}`
                      : ""}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {getBadge(result.promotion_type, result.eligible)}
                    {(result.leave_days ?? 0) > 0 && (
                      <Badge
                        variant="outline"
                        className="border-sky-500/40 text-sky-400 text-xs"
                        title={(result.leave_details ?? [])
                          .map(
                            (l) =>
                              `${l.startDate} – ${l.endDate} (${l.days}d): ${l.reason}`
                          )
                          .join(" | ")}
                      >
                        LEAVE: {result.leave_days} {result.leave_days === 1 ? "Day" : "Days"}
                      </Badge>
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <p className="font-semibold">
                    {result.total_hours.toFixed(2)} hrs
                  </p>

                  <p className="text-sm text-muted-foreground">
                    {result.duty_days} Duty Days
                  </p>

                  {(result.leave_days ?? 0) > 0 && (
                    <p className="text-xs text-sky-400">
                      {result.leave_days} Leave {result.leave_days === 1 ? "Day" : "Days"}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}