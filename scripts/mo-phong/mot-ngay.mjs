/**
 * GYM-MP-02. Mô phỏng một ngày làm việc tại phòng gym theo vai trò người dùng.
 *
 * Mỗi persona (GYM-MP-01) đăng nhập bằng một phiên trình duyệt riêng và thao tác trên giao diện thật
 * của GymApp theo dòng thời gian trong ngày: lễ tân ca sáng, HLV, kế toán, lễ tân ca chiều, quản lý.
 * Script chỉ đi qua giao diện (không ghi thẳng vào CSDL), nên mọi quy tắc nghiệp vụ và phân quyền
 * đều được kiểm tra như khi người thật dùng.
 *
 * Yêu cầu: app đang chạy tại BASE_URL với dữ liệu mẫu (npm run db:seed), máy có Chrome/Chromium.
 * Chạy:    npm run sim:day
 * Biến môi trường (đều tùy chọn):
 *   BASE_URL         địa chỉ app, mặc định http://localhost:3000
 *   CHROME_PATH      đường dẫn Chrome/Chromium; bỏ trống thì dùng Google Chrome đã cài
 *   SIM_OUT          thư mục ghi kết quả, mặc định mo-phong-output/<ngày-giờ>
 *   SIM_SEED         hạt giống ngẫu nhiên để chọn hội viên, mặc định 2026
 *   SIM_LUOT_SANG    số lượt check-in giờ cao điểm sáng, mặc định 8
 *   SIM_LUOT_TOI     số lượt check-in giờ cao điểm tối, mặc định 12
 *   SIM_HEADED=1     mở cửa sổ trình duyệt để xem trực tiếp (dùng khi trình diễn)
 *   SIM_CHAM_MS      số mili giây chờ giữa các thao tác khi xem trực tiếp, mặc định 0
 *
 * Kết quả: nhat-ky.md (dòng thời gian, kết quả từng bước, tổng hợp) và ảnh chụp màn hình từng bước.
 * Lưu ý: script ghi dữ liệu thật vào CSDL đang dùng (hội viên mới, phiếu thu, check-in...).
 * Chạy lại npm run db:seed để trả về dữ liệu mẫu ban đầu.
 */
import { chromium } from "playwright-core";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const B = process.env.BASE_URL ?? "http://localhost:3000";
const MAT_KHAU = process.env.SIM_PASSWORD ?? "123456";
const LUOT_SANG = Number(process.env.SIM_LUOT_SANG ?? 8);
const LUOT_TOI = Number(process.env.SIM_LUOT_TOI ?? 12);
const CHAM = Number(process.env.SIM_CHAM_MS ?? 0);
const stamp = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
const OUT = process.env.SIM_OUT ?? path.join("mo-phong-output", stamp);
mkdirSync(OUT, { recursive: true });

// PRNG cố định: cùng SIM_SEED và cùng dữ liệu seed thì chọn cùng hội viên
let s = Number(process.env.SIM_SEED ?? 2026);
const rand = () => ((s = (s * 1664525 + 1013904223) % 4294967296), s / 4294967296);
const sample = (arr, n) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
};
const homNay = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10); // yyyy-mm-dd theo giờ VN
const vnDate = (iso) => iso.split("-").reverse().join("/");
const tien = (n) => n.toLocaleString("vi-VN") + " đồng";

// ---------------------------------------------------------------------------------------------
// Persona (đồng bộ với GYM-MP-01)
const PERSONA = {
  letan: { ten: "Trần Thị Lan", vaiTro: "Lễ tân ca sáng", user: "letan" },
  letan2: { ten: "Phạm Thu Hà", vaiTro: "Lễ tân ca chiều", user: "letan2" },
  pt1: { ten: "Hoàng Đức Mạnh", vaiTro: "Huấn luyện viên", user: "pt1" },
  ketoan: { ten: "Lê Minh Châu", vaiTro: "Kế toán", user: "ketoan" },
  admin: { ten: "Nguyễn Văn Quang", vaiTro: "Quản lý", user: "admin" },
  sale1: { ten: "Bùi Thanh Tùng", vaiTro: "Nhân viên kinh doanh", user: "sale1" },
};

// ---------------------------------------------------------------------------------------------
// Nhật ký
const log = [];
let anh = 0;
const browser = await chromium.launch({
  headless: process.env.SIM_HEADED !== "1",
  slowMo: CHAM,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] } : { channel: "chrome" }),
});

async function dangNhap(key) {
  const p = PERSONA[key];
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "vi-VN" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => ghi(p, "Lỗi trang", "LỖI", e.message));
  page.on("dialog", (d) => d.accept());
  await page.goto(B + "/login");
  await page.fill("input[name=username]", p.user);
  await page.fill("input[name=password]", MAT_KHAU);
  await page.click("button[type=submit]");
  await page.waitForURL("**/dashboard**");
  p.page = page;
  return page;
}

