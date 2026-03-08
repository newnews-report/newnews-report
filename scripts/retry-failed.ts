import { Queue } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');

async function retryFailedJobs(queueName: string) {
    const queue = new Queue(queueName, { connection });
    const failedJobs = await queue.getFailed(0, 100);

    if (failedJobs.length === 0) {
        console.log(`No failed jobs in ${queueName} queue.`);
        return;
    }

    console.log(`Found ${failedJobs.length} failed jobs in ${queueName}. Retrying...`);
    for (const job of failedJobs) {
        if (job) {
            await job.retry();
            console.log(`Retried job ${job.id}`);
        }
    }
}

async function main() {
    await retryFailedJobs('script');
    await retryFailedJobs('render');
}

main().catch(console.error).finally(() => process.exit(0));
