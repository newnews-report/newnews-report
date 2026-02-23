import { uploadToMinioAndGetUrl } from './apps/publisher/src/utils/minio';
import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@news-pipeline/db';

async function test() {
    console.log('Testing MinIO Upload...');
    const testFilePath = 'test-video.mp4';

    // Create a dummy 1MB file for testing if it doesn't exist
    if (!fs.existsSync(testFilePath)) {
        console.log('Creating dummy test video file...');
        const buffer = Buffer.alloc(1024 * 1024, '0'); // 1MB
        fs.writeFileSync(testFilePath, buffer);
    }

    try {
        const url = await uploadToMinioAndGetUrl(testFilePath);
        console.log('Success! public URL:', url);
    } catch (e) {
        console.error('Failed!', e);
    } finally {
        if (fs.existsSync(testFilePath)) {
            fs.unlinkSync(testFilePath);
        }
    }
}

test();
