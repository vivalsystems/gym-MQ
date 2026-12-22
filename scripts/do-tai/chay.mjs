/**
 * GYM-DT-01. Đo tải và thời gian phản hồi của GymApp bằng một lệnh, chạy lại được sau mỗi lần thêm tính năng.
 *
 *   npm run load:test                        SQLite, ba quy mô dữ liệu (thêm 0 / 1.000 / 5.000 hội viên)
 *   DO_TAI_PG_URL=postgresql://.../gym_do_tai npm run load:test      đo cả PostgreSQL rồi tới SQLite
 *   npm run load:test -- --quy-mo 1000 --giay 5                      chạy nhanh để thử công cụ
 *   npm run load:test -- --so-voi docs/do-tai/nen-20261223.json      thêm bảng so với lần đo trước
 *
 * Tham số: --quy-mo 0,1000,5000 (số hội viên thêm vào dữ liệu mẫu) · --bac 1,5,10,20,50,1 (số người dùng ảo gửi liên tục;
 *          bậc 1 lặp lại ở cuối để thấy hệ thống có chậm dần theo dữ liệu phát sinh trong lúc đo không)
 *          --giay 15 (thời gian đo mỗi bậc) · --lan 20 (số lần mỗi màn hình) · --nhan-vien 20 (số người trong tình huống vận hành thường, nghỉ 2–5 giây giữa hai thao tác)
 *          --nguong 1000 (p95 chấp nhận được, ms) · --cong 3999 · --ra <thư mục> · --chi pg|sqlite
 *
 * Mỗi quy mô: tạo CSDL đo tải mới -> migration -> seed -> nạp thêm dữ liệu -> bật server.mjs (bản production) ->
 * làm nóng -> đo -> tắt -> đối chiếu CSDL. Không đụng dev.db. CSDL PostgreSQL trong DO_TAI_PG_URL bị XÓA SẠCH,
 * nên tên phải có "do_tai". Prisma Client và .next được dựng lại theo từng CSDL; SQLite chạy cuối để trả về trạng thái demo.
 */
import { execFileSync, execSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { BanTai } from "./ban-tai.mjs";
import { vietBaoCao } from "./bao-cao.mjs";

const { values: o } = parseArgs({
  options: {
    "quy-mo": { type: "string", default: "0,1000,5000" }, bac: { type: "string", default: "1,5,10,20,50,1" }, giay: { type: "string", default: "15" },
    lan: { type: "string", default: "20" }, "nhan-vien": { type: "string", default: "20" }, nguong: { type: "string", default: "1000" },
    cong: { type: "string", default: "3999" }, ra: { type: "string" }, chi: { type: "string" }, "so-voi": { type: "string" },
  },
});
const so = (x) => x.split(",").map(Number);
const soVoi = o["so-voi"] ? JSON.parse(readFileSync(o["so-voi"], "utf8")) : null;
const stamp = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 16).replace(/[-:]/g, "").replace("T", "-");
const RA = path.resolve(o.ra ?? path.join("do-tai-output", stamp));
mkdirSync(RA, { recursive: true });

const PG = process.env.DO_TAI_PG_URL;
if (PG && !/do_tai/.test(new URL(PG).pathname)) throw new Error("Tên CSDL trong DO_TAI_PG_URL phải có do_tai, vì CSDL này bị xóa sạch khi đo");
const FILE_DB = path.resolve("do-tai-output", "do-tai.db");
const CSDL = [
  { ten: "PostgreSQL", ma: "pg", url: PG },
  { ten: "SQLite", ma: "sqlite", url: `file:${FILE_DB}` },
].filter((c) => c.url && (!o.chi || o.chi === c.ma));
if (!CSDL.length) throw new Error("Không có CSDL để đo (đo PostgreSQL cần biến DO_TAI_PG_URL)");

const AUTH_SECRET = "do-tai-chi-dung-cuc-bo-khong-dung-that-32-ky-tu";
const moiTruong = (url) => ({ ...process.env, DATABASE_URL: url, AUTH_SECRET, ASSISTANT_MODE: "offline", NODE_ENV: "production" });
const lenh = (cmd, url) => {
  try {
    return execSync(cmd, { env: moiTruong(url), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 1 << 26 });
  } catch (e) {
    throw new Error(`Lỗi khi chạy "${cmd}":\n${e.stdout}\n${e.stderr}`);
  }
};
const git = (...a) => { try { return execFileSync("git", a, { encoding: "utf8" }).trim(); } catch { return ""; } };

async function csdlTrong(c) {
  if (c.ma === "sqlite") {
    for (const duoi of ["", "-journal", "-wal", "-shm"]) rmSync(FILE_DB + duoi, { force: true });
    return `SQLite ${process.getBuiltinModule("node:module").createRequire(import.meta.url)("better-sqlite3")(":memory:").prepare("select sqlite_version() v").get().v}`;
  }
  const { default: pg } = await import("pg");
  const k = new pg.Client({ connectionString: c.url });
  await k.connect();
  await k.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  const v = (await k.query("SHOW server_version")).rows[0].server_version;
  await k.end();
  return `PostgreSQL ${v}`;
}

async function capNhatThongKe(c) {
  if (c.ma !== "pg") return;
  const { default: pg } = await import("pg");
  const k = new pg.Client({ connectionString: c.url });
  await k.connect();
  await k.query("VACUUM ANALYZE"); // autovacuum trên máy chủ thật làm việc này; ở đây làm ngay để không đo lẫn thời gian dọn
  await k.end();
}

