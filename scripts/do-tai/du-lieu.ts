/**
 * GYM-DT-01. Dữ liệu cho phép đo tải. Do chay.mjs gọi, chạy trên CSDL RIÊNG (tên có "do-tai"/"do_tai").
 *   tsx scripts/do-tai/du-lieu.ts nap  <số hội viên thêm> <file mục tiêu.json>
 *   tsx scripts/do-tai/du-lieu.ts kiem <file mục tiêu.json>
 *
 * nap:  thêm N hội viên cùng 18 tháng đăng ký, phiếu thu, hoa hồng, check-in lên trên bộ dữ liệu mẫu (prisma/seed.ts),
 *       rồi ghi ra danh sách id mà bộ bắn tải dùng (hội viên được phép vào tập, đăng ký còn nợ, từ khóa tìm kiếm).
 * kiem: sau khi bắn tải, đếm lại trong CSDL để biết tải cao có làm sai số liệu không (BR-04, BR-08, BR-10, BR-23).
 *
 * PRNG cố định: cùng ngày chạy và cùng N thì ra cùng một bộ dữ liệu.
 */
import { readFileSync, writeFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import { db } from "../../src/lib/db";
import { DATABASE_URL } from "../../src/lib/db-kind";
import { addDays, periodOf, today, toDateInput } from "../../src/lib/dates";
import { findAccessSubscription } from "../../src/lib/services/checkin";
import { getNumber } from "../../src/lib/settings";

if (!/do[-_]tai/.test(DATABASE_URL)) {
  throw new Error(`Chỉ chạy trên CSDL đo tải (tên có do-tai hoặc do_tai), không chạy trên ${DATABASE_URL.replace(/:[^:@/]*@/, ":***@")}`);
}

const SO_THANG = 18;
const TY_LE_GIA_HAN = 0.75;
const TY_LE_NO = 0.08;
const TY_LE_DEN_TAP_NGAY = 0.27; // khoảng 8 buổi mỗi tháng

let s = 20261222;
const rand = () => ((s = (s * 1664525 + 1013904223) % 4294967296), s / 4294967296);
const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)];
const chance = (p: number) => rand() < p;

/** Ghi theo lô để không vượt giới hạn tham số của CSDL và không giữ một câu INSERT quá lớn. */
async function theoLo<T>(rows: T[], ghi: (lo: T[]) => Promise<unknown>, co = 2000) {
  for (let i = 0; i < rows.length; i += co) await ghi(rows.slice(i, i + co));
}

const soCuoi = (code: string | undefined, prefix: string) => (code ? Number(code.slice(prefix.length)) : 0);

