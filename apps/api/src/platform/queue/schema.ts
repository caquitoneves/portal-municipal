import { PgBoss } from "pg-boss";

export const queueSchema = "portal_queue";
export const queueName = "site-revalidation";
export const noticeQueueName = "attendance-notices";
export const gazetteQueueName = "gazette-pdf";
export const pncpQueueName = "pncp-demo";

export async function prepareRevalidationQueue(ownerUrl: string) {
  const boss = new PgBoss({
    connectionString: ownerUrl,
    schema: queueSchema,
    schedule: false,
    supervise: false,
  });
  try {
    await boss.start();
    await boss.createQueue(queueName, {
      expireInSeconds: 15,
      retryLimit: 12,
      retryDelay: 2,
      retryBackoff: true,
      retryDelayMax: 60,
    });
    await boss.createQueue(pncpQueueName, {
      retryLimit: 4,
      retryDelay: 2,
      retryBackoff: true,
      expireInSeconds: 30,
    });
    await boss.createQueue(gazetteQueueName, {
      expireInSeconds: 90,
      retryLimit: 4,
      retryDelay: 3,
      retryBackoff: true,
    });
    await boss.createQueue(noticeQueueName, {
      retryLimit: 5,
      retryDelay: 5,
      retryBackoff: true,
      deleteAfterSeconds: 3600,
    });
  } finally {
    await boss.stop({ graceful: false });
  }
}
