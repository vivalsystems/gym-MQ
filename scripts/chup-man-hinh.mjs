/**
 * Chụp ảnh màn hình SC01–SC39 (GYM-TK-04 mục 5) cho quyển đồ án và slide.
 * Yêu cầu: app đang chạy tại BASE_URL với dữ liệu mẫu vừa nạp (npm run db:seed), máy có Chrome/Chromium.
 * Chạy:    npm run screenshots        (ảnh ghi vào thư mục SHOT_OUT, mặc định screenshots-output)
 * Biến môi trường: BASE_URL, CHROME_PATH, SHOT_OUT, SHOT_SCALE (mặc định 2 = ảnh nét để in).
 * Script chỉ xem trang (không ghi dữ liệu), trừ ảnh SC22 gửi một câu hỏi cho trợ lý ảo.
 */
import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
import path from "node:path";

const B = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = process.env.SHOT_OUT ?? "screenshots-output";
const SCALE = Number(process.env.SHOT_SCALE ?? 2);
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] } : { channel: "chrome" },
);
const done = [];

async function open(user) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SCALE, locale: "vi-VN" });
  const page = await ctx.newPage();
  if (!user) return page;
  await page.goto(B + "/login");
  await page.fill("input[name=username]", user);
  await page.fill("input[name=password]", "123456");
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard**");
  return page;
}
async function shot(page, name, { url, full = false, before } = {}) {
  if (url) await page.goto(B + url);
  if (before) await before(page);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: full });
  done.push(name);
}
/** Đường dẫn của liên kết đầu tiên khớp bộ chọn trên trang url. */
async function firstHref(page, url, selector) {
  await page.goto(B + url);
  return page.locator(selector).first().getAttribute("href");
}

// SC01 Đăng nhập
const anon = await open(null);
await shot(anon, "SC01-dang-nhap", { url: "/login" });

const admin = await open("admin");
await shot(admin, "SC02-dashboard", { url: "/dashboard" });
await shot(admin, "SC03-danh-sach-hoi-vien", { url: "/members" });
await shot(admin, "SC04-them-hoi-vien", { url: "/members/new" });
await shot(admin, "SC05-chi-tiet-hoi-vien", { url: await firstHref(admin, "/members", "tbody a[href^='/members/']"), full: true });
await shot(admin, "SC06-goi-tap", { url: "/packages" });
await shot(admin, "SC07-dang-ky-goi-moi", { url: "/subscriptions/new" });
// SC08: một đăng ký gói PT và một đăng ký đang bảo lưu
const ptSub = await firstHref(admin, "/subscriptions?status=ACTIVE", "tbody tr:has(td:text-matches('^PT ')) a[href^='/subscriptions/']");
if (ptSub) await shot(admin, "SC08-chi-tiet-dang-ky-pt", { url: ptSub, full: true });
const frozen = await firstHref(admin, "/subscriptions?status=FROZEN", "tbody a[href^='/subscriptions/']");
if (frozen) await shot(admin, "SC08b-bao-luu-goi", { url: frozen, full: true });
await shot(admin, "SC09-phieu-thu", { url: "/payments" });
await shot(admin, "SC33-lap-phieu-thu", { url: "/payments/new" });
await shot(admin, "SC10-cong-no", { url: "/debts" });
await shot(admin, "SC11-check-in", { url: "/checkin" });
await shot(admin, "SC12-lich-lop-tuan", { url: "/classes" });
const cls = await firstHref(admin, "/classes", "a[href^='/classes/']");
if (cls) await shot(admin, "SC12b-chi-tiet-buoi-lop", { url: cls });
await shot(admin, "SC13-lich-pt", { url: "/pt" });
await shot(admin, "SC14-nhan-vien", { url: "/employees" });
await shot(admin, "SC15-cham-cong", { url: "/attendance" });
await shot(admin, "SC16-hoa-hong", { url: "/commissions" });
await shot(admin, "SC17-bang-luong", { url: "/payroll" });
const pr = await firstHref(admin, "/payroll", "a[href^='/payroll/']");
if (pr) await shot(admin, "SC17b-chi-tiet-bang-luong", { url: pr, full: true });
await shot(admin, "SC18-bao-cao", { url: "/reports", full: true });
await shot(admin, "SC18b-giu-chan-hoi-vien", { url: "/reports/giu-chan", full: true });
await shot(admin, "SC18c-doanh-thu-chua-thuc-hien", { url: "/reports/doanh-thu-chua-thuc-hien", full: true });
await shot(admin, "SC19-tham-so", { url: "/settings", full: true });
const print = await firstHref(admin, ptSub ?? "/subscriptions", "a[href*='/print']");
if (print) await shot(admin, "SC20-phieu-thu-in", { url: print });
await shot(admin, "SC21-nhat-ky-thao-tac", { url: "/audit" });
// SC22: chatbot tư vấn khách hàng (trang công khai, mở bằng phiên chưa đăng nhập)
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: SCALE, locale: "vi-VN" });
  const kh = await ctx.newPage();
  const hoi = async (p, q, n) => {
    await p.fill("input[aria-label='Câu hỏi cho trợ lý']", q);
    await p.click("button:has-text('Gửi')");
    await p.locator("[data-role=assistant]").nth(n).waitFor({ timeout: 30000 });
  };
  await shot(kh, "SC22-tu-van-khach-hang", { url: "/tu-van", before: async (p) => { await hoi(p, "Bảng giá gói tập", 1); await hoi(p, "Lịch lớp ngày mai", 2); } });
  await shot(kh, "SC22b-tu-van-tra-cuu-goi", { url: "/tu-van", before: async (p) => { await hoi(p, "Tra cứu gói của tôi", 1); } });
}

