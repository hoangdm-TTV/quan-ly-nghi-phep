import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config.mjs";

const ROOT = path.resolve(__dirname, "../..");
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), "utf8");

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const file = `${dir}/${entry.name}`;
    return entry.isDirectory() ? sourceFiles(file) : /\.(tsx?|css)$/.test(file) ? [file] : [];
  });
}

/** Cú pháp Chrome 66 và iOS 12.5 không đọc được: `?.`, `??`, gán logic, trường của class. */
function usesNewSyntax(code: string): boolean {
  let found = false;
  const visit = (node: ts.Node) => {
    if (
      ts.isPropertyDeclaration(node) ||
      node.kind === ts.SyntaxKind.QuestionDotToken ||
      node.kind === ts.SyntaxKind.QuestionQuestionToken ||
      (node.kind >= ts.SyntaxKind.BarBarEqualsToken && node.kind <= ts.SyntaxKind.QuestionQuestionEqualsToken)
    ) found = true;
    if (!found) node.forEachChild(visit);
  };
  visit(ts.createSourceFile("a.js", code, ts.ScriptTarget.Latest, false, ts.ScriptKind.JS));
  return found;
}

/** Thư viện đi vào trình duyệt: lần theo import từ mọi file "use client", dừng ở "use server". */
function browserPackages(): Set<string> {
  const packages = new Set<string>();
  const seen = new Set<string>();
  const queue = ["instrumentation-client.ts", ...["components", "app"].flatMap(sourceFiles).filter((file) => /^"use client"/.test(read(file)))];
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    const code = read(file);
    if (/^"use server"/.test(code)) continue;
    for (const [, name] of code.matchAll(/^(?:import(?! type\b)|export)[^;]*?from "([^"]+)"|import\("([^"]+)"\)/gm)
      .map((match) => [match[0], match[1] ?? match[2]])) {
      if (!/^[@.]\//.test(name) && !name.startsWith("..")) {
        // Next và React tự lo phần của mình.
        if (!/^(next|react|react-dom)(\/|$)/.test(name)) packages.add(name);
        continue;
      }
      const base = name.startsWith("@/") ? name.slice(2) : path.posix.join(path.posix.dirname(file), name);
      const found = ["", ".ts", ".tsx", "/index.ts"].map((end) => base + end)
        .find((item) => fs.existsSync(path.join(ROOT, item)) && fs.statSync(path.join(ROOT, item)).isFile());
      if (found) queue.push(found);
    }
  }
  return packages;
}

describe("điện thoại đời cũ (iOS 12.5, Chrome 66)", () => {
  it("thư viện dùng ở trình duyệt mà còn cú pháp mới thì phải nằm trong transpilePackages", () => {
    const packages = browserPackages();
    expect(packages).toContain("tailwind-merge");
    // zod gọi BigInt ngay khi nạp, iOS < 14 chưa có: chỉ kiểm tra dữ liệu ở máy chủ.
    expect(packages).not.toContain("zod");

    const missing = [...packages].filter((name) => {
      const manifest = JSON.parse(read(`node_modules/${name}/package.json`));
      const entry = manifest.module ?? manifest.main ?? "index.js";
      const dir = path.dirname(path.join("node_modules", name, entry));
      const files = fs.readdirSync(path.join(ROOT, dir), { recursive: true, encoding: "utf8" })
        .filter((file) => /\.m?js$/.test(file) && !file.includes("node_modules"));
      return files.some((file) => usesNewSyntax(read(path.join(dir, file)))) && !nextConfig.transpilePackages?.includes(name);
    });
    expect(missing).toEqual([]);
  });

  it("không dùng :has(), dvh hay regex lookbehind khi không có dự phòng", () => {
    const offenders = [...sourceFiles("components"), ...sourceFiles("app")].filter((file) => {
      const code = read(file).replace(/@supports \(height: 100dvh\)[\s\S]*?\n}\n/, "").replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, "");
      return /has-\[|:has\(|\d(?:dvh|svh|lvh)|\(\?<[=!]/.test(code);
    });
    expect(offenders).toEqual([]);
  });

  it("tệp bù hàm cho máy cũ có trong image Docker", () => {
    expect(read(".dockerignore")).toMatch(/^!instrumentation-client\.ts\r?$/m);
  });
});
