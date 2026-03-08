import { PrismaClient } from '@news-pipeline/db';

const prisma = new PrismaClient();

async function main() {
    console.log('Fetching recent scripts...');
    const scripts = await prisma.script.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' }
    });

    for (const s of scripts) {
        if (s.hook.match(/[a-zA-Z]{3,}/) || s.body.match(/[a-zA-Z]{3,}/)) {
            console.log(`\n--- Script ${s.id} CONTAINS ENGLISH ---`);
            console.log(`Hook: ${s.hook}`);
            console.log(`Body: ${s.body}`);
        }
    }
    console.log('Check complete.');
}

main().catch(console.error).finally(() => process.exit(0));
