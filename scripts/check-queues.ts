import { Queue } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');

async function checkQueue(queueName: string) {
    const queue = new Queue(queueName, { connection });
    const failedCount = await queue.getFailedCount();
    const waitingCount = await queue.getWaitingCount();
    const activeCount = await queue.getActiveCount();
    const completedCount = await queue.getCompletedCount();

    console.log(`Queue: ${queueName} | Failed: ${failedCount} | Waiting: ${waitingCount} | Active: ${activeCount} | Completed: ${completedCount}`);

    if (failedCount > 0) {
        const failedJobs = await queue.getFailed(0, 5);
        for (const job of failedJobs) {
            console.log(`[${queueName}] Failed Job ${job?.id}:`, job?.failedReason);
        }
    }
}

async function main() {
    await checkQueue('collect');
    await checkQueue('script');
    await checkQueue('render');
    await checkQueue('publish');
}

main().catch(console.error).finally(() => process.exit(0));
