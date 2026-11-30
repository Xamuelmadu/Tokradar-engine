import { Worker } from "bullmq";
import { connection } from "./queue.js";
import { researchTikTok } from "./connectors/tiktok.js";

const worker = new Worker(
  "research",
  async (job) => {
    const { keyword, region } = job.data;

    return await researchTikTok(keyword, region);
  },
  {
    connection,
    concurrency: 2
  }
);

worker.on("completed", (job) => {
  console.log(`Completed research job ${job.id}`);
});

worker.on("failed", (job, error) => {
  console.error(`Research job ${job?.id} failed:`, error.message);
});