// The FPS Sandbox game module. It imports nothing but @forge/sdk and its own
// features: weapons (data assets for weapons, attachments and camos, and the
// player's saved builds; src/weapons).
import { defineGameModule } from "@forge/sdk";
import { WeaponsFeature } from "./weapons/schema.ts";
import { PlayerFeature } from "./player.ts";

export default defineGameModule({
  id: "fpssandbox.main",
  features: [WeaponsFeature, PlayerFeature],
  onBeginPlay: (ctx) => {
    console.info(`FPS Sandbox: playing with ${[...ctx.actors()].length} actor(s).`);
  },
});
