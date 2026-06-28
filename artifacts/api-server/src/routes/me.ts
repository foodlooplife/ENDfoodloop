import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, usersTable } from "@workspace/db";
import { GetMeResponse, UpdateMeBody } from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

// All /me routes operate strictly on the authenticated user's own record.
router.use(requireAuth);

router.get("/", (req, res) => {
  const data = GetMeResponse.parse(req.dbUser);
  res.json(data);
});

router.patch("/", async (req, res) => {
  const parsed = UpdateMeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "invalid_body", message: parsed.error.message });
    return;
  }

  // Only persist fields that were actually provided.
  const updates = Object.fromEntries(
    Object.entries(parsed.data).filter(([, value]) => value !== undefined),
  );

  if (Object.keys(updates).length === 0) {
    res.json(GetMeResponse.parse(req.dbUser));
    return;
  }

  const updated = await db
    .update(usersTable)
    .set(updates)
    .where(eq(usersTable.id, req.dbUser!.id))
    .returning();

  res.json(GetMeResponse.parse(updated[0]));
});

export default router;
