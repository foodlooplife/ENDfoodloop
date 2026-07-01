import { Router, type IRouter } from "express";
import { sendWelcomeEmail } from "../lib/mail";
import { captureServerEvent } from "../lib/analytics";
import { buildAndSendWeeklyReview } from "../lib/weeklyReviewBuilder";

const router: IRouter = Router();

router.post("/welcome", async (req, res) => {
  const user = req.dbUser!;
  const result = await sendWelcomeEmail(user.email, { name: user.name }, user.id);
  if (result.status === "sent") {
    void captureServerEvent(user.id, "email_sent", { kind: "welcome" });
  }
  res.json(result);
});

router.post("/weekly-review", async (req, res) => {
  const user = req.dbUser!;
  const result = await buildAndSendWeeklyReview({
    userId: user.id,
    email: user.email,
    name: user.name ?? null,
  });
  if (result.status === "sent") {
    void captureServerEvent(user.id, "email_sent", { kind: "weekly_review" });
  }
  res.json(result);
});

export default router;
