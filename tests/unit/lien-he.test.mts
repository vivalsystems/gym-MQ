/** BR-39: hội viên nhắn phòng gym, lễ tân trả lời. */
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { seedBasics, setupDb } from "./helpers.mjs";

const db = await setupDb("lien-he");
const { createContact, markRepliesSeen, MAX_WAITING, memberContacts, memberReply, skipReply, staffContacts, staffReply, unreadReplyCount, waitedText, waitingContactCount } = await import("../../src/lib/services/contact");
const { todayTasks } = await import("../../src/lib/services/today");

let b: Awaited<ReturnType<typeof seedBasics>>;
before(async () => { b = await seedBasics(db); });
const send = (m: { id: number; fullName: string }, body = "Em muốn bảo lưu gói") => createContact({ memberId: m.id, actorName: m.fullName, kind: "FREEZE", body });
const get = (id: number) => db.contactThread.findUniqueOrThrow({ where: { id }, include: { messages: { orderBy: { id: "asc" } } } });
const last = async (id: number) => (await get(id)).messages.at(-1)!.id;

test("BR-39: gửi, trả lời, đọc; Việc hôm nay của Lễ tân và Quản lý đếm đúng, vai khác không thấy", async () => {
  const t = await send(b.member);
  const task = async (role: "RECEPTIONIST" | "ADMIN" | "ACCOUNTANT") => (await todayTasks({ role, employeeId: null })).find((x) => x.key === "tin-hoi-vien");
  for (const role of ["RECEPTIONIST", "ADMIN"] as const) {
    assert.equal((await task(role))?.count, 1);
    assert.match((await task(role))!.items[0].sub, /Xin bảo lưu gói · chờ 0 phút/);
  }
  assert.equal(await task("ACCOUNTANT"), undefined);
  assert.equal(await unreadReplyCount(b.member.id), 0);

  await staffReply(t.id, "Lễ tân", "Mời anh ghé quầy", await last(t.id));
  assert.equal((await task("RECEPTIONIST"))?.count, 0);
  assert.equal(await unreadReplyCount(b.member.id), 1);
  assert.equal(await unreadReplyCount(b.member2.id), 0);
  const { updatedAt } = await get(t.id);
  await markRepliesSeen(b.member.id);
  assert.equal(await unreadReplyCount(b.member.id), 0);
  assert.equal((await get(t.id)).updatedAt.getTime(), updatedAt.getTime());
});

test("BR-39: nhắn thêm khi đang chờ giữ mốc chờ cũ; nhắn sau khi được trả lời thì chờ lại", async () => {
  const t = await send(b.member);
  const old = new Date(Date.now() - 3 * 3_600_000);
  await db.contactThread.update({ where: { id: t.id }, data: { waitingSince: old } });
  await memberReply(t.id, b.member, "Từ thứ hai ạ");
  assert.equal((await get(t.id)).waitingSince?.getTime(), old.getTime());
  assert.equal((await staffContacts()).waiting[0].id, t.id);
  await staffReply(t.id, "Lễ tân", "Vâng", await last(t.id));
  await memberReply(t.id, b.member, "Cảm ơn");
  assert.ok((await get(t.id)).waitingSince);
  await skipReply(t.id, await last(t.id));
  assert.equal(await waitingContactCount(), 0);
});

test("BR-39: tin chưa trả lời lần nào không bỏ qua được; đang xem tin cũ thì không gửi được", async () => {
  const t = await send(b.member);
  const seen = await last(t.id);
  await assert.rejects(skipReply(t.id, seen), /cần trả lời/);
  await memberReply(t.id, b.member, "Em bổ sung");
  await assert.rejects(staffReply(t.id, "Lễ tân", "Trả lời", seen), /Vừa có tin mới/);
  await staffReply(t.id, "Lễ tân", "Trả lời", await last(t.id));
  await assert.rejects(staffReply(t.id, "Lễ tân 2", "Trả lời lần nữa", seen), /Vừa có tin mới/);
});

test("BR-39, BR-25: không nhắn vào tin của người khác; chặn tin trống, quá dài, quá nhiều tin chờ", async () => {
  const t = await send(b.member);
  await assert.rejects(memberReply(t.id, b.member2, "Xem trộm"), /Không tìm thấy/);
  assert.equal((await memberContacts(b.member2.id)).length, 0);
  await assert.rejects(send(b.member2, "   "), /Nhập nội dung/);
  await assert.rejects(send(b.member2, "a".repeat(1001)), /tối đa 1000/);
  for (let i = 0; i < MAX_WAITING; i++) await send(b.member2);
  await assert.rejects(send(b.member2), /tin chờ trả lời/);
});

test("BR-39: thời gian đã chờ", () => {
  const now = new Date();
  const ago = (min: number) => waitedText(new Date(now.getTime() - min * 60_000), now);
  assert.deepEqual([ago(5), ago(60), ago(1439), ago(2880)], ["5 phút", "1 giờ", "23 giờ", "2 ngày"]);
});