// SC24–SC28: cổng hội viên trên khung điện thoại (tài khoản mẫu HV0001, mật khẩu 123456)
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SCALE, locale: "vi-VN" });
  const hv = await ctx.newPage();
  await shot(hv, "SC24-cong-dang-nhap", { url: "/hoi-vien/dang-nhap" });
  await shot(hv, "SC25-cong-kich-hoat", { url: "/hoi-vien/kich-hoat" });
  await hv.goto(B + "/hoi-vien/dang-nhap");
  await hv.fill("input[name=keyword]", process.env.SHOT_MEMBER ?? "HV0001");
  await hv.fill("input[name=password]", "123456");
  await hv.click("button[type=submit]");
  await hv.waitForURL(/\/hoi-vien$/);
  await shot(hv, "SC26-the-qr", { url: "/hoi-vien", before: (p) => p.locator("[data-testid=member-qr][data-token]").waitFor() });
  await shot(hv, "SC27-tu-dat-lop", { url: "/hoi-vien/lop-nhom" });
  await shot(hv, "SC28-goi-cua-toi", { url: "/hoi-vien/goi-tap" });
  await shot(hv, "SC34-lien-he-phong-gym", { url: "/hoi-vien/lien-he", full: true });
  await shot(hv, "SC36-danh-gia-buoi-tap", { url: "/hoi-vien/danh-gia", full: true });
}
// SC29–SC30: yêu cầu lịch tập; hội viên có gói PT lấy từ chính yêu cầu mẫu
{
  const lt = await open("letan");
  await shot(lt, "SC29-yeu-cau-lich-tap", { url: "/yeu-cau-lich", full: true });
  const ma = (await lt.locator("[data-testid=yeu-cau]").first().innerText()).match(/HV\d+/)?.[0];
  if (ma) {
    const hv = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SCALE, locale: "vi-VN" })).newPage();
    await hv.goto(B + "/hoi-vien/dang-nhap");
    await hv.fill("input[name=keyword]", ma);
    await hv.fill("input[name=password]", "123456");
    await hv.click("button[type=submit]");
    await hv.waitForURL(/\/hoi-vien$/);
    await shot(hv, "SC30-cong-lich-pt", { url: "/hoi-vien/lich-pt", full: true });
  }
}

// SC37: đánh giá của hội viên, bản quản lý và bản HLV
await shot(await open("admin"), "SC37-danh-gia-quan-ly", { url: "/danh-gia" });
await shot(await open("pt1"), "SC37b-danh-gia-hlv", { url: "/danh-gia" });

// SC31–SC32: đăng ký hội viên trực tuyến (hai đăng ký mẫu của seed)
{
  const kh = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SCALE, locale: "vi-VN" })).newPage();
  await shot(kh, "SC31-dang-ky-truc-tuyen", { url: "/dang-ky", full: true });
  await shot(await open("letan"), "SC32-duyet-dang-ky", { url: "/duyet-dang-ky", full: true });
}

await shot(await open("letan"), "SC35-tin-hoi-vien", { url: "/tin-hoi-vien", full: true });
// SC38–SC39: khách tiềm năng của sale1 (dữ liệu mẫu của seed), và form lập gói của lễ tân
{
  const s = await open("sale1");
  await shot(s, "SC38-khach-tiem-nang", { url: "/khach-tiem-nang" });
  await s.locator("tbody a", { hasText: "Đinh Thảo Vy" }).click();
  await s.waitForURL(/\/khach-tiem-nang\/\d+$/);
  await shot(s, "SC39-chi-tiet-khach-tiem-nang", { url: new URL(s.url()).pathname, full: true });
  const lt = await open("letan");
  await lt.goto(B + "/dashboard");
  const lap = await lt.locator("[data-testid=viec-lap-goi] a").first().getAttribute("href");
  await shot(lt, "SC07c-lap-goi-tu-khach-tiem-nang", { url: lap });
}

// Tổng quan theo vai trò
await shot(await open("letan"), "SC02b-dashboard-le-tan", { url: "/dashboard" });
await shot(await open("pt1"), "SC02c-dashboard-hlv", { url: "/dashboard" });
await shot(await open("sale1"), "SC02d-dashboard-sale", { url: "/dashboard" });

await browser.close();
console.log(`Đã chụp ${done.length} ảnh vào ${OUT}:\n${done.join("\n")}`);
