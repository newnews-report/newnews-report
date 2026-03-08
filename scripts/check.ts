import { PrismaClient } from '@news-pipeline/db';
const prisma = new PrismaClient();
async function main() {
    console.log("Sources:", await prisma.source.count());
    console.log("Scripts:", await prisma.script.count());
    console.log("Renders:", await prisma.render.count());
    console.log("Publishes:", await prisma.publish.count());

}
main().catch(console.error).finally(() => process.exit(0));