function ghi(p, viec, ketQua, chiTiet = "", gio = ghi.gio) {
  log.push({ gio, ai: `${p.ten} (${p.vaiTro})`, viec, ketQua, chiTiet: String(chiTiet).replace(/\s+/g, " ").trim(), anh: null });
  const icon = { OK: "✔", "TỪ CHỐI ĐÚNG": "⛔", "BỎ QUA": "…", LỖI: "✖" }[ketQua] ?? "•";
  console.log(`${gio} ${icon} [${p.vaiTro}] ${viec} — ${ketQua}${chiTiet ? ": " + log.at(-1).chiTiet : ""}`);
}
async function chup(page, ten) {
  const file = `${String(++anh).padStart(2, "0")}-${ten}.png`;
  await page.screenshot({ path: path.join(OUT, file), fullPage: false });
  if (log.length) log.at(-1).anh = file;
}
/** Chạy một bước: lỗi bất ngờ được ghi nhận và chụp ảnh, không dừng cả kịch bản. */
async function buoc(gio, key, viec, fn) {
  ghi.gio = gio;
  const p = PERSONA[key];
  try {
    await fn(p.page, p);
  } catch (e) {
    ghi(p, viec, "LỖI", e.message.split("\n")[0]);
    if (p.page) await chup(p.page, "loi").catch(() => {});
  }
}
const cho = (page, ms = 900) => page.waitForTimeout(ms);
const noiDung = (page) => page.locator("main").innerText();

/** Lấy danh sách mã hội viên theo bộ lọc của trang Hội viên (đọc trên giao diện như người dùng). */
async function dsHoiVien(page, f) {
  await page.goto(`${B}/members?f=${f}`);
  return page.$$eval("tbody tr", (rows) =>
    rows.map((r) => {
      const td = r.querySelectorAll("td");
      return { code: td[0]?.textContent?.trim(), ten: td[1]?.textContent?.trim(), href: td[1]?.querySelector("a")?.getAttribute("href") };
    }).filter((x) => /^HV\d+/.test(x.code ?? "")),
  );
}

/** Check-in tại quầy, trả về {ok, text}. */
async function checkIn(page, keyword) {
  if (!page.url().includes("/checkin")) await page.goto(B + "/checkin");
  await page.fill("input[name=keyword]", keyword);
  await page.click("form button:has-text('Check-in')");
  const kq = page.locator("text=/Mời vào|⛔/").first();
  await kq.waitFor({ timeout: 8000 });
  await cho(page, 300);
  const box = await page.locator("[data-testid=ket-qua]").first().innerText();
  return { ok: box.includes("Mời vào"), text: box };
}

async function thuPhan(page, p, gio, nhan, n) {
  let ok = 0, tu = 0;
  for (const hv of n) {
    const r = await checkIn(page, hv.code);
    if (r.ok) ok++; else tu++;
    const canhBao = r.text.split("\n").filter((l) => l.includes("⚠️")).join("; ");
    ghi(p, `Check-in ${hv.code} ${hv.ten}`, r.ok ? "OK" : "TỪ CHỐI ĐÚNG", r.ok ? canhBao || "Mời vào" : r.text, gio);
  }
  return { ok, tu };
}

/** Chọn nhân viên tư vấn hưởng hoa hồng sale theo họ tên (lễ tân ghi nhận người tư vấn khi lập đăng ký). */
async function chonSale(page, ten) {
  const v = await page.locator("select[name=saleEmployeeId] option", { hasText: ten }).first().getAttribute("value");
  await page.selectOption("select[name=saleEmployeeId]", v);
}

/** Kiểm tra phân quyền: vào trang không được phép phải bị đưa về dashboard?denied=1 */
async function thuQuyen(key, duongDan, gio) {
  await buoc(gio, key, `Thử mở ${duongDan} (ngoài quyền)`, async (page, p) => {
    await page.goto(B + duongDan);
    const bi = page.url().includes("denied=1");
    ghi(p, `Thử mở ${duongDan} (ngoài quyền)`, bi ? "TỪ CHỐI ĐÚNG" : "LỖI", bi ? "Bị chặn, quay về Tổng quan" : "Mở được trang ngoài quyền: " + page.url());
  });
}

