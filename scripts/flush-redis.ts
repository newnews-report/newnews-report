import IORedis from 'ioredis';
const redis = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379');
async function main() {
    await redis.flushall();
    console.log('Redis flushed');
}
main().catch(console.error).finally(() => process.exit(0));
