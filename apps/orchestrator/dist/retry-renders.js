import { Queue } from 'bullmq';
import Redis from 'ioredis';
const connection = new Redis('redis://localhost:6379');
const renderQueue = new Queue('render', { connection });
async function retry() {
    const failed = await renderQueue.getFailed();
    console.log(`Found ${failed.length} failed jobs. Retrying...`);
    for (const job of failed) {
        await job.retry();
    }
    console.log('Retried all failed jobs.');
    process.exit(0);
}
retry();
//# sourceMappingURL=retry-renders.js.map