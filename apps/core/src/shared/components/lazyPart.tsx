import { Component, Suspense, lazy, useState, type ComponentType, type ErrorInfo, type ReactNode } from "react";
import { notify } from "../store/notificationStore";

type BoundaryProps = { name: string; props: object; onFailure: () => void; children: ReactNode };

function changed(a: object, b: object): boolean {
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
  for (const key of keys) if (!Object.is(left[key], right[key])) return true;
  return false;
}

class PartBoundary extends Component<BoundaryProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onFailure();
    notify({
      title: `${this.props.name} could not load`,
      body: "Its code did not arrive. Try again, or reload the page if the OS was just updated.",
      level: "error",
    });
    // eslint-disable-next-line no-console -- no client logger yet (2026-11-25)
    console.error(`[${this.props.name}] did not load`, error, info.componentStack);
  }

  override componentDidUpdate(prev: BoundaryProps): void {
    if (this.state.failed && changed(prev.props, this.props.props)) this.setState({ failed: false });
  }

  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * A part of the shell kept out of the first page load: its code is a chunk of
 * its own, fetched through `preload` when the desktop is idle after its start
 * or the pointer reaches the button that opens it, and at the latest the first
 * time the part renders. It draws nothing while the chunk is on its way, and
 * nothing, with a notice, if it does not come.
 *
 * Once the chunk is there the part is drawn at once, without `lazy`. That one
 * draws nothing first even then, and React holds back what follows an empty
 * `Suspense` for up to 300 ms, in which a search field takes no letters.
 *
 * Unlike `React.lazy` on its own, which keeps a failure for the life of the
 * page, a part whose chunk failed asks for it again the next time it shows,
 * since the network may be back.
 */
export function lazyPart<P extends object>(
  name: string,
  load: () => Promise<ComponentType<P>>,
): ComponentType<P> & { preload: () => void } {
  let arrived: ComponentType<P> | null = null;
  const fetchPart = () =>
    load().then((part) => {
      arrived = part;
      return part;
    });
  const make = () => lazy(() => fetchPart().then((part) => ({ default: part })));
  let current = make();
  const reset = () => {
    current = make();
  };

  function LazyPart(props: P) {
    // Kept while it is mounted: going from `lazy` to the part itself would start the part over.
    const [atOnce] = useState(() => arrived);
    const Part = atOnce ?? current;
    return (
      <PartBoundary name={name} props={props} onFailure={reset}>
        <Suspense fallback={null}>
          <Part {...props} />
        </Suspense>
      </PartBoundary>
    );
  }
  LazyPart.displayName = `LazyPart(${name})`;
  return Object.assign(LazyPart, { preload: () => void fetchPart().catch(() => undefined) });
}