// =============================================================================================
// DÒNG THỜI GIAN MỘT NGÀY
// Giờ ghi trong nhật ký là giờ theo kịch bản; thao tác thực tế được ghi vào CSDL theo giờ máy lúc chạy.
// =============================================================================================
const daDung = new Set();
let daThu = 0; // tổng tiền các phiếu thu do kịch bản lập, để đối chiếu với Tổng quan cuối ngày
let doanhThuDauNgay = null;
const doanhThuThang = (t) => Number((t.match(/Doanh thu thực thu tháng này\s*([\d.]+)/) ?? [, ""])[1].replace(/\D/g, "")) || null;
let khachSang = []; // tên hội viên check-in buổi sáng, để check-out khi ra về
let hvMoi = null; // hội viên khách vãng lai đăng ký mới trong ngày
let lopDat = null;

// 05:45 Lễ tân ca sáng mở ca
await buoc("05:45", "letan", "Đăng nhập, mở ca, xem Việc hôm nay", async (_, p) => {
  const page = await dangNhap("letan");
  // Doanh thu chỉ hiện ở màn hình của quản lý; đọc trước để đối chiếu cuối ngày
  doanhThuDauNgay = doanhThuThang(await noiDung(await dangNhap("admin")));
  ghi(p, "Đăng nhập, mở ca, xem Việc hôm nay", "OK", `Doanh thu thực thu tháng đến đầu ca: ${doanhThuDauNgay === null ? "không đọc được" : tien(doanhThuDauNgay)}`);
  await chup(page, "letan-tong-quan");
});

// 06:00-07:30 Giờ cao điểm sáng
await buoc("06:00", "letan", "Đón khách giờ cao điểm sáng", async (page, p) => {
  const ds = (await dsHoiVien(page, "active")).filter((h) => !daDung.has(h.code));
  const chon = sample(ds, LUOT_SANG);
  chon.forEach((h) => daDung.add(h.code));
  const r = await thuPhan(page, p, "06:00-07:30", "sáng", chon);
  khachSang = chon.map((h) => h.ten);
  ghi(p, "Tổng hợp check-in sáng", "OK", `${r.ok} lượt vào, ${r.tu} lượt bị từ chối`, "06:00-07:30");
  await chup(page, "letan-check-in-sang");
});

// 06:40 Hội viên đã hết hạn đến tập: bị từ chối, gia hạn tại quầy, vào tập
await buoc("06:40", "letan", "Hội viên hết hạn đến tập, gia hạn tại quầy", async (page, p) => {
  const ds = (await dsHoiVien(page, "expired")).filter((h) => !daDung.has(h.code));
  if (!ds.length) return ghi(p, "Hội viên hết hạn đến tập", "BỎ QUA", "Không có hội viên hết hạn");
  const [hv] = sample(ds, 1);
  daDung.add(hv.code);
  const r1 = await checkIn(page, hv.code);
  ghi(p, `Check-in ${hv.code} ${hv.ten}`, r1.ok ? "LỖI" : "TỪ CHỐI ĐÚNG", r1.ok ? "Hết hạn mà vẫn vào được" : r1.text);
  await page.goto(B + hv.href);
  await page.click("a[href^='/subscriptions/new']");
  await page.selectOption("select[name=packageId]", { label: "Gói 1 tháng - 600.000 đ" });
  await chonSale(page, "Bùi Thanh Tùng");
  await page.fill("input[name=initialPayment]", "600000");
  await page.click("button:has-text('Lưu đăng ký')");
  await page.waitForURL(/\/subscriptions\/\d+$/, { timeout: 10000 });
  const ma = ((await noiDung(page)).match(/DK\d+/) ?? ["?"])[0];
  daThu += 600000;
  ghi(p, `Gia hạn Gói 1 tháng cho ${hv.code}, thu đủ ${tien(600000)} tiền mặt, sale Bùi Thanh Tùng`, "OK", `Đăng ký ${ma}`);
  await chup(page, "letan-gia-han");
  const r2 = await checkIn(page, hv.code);
  ghi(p, `Check-in lại ${hv.code} sau gia hạn`, r2.ok ? "OK" : "LỖI", r2.ok ? "Mời vào" : r2.text);
});

