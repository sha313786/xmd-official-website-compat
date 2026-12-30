import {
  Events,
  GuildMember,
} from "discord.js";

import { XMDHierarchyConfig } from "../config/xmd-hierarchy";
import { xmdHierarchyService } from "../services/xmd-hierarchy.service";
import { RankSyncService } from "../services/rank-sync.service";

const XMD_ROLE_IDS = new Set<string>(
  XMDHierarchyConfig.roles.map((role) => role.id)
);

export default {
  name: Events.GuildMemberUpdate,

  once: false,

  async execute(
    oldMember: GuildMember,
    newMember: GuildMember
  ): Promise<void> {
    const oldXmdRoles = oldMember.roles.cache.filter((role) =>
      XMD_ROLE_IDS.has(role.id)
    );

    const newXmdRoles = newMember.roles.cache.filter((role) =>
      XMD_ROLE_IDS.has(role.id)
    );

    const changed =
      oldXmdRoles.size !== newXmdRoles.size ||
      oldXmdRoles.some(
        (role) => !newXmdRoles.has(role.id)
      ) ||
      newXmdRoles.some(
        (role) => !oldXmdRoles.has(role.id)
      );

    if (!changed) {
      return;
    }

    console.log(
      `[XMD RANK SYNC] XMD role changed for ${newMember.user.tag}`
    );

    /*
     * Update the website member rank from
     * the member's current Discord roles.
     */
    try {
      const rank = await RankSyncService.syncMember(
        newMember
      );

      console.log(
        `[XMD RANK SYNC] ${newMember.user.tag} → ${
          rank ?? "No XMD rank"
        }`
      );
    } catch (error) {
      console.error(
        `[XMD RANK SYNC] Failed to sync ${newMember.user.tag}:`,
        error
      );
    }

    /*
     * Keep the existing XMD hierarchy update.
     */
    xmdHierarchyService.scheduleUpdate(
      newMember.guild
    );
  },
};