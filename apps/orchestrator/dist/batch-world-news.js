import { Queue } from 'bullmq';
import Redis from 'ioredis';
import { PrismaClient } from '@news-pipeline/db';
import { GoogleGenerativeAI } from '@google/generative-ai';
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');
const model = genAI.getGenerativeModel({ model: "gemini-flash-latest" });
async function run() {
    console.log('--- Batch World News Selector (Top 10) ---');
    // 1. Trigger Collection (Optional: assume collector is already running or trigger it)
    // For this script, we'll fetch existing recent sources from DB
    const recentSources = await prisma.source.findMany({
        take: 50,
        orderBy: { publishedAt: 'desc' },
        where: { createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } } // Last 24h
    });
    if (recentSources.length === 0) {
        console.log('No recent news found in DB. Please run collector first.');
        process.exit(0);
    }
    console.log(`Analyzing ${recentSources.length} recent news items...`);
    // 2. Use Gemini to select Top 5 Hot Topics
    const sourceList = recentSources.map((s, i) => `${i + 1}. [${s.provider}] ${s.title}`).join('\n');
    const prompt = `
        Below is a list of recent world news items. 
        Select the TOP 5 most globally significant, interesting, or "hot" topics that would make great 60-second YouTube shorts and TikToks.
        Prioritize diversity (politics, tech, environment, world events).
        
        News Items:
        ${sourceList}
        
        Output ONLY a JSON array of indices (1-indexed) of the selected items.
        Example: [1, 5, 8, 12, 15]
    `;
    try {
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text();
        const jsonMatch = text.match(/\[.*\]/);
        const selectedIndices = JSON.parse(jsonMatch ? jsonMatch[0] : '[]');
        console.log(`Selected Top ${selectedIndices.length} topics.`);
        const scriptQueue = new Queue('script', { connection: connection });
        const groupId = `batch_world_${new Date().toISOString().slice(0, 10)}`;
        for (const index of selectedIndices) {
            const source = recentSources[index - 1];
            if (!source)
                continue;
            console.log(`🚀 Queueing script generation for: ${source.title}`);
            await scriptQueue.add('script', { entityId: source.id, groupId });
        }
        console.log(`\nSUCCESS: ${selectedIndices.length} jobs added to queue with Group ID: ${groupId}`);
        console.log('Videos will be generated and saved in apps/renderer/out/');
    }
    catch (err) {
        console.error('Failed to select hot topics:', err);
    }
    setTimeout(() => process.exit(0), 1000);
}
run();
//# sourceMappingURL=batch-world-news.js.map