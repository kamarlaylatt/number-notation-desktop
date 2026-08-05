import { describe, expect, it } from "vitest";
import {
  HISTORY_LIMIT,
  applyRedo,
  applyUndo,
  pushSnapshot,
  recordEdit,
  type SongSnapshot,
} from "@/lib/history";
import { emptyStructure } from "@/lib/music";

/** A snapshot distinguishable by title alone — the structure is irrelevant to
 *  the stack mechanics, which never look inside it. */
function snap(title: string): SongSnapshot {
  return { title, tempo: 120, style: "", structure: emptyStructure() };
}

const titles = (stack: readonly SongSnapshot[]) => stack.map((s) => s.title);

describe("pushSnapshot", () => {
  it("appends without mutating the input", () => {
    const past = [snap("a")];
    const next = pushSnapshot(past, snap("b"));
    expect(titles(next)).toEqual(["a", "b"]);
    expect(titles(past)).toEqual(["a"]);
  });

  it("evicts the oldest entries once past the limit", () => {
    let past: SongSnapshot[] = [];
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) past = pushSnapshot(past, snap(`s${i}`));

    expect(past).toHaveLength(HISTORY_LIMIT);
    // The five oldest are gone; the newest is still on top.
    expect(past[0].title).toBe("s5");
    expect(past[past.length - 1].title).toBe(`s${HISTORY_LIMIT + 4}`);
  });
});

describe("recordEdit", () => {
  it("pushes the previous state and clears the redo branch", () => {
    const result = recordEdit([snap("a")], snap("b"));
    expect(titles(result.past)).toEqual(["a", "b"]);
    expect(result.future).toEqual([]);
  });

  it("makes an edit after undoing unreachable by redo", () => {
    // a → b → c, undo back to b, then edit: "c" must not be redoable.
    const undone = applyUndo([snap("a"), snap("b")], [], snap("c"))!;
    expect(titles(undone.future)).toEqual(["c"]);

    const edited = recordEdit(undone.past, undone.snapshot);
    expect(edited.future).toEqual([]);
    expect(applyRedo(edited.past, edited.future, snap("new"))).toBeNull();
  });
});

describe("applyUndo / applyRedo", () => {
  it("no-ops on empty stacks", () => {
    expect(applyUndo([], [], snap("now"))).toBeNull();
    expect(applyRedo([], [], snap("now"))).toBeNull();
  });

  it("undo restores the newest past entry and banks the current state", () => {
    const result = applyUndo([snap("a"), snap("b")], [], snap("c"));

    expect(result).not.toBeNull();
    expect(result!.snapshot.title).toBe("b");
    expect(titles(result!.past)).toEqual(["a"]);
    expect(titles(result!.future)).toEqual(["c"]);
  });

  it("round-trips undo then redo back to the original state", () => {
    const past = [snap("a"), snap("b")];
    const current = snap("c");

    const undone = applyUndo(past, [], current)!;
    const redone = applyRedo(undone.past, undone.future, undone.snapshot)!;

    expect(redone.snapshot.title).toBe(current.title);
    expect(titles(redone.past)).toEqual(titles(past));
    expect(redone.future).toEqual([]);
  });

  it("walks the whole stack back and forward again", () => {
    const original = [snap("a"), snap("b"), snap("c")];
    let past: readonly SongSnapshot[] = original;
    let future: readonly SongSnapshot[] = [];
    let current = snap("d");

    for (let i = 0; i < 3; i++) {
      const step = applyUndo(past, future, current)!;
      ({ past, future } = step);
      current = step.snapshot;
    }
    expect(current.title).toBe("a");
    expect(applyUndo(past, future, current)).toBeNull();

    for (let i = 0; i < 3; i++) {
      const step = applyRedo(past, future, current)!;
      ({ past, future } = step);
      current = step.snapshot;
    }
    expect(current.title).toBe("d");
    expect(titles(past)).toEqual(titles(original));
    expect(applyRedo(past, future, current)).toBeNull();
  });

  it("keeps future no longer than past ever was, so it needs no limit", () => {
    // Fill past to the cap, then undo every step. `future` can only ever be
    // fed by undo, so it tops out at the same bound without its own check.
    let past: readonly SongSnapshot[] = [];
    for (let i = 0; i < HISTORY_LIMIT; i++) past = pushSnapshot(past as SongSnapshot[], snap(`s${i}`));

    let future: readonly SongSnapshot[] = [];
    let current = snap("live");
    while (past.length > 0) {
      const step = applyUndo(past, future, current)!;
      ({ past, future } = step);
      current = step.snapshot;
    }

    expect(future).toHaveLength(HISTORY_LIMIT);
  });

  it("does not mutate the stacks it is given", () => {
    const past = [snap("a")];
    const future = [snap("z")];
    applyUndo(past, future, snap("b"));
    applyRedo(past, future, snap("b"));

    expect(titles(past)).toEqual(["a"]);
    expect(titles(future)).toEqual(["z"]);
  });
});
