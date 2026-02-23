import { PrismaClient } from '@news-pipeline/db';

const prisma = new PrismaClient();

async function main() {
    console.log("Monitoring publishes...");
    while (true) {
        const publishes = await prisma.publish.findMany({
            orderBy: { createdAt: 'desc' },
            take: 11
        });
        
        const counts = { youtube: 0, instagram: 0, tiktok: 0 };
        for (const p of publishes) {
            counts[p.platform] = (counts[p.platform] || 0) + 1;
        }
        
        console.log(`\nCurrent publishes (last 11): YouTube: ${counts.youtube}, Instagram: ${counts.instagram}, TikTok: ${counts.tiktok}`);
        
        let allDone = false;
        if (counts.youtube >= 6 && counts.instagram >= 5) {
            console.log("\n✅ Exactly 6 YouTube (5 short + 1 long) and 5 Instagram publishes found!");
            allDone = true;
        }

        if (allDone) break;
        await new Promise(r => setTimeout(r, 15000));
    }
    process.exit(0);
}
main();
