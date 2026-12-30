import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSearchPlan, searchKey } from "./search-plan.ts";

const candidates = [
  { id: "hiring", query: "hiring a growth marketer" },
  { id: "seo", query: "looking for an SEO agency" },
  { id: "duplicate", query: "SEO agency referrals" },
];

test("plans prioritize configured topics and can collapse overlapping searches", () => {
  const plan = parseSearchPlan(
    "2|SEO agency recommendations\n3|Recommendations SEO agency\n1|Hiring growth marketer",
    candidates
  );
  assert.deepEqual([...plan.keys()], ["seo", "duplicate", "hiring"]);
  assert.equal(searchKey(plan.get("seo")!), searchKey(plan.get("duplicate")!));
  assert.equal(searchKey(" SEO  agency "), searchKey("agency SEO"));
});

test("a model cannot introduce an unknown source or a navigation URL", () => {
  const plan = parseSearchPlan("4|New market\n1|https://example.test/\n2|SEO agency referrals\n2|Other topic", candidates);
  assert.deepEqual([...plan], [["seo", "SEO agency referrals"]]);
  const savedSearch = "https://www.linkedin.com/search/results/people/?keywords=Founder";
  assert.equal(searchKey(savedSearch), savedSearch);
});
