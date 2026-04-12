import { ChartJSNodeCanvas } from 'chartjs-node-canvas';
import { ChartConfiguration } from 'chart.js';
import { writeFileSync } from 'fs';
import { join } from 'path';

const WIDTH = 1920;
const HEIGHT = 1080;

const chartJSNodeCanvas = new ChartJSNodeCanvas({
    width: WIDTH,
    height: HEIGHT,
    backgroundColour: '#0b1120',
});

// ── 데이터 (조 원, 연결 기준) ──────────────────────────────────────────
const years = ['2015', '2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025'];

// 삼성전자 DS(반도체) 사업부
const dsRevenue = [47.0, 51.0, 74.3, 86.0, 64.9, 73.0, 94.0, 98.5, 66.6, 111.1, 130.1];
const dsOP =      [12.7, 13.6, 35.2, 44.6, 14.0, 18.0, 29.0, 23.8, -14.9, 15.1, 24.9];

// SK하이닉스
const hynixRevenue = [18.8, 17.2, 30.1, 40.4, 27.0, 31.9, 43.0, 44.6, 32.8, 66.2, 97.1];
const hynixOP =      [ 5.3,  3.3, 13.7, 20.8,  2.7,  5.0, 12.4,  7.0, -7.7, 23.5, 47.2];

// ── 색상 ───────────────────────────────────────────────────────────────
const SAMSUNG_BG = 'rgba(59, 130, 246, 0.75)';
const SAMSUNG_BORDER = 'rgba(59, 130, 246, 1)';
const SAMSUNG_LABEL = '#93c5fd';

const HYNIX_BG = 'rgba(239, 68, 68, 0.75)';
const HYNIX_BORDER = 'rgba(239, 68, 68, 1)';
const HYNIX_LABEL = '#fca5a5';

// ── 차트 1: 매출 비교 ──────────────────────────────────────────────────
const revenueConfig: ChartConfiguration = {
    type: 'bar',
    data: {
        labels: years,
        datasets: [
            {
                label: '삼성전자 DS',
                data: dsRevenue,
                backgroundColor: SAMSUNG_BG,
                borderColor: SAMSUNG_BORDER,
                borderWidth: 1,
                borderRadius: 4,
            },
            {
                label: 'SK하이닉스',
                data: hynixRevenue,
                backgroundColor: HYNIX_BG,
                borderColor: HYNIX_BORDER,
                borderWidth: 1,
                borderRadius: 4,
            },
        ],
    },
    options: {
        responsive: false,
        layout: { padding: { top: 80, bottom: 20, left: 30, right: 30 } },
        scales: {
            x: {
                ticks: { color: '#94a3b8', font: { size: 18, weight: 'bold' } },
                grid: { color: 'rgba(148, 163, 184, 0.06)' },
            },
            y: {
                title: { display: true, text: '조 원', color: '#94a3b8', font: { size: 16, weight: 'bold' } },
                ticks: { color: '#94a3b8', font: { size: 14 }, callback: (v) => `${v}` },
                grid: { color: 'rgba(148, 163, 184, 0.08)' },
                min: 0,
                max: 160,
            },
        },
        plugins: {
            legend: {
                display: true, position: 'bottom',
                labels: { color: '#e2e8f0', font: { size: 18 }, padding: 30, usePointStyle: true, pointStyleWidth: 20 },
            },
            title: {
                display: true,
                text: '매출 비교: 삼성전자 DS vs SK하이닉스 (2015~2025)',
                color: '#f1f5f9', font: { size: 28, weight: 'bold' }, padding: { bottom: 10 },
            },
            subtitle: {
                display: true,
                text: '연결 기준 · 단위: 조 원',
                color: '#64748b', font: { size: 16 }, padding: { bottom: 20 },
            },
        },
    },
    plugins: [{
        id: 'revenueLabels',
        afterDatasetsDraw(chart) {
            const ctx = chart.ctx;
            ctx.textAlign = 'center';

            const sMeta = chart.getDatasetMeta(0);
            ctx.fillStyle = SAMSUNG_LABEL;
            ctx.font = 'bold 12px sans-serif';
            sMeta.data.forEach((bar, i) => { ctx.fillText(`${dsRevenue[i]}`, bar.x, bar.y - 6); });

            const hMeta = chart.getDatasetMeta(1);
            ctx.fillStyle = HYNIX_LABEL;
            hMeta.data.forEach((bar, i) => { ctx.fillText(`${hynixRevenue[i]}`, bar.x, bar.y - 6); });
        },
    }],
};

