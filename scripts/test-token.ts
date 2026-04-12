import { google } from 'googleapis';

const oauth2Client = new google.auth.OAuth2(
    process.env.YOUTUBE_CLIENT_ID,
    process.env.YOUTUBE_CLIENT_SECRET
);
oauth2Client.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });

console.log('Token (first 30):', process.env.YOUTUBE_REFRESH_TOKEN?.slice(0, 30));

try {
    const tokenInfo = await oauth2Client.getAccessToken();
    console.log('✅ Access token obtained');

    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
    const res = await youtube.channels.list({ part: ['snippet'], mine: true });
    console.log('✅ Channels:');
    for (const ch of res.data.items || []) {
        console.log(`  - ${ch.snippet?.title} (${ch.id})`);
    }
} catch (err: any) {
    console.error('❌ Error:', err.message);
    console.error('Details:', err?.response?.data || err);
}
