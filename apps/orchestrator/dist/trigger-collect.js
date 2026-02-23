import { Queue } from 'bullmq';
import Redis from 'ioredis';
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
const collectQueue = new Queue('collect', { connection: connection });
async function run() {
    console.log('Dispatching manual COLLECT job for the latest news...');
    // A unique ID is needed, the pipeline uses timestamp typically
    await collectQueue.add('collect', { entityId: `manual-trigger-${Date.now()}` });
    console.log('Fired collect job! Check collector logs.');
    process.exit(0);
}
run();
//# sourceMappingURL=trigger-collect.js.map