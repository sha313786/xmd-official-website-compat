import { Events } from "discord.js";

import { Logger } from "../config/logger";
import { dutyPanelService } from "../services/duty-panel.service";
import { RankSyncService } from "../services/rank-sync.service";
import { LeaveSyncService } from "../services/leave-sync.service";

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
  },
};