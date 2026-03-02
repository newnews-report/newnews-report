import { PrismaClient } from '@news-pipeline/db';

const prisma = new PrismaClient();

async function main() {
    const publishes = await prisma.publish.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
            render: {
                include: {
                    script: true
                }
            }
        }
    });

    for (const pub of publishes) {
        console.log(`[${pub.platform}] Status: ${pub.status}, Title: ${pub.render.script.hook}, Error: ${pub.errorMessage || 'none'}`);
    }
}

main().catch(console.error).finally(() => prisma.$disconnect());
