/**
 * Kịch bản kiểm thử chức năng tự động (end-to-end) GymApp - TC01..TC47.
 * Yêu cầu: app đang chạy tại BASE_URL (mặc định http://localhost:3000) với dữ liệu mẫu vừa seed,
 * máy có Google Chrome. Chạy: npm run test:e2e
 * Biến môi trường: BASE_URL, CHROME_PATH (đường dẫn chrome nếu không dùng channel "chrome").
 */
import { chromium } from "playwright-core";
const B = process.env.BASE_URL ?? "http://localhost:3000";
const b = await chromium.launch(
  process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] }
    : { channel: "chrome" },
);
const results = [];
const ok = (name, cond, extra = "") => results.push(`${cond ? "PASS" : "FAIL"} ${name} ${extra}`);
async function login(user) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  await p.goto(B + "/login");
  await p.fill("input[name=username]", user);
  await p.fill("input[name=password]", "123456");
  await p.click("button[type=submit]");
  await p.waitForURL("**/dashboard**");
  return p;
}
// TC01 sai mật khẩu
{
  const p = await (await b.newContext()).newPage();
  await p.goto(B + "/login"); await p.fill("input[name=username]", "admin"); await p.fill("input[name=password]", "sai");
  await p.click("button[type=submit]"); await p.waitForTimeout(800);
  ok("TC01 Đăng nhập sai mật khẩu bị từ chối", (await p.content()).includes("Sai tên đăng nhập"));
}
const lt = await login("letan");
// TC02 Thêm hội viên
await lt.goto(B + "/members/new");
const phone = "09" + String(Date.now()).slice(-8);
await lt.fill("input[name=fullName]", "Nguyễn Kiểm Thử");
await lt.fill("input[name=phone]", phone);
await lt.click("button[type=submit]");
await lt.waitForURL(/\/members\/\d+$/);
const memberId = lt.url().split("/").pop();
ok("TC02 Thêm hội viên mới", (await lt.locator("h1").textContent()).includes("Nguyễn Kiểm Thử"), lt.url());
// TC03 Trùng SĐT
await lt.goto(B + "/members/new");
await lt.fill("input[name=fullName]", "Trùng Số"); await lt.fill("input[name=phone]", phone);
await lt.click("button[type=submit]"); await lt.waitForTimeout(800);
ok("TC03 Từ chối trùng số điện thoại", (await lt.content()).includes("Dữ liệu bị trùng"));
// TC04 Check-in khi chưa có gói
await lt.goto(B + "/checkin");
await lt.fill("input[name=keyword]", phone); await lt.click("form:has(input[name=keyword]) button"); await lt.waitForTimeout(800);
ok("TC04 Từ chối check-in khi không có gói", (await lt.content()).includes("không có gói tập còn hiệu lực"));
// TC05 Giảm giá vượt mức
await lt.goto(B + "/subscriptions/new?memberId=" + memberId);
await lt.selectOption("select[name=packageId]", { label: "Gói 1 tháng - 600.000 đ" });
await lt.fill("input[name=discount]", "200000");
await lt.click("button[type=submit]"); await lt.waitForTimeout(800);
ok("TC05 Chặn giảm giá vượt 20%", (await lt.content()).includes("Giảm giá tối đa"));
// TC06 Đăng ký gói, thu trước 300.000
await lt.fill("input[name=discount]", "0");
await lt.selectOption("select[name=saleEmployeeId]", { index: 1 });
await lt.fill("input[name=initialPayment]", "300000");
await lt.click("button[type=submit]");
await lt.waitForURL(/\/subscriptions\/\d+$/);
const subUrl = lt.url();
const txt = await lt.content();
ok("TC06 Đăng ký gói + thu tiền lần 1, còn nợ 300.000", txt.includes("300.000 đ") && txt.includes("PT0"), subUrl);
// TC07 Thu vượt công nợ
await lt.fill("input[name=amount]", "400000"); await lt.click("button:text-is('Thu tiền')"); await lt.waitForTimeout(800);
ok("TC07 Chặn thu vượt công nợ", (await lt.content()).includes("vượt công nợ"));
// TC08 Check-in thành công, cảnh báo nợ
await lt.goto(B + "/checkin");
await lt.fill("input[name=keyword]", phone); await lt.click("form:has(input[name=keyword]) button"); await lt.waitForTimeout(800);
let c = await lt.content();
ok("TC08 Check-in thành công kèm cảnh báo còn nợ", c.includes("Mời vào") && c.includes("Còn nợ 300.000"));
// TC09 Check-in lặp
await lt.fill("input[name=keyword]", phone); await lt.click("form:has(input[name=keyword]) button"); await lt.waitForTimeout(800);
ok("TC09 Chặn check-in hai lần khi chưa check-out", (await lt.content()).includes("chưa check-out"));
// TC10 Thu nốt
await lt.goto(subUrl);
await lt.fill("input[name=amount]", "300000"); await lt.click("button:text-is('Thu tiền')"); await lt.waitForTimeout(1000);
await lt.reload();
c = await lt.content();
ok("TC10 Thu nốt công nợ, còn nợ 0", c.includes("Còn nợ") && /Còn nợ<\/dt><dd[^>]*>0 đ/.test(c));
// TC11 Lễ tân vào /payroll bị chặn
await lt.goto(B + "/payroll");
ok("TC11 Lễ tân không truy cập được Bảng lương", lt.url().includes("/dashboard?denied=1"));

