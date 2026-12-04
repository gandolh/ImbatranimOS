import { describe, expect, it } from "vitest";
import { marketplaceGap, marketplaceIntent, marketplaceTarget } from "./marketplaceOpeners";

describe("marketplaceGap", () => {
  it("names Office for a .docx", () => {
    expect(marketplaceGap("docx")).toBe("No installed app opens .docx files. Office in Settings → Marketplace does.");
  });

  it("names Office for a .pptx, and not for a .ppt it refuses", () => {
    expect(marketplaceGap("pptx")).toBe("No installed app opens .pptx files. Office in Settings → Marketplace does.");
    expect(marketplaceGap("ppt")).toBe(
      "No app here opens .ppt files (PowerPoint 97-2003). Office's Slides opens .pptx.",
    );
  });

  it("names Office for a .xlsx and a .csv, and not for a .xls it refuses", () => {
    expect(marketplaceGap("xlsx")).toBe("No installed app opens .xlsx files. Office in Settings → Marketplace does.");
    expect(marketplaceGap("csv")).toBe("No installed app opens .csv files. Office in Settings → Marketplace does.");
    expect(marketplaceGap("xls")).toBe("No app here opens .xls files (Excel 97-2003). Office's Sheets opens .xlsx.");
  });

  it("names Office for a .pdf", () => {
    expect(marketplaceGap("pdf")).toBe("No installed app opens .pdf files. Office in Settings → Marketplace does.");
  });

  it("says nothing for a type no Marketplace app is known to open", () => {
    expect(marketplaceGap("bin")).toBeNull();
    expect(marketplaceGap("constructor")).toBeNull();
  });
});

describe("the chooser link to the Marketplace", () => {
  it("targets the Office descriptor for an office type, and nothing for a refused one", () => {
    expect(marketplaceTarget("docx")).toEqual({ name: "Office", descriptorId: "imbatranim-office" });
    expect(marketplaceTarget("ppt")).toBeNull();
    expect(marketplaceTarget("toString")).toBeNull();
  });

  it("asks Settings for that descriptor with a marketplace intent", () => {
    expect(marketplaceIntent("imbatranim-office")).toEqual({ marketplace: "imbatranim-office" });
  });
});
