import { expect, it } from "vitest";
import { readBuilderList } from "#/logic/triumph/builder-list.ts";
import FANTASY from "#test/fixtures/triumph-army-builder/fantasy-list.en.json.txt?raw";
import SAMPLE from "#test/fixtures/triumph-army-builder/list.en.json.txt?raw";

it("loads the army builder's lists in the browser", () => {
  expect(readBuilderList(SAMPLE)).toMatchObject({ ok: true, list: { name: "Kish at dawn" } });
  expect(readBuilderList(FANTASY)).toEqual({ ok: false, error: "fantasy" });
});
