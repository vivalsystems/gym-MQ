/**
 * Kiểm thử các tính năng mở rộng: bảo lưu gói (BR-18), số tiền bằng chữ (phiếu thu),
 * nhật ký thao tác (BR-19) và chatbot tư vấn khách hàng (dữ liệu cá nhân không gửi AI).
 */
import { before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("mo-rong");
const { today, addDays, toDateInput } = await import("../../src/lib/dates");
const { createSubscription } = await import("../../src/lib/services/subscription");
const { checkIn } = await import("../../src/lib/services/checkin");
const { createPtSession } = await import("../../src/lib/services/schedule");
const { createFreeze, endFreeze } = await import("../../src/lib/services/freeze");
const { audit } = await import("../../src/lib/services/audit");
const { moneyInWords } = await import("../../src/lib/format");
const { answerOffline } = await import("../../src/lib/assistant/offline");
const { BusinessError } = await import("../../src/lib/services/errors");

let base: Awaited<ReturnType<typeof seedBasics>>;
before(async () => {
  base = await seedBasics(db);
});

const rejects = (p: Promise<unknown>, msg: RegExp) => assert.rejects(p, (e: Error) => e instanceof BusinessError && msg.test(e.message));
const T = today();
const newSub = (memberId = base.member.id, packageId = base.month.id, trainerId: number | null = null) =>
  createSubscription({
    memberId, packageId, discount: 0, saleEmployeeId: base.sale.id, trainerId,
    initialPayment: 0, paymentMethod: "CASH", receivedById: null, startDate: addDays(T, -5),
  });

describe("BR-18: Bảo lưu gói", () => {
  test("Bảo lưu từ hôm nay: gói chuyển FROZEN, ngày kết thúc lùi đúng số ngày, không check-in được", async () => {
    const s = await newSub();
    await createFreeze({ subscriptionId: s.id, fromDate: T, days: 10, reason: "Đi công tác", createdById: null });
    const after = await db.subscription.findUniqueOrThrow({ where: { id: s.id } });
    assert.equal(after.status, "FROZEN");
    assert.equal(toDateInput(after.endDate), toDateInput(addDays(s.endDate, 10)));
    await rejects(checkIn("HV0001"), /bảo lưu/);
  });

  test("Kết thúc bảo lưu sớm (kỳ chưa qua ngày nào): hủy kỳ, trả lại đủ số ngày, gói ACTIVE lại", async () => {
    const f = await db.subscriptionFreeze.findFirstOrThrow({ where: { status: "ACTIVE" } });
    const before = await db.subscription.findUniqueOrThrow({ where: { id: f.subscriptionId } });
    const refund = await endFreeze(f.id);
    assert.equal(refund, 10);
    const after = await db.subscription.findUniqueOrThrow({ where: { id: f.subscriptionId } });
    assert.equal(after.status, "ACTIVE");
    assert.equal(toDateInput(after.endDate), toDateInput(addDays(before.endDate, -10)));
    assert.equal((await db.subscriptionFreeze.findUniqueOrThrow({ where: { id: f.id } })).status, "CANCELLED");
  });

  test("Ràng buộc tham số: dưới số ngày tối thiểu, vượt tổng số ngày, vượt số lần", async () => {
    const s = await newSub(base.member2.id);
    await rejects(createFreeze({ subscriptionId: s.id, fromDate: addDays(T, 1), days: 6, reason: "Bị ốm", createdById: null }), /tối thiểu 7/);
    await createFreeze({ subscriptionId: s.id, fromDate: addDays(T, 1), days: 20, reason: "Bị ốm", createdById: null });
    await rejects(createFreeze({ subscriptionId: s.id, fromDate: addDays(T, 25), days: 11, reason: "Về quê", createdById: null }), /tối đa 30/);
    await createFreeze({ subscriptionId: s.id, fromDate: addDays(T, 25), days: 7, reason: "Về quê", createdById: null });
    await rejects(createFreeze({ subscriptionId: s.id, fromDate: addDays(T, 40), days: 7, reason: "Lần ba", createdById: null }), /tối đa 2 lần/);
  });

  test("Không bảo lưu ngày quá khứ, không chồng kỳ, không xếp PT vào kỳ bảo lưu", async () => {
    const s = await newSub(base.member.id, base.pt12.id, base.trainer.id);
    await rejects(createFreeze({ subscriptionId: s.id, fromDate: addDays(T, -1), days: 7, reason: "Bị ốm", createdById: null }), /quá khứ/);
    await createFreeze({ subscriptionId: s.id, fromDate: addDays(T, 2), days: 7, reason: "Bị ốm", createdById: null });
    await rejects(createFreeze({ subscriptionId: s.id, fromDate: addDays(T, 5), days: 7, reason: "Trùng", createdById: null }), /Trùng/);
    const inside = new Date(addDays(T, 3).getTime() + 10 * 3_600_000);
    await rejects(createPtSession({ subscriptionId: s.id, startAt: inside, durationMin: 60 }), /bảo lưu/);
  });
});

describe("BR-20: Phiếu thu, số tiền bằng chữ", () => {
  test("Đọc số tiền theo cách đọc tiếng Việt", () => {
    assert.equal(moneyInWords(0), "Không đồng");
    assert.equal(moneyInWords(105), "Một trăm lẻ năm đồng");
    assert.equal(moneyInWords(1_250_000), "Một triệu hai trăm năm mươi nghìn đồng");
    assert.equal(moneyInWords(21_000), "Hai mươi mốt nghìn đồng");
    assert.equal(moneyInWords(1_000_000_000), "Một tỷ đồng");
  });
});

describe("BR-19: Nhật ký thao tác", () => {
  test("Ghi đủ người, hành động, đối tượng; lỗi ghi nhật ký không làm hỏng thao tác chính", async () => {
    await audit({ userId: null, username: "letan", role: "RECEPTIONIST" }, "CREATE", "Payment", "PT000001", "Lập phiếu thu 600.000 đ");
    const row = await db.auditLog.findFirstOrThrow({ where: { entityId: "PT000001" } });
    assert.equal(row.username, "letan");
    assert.equal(row.action, "CREATE");
    // Dữ liệu không hợp lệ (detail quá lớn vẫn được); actor null vẫn ghi được
    await assert.doesNotReject(audit(null, "LOGIN_FAIL", "User", null, "Sai mật khẩu"));
  });
});

describe("BR-22: Chatbot tư vấn khách hàng", () => {
  test("Khách hỏi bảng giá: trả danh sách gói", async () => {
    assert.match(await answerOffline("có những gói tập nào, giá bao nhiêu?"), /1 tháng/);
  });

  test("Hội viên tra cứu gói: phải khớp cả mã HV và số điện thoại", async () => {
    await newSub();
    assert.match(await answerOffline("HV0001 0900000001"), /Thông tin gói của hội viên HV0001[\s\S]*1 tháng/);
    // Sai số điện thoại hoặc chỉ có một trong hai: không lộ thông tin
    assert.match(await answerOffline("HV0001 0900000002"), /không khớp/);
    assert.doesNotMatch(await answerOffline("tra cứu HV0001"), /hết hạn/);
    assert.match(await answerOffline("tra cứu HV0001"), /mã hội viên và số điện thoại/);
  });

  test("Không còn tra cứu hội viên theo tên hay dữ liệu nội bộ (doanh thu, công nợ người khác)", async () => {
    assert.doesNotMatch(await answerOffline("tra cứu Hội viên A"), /HV0001/);
    assert.match(await answerOffline("doanh thu tháng này"), /chưa hiểu/);
  });

  test("Chế độ Gemini: câu có mã HV/số điện thoại xử lý cục bộ, không gọi API; lịch sử gửi đi đã lọc dữ liệu cá nhân", async () => {
    const { ask } = await import("../../src/lib/assistant/index");
    const bodies: string[] = [];
    const realFetch = globalThis.fetch;
    process.env.GEMINI_API_KEY = "test-key";
    globalThis.fetch = (async (_url: string, init: { body: string }) => {
      bodies.push(init.body);
      return new Response(JSON.stringify({ candidates: [{ content: { role: "model", parts: [{ text: "Phòng tập mở cửa hằng ngày." }] } }] }));
    }) as typeof fetch;
    try {
      const local = await ask([], "HV0001 0900000001");
      assert.equal(local.mode, "local");
      assert.equal(bodies.length, 0);
      const ai = await ask(
        [
          { role: "user", text: "HV0001 0900000001" },
          { role: "assistant", text: local.text },
          { role: "user", text: "Bảng giá" },
        ],
        "Mấy giờ mở cửa?",
      );
      assert.equal(ai.mode, "ai");
      assert.equal(bodies.length, 1);
      assert.doesNotMatch(bodies[0], /HV0001|0900000001|Hội viên A|Thông tin gói/);
      assert.match(bodies[0], /Bảng giá/);
    } finally {
      globalThis.fetch = realFetch;
      delete process.env.GEMINI_API_KEY;
    }
  });

  test("Câu hỏi ngoài phạm vi: gợi ý câu hỏi mẫu", async () => {
    assert.match(await answerOffline("thời tiết hôm nay"), /chưa hiểu/);
  });
});
