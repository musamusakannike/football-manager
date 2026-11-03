import { z } from "zod";

export const leagueSchema = z
  .object({
    id: z.string().min(1, "League id is required"),
    name: z.string().min(1, "League name is required"),
    nationId: z.string().min(1, "Nation id is required"),
    tier: z.number().int().min(1, "Tier must be a positive integer"),
    reputation: z
      .number()
      .int()
      .min(1, "Reputation must be between 1 and 100")
      .max(100, "Reputation must be between 1 and 100"),
    extensions: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

export type League = z.infer<typeof leagueSchema>;

export const patchLeagueSchema = leagueSchema.partial().extend({
  id: z.string().min(1, "League id is required"),
});

export type PatchLeague = z.infer<typeof patchLeagueSchema>;

