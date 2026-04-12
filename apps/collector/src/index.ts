import { Worker, Queue } from 'bullmq';
import Redis from 'ioredis';
import Parser from 'rss-parser';
import axios from 'axios';
import { PrismaClient } from '@news-pipeline/db';
import crypto from 'crypto';
import fs from 'fs';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const prisma = new PrismaClient();
const connection = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
});
const parser = new Parser();

import * as cheerio from 'cheerio';

const AXIOS_HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36',
    'Accept-Language': 'ko-KR,ko;q=0.9',
    'Referer': 'https://news.naver.com/'
};

const MAX_BODY_LENGTH = 4000; // 충분한 맥락 → NLP가 더 나은 대본 생성

async function fetchArticleBody(url: string): Promise<string | null> {
    try {
        const { data: html } = await axios.get(url, { headers: AXIOS_HEADERS, timeout: 10000 });
        const $ = cheerio.load(html);
        const bodyEl = $('#dic_area');
        if (!bodyEl.length) return null;

        // Strip HTML tags and clean whitespace
        const text = bodyEl.text().replace(/\s+/g, ' ').trim();
        if (!text || text.length < 20) return null;

        return text.length > MAX_BODY_LENGTH ? text.substring(0, MAX_BODY_LENGTH) : text;
    } catch (err) {
        console.warn(`Failed to fetch article body from ${url}:`, (err as Error).message);
        return null;
    }
}

function delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

const FEEDS = [
    { id: 'naver-politics', url: 'https://news.naver.com/section/100', category: 'politics' },
    { id: 'naver-economy', url: 'https://news.naver.com/section/101', category: 'economy' },
    { id: 'naver-society', url: 'https://news.naver.com/section/102', category: 'society' },
    { id: 'naver-world', url: 'https://news.naver.com/section/104', category: 'world' },
    { id: 'naver-science', url: 'https://news.naver.com/section/105', category: 'science' },
];

interface CollectedArticle {
    title: string;
    url: string;
    body: string | null;
    provider: string;
    trustScore: number;
    popularityRank: number | null;
    trendSource: string | null;
}

// 네이버 언론사별 랭킹 뉴스 (많이 본 뉴스)
async function scrapeNaverRanking(): Promise<CollectedArticle[]> {
    const results: CollectedArticle[] = [];
    try {
        const { data: html } = await axios.get(
            'https://news.naver.com/main/ranking/popularDay.naver',
            { headers: AXIOS_HEADERS, timeout: 10000 }
        );
        const $ = cheerio.load(html);
        const boxes = $('.rankingnews_box');
        console.log(`  [네이버 랭킹] ${boxes.length}개 언론사 블록 발견`);

        boxes.each((boxIdx, box) => {
            if (results.length >= 50) return false;
            $(box).find('.rankingnews_list li').each((rank, li) => {
                if (rank >= 5 || results.length >= 50) return false;
                const a = $(li).find('a');
                const title = a.text().trim();
                const link = a.attr('href');
                if (!title || !link) return;

                results.push({
                    title,
                    url: link,
                    body: null, // 나중에 fetchArticleBody로 채움
                    provider: 'naver-ranking',
                    trustScore: Math.max(1, 10 - rank * 2), // 1위=10, 2위=8, 3위=6, 4위=4, 5위=2
                    popularityRank: rank + 1,
                    trendSource: 'naver-ranking',
                });
            });
        });
        console.log(`  [네이버 랭킹] ${results.length}개 기사 수집`);
    } catch (err: any) {
        console.error('  [네이버 랭킹] 스크래핑 실패:', err.message);
    }
    return results;
}

// 구글 트렌드 한국 실시간 검색 트렌드
async function scrapeGoogleTrends(): Promise<CollectedArticle[]> {
    const results: CollectedArticle[] = [];
    try {
        const trendParser = new Parser({
            customFields: {
                item: [
                    ['ht:approx_traffic', 'traffic'],
                    ['ht:picture', 'picture'],
                ]
            }
        });
        const feed = await trendParser.parseURL('https://trends.google.com/trending/rss?geo=KR');

        for (const item of feed.items.slice(0, 15)) {
            const traffic = parseInt((item as any).traffic?.replace(/[^0-9]/g, '') || '0');
            const score = traffic >= 1000 ? 10 : traffic >= 500 ? 7 : traffic >= 200 ? 4 : 2;

            // RSS 내 뉴스 링크 추출 (content:encoded 또는 description에 ht:news_item 포함)
            const title = item.title || '';
            if (!title) continue;

            results.push({
                title: `[트렌드] ${title}`,
                url: item.link || `https://trends.google.com/trending?geo=KR&q=${encodeURIComponent(title)}`,
                body: `구글 트렌드 인기 검색어: ${title} (검색량: ${(item as any).traffic || '불명'})`,
                provider: 'google-trends',
                trustScore: score,
                popularityRank: null,
                trendSource: 'google-trends',
            });
        }
        console.log(`  [구글 트렌드] ${results.length}개 트렌드 수집`);
    } catch (err: any) {
        console.error('  [구글 트렌드] 수집 실패:', err.message);
    }
    return results;
}

