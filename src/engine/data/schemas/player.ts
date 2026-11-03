import { z } from "zod";
import { POSITIONS, isCoreAttribute } from "../registry";

export const playerPositionsSchema = z
  .object({
    primary: z.enum(POSITIONS),
    secondary: z.array(z.enum(POSITIONS)).default([]),
  })
  .passthrough();

export const playerContractSchema = z
  .object({
    expiresYear: z.number().int().min(1900, "Invalid contract expiration year"),
    weeklyWageEur: z.number().min(0, "Weekly wage cannot be negative"),
  })
  .passthrough();

export const playerAttributesSchema = z
  .record(
    z.string(),
    z
      .number()
      .int("Attribute value must be an integer")
      .min(1, "Attribute must be between 1 and 100")
      .max(100, "Attribute must be between 1 and 100"),
  )
  .superRefine((attrs, ctx) => {
    for (const key of Object.keys(attrs)) {
      if (!isCoreAttribute(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Unknown attribute key: "${key}"`,
          path: [key],
        });
      }
    }
  });

export const playerSchema = z
  .object({
    id: z.string().min(1, "Player id is required"),
    firstName: z.string().min(1, "First name is required"),
    lastName: z.string().min(1, "Last name is required"),
    displayName: z.string().optional(),
    dateOfBirth: z
      .string()
      .refine((val) => !Number.isNaN(Date.parse(val)), "Invalid ISO date of birth"),
    nationId: z.string().min(1, "Nation id is required"),
    clubId: z.string().nullable(),
    positions: playerPositionsSchema,
    preferredFoot: z.enum(["left", "right", "both"]),
    heightCm: z.number().int().min(100).max(250).optional(),
    marketValueEur: z.number().min(0).optional(),
    contract: playerContractSchema.optional(),
    attributes: playerAttributesSchema.optional(),
    potential: z
      .number()
      .int()
      .min(1, "Potential must be between 1 and 100")
      .max(100, "Potential must be between 1 and 100")
      .optional(),
    extensions: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

export type PlayerPositions = z.infer<typeof playerPositionsSchema>;
export type PlayerContract = z.infer<typeof playerContractSchema>;
export type Player = z.infer<typeof playerSchema>;

export const patchPlayerPositionsSchema = z
  .object({
    primary: z.enum(POSITIONS).optional(),
    secondary: z.array(z.enum(POSITIONS)).optional(),
  })
  .passthrough();

export const patchPlayerContractSchema = playerContractSchema.partial();

export const patchPlayerSchema = playerSchema
  .partial()
  .extend({
    id: z.string().min(1, "Player id is required"),
    clubId: z.string().nullable().optional(),
    positions: patchPlayerPositionsSchema.optional(),
    contract: patchPlayerContractSchema.optional(),
    attributes: playerAttributesSchema.optional(),
  });

export type PatchPlayer = z.infer<typeof patchPlayerSchema>;

