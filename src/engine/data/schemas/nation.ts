import { z } from "zod";

export const nationSchema = z
  .object({
    id: z.string().min(1, "Nation id is required"),
    name: z.string().min(1, "Nation name is required"),
    code: z
      .string()
      .length(3, "Nation code must be exactly 3 characters")
      .regex(/^[A-Za-z]{3}$/, "Nation code must be 3 alphabetic letters"),
    confederation: z.string().min(1, "Confederation is required"),
    extensions: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

export type Nation = z.infer<typeof nationSchema>;

export const patchNationSchema = nationSchema.partial().extend({
  id: z.string().min(1, "Nation id is required"),
});

export type PatchNation = z.infer<typeof patchNationSchema>;

