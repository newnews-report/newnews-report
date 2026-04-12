import { PrismaClient } from '@news-pipeline/db';

const prisma = new PrismaClient();

const publishes = await prisma.publish.findMany({
    orderBy: { createdAt: 'desc' },
    take: 5,
    include: {
        render: {
            include: { script: true },
        },
    },
});

for (const p of publishes) {
    console.log(`[${p.createdAt.toISOString()}] ${p.status} ${p.platform}`);
    console.log(`  errorMessage: ${p.errorMessage}`);
    console.log(`  hook: ${p.render.script.hook?.slice(0, 60)}`);
    console.log('');
}

await prisma.$disconnect();
