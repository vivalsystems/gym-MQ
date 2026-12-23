// GYM-DT-01. Bộ bắn tải HTTP cho GymApp, chỉ dùng thư viện có sẵn của Node.js.
// Gửi đúng các yêu cầu mà trình duyệt gửi khi tắt JavaScript: GET trang và POST form (Server Action) với các trường ẩn
// lấy từ chính HTML của trang, nên đi qua đủ proxy phân quyền, Server Component, transaction, khóa dòng và nhật ký.
// Không tải file tĩnh (JS/CSS), vì trình duyệt giữ chúng trong bộ nhớ đệm sau lần đầu.
import http from "node:http";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import os from "node:os";
import { performance } from "node:perf_hooks";

const MAT_KHAU = "123456"; // tài khoản của dữ liệu mẫu
const VAI_TRO = ["admin", "letan", "ketoan", "pt1", "sale1"];

/** Trang đọc: tên hiển thị, tài khoản, đường dẫn, mẫu phải có trong HTML (trang lỗi vẫn có thể trả mã 200), trọng số trong hỗn hợp. */
export const TRANG = [
  { ten: "Tổng quan (quản lý)", user: "admin", path: () => "/dashboard", co: /Tổng công nợ/, w: 8 },
  { ten: "Tổng quan (HLV)", user: "pt1", path: () => "/dashboard", co: /Lịch dạy 7 ngày tới/, w: 3 },
  { ten: "Tổng quan (sale)", user: "sale1", path: () => "/dashboard", co: /Khách đang có gói/, w: 3 },
  { ten: "Check-in", user: "letan", path: () => "/checkin", co: /Đang có mặt/, w: 8 },
  { ten: "Danh sách hội viên", user: "letan", path: () => "/members", co: /<h1[^>]*>Hội viên</, w: 5 },
  { ten: "Tìm hội viên", user: "letan", path: (c) => `/members?q=${encodeURIComponent(c.hoiVien().phone)}`, co: />1 hội viên</, w: 12 },
  { ten: "Chi tiết hội viên", user: "letan", path: (c) => `/members/${c.hoiVien().id}`, co: /Tham gia/, w: 10 },
  { ten: "Danh sách đăng ký", user: "letan", path: () => "/subscriptions", co: /200 đăng ký gần nhất/, w: 5 },
  { ten: "Chi tiết đăng ký", user: "letan", path: (c) => `/subscriptions/${c.dangKyNo()}`, co: /Thu tiền/, w: 6 },
  { ten: "Lịch lớp tuần", user: "letan", path: () => "/classes", co: /<h1[^>]*>Lịch lớp/, w: 5 },
  { ten: "Lịch PT", user: "letan", path: () => "/pt", co: /<h1[^>]*>Lịch PT 1-1/, w: 4 },
  { ten: "Phiếu thu", user: "ketoan", path: () => "/payments", co: /phiếu hợp lệ/, w: 3 },
  { ten: "Công nợ", user: "ketoan", path: () => "/debts", co: /đăng ký còn nợ/, w: 3 },
  { ten: "Chấm công", user: "ketoan", path: () => "/attendance", co: /<h1[^>]*>Bảng chấm công/, w: 1 },
  { ten: "Hoa hồng", user: "ketoan", path: () => "/commissions", co: /<h1[^>]*>Hoa hồng/, w: 1 },
  { ten: "Bảng lương", user: "ketoan", path: () => "/payroll", co: /<h1[^>]*>Bảng lương/, w: 1 },
  { ten: "Báo cáo tháng", user: "ketoan", path: () => "/reports", co: /Doanh thu 12 tháng/, w: 1 },
  { ten: "Giữ chân hội viên", user: "ketoan", path: () => "/reports/giu-chan", co: /<h1[^>]*>Báo cáo giữ chân/, w: 1 },
  { ten: "Doanh thu chưa thực hiện", user: "ketoan", path: () => "/reports/doanh-thu-chua-thuc-hien", co: /<h1[^>]*>Doanh thu chưa thực hiện/, w: 1 },
  { ten: "Hội viên: thẻ", user: (c) => c.hvCong(), path: () => "/hoi-vien", co: /Lịch sắp tới/, w: 6 },
  { ten: "Hội viên: gói tập", user: (c) => c.hvCong(), path: () => "/hoi-vien/goi-tap", co: /Lượt vào gần đây/, w: 2 },
  { ten: "Hội viên: lớp nhóm", user: (c) => c.hvCong(), path: () => "/hoi-vien/lop-nhom", co: /<h1[^>]*>Đặt lớp nhóm/, w: 3 },
  { ten: "Hội viên: lấy mã QR", user: (c) => c.hvCong(), path: () => "/hoi-vien/the-qr", co: /"token":"\d{40}"/, w: 4 },
];
const GHI = [
  { ten: "Ghi: check-in", chay: "checkIn", w: 6 },
  { ten: "Ghi: check-in bằng QR", chay: "checkInQr", w: 6 },
  { ten: "Ghi: check-out", chay: "checkOut", w: 8 },
  { ten: "Ghi: lập phiếu thu", chay: "thuTien", w: 4 },
  { ten: "Ghi: đăng nhập", chay: "dangNhap", w: 1 },
  { ten: "Ghi: hội viên đăng nhập", chay: "hvDangNhap", w: 1 },
  { ten: "Ghi: hội viên đặt lớp", chay: "datLop", w: 2 }, // đặt rồi tự hủy, nên số chỗ của lớp không cạn trong lúc đo
];
const SO_HV_CONG = 30; // số hội viên giữ phiên trên cổng, dùng cho check-in QR và đặt lớp

