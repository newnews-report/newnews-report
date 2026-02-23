import { Queue } from 'bullmq';
import Redis from 'ioredis';
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});
async function main() {
    const renderQueue = new Queue('render', { connection: connection });
    const scriptId = process.argv[2];
    if (!scriptId) {
        console.log('Usage: npx tsx test-render.ts <scriptId>');
        process.exit(1);
    }
    console.log(`Adding manual render job for script: ${scriptId}`);
    await renderQueue.add('render', { entityId: scriptId });
    console.log('Job added!');
    process.exit(0);
}
main().catch(console.error);
//# sourceMappingURL=test-render.js.map