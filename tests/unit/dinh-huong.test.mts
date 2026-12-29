import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { crumbsOf } from "../../src/lib/menu";

const APP = join(fileURLToPath(import.meta.url), "..", "..", "..", "src", "app");
const pages = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, encoding: "utf8" }).filter((f) => /(^|[\\/])page\.tsx$/.test(f)).map((f) => join(dir, f));
const labels = (path: string) => crumbsOf(path).map((c) => c.label);

test("Vị trí: mục trong menu, trang con và nơi quay lại", () => {
  assert.deepEqual(labels("/members"), ["Hội viên"]);
  assert.deepEqual(labels("/members/new"), ["Hội viên", "Thêm hội viên"]);
  assert.deepEqual(crumbsOf("/members/92/edit"), [
    { href: "/members", label: "Hội viên" },
    { href: "/members/92", label: "Hồ sơ hội viên" },
    { href: "/members/92/edit", label: "Sửa hồ sơ" },
  ]);
  assert.deepEqual(labels("/reports/giu-chan"), ["Báo cáo", "Giữ chân hội viên"]);
  assert.deepEqual(labels("/khong-co"), []);
});

test("Mọi trang khu nhân viên đều có tên trên thanh vị trí", () => {
  const dir = join(APP, "(app)");
  for (const f of pages(dir)) {
    const route = "/" + relative(dir, f).replaceAll("\\", "/").replace(/\/page\.tsx$/, "").replace(/\[[^\]]+\]/g, "1");
    assert.equal(crumbsOf(route).at(-1)?.href, route, `${route}: thêm vào MENU hoặc SUB_PAGES (src/lib/menu.ts)`);
  }
});

test("Mọi trang đều đặt tên tab trình duyệt", () => {
  for (const f of pages(APP)) {
    if (relative(APP, f) === "page.tsx") continue; // chỉ chuyển hướng
    assert.match(readFileSync(f, "utf8"), /export (const metadata|async function generateMetadata)/, `${relative(APP, f)}: thiếu metadata.title`);
  }
});
