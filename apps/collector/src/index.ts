import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import Parser from 'rss-parser';
import axios from 'axios';
import { PrismaClient } from '@news-pipeline/db';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});
const parser = new Parser();

import * as cheerio from 'cheerio';

const FEEDS = [
    { id: 'naver-economy', url: 'https://news.naver.com/section/101', category: 'economy' },
    { id: 'naver-society', url: 'https://news.naver.com/section/102', category: 'society' },
    { id: 'naver-world', url: 'https://news.naver.com/section/104', category: 'world' },
];

function isWithin12Hours(timeText: string): boolean {
    const cleanTime = timeText.replace(/\s+/g, '');
    if (!cleanTime) return true; // Default to true for headlines on section pages
    if (cleanTime.includes('분전')) return true;
    if (cleanTime.includes('시간전')) {
        const hours = parseInt(cleanTime.replace(/[^0-9]/g, ''));
        return isNaN(hours) ? true : hours <= 12;
    }
    if (cleanTime.includes('일전') || cleanTime.includes('어제')) return false;
    return true; // Assume recent if unknown format on section page
}

const worker = new Worker('collect', async job => {
    console.log('Running Naver News scraping job...');

    const outDir = path.resolve('../renderer/out');
    if (fs.existsSync(outDir)) {
        const files = fs.readdirSync(outDir);
        for (const file of files) {
            if (file.endsWith('.mp4') || file.endsWith('.jpg') || file.endsWith('.mp3') || file.endsWith('.json')) {
                try { fs.unlinkSync(path.join(outDir, file)); } catch (e) { }
            }
        }
    }

    let totalCollected = 0;
    const MAX_VIDEOS = 10;
    const seenTitles = new Set<string>();

    for (const feed of FEEDS) {
        if (totalCollected >= MAX_VIDEOS) break;

        try {
            console.log(`Scraping ${feed.id} from ${feed.url}...`);
            const { data: html } = await axios.get(feed.url, {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
                    'Accept-Language': 'ko-KR,ko;q=0.9',
                    'Referer': 'https://news.naver.com/'
                }
            });
            const $ = cheerio.load(html);

            // Select all list items that look like articles
            const articles = $('li.sa_item');
            console.log(`Found ${articles.length} potential articles on ${feed.id}`);
            for (let i = 0; i < articles.length; i++) {
                if (totalCollected >= MAX_VIDEOS) break;

                const el = articles[i];
                let title = $(el).find('a.sa_text_title strong').text().trim();
                if (!title) title = $(el).find('a.sa_text_title').text().trim();

                let link = $(el).find('a.sa_text_title').attr('href');
                const timeText = $(el).find('div.sa_text_info_left').text().trim();

                // console.log(`- Article found: [${timeText}] ${title}`); // Removed this log

                if (!title) {
                    console.log(`- Skip: No title found for an element.`);
                    continue;
                }
                if (!link) {
                    console.log(`- Skip: No link for ${title.substring(0, 10)}...`);
                    continue;
                }

                // Deduplication
                const titleKey = title.substring(0, 15);
                if (seenTitles.has(titleKey)) {
                    console.log(`- Skip: Dupe ${titleKey}...`);
                    continue;
                }
                seenTitles.add(titleKey);

                // Recency filter (12h)
                if (!isWithin12Hours(timeText)) {
                    console.log(`- Skip: Old news (${timeText}) - ${title.substring(0, 15)}...`);
                    continue;
                }

                const hash = crypto.createHash('md5').update(link).digest('hex');

                const source = await prisma.source.upsert({
                    where: { hash },
                    update: {},
                    create: {
                        hash,
                        provider: 'naver',
                        url: link,
                        title: title,
                        publishedAt: new Date(), // Approximate as Naver doesn't give exact date in list
                        language: 'ko',
                        rawText: title, // We only have the title and lede in the list
                        cleanText: title,
                        trustScore: 1.0,
                    }
                });

                const scriptQueue = new Queue('script', { connection: connection as any });
                await scriptQueue.add('script', { entityId: source.id, groupId: job.data.groupId, index: totalCollected });
                console.log(`Added: [${feed.category}] ${title}`);

                totalCollected++;
            }
        } catch (err) {
            console.error(`Failed to scrape ${feed.id}:`, err);
        }
    }

    console.log(`Naver News collection finished. Total: ${totalCollected}`);
}, { connection: connection as any });

console.log('Collector worker started');
