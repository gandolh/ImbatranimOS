//! An app that shows only a part of its picture, or stretches it (`wp_viewport`): what the tab gets is that part, at the
//! size the app gave it.

mod common;

use std::io::Read;
use std::time::Duration;

use common::{args, start, Client, Control, Drawn, Host, Message, Toplevel, SID};
use serde_json::{json, Value};

const WAIT: Duration = Duration::from_secs(10);
/// `wl_surface`, `wl_subsurface` and `wp_viewport` requests, as the protocols number them.
const ATTACH: u16 = 1;
const DAMAGE: u16 = 2;
const COMMIT: u16 = 6;
const SET_BUFFER_SCALE: u16 = 8;
const DAMAGE_BUFFER: u16 = 9;
const SET_DESYNC: u16 = 5;
const SET_SOURCE: u16 = 1;
const SET_DESTINATION: u16 = 2;

type Rgb = [u8; 3];
const RED: Rgb = [255, 0, 0];
const GREEN: Rgb = [0, 255, 0];
const BLUE: Rgb = [0, 0, 255];
const YELLOW: Rgb = [255, 255, 0];
const WHITE: Rgb = [255, 255, 255];

/// A picture of 8 by 8 pixels: a colour in each quarter, left to right and top to bottom.
fn quarters(colours: [Rgb; 4]) -> Vec<Rgb> {
    (0..64)
        .map(|i| colours[(i % 8) / 4 + (i / 32) * 2])
        .collect()
}

/// A tab that draws what it is sent of one window.
struct Tab {
    _host: Host,
    control: Control,
    size: (u32, u32),
    pixels: Vec<Rgb>,
}

impl Tab {
    fn open(ratio: u32) -> (Tab, Client) {
        let (host, mut control) = start(&[]);
        control.send(
            json!({"type": "output", "session": SID, "width": 800, "height": 600, "ratio": ratio}),
        );
        control.settle();
        let client = Client::connect(&control.socket);
        (
            Tab {
                _host: host,
                control,
                size: (0, 0),
                pixels: Vec::new(),
            },
            client,
        )
    }

    /// Draws the next picture and says so. The places it drew at.
    fn draws(&mut self) -> Vec<[u32; 4]> {
        let Message::Frame {
            window,
            width,
            height,
        } = self.control.next_frame(WAIT).expect("a picture")
        else {
            unreachable!("next_frame gives pictures")
        };
        if self.size != (width, height) {
            self.size = (width, height);
            self.pixels = vec![[0; 3]; (width * height) as usize];
        }
        let drawn = std::mem::take(&mut self.control.drawn);
        for Drawn {
            at: [x, y, w, h],
            data,
            ..
        } in &drawn
        {
            let mut rgba = Vec::new();
            flate2::read::ZlibDecoder::new(&data[..])
                .read_to_end(&mut rgba)
                .unwrap();
            for (i, p) in rgba.as_chunks::<4>().0.iter().enumerate() {
                let (px, py) = (x + i as u32 % w, y + i as u32 / w);
                assert!(py < y + h);
                self.pixels[(py * width + px) as usize] = [p[0], p[1], p[2]];
            }
        }
        self.control
            .send(json!({"type": "frame_ack", "session": SID, "toplevel": window}));
        drawn.iter().map(|d| d.at).collect()
    }

    /// The colours of the picture, each once.
    fn colours(&self) -> Vec<Rgb> {
        let mut all = self.pixels.clone();
        all.sort();
        all.dedup();
        all
    }

    /// The box around the pixels of one colour: x, y, width and height.
    fn spot(&self, colour: Rgb) -> [u32; 4] {
        let places = self
            .pixels
            .iter()
            .enumerate()
            .filter(|(_, p)| **p == colour);
        let (xs, ys): (Vec<u32>, Vec<u32>) = places
            .map(|(i, _)| (i as u32 % self.size.0, i as u32 / self.size.0))
            .unzip();
        let (x, y) = (*xs.iter().min().unwrap(), *ys.iter().min().unwrap());
        [
            x,
            y,
            xs.iter().max().unwrap() - x + 1,
            ys.iter().max().unwrap() - y + 1,
        ]
    }

    fn created(&mut self) -> Value {
        self.control.recv("toplevel_created")
    }
}

fn viewport(client: &mut Client, surface: u32) -> u32 {
    let viewporter = client.global("wp_viewporter");
    client.of_surface(viewporter, surface)
}

/// The source rectangle, in 256ths of a surface pixel as the wire has it.
fn show_part(client: &mut Client, viewport: u32, part: [i32; 4]) {
    client.req(viewport, SET_SOURCE, &args(&part.map(|v| v * 256)));
}

fn attach(client: &mut Client, surface: u32, size: (i32, i32), picture: &[Rgb]) {
    let bytes: Vec<u8> = picture
        .iter()
        .flat_map(|[r, g, b]| [*b, *g, *r, 0])
        .collect();
    let buffer = client.buffer(size, &bytes);
    client.req(surface, ATTACH, &args(&[buffer as i32, 0, 0]));
}

/// A window of 8 by 8 that shows the upper right quarter of its picture, drawn for a screen of `buffer_scale`.
fn upper_right_quarter(client: &mut Client, buffer_scale: i32) -> (Toplevel, u32) {
    let t = client.toplevel();
    client.ready(t);
    let v = viewport(client, t.surface);
    client.req(t.surface, SET_BUFFER_SCALE, &args(&[buffer_scale]));
    show_part(
        client,
        v,
        [4 / buffer_scale, 0, 4 / buffer_scale, 4 / buffer_scale],
    );
    client.req(v, SET_DESTINATION, &args(&[8, 8]));
    attach(
        client,
        t.surface,
        (8, 8),
        &quarters([RED, GREEN, BLUE, YELLOW]),
    );
    client.req(t.surface, COMMIT, &[]);
    (t, v)
}

