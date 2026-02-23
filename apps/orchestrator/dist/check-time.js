import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
async function main() {
    const scriptId = 'cmlxeu1uh000zpf0u9rc2bqix';
    const script = await prisma.script.findUnique({ where: { id: scriptId } });
    if (script) {
        console.log(`Script ID: ${script.id}`);
        console.log(`Created At: ${script.createdAt}`);
        console.log('Now:', new Date());
    }
    else {
        console.log('Script not found');
    }
    process.exit(0);
}
main().catch(console.error);
//# sourceMappingURL=check-time.js.map