const giaiMa = (x) => x.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Các trường ẩn của form đầu tiên (hoặc cuối cùng) chứa `dau` (Next.js đặt mã Server Action vào đây khi render trên máy chủ). */
export function truongAn(html, dau, cuoi = false) {
  const forms = [...html.matchAll(/<form\b[^>]*>[\s\S]*?<\/form>/g)].map((m) => m[0]).filter((f) => f.includes(dau));
  const form = forms.at(cuoi ? -1 : 0);
  if (!form) return null;
  const out = {};
  for (const [tag] of form.matchAll(/<input\b[^>]*type="hidden"[^>]*>/g)) {
    const name = /\bname="([^"]*)"/.exec(tag)?.[1];
    if (name) out[giaiMa(name)] = giaiMa(/\bvalue="([^"]*)"/.exec(tag)?.[1] ?? "");
  }
  return out;
}

export function phanVi(sorted, p) {
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)];
}
export function tomTat(ms) {
  const a = [...ms].sort((x, y) => x - y);
  const r = (x) => (x == null ? null : Math.round(x * 10) / 10);
  return { n: a.length, tb: r(a.reduce((x, y) => x + y, 0) / (a.length || 1)), p50: r(phanVi(a, 50)), p95: r(phanVi(a, 95)), p99: r(phanVi(a, 99)), max: r(a.at(-1)) };
}

/** CPU đã dùng (giây) của một tiến trình; chỉ có trên Linux, nơi khác trả null. */
function cpuTienTrinh(pid) {
  try {
    const f = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ");
    return (Number(f[11]) + Number(f[12])) / 100;
  } catch {
    return null;
  }
}
function ramTienTrinh(pid) {
  try {
    return Math.round(Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, "utf8"))[1]) / 1024);
  } catch {
    return null;
  }
}
const cpuMay = () => os.cpus().reduce((t, c) => { const all = Object.values(c.times).reduce((a, b) => a + b, 0); return { all: t.all + all, ranh: t.ranh + c.times.idle }; }, { all: 0, ranh: 0 });