// ── 차트 2: 영업이익 비교 ──────────────────────────────────────────────
const opConfig: ChartConfiguration = {
    type: 'bar',
    data: {
        labels: years,
        datasets: [
            {
                label: '삼성전자 DS',
                data: dsOP,
                backgroundColor: SAMSUNG_BG,
                borderColor: SAMSUNG_BORDER,
                borderWidth: 1,
                borderRadius: 4,
            },
            {
                label: 'SK하이닉스',
                data: hynixOP,
                backgroundColor: HYNIX_BG,
                borderColor: HYNIX_BORDER,
                borderWidth: 1,
                borderRadius: 4,
            },
        ],
    },
    options: {
        responsive: false,
        layout: { padding: { top: 80, bottom: 20, left: 30, right: 30 } },
        scales: {
            x: {
                ticks: { color: '#94a3b8', font: { size: 18, weight: 'bold' } },
                grid: { color: 'rgba(148, 163, 184, 0.06)' },
            },
            y: {
                title: { display: true, text: '조 원', color: '#94a3b8', font: { size: 16, weight: 'bold' } },
                ticks: { color: '#94a3b8', font: { size: 14 }, callback: (v) => `${v}` },
                grid: { color: 'rgba(148, 163, 184, 0.08)' },
                min: -20,
                max: 55,
            },
        },
        plugins: {
            legend: {
                display: true, position: 'bottom',
                labels: { color: '#e2e8f0', font: { size: 18 }, padding: 30, usePointStyle: true, pointStyleWidth: 20 },
            },
            title: {
                display: true,
                text: '영업이익 비교: 삼성전자 DS vs SK하이닉스 (2015~2025)',
                color: '#f1f5f9', font: { size: 28, weight: 'bold' }, padding: { bottom: 10 },
            },
            subtitle: {
                display: true,
                text: '연결 기준 · 단위: 조 원',
                color: '#64748b', font: { size: 16 }, padding: { bottom: 20 },
            },
        },
    },
    plugins: [{
        id: 'opLabels',
        afterDatasetsDraw(chart) {
            const ctx = chart.ctx;
            ctx.textAlign = 'center';

            const sMeta = chart.getDatasetMeta(0);
            ctx.fillStyle = SAMSUNG_LABEL;
            ctx.font = 'bold 13px sans-serif';
            sMeta.data.forEach((bar, i) => {
                const yOff = dsOP[i] < 0 ? 18 : -6;
                ctx.fillText(`${dsOP[i]}`, bar.x, bar.y + yOff);
            });

            const hMeta = chart.getDatasetMeta(1);
            ctx.fillStyle = HYNIX_LABEL;
            ctx.font = 'bold 13px sans-serif';
            hMeta.data.forEach((bar, i) => {
                const yOff = hynixOP[i] < 0 ? 18 : -6;
                ctx.fillText(`${hynixOP[i]}`, bar.x, bar.y + yOff);
            });

            // 2023 양사 적자 강조
            const idx2023 = 8;
            const sBar2023 = sMeta.data[idx2023];
            ctx.fillStyle = '#f43f5e';
            ctx.font = 'bold 14px sans-serif';
            ctx.fillText('▼ -14.9조', sBar2023.x, sBar2023.y + 36);

            // 2024~2025 하이닉스 역전 강조
            const idx2024 = 9;
            const hBar2024 = hMeta.data[idx2024];
            ctx.fillStyle = '#ef4444';
            ctx.font = 'bold 14px sans-serif';
            ctx.fillText('역전 ↑', hBar2024.x, hBar2024.y - 24);

            const idx2025 = 10;
            const hBar2025 = hMeta.data[idx2025];
            ctx.fillText('★ 1.9배', hBar2025.x, hBar2025.y - 24);
        },
    }],
};

// ── 차트 3: PS 비교 (실적 2015~2025) ─────────────────────────────────────
const samsungPS = [1000, 1000, 1000, 1000, 580, 940, 1000, 1000, 0, 280, 940];
const hynixPS =   [ 400,  800, 1000, 1000,   0, 400, 1000,  820, 0, 1000, 2964];

