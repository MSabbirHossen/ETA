import mongoose, { type ClientSession } from 'mongoose';

/**
 * Runs `work` in a MongoDB transaction and retries it on write conflicts.
 *
 * Transactions need a replica set (every Atlas cluster is one). `work` may run
 * more than once, so keep notifications and other side effects outside it.
 */
export async function inTransaction<T>(work: (session?: ClientSession) => Promise<T>): Promise<T> {
  // With no connection every query fails on its own; this path serves unit tests with mocked models.
  if (mongoose.connection.readyState !== 1) return work(undefined);

  let result!: T;
  await mongoose.connection.transaction(async (session) => {
    result = await work(session);
  });
  return result;
}
