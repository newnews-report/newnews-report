import { PrismaClient } from '@news-pipeline/db';
import Redis from 'ioredis';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();
const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379');

async function cleanup() {
    console.log('--- Cleaning up system data ---');

    // 1. Flush Redis
    await redis.flushall();
    console.log('✅ Redis flushed.');

    // 2. Clear Database Tables in correct order
    try {
        await prisma.publish.deleteMany({});
        await prisma.render.deleteMany({});
        await prisma.script.deleteMany({});
        await prisma.storySource.deleteMany({}); // Join table first
        await prisma.story.deleteMany({});
        await prisma.source.deleteMany({});
        console.log('✅ Database tables cleared.');
    } catch (e) {
        console.error('❌ Failed to clear database:', e);
    }

    // 3. Delete Rendered Files
    const outDirs = [
        path.join(process.cwd(), 'apps/renderer/out'),
        path.join(process.cwd(), 'apps/publisher/out'),
    ];

    for (const dir of outDirs) {
        if (fs.existsSync(dir)) {
            const files = fs.readdirSync(dir);
            for (const file of files) {
                if (file.endsWith('.mp4') || file.endsWith('.jpg') || file.endsWith('.json')) {
                    fs.unlinkSync(path.join(dir, file));
                }
            }
            console.log(`✅ Cleared files in ${dir}`);
        }
    }

    await prisma.$disconnect();
    await redis.quit();
    console.log('--- Cleanup complete ---');
}

cleanup();
