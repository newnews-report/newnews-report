/**
 * 기존 차트 위에 강조 표시(원, 화살표, 콜아웃 박스)를 추가한 변형 이미지 생성
 * 각 차트별 2-3개 강조 버전 → 나레이션 흐름에 맞춰 순차 표시
 */
import { createCanvas, loadImage } from 'canvas';
import { writeFileSync, readFileSync } from 'fs';
import { join } from 'path';

const BASE = join(process.cwd(), 'apps', 'renderer', 'out', 'infographic');

async function highlight(src: string, outName: string, draw: (ctx: any, w: number, h: number) => void) {
    const buf = readFileSync(join(BASE, src));
    const img = await loadImage(buf);
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    draw(ctx, img.width, img.height);
    writeFileSync(join(BASE, outName), canvas.toBuffer('image/png'));
    console.log(`✅ ${outName}`);
}

function drawCircle(ctx: any, x: number, y: number, r: number, color = '#fbbf24') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
}

function drawCallout(ctx: any, x: number, y: number, text: string, color = '#fbbf24', bgColor = 'rgba(251, 191, 36, 0.15)') {
    ctx.font = 'bold 24px sans-serif';
    const m = ctx.measureText(text);
    const pad = 16;
    const bw = m.width + pad * 2;
    const bh = 40;

    ctx.fillStyle = bgColor;
    ctx.fillRect(x - bw / 2, y - bh / 2, bw, bh);
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(x - bw / 2, y - bh / 2, bw, bh);

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
}

function drawArrow(ctx: any, x1: number, y1: number, x2: number, y2: number, color = '#f43f5e') {
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    // 화살표 머리
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLen = 14;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - headLen * Math.cos(angle - 0.5), y2 - headLen * Math.sin(angle - 0.5));
    ctx.lineTo(x2 - headLen * Math.cos(angle + 0.5), y2 - headLen * Math.sin(angle + 0.5));
    ctx.closePath();
    ctx.fill();
}

async function main() {
    // ── 매출 비교 강조 ──
    // 삼성 DS 여전히 매출 우위 강조
    await highlight('08_revenue_compare.png', '08_revenue_hl_samsung.png', (ctx) => {
        drawCallout(ctx, 960, 160, '삼성 DS가 매출 규모에서는 여전히 우위', '#60a5fa');
        // 2025년 삼성 바 강조
        drawCircle(ctx, 1750, 340, 55, '#60a5fa');
    });

    // 하이닉스 급성장 강조
    await highlight('08_revenue_compare.png', '08_revenue_hl_hynix.png', (ctx) => {
        drawCallout(ctx, 960, 160, 'SK하이닉스: 2023 → 2025 매출 3배 성장', '#ef4444');
        drawArrow(ctx, 1520, 810, 1520, 520, '#ef4444');
        drawArrow(ctx, 1690, 650, 1690, 390, '#ef4444');
        drawArrow(ctx, 1810, 490, 1810, 320, '#ef4444');
    });

    // ── 영업이익 비교 강조 ──
    // 2023 양사 적자 강조
    await highlight('09_profit_compare.png', '09_profit_hl_2023.png', (ctx) => {
        drawCallout(ctx, 960, 160, '2023년: 반도체 역사상 최악의 해', '#f43f5e');
        drawCircle(ctx, 1520, 680, 65, '#f43f5e');
    });

    // 2024-2025 역전 강조
    await highlight('09_profit_compare.png', '09_profit_hl_reversal.png', (ctx) => {
        drawCallout(ctx, 960, 160, '2024년부터 하이닉스가 영업이익 역전!', '#ef4444');
        drawCircle(ctx, 1680, 320, 55, '#ef4444');
        drawCircle(ctx, 1800, 240, 55, '#ef4444');
        drawArrow(ctx, 1620, 450, 1680, 370, '#ef4444');
    });

    // ── PS 비교 강조 ──
    // 2015-2022 삼성 우위
    await highlight('10_bonus_compare.png', '10_bonus_hl_past.png', (ctx) => {
        // 과거 삼성 우위 영역
        ctx.fillStyle = 'rgba(59, 130, 246, 0.1)';
        ctx.fillRect(160, 200, 1120, 700);
        drawCallout(ctx, 700, 180, '2015~2022: 삼성이 성과급을 더 많이 지급', '#60a5fa');
    });

    // 2025 역전 강조
    await highlight('10_bonus_compare.png', '10_bonus_hl_2025.png', (ctx) => {
        drawCallout(ctx, 960, 160, '2025년: 하이닉스 2964% vs 삼성 940% — 3.2배 격차!', '#ef4444');
        drawCircle(ctx, 1800, 260, 60, '#ef4444');
        drawArrow(ctx, 1750, 640, 1800, 320, '#ef4444');
    });

    // ── 전망 강조 ──
    // 상한 문제 강조
    await highlight('11_bonus_forecast.png', '11_forecast_hl_cap.png', (ctx) => {
        // 삼성 상한선 표시
        ctx.strokeStyle = '#60a5fa';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(180, 770);
        ctx.lineTo(1780, 770);
        ctx.stroke();
        ctx.setLineDash([]);
        drawCallout(ctx, 500, 750, '삼성 상한선: 1000%', '#60a5fa');
        drawCallout(ctx, 960, 160, '삼성은 이익이 아무리 커져도 1000%에 막힌다', '#fbbf24');
    });

    // 격차 확대 강조
    await highlight('11_bonus_forecast.png', '11_forecast_hl_gap.png', (ctx) => {
        drawCallout(ctx, 960, 160, '2027년 예상 격차: 5배!', '#f43f5e');
        // 격차 화살표
        drawArrow(ctx, 1600, 700, 1600, 200, '#f43f5e');
        drawCallout(ctx, 1600, 450, '격차 계속 확대', '#f43f5e');
    });
}

main().catch(console.error);