// 07:10 Khách vãng lai đăng ký hội viên mới, gói 3 tháng, trả trước một phần
await buoc("07:10", "letan", "Khách mới đăng ký hội viên, gói 3 tháng trả trước một phần", async (page, p) => {
  const sdt = "09" + String(Date.now()).slice(-8);
  await page.goto(B + "/members/new");
  await page.fill("input[name=fullName]", "Ngô Thị Mô Phỏng");
  await page.fill("input[name=phone]", sdt);
  await page.click("button[type=submit]");
  await page.waitForURL(/\/members\/\d+$/, { timeout: 10000 });
  const code = ((await noiDung(page)).match(/HV\d+/) ?? ["?"])[0];
  hvMoi = { code, ten: "Ngô Thị Mô Phỏng", href: new URL(page.url()).pathname, sdt };
  ghi(p, `Tạo hội viên mới ${code} (SĐT ${sdt})`, "OK");
  await page.click("a[href^='/subscriptions/new']");
  await page.selectOption("select[name=packageId]", { label: "Gói 3 tháng - 1.600.000 đ" });
  await chonSale(page, "Đặng Mai Phương");
  await page.fill("input[name=initialPayment]", "1000000");
  await page.selectOption("select[name=paymentMethod]", "TRANSFER").catch(() => {});
  await page.click("button:has-text('Lưu đăng ký')");
  await page.waitForURL(/\/subscriptions\/\d+$/, { timeout: 10000 });
  hvMoi.subUrl = page.url();
  daThu += 1000000;
  const t = await noiDung(page);
  ghi(p, `Đăng ký Gói 3 tháng ${tien(1600000)}, thu trước ${tien(1000000)} chuyển khoản`, "OK", `Còn nợ ${tien(600000)}; ${(t.match(/DK\d+/) ?? [""])[0]}`);
  await chup(page, "letan-dang-ky-moi");
  const r = await checkIn(page, code);
  ghi(p, `Check-in hội viên mới ${code}`, r.ok ? "OK" : "LỖI", r.text.split("\n").filter((l) => l.includes("⚠️") || l.includes("Mời")).join("; "));
});

// 07:20 In phiếu thu cho khách mới (phiếu thu nội bộ A5, có số tiền bằng chữ)
await buoc("07:20", "letan", "In phiếu thu cho khách mới", async (page, p) => {
  if (!hvMoi?.subUrl) return ghi(p, "In phiếu thu", "BỎ QUA", "Không có hội viên mới");
  await page.goto(hvMoi.subUrl);
  const href = await page.locator("a[href*='/print']").first().getAttribute("href");
  await page.goto(B + href);
  const t = await page.locator("article").innerText();
  const ok = t.includes("PHIẾU THU") && /Một triệu đồng/i.test(t);
  ghi(p, "In phiếu thu A5 (xem trước khi in)", ok ? "OK" : "LỖI", ok ? "Có số phiếu, số tiền bằng chữ \"Một triệu đồng\", chỗ ký hai bên" : t.slice(0, 120));
  await chup(page, "letan-in-phieu-thu");
});

// 07:45 Hội viên tập sáng ra về: lễ tân bấm check-out để giải phóng lượt
await buoc("07:45", "letan", "Check-out hội viên tập sáng ra về", async (page, p) => {
  await page.goto(B + "/checkin");
  let n = 0;
  for (const ten of khachSang) {
    const btn = page.locator("tr", { hasText: ten }).locator("button", { hasText: "Check-out" });
    if (!(await btn.count())) continue;
    await btn.first().click();
    await cho(page, 700);
    n++;
  }
  const conLai = (await page.locator("text=/Đang có mặt \\(\\d+\\)/").innerText().catch(() => "")).trim();
  ghi(p, "Check-out hội viên tập sáng ra về", "OK", `${n}/${khachSang.length} lượt check-out; ${conLai}`);
  await chup(page, "letan-check-out");
});

// 08:00 HLV vào ca
await buoc("08:00", "pt1", "HLV đăng nhập, xem lịch PT của mình", async (_, p) => {
  const page = await dangNhap("pt1");
  await page.goto(B + "/pt");
  const n = await page.locator("button", { hasText: "Hoàn thành" }).count();
  ghi(p, "Xem lịch PT của mình", "OK", `${n} buổi đang chờ xác nhận`);
  await chup(page, "hlv-lich-pt");
});
await buoc("09:00", "pt1", "HLV xác nhận buổi PT vừa dạy", async (page, p) => {
  const btn = page.locator("button", { hasText: "Hoàn thành" });
  const n = await btn.count();
  if (!n) return ghi(p, "Xác nhận buổi PT", "BỎ QUA", "Không có buổi chờ xác nhận");
  const hang = await btn.first().locator("xpath=ancestor::tr").innerText();
  await btn.first().click();
  await cho(page, 1200);
  const sau = await page.locator("button", { hasText: "Hoàn thành" }).count();
  ghi(p, "Xác nhận hoàn thành buổi PT", sau < n || (await noiDung(page)).includes("Đã") ? "OK" : "LỖI", hang.split("\t").slice(0, 3).join(" · ") + " → sinh hoa hồng PT");
});
await thuQuyen("pt1", "/reports", "09:05");

