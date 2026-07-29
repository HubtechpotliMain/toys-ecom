import { Logger } from '@nestjs/common';

/**
 * Run optional dependency bootstrap without aborting Nest.
 * Redis / Meili / queues / analytics must never crash API boot.
 */
export async function softModuleInit(
  logger: Logger,
  label: string,
  fn: () => void | Promise<void>,
): Promise<void> {
  try {
    await fn();
  } catch (err) {
    logger.warn(
      `${label} init skipped (non-critical): ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
