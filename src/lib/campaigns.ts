import { getDb, schema } from "@/lib/db";
import { ensureSeed } from "@/lib/seed";
import { newCode } from "@/lib/codes";
import { eq, and, count } from "drizzle-orm";

export async function createCampaign(input: {
  userId: number;
  name: string;
  type: "dynamic" | "static";
  targetUrl?: string;
  staticPayload?: string;
}, dynamicLimit: number) {
  await ensureSeed();
  const db = getDb();
  const campaigns = schema.campaigns;
  return db.transaction((tx) => {
    if (input.type === "dynamic" && Number.isFinite(dynamicLimit)) {
      const used = tx.select({ n: count() }).from(campaigns)
        .where(and(eq(campaigns.userId, input.userId), eq(campaigns.type, "dynamic"))).get();
      if (used && used.n >= dynamicLimit) return null;
    }
    for (let attempt = 0; attempt < 10; attempt++) {
      const row = tx.insert(campaigns).values({
        userId: input.userId, name: input.name, type: input.type, code: newCode(),
        targetUrl: input.type === "dynamic" ? (input.targetUrl ?? "") : null,
        staticPayload: input.type === "static" ? (input.staticPayload ?? null) : null,
        status: "active", createdAt: new Date(),
      }).onConflictDoNothing({ target: campaigns.code }).returning().get();
      if (row) return row;
    }
    throw new Error("Could not allocate a unique campaign code");
  }, { behavior: "immediate" });
}

export async function getCampaignForUser(campaignId: number, userId: number) {
  const db = getDb();
  return db.query.campaigns.findFirst({
    where: (c, { and, eq }) => and(eq(c.id, campaignId), eq(c.userId, userId)),
  });
}

export async function updateCampaign(
  campaignId: number,
  userId: number,
  patch: { name?: string; targetUrl?: string; status?: "active" | "paused" },
) {
  const db = getDb();
  await db
    .update(schema.campaigns)
    .set(patch)
    .where(
      // Scope by owner as well as id: callers already authorize, but this keeps
      // a mis-issued id from ever touching another user's row.
      and(eq(schema.campaigns.id, campaignId), eq(schema.campaigns.userId, userId)),
    );
}

export async function deleteCampaign(campaignId: number, userId: number) {
  const db = getDb();
  await db
    .delete(schema.campaigns)
    .where(
      and(eq(schema.campaigns.id, campaignId), eq(schema.campaigns.userId, userId)),
    );
}
