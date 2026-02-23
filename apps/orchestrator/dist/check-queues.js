import { Queue } from 'bullmq';
import Redis from 'ioredis';
const connection = new Redis('redis://localhost:6379');
const renderQueue = new Queue('render', { connection });
async function check() {
    const active = await renderQueue.getActiveCount();
    const waiting = await renderQueue.getWaitingCount();
    const failed = await renderQueue.getFailedCount();
    const delayed = await renderQueue.getDelayedCount();
    console.log(`Render Queue: ${active} active, ${waiting} waiting, ${failed} failed, ${delayed} delayed`);
    const publishQueue = new Queue('publish', { connection });
    console.log(`Publish Queue: ${await publishQueue.getActiveCount()} active, ${await publishQueue.getWaitingCount()} waiting, ${await publishQueue.getFailedCount()} failed, ${await publishQueue.getDelayedCount()} delayed`);
    process.exit(0);
}
check();
//# sourceMappingURL=check-queues.js.map