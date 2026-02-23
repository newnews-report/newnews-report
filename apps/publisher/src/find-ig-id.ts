import axios from 'axios';
import dotenv from 'dotenv';
dotenv.config({ path: '../../.env' });

async function findIgId() {
    const token = process.env.META_ACCESS_TOKEN;
    if (!token) {
        console.error('META_ACCESS_TOKEN is missing in .env');
        return;
    }

    try {
        console.log('Fetching your Facebook Pages...');
        const pagesRes = await axios.get(`https://graph.facebook.com/v19.0/me/accounts?access_token=${token}`);
        const pages = pagesRes.data.data;

        if (!pages || pages.length === 0) {
            console.error('No Facebook Pages found for this token.');
            return;
        }

        for (const page of pages) {
            console.log(`Checking Page: ${page.name} (ID: ${page.id})`);
            const igRes = await axios.get(`https://graph.facebook.com/v19.0/${page.id}?fields=instagram_business_account&access_token=${token}`);
            if (igRes.data.instagram_business_account) {
                console.log(`!!! SUCCESS !!!`);
                console.log(`Instagram Business Account ID for "${page.name}": ${igRes.data.instagram_business_account.id}`);
                return;
            }
        }
        console.log('No Instagram Business Account linked to your pages found.');
    } catch (err: any) {
        console.error('Failed to fetch IG ID:', err.response?.data || err.message);
    }
}

findIgId();
