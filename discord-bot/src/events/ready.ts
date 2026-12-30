import { Events } from "discord.js";

import { Logger } from "../config/logger";
import { dutyPanelService } from "../services/duty-panel.service";
import { RankSyncService } from "../services/rank-sync.service";
import { LeaveSyncService } from "../services/leave-sync.service";
import { xmdHierarchyService } from "../services/xmd-hierarchy.service";
import { PromotionAnnouncementService } from "../services/promotion-announcement.service";

export default {
  name: Events.ClientReady,
  once: true,

  async execute(client: any) {
    Logger.success(
      `Ready event initialized as ${client.user.tag}`
    );

    try {
      Logger.info("Restoring duty panel...");

      await dutyPanelService.initialize(client);

      Logger.success(
        "Duty panel initialization completed."
      );
    } catch (error) {
      Logger.error(
        "Failed to initialize duty panel.",
        error
      );
    }

    try {
      Logger.info("Running startup Discord rank sync...");
      await RankSyncService.syncAllGuilds(client);
      Logger.success("Startup Discord rank sync completed.");
    } catch (error) {
      Logger.error("Failed startup Discord rank sync.", error);
    }

    try {
      Logger.info("Running startup Discord leave sync...");
      await LeaveSyncService.syncChannel(client);
      Logger.success("Startup Discord leave sync completed.");
    } catch (error) {
      Logger.error("Failed startup Discord leave sync.", error);
    }

    try {
      Logger.info("Initializing XMD Hierarchy message...");
      await xmdHierarchyService.initialize(client);
      Logger.success("XMD Hierarchy initialization completed.");
    } catch (error) {
      Logger.error("Failed to initialize XMD Hierarchy.", error);
    }

    try {
      Logger.info("Checking for completed promotion cycles to announce...");
      await PromotionAnnouncementService.checkAndAnnounce(client);
    } catch (error) {
      Logger.error("Failed startup promotion announcement check.", error);
    }
  },
};