import { members } from "@/data";
import { config } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";

import { Member } from "@/types/member";
import { dutyService } from "@/services/duty-service";


type MemberRecord = {
  id: string;
  discord_id: string | null;
  discord_avatar: string | null;
  avatar: string | null;
  badge_number: string;
  full_name: string;
  rank: string;
  department: string;
  joined_at: string;
  status: string | null;
  is_super_admin: boolean;
};

const buildAvatarUrl = (
  record: MemberRecord
): string => {
  if (record?.discord_id && record?.discord_avatar) {
    const ext = String(record.discord_avatar).startsWith("a_") ? "gif" : "png";
    return `https://cdn.discordapp.com/avatars/${record.discord_id}/${record.discord_avatar}.${ext}?size=256`;
  }
  return record?.avatar ?? "";
};

export const memberService = {
  async getAll(): Promise<Member[]> {
    if (config.useMockData) {
      return members;
    }

    try {
      const supabase = createClient();
      const [{ data, error }, { data: activeCycle }] = await Promise.all([
        supabase.from("members").select("*"),
        supabase
          .from("promotion_cycles")
          .select("id, required_hours")
          .eq("is_active", true)
          .maybeSingle(),
      ]);

      if (error) {
        throw error;
      }

      const requiredHours = Number(activeCycle?.required_hours ?? 25);
      const statsByMember = new Map<
        string,
        { hours: number; dates: Set<string> }
      >();

      if (activeCycle?.id) {
        const pageSize = 1000;
        let from = 0;

        while (true) {
          const { data: cycleLogs, error: logsError } = await supabase
            .from("duty_logs")
            .select("member_id, duty_hours, normalized_duty_date")
            .eq("cycle_id", activeCycle.id)
            .order("id", { ascending: true })
            .range(from, from + pageSize - 1);

          if (logsError) {
            console.error("Failed to load cycle duty logs:", logsError);
            break;
          }

          const batch = cycleLogs ?? [];
          for (const log of batch) {
            const current = statsByMember.get(log.member_id) ?? {
              hours: 0,
              dates: new Set<string>(),
            };

            current.hours += Number(log.duty_hours ?? 0);
            if (log.normalized_duty_date) {
              current.dates.add(log.normalized_duty_date);
            }

            statsByMember.set(log.member_id, current);
          }

          if (batch.length < pageSize) break;
          from += pageSize;
        }
      }

      return (data ?? []).map((member: MemberRecord) => {
        const entry = statsByMember.get(member.id);
        const dutyHours = Number((entry?.hours ?? 0).toFixed(2));
        const dutyDays = entry?.dates.size ?? 0;
        const promotionProgress =
          requiredHours > 0
            ? Math.min(Math.round((dutyHours / requiredHours) * 100), 100)
            : 0;

        return {
          id: member.id,
          discordId: member.discord_id ?? "",
          badgeNumber: member.badge_number,
          fullName: member.full_name,
          rank: member.rank,
          department: member.department,
          isSuperAdmin: member.is_super_admin ?? false,
          avatar: buildAvatarUrl(member),
          joinedAt: member.joined_at,
          status: member.status ?? "Active",

          dutyHours,
          dutyDays,
          promotionProgress,
        };
      });
    } catch (err) {
      console.error("FULL ERROR:", err);
      return [];
    }
  },

  async getById(
    id: string
  ): Promise<Member | undefined> {
    if (config.useMockData) {
      return members.find(
        (member) => member.id === id
      );
    }

    const supabase = createClient();
    const { data, error } = await supabase
      .from("members")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !data) {
      console.error(error);
      return undefined;
      
    }

    const stats =
      await dutyService.getMemberDutyStats(
        data.id
      );

    return {
      id: data.id,
      discordId: data.discord_id ?? "",
      badgeNumber: data.badge_number,
      fullName: data.full_name,
      rank: data.rank,
      department: data.department,
      isSuperAdmin: data.is_super_admin ?? false,
      avatar: buildAvatarUrl(data),
      joinedAt: data.joined_at,
      status: data.status ?? "Active",

      dutyHours: stats.dutyHours,
      dutyDays: stats.dutyDays,
      promotionProgress: stats.progress,
    };
  },

  async getByBadgeNumber(
    badgeNumber: string
  ): Promise<Member | undefined> {
    if (config.useMockData) {
      return members.find(
        (member) =>
          member.badgeNumber === badgeNumber
      );
    }

    const supabase = createClient();
    const { data, error } = await supabase
      .from("members")
      .select("*")
      .eq("badge_number", badgeNumber)
      .single();

    if (error || !data) {
      console.error(error);
      return undefined;
    }

    const stats =
      await dutyService.getMemberDutyStats(
        data.id
      );

    return {
      id: data.id,
      discordId: data.discord_id ?? "",
      badgeNumber: data.badge_number,
      fullName: data.full_name,
      rank: data.rank,
      department: data.department,
      isSuperAdmin: data.is_super_admin ?? false,
      avatar: buildAvatarUrl(data),
      joinedAt: data.joined_at,
      status: data.status ?? "Active",

      dutyHours: stats.dutyHours,
      dutyDays: stats.dutyDays,
      promotionProgress: stats.progress,
    };
  },
    async getByDiscordId(
    discordId: string
  ): Promise<Member | undefined> {
    if (config.useMockData) {
      return members.find(
        (member) =>
          member.discordId === discordId
      );
    }

    const supabase = createClient();
    const { data, error } = await supabase
      .from("members")
      .select("*")
      .eq("discord_id", discordId)
      .single();

    if (error || !data) {
      console.error(error);
      return undefined;
    }

    const stats =
      await dutyService.getMemberDutyStats(
        data.id
      );

    return {
      id: data.id,
      discordId: data.discord_id ?? "",
      badgeNumber: data.badge_number,
      fullName: data.full_name,
      rank: data.rank,
      department: data.department,
      isSuperAdmin: data.is_super_admin ?? false,
      avatar: buildAvatarUrl(data),
      joinedAt: data.joined_at,
      status: data.status ?? "Active",

      dutyHours: stats.dutyHours,
      dutyDays: stats.dutyDays,
      promotionProgress: stats.progress,
    };
  },

  async create(member: {
    fullName: string;
    badgeNumber: string;
    discordId?: string | null;
    rank: string;
    department: string;
    status?: string;
  }) {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("members")
      .insert({
        full_name: member.fullName,
        badge_number: member.badgeNumber,
        discord_id: member.discordId ?? null,
        rank: member.rank,
        department: member.department,
        status: member.status ?? "Active",
        is_super_admin: false,
      })
      .select()
      .single();

    if (error) {
      console.error("CREATE MEMBER ERROR:", error);
      throw new Error(error.message);
    }

    return data;
  },

  async update(
    id: string,
    member: {
      fullName: string;
      badgeNumber: string;
      discordId?: string | null;
      rank: string;
      department: string;
      status?: string;
    }
  ) {
    const supabase = createClient();
    const { error } = await supabase
      .from("members")
      .update({
        full_name: member.fullName,
        badge_number: member.badgeNumber,
        discord_id: member.discordId ?? null,
        rank: member.rank,
        department: member.department,
        status: member.status ?? "Active",
      })
      .eq("id", id);

    if (error) {
      console.error("UPDATE MEMBER ERROR:", error);
      throw new Error(error.message);
    }
  },

  async delete(id: string) {
    const supabase = createClient();
    const { error } = await supabase
      .from("members")
      .delete()
      .eq("id", id);

    if (error) {
      console.error(error);
      throw error;
    }
  },
};