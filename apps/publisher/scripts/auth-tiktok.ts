import express from 'express';
import open from 'open';
import dotenv from 'dotenv';
import path from 'path';
import crypto from 'crypto';
import axios from 'axios';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const PORT = 3001;
const app = express();

const CLIENT_KEY = process.env.TIKTOK_CLIENT_KEY;
const CLIENT_SECRET = process.env.TIKTOK_CLIENT_SECRET;
const REDIRECT_URI = `http://localhost:${PORT}/oauth-redirect`;

if (!CLIENT_KEY || !CLIENT_SECRET) {
    console.error('ERROR: TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET must be set in your .env file.');
    console.error('1. Go to TikTok for Developers.');
    console.error('2. Create an App, apply for "Content Posting API".');
    console.error('3. Set the Redirect URI to:', REDIRECT_URI);
    process.exit(1);
}

const CSRF_STATE = crypto.randomBytes(16).toString('hex');
const CODE_VERIFIER = crypto.randomBytes(32).toString('hex');

app.get('/', (req, res) => {
    const scopes = 'video.upload,user.info.basic';
    const authUrl = `https://www.tiktok.com/v2/auth/authorize?client_key=${CLIENT_KEY}&scope=${scopes}&response_type=code&redirect_uri=${encodeURIComponent(REDIRECT_URI)}&state=${CSRF_STATE}`;
    res.send(`<a href="${authUrl}">Login with TikTok to Authorize Uploads</a>`);
});

app.get('/oauth-redirect', async (req, res) => {
    const { code, state, error } = req.query;

    if (error) {
        return res.send(`Authorization failed: ${error}`);
    }
    if (state !== CSRF_STATE) {
        return res.send(`CSRF State validation failed. Try again.`);
    }

    try {
        // Exchange code for Access Token
        const response = await axios.post(
            'https://open.tiktokapis.com/v2/oauth/token/',
            new URLSearchParams({
                client_key: CLIENT_KEY,
                client_secret: CLIENT_SECRET,
                code: code as string,
                grant_type: 'authorization_code',
                redirect_uri: REDIRECT_URI,
            }),
            { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
        );

        const data = response.data;

        console.log('\n=============================================');
        console.log('🎉 SUCCESS! Copy the token below into your .env file:');
        console.log('=============================================\n');
        console.log(`TIKTOK_ACCESS_TOKEN="${data.access_token}"\n`);
        console.log(`TIKTOK_REFRESH_TOKEN="${data.refresh_token}" (Optional, valid for 1 year)`);
        console.log('=============================================\n');

        res.send('Authorization successful! You can close this window and check your terminal.');

        setTimeout(() => {
            process.exit(0);
        }, 1000);
    } catch (e: any) {
        console.error('Error getting tokens:', e?.response?.data || e);
        res.status(500).send('Authentication failed');
    }
});

app.listen(PORT, () => {
    console.log(`Open http://localhost:${PORT} in your browser to start the TikTok Auth Flow.`);
    open(`http://localhost:${PORT}`);
});
