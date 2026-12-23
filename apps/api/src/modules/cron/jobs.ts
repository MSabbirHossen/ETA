import { InvoiceStatus } from '@eta/types';
import { AnnouncementService } from '../communication/announcement.service.js';
import { AIIndexSyncService } from '../ai/services/sync.service.js';
import { assessmentService } from '../assessment/assessment.service.js';
import { Invoice } from '../finance/invoice.model.js';

async function markOverdueInvoices(): Promise<number> {
  const result = await Invoice.updateMany(
    {
      status: { $in: [InvoiceStatus.UNPAID, InvoiceStatus.PARTIALLY_PAID] },
      balanceMinor: { $gt: 0 },
      dueDate: { $lt: new Date() },
    },
    { $set: { status: InvoiceStatus.OVERDUE } },
  );
  return result.modifiedCount;
}

const JOBS = {
  announcements: async () => ({
    publishedCount: await AnnouncementService.publishScheduledAnnouncements(),
  }),
  aiSync: () => AIIndexSyncService.processPendingJobs(20),
  expiredAttempts: async () => ({ closedCount: await assessmentService.finalizeExpiredAttempts() }),
  scheduledAssessments: async () => ({
    publishedCount: await assessmentService.publishScheduledAssessments(),
  }),
  overdueInvoices: async () => ({ updatedCount: await markOverdueInvoices() }),
};

/** Runs every maintenance job. One failing job is reported and does not stop the others. */
export async function runMaintenanceJobs(): Promise<{
  results: Record<string, unknown>;
  failed: string[];
}> {
  const names = Object.keys(JOBS) as Array<keyof typeof JOBS>;
  const settled = await Promise.allSettled(names.map((name) => JOBS[name]()));
  const results: Record<string, unknown> = {};
  const failed: string[] = [];
  settled.forEach((outcome, index) => {
    const name = names[index]!;
    if (outcome.status === 'fulfilled') {
      results[name] = outcome.value;
    } else {
      failed.push(name);
      console.error(`[jobs] ${name} failed:`, outcome.reason);
    }
  });
  return { results, failed };
}

/** Runs the jobs every minute in this process. Returns a function that stops it. */
export function startScheduler(intervalMs = 60_000): () => void {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    void runMaintenanceJobs().finally(() => {
      running = false;
    });
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