const bonusConfig: ChartConfiguration = {
    type: 'bar',
    data: {
        labels: years,
        datasets: [
            {
                label: '삼성전자 DS',
                data: samsungPS,
                backgroundColor: SAMSUNG_BG,
                borderColor: SAMSUNG_BORDER,
                borderWidth: 1,
                borderRadius: 4,
            },
            {
                label: 'SK하이닉스',
                data: hynixPS,
                backgroundColor: HYNIX_BG,
                borderColor: HYNIX_BORDER,
                borderWidth: 1,
                borderRadius: 4,
            },
        ],
    },
    options: {
        responsive: false,
        layout: { padding: { top: 80, bottom: 20, left: 30, right: 30 } },
        scales: {
            x: {
                ticks: { color: '#94a3b8', font: { size: 18, weight: 'bold' } },
                grid: { color: 'rgba(148, 163, 184, 0.06)' },
            },
            y: {
                title: { display: true, text: '기본급 대비 %', color: '#94a3b8', font: { size: 16, weight: 'bold' } },
                ticks: { color: '#94a3b8', font: { size: 14 }, callback: (v) => `${v}` },
                grid: { color: 'rgba(148, 163, 184, 0.08)' },
                min: 0,
                max: 3500,
            },
        },
        plugins: {
            legend: {
                display: true, position: 'bottom',
                labels: { color: '#e2e8f0', font: { size: 18 }, padding: 30, usePointStyle: true, pointStyleWidth: 20 },
            },
            title: {
                display: true,
                text: 'PS(초과이익성과급) 비교: 삼성전자 DS vs SK하이닉스 (2015~2025)',
                color: '#f1f5f9', font: { size: 28, weight: 'bold' }, padding: { bottom: 10 },
            },
            subtitle: {
                display: true,
                text: '기본급 대비 · 단위: %',
                color: '#64748b', font: { size: 16 }, padding: { bottom: 20 },
            },
        },
    },
    plugins: [{
        id: 'bonusLabels',
        afterDatasetsDraw(chart) {
            const ctx = chart.ctx;
            ctx.textAlign = 'center';

            const sMeta = chart.getDatasetMeta(0);
            ctx.fillStyle = SAMSUNG_LABEL;
            ctx.font = 'bold 12px sans-serif';
            sMeta.data.forEach((bar, i) => {
                if (samsungPS[i] === 0) return;
                ctx.fillText(`${samsungPS[i]}%`, bar.x, bar.y - 6);
            });

            const hMeta = chart.getDatasetMeta(1);
            ctx.fillStyle = HYNIX_LABEL;
            ctx.font = 'bold 12px sans-serif';
            hMeta.data.forEach((bar, i) => {
                if (hynixPS[i] === 0) return;
                ctx.fillText(`${hynixPS[i]}%`, bar.x, bar.y - 6);
            });

            // 2023 양사 0
            const idx2023 = 8;
            const sBar2023 = sMeta.data[idx2023];
            ctx.fillStyle = '#f43f5e';
            ctx.font = 'bold 14px sans-serif';
            ctx.fillText('양사 0%', sBar2023.x + 20, sBar2023.y - 10);

            // 2025 하이닉스 상한 폐지 강조
            const idx2025 = 10;
            const hBar2025 = hMeta.data[idx2025];
            ctx.fillStyle = '#ef4444';
            ctx.font = 'bold 14px sans-serif';
            ctx.fillText('상한 폐지 →', hBar2025.x, hBar2025.y - 24);
        },
    }],
};

// ── 차트 4: PS 향후 전망 (제도 비교) ─────────────────────────────────────
// SK하이닉스: 영업이익의 10% ÷ 직원 수 (상한 없음)
// 삼성전자 DS: 상한 기본급의 1000% 고정
//
// 2025 실적 기반 비율: 하이닉스 OP 47.2조 → PS 2964 → 조당 62.8
// 컨센서스 영업이익 전망 (중간값):
//   삼성 DS: 2026E 40조, 2027E 55조
//   하이닉스: 2026E 65조, 2027E 80조

const forecastYears = ['2024', '2025', '2026E', '2027E'];
const samsungPSForecast = [280, 940, 1000, 1000];
const hynixPSForecast =   [1000, 2964, 4082, 5024];
// 하이닉스 2026E: 62.8 × 65 ≈ 4082, 2027E: 62.8 × 80 ≈ 5024

