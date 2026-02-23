import { Queue } from 'bullmq';
import Redis from 'ioredis';
const connection = new Redis('redis://localhost:6379');
const scriptQueue = new Queue('script', { connection });
async function check() {
    const active = await scriptQueue.getActiveCount();
    const waiting = await scriptQueue.getWaitingCount();
    const failed = await scriptQueue.getFailedCount();
    const delayed = await scriptQueue.getDelayedCount();
    console.log(`Script Queue: ${active} active, ${waiting} waiting, ${failed} failed, ${delayed} delayed`);
    const failedJobs = await scriptQueue.getFailed();
    if (failedJobs.length > 0) {
        console.log('Failed reasons:');
        failedJobs.slice(0, 3).forEach(j => console.log(j.failedReason));
    }
    process.exit(0);
}
check();
//# sourceMappingURL=check-script-queue.js.map