import { PrismaClient } from '@news-pipeline/db';

const prisma = new PrismaClient();

async function main() {
    const scripts = await prisma.script.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' }
    });
    console.log(`Found ${scripts.length} scripts.`);
    for (const s of scripts) {
        console.log(`\n--- Script ${s.id} ---`);
        console.log(`Hook: ${s.hook}`);
        console.log(`Body: ${s.body}`);
        console.log(`Outro: ${s.outro}`);
    }
}

main().catch(console.error).finally(() => process.exit(0));
