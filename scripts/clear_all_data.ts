import { PrismaClient } from '@news-pipeline/db';
import Redis from 'ioredis';
import dotenv from 'dotenv';
import path from 'path';

// Load .env from root if needed
dotenv.config({ path: path.join(process.cwd(), '.env') });

const prisma = new PrismaClient();
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

async function main() {
    console.log('Clearing all pending and completed video records from DB...');

    // Delete in reverse order of dependencies
    const pubCount = await prisma.publish.deleteMany();
    console.log(`Deleted ${pubCount.count} Publish records.`);

    const renderCount = await prisma.render.deleteMany();
    console.log(`Deleted ${renderCount.count} Render records.`);

    const scriptCount = await prisma.script.deleteMany();
    console.log(`Deleted ${scriptCount.count} Script records.`);

    const jobCount = await prisma.job.deleteMany();
    console.log(`Deleted ${jobCount.count} Job records.`);

    const storySourceCount = await prisma.storySource.deleteMany();
    console.log(`Deleted ${storySourceCount.count} StorySource records.`);

    const storyCount = await prisma.story.deleteMany();
    console.log(`Deleted ${storyCount.count} Story records.`);

    const sourceCount = await prisma.source.deleteMany();
    console.log(`Deleted ${sourceCount.count} Source records.`);

    console.log('Flushing Redis to clear all BullMQ background jobs...');
    await redis.flushall();
    console.log('Redis queues thoroughly wiped.');
}

main().catch(console.error).finally(async () => {
    await prisma.$disconnect();
    redis.quit();
});
