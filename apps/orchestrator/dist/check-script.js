import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
async function main() {
    const scriptId = process.argv[2];
    const script = scriptId
        ? await prisma.script.findUnique({ where: { id: scriptId } })
        : await prisma.script.findFirst({ orderBy: { createdAt: 'desc' } });
    if (script) {
        console.log('Script Content Check:');
        console.log('Hook:', script.hook);
        console.log('Body:', script.body);
        console.log('Outro:', script.outro);
    }
    else {
        console.log('Script not found');
    }
    process.exit(0);
}
main().catch(console.error);
//# sourceMappingURL=check-script.js.map