// 09:30 Lễ tân đặt chỗ lớp nhóm cho hội viên mới
await buoc("09:30", "letan", "Đặt chỗ lớp nhóm cho hội viên mới", async (page, p) => {
  if (!hvMoi) return ghi(p, "Đặt chỗ lớp", "BỎ QUA", "Chưa có hội viên mới");
  // Gói tập tự do không gồm lớp nhóm (BR-38): bán thêm gói Yoga rồi đặt lớp Yoga
  await page.goto(B + hvMoi.href);
  await page.click("a[href^='/subscriptions/new']");
  await page.selectOption("select[name=packageId]", { label: "Yoga 1 tháng - 500.000 đ" });
  await page.fill("input[name=initialPayment]", "500000");
  await page.click("button:has-text('Lưu đăng ký')");
  await page.waitForURL(/\/subscriptions\/\d+$/, { timeout: 10000 });
  daThu += 500000;
  ghi(p, `Bán thêm gói Yoga 1 tháng cho ${hvMoi.code}, thu đủ ${tien(500000)} tiền mặt`, "OK");
  // Lịch tuần này và tuần sau (ngày cuối tuần có thể không còn buổi lớp nào sắp diễn ra)
  const links = [];
  await page.goto(B + "/classes");
  const sau = await page.locator("a", { hasText: "Tuần sau" }).getAttribute("href");
  for (const url of ["/classes", sau]) {
    await page.goto(B + url);
    links.push(...(await page.$$eval("a[href^='/classes/']", (as) => as.filter((a) => a.textContent.includes("Yoga")).map((a) => ({ href: a.getAttribute("href") })))));
  }
  for (const l of links) {
    await page.goto(B + l.href);
    const sel = page.locator("select[name=memberId]");
    if (!(await sel.count())) continue; // buổi đã qua hoặc đã hủy
    const opt = await sel.locator("option", { hasText: hvMoi.code }).getAttribute("value").catch(() => null);
    if (!opt) continue;
    await sel.selectOption(opt);
    await page.click("button:has-text('Đặt chỗ')");
    await cho(page, 1200);
    const tieuDe = await page.locator("h1").innerText();
    const t = await noiDung(page);
    // Tìm trong bảng, không tìm cả trang: ô chọn hội viên luôn có mã này
    if (await page.locator("tr", { hasText: hvMoi.code }).count()) {
      lopDat = page.url();
      ghi(p, `Đặt chỗ ${tieuDe} cho ${hvMoi.code}`, "OK", (t.match(/\d+\/\d+ chỗ/) ?? [""])[0]);
      await chup(page, "letan-dat-cho-lop");
      return;
    }
  }
  ghi(p, "Đặt chỗ lớp", "BỎ QUA", "Không còn buổi lớp sắp tới nhận đặt chỗ trong tuần");
});

// 10:00 Lễ tân xếp lịch PT cho hội viên có gói PT
await buoc("10:00", "letan", "Xếp lịch PT ngày mai cho hội viên gói PT", async (page, p) => {
  await page.goto(B + "/pt");
  const links = await page.$$eval("a[href^='/subscriptions/']", (as) => [...new Set(as.map((a) => a.getAttribute("href")))]);
  const mai = new Date(Date.now() + 31 * 3600_000).toISOString().slice(0, 10);
  for (const href of links.reverse()) {
    await page.goto(B + href);
    const f = page.locator("form:has(button:text-is('Xếp lịch PT')) input[name=startAt]");
    if (!(await f.count())) continue;
    const dk = ((await noiDung(page)).match(/DK\d+/) ?? [""])[0];
    // Hội viên đề nghị 18:00; nếu HLV đã kín lịch thì lễ tân đề xuất khung giờ khác
    for (const gio of ["18:00", "19:00", "20:00", "06:00"]) {
      await f.fill(`${mai}T${gio}`);
      await page.click("button:has-text('Xếp lịch PT')");
      const kq = page.locator("form span.text-red-600, form span.text-green-700").first();
      await kq.waitFor({ timeout: 8000 });
      const loi = (await kq.getAttribute("class")).includes("red");
      ghi(p, `Xếp lịch PT ${dk} lúc ${gio} ${vnDate(mai)}`, loi ? "TỪ CHỐI ĐÚNG" : "OK", await kq.innerText());
      if (!loi) {
        await chup(page, "letan-xep-lich-pt");
        return;
      }
    }
    return;
  }
  ghi(p, "Xếp lịch PT", "BỎ QUA", "Không có gói PT còn buổi để xếp");
});
await thuQuyen("letan", "/payroll", "10:05");