async function nap(n: number, file: string) {
  const T = today();
  const now = new Date();
  const employees = await db.employee.findMany();
  const sellers = employees.filter((e) => e.position === "SALES" || e.position === "RECEPTIONIST");
  const letan = employees.filter((e) => e.position === "RECEPTIONIST");
  const packages = await db.package.findMany({ where: { type: "MEMBERSHIP", isActive: true } });

  if (n > 0) {
    const lastMember = await db.member.findFirst({ orderBy: { code: "desc" } });
    const lastSub = await db.subscription.findFirst({ orderBy: { code: "desc" } });
    const lastPay = await db.payment.findFirst({ orderBy: { code: "desc" } });
    let mNo = soCuoi(lastMember?.code, "HV");
    let sNo = soCuoi(lastSub?.code, "DK");
    let pNo = soCuoi(lastPay?.code, "PT");

    const HO = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Phan", "Vũ", "Đặng", "Bùi", "Đỗ"];
    const DEM = ["Văn", "Thị", "Minh", "Ngọc", "Đức", "Thu", "Quốc", "Thanh"];
    const TEN = ["An", "Bình", "Cường", "Dung", "Giang", "Hải", "Hương", "Khánh", "Linh", "Long", "Nam", "Nhung", "Phúc", "Sơn", "Trang", "Việt"];

    const members = Array.from({ length: n }, (_, i) => ({
      code: `HV${String(++mNo).padStart(4, "0")}`,
      fullName: `${pick(HO)} ${pick(DEM)} ${pick(TEN)}`,
      gender: pick(["M", "F"]),
      phone: `08${String(i + 1).padStart(8, "0")}`,
      joinedAt: new Date(addDays(T, -Math.floor(rand() * SO_THANG * 30)).getTime()),
    }));
    await theoLo(members, (data) => db.member.createMany({ data }));
    const memberId = new Map((await db.member.findMany({ select: { id: true, code: true } })).map((m) => [m.code, m.id]));

    type Sub = Parameters<typeof db.subscription.createMany>[0] extends { data: infer D } | undefined ? Extract<D, unknown[]>[number] : never;
    const subs: Sub[] = [];
    const kieuSub: { code: string; start: Date; end: Date; memberId: number; final: number; sale: number; no: boolean }[] = [];
    for (const m of members) {
      let start = m.joinedAt;
      while (start <= T) {
        const p = pick(packages);
        const end = addDays(start, p.durationDays - 1);
        const row = { code: `DK${String(++sNo).padStart(6, "0")}`, start, end, memberId: memberId.get(m.code)!, final: p.price, sale: pick(sellers).id, no: chance(TY_LE_NO) };
        kieuSub.push(row);
        subs.push({
          code: row.code, memberId: row.memberId, packageId: p.id, packageName: p.name, packageType: p.type, durationDays: p.durationDays,
          startDate: start, endDate: end, listPrice: p.price, finalAmount: p.price, saleEmployeeId: row.sale, createdAt: start,
          status: end < T ? "EXPIRED" : "ACTIVE",
        });
        if (!chance(TY_LE_GIA_HAN)) break;
        start = addDays(end, 1);
      }
    }
    await theoLo(subs, (data) => db.subscription.createMany({ data }));
    const subId = new Map((await db.subscription.findMany({ select: { id: true, code: true } })).map((x) => [x.code, x.id]));

    const rate = await getNumber("SALE_COMMISSION_RATE", T);
    const pays = kieuSub.map((k) => ({
      code: `PT${String(++pNo).padStart(6, "0")}`, subscriptionId: subId.get(k.code)!, memberId: k.memberId,
      amount: k.no ? Math.round(k.final / 2 / 1000) * 1000 : k.final, method: pick(["CASH", "TRANSFER", "CARD"]), paidAt: k.start, receivedById: pick(letan).id,
    }));
    await theoLo(pays, (data) => db.payment.createMany({ data }));
    const payId = new Map((await db.payment.findMany({ select: { id: true, code: true } })).map((x) => [x.code, x.id]));
    const comms = pays.map((p, i) => ({
      employeeId: kieuSub[i].sale, type: "SALE", period: periodOf(p.paidAt), baseAmount: p.amount, rate, amount: Math.round(p.amount * rate), paymentId: payId.get(p.code)!,
    }));
    await theoLo(comms, (data) => db.commission.createMany({ data }));

    const checkins: { memberId: number; subscriptionId: number; checkInAt: Date; checkOutAt: Date }[] = [];
    for (const k of kieuSub) {
      for (let d = k.start; d <= k.end && d <= T; d = addDays(d, 1)) {
        if (!chance(TY_LE_DEN_TAP_NGAY)) continue;
        // Lượt của hôm nay nằm trong khoảng 0h đến hiện tại (đã ra), để trang Check-in có danh sách như ngày thật
        const homNay = d.getTime() === T.getTime();
        const vao = homNay ? new Date(T.getTime() + rand() * (now.getTime() - T.getTime())) : new Date(d.getTime() + (6 + rand() * 15) * 3600_000);
        const ra = homNay ? now : new Date(vao.getTime() + 75 * 60_000);
        checkins.push({ memberId: k.memberId, subscriptionId: subId.get(k.code)!, checkInAt: vao, checkOutAt: ra });
      }
    }
    await theoLo(checkins, (data) => db.checkIn.createMany({ data }));
  }

  // Mục tiêu cho bộ bắn tải: chỉ lấy hội viên thật sự được vào tập (dùng chính hàm BR-07) và chưa có lượt mở
  const ungVien = await db.member.findMany({
    where: { status: "ACTIVE", subscriptions: { some: { status: "ACTIVE", startDate: { lte: T }, endDate: { gte: addDays(T, 8) } } }, checkIns: { none: { openDay: toDateInput(T) } } },
    select: { id: true, code: true, fullName: true, phone: true },
    orderBy: { id: "asc" },
  });
  const hoiVien = [];
  for (const m of ungVien) {
    if (hoiVien.length >= 400) break;
    // Dữ liệu mẫu để openDay = NULL ở lượt đang mở, nên lọc thêm theo giờ ra
    const mo = await db.checkIn.count({ where: { memberId: m.id, checkOutAt: null, checkInAt: { gte: T } } });
    if (!mo && (await findAccessSubscription(m.id, now))) hoiVien.push(m);
  }
  // Tài khoản cổng hội viên (BR-28) cho các hội viên này, mật khẩu như tài khoản mẫu
  const daCo = new Set((await db.memberAccount.findMany({ select: { memberId: true } })).map((x) => x.memberId));
  const passwordHash = await bcrypt.hash("123456", 10);
  await db.memberAccount.createMany({ data: hoiVien.filter((m) => !daCo.has(m.id)).map((m) => ({ memberId: m.id, passwordHash })) });

  // Truy vấn thẳng, không qua hàm của ứng dụng: nếu hàm đó lỗi ở quy mô lớn thì phép đo phải ghi nhận được, không dừng ở bước này
  const no = (
    await db.$queryRawUnsafe<{ id: number }[]>(
      `SELECT s."id" FROM "Subscription" s JOIN "Payment" p ON p."subscriptionId" = s."id" AND p."status" = 'VALID'
       WHERE s."status" <> 'CANCELLED' GROUP BY s."id", s."finalAmount" HAVING s."finalAmount" - SUM(p."amount") >= 100000 ORDER BY s."id" LIMIT 300`,
    )
  ).map((x) => Number(x.id));
  const quyMo = await dem();
  writeFileSync(file, JSON.stringify({ hoiVien, dangKyNo: no, quyMo }, null, 1));
  console.log("Quy mô dữ liệu:", quyMo);
}

