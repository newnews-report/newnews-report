import { Queue } from 'bullmq';
import IORedis from 'ioredis';

const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');

async function main() {
    const queue = new Queue('render', { connection });
    const activeJobs = await queue.getActive();
    
    console.log(`Found ${activeJobs.length} active jobs.`);
    for (const job of activeJobs) {
        if (job) {
            await job.moveToFailed(new Error('Manual Retry'), 'force', true);
            await job.retry();
            console.log(`Forced retry for job ${job.id}`);
        }
    }
}

main().catch(console.error).finally(() => process.exit(0));
