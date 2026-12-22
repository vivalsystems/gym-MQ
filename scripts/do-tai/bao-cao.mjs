// GYM-DT-01. Viết báo cáo Markdown từ ket-qua.json.
//   node scripts/do-tai/bao-cao.mjs <ket-qua.json> [ket-qua-cu.json] > bao-cao.md
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const n = (x, le = 0) => (x == null ? "–" : x.toLocaleString("vi-VN", { minimumFractionDigits: le, maximumFractionDigits: le }));
const bang = (dau, dong) => [`| ${dau.join(" | ")} |`, `|${dau.map((_, i) => (i ? "---:" : "---")).join("|")}|`, ...dong.map((d) => `| ${d.join(" | ")} |`)].join("\n");
const ten = (d) => `${d.csdl}, ${n(d.quyMo.hoiVien)} hội viên`;

/** Bậc cao nhất còn đạt ngưỡng: không lỗi và p95 toàn bộ yêu cầu không vượt ngưỡng (dừng ở bậc đầu tiên không đạt). */
export function sucChua(d, nguong) {
  let dat = null;
  for (const r of d.epTai) {
    if (r.loi || r.chung.p95 > nguong) break;
    dat = r;
  }
  return dat;
}

export function vietBaoCao(kq, cu) {
  const t = kq.thamSo, m = kq.may;
  const ngay = new Date(new Date(kq.luc).getTime() + 7 * 3600_000).toISOString();
  const out = [];
  const muc = (s) => out.push("", `## ${s}`, "");
  out.push(`Đo lúc ${ngay.slice(11, 16)} ngày ${ngay.slice(0, 10).split("-").reverse().join("/")} (giờ Việt Nam), mã nguồn tại commit \`${kq.commit}\`.`);

  muc("Cấu hình máy đo");
  out.push(bang(["Mục", "Giá trị"], [
    ["CPU", `${m.cpu}, ${m.soLoi} lõi${m.mayAo ? " (máy ảo trên đám mây)" : ""}`], ["RAM", `${m.ramGB} GB`], ["Hệ điều hành", m.heDieuHanh],
    ["Nền tảng", `Node.js ${m.node}, Next.js ${m.next}, bản production, một tiến trình \`server.mjs\``], ["CSDL", [...new Set(kq.dot.map((d) => d.phienBan))].join("; ")],
    ["Vị trí bộ bắn tải", "Cùng máy với ứng dụng và CSDL, qua 127.0.0.1 (không gồm độ trễ mạng)"],
  ]).replace("---:", "---"));

  muc("Quy mô dữ liệu");
  out.push(bang(["Bộ dữ liệu", "Đăng ký", "Phiếu thu", "Hoa hồng", "Check-in", "Check-in trong ngày"], kq.dot.map((d) => [ten(d), n(d.quyMo.dangKy), n(d.quyMo.phieuThu), n(d.quyMo.hoaHong), n(d.quyMo.checkIn), n(d.quyMo.checkInHomNay)])));

  muc("Tổng hợp");
  out.push(`Sức chứa là số luồng gửi liên tục cao nhất trong các bậc ${[...new Set(t.bac)].join(", ")} mà p95 không quá ${n(t.nguongMs)} ms và không có lỗi.`, "");
  out.push(bang(["Bộ dữ liệu", `${t.nhanVien} nhân viên dùng bình thường: p50 (ms)`, "p95 (ms)", "Lỗi", "Sức chứa (luồng)", "Thông lượng tại đó (yêu cầu/giây)", "p95 tại đó (ms)"], kq.dot.map((d) => {
    const s = sucChua(d, t.nguongMs);
    return [ten(d), n(d.thuong.chung.p50), n(d.thuong.chung.p95), n(d.thuong.loi), s ? n(s.vu) : "không đạt", n(s?.thongLuong, 1), n(s?.chung.p95)];
  })));

  muc("Thời gian phản hồi từng màn hình, một người dùng");
  out.push(`p50 / p95, đơn vị ms, mỗi màn hình ${t.lan} lần.`, "");
  out.push(bang(["Màn hình", ...kq.dot.map(ten)], Object.keys(kq.dot[0].manHinh).map((k) => [k, ...kq.dot.map((d) => { const x = d.manHinh[k]; return x?.n ? `${n(x.p50)} / ${n(x.p95)}${x.loi ? ` (${x.loi} lỗi)` : ""}` : "lỗi"; })])));

  muc("Ép tải theo bậc");
  out.push(`Mỗi luồng gửi yêu cầu kế tiếp ngay khi nhận xong, không nghỉ, ${t.giay} giây mỗi bậc. CPU ứng dụng tính theo một lõi (100% = hết một lõi).`);
  for (const d of kq.dot) {
    out.push("", `**${ten(d)}**`, "", bang(["Số luồng", "Yêu cầu/giây", "p50 (ms)", "p95 (ms)", "p99 (ms)", "p95 đọc (ms)", "p95 ghi (ms)", "Lỗi", "CPU ứng dụng", "CPU cả máy", "CPU bộ bắn tải", "RAM ứng dụng (MB)"], d.epTai.map((r, i) => [
      n(r.vu) + (d.epTai.findIndex((e) => e.vu === r.vu) < i ? " (đo lại)" : ""), n(r.thongLuong, 1), n(r.chung.p50), n(r.chung.p95), n(r.chung.p99), n(r.doc.p95), n(r.ghi.p95), n(r.loi), r.cpu.app == null ? "–" : `${n(r.cpu.app)}%`, `${n(r.cpu.may)}%`, `${n(r.cpu.boBanTai)}%`, n(r.ramAppMB)])));
  }

  muc("Đối chiếu dữ liệu sau khi ép tải");
  out.push(bang(["Bộ dữ liệu", "Check-in: bộ bắn / CSDL", "Phiếu thu: bộ bắn / CSDL", "Hội viên có hai lượt mở", "Đăng ký thu vượt công nợ", "Buổi lớp quá sức chứa"], kq.dot.map((d) => [ten(d), `${n(d.boBan.checkIn)} / ${n(d.doiChieu.checkInMoi)}`, `${n(d.boBan.thuTien)} / ${n(d.doiChieu.phieuThuMoi)}`, n(d.doiChieu.hoiVienMoTrung), n(d.doiChieu.dangKyThuVuot), n(d.doiChieu.lopQuaTai)])));

  const loi = kq.dot.filter((d) => d.loiMau.length);
  if (loi.length) {
    muc("Lỗi ghi nhận");
    for (const d of loi) out.push(`- ${ten(d)}: ${[...new Set(d.loiMau.map((x) => x.replace(/\d{3,}/g, "…")))].slice(0, 5).join("; ")}`);
  }

  if (cu) {
    muc(`So với lần đo trước (commit \`${cu.commit}\`)`);
    if (cu.may.cpu !== m.cpu || cu.may.soLoi !== m.soLoi) out.push("**Hai lần đo khác cấu hình máy, không so trực tiếp được.**", "");
    const dong = [];
    for (const d of kq.dot) {
      const c = cu.dot.find((x) => x.csdl === d.csdl && x.them === d.them);
      if (!c) continue;
      for (const [k, x] of Object.entries(d.manHinh)) {
        const y = c.manHinh[k];
        if (y?.p50 && x.p50) dong.push([`${ten(d)}: ${k}`, n(y.p50), n(x.p50), `${x.p50 >= y.p50 ? "+" : "−"}${n(Math.abs(x.p50 / y.p50 - 1) * 100)}%`]);
      }
      for (const r of d.epTai.filter((r, i) => d.epTai.findIndex((e) => e.vu === r.vu) === i)) {
        const y = c.epTai.find((e) => e.vu === r.vu);
        if (y) dong.push([`${ten(d)}: ép tải ${r.vu} luồng (p95)`, n(y.chung.p95), n(r.chung.p95), `${r.chung.p95 >= y.chung.p95 ? "+" : "−"}${n(Math.abs(r.chung.p95 / y.chung.p95 - 1) * 100)}%`]);
      }
    }
    out.push("Từng màn hình so p50, ép tải so p95; đơn vị ms.", "", bang(["Hạng mục", "Trước", "Sau", "Chênh"], dong));
  }
  return out.join("\n") + "\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const doc = (f) => JSON.parse(readFileSync(f, "utf8"));
  process.stdout.write(vietBaoCao(doc(process.argv[2]), process.argv[3] ? doc(process.argv[3]) : null));
}
