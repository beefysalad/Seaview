import { describe, expect, it } from "vitest";
import { chunkPages, validatePdf, IngestionError } from "@/lib/knowledge/pdf";
import { MAX_CHUNKS, MAX_PDF_BYTES } from "@/lib/knowledge/contracts";

const pdfBytes = (size = 20) => new Uint8Array(Buffer.from("%PDF-1.7\n".padEnd(size, " ")));

describe("validatePdf", () => {
  it("accepts a small PDF", () => expect(() => validatePdf(pdfBytes(), "guide.pdf")).not.toThrow());
  it("rejects empty and oversized files", () => {
    expect(() => validatePdf(new Uint8Array(), "a.pdf")).toThrow(IngestionError);
    expect(() => validatePdf(pdfBytes(MAX_PDF_BYTES + 1), "a.pdf")).toThrow(/10 MB/);
  });
  it("rejects a renamed non-PDF and a wrong extension", () => {
    expect(() => validatePdf(new Uint8Array(Buffer.from("MZ not a pdf")), "a.pdf")).toThrow(/not a PDF/);
    expect(() => validatePdf(pdfBytes(), "a.txt")).toThrow(/not a PDF/);
  });
});

describe("chunkPages", () => {
  it("keeps the page number and collapses whitespace", () => {
    const chunks = chunkPages([{ num: 3, text: "Check-in   is\n at 3 pm." }]);
    expect(chunks).toEqual([{ position: 0, pageNumber: 3, content: "Check-in is at 3 pm." }]);
  });
  it("splits long pages into overlapping chunks no longer than 1,200 characters", () => {
    const chunks = chunkPages([{ num: 1, text: "a".repeat(2500) }]);
    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.every((c) => c.content.length <= 1200)).toBe(true);
    expect(chunks.map((c) => c.position)).toEqual(chunks.map((_, i) => i));
  });
  it("skips blank pages and fails when nothing is readable (scanned PDF)", () => {
    expect(() => chunkPages([{ num: 1, text: "  \n " }])).toThrow(/No readable text/);
  });
  it("refuses documents above the chunk limit", () => {
    const pages = Array.from({ length: MAX_CHUNKS + 5 }, (_, i) => ({ num: i + 1, text: "text" }));
    expect(() => chunkPages(pages)).toThrow(/too much text/);
  });
  it("does not split surrogate pairs", () => {
    const chunks = chunkPages([{ num: 1, text: "🏨".repeat(1500) }]);
    expect(chunks.every((c) => !/[\ud800-\udbff]$/.test(c.content))).toBe(true);
  });
});
