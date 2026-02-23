import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
async function check() {
    const publishes = await prisma.publish.findMany({
        orderBy: { createdAt: 'desc' },
        take: 15,
    });
    console.log(JSON.stringify(publishes, null, 2));
    const renders = await prisma.render.count();
    const scripts = await prisma.script.count();
    console.log(`Total Renders: ${renders}, Total Scripts: ${scripts}`);
    process.exit(0);
}
check();
//# sourceMappingURL=check-publishes.js.map