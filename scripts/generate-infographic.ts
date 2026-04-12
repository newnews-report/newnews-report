import puppeteer from 'puppeteer';
import path from 'path';
import fs from 'fs';

const outDir = path.resolve('apps/renderer/out/infographic');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

const SLIDES = [
    {
        filename: '00_title.png',
        html: `
        <div class="slide title-slide">
            <div class="title-badge">VS 비교</div>
            <h1>삼성전자 vs SK하이닉스</h1>
            <h2>복지 완전 비교</h2>
            <div class="divider"></div>
            <p class="subtitle">급여 · 휴가 · 연금 · 의료 · 경조사 · 주거 · 수당</p>
            <div class="logo-row">
                <div class="company samsung">삼성전자</div>
                <div class="vs-circle">VS</div>
                <div class="company hynix">SK하이닉스</div>
            </div>
        </div>`,
    },
    {
        filename: '01_salary.png',
        html: `
        <div class="slide">
            <div class="header">
                <span class="num">01</span>
                <h2>급여 · 복지포인트</h2>
            </div>
            <table>
                <thead>
                    <tr><th class="item-col">항목</th><th class="samsung-col">삼성전자</th><th class="hynix-col">SK하이닉스</th></tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="item">신입 초봉</td>
                        <td class="samsung">5,300만원</td>
                        <td class="hynix win">5,600만원 ✦</td>
                    </tr>
                    <tr>
                        <td class="item">복지포인트</td>
                        <td class="samsung">베네포유<br><span class="big">100만원</span></td>
                        <td class="hynix win">베네피아 240만 + 자연이랑 30만<br>+ 연차소진 시 60만 추가<br><span class="big">최대 330만원</span> ✦</td>
                    </tr>
                </tbody>
            </table>
        </div>`,
    },
    {
        filename: '02_vacation.png',
        html: `
        <div class="slide">
            <div class="header">
                <span class="num">02</span>
                <h2>휴가 · 근무</h2>
            </div>
            <table>
                <thead>
                    <tr><th class="item-col">항목</th><th class="samsung-col">삼성전자</th><th class="hynix-col">SK하이닉스</th></tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="item">패밀리데이</td>
                        <td class="samsung">매월 급여일 주 금요일<br>(선택적 시간근로제)</td>
                        <td class="hynix">매월 둘째 금요일<br>Happy Friday</td>
                    </tr>
                    <tr>
                        <td class="item">연차</td>
                        <td class="samsung">15일 + 재충전휴가 3일<br><span class="big">총 18일</span></td>
                        <td class="hynix win">15일 + 연중휴가 6일<br><span class="big">총 21일</span> ✦</td>
                    </tr>
                    <tr>
                        <td class="item">연차소진 혜택</td>
                        <td class="samsung none">없음</td>
                        <td class="hynix win">80%→20만 / 90%→40만<br>100%→<span class="big">60만원</span> ✦</td>
                    </tr>
                    <tr>
                        <td class="item">명절 연차</td>
                        <td class="samsung none">없음</td>
                        <td class="hynix win">명절+2일 평일 시<br>연차 부여 (미삭감) ✦</td>
                    </tr>
                </tbody>
            </table>
        </div>`,
    },
    {
        filename: '03_pension.png',
        html: `
        <div class="slide">
            <div class="header">
                <span class="num">03</span>
                <h2>개인연금</h2>
            </div>
            <table>
                <thead>
                    <tr><th class="item-col">항목</th><th class="samsung-col">삼성전자</th><th class="hynix-col">SK하이닉스</th></tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="item">납입 기간</td>
                        <td class="samsung win">가입일 ~ 퇴직일<br>(장기 지원) ✦</td>
                        <td class="hynix">10년 (재직 중)</td>
                    </tr>
                    <tr>
                        <td class="item">납입 금액</td>
                        <td class="samsung">월평균 소득의 6%<br>(한도 99만/월)</td>
                        <td class="hynix win">약정 임금의 6%<br>(한도 <span class="big">1,800만/년</span>) ✦</td>
                    </tr>
                    <tr>
                        <td class="item">회사 지원</td>
                        <td class="samsung"><span class="big">3%</span></td>
                        <td class="hynix win"><span class="big">보험료의 50%</span>/월 ✦</td>
                    </tr>
                </tbody>
            </table>
        </div>`,
    },
    {
        filename: '04_medical.png',
        html: `
        <div class="slide">
            <div class="header">
                <span class="num">04</span>
                <h2>의료비 지원</h2>
            </div>
            <table>
                <thead>
                    <tr><th class="item-col">항목</th><th class="samsung-col">삼성전자</th><th class="hynix-col">SK하이닉스</th></tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="item">본인</td>
                        <td class="samsung">급여 항목 본인부담 전액</td>
                        <td class="hynix">급여 항목 전액<br>(연간 한도 1억)</td>
                    </tr>
                    <tr>
                        <td class="item">배우자/자녀</td>
                        <td class="samsung win">급여 항목 <span class="big">전액</span><br>(1만원 이상) ✦</td>
                        <td class="hynix">급여 항목 50%<br>(10만원 이상)</td>
                    </tr>
                    <tr>
                        <td class="item">부모</td>
                        <td class="samsung none">—</td>
                        <td class="hynix win">급여 항목 일부 지원<br>(100만원 이상) ✦</td>
                    </tr>
                    <tr>
                        <td class="item">비급여</td>
                        <td class="samsung win">MRI, CT, 초음파<br>입원 식대 지원 ✦</td>
                        <td class="hynix none">—</td>
                    </tr>
                </tbody>
            </table>
        </div>`,
    },
    {
        filename: '05_tenure.png',
        html: `
        <div class="slide">
            <div class="header">
                <span class="num">05</span>
                <h2>장기근속 포상</h2>
            </div>
            <table class="compact">
                <thead>
                    <tr><th class="item-col">근속</th><th class="samsung-col">삼성전자</th><th class="hynix-col">SK하이닉스</th></tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="item">5년</td>
                        <td class="samsung none">없음</td>
                        <td class="hynix win">10일 + 50만 + 공조5만 ✦</td>
                    </tr>
                    <tr>
                        <td class="item">10년</td>
                        <td class="samsung">10일 + 50만</td>
                        <td class="hynix win">15일 + 100만 + 공조10만 ✦</td>
                    </tr>
                    <tr>
                        <td class="item">15년</td>
                        <td class="samsung">100만</td>
                        <td class="hynix win">10일 + 150만 + 공조15만 ✦</td>
                    </tr>
                    <tr>
                        <td class="item">20년</td>
                        <td class="samsung">10일 + 150만 + 기념패</td>
                        <td class="hynix win">15일 + 200만 + 공조20만 ✦</td>
                    </tr>
                    <tr>
                        <td class="item">25년</td>
                        <td class="samsung">200만</td>
                        <td class="hynix win">10일 + 250만 + 공조25만 ✦</td>
                    </tr>
                    <tr>
                        <td class="item">30년</td>
                        <td class="samsung">10일 + 300만 + 기념패</td>
                        <td class="hynix win">15일 + 300만 + 공조30만 ✦</td>
                    </tr>
                    <tr>
                        <td class="item">35년</td>
                        <td class="samsung">300만</td>
                        <td class="hynix win">10일 + 350만 + 공조35만 ✦</td>
                    </tr>
                    <tr>
                        <td class="item">40년</td>
                        <td class="samsung">8일 + 400만 + 기념패</td>
                        <td class="hynix win">15일 + 400만 + 공조40만 ✦</td>
                    </tr>
                </tbody>
            </table>
        </div>`,
    },
    {
        filename: '06_allowance.png',
        html: `
        <div class="slide">
            <div class="header">
                <span class="num">06</span>
                <h2>수당 · 주택자금</h2>
            </div>
            <table>
                <thead>
                    <tr><th class="item-col">항목</th><th class="samsung-col">삼성전자</th><th class="hynix-col">SK하이닉스</th></tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="item">차량유지비</td>
                        <td class="samsung none">없음</td>
                        <td class="hynix win">과장 10만 / 차장 15만 / 부장 20만 (월) ✦</td>
                    </tr>
                    <tr>
                        <td class="item">유류비/통행료</td>
                        <td class="samsung none">없음</td>
                        <td class="hynix win">부장급: 유류비 20만 + 통행료 3만 (월) ✦</td>
                    </tr>
                    <tr>
                        <td class="item">통신비</td>
                        <td class="samsung none">없음</td>
                        <td class="hynix win">직급 무관 월 3만원 차감 ✦</td>
                    </tr>
                    <tr>
                        <td class="item">주택대출 지역</td>
                        <td class="samsung">평택 한정</td>
                        <td class="hynix win"><span class="big">지역 무관</span> ✦</td>
                    </tr>
                    <tr>
                        <td class="item">주택대출 한도</td>
                        <td class="samsung">1억 (무주택자)</td>
                        <td class="hynix win">1억 (자녀 조건 시 <span class="big">+1억</span>) ✦</td>
                    </tr>
                    <tr>
                        <td class="item">주택대출 상환</td>
                        <td class="samsung">2년거치 + 8년 상환</td>
                        <td class="hynix win">1년거치 + <span class="big">15년</span> 상환 ✦</td>
                    </tr>
                </tbody>
            </table>
        </div>`,
    },
    {
        filename: '07_congrats.png',
        html: `
        <div class="slide">
            <div class="header">
                <span class="num">07</span>
                <h2>경조사 · 출산</h2>
            </div>
            <table>
                <thead>
                    <tr><th class="item-col">항목</th><th class="samsung-col">삼성전자</th><th class="hynix-col">SK하이닉스</th></tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="item">결혼 (본인)</td>
                        <td class="samsung win"><span class="big">200만</span> + 5일 ✦</td>
                        <td class="hynix">150만 + 5일</td>
                    </tr>
                    <tr>
                        <td class="item">결혼 (자녀)</td>
                        <td class="samsung win"><span class="big">200만</span> + 1일 ✦</td>
                        <td class="hynix">150만 + 2일</td>
                    </tr>
                    <tr>
                        <td class="item">형제자매 결혼</td>
                        <td class="samsung">1일 휴가</td>
                        <td class="hynix win">30만 + 2일 ✦</td>
                    </tr>
                    <tr>
                        <td class="item">회갑/칠순</td>
                        <td class="samsung">부모·배우자부모<br>1일 (택1)</td>
                        <td class="hynix win">부모·배우자·조부모·외조부모<br><span class="big">30만 + 2일</span> ✦</td>
                    </tr>
                    <tr class="highlight">
                        <td class="item">출산 (첫째)</td>
                        <td class="samsung">30만</td>
                        <td class="hynix win"><span class="big">100만</span> ✦</td>
                    </tr>
                    <tr class="highlight">
                        <td class="item">출산 (둘째)</td>
                        <td class="samsung">50만</td>
                        <td class="hynix win"><span class="big">100만</span> ✦</td>
                    </tr>
                    <tr class="highlight">
                        <td class="item">출산 (셋째~)</td>
                        <td class="samsung">100만</td>
                        <td class="hynix win"><span class="big">500만</span> ✦</td>
                    </tr>
                </tbody>
            </table>
        </div>`,
    },
];

