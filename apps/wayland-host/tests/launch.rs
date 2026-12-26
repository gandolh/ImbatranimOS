//! A window says which launch it comes from: the id its process was started with.

mod common;

use std::io::Read;
use std::path::Path;
use std::process::{Child, Command, Stdio};

use common::{start, Client, SID};
use serde_json::{json, Value};

const ID: &str = "3f0c8a52-6f0e-4a55-9a52-1d2f3a4b5c6d";
const SOCKET: &str = "LAUNCH_TEST_SOCKET";

/// The app of the other tests: this test binary again, since a process's environment is the one it was started with.
#[test]
#[ignore = "started by the other tests"]
fn an_app_of_its_own() {
    let Some(socket) = std::env::var_os(SOCKET) else { return };
    let mut client = Client::connect(Path::new(&socket));
    let t = client.toplevel();
    client.show(t);
    let _ = std::io::stdin().read(&mut [0]);
}

struct App(Child);

impl Drop for App {
    fn drop(&mut self) {
        let _ = self.0.kill();
        let _ = self.0.wait();
    }
}

fn app(socket: &Path, env: &[(&str, &str)]) -> App {
    let mut command = Command::new(std::env::current_exe().unwrap());
    command.args(["--exact", "an_app_of_its_own", "--ignored"]).stdin(Stdio::piped()).stdout(Stdio::null());
    command.env_remove("XDG_ACTIVATION_TOKEN").env_remove("DESKTOP_STARTUP_ID").env(SOCKET, socket);
    App(command.envs(env.iter().copied()).spawn().unwrap())
}

#[test]
fn a_window_names_the_launch_its_process_was_started_with() {
    let (_host, mut control) = start(&[]);
    for (env, launch) in [
        (&[("XDG_ACTIVATION_TOKEN", ID)][..], ID),
        (&[("DESKTOP_STARTUP_ID", ID)][..], ID),
        (&[("XDG_ACTIVATION_TOKEN", "../not/an-id")][..], ""),
        (&[][..], ""),
    ] {
        let app = app(&control.socket, env);
        let created = control.recv("toplevel_created");
        assert_eq!((&created["launch"], &created["pid"]), (&json!(launch), &json!(app.0.id())), "{env:?}");
        // A tab that comes back is told again; an update never says it.
        control.send(json!({"type": "resync", "session": SID}));
        assert_eq!(control.recv("toplevel_created")["launch"], launch);
        drop(app);
        control.recv("toplevel_destroyed");
    }
}

#[test]
fn an_update_names_no_launch() {
    let (_host, mut control) = start(&[]);
    let mut client = Client::connect(&control.socket);
    let one = client.toplevel();
    client.show(one);
    let two = client.toplevel();
    client.show(two);
    control.recv("toplevel_created");
    client.set_parent(two, Some(one));
    assert_eq!(control.recv("toplevel_updated").get("launch"), None::<&Value>);
}
