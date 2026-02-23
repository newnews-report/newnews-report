import { PrismaClient } from '@news-pipeline/db';
import { Queue } from 'bullmq';
import Redis from 'ioredis';
const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');
const renderQueue = new Queue('render', { connection: connection });
async function main() {
    console.log('--- Triggering Example Render ---');
    // Fetch the latest script
    const latestScript = await prisma.script.findFirst({
        orderBy: { createdAt: 'desc' },
        include: { story: true }
    });
    if (!latestScript) {
        console.error('No script found in database. Please run collector first.');
        process.exit(1);
    }
    console.log(`Found script: ${latestScript.id}`);
    console.log(`Topic: ${latestScript.story.topic}`);
    // Add to render queue
    await renderQueue.add('render', {
        entityId: latestScript.id,
        groupId: 'example-test-render'
    });
    console.log('Render job added! Monitor renderer logs.');
    process.exit(0);
}
main().catch(console.error);
//# sourceMappingURL=test-example-render.js.map