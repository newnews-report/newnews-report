import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
async function check() {
    const scripts = await prisma.script.count({ where: { groupId: { startsWith: 'batch_world_' } } });
    const renders = await prisma.render.count();
    const publishes = await prisma.publish.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        select: { platform: true, status: true, renderId: true }
    });
    console.log({ scripts, renders, publishes: publishes.length, latest_publishes: publishes });
    process.exit(0);
}
check();
//# sourceMappingURL=check-progress.js.map