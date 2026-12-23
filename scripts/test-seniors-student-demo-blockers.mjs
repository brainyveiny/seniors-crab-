import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";

const options = { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX };
function evaluate(source, environment) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(source, { compilerOptions: options }).outputText, { exports, ...environment });
  return exports;
}
const source = readFileSync("src/infrastructure/seniors/seniors-mutations.ts", "utf8");
const ast = ts.createSourceFile("mutations.ts", source, ts.ScriptTarget.ES2022, true);
const declarations = new Set(["submitAssignment", "InvalidAssignmentSubmissionError"]);
let transactions = 0;
const { submitAssignment, InvalidAssignmentSubmissionError } = evaluate(
  ast.statements.filter((item) => declarations.has(item.name?.text)).map((item) => item.getText(ast)).join("\n"),
  {
    validateStudentAssignmentAccess: async () => {},
    isValidAttachmentUrl: (url) => url === "/fake-private-worksheet.pdf",
    getPrismaClient: () => ({
      $transaction: async (fn) => {
        transactions++;
        let stored;
        return fn({ seniorsAssignmentSubmission: {
          findUnique: async () => null,
          createMany: async ({ data }) => { stored = data; return { count: 1 }; },
          findUniqueOrThrow: async () => stored,
        } });
      },
    }),
  },
);
await assert.rejects(submitAssignment("school", "assignment", "student", "", [" "]), InvalidAssignmentSubmissionError);
await assert.rejects(submitAssignment("school", "assignment", "student", "", []), InvalidAssignmentSubmissionError);
assert.equal(transactions, 0);
const submitted = await submitAssignment("school", "assignment", "student", "", ["/fake-private-worksheet.pdf"]);
assert.equal(submitted.attachmentUrls[0], "/fake-private-worksheet.pdf");
assert.equal(submitted.answerText, "");
assert.equal(submitted.status, "submitted");

const papers = { papers: [], totalCount: 0 };
const paper = { id: "fixture-paper" };
const api = evaluate(readFileSync("src/app/api/tenants/[slug]/seniors/student/papers/route.ts", "utf8"), {
  require(id) {
    if (id === "next/server") return { NextResponse: { json: (body) => body } };
    if (id.endsWith("seniors-api-auth")) return { isApiError: () => false, requireStudentApi: async () => ({}) };
    if (id.endsWith("student-server")) return { loadStudentPreviousPapersData: async () => papers, loadStudentPreviousPaperDetailData: async () => paper };
    throw Error(id);
  },
});
async function runPapers(path, query, expected) {
  const response = await api.GET({ nextUrl: { searchParams: new URLSearchParams(query) } }, { params: Promise.resolve({ slug: "school" }) });
  if (query) assert.equal(response.paper, paper); // compatibility with existing non-hook callers
  const jsx = (type, props) => ({ type, props });
  const rendered = evaluate(readFileSync(path, "utf8"), {
    require(id) {
      if (id === "react/jsx-runtime") return { jsx, jsxs: jsx };
      if (id === "next/navigation") return { useParams: () => ({ tenant: "school", contentId: paper.id }) };
      if (id.endsWith("TenantSiteShell")) return { useSeniorsSite: () => ({ sitePath: (s) => s }) };
      if (id.endsWith("useSeniorsCachedJson")) return { SeniorsPortalLoadingGate: "gate", useSeniorsCachedJson: () => ({ data: response.data, loading: false, error: null }) };
      return new Proxy({}, { get: () => "papers-component" });
    },
  }).default();
  assert.equal(rendered.props.hasData, true);
  assert.equal(rendered.props.children.props[query ? "paper" : "data"], expected);
}
const pages = "src/app/[tenant]/(seniors)/student/papers";
await runPapers(pages + "/page.tsx", "", papers);
await runPapers(pages + "/[contentId]/page.tsx", "contentId=fixture-paper", paper);

console.log("PASS: homework preserves valid attachments and rejects empty/invalid work; Papers list and detail use actual API envelopes.");
