import { Router, type IRouter } from "express";
import { db, usersTable } from "@workspace/db";
import { ListUsersResponse } from "@workspace/api-zod";
import { requireAuth, requireRole } from "../lib/auth";

const router: IRouter = Router();

// Admin-only surface. Role enforcement is server-side and cannot be bypassed
// by the client.
router.use(requireAuth, requireRole("admin"));

router.get("/users", async (_req, res) => {
  const rows = await db.select().from(usersTable);
  res.json(ListUsersResponse.parse(rows));
});

export default router;