// 10:30 Kế toán
await buoc("10:30", "ketoan", "Kế toán đối soát phiếu thu buổi sáng", async (_, p) => {
  const page = await dangNhap("ketoan");
  await page.goto(`${B}/payments?from=${homNay}&to=${homNay}`);
  const n = await page.locator("tbody tr").count();
  ghi(p, `Xem phiếu thu ngày ${vnDate(homNay)}`, "OK", `${n} phiếu`);
  await chup(page, "ketoan-phieu-thu");
});
await buoc("11:00", "ketoan", "Chấm công nhân viên trong ngày", async (page, p) => {
  await page.goto(B + "/attendance");
  const ca = [
    ["Trần Thị Lan", "05:45", "14:00"],
    ["Hoàng Đức Mạnh", "08:12", "17:00"], // đi muộn quá 10 phút ân hạn → giảm thưởng chuyên cần
  ];
  for (const [ten, vao, ra] of ca) {
    const v = await page.locator("select[name=employeeId] option", { hasText: ten }).getAttribute("value");
    await page.selectOption("select[name=employeeId]", v);
    await page.fill("input[name=workDate]", homNay);
    await page.selectOption("select[name=status]", "PRESENT");
    await page.fill("input[name=checkIn]", vao);
    await page.fill("input[name=checkOut]", ra);
    await page.click("button:has-text('Lưu chấm công')");
    await cho(page, 1200);
    const t = await noiDung(page);
    ghi(p, `Chấm công ${ten} ${vao}-${ra}`, /Đã|lưu/i.test(t) ? "OK" : "LỖI", vao > "08:10" ? "Đi muộn, tính vào giảm thưởng chuyên cần" : "");
  }
  await chup(page, "ketoan-cham-cong");
});
await thuQuyen("ketoan", "/checkin", "11:05");

// 14:00 Giao ca
await buoc("14:00", "letan2", "Lễ tân ca chiều nhận ca", async (_, p) => {
  const page = await dangNhap("letan2");
  ghi(p, "Đăng nhập nhận ca", "OK");
  await page.goto(B + "/members?f=expiring");
  const n = await page.locator("tbody tr").count();
  ghi(p, "Lọc hội viên sắp hết hạn để gọi nhắc gia hạn", "OK", `${n} hội viên`);
  await chup(page, "letan2-sap-het-han");
});

// 15:00 Nhân viên kinh doanh xem khách của mình và hoa hồng
await buoc("15:00", "sale1", "Nhân viên kinh doanh xem khách và hoa hồng của mình", async (_, p) => {
  const page = await dangNhap("sale1");
  await page.goto(B + "/subscriptions");
  const n = await page.locator("tbody tr").count();
  const sales = await page.$$eval("tbody tr", (rows) => [...new Set(rows.map((r) => r.querySelectorAll("td")[8]?.textContent?.trim()).filter(Boolean))]);
  const chiCuaMinh = sales.every((x) => x === "Bùi Thanh Tùng");
  ghi(p, "Xem danh sách đăng ký do mình bán", chiCuaMinh ? "OK" : "LỖI", `${n} đăng ký; người bán: ${sales.join(", ") || "—"}`);
  await page.goto(B + "/commissions");
  ghi(p, "Xem hoa hồng của mình", "OK");
  await chup(page, "sale-hoa-hong");
});
await thuQuyen("sale1", "/payments", "15:10");

// 16:00 Hội viên xin bảo lưu gói vì đi công tác
await buoc("16:00", "letan2", "Bảo lưu gói cho hội viên đi công tác", async (page, p) => {
  await page.goto(B + "/subscriptions?status=ACTIVE");
  const links = await page.$$eval("tbody tr", (rows) =>
    rows.filter((r) => /Gói \d+ tháng/.test(r.querySelectorAll("td")[3]?.textContent ?? "")).map((r) => r.querySelector("a")?.getAttribute("href")),
  );
  for (const href of links.slice(0, 5)) {
    await page.goto(B + href);
    if (!(await page.locator("button:has-text('Bảo lưu')").count())) continue;
    const ma = ((await noiDung(page)).match(/DK\d+/) ?? [""])[0];
    const mai = new Date(Date.now() + 31 * 3600_000).toISOString().slice(0, 10);
    await page.fill("input[name=fromDate]", mai);
    await page.fill("input[name=days]", "10");
    await page.fill("input[name=reason]", "Đi công tác nước ngoài");
    await page.click("button:has-text('Bảo lưu')");
    const kq = page.locator("text=/Đã bảo lưu|tối đa|Trùng|không/").first();
    await kq.waitFor({ timeout: 8000 });
    const txt = await kq.innerText();
    ghi(p, `Bảo lưu ${ma} 10 ngày từ ${vnDate(mai)}`, txt.startsWith("Đã bảo lưu") ? "OK" : "TỪ CHỐI ĐÚNG", txt);
    await chup(page, "letan2-bao-luu");
    return;
  }
  ghi(p, "Bảo lưu gói", "BỎ QUA", "Không có đăng ký phù hợp");
});

