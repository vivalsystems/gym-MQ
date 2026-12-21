// Ma trận truy vết quy tắc nghiệp vụ BR-xx: tài liệu (GYM-TK-05, ADR) -> mã nguồn -> kiểm thử.
//   node scripts/truy-vet-br.mjs            in bảng Markdown
//   node scripts/truy-vet-br.mjs --check    báo lỗi (mã 1) nếu mã nguồn/test nhắc BR không có trong tài liệu
// Mục đích: thay checklist thủ công khi bảo vệ ("BR-10 được kiểm ở đâu?") bằng một lệnh chạy lại được.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(fileURLToPath(import.meta.url), "..", "..");
const RE = /\bBR-(\d{2})([a-z]?)\b/g;

function walk(dir, exts, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "generated" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, exts, out);
    else if (exts.some((e) => p.endsWith(e))) out.push(p);
  }
  return out;
}

function collect(files) {
  const map = new Map();
  for (const f of files) {
    for (const m of readFileSync(f, "utf8").matchAll(RE)) {
      const id = `BR-${m[1]}${m[2]}`;
      if (!map.has(id)) map.set(id, new Set());
      map.get(id).add(relative(root, f).replaceAll("\\", "/"));
    }
  }
  return map;
}

const docs = collect([join(root, "docs/design/05-quy-tac-nghiep-vu.md"), ...walk(join(root, "docs/adr"), [".md"])]);
const code = collect(walk(join(root, "src"), [".ts", ".tsx"]));
const tests = collect(walk(join(root, "tests"), [".mts", ".mjs", ".ts"]));

const ids = [...new Set([...docs.keys(), ...code.keys(), ...tests.keys()])].sort();
// Tên file trùng nhau (page.tsx) thì kèm thư mục cha để phân biệt
const short = (f) => { const a = f.split("/"); return a.at(-1) === "page.tsx" || a.at(-1) === "actions.ts" ? a.slice(-2).join("/") : a.at(-1); };
const cell = (m, id) => (m.has(id) ? [...new Set([...m.get(id)].map(short))].join(", ") : "—");
console.log("| BR | Tài liệu | Mã nguồn | Kiểm thử |\n|---|---|---|---|");
for (const id of ids) console.log(`| ${id} | ${cell(docs, id)} | ${cell(code, id)} | ${cell(tests, id)} |`);

const noTest = ids.filter((id) => docs.has(id) && !tests.has(id));
const orphan = ids.filter((id) => !docs.has(id));
console.log(`\n${ids.length} quy tắc; chưa có test nhắc tới: ${noTest.join(", ") || "không"}; không có trong tài liệu: ${orphan.join(", ") || "không"}`);
if (process.argv.includes("--check") && orphan.length) {
  console.error("Mã nguồn/test nhắc tới quy tắc chưa có trong GYM-TK-05 hoặc docs/adr: " + orphan.join(", "));
  process.exit(1);
}