export class BanTai {
  constructor({ base, mucTieu, pid }) {
    this.url = new URL(base);
    this.pid = pid;
    this.agent = new http.Agent({ keepAlive: true, maxSockets: Infinity });
    this.cookies = {};
    // Hội viên giữ phiên trên cổng check-in bằng QR, số còn lại bằng mã hội viên
    this.dsCong = mucTieu.hoiVien.slice(0, Math.min(SO_HV_CONG, Math.floor(mucTieu.hoiVien.length / 2)));
    this.tuDo = { ma: mucTieu.hoiVien.slice(this.dsCong.length), qr: [...this.dsCong], lop: [...this.dsCong] };
    this.trongPhong = []; // { hv, an }: đang tập, kèm trường ẩn của nút Check-out
    this.dsHoiVien = mucTieu.hoiVien;
    this.dsNo = mucTieu.dangKyNo;
    this.iHv = this.iNo = this.iCong = 0;
    this.thanhCong = { checkIn: 0, checkOut: 0, thuTien: 0, dangNhap: 0, datLop: 0 }; // tính cả giai đoạn làm nóng, để đối chiếu với CSDL
    this.loi = [];
    this.ghiNhan = null;
    let s = 2026;
    this.rand = () => ((s = (s * 1664525 + 1013904223) % 4294967296), s / 4294967296);
    if (!this.dsHoiVien.length || !this.dsNo.length) throw new Error("Dữ liệu không có hội viên được vào tập hoặc đăng ký còn nợ");
  }
  hoiVien() { return this.dsHoiVien[this.iHv++ % this.dsHoiVien.length]; }
  hvCong() { return `hv${this.dsCong[this.iCong++ % this.dsCong.length].id}`; }
  dangKyNo() { return this.dsNo[this.iNo++ % this.dsNo.length]; }

  goi(method, path, { user, form } = {}) {
    const headers = { accept: "text/html", host: this.url.host };
    if (user) headers.cookie = this.cookies[user];
    let body;
    if (form) {
      const b = `----dotai${randomUUID()}`;
      body = Buffer.from(Object.entries(form).map(([k, v]) => `--${b}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`).join("") + `--${b}--\r\n`);
      Object.assign(headers, { "content-type": `multipart/form-data; boundary=${b}`, "content-length": body.length, origin: this.url.origin });
    }
    const t0 = performance.now();
    const gui = (thuLai) => new Promise((resolve, reject) => {
      const req = http.request({ host: this.url.hostname, port: this.url.port, path, method, headers, agent: this.agent, timeout: 60_000 }, (res) => {
        const parts = [];
        res.on("data", (d) => parts.push(d));
        res.on("error", reject);
        res.on("end", () => resolve({ ms: performance.now() - t0, status: res.statusCode, headers: res.headers, html: Buffer.concat(parts).toString("utf8") }));
      });
      req.on("timeout", () => req.destroy(new Error("Quá 60 giây không có phản hồi")));
      // Máy chủ đóng kết nối rảnh đúng lúc bộ bắn dùng lại nó: yêu cầu chưa được xử lý, gửi lại một lần như trình duyệt vẫn làm
      req.on("error", (e) => (thuLai && req.reusedSocket && e.code === "ECONNRESET" ? gui(false).then(resolve, reject) : reject(e)));
      req.end(body);
    });
    return gui(true);
  }

  /** Gửi một yêu cầu, ghi thời gian vào mục `ten`, kiểm tra nội dung trả về bằng `dat`. */
  async do(ten, dat, ...args) {
    const dich = this.ghiNhan; // giữ đợt đo tại thời điểm gửi
    let r = null, loi = null;
    try {
      r = await this.goi(...args);
      if (!dat(r)) loi = `HTTP ${r.status}, ${/text-red-600">([^<]+)</.exec(r.html)?.[1] ?? "nội dung không đúng"}`;
    } catch (e) {
      loi = e.message;
    }
    if (loi && this.loi.length < 50) this.loi.push(`${ten} ${args[1]}: ${loi}`);
    if (dich) {
      const o = (dich[ten] ??= { ms: [], loi: 0 });
      if (loi) o.loi++;
      else o.ms.push(r.ms);
    }
    return loi ? null : r;
  }

  async doTrang(t) {
    return this.do(t.ten, (r) => r.status === 200 && t.co.test(r.html), "GET", t.path(this), { user: typeof t.user === "function" ? t.user(this) : t.user });
  }

  async dangNhap(user = VAI_TRO[Math.floor(this.rand() * VAI_TRO.length)]) {
    this.anLogin ??= truongAn((await this.goi("GET", "/login")).html, 'name="password"');
    const r = await this.do("Ghi: đăng nhập", (x) => x.status === 303 && x.headers["set-cookie"], "POST", "/login", { form: { ...this.anLogin, username: user, password: MAT_KHAU } });
    if (r) {
      this.thanhCong.dangNhap++;
      this.cookies[user] = r.headers["set-cookie"][0].split(";")[0];
    }
    return r;
  }

