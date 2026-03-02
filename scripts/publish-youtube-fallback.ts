import { PrismaClient } from '@news-pipeline/db';
import { uploadToYouTube } from '../apps/publisher/src/adapters/youtube';
import dotenv from 'dotenv';
dotenv.config();

const prisma = new PrismaClient();

async function main() {
    console.log("Fetching recent shorts...");
    // Find the recent 3 shorts renders
    const publishes = await prisma.publish.findMany({
        where: { platform: 'instagram' },
        orderBy: { createdAt: 'desc' },
        take: 3,
        include: { render: { include: { script: true } } }
    });

    for (const pub of publishes) {
        const render = pub.render;
        if (!render || !render.videoPath) continue;

        const localVideoPath = render.videoPath.replace('/app/apps/renderer/out', 'apps/renderer/out');
        console.log(`Uploading ${localVideoPath} to YouTube Shorts...`);
        const hashtags = ((render.script.hashtags as string[]) || []).map(t => t.startsWith('#') ? t : `#${t}`);

        let platformData: any = {};
        try { platformData = JSON.parse(render.script.disclaimer || '{}'); } catch (e) { }
        const hook = platformData?.hooks?.shorts || render.script.hook || 'Breaking News';

        try {
            await uploadToYouTube(localVideoPath, {
                title: hook.substring(0, 80) + ' #shorts',
                description: `${render.script.body}\n\n${hashtags.join(' ')}`,
                tags: hashtags,
            });
            await prisma.publish.create({ data: { renderId: render.id, platform: 'youtube', status: 'published' } });
            console.log(`   ✅ Success! YouTube publish record created for ${render.id}`);
        } catch (e: any) {
            console.error(`   ❌ Failed: ${e.message}`);
        }
    }
}

main().finally(() => process.exit(0));
