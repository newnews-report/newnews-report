import { google } from 'googleapis';
import fs from 'fs';

const oauth2Client = new google.auth.OAuth2(
    process.env.YOUTUBE_CLIENT_ID,
    process.env.YOUTUBE_CLIENT_SECRET
);
oauth2Client.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });

const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

const videoId = 'C58EAXzViNA';
const thumbPath = 'apps/renderer/out/thumb_final.jpg';

console.log(`🖼️ 썸네일 업데이트: ${videoId}`);

try {
    const res = await youtube.thumbnails.set({
        videoId,
        media: {
            mimeType: 'image/jpeg',
            body: fs.createReadStream(thumbPath),
        },
    });
    console.log('✅ 썸네일 업데이트 완료');
} catch (err: any) {
    console.error('❌ 실패:', err.message);
}