const forecastConfig: ChartConfiguration = {
    type: 'bar',
    data: {
        labels: forecastYears,
        datasets: [
            {
                label: '삼성전자 DS (상한 1000%)',
                data: samsungPSForecast,
                backgroundColor: SAMSUNG_BG,
                borderColor: SAMSUNG_BORDER,
                borderWidth: 1,
                borderRadius: 4,
            },
            {
                label: 'SK하이닉스 (OP 10% 배분, 상한 없음)',
                data: hynixPSForecast,
                backgroundColor: HYNIX_BG,
                borderColor: HYNIX_BORDER,
                borderWidth: 1,
                borderRadius: 4,
            },
        ],
    },
    options: {
        responsive: false,
        layout: { padding: { top: 80, bottom: 20, left: 40, right: 40 } },
        scales: {
            x: {
                ticks: { color: '#94a3b8', font: { size: 22, weight: 'bold' } },
                grid: { color: 'rgba(148, 163, 184, 0.06)' },
            },
            y: {
                title: { display: true, text: '기본급 대비 %', color: '#94a3b8', font: { size: 16, weight: 'bold' } },
                ticks: { color: '#94a3b8', font: { size: 14 }, callback: (v) => `${v}` },
                grid: { color: 'rgba(148, 163, 184, 0.08)' },
                min: 0,
                max: 6000,
            },
        },
        plugins: {
            legend: {
                display: true, position: 'bottom',
                labels: { color: '#e2e8f0', font: { size: 16 }, padding: 30, usePointStyle: true, pointStyleWidth: 20 },
            },
            title: {
                display: true,
                text: '현 제도 유지 시 PS 전망: 삼성전자 DS vs SK하이닉스',
                color: '#f1f5f9', font: { size: 28, weight: 'bold' }, padding: { bottom: 10 },
            },
            subtitle: {
                display: true,
                text: '금융권 컨센서스 영업이익 기반 추정 · 기본급 대비 %',
                color: '#64748b', font: { size: 16 }, padding: { bottom: 20 },
            },
        },
    },
    plugins: [{
        id: 'forecastLabels',
        afterDatasetsDraw(chart) {
            const ctx = chart.ctx;
            ctx.textAlign = 'center';

            const sMeta = chart.getDatasetMeta(0);
            ctx.fillStyle = SAMSUNG_LABEL;
            ctx.font = 'bold 14px sans-serif';
            sMeta.data.forEach((bar, i) => {
                ctx.fillText(`${samsungPSForecast[i].toLocaleString()}%`, bar.x, bar.y - 8);
            });

            const hMeta = chart.getDatasetMeta(1);
            ctx.fillStyle = HYNIX_LABEL;
            ctx.font = 'bold 14px sans-serif';
            hMeta.data.forEach((bar, i) => {
                ctx.fillText(`${hynixPSForecast[i].toLocaleString()}%`, bar.x, bar.y - 8);
            });

            // 격차 배수 표시
            const gaps = hynixPSForecast.map((h, i) => (h / samsungPSForecast[i]).toFixed(1));
            ctx.fillStyle = '#fbbf24';
            ctx.font = 'bold 16px sans-serif';
            for (let i = 0; i < forecastYears.length; i++) {
                const sBar = sMeta.data[i];
                const hBar = hMeta.data[i];
                const midX = (sBar.x + hBar.x) / 2;
                const topY = Math.min(sBar.y, hBar.y) - 30;
                ctx.fillText(`${gaps[i]}배`, midX, topY);
            }

            // 2026E~2027E 점선 영역 구분
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.4)';
            ctx.lineWidth = 2;
            ctx.setLineDash([8, 6]);
            const x2026 = (sMeta.data[1].x + sMeta.data[2].x) / 2;
            ctx.beginPath();
            ctx.moveTo(x2026, 80);
            ctx.lineTo(x2026, chart.height - 60);
            ctx.stroke();
            ctx.setLineDash([]);

            // "전망" 라벨
            ctx.fillStyle = '#fbbf24';
            ctx.font = 'bold 16px sans-serif';
            ctx.fillText('← 실적 | 전망 →', x2026, 100);
        },
    }],
};

async function generate() {
    const baseDir = join(import.meta.dirname || '.', '..', 'apps', 'renderer', 'out', 'infographic');

    const revBuffer = await chartJSNodeCanvas.renderToBuffer(revenueConfig);
    writeFileSync(join(baseDir, '08_revenue_compare.png'), revBuffer);
    console.log(`✅ 매출 비교 (${(revBuffer.length / 1024).toFixed(0)} KB)`);

    const opBuffer = await chartJSNodeCanvas.renderToBuffer(opConfig);
    writeFileSync(join(baseDir, '09_profit_compare.png'), opBuffer);
    console.log(`✅ 영업이익 비교 (${(opBuffer.length / 1024).toFixed(0)} KB)`);

    const bonusBuffer = await chartJSNodeCanvas.renderToBuffer(bonusConfig);
    writeFileSync(join(baseDir, '10_bonus_compare.png'), bonusBuffer);
    console.log(`✅ PS 비교 (${(bonusBuffer.length / 1024).toFixed(0)} KB)`);

    const forecastBuffer = await chartJSNodeCanvas.renderToBuffer(forecastConfig);
    writeFileSync(join(baseDir, '11_bonus_forecast.png'), forecastBuffer);
    console.log(`✅ PS 전망 (${(forecastBuffer.length / 1024).toFixed(0)} KB)`);
}

generate().catch(console.error);
