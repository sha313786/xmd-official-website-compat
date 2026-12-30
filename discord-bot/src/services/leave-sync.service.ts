import type { Client, Message, TextChannel } from "discord.js";
import { supabase } from "../config/supabase";
import { logger } from "../utils/logger";

export const LEAVE_CHANNEL_ID = "1525461406890197042";

export interface SyncedLeaveEntry {
  messageId: string;
  discordId: string;
  memberName: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  createdAt: string;
}

function extractField(content: string, labels: string[]): string | null {
  for (const label of labels) {
    const regex = new RegExp(`^\\s*${label}\\s*:?-?\\s*(.+)$`, "im");
    const match = content.match(regex);
    if (match?.[1]?.trim()) {
      return match[1].trim();
    }
  }
  return null;
}

function parseDays(durationRaw: string | null, startDate: string, endDate: string): number {
  if (durationRaw) {
    const dayMatch = durationRaw.match(/(\d+)\s*day/i);
    if (dayMatch) return Number(dayMatch[1]);

    const monthMatch = durationRaw.match(/(\d+)\s*month/i);
    if (monthMatch) return Number(monthMatch[1]) * 30;

    const weekMatch = durationRaw.match(/(\d+)\s*week/i);
    if (weekMatch) return Number(weekMatch[1]) * 7;

    const numMatch = durationRaw.match(/(\d+)/);
    if (numMatch) return Number(numMatch[1]);
  }

  // Fallback: compute diff from DD/MM/YYYY or DD/MM/YY
  const parseDate = (raw: string): Date | null => {
    const parts = raw.split(/[\/\-]/).map((p) => Number(p.trim()));
    if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
    const [d, m, y] = parts;
    const year = y < 100 ? 2000 + y : y;
    const date = new Date(year, m - 1, d);
    return Number.isNaN(date.getTime()) ? null : date;
  };

  const start = parseDate(startDate);
  const end = parseDate(endDate);
  if (start && end && end >= start) {
    return Math.max(Math.round((end.getTime() - start.getTime()) / 86400000), 1);
  }

  return 0;
}

export function parseLeaveMessage(message: Message): SyncedLeaveEntry | null {
  const content = message.content ?? "";
  if (!content.trim()) return null;

  const memberName = extractField(content, ["Name"]);
  const startDate = extractField(content, [
    "Leave\\s*start\\s*date",
    "Leave\\s*start",
    "Start\\s*date",
  ]);
  const endDate = extractField(content, ["Return\\s*Date", "End\\s*Date"]);
  const durationRaw = extractField(content, ["Duration"]);
  const reason = extractField(content, ["Reason"]) ?? "Leave request";

  if (!memberName || !startDate || !endDate) {
    return null;
  }

  const days = parseDays(durationRaw, startDate, endDate);
  if (days <= 0) {
    return null;
  }

  return {
    messageId: message.id,
    discordId: message.author.id,
    memberName: memberName.replace(/\s+/g, " ").trim().toUpperCase(),
    startDate,
    endDate,
    days,
    reason,
    createdAt: message.createdAt.toISOString(),
  };
}

export class LeaveSyncService {
  static async loadExisting(): Promise<SyncedLeaveEntry[]> {
    const { data, error } = await supabase
      .from("settings")
      .select("data")
      .eq("category", "member_leaves")
      .maybeSingle();

    if (error) {
      logger.error(`[LeaveSync] Failed to read settings: ${error.message}`);
      return [];
    }

    const entries = (data?.data as { entries?: SyncedLeaveEntry[] } | null)?.entries;
    return Array.isArray(entries) ? entries : [];
  }

  static async saveEntries(entries: SyncedLeaveEntry[]): Promise<void> {
    const { error } = await supabase
      .from("settings")
      .upsert(
        {
          category: "member_leaves",
          data: { entries },
        },
        { onConflict: "category" }
      );

    if (error) {
      logger.error(`[LeaveSync] Failed to save leaves: ${error.message}`);
      throw error;
    }
  }

  static async syncMessage(message: Message): Promise<boolean> {
    if (message.channel.id !== LEAVE_CHANNEL_ID) return false;
    if (message.author.bot) return false;

    const parsed = parseLeaveMessage(message);
    if (!parsed) return false;

    const existing = await this.loadExisting();
    const index = existing.findIndex((e) => e.messageId === parsed.messageId);

    if (index >= 0) {
      existing[index] = parsed;
    } else {
      existing.push(parsed);
    }

    await this.saveEntries(existing);
    logger.info(
      `[LeaveSync] Synced leave for ${parsed.memberName} (${parsed.days} days: ${parsed.startDate} → ${parsed.endDate})`
    );
    return true;
  }

  static async syncChannel(client: Client): Promise<void> {
    try {
      const channel = await client.channels.fetch(LEAVE_CHANNEL_ID);
      if (!channel || !channel.isTextBased()) {
        logger.warn(`[LeaveSync] Channel ${LEAVE_CHANNEL_ID} not found or not text-based.`);
        return;
      }

      const messages = await (channel as TextChannel).messages.fetch({ limit: 100 });
      const existing = await this.loadExisting();
      const byId = new Map<string, SyncedLeaveEntry>(
        existing.map((e) => [e.messageId, e])
      );

      let added = 0;
      for (const message of messages.values()) {
        if (message.author.bot) continue;
        const parsed = parseLeaveMessage(message);
        if (!parsed) continue;
        if (!byId.has(parsed.messageId)) {
          added++;
        }
        byId.set(parsed.messageId, parsed);
      }

      await this.saveEntries([...byId.values()]);
      logger.info(
        `[LeaveSync] Channel sync finished (${byId.size} total leaves, ${added} new).`
      );
    } catch (error) {
      logger.error("[LeaveSync] Failed to sync leave channel:", error);
    }
  }
}

export default LeaveSyncService;
