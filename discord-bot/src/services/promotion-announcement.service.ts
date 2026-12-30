import { Client, EmbedBuilder, TextChannel } from "discord.js";
import { supabase } from "../config/supabase";
import { XMDHierarchyConfig } from "../config/xmd-hierarchy";
import { logger } from "../utils/logger";

export const PROMOTION_ANNOUNCEMENT_CHANNEL_ID = "1564381545089736774";

const RANKS: string[] = XMDHierarchyConfig.roles
  .map((r) => r.name)
  .reverse(); // Lowest (Community Care) -> Highest (Chairman)

const MANAGEMENT_RANKS = new Set([
  "Assistant Chief",
  "Chief",
  "Director",
  "Chairman",
]);

const MAX_DOUBLE_PROMOTION_INDEX = RANKS.indexOf("Senior Consultant");

function getISTDateString(offsetDays = 0): string {
  const now = new Date();
  now.setUTCDate(now.getUTCDate() + offsetDays);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function getNextRank(currentRank: string, steps: number): string {
  const idx = RANKS.indexOf(currentRank);
  if (idx === -1) return currentRank;
  return RANKS[Math.min(idx + steps, RANKS.length - 1)];
}

export class PromotionAnnouncementService {
  static async loadAnnouncedCycleIds(): Promise<string[]> {
    const { data, error } = await supabase
      .from("settings")
      .select("data")
      .eq("category", "promotion_announcements")
      .maybeSingle();

    if (error) {
      logger.error(`[PromoAnnounce] Failed to read settings: ${error.message}`);
      return [];
    }

    const ids = (data?.data as { announcedCycleIds?: string[] } | null)
      ?.announcedCycleIds;
    return Array.isArray(ids) ? ids : [];
  }

  static async saveAnnouncedCycleIds(ids: string[]): Promise<void> {
    const { error } = await supabase
      .from("settings")
      .upsert(
        {
          category: "promotion_announcements",
          data: { announcedCycleIds: [...new Set(ids)] },
        },
        { onConflict: "category" }
      );

    if (error) {
      logger.error(`[PromoAnnounce] Failed to save settings: ${error.message}`);
      throw error;
    }
  }

  static async fetchAllCycleLogs(cycleId: string) {
    const pageSize = 1000;
    const allLogs: Array<{
      member_id: string;
      duty_hours: number | null;
      duty_end: string | null;
      normalized_duty_date: string | null;
    }> = [];
    let from = 0;

    while (true) {
      const { data, error } = await supabase
        .from("duty_logs")
        .select("member_id, duty_hours, duty_end, normalized_duty_date")
        .eq("cycle_id", cycleId)
        .order("id", { ascending: true })
        .range(from, from + pageSize - 1);

      if (error) throw error;
      const batch = data ?? [];
      allLogs.push(...batch);
      if (batch.length < pageSize) break;
      from += pageSize;
    }

    return allLogs;
  }

  static async checkAndAnnounce(client: Client): Promise<void> {
    const todayIST = getISTDateString(0);
    const minEndDate = getISTDateString(-7); // Only announce cycles finished within last 7 days

    const { data: cycles, error } = await supabase
      .from("promotion_cycles")
      .select("id, name, start_date, end_date, required_hours, required_days")
      .lt("end_date", todayIST)
      .gte("end_date", minEndDate)
      .order("end_date", { ascending: true });

    if (error) {
      logger.error(`[PromoAnnounce] Failed to load cycles: ${error.message}`);
      return;
    }

    if (!cycles || cycles.length === 0) {
      logger.info("[PromoAnnounce] No newly completed promotion cycles to announce.");
      return;
    }

    const announced = await this.loadAnnouncedCycleIds();
    const announcedSet = new Set(announced);

    const channel = await client.channels.fetch(PROMOTION_ANNOUNCEMENT_CHANNEL_ID);
    if (!channel || !channel.isTextBased()) {
      logger.warn(
        `[PromoAnnounce] Channel ${PROMOTION_ANNOUNCEMENT_CHANNEL_ID} not found or not text-based.`
      );
      return;
    }

    for (const cycle of cycles) {
      if (announcedSet.has(cycle.id)) {
        continue;
      }

      logger.info(`[PromoAnnounce] Announcing completed cycle: ${cycle.name}`);

      const [logs, membersRes] = await Promise.all([
        this.fetchAllCycleLogs(cycle.id),
        supabase.from("members").select("id, full_name, discord_id, rank"),
      ]);

      if (membersRes.error) throw membersRes.error;
      const membersMap = new Map(
        (membersRes.data ?? []).map((m) => [m.id, m])
      );

      const grouped = new Map<string, { hours: number; days: Set<string> }>();
      for (const log of logs) {
        if (!log.duty_end) continue;
        const entry = grouped.get(log.member_id) ?? {
          hours: 0,
          days: new Set<string>(),
        };
        entry.hours += Number(log.duty_hours ?? 0);
        if (log.normalized_duty_date) {
          entry.days.add(log.normalized_duty_date);
        }
        grouped.set(log.member_id, entry);
      }

      const requiredHours = Number(cycle.required_hours ?? 25);
      const requiredDays = Number(cycle.required_days ?? 0);

      const leaderboard = [...grouped.entries()]
        .map(([memberId, stats]) => {
          const member = membersMap.get(memberId);
          return {
            memberId,
            fullName: member?.full_name ?? "Unknown Member",
            discordId: member?.discord_id ?? null,
            rank: member?.rank ?? "Community Care",
            hours: Number(stats.hours.toFixed(2)),
            days: stats.days.size,
          };
        })
        .sort((a, b) => (b.hours !== a.hours ? b.hours - a.hours : b.days - a.days));

      const doublePromotions: string[] = [];
      const singlePromotions: string[] = [];

      leaderboard.forEach((entry, index) => {
        if (MANAGEMENT_RANKS.has(entry.rank)) return;
        const hoursOk = entry.hours >= requiredHours;
        const daysOk = requiredDays > 0 ? entry.days >= requiredDays : true;
        if (!hoursOk || !daysOk) return;

        const position = index + 1;
        const isDouble =
          position <= 3 &&
          RANKS.indexOf(entry.rank) <= MAX_DOUBLE_PROMOTION_INDEX;
        const nextRank = getNextRank(entry.rank, isDouble ? 2 : 1);
        const display = entry.discordId ? `<@${entry.discordId}>` : entry.fullName;
        const line = `**#${position}** ${display} — ${entry.rank} → **${nextRank}** (${entry.hours.toFixed(2)} hrs, ${entry.days} days)`;

        if (isDouble) {
          doublePromotions.push(line);
        } else {
          singlePromotions.push(line);
        }
      });

      const truncateField = (lines: string[], emptyText: string): string => {
        if (lines.length === 0) return emptyText;
        const joined = lines.join("\n");
        return joined.length > 1024 ? `${joined.slice(0, 1000)}\n...` : joined;
      };

      const embed = new EmbedBuilder()
        .setTitle(`🎉 Promotion Cycle Completed — ${cycle.name}`)
        .setColor(0x22c55e)
        .setDescription(
          `Period: **${cycle.start_date}** to **${cycle.end_date}**\n` +
            `Requirements: **${requiredHours} hrs** | **${requiredDays} duty days**`
        )
        .addFields(
          {
            name: `🏆 Double Promotions (${doublePromotions.length})`,
            value: truncateField(doublePromotions, "*None*"),
            inline: false,
          },
          {
            name: `✅ Single Promotions (${singlePromotions.length})`,
            value: truncateField(singlePromotions, "*None*"),
            inline: false,
          }
        )
        .setFooter({ text: "XMD Auto Promotion Announcement" })
        .setTimestamp();

      await (channel as TextChannel).send({ embeds: [embed] });

      announced.push(cycle.id);
      announcedSet.add(cycle.id);
      await this.saveAnnouncedCycleIds(announced);

      logger.success(
        `[PromoAnnounce] Announced cycle ${cycle.name} (${doublePromotions.length} double, ${singlePromotions.length} single).`
      );
    }
  }
}

export default PromotionAnnouncementService;
