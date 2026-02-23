import express from 'express';
import { OAuth2Client } from 'google-auth-library';
import open from 'open';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const PORT = 3000;
const app = express();

const CLIENT_ID = process.env.YOUTUBE_CLIENT_ID;
const CLIENT_SECRET = process.env.YOUTUBE_CLIENT_SECRET;
const REDIRECT_URI = `http://localhost:${PORT}/oauth2callback`;

console.log('--- YouTube Auth Debug ---');
console.log('CLIENT_ID:', CLIENT_ID ? (CLIENT_ID.substring(0, 10) + '...') : 'MISSING');
console.log('CLIENT_SECRET:', CLIENT_SECRET ? (CLIENT_SECRET.substring(0, 5) + '...') : 'MISSING');
console.log('REDIRECT_URI:', REDIRECT_URI);

if (!CLIENT_ID || !CLIENT_SECRET) {
    console.error('ERROR: YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET must be set in your .env file.');
    process.exit(1);
}

const oauth2Client = new OAuth2Client(CLIENT_ID, CLIENT_SECRET, REDIRECT_URI);

app.get('/', (req, res) => {
    const scopes = ['https://www.googleapis.com/auth/youtube.upload'];
    const url = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: scopes,
        prompt: 'consent'
    });
    res.send(`<a href="${url}">Login with Google to Authorize YouTube Uploads</a>`);
});

app.get('/oauth2callback', async (req, res) => {
    const code = req.query.code as string;
    try {
        console.log('Code received, exchanging for tokens...');
        const { tokens } = await oauth2Client.getToken(code);

        if (!tokens.refresh_token) {
            console.warn('\n⚠️ WARNING: No refresh_token returned. You might need to un-authorize the app in your Google Account settings first, then try again.');
        }

        console.log('\n=============================================');
        console.log('🎉 SUCCESS! Copy the token below into your .env file:');
        console.log('=============================================\n');
        console.log(`YOUTUBE_REFRESH_TOKEN="${tokens.refresh_token || 'N/A (Check Google Settings)'}"\n`);
        console.log('=============================================\n');

        res.send('Authorization successful! You can close this window and check your terminal.');

        setTimeout(() => process.exit(0), 1000);
    } catch (e: any) {
        console.error('Error getting tokens:', e.message || e);
        if (e.response) console.error('Response data:', e.response.data);
        res.status(500).send('Authentication failed: ' + (e.message || 'Check terminal'));
    }
});

app.listen(PORT, () => {
    console.log(`Open http://localhost:${PORT} in your browser to start the YouTube Auth Flow.`);
    open(`http://localhost:${PORT}`);
});
