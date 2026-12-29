// Thông báo lỗi dữ liệu form: luôn là tiếng Việt, nhận ra trang bản cũ thiếu ô (GYM-TK-04 mục 6.3).
import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { formObject, run, zDate, zId, zText } from "../../src/lib/action";
import { STALE_PAGE } from "../../src/lib/form-errors";

const form = (o: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(o)) fd.set(k, v);
  return formObject(fd);
};
const parse = (schema: z.ZodType, o: Record<string, string>) => run(async () => void schema.parse(form(o)));

test("Form thiếu hẳn ô (trang mở từ trước lần nâng cấp): một câu báo tải lại, không lặp, không tiếng Anh", async () => {
  const r = await parse(z.object({ phone: zText("số điện thoại"), password: z.string(), confirm: z.string() }), { phone: "" });
  assert.equal(r.error, STALE_PAGE);
  assert.equal(r.stale, true);
  assert.equal((await parse(z.object({ status: z.enum(["A", "B"]), date: zDate("ngày") }), {})).error, STALE_PAGE);
});

test("Ô để trống trên trang đúng bản: báo đúng ô cần nhập, không báo trang cũ", async () => {
  const r = await parse(z.object({ name: zText("họ tên"), date: zDate("ngày sinh"), pkg: zId("gói tập") }), { name: "", date: "", pkg: "" });
  assert.equal(r.error, "Nhập họ tên; Nhập ngày sinh; Chưa chọn gói tập");
  assert.equal(r.stale, undefined);
});

test("Schema quên ghi câu báo lỗi: vẫn ra tiếng Việt", async () => {
  const cases: [z.ZodType, string][] = [
    [z.string().max(3), "abcd"], [z.coerce.number(), "abc"], [z.coerce.number().int().positive(), "-1.5"],
    [z.enum(["A"]), "B"], [z.email(), "x"], [z.string().regex(/^\d$/), "x"], [z.uuid(), "x"], [z.coerce.date(), "x"],
  ];
  for (const [s, v] of cases) {
    const r = await parse(z.object({ x: s }), { x: v });
    assert.match(r.error ?? "", /^(Có ô nhập chưa đúng|Nội dung nhập quá dài)/);
    assert.equal(r.stale, undefined);
  }
});
