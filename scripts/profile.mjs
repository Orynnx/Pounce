import { existsSync, readFileSync } from "node:fs";

// Only the explicit local override selects a private site.
export function profileName(mode) {
  if (mode === "template" || !existsSync("site.local.json")) return "template";
  const { profile } = JSON.parse(readFileSync("site.local.json", "utf8"));
  if (typeof profile !== "string" || !/^[a-zA-Z0-9_-]+$/.test(profile)) {
    throw Error("Invalid profile in site.local.json");
  }
  return profile;
}
