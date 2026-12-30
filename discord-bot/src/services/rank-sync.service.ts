import type { Client, GuildMember } from "discord.js";
import { supabase } from "../config/supabase";
import { XMDHierarchyConfig } from "../config/xmd-hierarchy";
import { logger } from "../utils/logger";

export class RankSyncService {
  /**
   * Get the highest XMD rank assigned to a Discord member.
   */
  static getRank(member: GuildMember): string | null {
    for (const role of XMDHierarchyConfig.roles) {
      if (member.roles.cache.has(role.id)) {
        return role.name;
      }
    }

    return null;
  }

  /**
   * Update the member's rank in Supabase (and active promotion_results)
   * whenever their Discord role changes or is promoted.
   */
  static async syncMember(member: GuildMember): Promise<string | null> {
    const rank = this.getRank(member);

    if (!rank) {
      return null;
    }

    const { data: existing, error: lookupError } = await supabase
      .from("members")
      .select("id, rank")
      .eq("discord_id", member.id)
      .maybeSingle();

    if (lookupError) {
      logger.error(
        `[RankSync] Failed to look up ${member.user.tag}: ${lookupError.message}`
      );
      throw lookupError;
    }

    // Ignore Discord members that are not linked to the website
    if (!existing) {
      return null;
    }

    if (existing.rank === rank) {
      return rank;
    }

    const { error } = await supabase
      .from("members")
      .update({ rank })
      .eq("id", existing.id);

    if (error) {
      logger.error(
        `[RankSync] Failed to update ${member.user.tag}: ${error.message}`
      );
      throw error;
    }

    // Keep active cycle promotion_results.current_rank in sync after promotion
    const { data: activeCycle } = await supabase
      .from("promotion_cycles")
      .select("id")
      .eq("is_active", true)
      .maybeSingle();

    if (activeCycle?.id) {
      await supabase
        .from("promotion_results")
        .update({ current_rank: rank })
        .eq("cycle_id", activeCycle.id)
        .eq("member_id", existing.id);
    }

    logger.info(
      `[RankSync] ${member.user.tag} (${member.id}) ${existing.rank} → ${rank}`
    );

    return rank;
  }

  /**
   * Synchronize every Discord member that is already
   * linked to an XMD website member.
   */
  static async syncGuildMembers(
    members: GuildMember[]
  ): Promise<void> {
    let updated = 0;

    for (const member of members) {
      if (member.user.bot) continue;

      try {
        const result = await this.syncMember(member);
        if (result) updated++;
      } catch (error) {
        logger.error(
          `[RankSync] Failed to sync ${member.user.tag}:`,
          error
        );
      }
    }

    logger.info(
      `[RankSync] Guild sync finished (${updated} linked members checked).`
    );
  }

  /**
   * Run a full rank sync across all guilds on bot startup.
   */
  static async syncAllGuilds(client: Client): Promise<void> {
    for (const guild of client.guilds.cache.values()) {
      try {
        const members = await guild.members.fetch();
        await this.syncGuildMembers([...members.values()]);
      } catch (error) {
        logger.error(
          `[RankSync] Failed to fetch/sync guild ${guild.name}:`,
          error
        );
      }
    }
  }
}

export default RankSyncService;