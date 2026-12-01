export type Cell = { chars: string; width: number };

export type CellPos = { row: number; col: number };

export type CommandLine = {
  rows: readonly (readonly Cell[])[];
  startCol: number;
  cursor: CellPos;
};

function charsBefore(line: CommandLine, pos: CellPos): number {
  const at = line.rows[pos.row]?.[pos.col];
  const col = at?.width === 0 && pos.col > 0 ? pos.col - 1 : pos.col;
  let count = 0;
  for (let r = 0; r < line.rows.length; r++) {
    const row = line.rows[r] ?? [];
    for (let c = r === 0 ? line.startCol : 0; c < row.length; c++) {
      if (r > pos.row || (r === pos.row && c >= col)) return count;
      const cell = row[c];
      if (cell && cell.width > 0 && cell.chars !== "") count += 1;
    }
  }
  return count;
}

export function arrowsTo(line: CommandLine, click: CellPos): number | null {
  if (click.row < 0 || click.row >= line.rows.length) return null;
  if (click.row === 0 && click.col < line.startCol) return null;
  return charsBefore(line, click) - charsBefore(line, line.cursor);
}

export function arrowKeys(n: number, applicationCursor: boolean): string {
  const key = (applicationCursor ? "\x1bO" : "\x1b[") + (n < 0 ? "D" : "C");
  return key.repeat(Math.abs(n));
}