const CSS = `
    @import url('https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;900&display=swap');

    * { margin: 0; padding: 0; box-sizing: border-box; }

    body {
        width: 1920px;
        height: 1080px;
        font-family: 'Noto Sans KR', 'Malgun Gothic', sans-serif;
        background: #0a0e1a;
        color: #e0e6f0;
    }

    .slide {
        width: 1920px;
        height: 1080px;
        padding: 60px 80px;
        display: flex;
        flex-direction: column;
        background: linear-gradient(160deg, #0a0e1a 0%, #111833 40%, #0d1a2e 100%);
    }

    /* Title slide */
    .title-slide {
        justify-content: center;
        align-items: center;
        text-align: center;
        gap: 20px;
    }
    .title-badge {
        background: linear-gradient(135deg, #3366ff, #6699ff);
        color: #fff;
        font-size: 24px;
        font-weight: 700;
        padding: 8px 32px;
        border-radius: 30px;
        letter-spacing: 4px;
    }
    .title-slide h1 {
        font-size: 72px;
        font-weight: 900;
        background: linear-gradient(to right, #ffffff, #aaccff);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        letter-spacing: -2px;
    }
    .title-slide h2 {
        font-size: 44px;
        font-weight: 700;
        color: #8899bb;
    }
    .divider {
        width: 120px;
        height: 4px;
        background: linear-gradient(to right, #3366ff, #66aaff);
        margin: 10px 0;
        border-radius: 2px;
    }
    .title-slide .subtitle {
        font-size: 26px;
        color: #667799;
        letter-spacing: 2px;
    }
    .logo-row {
        display: flex;
        align-items: center;
        gap: 40px;
        margin-top: 30px;
    }
    .company {
        font-size: 36px;
        font-weight: 900;
        padding: 16px 48px;
        border-radius: 16px;
    }
    .company.samsung {
        background: rgba(20, 78, 204, 0.2);
        border: 2px solid #1428a0;
        color: #5588ff;
    }
    .company.hynix {
        background: rgba(204, 30, 45, 0.15);
        border: 2px solid #cc1e2d;
        color: #ff5566;
    }
    .vs-circle {
        width: 64px;
        height: 64px;
        border-radius: 50%;
        background: linear-gradient(135deg, #ff4466, #ff6644);
        color: #fff;
        font-size: 28px;
        font-weight: 900;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 0 30px rgba(255, 68, 102, 0.4);
    }

    /* Content slides */
    .header {
        display: flex;
        align-items: center;
        gap: 20px;
        margin-bottom: 36px;
        padding-bottom: 20px;
        border-bottom: 2px solid rgba(51, 102, 255, 0.3);
    }
    .header .num {
        font-size: 52px;
        font-weight: 900;
        color: #3366ff;
        opacity: 0.6;
    }
    .header h2 {
        font-size: 44px;
        font-weight: 900;
        color: #ffffff;
    }

    table {
        width: 100%;
        border-collapse: separate;
        border-spacing: 0 8px;
        flex: 1;
    }
    table.compact { border-spacing: 0 4px; }

    thead tr {
        background: none;
    }
    thead th {
        padding: 14px 20px;
        font-size: 22px;
        font-weight: 700;
        text-align: center;
        border-bottom: 2px solid rgba(255,255,255,0.1);
        color: #8899bb;
    }
    th.item-col { width: 18%; text-align: left; }
    th.samsung-col { width: 41%; color: #5588ff; }
    th.hynix-col { width: 41%; color: #ff5566; }

    tbody tr {
        background: rgba(255, 255, 255, 0.03);
        border-radius: 12px;
    }
    tbody tr:hover { background: rgba(255, 255, 255, 0.06); }
    tbody tr.highlight { background: rgba(255, 68, 102, 0.08); }

    td {
        padding: 18px 24px;
        font-size: 22px;
        line-height: 1.5;
        vertical-align: middle;
        text-align: center;
    }
    table.compact td {
        padding: 12px 20px;
        font-size: 20px;
    }
    td.item {
        text-align: left;
        font-weight: 700;
        color: #aabbdd;
        font-size: 24px;
    }
    table.compact td.item { font-size: 21px; }

    td.samsung { color: #c0d0ee; }
    td.hynix { color: #c0d0ee; }
    td.none { color: #556677; font-style: italic; }

    td.win {
        background: rgba(50, 200, 100, 0.08);
        border-left: 3px solid #33cc66;
        font-weight: 500;
    }
    td.samsung.win { border-left-color: #3366ff; background: rgba(51, 102, 255, 0.08); }
    td.hynix.win { border-left-color: #33cc66; background: rgba(50, 200, 100, 0.08); }

    .big {
        font-size: 28px;
        font-weight: 900;
        color: #ffffff;
    }
    table.compact .big { font-size: 24px; }

    /* Watermark */
    .slide::after {
        content: '뉴뉴스 리포트';
        position: absolute;
        bottom: 24px;
        right: 40px;
        font-size: 18px;
        color: rgba(255,255,255,0.15);
        font-weight: 700;
    }
`;

async function main() {
    const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox'] });

    for (const slide of SLIDES) {
        const page = await browser.newPage();
        await page.setViewport({ width: 1920, height: 1080 });

        const html = `<!DOCTYPE html>
<html><head>
<meta charset="utf-8">
<style>${CSS}</style>
</head><body>${slide.html}</body></html>`;

        await page.setContent(html, { waitUntil: 'networkidle0' });
        const outPath = path.join(outDir, slide.filename);
        await page.screenshot({ path: outPath, type: 'png' });
        await page.close();
        console.log(`✅ ${slide.filename}`);
    }

    await browser.close();
    console.log(`\n🎉 ${SLIDES.length}장 생성 완료: ${outDir}`);
}

main().catch(console.error);