async function batMayChu(url) {
  const base = `http://127.0.0.1:${o.cong}`;
  const daCo = await fetch(`${base}/login`).then(() => true, () => false);
  if (daCo) throw new Error(`Cổng ${o.cong} đang có chương trình khác, chọn cổng khác bằng --cong`);
  const p = spawn(process.execPath, ["server.mjs"], { env: { ...moiTruong(url), PORT: o.cong, HOST: "127.0.0.1" }, stdio: ["ignore", "ignore", "pipe"] });
  let nhatKy = "";
  p.stderr.on("data", (d) => (nhatKy = (nhatKy + d).slice(-4000)));
  for (let i = 0; i < 60; i++) {
    if (p.exitCode != null) throw new Error(`Máy chủ không khởi động được:\n${nhatKy}`);
    if (await fetch(`${base}/login`).then((r) => r.ok, () => false)) return { base, p, nhatKy: () => nhatKy };
    await new Promise((r) => setTimeout(r, 500));
  }
  p.kill();
  throw new Error("Máy chủ không trả lời sau 30 giây");
}

const goi = JSON.parse(readFileSync("node_modules/next/package.json", "utf8"));
const kq = {
  ma: "GYM-DT-01", luc: new Date().toISOString(),
  commit: git("rev-parse", "--short", "HEAD") + (git("status", "--porcelain", "--", "src", "prisma", "package-lock.json") ? " (có sửa đổi chưa commit)" : ""),
  may: {
    cpu: os.cpus()[0].model.trim(), soLoi: os.cpus().length, ramGB: Math.round(os.totalmem() / 2 ** 30), heDieuHanh: `${os.type()} ${os.release()} ${os.arch()}`,
    mayAo: (() => { try { return /\bhypervisor\b/.test(readFileSync("/proc/cpuinfo", "utf8")); } catch { return null; } })(),
    node: process.version, next: goi.version,
  },
  thamSo: { bac: so(o.bac), giay: Number(o.giay), lan: Number(o.lan), nhanVien: Number(o["nhan-vien"]), nguongMs: Number(o.nguong) },
  dot: [],
};

for (const c of CSDL) {
  console.log(`\n== ${c.ten}: sinh Prisma Client và build`);
  lenh("npx prisma generate", c.url);
  lenh("npm run build", c.url);
  for (const them of so(o["quy-mo"])) {
    const phienBan = await csdlTrong(c);
    console.log(`-- ${c.ten}, thêm ${them} hội viên: tạo dữ liệu`);
    const mucTieu = path.join(RA, `muc-tieu-${c.ma}-${them}.json`);
    lenh("npx prisma migrate deploy", c.url);
    lenh("npx tsx prisma/seed.ts", c.url);
    lenh(`npx tsx scripts/do-tai/du-lieu.ts nap ${them} "${mucTieu}"`, c.url);
    await capNhatThongKe(c);
    const mt = JSON.parse(readFileSync(mucTieu, "utf8"));
    const mc = await batMayChu(c.url);
    try {
      const b = new BanTai({ base: mc.base, mucTieu: mt, pid: mc.p.pid });
      await b.khoiDong();
      const d = { csdl: c.ten, phienBan, them, quyMo: mt.quyMo };
      d.manHinh = await b.tungManHinh(kq.thamSo.lan);
      console.log(`   một người dùng: chậm nhất ${Object.entries(d.manHinh).sort((x, y) => y[1].p95 - x[1].p95).slice(0, 3).map(([k, v]) => `${k} ${v.p95} ms`).join(", ")}`);
      d.thuong = await b.dot({ vu: kq.thamSo.nhanVien, giay: 2 * kq.thamSo.giay, nghi: [2, 5] });
      d.epTai = [];
      for (const vu of kq.thamSo.bac) {
        const r = await b.dot({ vu, giay: kq.thamSo.giay });
        d.epTai.push(r);
        console.log(`   ${vu} luồng: ${r.thongLuong} yêu cầu/giây, p50 ${r.chung.p50} ms, p95 ${r.chung.p95} ms, lỗi ${r.loi}, CPU app ${r.cpu.app}%`);
      }
      d.loiMau = b.loi;
      d.nhatKyLoi = mc.nhatKy();
      d.boBan = b.thanhCong;
      d.doiChieu = JSON.parse(lenh(`npx tsx scripts/do-tai/du-lieu.ts kiem "${mucTieu}"`, c.url).trim().split("\n").at(-1));
      kq.dot.push(d);
    } finally {
      mc.p.kill();
      await new Promise((r) => (mc.p.exitCode != null || mc.p.signalCode ? r() : mc.p.once("exit", r)));
    }
    writeFileSync(path.join(RA, "ket-qua.json"), JSON.stringify(kq, null, 1));
    writeFileSync(path.join(RA, "bao-cao.md"), vietBaoCao(kq, soVoi));
  }
}
console.log(`\nKết quả: ${path.join(RA, "bao-cao.md")}`);
if (CSDL.at(-1).ma === "pg") console.log("Prisma Client và .next đang ở bản PostgreSQL. Để chạy lại demo SQLite: npx prisma generate && npm run build");
const sai = kq.dot.some((d) => d.boBan.checkIn !== d.doiChieu.checkInMoi || d.boBan.thuTien !== d.doiChieu.phieuThuMoi || d.doiChieu.hoiVienMoTrung || d.doiChieu.dangKyThuVuot || d.doiChieu.lopQuaTai);
if (sai) {
  console.error("Đối chiếu CSDL KHÔNG khớp, xem mục Đối chiếu trong báo cáo");
  process.exitCode = 1;
}
process.exit();
