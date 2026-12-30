"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

import { memberDashboardService } from "@/services/members/member-dashboard.service";

import { MemberDashboardData } from "@/types/member-dashboard";

export function useMemberDashboard(
  memberId: string
) {
  const [dashboard, setDashboard] =
    useState<MemberDashboardData | null>(
      null
    );

  const [loading, setLoading] =
    useState(true);

  const [error, setError] = useState<
    string | null
  >(null);

  const loadDashboard =
    useCallback(async () => {
      if (!memberId) {
        setDashboard(null);
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        const data =
          await memberDashboardService.getDashboard(
            memberId
          );

        if (!data) {
          setError(
            "Unable to load member dashboard."
          );
          setDashboard(null);
          return;
        }

        setDashboard(data);
      } catch (err) {
        console.error(
          "MEMBER DASHBOARD HOOK ERROR:",
          err
        );

        setError(
          "Failed to load dashboard."
        );

        setDashboard(null);
      } finally {
        setLoading(false);
      }
    }, [memberId]);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      void loadDashboard();
    });

    if (!memberId) {
      return () => cancelAnimationFrame(id);
    }

    const supabase = createClient();
    const channel = supabase
      .channel(`member-dashboard-duty-${memberId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "duty_logs",
          filter: `member_id=eq.${memberId}`,
        },
        () => {
          void loadDashboard();
        }
      )
      .subscribe();

    return () => {
      cancelAnimationFrame(id);
      void supabase.removeChannel(channel);
    };
  }, [memberId, loadDashboard]);

  return {
    dashboard,

    profile:
      dashboard?.profile ?? null,

    statistics:
      dashboard?.statistics ?? null,

    activities:
      dashboard?.activities ?? [],

    loading,

    error,

    refresh: loadDashboard,
  };
}