  async hvDangNhap(hv = this.dsCong[this.iCong++ % this.dsCong.length]) {
    this.anHv ??= truongAn((await this.goi("GET", "/hoi-vien/dang-nhap")).html, 'name="password"');
    const r = await this.do("Ghi: hội viên đăng nhập", (x) => x.status === 303 && x.headers["set-cookie"], "POST", "/hoi-vien/dang-nhap", { form: { ...this.anHv, keyword: hv.code, password: MAT_KHAU } });
    if (r) this.cookies[`hv${hv.id}`] = r.headers["set-cookie"][0].split(";")[0];
    return r;
  }

  async checkIn() {
    const hv = this.tuDo.ma.shift();
    return hv ? this.vaoTap("Ghi: check-in", hv, "ma", hv.code) : this.checkOut();
  }

  /** Hội viên mở thẻ lấy mã QR, lễ tân quét: hai yêu cầu, tính giờ riêng. */
  async checkInQr() {
    const hv = this.tuDo.qr.shift();
    if (!hv) return this.checkOut();
    const r = await this.doTrang({ ...TRANG.find((x) => x.ten === "Hội viên: lấy mã QR"), user: `hv${hv.id}` });
    if (r) return this.vaoTap("Ghi: check-in bằng QR", hv, "qr", JSON.parse(r.html).token);
    this.tuDo.qr.push(hv);
  }

  async vaoTap(ten, hv, kho, keyword) {
    this.anCheckIn ??= truongAn((await this.goi("GET", "/checkin", { user: "letan" })).html, 'name="keyword"');
    const r = await this.do(ten, (x) => x.status === 200 && x.html.includes("Mời vào"), "POST", "/checkin", { user: "letan", form: { ...this.anCheckIn, keyword } });
    if (!r) return;
    this.thanhCong.checkIn++;
    const dong = r.html.indexOf(`href="/members/${hv.id}"`);
    const an = dong > 0 && truongAn(r.html.slice(dong), "Check-out");
    if (an) this.trongPhong.push({ hv, kho, an });
  }

  async checkOut() {
    const x = this.trongPhong.shift();
    if (!x) return this.tuDo.ma.length ? this.checkIn() : undefined;
    const r = await this.do("Ghi: check-out", (y) => y.status === 200 && y.html.includes("Đang có mặt"), "POST", "/checkin", { user: "letan", form: x.an });
    if (!r) return;
    this.thanhCong.checkOut++;
    this.tuDo[x.kho].push(x.hv);
  }

  async datLop() {
    const hv = this.tuDo.lop.shift();
    if (!hv) return;
    const user = `hv${hv.id}`;
    const trang = await this.doTrang({ ...TRANG.find((x) => x.ten === "Hội viên: lớp nhóm"), user });
    // Buổi xa nhất còn chỗ, để vẫn trong hạn tự hủy (BR-32)
    const an = trang && truongAn(trang.html, "Đặt chỗ", true);
    if (an) {
      const r = await this.do("Ghi: hội viên đặt lớp", (x) => x.status === 200 && x.html.includes("Đã đặt chỗ"), "POST", "/hoi-vien/lop-nhom", { user, form: an });
      if (r) this.thanhCong.datLop++;
      const huy = r && truongAn(r.html, "Hủy chỗ", true);
      if (huy) await this.do("Ghi: hội viên hủy chỗ", (x) => x.status === 200 && x.html.includes("Đã hủy chỗ"), "POST", "/hoi-vien/lop-nhom", { user, form: huy });
    }
    this.tuDo.lop.push(hv);
  }

  async thuTien() {
    const t = TRANG.find((x) => x.ten === "Chi tiết đăng ký");
    const id = this.dangKyNo();
    const trang = await this.doTrang({ ...t, path: () => `/subscriptions/${id}` });
    const an = trang && truongAn(trang.html, 'name="amount"');
    if (!an) return;
    const r = await this.do("Ghi: lập phiếu thu", (x) => x.status === 200 && x.html.includes("Đã lập phiếu thu"), "POST", `/subscriptions/${id}`, { user: "letan", form: { ...an, amount: 1000, method: "CASH", note: "Đo tải" } });
    if (r) this.thanhCong.thuTien++;
  }

