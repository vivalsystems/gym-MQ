// Kiểm quy tắc tin X-Forwarded-For. Chạy: node --test tests/trusted-proxy.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveClientIp } from "../trusted-proxy.mjs";

const nas = new Set(["192.168.1.10"]);

test("từ NAS: lấy phần tử cuối của X-Forwarded-For", () => {
  assert.deepEqual(resolveClientIp("::ffff:192.168.1.10", "1.2.3.4, 203.0.113.7", nas), { ip: "203.0.113.7", trusted: true });
});
test("từ máy khác trong LAN: bỏ qua X-Forwarded-For giả", () => {
  assert.deepEqual(resolveClientIp("192.168.1.55", "8.8.8.8", nas), { ip: "192.168.1.55", trusted: false });
});
test("từ NAS nhưng không có X-Forwarded-For: dùng IP kết nối", () => {
  assert.deepEqual(resolveClientIp("192.168.1.10", undefined, nas), { ip: "192.168.1.10", trusted: false });
});
test("danh sách tin cậy rỗng: chỉ tin chính máy này", () => {
  assert.equal(resolveClientIp("192.168.1.10", "8.8.8.8", new Set()).trusted, false);
  assert.equal(resolveClientIp("127.0.0.1", "8.8.8.8", new Set()).ip, "8.8.8.8");
});