#[test]
fn a_cropped_picture_shows_its_part_alone_at_every_scale() {
    for (screen, buffer_scale) in [(1, 1), (2, 1), (1, 2), (2, 2)] {
        let (mut tab, mut client) = Tab::open(screen);
        upper_right_quarter(&mut client, buffer_scale);
        let window = tab.created();
        assert_eq!(
            (&window["width"], &window["height"], &window["scale"]),
            (&json!(8), &json!(8), &json!(screen))
        );
        tab.draws();
        assert_eq!(tab.size, (8 * screen, 8 * screen));
        assert_eq!(
            tab.colours(),
            [GREEN],
            "screen {screen}, buffer {buffer_scale}"
        );
    }
}

#[test]
fn damage_lands_in_the_part_that_shows() {
    // Each picture after the first is new everywhere, so what changes is what the app said it drew. The quarter's
    // pixel at 1, 2 shows as two by two of the surface's.
    for (screen, buffer_scale) in [(1, 1), (2, 1), (1, 2), (2, 2)] {
        for (request, place) in [(DAMAGE_BUFFER, [5, 2, 1, 1]), (DAMAGE, [2, 4, 2, 2])] {
            let (mut tab, mut client) = Tab::open(screen);
            let (t, _) = upper_right_quarter(&mut client, buffer_scale);
            tab.draws();
            attach(&mut client, t.surface, (8, 8), &[WHITE; 64]);
            client.req(t.surface, request, &args(&place));
            client.req(t.surface, COMMIT, &[]);
            let spot = [2, 4, 2, 2].map(|v| v * screen);
            assert_eq!(
                tab.draws(),
                [spot],
                "request {request}, screen {screen}, buffer {buffer_scale}"
            );
            assert_eq!(tab.colours(), [GREEN, WHITE]);
            assert_eq!(tab.spot(WHITE), spot);
        }
    }
}

#[test]
fn another_part_of_the_picture_shows_whole_whatever_the_app_said_it_drew() {
    let (mut tab, mut client) = Tab::open(1);
    let (t, v) = upper_right_quarter(&mut client, 1);
    tab.draws();
    show_part(&mut client, v, [0, 4, 4, 4]);
    attach(
        &mut client,
        t.surface,
        (8, 8),
        &quarters([RED, GREEN, BLUE, YELLOW]),
    );
    client.req(t.surface, DAMAGE_BUFFER, &args(&[0, 4, 1, 1]));
    client.req(t.surface, COMMIT, &[]);
    tab.draws();
    assert_eq!(tab.colours(), [BLUE]);
}

#[test]
fn a_picture_can_be_cropped_after_it_was_drawn() {
    let (mut tab, mut client) = Tab::open(1);
    let t = client.toplevel();
    client.ready(t);
    attach(
        &mut client,
        t.surface,
        (8, 8),
        &quarters([RED, GREEN, BLUE, YELLOW]),
    );
    client.req(t.surface, COMMIT, &[]);
    tab.draws();
    assert_eq!(tab.colours().len(), 4);
    let v = viewport(&mut client, t.surface);
    show_part(&mut client, v, [4, 2, 4, 4]);
    client.req(t.surface, COMMIT, &[]);
    tab.draws();
    assert_eq!(tab.size, (4, 4));
    assert_eq!(
        (tab.spot(GREEN), tab.spot(YELLOW)),
        ([0, 0, 4, 2], [0, 2, 4, 2])
    );
}

/// A window as GStreamer makes one: one black pixel stretched under a video that is as sharp as the screen.
#[test]
fn a_window_on_one_stretched_pixel_is_as_sharp_as_the_screen() {
    let (mut tab, mut client) = Tab::open(1);
    let t = client.toplevel();
    client.ready(t);
    let v = viewport(&mut client, t.surface);
    client.req(v, SET_DESTINATION, &args(&[4, 4]));
    let video = client.new_id();
    let compositor = client.compositor;
    client.req(compositor, 0, &video.to_le_bytes());
    let subcompositor = client.global("wl_subcompositor");
    let subsurface = client.new_id();
    client.req(
        subcompositor,
        1,
        &args(&[subsurface as i32, video as i32, t.surface as i32]),
    );
    client.req(subsurface, SET_DESYNC, &[]);
    let shown = viewport(&mut client, video);
    client.req(shown, SET_DESTINATION, &args(&[4, 4]));
    attach(
        &mut client,
        video,
        (8, 8),
        &quarters([RED, GREEN, BLUE, YELLOW]),
    );
    client.req(video, COMMIT, &[]);
    attach(&mut client, t.surface, (1, 1), &[[0, 0, 0]]);
    client.req(t.surface, COMMIT, &[]);
    assert_eq!(tab.created()["scale"], 1);
    tab.draws();
    assert_eq!(tab.size, (4, 4));

    // The tab moves to a sharp screen, and the app draws nothing.
    client.roundtrip();
    tab.control
        .send(json!({"type": "output", "session": SID, "width": 800, "height": 600, "ratio": 2}));
    assert_eq!(tab.control.recv("toplevel_updated")["scale"], 2);
    tab.draws();
    assert_eq!(tab.size, (8, 8));
    assert_eq!(tab.pixels, quarters([RED, GREEN, BLUE, YELLOW]));
}
