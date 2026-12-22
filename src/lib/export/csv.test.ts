import { describe, expect, it } from "vitest";
import { toCsv } from "./csv";

describe("toCsv", () => {
  it("joins header + rows with CRLF and a BOM", () => {
    expect(toCsv(["a", "b"], [["1", "2"]])).toBe("﻿a,b\r\n1,2\r\n");
  });

  it("quotes cells with commas, quotes and newlines", () => {
    expect(toCsv(["x"], [["a,b"], ['say "hi"'], ["l1\nl2"]])).toBe('﻿x\r\n"a,b"\r\n"say ""hi"""\r\n"l1\nl2"\r\n');
  });

  it("renders null/undefined as empty and numbers as-is", () => {
    expect(toCsv(["a", "b", "c"], [[null, undefined, 5]])).toBe("﻿a,b,c\r\n,,5\r\n");
  });

  it("neutralises spreadsheet formula injection in text cells", () => {
    expect(toCsv(["v"], [["=SUM(A1)"], ["+1"], ["-1+2"], ["@cmd"]])).toBe("﻿v\r\n'=SUM(A1)\r\n'+1\r\n'-1+2\r\n'@cmd\r\n");
  });

  it("keeps negative money strings numeric but guards a leading tab", () => {
    expect(toCsv(["v"], [["-50.00"], ["\t=1"]])).toBe("﻿v\r\n-50.00\r\n'\t=1\r\n");
  });

  it("does not alter genuine numbers", () => {
    expect(toCsv(["v"], [[-5]])).toBe("﻿v\r\n-5\r\n");
  });
});
