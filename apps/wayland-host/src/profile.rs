//! Where the host's CPU goes, for `scripts/bench`. Compiled only with the `profile` feature.
//!
//! Times are the thread's CPU time, not the clock on the wall: on a capped machine a stage is often interrupted, and the
//! wait would count as work. Spans never nest, so the stages add up to no more than the process used.

use std::io::Write;
use std::os::unix::net::UnixListener;
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};

use rustix::time::{clock_gettime, ClockId};
use serde_json::{json, Map, Value};

const SOCKET: &str = "imbatranim-profile.sock";

#[derive(Debug, Clone, Copy)]
pub enum Stage {
    Copy,
    Compose,
    Scroll,
    Choose,
    Convert,
    Vp8Start,
    Vp8,
    Jpeg,
    Lossless,
    Write,
}

const NAMES: [&str; 10] =
    ["copy", "compose", "scroll", "choose", "convert", "vp8_start", "vp8", "jpeg", "lossless", "write"];

static NS: [AtomicU64; NAMES.len()] = [const { AtomicU64::new(0) }; NAMES.len()];
static CALLS: [AtomicU64; NAMES.len()] = [const { AtomicU64::new(0) }; NAMES.len()];

fn cpu_ns(clock: ClockId) -> u64 {
    let t = clock_gettime(clock);
    t.tv_sec as u64 * 1_000_000_000 + t.tv_nsec as u64
}

pub struct Span {
    stage: Stage,
    from: u64,
}

pub fn span(stage: Stage) -> Span {
    Span { stage, from: cpu_ns(ClockId::ThreadCPUTime) }
}

impl Drop for Span {
    fn drop(&mut self) {
        let i = self.stage as usize;
        NS[i].fetch_add(cpu_ns(ClockId::ThreadCPUTime).saturating_sub(self.from), Ordering::Relaxed);
        CALLS[i].fetch_add(1, Ordering::Relaxed);
    }
}

#[derive(Debug, Clone, Copy, Default)]
pub struct Totals {
    stages: [(u64, u64); NAMES.len()],
    cpu_ns: u64,
}

impl Totals {
    pub fn now() -> Totals {
        Totals {
            stages: std::array::from_fn(|i| (NS[i].load(Ordering::Relaxed), CALLS[i].load(Ordering::Relaxed))),
            cpu_ns: cpu_ns(ClockId::ProcessCPUTime),
        }
    }

    fn since(&self, start: &Totals) -> Totals {
        Totals {
            stages: std::array::from_fn(|i| {
                (self.stages[i].0 - start.stages[i].0, self.stages[i].1 - start.stages[i].1)
            }),
            cpu_ns: self.cpu_ns - start.cpu_ns,
        }
    }

    fn json(&self) -> Value {
        let stages: Map<String, Value> = NAMES
            .iter()
            .zip(self.stages)
            .map(|(name, (ns, calls))| (name.to_string(), json!({ "ns": ns, "calls": calls })))
            .collect();
        json!({ "cpu_ns": self.cpu_ns, "stages": stages })
    }
}

/// What the whole host did while the session was open: with a second session open, its work is in both lines.
pub fn session_line(id: &str, opened: &Totals) -> String {
    let mut line = Totals::now().since(opened).json();
    line["session"] = json!(id[..8]);
    line.to_string()
}

/// Answers each connection with the totals since the host started, so a benchmark can take the difference between two
/// moments and leave out the app's start.
pub fn listen(runtime_dir: &Path) -> std::io::Result<()> {
    let path = runtime_dir.join(SOCKET);
    let _ = std::fs::remove_file(&path);
    let listener = UnixListener::bind(path)?;
    std::thread::spawn(move || {
        for mut stream in listener.incoming().flatten() {
            let _ = writeln!(stream, "{}", Totals::now().json());
        }
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    #[test]
    fn a_stage_counts_the_cpu_it_used_and_not_the_time_it_waited() {
        let start = Totals::now();
        {
            let _span = span(Stage::Jpeg);
            std::thread::sleep(Duration::from_millis(80));
            let until = cpu_ns(ClockId::ThreadCPUTime) + 5_000_000;
            while cpu_ns(ClockId::ThreadCPUTime) < until {}
        }
        let (ns, calls) = Totals::now().since(&start).stages[Stage::Jpeg as usize];
        assert!((5_000_000..40_000_000).contains(&ns), "{ns} ns");
        assert!(calls >= 1);
    }
}
