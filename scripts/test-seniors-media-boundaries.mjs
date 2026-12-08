import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

function load(file, dependencies = {}) {
  const { outputText } = ts.transpileModule(readFileSync(new URL("../" + file, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const result = { exports: {} };
  new Function("require", "module", "exports", outputText)(
    (key) => { assert.ok(Object.hasOwn(dependencies, key), key); return dependencies[key]; },
    result, result.exports,
  );
  return result.exports;
}
const rules = load("src/shared/lib/html-sanitize.ts");
const video = load("src/application/practice/lib/videoLecture.ts", { "@/shared/lib/html-sanitize": rules });
const question = load("src/application/practice/lib/normalizeQuestionMediaHtml.ts", {
  "@/shared/lib/html-sanitize": rules,
  "@/application/practice/lib/videoLecture": video,
  "@/application/practice/lib/questionVideoEmbed": { expandVideosForDisplay: (html) => html },
  "@/application/practice/lib/examApi": { resolveMediaUrl: (url) => url },
});
const watch = "https://www.youtube.com/watch?v=abcdefghijk";
const embed = "https://www.youtube.com/embed/abcdefghijk";
assert.equal(video.toEmbedVideoUrl(watch), embed);
assert.equal(video.toEmbedVideoUrl("https://vimeo.com/1234567"), "https://player.vimeo.com/video/1234567");
assert.equal(video.toEmbedVideoUrl("https://example.test/ordinary-page"), null);
assert.equal(rules.sanitizeIframeSrcUrl(watch), "");
assert.equal(rules.sanitizeIframeSrcUrl("/api/health"), "");
assert.equal(rules.sanitizeInlineDocumentUrl("/api/public/seniors-media/fixture"), "/api/public/seniors-media/fixture");
assert.equal(rules.sanitizeInlineDocumentUrl("/api/public/seniors-media/fixture.pdf"), "/api/public/seniors-media/fixture.pdf");
assert.equal(rules.sanitizeInlineDocumentUrl("/api/tenants/fixture/seniors/media/file.pdf"), "/api/tenants/fixture/seniors/media/file.pdf");
assert.equal(rules.sanitizeInlineDocumentUrl("/api/public/seniors-media/fixture.png"), "");
assert.equal(rules.sanitizeImageSrcUrl("data:image/png;base64,AAAA"), "data:image/png;base64,AAAA");
assert.equal(rules.sanitizeImageSrcUrl("data:image/svg+xml;base64,AAAA"), "");
assert.match(rules.sanitizeRichHtml(question.normalizeQuestionMediaHtml('<iframe src="' + watch + '"></iframe>')), /youtube\.com\/embed\/abcdefghijk/);

const types = load("src/shared/lib/academy-image-limits.ts");
const ctx = { params: Promise.resolve({ slug: "fake-school", id: "asset" }) };
let stored = 0;
const upload = load("src/app/api/tenants/[slug]/seniors/media/upload/route.ts", {
  "next/server": { NextResponse: Response },
  "@/infrastructure/seniors/seniors-api-auth": {
    isApiError: (value) => value instanceof Response,
    requireTeacherApi: async () => Response.json({}, { status: 401 }),
    requireSchoolAdminApi: async () => Response.json({}, { status: 401 }),
    requireStudentApi: async () => ({ tenantId: "fake-school", session: { role: "student", userId: "fake-student" } }),
  },
  "@/infrastructure/seniors/rate-limit": { enforceDistributedRateLimit: async () => null },
  "@/infrastructure/storage/r2-config": { isR2Configured: () => false },
  "@/infrastructure/storage/firebase-storage": { isFirebaseStorageConfigured: () => false },
  "@/infrastructure/storage/seniors-upload": {
    storeSeniorsUpload: async (file) => {
      assert.equal(file.privateOwnerId, "fake-student");
      stored += 1;
      return { storage: "db" };
    },
  },
  "@/shared/lib/academy-image-limits": types,
});
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ioAAAAASUVORK5CYII=", "base64");
function multipart(bytes, mime = "image/png", filename = "fake.png") {
  const form = new FormData();
  form.set("file", new File([bytes], filename, { type: mime }));
  return new Request("https://example.test/upload", { method: "POST", body: form });
}
assert.equal((await upload.POST(multipart(png), ctx)).status, 200);
assert.equal((await upload.POST(multipart(new Uint8Array(4 * 1024 * 1024 + 1), "application/pdf", "large.pdf"), ctx)).status, 413);
const stream = new ReadableStream({
  start(controller) {
    controller.enqueue(new Uint8Array(4 * 1024 * 1024 + 256 * 1024));
    controller.close();
  },
});
const oversizedBody = new Request("https://example.test/upload", {
  method: "POST",
  body: stream,
  duplex: "half",
  headers: { "Content-Type": "multipart/form-data; boundary=fixture" },
});
assert.equal((await upload.POST(oversizedBody, ctx)).status, 413);
assert.equal(stored, 1);

let asset = { privateOwnerId: null, mimeType: "image/png", bytes: png, fileName: "fake.png" };
const serve = load("src/app/api/public/seniors-media/[id]/route.ts", {
  "next/server": { NextResponse: Response },
  "@/shared/lib/academy-image-limits": types,
  "@/infrastructure/storage/seniors-db-storage": { getSeniorsMediaFromDb: async () => asset },
});
const inline = await serve.GET(new Request("https://example.test/file"), ctx);
assert.equal(inline.status, 200);
assert.equal(inline.headers.get("content-type"), "image/png");
asset = { ...asset, mimeType: "image/svg+xml" };
assert.equal((await serve.GET(new Request("https://example.test/file"), ctx)).status, 415);
asset = { ...asset, mimeType: "image/png", privateOwnerId: "fake-student" };
assert.equal((await serve.GET(new Request("https://example.test/file"), ctx)).status, 404);
console.log("Media allowlists, public raster response, and bounded multipart limits passed.");
