#![cfg(feature = "profile")]

use std::io::{BufRead, BufReader, Read, Write};
use std::os::unix::net::{UnixListener, UnixStream};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use serde_json::{json, Value};

const SID: &str = "abcdefghijklmnop";
const WAIT: Duration = Duration::from_secs(5);

fn send(control: &mut UnixStream, v: Value) {
    let body = serde_json::to_vec(&v).unwrap();
    let mut m = ((body.len() + 1) as u32).to_le_bytes().to_vec();
    m.push(1);
    m.extend(body);
    control.write_all(&m).unwrap();
}

fn wait_for(control: &mut UnixStream, ty: &str) {
    loop {
        let mut len = [0u8; 4];
        control.read_exact(&mut len).unwrap();
        let mut msg = vec![0u8; u32::from_le_bytes(len) as usize];
        control.read_exact(&mut msg).unwrap();
        if msg[0] == 1 && serde_json::from_slice::<Value>(&msg[1..]).unwrap()["type"] == ty {
            return;
        }
    }
}

fn staged_ns(totals: &Value) -> u64 {
    totals["stages"].as_object().unwrap().values().map(|s| s["ns"].as_u64().unwrap()).sum()
}

#[test]
fn the_totals_come_over_the_socket_and_as_one_line_when_the_session_closes() {
    let dir = std::env::temp_dir().join(format!("imb-profile-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let control_path = dir.join("control.sock");
    let listener = UnixListener::bind(&control_path).unwrap();
    let mut host = Command::new(env!("CARGO_BIN_EXE_imbatranim-wayland-host"))
        .args(["--control", control_path.to_str().unwrap(), "--encoding", "webp"])
        .env("XDG_RUNTIME_DIR", &dir)
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    let (mut control, _) = listener.accept().unwrap();
    control.set_read_timeout(Some(WAIT)).unwrap();
    send(&mut control, json!({"type": "session_open", "session": SID, "width": 800, "height": 600, "ratio": 1.0, "codecs": []}));
    wait_for(&mut control, "session_ready");

    // The host counts a write once it is done, and by then this side can already have read what was written.
    let asked = Instant::now();
    let so_far = loop {
        let mut answer = String::new();
        UnixStream::connect(dir.join("imbatranim-profile.sock")).unwrap().read_to_string(&mut answer).unwrap();
        let totals: Value = serde_json::from_str(&answer).unwrap();
        if totals["stages"]["write"]["calls"].as_u64().unwrap() >= 2 || asked.elapsed() > WAIT {
            break totals;
        }
    };

    send(&mut control, json!({"type": "session_close", "session": SID}));
    drop(control);
    let lines: Vec<String> = BufReader::new(host.stderr.take().unwrap()).lines().map(|l| l.unwrap()).collect();
    host.wait().unwrap();
    std::fs::remove_dir_all(&dir).unwrap();

    assert_eq!(so_far["stages"].as_object().unwrap().len(), 10);
    assert!(so_far["stages"]["write"]["calls"].as_u64().unwrap() >= 2, "hello and session_ready were written: {so_far}");
    assert!(staged_ns(&so_far) > 0 && staged_ns(&so_far) <= so_far["cpu_ns"].as_u64().unwrap(), "{so_far}");

    let sessions: Vec<Value> = lines.iter().filter_map(|l| serde_json::from_str(l).ok()).collect();
    assert_eq!(sessions.len(), 1, "{lines:?}");
    assert_eq!(sessions[0]["session"], "abcdefgh");
    assert_eq!(sessions[0]["stages"]["write"]["calls"], 1, "only session_ready was written while it was open");
}