  async motViec() {
    const ds = [...TRANG, ...GHI];
    let x = this.rand() * ds.reduce((a, b) => a + b.w, 0);
    const v = ds.find((d) => (x -= d.w) < 0) ?? ds[0];
    return v.chay ? this[v.chay]() : this.doTrang(v);
  }

  async khoiDong() {
    for (const u of VAI_TRO) if (!(await this.dangNhap(u))) throw new Error(`Không đăng nhập được ${u}: ${this.loi.at(-1)}`);
    for (const hv of this.dsCong) if (!(await this.hvDangNhap(hv))) throw new Error(`Hội viên ${hv.code} không đăng nhập được: ${this.loi.at(-1)}`);
    for (const t of TRANG) for (let i = 0; i < 3; i++) await this.doTrang(t); // làm nóng JIT và cache của CSDL
  }

  /** Một người dùng, lần lượt từng màn hình, `lan` lần mỗi màn hình. */
  async tungManHinh(lan) {
    const kq = (this.ghiNhan = {});
    for (const t of TRANG) for (let i = 0; i < lan; i++) await this.doTrang(t);
    for (let i = 0; i < lan; i++) { await this.checkIn(); await this.checkOut(); await this.checkInQr(); await this.checkOut(); await this.thuTien(); await this.dangNhap(); await this.hvDangNhap(); await this.datLop(); }
    this.ghiNhan = null;
    return Object.fromEntries(Object.entries(kq).map(([k, v]) => [k, { ...tomTat(v.ms), loi: v.loi }]));
  }

  /** `vu` người dùng ảo cùng lúc trong `giay` giây; `nghi` = [từ, đến] giây nghỉ giữa hai thao tác, [0, 0] = gửi liên tục. */
  async dot({ vu, giay, lamNong = 3, nghi = [0, 0] }) {
    let chay = true;
    const cho = () => (nghi[1] ? new Promise((r) => setTimeout(r, (nghi[0] + this.rand() * (nghi[1] - nghi[0])) * 1000)) : null);
    const nguoi = Array.from({ length: vu }, async () => {
      if (nghi[1]) await new Promise((r) => setTimeout(r, this.rand() * nghi[1] * 1000)); // không để mọi người bấm cùng một lúc
      while (chay) { await this.motViec(); await cho(); }
    });
    await new Promise((r) => setTimeout(r, lamNong * 1000));
    const kq = (this.ghiNhan = {});
    const t0 = performance.now(), c0 = cpuTienTrinh(this.pid), g0 = process.cpuUsage(), m0 = cpuMay();
    await new Promise((r) => setTimeout(r, giay * 1000));
    const dt = (performance.now() - t0) / 1000, c1 = cpuTienTrinh(this.pid), g1 = process.cpuUsage(g0), m1 = cpuMay();
    this.ghiNhan = null;
    const daXong = Object.values(kq).reduce((a, v) => a + v.ms.length + v.loi, 0);
    chay = false;
    await Promise.all(nguoi); // yêu cầu gửi trong lúc đo nhưng xong sau vẫn được tính thời gian, không tính vào thông lượng
    const pct = (x) => Math.round(x * 100);
    return {
      vu, giay, nghi,
      thongLuong: Math.round((daXong / dt) * 10) / 10,
      loi: Object.values(kq).reduce((a, v) => a + v.loi, 0),
      chung: tomTat(Object.values(kq).flatMap((v) => v.ms)),
      doc: tomTat(Object.entries(kq).filter(([k]) => !k.startsWith("Ghi")).flatMap(([, v]) => v.ms)),
      ghi: tomTat(Object.entries(kq).filter(([k]) => k.startsWith("Ghi")).flatMap(([, v]) => v.ms)),
      theoViec: Object.fromEntries(Object.entries(kq).map(([k, v]) => [k, { ...tomTat(v.ms), loi: v.loi }])),
      cpu: {
        // % của MỘT lõi; máy: % của toàn bộ lõi
        app: c0 == null ? null : pct((c1 - c0) / dt),
        boBanTai: pct((g1.user + g1.system) / 1e6 / dt),
        may: pct(1 - (m1.ranh - m0.ranh) / (m1.all - m0.all)),
      },
      ramAppMB: ramTienTrinh(this.pid),
    };
  }
}
