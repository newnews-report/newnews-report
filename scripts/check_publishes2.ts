import { PrismaClient } from '@news-pipeline/db';

const prisma = new PrismaClient();

async function main() {
    const publishes = await prisma.publish.groupBy({
        by: ['platform', 'status'],
        _count: {
            id: true,
        },
    });

    console.log("Publish metrics:");
    for (const p of publishes) {
        console.log(`[${p.platform}] Status: ${p.status} - Count: ${p._count.id}`);
    }
}

main().catch(console.error).finally(() => prisma.$disconnect());
