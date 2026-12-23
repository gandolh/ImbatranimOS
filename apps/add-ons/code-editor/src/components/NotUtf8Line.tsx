export function NotUtf8Line() {
  return (
    <div className="border-outline-variant bg-surface-container-low shrink-0 border-b px-3 py-1">
      <span className="font-ui text-on-surface text-label">
        This file isn't UTF-8 text. You can read it here, but saving would damage it.
      </span>
    </div>
  );
}
