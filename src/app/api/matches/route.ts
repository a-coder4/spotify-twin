import { database, getProfile } from "@/lib/db";
import { matchProfiles } from "@/lib/matching";
import { endpoint, json, requireUser } from "@/lib/server";
import type { Profile } from "@/lib/types";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return endpoint(() => {
    const user = requireUser(request);
    const source = getProfile(user.id)!;
    const rows = database()
      .prepare(
        "SELECT profile FROM users WHERE id != ? AND json_extract(profile,'$.discoverable') = 1",
      )
      .all(user.id) as { profile: string }[];
    const candidates = rows.map((row) => JSON.parse(row.profile) as Profile);
    const matches = source.discoverable
      ? candidates
          .map((candidate) => matchProfiles(source, candidate))
          .filter((match) => match.score > 0)
          .sort(
            (a, b) =>
              b.score - a.score ||
              b.clueScore - a.clueScore ||
              a.profile.name.localeCompare(b.profile.name),
          )
          .slice(0, 50)
      : [];
    return json({ matches, totalProfiles: candidates.length });
  });
}