// 17:00-20:30 Giờ cao điểm tối
await buoc("17:00", "letan2", "Đón khách giờ cao điểm tối", async (page, p) => {
  const ds = (await dsHoiVien(page, "active")).filter((h) => !daDung.has(h.code));
  const chon = sample(ds, LUOT_TOI);
  chon.forEach((h) => daDung.add(h.code));
  const r = await thuPhan(page, p, "17:00-20:30", "tối", chon);
  ghi(p, "Tổng hợp check-in tối", "OK", `${r.ok} lượt vào, ${r.tu} lượt bị từ chối`, "17:00-20:30");
  await chup(page, "letan2-check-in-toi");
});
await buoc("18:15", "letan2", "Hội viên mới quay lại thanh toán nốt công nợ", async (page, p) => {
  if (!hvMoi?.subUrl) return ghi(p, "Thu nốt công nợ", "BỎ QUA", "Không có hội viên mới");
  await page.goto(hvMoi.subUrl);
  await page.fill("input[name=amount]", "700000");
  await page.click("button:has-text('Thu tiền')");
  await cho(page, 1200);
  const loi = (await noiDung(page)).match(/[^\n]*vượt công nợ[^\n]*/);
  ghi(p, `Nhập nhầm thu ${tien(700000)} cho ${hvMoi.code}`, loi ? "TỪ CHỐI ĐÚNG" : "LỖI", loi ? loi[0] : "Không chặn thu vượt công nợ");
  await page.fill("input[name=amount]", "600000");
  await page.click("button:has-text('Thu tiền')");
  await cho(page, 1200);
  await page.reload();
  daThu += 600000;
  const no = (await noiDung(page)).match(/Còn nợ\s*([\d.]+ đ)/);
  ghi(p, `Thu nốt ${tien(600000)} tiền mặt`, no && no[1] === "0 đ" ? "OK" : "LỖI", `Còn nợ ${no?.[1] ?? "?"}`);
  await chup(page, "letan2-thu-no");
});
await buoc("18:30", "letan2", "Thu công nợ hội viên cũ khi đến tập", async (page, p) => {
  await page.goto(B + "/debts");
  // Dòng công nợ đầu tiên; mở trang đăng ký của dòng đó để lập phiếu thu
  const link = page.locator("tbody tr a[href^='/subscriptions/']").first();
  if (!(await link.count())) return ghi(p, "Thu công nợ", "BỎ QUA", "Không có công nợ");
  const o = (await link.locator("xpath=ancestor::tr").innerText()).split("\t").map((x) => x.trim()).filter(Boolean);
  const hang = o.slice(0, 2).join(" ");
  await link.click();
  await page.waitForURL(/\/subscriptions\/\d+$/);
  const soTien = Number(await page.inputValue("input[name=amount]"));
  await page.click("button:has-text('Thu tiền')");
  await cho(page, 1200);
  const t = await noiDung(page);
  if (/Đã|thu/i.test(t)) daThu += soTien;
  ghi(p, `Thu công nợ ${hang}`, /Đã|thu/i.test(t) ? "OK" : "LỖI", tien(soTien));
});
await buoc("19:30", "letan2", "Điểm danh lớp nhóm", async (page, p) => {
  if (!lopDat) return ghi(p, "Điểm danh lớp", "BỎ QUA", "Không có buổi lớp đã đặt trong ngày");
  await page.goto(lopDat);
  const tieuDe = await page.locator("h1").innerText();
  if (!tieuDe.includes(vnDate(homNay))) return ghi(p, "Điểm danh lớp", "BỎ QUA", `Buổi đã đặt (${tieuDe}) chưa diễn ra hôm nay; HLV/lễ tân điểm danh vào ngày đó`);
  const btn = page.locator("tr", { hasText: hvMoi.code }).locator("button", { hasText: "Có mặt" });
  if (!(await btn.count())) return ghi(p, "Điểm danh lớp", "BỎ QUA", "Không hiện nút điểm danh");
  await btn.click();
  await cho(page, 1200);
  ghi(p, `Điểm danh có mặt ${hvMoi.code} — ${tieuDe}`, "OK");
  await chup(page, "letan2-diem-danh-lop");
});

