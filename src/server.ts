import "dotenv/config";
import express from "express";
import { z } from "zod";
import { researchQueue } from "./queue.js";

const app = express();

app.use(express.json({ limit: "32kb" }));

const apiKey = process.env.INTERNAL_API_KEY;

if (!apiKey) {
  throw new Error("INTERNAL_API_KEY is required");
}

app.get("/health", async (_req, res) => {
  try {
    await researchQueue.waitUntilReady();

    res.json({
      success: true,
      service: "tokradar-intelligence-api",
      redis: "connected"
    });
  } catch {
    res.status(503).json({
      success: false,
      redis: "unavailable"
    });
  }
});

app.use("/research", (req, res, next) => {
  if (req.header("authorization") !== `Bearer ${apiKey}`) {
    return res.status(401).json({
      success: false,
      error: "Unauthorized"
    });
  }

  next();
});

const schema = z.object({
  keyword: z.string().trim().min(2).max(150),
  region: z.string().regex(/^[A-Z]{2}$/).default("NG")
});

app.post("/research/jobs", async (req, res) => {
  const parsed = schema.safeParse(req.body);

  if (!parsed.success) {
    return res.status(400).json({
      success: false,
      error: "Invalid keyword"
    });
  }

  try {
    const job = await researchQueue.add(
      "keyword-research",
      parsed.data,
      {
        attempts: 3,
        backoff: {
          type: "exponential",
          delay: 5000
        },
        removeOnComplete: { age: 86400 },
        removeOnFail: { age: 604800 }
      }
    );

    return res.status(202).json({
      success: true,
      jobId: job.id,
      status: "queued"
    });
  } catch {
    return res.status(503).json({
      success: false,
      error: "Research queue unavailable"
    });
  }
});

app.get("/research/jobs/:id", async (req, res) => {
  try {
    const job = await researchQueue.getJob(req.params.id);

    if (!job) {
      return res.status(404).json({
        success: false,
        error: "Job not found"
      });
    }

    const status = await job.getState();

    return res.json({
      success: true,
      jobId: job.id,
      status,
      result: job.returnvalue ?? null,
      error: job.failedReason || null
    });
  } catch {
    return res.status(503).json({
      success: false,
      error: "Unable to retrieve job"
    });
  }
});

const port = Number(process.env.PORT || 5000);

app.listen(port, "0.0.0.0", () => {
  console.log(`Intelligence API running on port ${port}`);
});