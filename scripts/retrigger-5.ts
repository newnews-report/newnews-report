import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { GoogleGenerativeAI } from '@google/generative-ai';

import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.join(process.cwd(), '.env') });

console.log('Using API Key starts with:', process.env.GEMINI_API_KEY?.substring(0, 5));

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

async function main() {
    console.log('🚀 Manually re-triggering 5-video batch...');

    // 1. Select Top 5 recent sources (Bypass LLM to avoid 404/403 errors)
    let selectedSources = await prisma.source.findMany({
        take: 5,
        orderBy: { publishedAt: 'desc' },
        where: { createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } }
    });

    if (selectedSources.length === 0) {
        console.warn('⚠️ No news items found in last 24h. Taking 5 most recent ever...');
        selectedSources = await prisma.source.findMany({
            take: 5,
            orderBy: { publishedAt: 'desc' }
        });
    }

    if (selectedSources.length === 0) {
        console.error('❌ No sources found in DB at all.');
        return;
    }

    console.log(`Selected ${selectedSources.length} topics directly.`);

    const scriptQueue = new Queue('script', { connection: connection as any });
    const groupId = `manual_batch_${new Date().toISOString().replace(/[:.]/g, '-')}`;

    for (const source of selectedSources) {
        await scriptQueue.add('script', { entityId: source.id, groupId });
        console.log(`Queued script for: ${source.title}`);
    }

    console.log('✅ All 5 jobs queued successfully!');
}

main().catch(console.error).finally(() => process.exit(0));