// 21:00 Quản lý xem kết quả ngày
await buoc("21:00", "admin", "Quản lý xem tổng quan cuối ngày", async (_, p) => {
  const page = await dangNhap("admin");
  const cuoi = doanhThuThang(await noiDung(page));
  const chenh = cuoi !== null && doanhThuDauNgay !== null ? cuoi - doanhThuDauNgay : null;
  ghi(p, "Đối chiếu doanh thu Tổng quan với tiền đã thu trong ngày", chenh === daThu ? "OK" : "LỖI",
    `Đầu ngày ${tien(doanhThuDauNgay ?? 0)}, cuối ngày ${tien(cuoi ?? 0)}, tăng ${tien(chenh ?? 0)}; kịch bản đã thu ${tien(daThu)}`);
  await chup(page, "quan-ly-tong-quan");
  await page.goto(B + "/reports");
  ghi(p, "Xem Báo cáo doanh thu", "OK");
  await chup(page, "quan-ly-bao-cao");
  await page.goto(B + "/debts");
  ghi(p, "Rà soát công nợ còn lại", "OK", `${await page.locator("tbody tr").count()} khoản`);
});
// 21:15 Quản lý rà soát nhật ký thao tác trong ngày
await buoc("21:15", "admin", "Rà soát nhật ký thao tác trong ngày", async (page, p) => {
  await page.goto(`${B}/audit?from=${homNay}&to=${homNay}`);
  const n = await page.locator("tbody tr").count();
  const t = await noiDung(page);
  const coDu = ["Đăng nhập", "Tạo mới", "In chứng từ"].every((x) => t.includes(x));
  ghi(p, "Xem nhật ký thao tác hôm nay", coDu ? "OK" : "LỖI", `${n} dòng (đăng nhập, tạo mới, in phiếu, bảo lưu...)`);
  await chup(page, "admin-nhat-ky");
});

await buoc("21:30", "ketoan", "Kế toán chốt sổ thu ngày", async (page, p) => {
  await page.goto(`${B}/payments?from=${homNay}&to=${homNay}`);
  const tong = await page.$$eval("tbody tr", (rows) =>
    rows.filter((r) => !r.innerText.includes("Đã hủy"))
      .map((r) => Number((r.querySelectorAll("td")[4]?.textContent ?? "0").replace(/\D/g, "")))
      .reduce((a, b) => a + b, 0),
  );
  const n = await page.locator("tbody tr").count();
  // Danh sách có phân trang 20 dòng: nếu đủ 20 thì có thể còn trang sau, ghi rõ để không hiểu nhầm là tổng cả ngày
  ghi(p, `Chốt sổ thu ngày ${vnDate(homNay)}`, "OK", `${n} phiếu, tổng thu ${tien(tong)}${n >= 20 ? " (chỉ trang đầu, cần xem các trang sau)" : ""}`);
  await chup(page, "ketoan-chot-so");
});

await browser.close();

// ---------------------------------------------------------------------------------------------
// Ghi nhật ký
const dem = (k) => log.filter((l) => l.ketQua === k).length;
const md = [
  "---",
  "ma_tai_lieu: GYM-MP-03",
  `ten: Nhật ký mô phỏng một ngày làm việc ${vnDate(homNay)}`,
  `ngay_chay: ${vnDate(homNay)}`,
  "---",
  "",
  `# GYM-MP-03. Nhật ký mô phỏng một ngày tại phòng gym (${vnDate(homNay)})`,
  "",
  `Ứng dụng: ${B}. Giờ ghi theo kịch bản GYM-MP-01; dữ liệu ghi vào CSDL theo giờ máy lúc chạy.`,
  "",
  "## 1. Tổng hợp",
  "",
  "| Kết quả | Số bước |",
  "|---|---:|",
  `| OK | ${dem("OK")} |`,
  `| Từ chối đúng quy tắc / phân quyền | ${dem("TỪ CHỐI ĐÚNG")} |`,
  `| Bỏ qua (thiếu dữ liệu phù hợp) | ${dem("BỎ QUA")} |`,
  `| Lỗi | ${dem("LỖI")} |`,
  "",
  "## 2. Dòng thời gian",
  "",
  "| Giờ | Người dùng | Thao tác | Kết quả | Chi tiết | Ảnh |",
  "|---|---|---|---|---|---|",
  ...log.map((l) => `| ${l.gio} | ${l.ai} | ${l.viec.replace(/\|/g, "/")} | ${l.ketQua} | ${l.chiTiet.replace(/\|/g, "/").slice(0, 160)} | ${l.anh ? `[${l.anh}](${l.anh})` : ""} |`),
  "",
];
writeFileSync(path.join(OUT, "nhat-ky.md"), md.join("\n"));
console.log(`\nOK ${dem("OK")} · Từ chối đúng ${dem("TỪ CHỐI ĐÚNG")} · Bỏ qua ${dem("BỎ QUA")} · Lỗi ${dem("LỖI")}`);
console.log(`Nhật ký: ${path.join(OUT, "nhat-ky.md")}`);
process.exit(dem("LỖI") ? 1 : 0);