function isWithin6Hours(timeText: string): boolean {
    const cleanTime = timeText.replace(/\s+/g, '');
    if (!cleanTime) return true; // Default to true for headlines on section pages
    if (cleanTime.includes('분전')) return true;
    if (cleanTime.includes('시간전')) {
        const hours = parseInt(cleanTime.replace(/[^0-9]/g, ''));
        return isNaN(hours) ? true : hours <= 6;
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
    const MAX_VIDEOS = 50; // 더 넓은 후보 풀 → Gemini가 더 나은 선택 가능
    const seenTitles = new Set<string>();
    const seenUrls = new Set<string>();

    for (const feed of FEEDS) {
        if (totalCollected >= MAX_VIDEOS) break;

        try {
            console.log(`Scraping ${feed.id} from ${feed.url}...`);
            const { data: html } = await axios.get(feed.url, { headers: AXIOS_HEADERS });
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

                // Deduplication: check first 20 chars of title AND URL
                const titleKey = title.substring(0, 20);
                if (seenTitles.has(titleKey) || seenUrls.has(link)) {
                    console.log(`- Skip: Dupe ${titleKey}...`);
                    continue;
                }
                seenTitles.add(titleKey);
                seenUrls.add(link);

                // Recency filter (6h)
                if (!isWithin6Hours(timeText)) {
                    console.log(`- Skip: Old news (${timeText}) - ${title.substring(0, 15)}...`);
                    continue;
                }

                const hash = crypto.createHash('md5').update(link).digest('hex');

                // Fetch full article body from the article page
                const bodyText = await fetchArticleBody(link);
                const cleanText = bodyText || title;
                const rawText = bodyText || title;

                if (bodyText) {
                    console.log(`  Fetched body (${bodyText.length} chars) for: ${title.substring(0, 30)}...`);
                } else {
                    console.warn(`  Body fetch failed, using title only: ${title.substring(0, 30)}...`);
                }

                const source = await prisma.source.upsert({
                    where: { hash },
                    update: {},
                    create: {
                        hash,
                        provider: feed.id,
                        url: link,
                        title: title,
                        publishedAt: new Date(), // Approximate as Naver doesn't give exact date in list
                        language: 'ko',
                        rawText,
                        cleanText,
                        trustScore: 1.0,
                    }
                });

                console.log(`Added to DB: [${feed.category}] ${title}`);

                // Rate-limit: 500ms delay between article fetches
                await delay(500);

                totalCollected++;
            }
        } catch (err) {
            console.error(`Failed to scrape ${feed.id}:`, err);
        }
    }

    console.log(`Naver News section scraping finished. Total: ${totalCollected}`);

    // 추가 소스 수집: 포털 랭킹 + 구글 트렌드
    console.log('--- 추가 소스 수집 시작 ---');
    const extraSources = [
        ...(await scrapeNaverRanking().catch(e => { console.error('네이버 랭킹 실패:', e.message); return [] as CollectedArticle[]; })),
        ...(await scrapeGoogleTrends().catch(e => { console.error('구글 트렌드 실패:', e.message); return [] as CollectedArticle[]; })),
    ];

    let extraAdded = 0;
    for (const article of extraSources) {
        const titleKey = article.title.substring(0, 20);
        if (seenUrls.has(article.url) || seenTitles.has(titleKey)) continue;
        seenUrls.add(article.url);
        seenTitles.add(titleKey);

        const hash = crypto.createHash('md5').update(article.url).digest('hex');

        // 네이버 랭킹 기사는 본문도 수집
        let bodyText = article.body;
        if (article.trendSource === 'naver-ranking' && article.url.includes('n.news.naver.com')) {
            bodyText = await fetchArticleBody(article.url);
            await delay(300);
        }

        await prisma.source.upsert({
            where: { hash },
            update: { trustScore: article.trustScore },
            create: {
                hash,
                provider: article.provider,
                url: article.url,
                title: article.title,
                publishedAt: new Date(),
                language: 'ko',
                rawText: bodyText || article.title,
                cleanText: bodyText || article.title,
                trustScore: article.trustScore,
                popularityRank: article.popularityRank,
                trendSource: article.trendSource,
            }
        });
        extraAdded++;
    }
    console.log(`추가 소스 수집 완료: ${extraAdded}개 추가`);
    console.log(`총 수집: ${totalCollected + extraAdded}개`);
}, { connection: connection as any });

console.log('Collector worker started');
