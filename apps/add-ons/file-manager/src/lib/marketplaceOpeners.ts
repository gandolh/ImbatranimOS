const OFFICE = { name: "Office", descriptorId: "imbatranim-office" };

const SUITE_TYPES: Readonly<Record<string, { name: string; descriptorId: string }>> = {
  docx: OFFICE,
  pptx: OFFICE,
  xlsx: OFFICE,
  pdf: OFFICE,
  csv: OFFICE,
};

const REFUSED_TYPES: Readonly<Record<string, string>> = {
  ppt: "No app here opens .ppt files (PowerPoint 97-2003). Office's Slides opens .pptx.",
  xls: "No app here opens .xls files (Excel 97-2003). Office's Sheets opens .xlsx.",
};

export function marketplaceTarget(key: string): { name: string; descriptorId: string } | null {
  return Object.hasOwn(SUITE_TYPES, key) ? SUITE_TYPES[key] : null;
}

export function marketplaceIntent(descriptorId: string): { marketplace: string } {
  return { marketplace: descriptorId };
}

export function marketplaceGap(key: string): string | null {
  if (Object.hasOwn(REFUSED_TYPES, key)) return REFUSED_TYPES[key];
  const target = marketplaceTarget(key);
  return target ? `No installed app opens .${key} files. ${target.name} in Settings → Marketplace does.` : null;
}
