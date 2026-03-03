import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { GoogleGenerativeAI } from '@google/generative-ai';
import axios from 'axios';
import { google } from 'googleapis';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" }, { apiVersion: 'v1beta' });

/**
 * Perform health checks on API tokens before starting the daily batch.
 */
async function checkPlatformAuth() {
    console.log('🔍 Performing Platform Authentication Health Checks...');

    // 1. Instagram / Meta Token Check
    try {
        const igRes = await axios.get(`https://graph.facebook.com/v19.0/me`, {
            params: { access_token: process.env.META_ACCESS_TOKEN }
        });
        console.log('   ✅ Meta Token: Valid');
    } catch (e: any) {
        console.error('   ❌ Meta Token Check Failed:', e.response?.data || e.message);
        console.warn('   ⚠️ Instagram uploads might fail. Please update META_ACCESS_TOKEN if necessary.');
    }

    // 2. YouTube / Google Token Check
    try {
        const oauth2Client = new google.auth.OAuth2(
            process.env.YOUTUBE_CLIENT_ID,
            process.env.YOUTUBE_CLIENT_SECRET
        );
        oauth2Client.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });
        await oauth2Client.getAccessToken();
        console.log('   ✅ YouTube Refresh Token: Valid');
    } catch (e: any) {
        console.error('   ❌ YouTube Token Check Failed:', e.message);
        console.warn('   ⚠️ YouTube uploads might fail. Please update YOUTUBE_REFRESH_TOKEN.');
    }
}

/**
 * The main daily batch routine.
 */
export async function runDailyPipeline() {
    const now = new Date();
    console.log(`\n⏰ Starting Daily Pipeline Run: ${now.toLocaleString('ko-KR')}`);

    await checkPlatformAuth();

    // 1. Trigger news collection
    const collectQueue = new Queue('collect', { connection: connection as any });
    console.log('1. Triggering news collection...');
    await collectQueue.add('collect', { entityId: `daily-${now.toISOString().slice(0, 10)}` });

    // 2. Wait for collection to populate DB (approx 1 second for manual trigger)
    console.log('   Waiting for ingestion...');
    await new Promise(r => setTimeout(r, 1000));

    // 3. Select Top 5 Hot Topics from last 24h
    const recentSources = await prisma.source.findMany({
        take: 100,
        orderBy: { publishedAt: 'desc' },
        where: { createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } }
    });

    if (recentSources.length < 5) {
        console.warn('⚠️ Critical: Too few news items found for a full batch. Found:', recentSources.length);
    }

    const sourceList = recentSources.map((s, i) => `${i + 1}. [${s.provider}] ${s.title}`).join('\n');
    const prompt = `
        Select the TOP 5 most globally significant and viral news topics for short-form video content (YouTube Shorts, TikTok).
        News Items:
        ${sourceList}
        Output ONLY a JSON array of exactly 5 indices (1-indexed). Example: [1, 2, 3, 4, 5]
    `;

    try {
        const result = await model.generateContent(prompt);
        const text = result.response.text();
        const jsonMatch = text.match(/\[.*\]/);
        const selectedIndices: number[] = JSON.parse(jsonMatch ? jsonMatch[0] : '[]');

        console.log(`2. Selected ${selectedIndices.length} topics for production.`);

        const scriptQueue = new Queue('script', { connection: connection as any });
        const groupId = `daily_batch_${now.toISOString().slice(0, 10)}`;

        for (const index of selectedIndices) {
            const source = recentSources[index - 1];
            if (!source) continue;
            await scriptQueue.add('script', { entityId: source.id, groupId });
        }

        console.log(`🚀 SUCCESS: ${selectedIndices.length} jobs queued for Day ${now.toISOString().slice(0, 10)}`);
    } catch (err) {
        console.error('❌ Failed to select or queue daily batch:', err);
    }
}
