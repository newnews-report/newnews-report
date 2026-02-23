import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
async function check() {
    while (true) {
        const publishes = await prisma.publish.findMany({
            orderBy: { createdAt: 'desc' },
            take: 10,
        });
        // Previous count before this task was 1. Now we expect 6 (1 + 5). 
        // We can stop polling if it's >= 2 (1 new video published)
        if (publishes.length >= 2) {
            console.log('New publishes found:');
            console.log(JSON.stringify(publishes.slice(0, 2), null, 2));
            break;
        }
        await new Promise(r => setTimeout(r, 10000));
    }
    process.exit(0);
}
check();
//# sourceMappingURL=check-publishes-loop.js.map