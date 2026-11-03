import { z } from "zod";

const hexColorRegex = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const clubStadiumSchema = z
  .object({
    name: z.string().min(1, "Stadium name is required"),
    capacity: z.number().int().min(1, "Stadium capacity must be positive"),
  })
  .passthrough();

export const clubColorsSchema = z
  .object({
    primary: z
      .string()
      .regex(hexColorRegex, "Primary color must be a valid hex string (e.g. #FFFFFF or #FFF)"),
    secondary: z
      .string()
      .regex(hexColorRegex, "Secondary color must be a valid hex string (e.g. #000000 or #000)"),
  })
  .passthrough();

export const clubSchema = z
  .object({
    id: z.string().min(1, "Club id is required"),
    name: z.string().min(1, "Club name is required"),
    shortName: z.string().min(1, "Club short name is required"),
    nationId: z.string().min(1, "Nation id is required"),
    leagueId: z.string().min(1, "League id is required"),
    city: z.string().min(1, "City is required"),
    stadium: clubStadiumSchema,
    reputation: z
      .number()
      .int()
      .min(1, "Reputation must be between 1 and 100")
      .max(100, "Reputation must be between 1 and 100"),
    colors: clubColorsSchema,
    extensions: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

export type ClubStadium = z.infer<typeof clubStadiumSchema>;
export type ClubColors = z.infer<typeof clubColorsSchema>;
export type Club = z.infer<typeof clubSchema>;

export const patchClubStadiumSchema = clubStadiumSchema.partial();
export const patchClubColorsSchema = clubColorsSchema.partial();

export const patchClubSchema = clubSchema
  .partial()
  .extend({
    id: z.string().min(1, "Club id is required"),
    stadium: patchClubStadiumSchema.optional(),
    colors: patchClubColorsSchema.optional(),
  });

export type PatchClub = z.infer<typeof patchClubSchema>;

