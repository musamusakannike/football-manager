import { z } from "zod";

export const manifestSchema = z
  .object({
    schemaVersion: z.number().int().min(1),
    id: z.string().min(1, "Manifest id is required"),
    name: z.string().min(1, "Manifest name is required"),
    version: z.string().min(1, "Manifest version is required"),
    author: z.string().min(1, "Manifest author is required"),
    description: z.string().optional(),
    createdAt: z.string().min(1, "Created at date is required"),
    mode: z.enum(["replace", "patch"]),
    targetDatabaseId: z.string().optional(),
    usesRealNames: z.boolean(),
    requires: z.array(z.string()).default([]),
    notes: z.string().optional(),
    extensions: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

export type Manifest = z.infer<typeof manifestSchema>;

