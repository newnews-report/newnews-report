import { google } from 'googleapis';
import fs from 'fs';

export async function uploadToYouTube(videoPath: string, metadata: { title: string, description: string, tags: string[] }) {
    const oauth2Client = new google.auth.OAuth2(
        process.env.YOUTUBE_CLIENT_ID,
        process.env.YOUTUBE_CLIENT_SECRET
    );

    oauth2Client.setCredentials({
        refresh_token: process.env.YOUTUBE_REFRESH_TOKEN
    });

    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });

    const res = await youtube.videos.insert({
        part: ['snippet', 'status'],
        requestBody: {
            snippet: {
                title: metadata.title,
                description: metadata.description,
                tags: metadata.tags,
                categoryId: '25', // News & Politics
            },
            status: {
                privacyStatus: 'private', // Default to private for safety
            },
        },
        media: {
            body: fs.createReadStream(videoPath),
        },
    }, {
        // Enable resumable upload
        onUploadProgress: (evt) => {
            const progress = (evt.bytesRead / 1000000).toFixed(2);
            console.log(`${progress} MB uploaded...`);
        }
    });

    return res.data;
}