async function dem() {
  const [hoiVien, dangKy, phieuThu, checkIn, hoaHong, checkInHomNay] = await Promise.all([
    db.member.count(), db.subscription.count(), db.payment.count(), db.checkIn.count(), db.commission.count(), db.checkIn.count({ where: { checkInAt: { gte: today() } } }),
  ]);
  return { hoiVien, dangKy, phieuThu, checkIn, hoaHong, checkInHomNay };
}

async function kiem(file: string) {
  const truoc = JSON.parse(readFileSync(file, "utf8")).quyMo as Awaited<ReturnType<typeof dem>>;
  const sau = await dem();
  // BR-08: mỗi hội viên tối đa một lượt mở trong ngày
  const moTrung = await db.checkIn.groupBy({ by: ["memberId"], where: { checkInAt: { gte: today() }, checkOutAt: null }, _count: true, having: { memberId: { _count: { gt: 1 } } } });
  // BR-04: tổng phiếu hợp lệ không vượt thành tiền
  const vuot = await db.$queryRawUnsafe<{ n: number | bigint }[]>(
    `SELECT COUNT(*) AS n FROM (SELECT s."id" FROM "Subscription" s JOIN "Payment" p ON p."subscriptionId" = s."id" AND p."status" = 'VALID' GROUP BY s."id", s."finalAmount" HAVING SUM(p."amount") > s."finalAmount") x`,
  );
  // BR-10: số chỗ đã đặt không vượt sức chứa của buổi lớp
  const lop = await db.classSession.findMany({ select: { capacity: true, _count: { select: { bookings: { where: { status: { in: ["BOOKED", "ATTENDED"] } } } } } } });
  const lopQuaTai = lop.filter((x) => x._count.bookings > x.capacity).length;
  console.log(JSON.stringify({ lopQuaTai, checkInMoi: sau.checkIn - truoc.checkIn, phieuThuMoi: sau.phieuThu - truoc.phieuThu, hoiVienMoTrung: moTrung.length, dangKyThuVuot: Number(vuot[0].n) }));
}

const [lenh, a, b] = process.argv.slice(2);
(lenh === "nap" ? nap(Number(a), b) : lenh === "kiem" ? kiem(a) : Promise.reject(new Error("Lệnh: nap | kiem")))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
