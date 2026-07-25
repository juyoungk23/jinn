import { describe, it, expect } from "vitest";
import { buildTools } from "../server.js";

/** The workflow authoring tools carry the largest schemas in the manifest, and
 *  the manifest is re-sent on every request. Installs that never author a
 *  workflow should be able to drop them — but only on purpose: absent config
 *  must keep them, or upgrading would silently remove a capability. */
const WORKFLOW_AUTHORING = ["create_workflow", "update_workflow", "start_workflow_run", "decide_workflow_approval"];

const names = (opts?: Parameters<typeof buildTools>[0]) => buildTools(opts).map((t) => t.name);
const bytes = (opts?: Parameters<typeof buildTools>[0]) =>
  JSON.stringify(buildTools(opts).map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema }))).length;

describe("workflow tools are optional", () => {
  it("are present by default — omitted config must not remove a capability", () => {
    const present = names();
    for (const n of WORKFLOW_AUTHORING) expect(present).toContain(n);
  });

  it("are present when explicitly enabled", () => {
    const present = names({ workflowsEnabled: true });
    for (const n of WORKFLOW_AUTHORING) expect(present).toContain(n);
  });

  it("are absent when explicitly disabled", () => {
    const present = names({ workflowsEnabled: false });
    for (const n of WORKFLOW_AUTHORING) expect(present).not.toContain(n);
  });

  it("removes only the workflow group — every other tool survives", () => {
    const full = names({ workflowsEnabled: true });
    const lean = new Set(names({ workflowsEnabled: false }));
    const removed = full.filter((n) => !lean.has(n));
    // Everything removed must be a workflow tool, and nothing else may vanish.
    for (const n of removed) expect(n.includes("workflow")).toBe(true);
    for (const n of full) {
      if (!n.includes("workflow")) expect(lean.has(n), `${n} must survive`).toBe(true);
    }
  });

  it("meaningfully shrinks the payload that is re-sent every request", () => {
    const full = bytes({ workflowsEnabled: true });
    const lean = bytes({ workflowsEnabled: false });
    // Measured at 5,284 of 18,844 chars (28% of the payload). Conservative
    // floor so the test documents the win without breaking on schema edits.
    expect(full - lean).toBeGreaterThan(3_000);
    expect(lean).toBeLessThan(full);
  });

  it("still honours notesEnabled independently", () => {
    const withNotes = new Set(names({ workflowsEnabled: false, notesEnabled: true }));
    const without = new Set(names({ workflowsEnabled: false, notesEnabled: false }));
    expect(withNotes.size).toBeGreaterThan(without.size);
  });
});
