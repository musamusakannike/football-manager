import { describe, it, expect } from "vitest";
import { parseCsvString } from "../src/lib/csv.js";

describe("pipeline/src/lib/csv", () => {
  it("parses valid CSV string into records with headers as keys", async () => {
    const csvData = `id,name,value
1,Alice,100
2,Bob,200`;

    const records = await parseCsvString<{ id: string; name: string; value: string }>(csvData);
    expect(records).toHaveLength(2);
    expect(records[0]).toEqual({ id: "1", name: "Alice", value: "100" });
    expect(records[1]).toEqual({ id: "2", name: "Bob", value: "200" });
  });

  it("handles quoted fields containing commas, spaces, and trims values", async () => {
    const csvData = `id,team_name,description
10,"Arminia, Bielefeld","German club"
20,"Manchester United","English, club"`;

    const records = await parseCsvString<{ id: string; team_name: string; description: string }>(csvData);
    expect(records).toHaveLength(2);
    expect(records[0].team_name).toBe("Arminia, Bielefeld");
    expect(records[1].description).toBe("English, club");
  });

  it("skips empty lines properly", async () => {
    const csvData = `id,name

1,Item 1

2,Item 2
`;
    const records = await parseCsvString<{ id: string; name: string }>(csvData);
    expect(records).toHaveLength(2);
  });
});

