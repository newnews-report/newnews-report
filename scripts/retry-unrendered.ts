import { PrismaClient } from '@news-pipeline/db';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';

const prisma = new PrismaClient();
const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');

async function main() {
    const unrenderedScripts = await prisma.script.findMany({
        where: { renders: { none: {} } }
    });

    if (unrenderedScripts.length === 0) {
        console.log('All scripts are rendered!');
        return;
    }

    const renderQueue = new Queue('render', { connection });
    console.log(`Queueing ${unrenderedScripts.length} scripts for rendering...`);

    for (const script of unrenderedScripts) {
        await renderQueue.add('render', { entityId: script.id, groupId: script.groupId });
        console.log(`Added script ${script.id} to render queue.`);
    }
}

main().catch(console.error).finally(() => process.exit(0));