// TC12 Kế toán hủy phiếu thu (kỳ chưa duyệt)
const kt = await login("ketoan");
await kt.goto(subUrl);
await kt.locator("summary", { hasText: "Hủy phiếu" }).first().click();
await kt.fill("input[name=reason]", "Thu nhầm số tiền");
await kt.click("text=Xác nhận hủy"); await kt.waitForTimeout(1000); await kt.reload();
c = await kt.content();
ok("TC12 Hủy phiếu thu có lưu vết, công nợ tăng lại", c.includes("Đã hủy") && c.includes("Thu nhầm số tiền") && c.includes("300.000 đ"));
// TC13 Tính lương kỳ hiện tại
await kt.goto(B + "/payroll");
await kt.click("text=Tính lương"); await kt.waitForTimeout(1500);
ok("TC13 Kế toán tính bảng lương kỳ hiện tại", (await kt.content()).includes("Đã tính bảng lương"));
// TC14 PT xác nhận buổi
const pt = await login("pt1");
await pt.goto(B + "/pt");
{
  // Buổi chưa tới giờ không có nút Hoàn thành, nên lễ tân ghi thêm một buổi lúc 05:00 hôm qua (giờ Việt Nam) cho một gói của HLV này
  const homQua = new Date(Date.now() + 7 * 3600_000 - 86400_000).toISOString().slice(0, 10);
  const goi = await pt.locator("a[href^='/subscriptions/']").evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute("href")))]);
  for (const href of goi) {
    await lt.goto(B + href);
    const f = lt.locator("form:has(button:has-text('Xếp lịch PT'))");
    if (!(await f.count())) continue;
    await f.locator("input[name=startAt]").fill(homQua + "T05:00"); await f.locator("button").click(); await lt.waitForTimeout(900);
    if ((await lt.content()).includes("Đã xếp lịch PT")) break;
  }
  await pt.reload();
  const gio = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 16);
  const coNut = await pt.locator("tr:has(button:text-is('Hoàn thành'))").evaluateAll((rs) => rs.map((r) => { const [d, h] = [r.cells[0].innerText, r.cells[1].innerText]; return d.split("/").reverse().join("-") + "T" + h.slice(0, 5); }));
  const dong = pt.locator("tr", { hasText: "05:00" }).filter({ has: pt.locator("button:text-is('Hoàn thành')") }).first();
  await dong.locator("button:text-is('Hoàn thành')").click();
  const bao = await pt.locator("[data-testid=thong-bao]").innerText({ timeout: 5000 }).catch(() => "");
  ok("TC14 HLV xác nhận buổi PT hoàn thành, có báo kết quả; buổi chưa tới giờ không có nút", bao.includes("Đã ghi hoàn thành") && coNut.length > 0 && coNut.every((x) => x <= gio), coNut.join(" "));
}
await pt.goto(B + "/reports");
ok("TC15 HLV không truy cập được Báo cáo", pt.url().includes("denied=1"));
await pt.goto(B + "/commissions");
ok("TC16 HLV chỉ thấy hoa hồng của mình", !(await pt.content()).includes("Vũ Ngọc Anh"));
// TC17 Admin duyệt bảng lương rồi kế toán không tính lại được
const ad = await login("admin");
const period = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 7);
await ad.goto(B + "/payroll/" + period);
ad.on("dialog", (d) => d.accept());
await ad.click("text=Duyệt bảng lương"); await ad.waitForTimeout(1200); await ad.reload();
ok("TC17 Quản lý duyệt bảng lương", (await ad.content()).includes("Đã duyệt"));
await kt.goto(B + "/payroll");
await kt.click("text=Tính lương"); await kt.waitForTimeout(1200);
ok("TC18 Không tính lại bảng lương đã duyệt", (await kt.content()).includes("đã duyệt"));
// TC19 Hủy phiếu thu thuộc kỳ đã duyệt
await kt.goto(subUrl);
const hasVoid = await kt.locator("summary", { hasText: "Hủy phiếu" }).count();
if (hasVoid) {
  await kt.locator("summary", { hasText: "Hủy phiếu" }).first().click();
  await kt.fill("input[name=reason]", "Thử hủy sau khi duyệt");
  await kt.click("text=Xác nhận hủy"); await kt.waitForTimeout(1000);
  ok("TC19 Chặn hủy phiếu thu khi kỳ lương đã duyệt", (await kt.content()).includes("đã duyệt, không thể hủy"));
}
// TC20 Bảo lưu gói: dưới số ngày tối thiểu bị từ chối, đủ điều kiện thì ngày kết thúc lùi
await lt.goto(subUrl);
const mai = new Date(Date.now() + 31 * 3600000).toISOString().slice(0, 10);
await lt.fill("input[name=fromDate]", mai); await lt.fill("input[name=days]", "6"); await lt.fill("input[name=reason]", "Đi công tác");
await lt.click("button:has-text('Bảo lưu')"); await lt.waitForTimeout(900);
const tuChoi = (await lt.content()).includes("tối thiểu 7");
await lt.fill("input[name=days]", "7"); await lt.click("button:has-text('Bảo lưu')"); await lt.waitForTimeout(1000);
ok("TC20 Bảo lưu gói theo tham số", tuChoi && (await lt.content()).includes("Đã bảo lưu 7 ngày"));
// TC21 (BR-20) In phiếu thu A5: số tiền bằng chữ, phiếu đã hủy có dấu ĐÃ HỦY
await lt.goto(B + (await lt.locator("a[href*='/print']").first().getAttribute("href")));
c = await lt.locator("article").innerText();
ok("TC21 In phiếu thu có số tiền bằng chữ, dấu đã hủy", c.includes("PHIẾU THU") && c.includes("Ba trăm nghìn đồng") && c.includes("ĐÃ HỦY"));
// TC22 Nhật ký thao tác ghi đăng nhập sai, hủy phiếu thu, bảo lưu
await ad.goto(B + "/audit");
c = await ad.locator("main").innerText();
ok("TC22 Quản lý xem nhật ký thao tác", c.includes("Đăng nhập sai") && c.includes("Hủy phiếu thu") && c.includes("Bảo lưu"));
await kt.goto(B + "/audit");
ok("TC22b Kế toán không xem được nhật ký", kt.url().includes("denied=1"));
// TC23 (BR-21) Nhân viên kinh doanh chỉ thấy khách mình bán, không vào Phiếu thu
const sl = await login("sale1");
await sl.goto(B + "/subscriptions");
const nguoiBan = await sl.$$eval("tbody tr", (rows) => [...new Set(rows.map((r) => r.querySelectorAll("td")[8]?.textContent?.trim()))]);
await sl.goto(B + "/payments");
ok("TC23 Sale chỉ thấy đăng ký của mình, không vào Phiếu thu", nguoiBan.length === 1 && nguoiBan[0] === "Bùi Thanh Tùng" && sl.url().includes("denied=1"), nguoiBan.join(","));
// TC25 BR-25: HLV chỉ thấy hội viên mình phụ trách PT; đổi id trên URL (IDOR) ra 404; không mở form đăng ký
{
  const hlv = await login("pt1");
  await hlv.goto(B + "/members");
  const soHv = await hlv.locator("tbody tr").count();
  const r = await hlv.goto(B + "/members/" + memberId);
  const c404 = r.status() === 404 || (await hlv.content()).includes("Không tìm thấy trang");
  const r2 = await hlv.goto(B + "/subscriptions/new");
  const f404 = r2.status() === 404 || (await hlv.content()).includes("Không tìm thấy trang");
  ok("TC25 HLV chỉ xem hội viên được phân công, đổi id trên URL bị chặn", soHv > 0 && soHv < 20 && c404 && f404, `${soHv} hội viên`);
}
// TC26 Ma trận quyền tự sinh: mọi ô ROUTE_ROLES × 5 vai trò (GYM-TK-04 mục 4). Không chọn tay vài ca:
// thêm trang hoặc đổi quyền trong permissions.ts thì bài kiểm tra tự mở rộng theo.
{
  const { ROUTE_ROLES } = await import("../src/lib/permissions.ts");
  const users = { ADMIN: "admin", RECEPTIONIST: "letan", TRAINER: "pt1", ACCOUNTANT: "ketoan", SALES: "sale1" };
  const sai = [];
  let tong = 0;
  for (const [role, user] of Object.entries(users)) {
    const p = await login(user);
    for (const { prefix, roles } of ROUTE_ROLES) {
      const r = await p.context().request.get(B + prefix, { maxRedirects: 0 });
      const bichan = r.status() >= 300 && r.status() < 400 && (r.headers()["location"] ?? "").includes("denied=1");
      const duocvao = roles.includes(role);
      tong++;
      if (duocvao === bichan || (duocvao && r.status() >= 400)) sai.push(`${role} ${prefix}: ${r.status()}`);
    }
    await p.context().close();
  }
  ok("TC26 Ma trận quyền: mọi trang × mọi vai trò khớp permissions.ts", sai.length === 0, `${tong} ô${sai.length ? "; sai: " + sai.join(", ") : ""}`);
}
// TC24 Chatbot tư vấn khách hàng: công khai, không cần đăng nhập
{
  const kh = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  kh.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  await kh.goto(B + "/tu-van");
  const hoi = async (q, n) => {
    await kh.fill("input[aria-label='Câu hỏi cho trợ lý']", q);
    await kh.click("button:has-text('Gửi')");
    const r = kh.locator("[data-role=assistant]").nth(n);
    await r.waitFor({ timeout: 30000 });
    return r.innerText();
  };
  const gia = await hoi("Bảng giá gói tập", 1);
  const sai = await hoi("HV0001 0900000000", 2);
  ok("TC24 Khách xem bảng giá không cần đăng nhập; sai mã/SĐT không lộ thông tin", kh.url().endsWith("/tu-van") && gia.includes("Gói 1 tháng") && sai.includes("không khớp"));
  await kh.goto(B + "/dashboard");
  ok("TC24b Khách không vào được trang nội bộ", kh.url().includes("/login"));
}
// TC28 BR-27: HLV Hoàng Đức Mạnh nghỉ, lễ tân chuyển buổi đầu tiên trong 7 ngày tới cho HLV còn rảnh
{
  const p = await login("letan");
  const d = (n) => new Date(Date.now() + 7 * 3600_000 + n * 86400_000).toISOString().slice(0, 10); // ngày theo giờ Việt Nam
  await p.goto(B + "/day-thay");
  await p.selectOption("select[name=trainer]", { label: "Hoàng Đức Mạnh" });
  await p.fill("input[name=from]", d(1)); await p.fill("input[name=to]", d(7));
  await p.click("button:has-text('Lọc')"); await p.waitForURL(/trainer=/);
  const soBuoi = await p.locator("tbody tr").first().locator("select[name=newTrainerId]").count();
  const nguoiThay = soBuoi ? await p.locator("select[name=newTrainerId]").first().locator("option").first().textContent() : "";
  if (soBuoi) {
    await p.locator("input[name=reason]").first().fill("Nghỉ ốm (kiểm thử TC28)");
    await p.locator("button:has-text('Đổi HLV')").first().click(); await p.waitForTimeout(1200);
  }
  const c = await p.locator("main").innerText();
  ok("TC28 Đổi HLV dạy thay, buổi hiện trong danh sách dạy thay", soBuoi > 0 && c.includes("dạy thay") && c.includes("Nghỉ ốm (kiểm thử TC28)"), nguoiThay ?? "");
  await p.context().close();
}
// TC29 (a–d) Cổng hội viên (BR-28, BR-31, BR-32): tạo hội viên riêng vì gói của hội viên TC02 đã bảo lưu từ ngày mai
{
  const p = await login("letan");
  const sdt = "08" + String(Date.now()).slice(-8);
  await p.goto(B + "/members/new");
  await p.fill("input[name=fullName]", "Lê Cổng Hội Viên"); await p.fill("input[name=phone]", sdt);
  await p.click("button[type=submit]"); await p.waitForURL(/\/members\/\d+$/);
  const hvUrl = p.url();
  await p.goto(B + "/subscriptions/new?memberId=" + hvUrl.split("/").pop());
  await p.selectOption("select[name=packageId]", { label: "Gói 1 tháng - 600.000 đ" });
  await p.fill("input[name=initialPayment]", "600000");
  await p.click("button[type=submit]"); await p.waitForURL(/\/subscriptions\/\d+$/);
  // Mua thêm gói Yoga: gói tập tự do không gồm lớp nhóm (BR-38)
  await p.goto(B + "/subscriptions/new?memberId=" + hvUrl.split("/").pop());
  await p.selectOption("select[name=packageId]", { label: "Yoga 1 tháng - 500.000 đ" });
  await p.fill("input[name=initialPayment]", "500000");
  await p.click("button[type=submit]"); await p.waitForURL(/\/subscriptions\/\d+$/);
  await p.goto(hvUrl);
  await p.click("button:has-text('Cấp mã kích hoạt')");
  const ma = (await p.locator("text=/Mã kích hoạt: \\d{4} \\d{4}/").textContent()).match(/\d{4} \d{4}/)[0];

  const hvCtx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const hv = await hvCtx.newPage();
  hv.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  await hv.goto(B + "/hoi-vien");
  const chan = hv.url().endsWith("/hoi-vien/dang-nhap");
  await hv.goto(B + "/hoi-vien/kich-hoat");
  await hv.fill("input[name=keyword]", sdt); await hv.fill("input[name=code]", ma);
  await hv.fill("input[name=password]", "matkhau-e2e"); await hv.fill("input[name=confirm]", "matkhau-e2e");
  await hv.click("button[type=submit]"); await hv.waitForURL(/\/hoi-vien$/);
  await hv.goto(B + "/dashboard");
  ok("TC29 Hội viên kích hoạt bằng mã lễ tân cấp; phiên hội viên không vào được trang nhân viên", chan && hv.url().includes("/login"));

  await hv.goto(B + "/hoi-vien");
  const the = hv.locator("[data-testid=member-qr][data-token]");
  await the.waitFor();
  const token = await the.getAttribute("data-token");
  await p.goto(B + "/checkin");
  await p.fill("input[name=keyword]", token.slice(0, -1) + ((Number(token.at(-1)) + 1) % 10)); await p.keyboard.press("Enter");
  await p.locator("text=Mã QR không hợp lệ").waitFor();
  await p.fill("input[name=keyword]", token); await p.keyboard.press("Enter"); // máy quét USB gõ mã rồi Enter
  await p.locator("text=Mời vào: Lê Cổng Hội Viên").waitFor();
  await hv.reload();
  ok("TC29b Lễ tân quét mã QR để check-in, mã bị sửa bị từ chối", (await hv.locator("main").innerText()).includes("Đã check-in lúc"));

  await hv.goto(B + "/hoi-vien/lop-nhom");
  const ngoaiGoi = await hv.locator("[data-testid=lop]", { hasText: "Zumba" }).allInnerTexts();
  const lop = hv.locator("[data-testid=lop]", { hasText: "Yoga" }).last(); // lớp Yoga xa nhất trong 7 ngày nên chắc chắn còn hủy được
  await lop.locator("button:has-text('Đặt chỗ')").click();
  await lop.locator("button:has-text('Hủy chỗ')").waitFor();
  const daDat = (await lop.innerText()).includes("Đã đặt");
  await hv.goto(B + "/hoi-vien");
  const coLich = /Lớp /.test(await hv.locator("main").innerText());
  await hv.goto(B + "/hoi-vien/lop-nhom");
  hv.once("dialog", (d) => d.accept());
  await lop.locator("button:has-text('Hủy chỗ')").click();
  await lop.locator("button:has-text('Đặt chỗ')").waitFor();
  ok("TC29c Hội viên tự đặt lớp thuộc gói, thấy trong lịch sắp tới, rồi tự hủy; lớp ngoài gói không đặt được", daDat && coLich && ngoaiGoi.length > 0 && ngoaiGoi.every((x) => x.includes("chưa gồm lớp này") && !x.includes("Đặt chỗ")));

  await p.goto(hvUrl);
  await p.click("button:text-is('Khóa')"); await p.locator("text=Đã khóa").first().waitFor();
  await hv.goto(B + "/hoi-vien/goi-tap");
  ok("TC29d Lễ tân khóa cổng: phiên hội viên đang mở bị đẩy ra ngay", hv.url().endsWith("/hoi-vien/dang-nhap"));
  await hvCtx.close(); await p.context().close();
}
// TC30 BR-29: báo cáo giữ chân hội viên, mức cao xếp trước; lễ tân không vào được
{
  const p = await login("admin");
  await p.goto(B + "/reports"); await p.click("a:has-text('Giữ chân hội viên')"); await p.waitForURL("**/reports/giu-chan");
  const muc = await p.$$eval("tr[data-risk]", (r) => r.map((x) => x.dataset.risk));
  const dungThuTu = muc.lastIndexOf("HIGH") < (muc.includes("MEDIUM") ? muc.indexOf("MEDIUM") : muc.length);
  const c = await p.locator("main").innerText();
  await p.context().close();
  await lt.goto(B + "/reports/giu-chan");
  ok("TC30 Báo cáo giữ chân: tỷ lệ gia hạn, nguy cơ cao xếp trước, lễ tân bị chặn", muc.includes("HIGH") && dungThuTu && /Tỷ lệ gia hạn\s+\d+([.,]\d+)?%/i.test(c) && lt.url().includes("denied=1"), `${muc.length} hội viên có nguy cơ`);
}
// TC31 BR-30: báo cáo doanh thu chưa thực hiện khớp đối chiếu, tiền thu đúng bằng báo cáo thực thu; lễ tân bị chặn
{
  const p = await login("ketoan");
  const so = async (nhan) => (await p.locator("main").getByText(nhan, { exact: true }).first().locator("xpath=following-sibling::div[1]").innerText()).trim();
  await p.goto(B + "/reports");
  const br17 = await so("Doanh thu thực thu");
  await p.click("text=Doanh thu chưa thực hiện"); await p.waitForURL("**/reports/doanh-thu-chua-thuc-hien**");
  const thu = await so("Thực thu trong kỳ");
  const khop = await p.locator("main").getByText("Khớp", { exact: true }).count();
  await p.context().close();
  const q = await login("letan");
  await q.goto(B + "/reports/doanh-thu-chua-thuc-hien");
  ok("TC31 Doanh thu chưa thực hiện: đối chiếu khớp, tiền thu bằng báo cáo thực thu, lễ tân bị chặn", khop === 1 && thu === br17 && thu !== "0 đ" && q.url().includes("denied=1"), thu);
  await q.context().close();
}
// TC32–TC33 (BR-33, BR-34, BR-35): bán gói PT theo khung giờ, hội viên xin đổi giờ, thương lượng, báo nghỉ
{
  const p = await login("letan");
  const sdt = "07" + String(Date.now()).slice(-8);
  await p.goto(B + "/members/new");
  await p.fill("input[name=fullName]", "Phạm Khung Giờ"); await p.fill("input[name=phone]", sdt);
  await p.click("button[type=submit]"); await p.waitForURL(/\/members\/\d+$/);
  const hvUrl = p.url();
  await p.goto(B + "/subscriptions/new?memberId=" + hvUrl.split("/").pop());
  await p.selectOption("select[name=packageId]", { label: "PT 12 buổi - 3.600.000 đ" });
  const chonThu = async (page, ds) => { for (const t of ds) await page.locator("label:has(input[name=weekdays])", { hasText: t }).first().click(); };
  await chonThu(p, ["T2", "T4", "T6"]);
  await p.selectOption("select[name=startTime]", "13:00");
  await p.click("button:has-text('Kiểm tra HLV rảnh')");
  const goiY = p.locator("select[name=trainerId] option", { hasText: "rảnh đủ 12 buổi" });
  await goiY.first().waitFor({ state: "attached" });
  await p.selectOption("select[name=trainerId]", await goiY.first().getAttribute("value"));
  await p.click("button:has-text('Lưu đăng ký')"); await p.waitForURL(/\/subscriptions\/\d+/);
  const dkUrl = p.url().split("?")[0];
  let c = await p.locator("main").innerText();
  ok("TC32 Bán gói PT theo khung giờ: gợi ý HLV rảnh, tự xếp đủ 12 buổi", c.includes("Thứ 2, 4, 6 lúc 13:00") && c.includes("đã lên lịch 12"));

  await p.goto(hvUrl);
  await p.click("button:has-text('Cấp mã kích hoạt')");
  const ma = (await p.locator("text=/Mã kích hoạt: \\d{4} \\d{4}/").textContent()).match(/\d{4} \d{4}/)[0];
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const hv = await ctx.newPage();
  hv.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  hv.on("dialog", (d) => d.accept());
  await hv.goto(B + "/hoi-vien/kich-hoat");
  await hv.fill("input[name=keyword]", sdt); await hv.fill("input[name=code]", ma);
  await hv.fill("input[name=password]", "matkhau-e2e"); await hv.fill("input[name=confirm]", "matkhau-e2e");
  await hv.click("button[type=submit]"); await hv.waitForURL(/\/hoi-vien$/);
  await hv.goto(B + "/hoi-vien/lich-pt");
  await hv.click("summary:has-text('Xin đổi khung giờ')");
  await hv.selectOption("select[name=startTime]", "14:00");
  await hv.fill("input[name=note]", "Em tan làm muộn hơn");
  await hv.click("button:has-text('Gửi yêu cầu')");
  await hv.locator("[data-testid=yeu-cau]").waitFor();

  await p.goto(B + "/yeu-cau-lich");
  const yc = p.locator("[data-testid=yeu-cau]", { hasText: "Phạm Khung Giờ" });
  const thayGhiChu = (await yc.innerText()).includes("Em tan làm muộn hơn");
  await yc.locator("summary:has-text('Đề nghị giờ khác')").click();
  await yc.locator("select[name=startTime]").selectOption("12:00");
  await yc.locator("button:has-text('Gửi đề nghị')").click();
  await yc.getByText("Chờ hội viên trả lời").waitFor();

  await hv.reload();
  const xem = await hv.locator("[data-testid=yeu-cau]").innerText();
  await hv.click("button:has-text('Đồng ý giờ này')");
  await hv.locator("[data-testid=yeu-cau]").waitFor({ state: "detached" });
  const gio = await hv.locator("[data-testid=buoi-pt]").allInnerTexts();
  await p.goto(dkUrl);
  c = await p.locator("main").innerText();
  // Buổi sắp diễn ra trong 12 giờ tới (nếu có) giữ giờ cũ 13:00
  ok("TC33 Hội viên xin đổi giờ, lễ tân đề nghị giờ khác, hội viên đồng ý: lịch tự đổi",
    thayGhiChu && xem.includes("12:00") && gio.length === 12 && gio.filter((g) => g.includes("12:00")).length >= 11 && c.includes("Thứ 2, 4, 6 lúc 12:00"), `${gio.length} buổi`);

  const cuoi = gio.at(-1).split("\n")[0];
  await hv.locator("[data-testid=buoi-pt] button:has-text('Báo nghỉ')").last().click();
  await hv.locator("[data-testid=buoi-pt]", { hasText: "buổi bù" }).first().waitFor();
  const sau = await hv.locator("[data-testid=buoi-pt]").allInnerTexts();
  ok("TC33b Hội viên báo nghỉ trước hạn: không trừ buổi, có buổi bù", sau.length === 12 && !sau.some((x) => x.split("\n")[0] === cuoi) && (await hv.locator("main").innerText()).includes("12/12 buổi"));
  await ctx.close(); await p.context().close();
}
// TC34–TC35 (BR-36, BR-37): khách tự đăng ký, lễ tân duyệt, app giả định đã thu đủ tiền
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const kh = await ctx.newPage();
  kh.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  let tong = "";
  const gui = async (ten, sdt, goi) => {
    await kh.goto(B + "/dang-ky");
    await kh.fill("input[name=fullName]", ten); await kh.fill("input[name=phone]", sdt);
    await kh.fill("input[name=password]", "matkhau-e2e"); await kh.fill("input[name=confirm]", "matkhau-e2e");
    for (const g of goi) await kh.locator("label", { hasText: g }).click();
    tong = await kh.locator("[data-testid=tong-goi]").innerText();
    for (const t of ["T2", "T4", "T6"]) await kh.locator("label:has(input[name=weekdays])", { hasText: t }).click();
    await kh.selectOption("select[name=startTime]", "11:00");
    await kh.check("input[name=consent]");
    await kh.click("button:has-text('Gửi đăng ký')");
    return kh.locator("[role=status]").innerText();
  };
  const sdt = "05" + String(Date.now()).slice(-8);
  const moi = await gui("Đỗ Đăng Ký Mới", sdt, ["Gói 6 tháng", "Gói 1 tháng", "Yoga 1 tháng", "PT 12 buổi"]); // Gói 1 tháng thay Gói 6 tháng
  const baGoi = tong.includes("3 gói") && tong.includes("4.700.000 đ");
  const trung = await gui("Người Lạ Dò Số", phone, ["Gói 1 tháng"]); // số của hội viên TC02
  await kh.goto(B + "/duyet-dang-ky");
  ok("TC34 Khách đăng ký không cần đăng nhập, chọn nhiều gói; số đã là hội viên nhận câu trả lời y hệt", moi.includes("đã nhận thông tin") && moi === trung && baGoi && kh.url().includes("/login"));

  const p = await login("letan");
  const baoTin = await p.locator("main").innerText();
  await p.goto(B + "/duyet-dang-ky");
  const the = (ten) => p.locator("[data-testid=dang-ky]", { hasText: ten });
  const t = the("Đỗ Đăng Ký Mới");
  await t.locator("button:has-text('Kiểm tra HLV rảnh')").click();
  const goiY = t.locator("select[name=trainerId] option", { hasText: "đủ 12 buổi" });
  await goiY.first().waitFor({ state: "attached" });
  await t.locator("select[name=trainerId]").selectOption(await goiY.first().getAttribute("value"));
  await t.locator("button:has-text('Duyệt')").click();
  await t.getByText("Khách đăng nhập cổng hội viên được ngay").waitFor();
  await t.getByText("Đã duyệt", { exact: true }).waitFor(); // trang đã tải lại mà kết quả vẫn còn trên thẻ
  const kq = await t.innerText();
  const tin = await t.locator("[data-testid=buoc-tiep]").innerText();
  await t.locator("dd div", { hasText: "PT 12 buổi" }).locator("a").click(); await p.waitForURL(/\/subscriptions\/\d+/);
  const dk = await p.locator("main").innerText();
  await p.goto(B + (await p.locator("a[href*='/print']").first().getAttribute("href")));
  const phieu = await p.locator("article").innerText();
  await p.goto(B + "/payments");
  const ds = await p.locator("main").innerText();
  ok("TC35 Duyệt: tạo hồ sơ, đủ ba gói đã chọn, gói hiệu lực hết nợ, đủ 12 buổi, phiếu thu giả định tách khỏi doanh thu",
    baoTin.includes("Đăng ký hội viên trực tuyến chờ duyệt") && kq.includes("với 3 gói") && kq.includes("Yoga 1 tháng (DK") && kq.includes("Đã xếp 12 buổi") && dk.includes("Đang hiệu lực") && /Còn nợ\s+0 đ/.test(dk) && phieu.includes("GIẢ ĐỊNH") && ds.includes("3 phiếu giả định đã thu, 4.700.000 đ"));

  await kh.goto(B + "/hoi-vien/dang-nhap");
  await kh.fill("input[name=keyword]", sdt); await kh.fill("input[name=password]", "matkhau-e2e");
  await kh.click("button[type=submit]"); await kh.waitForURL(/\/hoi-vien$/);
  ok("TC35b Khách đăng nhập cổng ngay sau khi duyệt bằng mật khẩu đặt lúc đăng ký; lễ tân có sẵn tin nhắn gửi khách", tin.includes("/hoi-vien/dang-nhap") && tin.includes(sdt) && !tin.includes("matkhau-e2e") && await (async () => { await kh.goto(B + "/hoi-vien/goi-tap"); const x = await kh.locator("main").innerText(); return ["Gói 1 tháng", "Yoga 1 tháng", "PT 12 buổi"].every((g) => x.includes(g)); })());

  // TC35c: trang chính nói rõ khách đã là hội viên, đủ gói; ba nút lớn nằm trên mã QR
  await kh.goto(B + "/hoi-vien");
  const chinh = await kh.locator("main").innerText();
  const viTri = async (sel) => (await kh.locator(sel).first().boundingBox()).y;
  ok("TC35c Trang chính của hội viên: lời chào, đủ gói và ngày hết hạn, nút chức năng ở trên thẻ vào phòng tập",
    /Chào \S+, anh\/chị đã là hội viên/.test(chinh) && ["Gói 1 tháng", "Yoga 1 tháng", "PT 12 buổi", "Chỉ dùng khi đến quầy lễ tân"].every((g) => chinh.includes(g)) && (chinh.match(/Hết hạn \d{2}\/\d{2}\/\d{4}/g) ?? []).length === 3 &&
    (await viTri("main nav a")) < (await viTri("h2:text-is('Thẻ vào phòng tập')")));
  await kh.locator("main nav a", { hasText: "Đặt lớp" }).click(); await kh.waitForURL(/\/hoi-vien\/lop-nhom$/);

  // TC39: khách cũ (số vừa duyệt ở TC35) gửi thêm gói; duyệt một lần là gói vào hồ sơ đang có
  await gui("Đỗ Đăng Ký Mơi", sdt, ["Gói 6 tháng", "Kickboxing 1 tháng"]);
  await p.goto(B + "/duyet-dang-ky");
  const cu = p.locator("[data-testid=dang-ky]", { has: p.locator("[data-testid=ho-so-cu]") }).filter({ hasText: "Đỗ Đăng Ký Mơi" });
  const truoc = await cu.innerText();
  const ma = truoc.match(/hồ sơ (HV\d+)/)?.[1];
  await cu.locator(`button:has-text('thêm gói vào hồ sơ ${ma}')`).click();
  const xong = p.locator("[data-testid=dang-ky]", { hasText: "Đã thêm 2 gói vào hồ sơ" });
  await xong.getByText("Đã duyệt", { exact: true }).waitFor();
  const sau = await xong.innerText();
  await p.goto(B + "/members?q=" + sdt);
  const soHoSo = await p.locator("main").innerText();
  ok("TC39 Khách cũ đăng ký thêm gói: báo tên khác nhau, duyệt một lần thêm hai gói vào hồ sơ cũ, gói cùng loại nối tiếp, không có hồ sơ thứ hai",
    truoc.includes("Đỗ Đăng Ký Mới (" + ma) && truoc.includes("Hai tên khác nhau") && truoc.includes("gói mới nối tiếp") && sau.includes("giữ nguyên như cũ") && !sau.includes("Lý do") && /(^|\s)1 hội viên/.test(soHoSo), ma);

  // TC39c: hội viên mẫu có gói tập tự do bán trước BR-38 (học được mọi lớp) chọn Gói 6 tháng + Kickboxing
  await p.goto(B + "/members?f=active");
  const sdtCu = (await p.locator("tbody tr", { hasText: /Gói (6|12) tháng/ }).first().innerText()).match(/0\d{9}/)[0];
  await gui("Khách Có Sẵn Quyền", sdtCu, ["Gói 6 tháng", "Kickboxing 1 tháng"]);
  await p.goto(B + "/duyet-dang-ky");
  const san = the("Khách Có Sẵn Quyền");
  const tich = (g) => san.locator("label", { hasText: g }).locator("input");
  const chon = [await tich("Gói 6 tháng").isChecked(), await tich("Kickboxing 1 tháng").isChecked()].join();
  const lyDo = await san.locator("[data-testid=da-co-quyen]").innerText();
  await tich("Gói 6 tháng").uncheck();
  const trong = (await san.innerText()).includes("Chưa có gói nào để duyệt");
  await tich("Kickboxing 1 tháng").check();
  const laiTich = await san.locator("[data-testid=ngay-goi]").innerText();
  ok("TC39c Gói khách đang có sẵn quyền tự bỏ tích kèm lý do, gia hạn vẫn tích; tích lại được; không còn gói nào thì chỉ việc cần làm",
    chon === "true,false" && lyDo.includes("Kickboxing 1 tháng: không tích vì khách đang có sẵn quyền") && trong && laiTich.includes("gói mới nối tiếp") && !laiTich.includes("không tích vì"), chon);
  await ctx.close(); await p.context().close();
}
// TC36 Định hướng trên máy tính bảng dọc: tài khoản, vai trò, mục đang mở, nút quay lại, tên tab; hai tab đổi tài khoản
{
  const ctx = await b.newContext({ viewport: { width: 800, height: 1280 } });
  const vao = async (page, user) => {
    await page.goto(B + "/login"); await page.fill("input[name=username]", user); await page.fill("input[name=password]", "123456");
    await page.click("button[type=submit]"); await page.waitForURL("**/dashboard**");
  };
  const p = await ctx.newPage();
  p.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  await vao(p, "letan");
  await p.goto(B + "/members/" + memberId);
  const tk = p.locator("[data-testid=tai-khoan]");
  const viTri = p.locator("nav[aria-label='Vị trí']");
  const dung = (await tk.innerText()).includes("Lễ tân") && (await viTri.innerText()).includes("Hồ sơ hội viên") && (await p.title()).startsWith("Nguyễn Kiểm Thử");
  await viTri.locator("a", { hasText: "Hội viên" }).click(); await p.waitForURL(/\/members$/);
  await p.waitForFunction(() => document.title === "Hội viên · GymApp");
  ok("TC36 Máy tính bảng dọc: thấy tài khoản, vai trò, mục đang mở; nút quay lại về danh sách", dung);

  const p2 = await ctx.newPage();
  await ctx.clearCookies(); await vao(p2, "admin");
  await p.bringToFront();
  const doi = await tk.filter({ hasText: "Quản lý" }).waitFor({ timeout: 5000 }).then(() => true, () => false);
  ok("TC36b Tab khác đăng nhập tài khoản khác: tab đang mở tự đổi tên và vai trò", doi, await tk.innerText());
  await ctx.close();
}
// TC37 Việc hôm nay theo vai và chỉ bước tiếp theo sau khi xong một việc
{
  const p = await login("letan");
  const main = await p.locator("main").innerText();
  const menu = await p.locator("aside").innerText();
  const vaiTro = main.includes("Việc hôm nay") && main.includes("Lễ tân") && !main.includes("Doanh thu") && !menu.includes("Tham số");
  const ql = await login("admin");
  const menuQl = (await ql.locator("aside").innerText()).toLowerCase();
  ok("TC37 Việc hôm nay: lễ tân thấy việc của mình, quản lý có nhóm Thiết lập và số liệu",
    vaiTro && menuQl.includes("thiết lập") && menuQl.includes("tham số") && (await ql.locator("main").innerText()).includes("Doanh thu thực thu tháng này"));
  await ql.context().close();

  await p.goto(B + "/members/new");
  await p.fill("input[name=fullName]", "Mai Bước Tiếp"); await p.fill("input[name=phone]", "03" + String(Date.now()).slice(-8));
  await p.click("button:has-text('Thêm hội viên')"); await p.waitForURL(/\/members\/\d+$/);
  const buoc = p.locator("[data-testid=buoc-tiep]");
  const hoSo = p.url();
  const b1 = (await buoc.innerText()).includes("chưa có gói tập");
  await buoc.locator("a").click(); await p.waitForURL(/\/subscriptions\/new/);
  await p.selectOption("select[name=packageId]", { label: "Gói 1 tháng - 600.000 đ" });
  await p.fill("input[name=initialPayment]", "100000");
  await p.click("button:has-text('Lưu đăng ký')"); await p.waitForURL(/\/subscriptions\/\d+$/);
  const b2 = (await buoc.first().innerText()).includes("thu nốt 500.000");
  await p.click("button:has-text('Thu tiền')");
  await p.locator("[data-testid=buoc-tiep]", { hasText: "cấp mã cổng hội viên" }).waitFor({ timeout: 5000 });
  await p.goto(hoSo);
  await p.click("button:has-text('Cấp mã kích hoạt')");
  const tin = p.locator("[data-testid=buoc-tiep]", { hasText: "Gửi khách tin nhắn này" });
  await tin.waitFor({ timeout: 5000 });
  const b3 = (await tin.innerText()).includes(B + "/hoi-vien/kich-hoat");
  ok("TC37b Chỉ bước tiếp theo: thêm hội viên, đăng ký gói, thu nốt tiền, cấp mã kèm tin nhắn gửi khách", b1 && b2 && b3, `${b1} ${b2} ${b3}`);
  await p.context().close();
}
// TC39b Trang đăng ký để trống, nhập sai nhiều chỗ: báo đủ các lỗi cùng lúc
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const kh = await ctx.newPage();
  await kh.goto(B + "/dang-ky");
  await kh.fill("input[name=phone]", "012345678"); await kh.fill("input[name=password]", "matkhau-e2e"); await kh.fill("input[name=confirm]", "khac");
  await kh.click("button:has-text('Gửi đăng ký')");
  await kh.getByText("Cần sửa").waitFor({ timeout: 5000 });
  const loi = await kh.locator("form").innerText();
  ok("TC39b Trang đăng ký báo đủ sáu lỗi trong một lần bấm", loi.includes("Cần sửa 6 chỗ") && ["Nhập họ tên", "gồm 10 chữ số", "không khớp", "ít nhất một gói", "ít nhất một thứ", "tích ô đồng ý"].every((x) => loi.includes(x)));
  await ctx.close();
}
// TC38 Trang mở từ trước lần nâng cấp: báo tiếng Việt, tải lại vẫn giữ nội dung đã điền; số điện thoại thiếu chữ số
{
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const kh = await ctx.newPage();
  kh.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  await kh.goto(B + "/dang-ky");
  const goi = (ten) => kh.locator("label", { hasText: ten }).locator("input");
  await kh.fill("input[name=fullName]", "Hồ Trang Cũ"); await kh.fill("input[name=phone]", "012345678");
  await goi("PT 24 buổi").check(); await goi("Yoga 1 tháng").check();
  for (const t of ["T3", "T5", "CN"]) await kh.locator("label:has(input[name=weekdays])", { hasText: t }).click();
  await kh.selectOption("select[name=startTime]", "19:00"); await kh.fill("textarea[name=note]", "PT nữ nhé");
  await kh.check("input[name=consent]");
  // Trang của bản trước chưa có hai ô mật khẩu
  await kh.evaluate(() => document.querySelectorAll("input[type=password]").forEach((el) => el.remove()));
  await kh.click("button:has-text('Gửi đăng ký')");
  const bao = kh.locator("form [role=alert]");
  await bao.waitFor({ timeout: 5000 });
  const chu = await kh.locator("form").innerText();
  ok("TC38 Form của trang bản cũ thiếu ô: báo tiếng Việt cần tải lại, không lộ lỗi của thư viện", chu.includes("trang đang mở là bản cũ") && !/invalid|expected/i.test(chu));

  await bao.locator("button").click();
  await kh.getByText("giữ lại nội dung vừa điền").waitFor({ timeout: 5000 });
  const giu = await kh.evaluate(() => { const fd = new FormData(document.querySelector("form")); return [fd.get("fullName"), fd.get("phone"), fd.getAll("packageIds").length, fd.getAll("weekdays").join(), fd.get("startTime"), fd.get("note"), fd.get("password"), fd.get("consent")].join("|"); });
  ok("TC38b Tải lại: giữ họ tên, số điện thoại, gói, giờ tập, ghi chú; không giữ mật khẩu và ô đồng ý",
    giu === "Hồ Trang Cũ|012345678|2|2,4,0|19:00|PT nữ nhé||" && await goi("PT 24 buổi").isChecked() && await goi("Yoga 1 tháng").isChecked(), giu);

  await kh.fill("input[name=password]", "matkhau-e2e"); await kh.fill("input[name=confirm]", "matkhau-e2e"); await kh.check("input[name=consent]");
  await kh.click("button:has-text('Gửi đăng ký')");
  ok("TC38c Số điện thoại 9 chữ số: báo rõ cần 10 chữ số", await kh.getByText("Số điện thoại gồm 10 chữ số, bắt đầu bằng 0").waitFor({ timeout: 5000 }).then(() => true, () => false));
  await ctx.close();
}
// TC41 Dùng thử như người mới (GYM-TK-04 mục 6.4)
{
  // BR-21, BR-25: đổi địa chỉ sang chi tiết kỳ lương vẫn chỉ thấy phiếu của mình
  const kyTruoc = (() => { const [y, m] = period.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; })();
  for (const [u, ten] of [["sale1", "Bùi Thanh Tùng"], ["pt1", "Hoàng Đức Mạnh"]]) {
    const s = await login(u);
    await s.goto(B + "/payroll/" + kyTruoc);
    const dong = await s.locator("tbody tr").allInnerTexts();
    ok(`TC41 ${u} chỉ thấy phiếu lương của mình`, dong.length === 1 && dong[0].includes(ten), `${dong.length} dòng`);
    await s.context().close();
  }

  const p = await login("letan");
  await p.goto(B + "/checkin");
  await p.fill("input[name=keyword]", "Nguyễn Kiểm"); await p.keyboard.press("Enter");
  await p.locator("[data-testid=ket-qua] a").click();
  await p.waitForURL(/\/members\?q=/);
  ok("TC41b Check-in gõ tên: báo không tìm thấy và dẫn sang danh sách đã tìm theo tên", (await p.locator("tbody").innerText()).includes("Nguyễn Kiểm Thử"));

  await p.goto(B + "/subscriptions/new");
  await p.fill("input[type=search]", "nguyen kiem thu");
  ok("TC41c Tìm hội viên không dấu trong ô chọn, còn một người thì chọn sẵn", (await p.inputValue("select[name=memberId]")) === memberId);

  await p.goto(B + "/classes");
  const lops = await p.locator("main a[href^='/classes/']").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  await p.goto(B + "/classes?week=" + new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10));
  await p.locator("main a[href^='/classes/']").first().click();
  await p.waitForURL(/\/classes\/\d+$/);
  const hoi = [];
  p.once("dialog", (d) => { hoi.push(d.message()); d.dismiss(); });
  const ketThuc = await p.locator("button:text-is('Kết thúc lớp')").count();
  await p.locator("button:text-is('Hủy lớp')").click(); await p.waitForTimeout(500);
  ok("TC41d Hủy lớp phải xác nhận, bấm Không thì lớp còn nguyên; lớp chưa tới giờ không có nút Kết thúc", lops.length > 0 && hoi.length === 1 && ketThuc === 0 && (await p.locator("main").innerText()).includes("Đã lên lịch"));
  await p.context().close();

  const a = await login("admin");
  await a.goto(B + "/settings");
  const doi = async (key, value, ngay) => {
    await a.locator(`tr[data-key=${key}] button`).click();
    const f = a.locator(`form:has(input[name=key][value=${key}])`);
    await f.locator("input[name=value]").fill(value);
    if (ngay) await f.locator("input[name=effectiveFrom]").fill(ngay);
    await f.locator("button[type=submit]").click();
    return f;
  };
  const dong = (key) => a.locator(`tr[data-key=${key}]`);
  await doi("GYM_ADDRESS", "Số 5 Phố Kiểm Thử, Hà Nội");
  await dong("GYM_ADDRESS").getByText("Số 5 Phố Kiểm Thử").waitFor({ timeout: 5000 }).catch(() => {});
  ok("TC41e Quản lý đổi địa chỉ phòng gym ngay tại dòng; trang ghi tiếng Việt, giá trị cũ còn xem được",
    (await dong("GYM_ADDRESS").innerText()).includes("Giá trị cũ (1)") && !/[A-Z]+_[A-Z]+/.test(await a.locator("main").innerText()));
  const nam = new Date().getFullYear() + 1;
  await doi("ATTENDANCE_BONUS", "500.000", `${nam}-01-01`);
  await dong("ATTENDANCE_BONUS").getByText("Sắp áp dụng").waitFor({ timeout: 5000 }).catch(() => {});
  const thuong = await dong("ATTENDANCE_BONUS").innerText();
  const f = await doi("MAX_DISCOUNT_RATE", "0.05");
  await f.getByText("Nhập theo phần trăm").waitFor({ timeout: 5000 }).catch(() => {});
  ok("TC42 Đổi tham số từ ngày sau: 500.000 hiểu đúng, giá trị hiện tại giữ nguyên; tỷ lệ nhập 0.05 bị nhắc nhập phần trăm",
    thuong.includes("300.000 đồng/tháng") && thuong.includes(`500.000 đồng/tháng từ 01/01/${nam}`) && (await f.innerText()).includes("Nhập theo phần trăm") && (await dong("MAX_DISCOUNT_RATE").innerText()).includes("20%"));
  await a.goto(B + "/classes/khong-co");
  const trangSai = await a.locator("main").innerText();
  await a.goto(B + "/hoi-vien-khong-co");
  ok("TC41f Địa chỉ sai: báo tiếng Việt, có lối về", trangSai.includes("Không tìm thấy trang") && (await a.locator("body").innerText()).includes("Không tìm thấy trang"));
  await a.context().close();
}
// TC43 Lập phiếu thu từ trang Phiếu thu (UC05)
{
  const p = await login("letan");
  await p.goto(B + "/subscriptions/new?memberId=" + memberId);
  await p.selectOption("select[name=packageId]", { label: "Gói 1 tháng - 600.000 đ" });
  await p.click("button[type=submit]");
  await p.waitForURL(/\/subscriptions\/\d+$/);
  const ma = (await p.locator("h1").innerText()).match(/DK\d+/)[0];
  const thu = async (so) => { await p.fill("input[name=amount]", so); await p.click("button:has-text('Thu tiền')"); };
  const phieuIn = () => p.waitForURL(/\/payments\/\d+\/print$/);
  await p.goto(B + "/payments"); await p.click("text=Lập phiếu thu"); await p.waitForURL("**/payments/new");
  // Khách còn nợ hai gói (gói ở TC06 đã bị hủy phiếu ở TC12): phải chọn gói, app không tự đoán
  await p.fill("input[type=search]", "nguyen kiem thu");
  const goi = p.locator("fieldset label");
  const haiGoi = await goi.count(), chuaChon = await p.locator("input[name=amount]").count();
  await goi.filter({ hasText: ma }).click();
  await thu("700000");
  const chan = await p.getByText("vượt công nợ").waitFor({ timeout: 5000 }).then(() => true, () => false);
  await thu("200000"); await phieuIn();
  const phieu = await p.locator("article").innerText(), phieu1 = p.url();
  // Quay lại rồi thu tiếp cùng số tiền: phải là phiếu mới, không bị coi là gửi lặp (BR-24)
  await p.goBack(); await p.waitForURL("**/payments/new");
  await p.fill("input[type=search]", phone); await goi.filter({ hasText: ma }).click();
  const conNo = await p.inputValue("input[name=amount]");
  await thu("200000"); await phieuIn();
  ok("TC43 Lập phiếu thu từ trang Phiếu thu: chặn thu vượt, thu xong mở phiếu in, thu tiếp ra phiếu mới",
    haiGoi === 2 && chuaChon === 0 && chan && phieu.includes("200.000 đ") && phieu.includes("Nguyễn Kiểm Thử") && phieu.includes(ma) && conNo === "400000" && p.url() !== phieu1, `${haiGoi} gói nợ, còn nợ ${conNo}`);
  // Thu hết phần còn lại; còn một gói thì app chọn sẵn
  await p.goto(B + "/payments/new"); await p.fill("input[type=search]", phone); await goi.filter({ hasText: ma }).click(); await thu("200000"); await phieuIn();
  await p.goto(B + "/payments/new"); await p.fill("input[type=search]", phone); await p.click("button:has-text('Thu tiền')"); await phieuIn();
  await p.goto(B + "/payments/new"); await p.fill("input[type=search]", phone);
  const hetNo = p.locator("[data-testid=het-no]");
  const lead = (await hetNo.innerText()).includes("Không còn nợ") && (await hetNo.locator("a").getAttribute("href")) === "/subscriptions/new?memberId=" + memberId && await p.locator("input[name=amount]").count() === 0;
  // BR-37: khách có phiếu giả định (duyệt đăng ký trực tuyến ở các ca trên)
  await p.goto(B + "/payments?method=ASSUMED");
  const khachGd = await p.locator("tbody tr td:nth-child(3)").first().innerText();
  await p.goto(B + "/payments/new"); await p.fill("input[type=search]", khachGd);
  ok("TC43b Khách không còn nợ: chỉ sang Đăng ký gói; khách có phiếu giả định: nhắc hủy phiếu đó trước", lead && (await hetNo.innerText()).includes("phiếu giả định"), khachGd);
  await p.context().close();
}
// TC44 (BR-39): hội viên nhắn phòng gym, lễ tân trả lời, hội viên đọc trả lời
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const hv = await ctx.newPage();
  hv.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  await hv.goto(B + "/hoi-vien/dang-nhap");
  await hv.fill("input[name=keyword]", "HV0001"); await hv.fill("input[name=password]", "123456");
  await hv.click("button[type=submit]"); await hv.waitForURL(/\/hoi-vien$/);
  await hv.locator("main nav a", { hasText: "Liên hệ phòng gym" }).click(); await hv.waitForURL(/\/lien-he$/);
  await hv.selectOption("select[name=kind]", "FEEDBACK");
  await hv.fill("textarea[name=body]", "Tủ đồ số 12 bị kẹt khóa");
  await hv.click("button:has-text('Gửi phòng gym')");
  const cua = hv.locator("section", { hasText: "Tủ đồ số 12 bị kẹt khóa" });
  await cua.getByText("Chờ phòng gym trả lời").waitFor();
  const xoaO = (await hv.locator("textarea[name=body]").first().inputValue()) === "";

  const a = await login("admin");
  const quanLy = await a.locator("[data-testid=viec-tin-hoi-vien]").innerText();
  await a.context().close();
  const p = await login("letan");
  await p.locator("[data-testid=viec-tin-hoi-vien] a", { hasText: "Trả lời" }).click(); await p.waitForURL(/\/tin-hoi-vien$/);
  const tin = p.locator("[data-testid=tin-cho]", { hasText: "Tủ đồ số 12" });
  await tin.locator("textarea").fill("Kỹ thuật đã sửa xong khóa tủ 12");
  await tin.locator("button:has-text('Gửi trả lời')").click();
  await tin.waitFor({ state: "detached" });
  ok("TC44 Hội viên nhắn phòng gym; Quản lý thấy tin chưa trả lời; Lễ tân trả lời xong thì tin rời danh sách chờ", xoaO && quanLy.includes("Góp ý phòng tập"));

  await hv.goto(B + "/hoi-vien");
  await hv.getByText("Phòng gym đã trả lời tin").click(); await hv.waitForURL(/\/lien-he$/);
  await cua.getByText("Kỹ thuật đã sửa xong khóa tủ 12").waitFor();
  const kin = !(await cua.innerText()).includes("Trần Thị Lan");
  await hv.waitForLoadState("networkidle");
  await hv.goto(B + "/hoi-vien");
  ok("TC44b Trang chính báo có trả lời, đọc xong thì hết báo; hội viên không thấy tên nhân viên", kin && (await hv.getByText("Phòng gym đã trả lời tin").count()) === 0);

  await hv.goto(B + "/hoi-vien/lien-he");
  await cua.locator("summary").click(); await cua.locator("textarea").fill("Cảm ơn ạ"); await cua.locator("button").click();
  await cua.getByText("Chờ phòng gym trả lời").waitFor();
  await p.goto(B + "/tin-hoi-vien");
  await tin.locator("button:has-text('Không cần trả lời thêm')").click(); await tin.waitFor({ state: "detached" });
  ok("TC44c Hội viên nhắn thêm lời cảm ơn, lễ tân bỏ khỏi danh sách chờ không cần trả lời", true);
  await ctx.close(); await p.context().close();
}
// TC45 (a–c) BR-40: hội viên đánh giá buổi vừa tập, quản lý xem có tên, HLV xem không tên. HV0001 có sẵn buổi chờ đánh giá (seed)
{
  const loi = "Phòng tập sạch (kiểm thử TC45 " + Date.now() + ")";
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const hv = await ctx.newPage();
  hv.on("pageerror", (e) => results.push("PAGEERROR " + e.message));
  await hv.goto(B + "/hoi-vien/dang-nhap");
  await hv.fill("input[name=keyword]", "HV0001"); await hv.fill("input[name=password]", "123456");
  await hv.click("button[type=submit]"); await hv.waitForURL(/\/hoi-vien$/);
  await hv.click("[data-testid=moi-danh-gia]"); await hv.waitForURL(/danh-gia$/);
  const cho = hv.locator("[data-testid=cho-danh-gia]");
  const truoc = await cho.count();
  const phieu = cho.first();
  const hlv = (await phieu.locator("legend").nth(1).innerText()).replace("Người dạy: ", "");
  await phieu.locator("button[type=submit]").click();
  await phieu.getByText("Chọn số sao cho buổi tập").waitFor();
  await phieu.locator("label:has(input[name=sessionRating][value='4'])").click();
  await phieu.locator("label:has(input[name=trainerRating][value='2'])").click();
  await phieu.locator("textarea").fill(loi);
  await phieu.locator("button[type=submit]").click();
  const xong = hv.locator("[data-testid=da-danh-gia]", { hasText: loi });
  await xong.waitFor();
  ok("TC45 Hội viên chấm sao buổi vừa tập; quên chấm thì được nhắc", (await cho.count()) === truoc - 1 && (await xong.locator("[role=img]").first().getAttribute("aria-label")) === "4 trên 5 sao");
  await ctx.close();

  const a = await login("admin");
  await a.goto(B + "/danh-gia?low=1");
  let dong = a.locator("[data-testid=phieu]", { hasText: loi });
  if (!(await dong.count())) { await a.click("a:has-text('Tháng trước')"); await a.waitForURL(/period=/); await a.click("a:has-text('Chỉ xem điểm thấp')"); await a.waitForURL(/low=1/); } // buổi tập cuối tháng trước
  const chu = await dong.innerText();
  ok("TC45b Quản lý thấy phiếu điểm thấp kèm tên hội viên và người dạy", chu.includes("HV0001") && chu.includes(hlv), hlv);
  await a.context().close();

  const t = await login("pt1");
  await t.goto(B + "/danh-gia");
  const cuaToi = await t.locator("main").innerText();
  const l = await login("letan");
  await l.goto(B + "/danh-gia");
  ok("TC45c HLV chỉ thấy điểm chung, không có mã hội viên; lễ tân không vào được", cuaToi.includes("Hội viên đánh giá về tôi") && cuaToi.includes("/5") && !/HV\d{4}/.test(cuaToi) && !(await l.locator("body").innerText()).includes("Đánh giá tháng"));
  await t.context().close(); await l.context().close();
}
// TC46, TC47 Khách tiềm năng (BR-41): sale chăm, lễ tân lập gói
{
  const s = await login("sale1");
  const so = "0977" + String(Date.now()).slice(-6);
  const goiHomNay = await s.locator("[data-testid=viec-goi-khach]").innerText().catch(() => "");
  await s.goto(B + "/khach-tiem-nang/new");
  await s.fill("input[name=fullName]", "Võ Tiềm Năng"); await s.fill("input[name=phone]", so);
  await s.selectOption("select[name=packageId]", { label: "Gói 1 tháng" });
  await s.click("button:has-text('Lưu khách')");
  const thieu = await s.getByText("tích ô đồng ý trước khi lưu").waitFor({ timeout: 5000 }).then(() => true, () => false);
  await s.check("input[name=consent]"); await s.click("button:has-text('Lưu khách')");
  await s.waitForURL(/\/khach-tiem-nang\/\d+$/);
  const url = s.url();
  await s.locator("label", { hasText: "Đồng ý mua" }).click();
  await s.click("button:has-text('Lưu kết quả')");
  await s.locator("[data-testid=buoc-tiep]", { hasText: "lễ tân lập gói" }).waitFor({ timeout: 5000 });
  ok("TC46 Sale thêm khách (bắt buộc đồng ý), ghi Đồng ý mua; Việc hôm nay có khách tới hẹn", thieu && goiHomNay.includes("Phan Quốc Bảo") && goiHomNay.includes("trễ hẹn"));

  const s2 = await login("sale2");
  await s2.goto(url);
  const chan = (await s2.locator("main").innerText()).includes("Không tìm thấy trang");
  await s2.goto(B + "/khach-tiem-nang/new");
  await s2.fill("input[name=fullName]", "Trùng Số"); await s2.fill("input[name=phone]", so); await s2.check("input[name=consent]");
  await s2.click("button:has-text('Lưu khách')");
  ok("TC46b Sale khác không mở được khách này; thêm trùng số thì báo ai đang phụ trách", chan && await s2.getByText("Bùi Thanh Tùng đang phụ trách").waitFor({ timeout: 5000 }).then(() => true, () => false));
  await s2.context().close();

  const p = await login("letan");
  await p.locator("[data-testid=viec-lap-goi] a", { hasText: "Võ Tiềm Năng" }).click();
  await p.waitForURL(/prospectId=/);
  const hop = await p.locator("[data-testid=khach-tiem-nang]").innerText();
  const sanGoi = await p.locator("select[name=packageId] option:checked").innerText();
  await p.fill("input[name=initialPayment]", "600000");
  await p.click("button:has-text('Lưu đăng ký')"); await p.waitForURL(/\/subscriptions\/\d+$/);
  const dk = await p.locator("main").innerText();
  await s.goto(url);
  const daMua = await s.locator("main").innerText();
  await s.goto(B + "/commissions");
  ok("TC47 Lễ tân lập gói không nhập lại, hoa hồng về đúng sale, khách chuyển Đã mua",
    hop.includes(so) && hop.includes("Bùi Thanh Tùng") && sanGoi.startsWith("Gói 1 tháng") && dk.includes("Võ Tiềm Năng") && daMua.includes("Đã mua") && (await s.locator("main").innerText()).includes("Võ Tiềm Năng"));

  await s.goto(B + "/khach-tiem-nang");
  await s.locator("tbody a", { hasText: "Tạ Minh Khôi" }).click();
  await s.waitForURL(/\/khach-tiem-nang\/\d+$/); // ô lọc ở trang danh sách cũng có chữ "Không mua"
  await s.locator("label", { hasText: "Không mua" }).click();
  await s.fill("input[name=note] >> nth=0", "Giá cao"); await s.click("button:has-text('Lưu kết quả')");
  await s.getByText("Đã xóa họ tên, số điện thoại").waitFor({ timeout: 5000 });
  ok("TC47b Khách không mua: đóng, xóa họ tên và số điện thoại, giữ lý do", !/Tạ Minh Khôi|0868000203/.test(await s.locator("main").innerText()) && (await s.locator("main").innerText()).includes("Giá cao"));
  await s.context().close(); await p.context().close();
}
// TC27 BR-26: dò mật khẩu bị tạm khóa (tài khoản giả, không ảnh hưởng tài khoản demo; chạy cuối cùng)
{
  const p = await (await b.newContext()).newPage();
  let msg = "";
  for (let i = 0; i < 6; i++) {
    await p.goto(B + "/login");
    await p.fill("input[name=username]", "do_mat_khau"); await p.fill("input[name=password]", "sai" + i);
    await p.click("button[type=submit]"); await p.waitForTimeout(500);
    msg = await p.content();
  }
  ok("TC27 Sai mật khẩu 5 lần thì lần sau bị tạm khóa", msg.includes("sai quá nhiều lần"));
}
console.log(results.join("\n"));
const failed = results.filter((r) => !r.startsWith("PASS")).length;
console.log(`\nKết quả: ${results.length - failed}/${results.length} đạt`);
await b.close();
process.exit(failed ? 1 : 0);
