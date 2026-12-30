use std::io::Write;
use std::time::Duration;

#[cfg(feature = "profile")]
use crate::profile::{span, Stage};
use crate::protocol::{EncodedRect, Rect, ENC_COPY, ENC_DEFLATE_RGBA, ENC_JPEG, ENC_VP8, ENC_WEBP_LOSSLESS};
use crate::video::{Link, Vp8Stream};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ShmFormat {
    Argb8888,
    Xrgb8888,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Encoding {
    Deflate,
    Webp,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Lossy {
    Jpeg,
    Vp8,
}

impl Encoding {
    pub fn parse(s: &str) -> Option<Encoding> {
        match s {
            "deflate" => Some(Encoding::Deflate),
            "webp" => Some(Encoding::Webp),
            _ => None,
        }
    }
}

const MAX_RECTS: usize = 16;

const BAND_GAP: u32 = 8;


const SCROLL_MIN_ROWS: u32 = 48;
const SCROLL_MIN_RUN: u32 = 16;
const SCROLL_MIN_VOTES: u32 = 3;


const LOSSY_MIN_AREA: u64 = 240 * 135;
const LOSSY_HOT_FRAMES: u32 = 6;
/// Enough changed frames in a row where the app says that it shows a video or a game.
const LOSSY_SAID_FRAMES: u32 = 2;
const LOSSY_SAME_REGION: f64 = 0.5;
const LOSSY_FOLLOW_GROWTH: f64 = 1.5;
const LOSSY_SETTLE_TICKS: u32 = 8;
const JPEG_QUALITY: u8 = 80;

#[derive(Debug, Clone, Copy)]
struct Hot {
    rect: Rect,
    history: u8,
    /// How many frames in a row changed it, without those the host sent whole by itself.
    row: u32,
    quiet: u32,
    lossy_sent: bool,
}

impl Hot {
    fn new(rect: Rect, whole: bool) -> Hot {
        Hot {
            rect,
            history: 1,
            row: u32::from(!whole),
            quiet: 0,
            lossy_sent: false,
        }
    }

    fn is_hot(&self) -> bool {
        self.history.count_ones() >= LOSSY_HOT_FRAMES
    }

    fn is_video(&self, said: bool) -> bool {
        self.is_hot() || (said && (self.lossy_sent || self.row >= LOSSY_SAID_FRAMES))
    }
}

/// The part of a buffer a surface shows, in the buffer's pixels. An app may ask for parts of a pixel.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Crop {
    x: f64,
    y: f64,
    w: f64,
    h: f64,
}

impl Crop {
    /// `source` is a viewport's source rectangle (x, y, width and height), in the buffer's pixels over its scale.
    pub fn new(source: Option<[f64; 4]>, buffer_scale: i32, buffer: (u32, u32)) -> Crop {
        let scale = buffer_scale.max(1) as f64;
        match source {
            Some([x, y, w, h]) => Crop {
                x: x * scale,
                y: y * scale,
                w: w * scale,
                h: h * scale,
            },
            None => Crop {
                x: 0.0,
                y: 0.0,
                w: buffer.0 as f64,
                h: buffer.1 as f64,
            },
        }
    }

    /// The whole pixels it touches, or None when it lies outside the buffer.
    pub fn pixels(&self, buffer: (u32, u32)) -> Option<Rect> {
        clip(
            grown(self.x, self.y, self.x + self.w, self.y + self.h),
            buffer.0,
            buffer.1,
        )
    }

    /// The buffer's pixels under `r`, a part of the surface that shows the crop at `size`.
    pub fn under(&self, r: Rect, size: (u32, u32)) -> Rect {
        let x = |at: u32| self.x + at as f64 * self.w / size.0 as f64;
        let y = |at: u32| self.y + at as f64 * self.h / size.1 as f64;
        grown(x(r.x), y(r.y), x(r.x + r.w), y(r.y + r.h))
    }
}

/// A rectangle's edges, moved outwards to whole pixels.
fn grown(x0: f64, y0: f64, x1: f64, y1: f64) -> Rect {
    let (x, y) = (x0.floor() as u32, y0.floor() as u32);
    Rect {
        x,
        y,
        w: x1.ceil() as u32 - x,
        h: y1.ceil() as u32 - y,
    }
}

#[derive(Default)]
pub struct SurfaceImage {
    pub width: u32,
    pub height: u32,
    pub surface_width: u32,
    pub surface_height: u32,
    /// The size of the app's buffer, and the part of it that these pixels are.
    pub buffer: (u32, u32),
    pub part: Rect,
    /// The app says that it shows a video or a game.
    pub says_video: bool,
    rgba: Vec<u8>,
}

impl SurfaceImage {
    pub fn is_empty(&self) -> bool {
        self.width == 0 || self.height == 0
    }

    pub fn rgba(&self) -> &[u8] {
        &self.rgba
    }

    /// Keeps only `part` of the buffer, when it holds that and more.
    pub fn crop_to(&mut self, part: Rect) {
        let held = self.part;
        if held == part || !contains(held, part) {
            return;
        }
        let (left, top) = ((part.x - held.x) as usize, (part.y - held.y) as usize);
        let (row, span) = (self.width as usize * 4, part.w as usize * 4);
        let rows = self.rgba.chunks_exact(row).skip(top).take(part.h as usize);
        self.rgba = rows
            .flat_map(|r| &r[left * 4..left * 4 + span])
            .copied()
            .collect();
        (self.width, self.height) = (part.w, part.h);
        self.part = part;
    }

    #[allow(clippy::too_many_arguments)]
    pub fn copy_from_shm(
        &mut self,
        pool: &[u8],
        offset: usize,
        width: u32,
        height: u32,
        stride: usize,
        format: ShmFormat,
        damage: &[Rect],
    ) -> Option<Vec<Rect>> {
        #[cfg(feature = "profile")]
        let _span = span(Stage::Copy);
        if width == 0 || height == 0 || stride < width as usize * 4 {
            return None;
        }
        let needed = offset + stride * (height as usize - 1) + width as usize * 4;
        if pool.len() < needed {
            return None;
        }
        let resized = width != self.width || height != self.height;
        if resized {
            self.width = width;
            self.height = height;
            self.surface_width = width;
            self.surface_height = height;
            self.rgba = vec![0; width as usize * height as usize * 4];
        }
        let full = Rect {
            x: 0,
            y: 0,
            w: width,
            h: height,
        };
        let rects: Vec<Rect> = if resized || damage.is_empty() {
            vec![full]
        } else {
            damage.iter().filter_map(|r| clip(*r, width, height)).collect()
        };
        if resized {
            for r in &rects {
                for row in r.y..r.y + r.h {
                    let src_start = offset + row as usize * stride + r.x as usize * 4;
                    let src = &pool[src_start..src_start + r.w as usize * 4];
                    let dst_start = (row as usize * width as usize + r.x as usize) * 4;
                    convert_row(src, &mut self.rgba[dst_start..dst_start + r.w as usize * 4], format);
                }
            }
            return Some(rects);
        }
        let mut changed = Vec::new();
        let mut row_px = Vec::new();
        for r in &rects {
            self.copy_changed(pool, offset, stride, format, *r, &mut row_px, &mut changed);
        }
        Some(changed)
    }

    #[allow(clippy::too_many_arguments)]
    fn copy_changed(
        &mut self,
        pool: &[u8],
        offset: usize,
        stride: usize,
        format: ShmFormat,
        r: Rect,
        row_px: &mut Vec<u8>,
        out: &mut Vec<Rect>,
    ) {
        let width = self.width as usize;
        let span = r.w as usize * 4;
        row_px.resize(span, 0);
        let mut bands = Bands::new(r.x);
        for row in r.y..r.y + r.h {
            let src_start = offset + row as usize * stride + r.x as usize * 4;
            convert_row(&pool[src_start..src_start + span], row_px, format);
            let dst_start = (row as usize * width + r.x as usize) * 4;
            let dst = &mut self.rgba[dst_start..dst_start + span];
            if let Some((first, last)) = changed_span(row_px, dst) {
                dst.copy_from_slice(row_px);
                bands.push(row, first, last);
            }
        }
        out.extend(bands.finish());
    }
}

pub struct Layer<'a> {
    pub x: i32,
    pub y: i32,
    pub width: u32,
    pub height: u32,
    pub image: &'a SurfaceImage,
}

#[cfg(test)]
impl<'a> Layer<'a> {
    pub fn at(x: i32, y: i32, image: &'a SurfaceImage) -> Layer<'a> {
        Layer { x, y, width: image.width, height: image.height, image }
    }
}

#[derive(Default)]
pub struct Canvas {
    pub width: u32,
    pub height: u32,
    rgba: Vec<u8>,
    damage: Vec<Rect>,
    hot: Option<Hot>,
    settle: bool,
    stream: Option<Vp8Stream>,
    link: Link,
    pub copies: bool,
    whole: bool,
}

impl Canvas {
    pub fn has_damage(&self) -> bool {
        !self.damage.is_empty()
    }

    pub fn settling(&self) -> bool {
        self.hot.is_some_and(|h| h.lossy_sent)
    }

    pub fn resize(&mut self, width: u32, height: u32) {
        if width == self.width && height == self.height {
            return;
        }
        self.width = width;
        self.height = height;
        self.rgba = vec![0; width as usize * height as usize * 4];
        self.damage = vec![Rect {
            x: 0,
            y: 0,
            w: width,
            h: height,
        }];
        self.hot = None;
        self.settle = false;
        self.stream = None;
        self.whole = true;
    }

    pub fn tick(&mut self) {
        let Some(hot) = self.hot.as_mut() else { return };
        hot.quiet = hot.quiet.saturating_add(1);
        if hot.lossy_sent && hot.quiet >= LOSSY_SETTLE_TICKS {
            let rect = hot.rect;
            self.hot = None;
            self.settle = true;
            self.stream = None;
            self.add_damage(rect);
        }
    }

    pub fn on_ack(&mut self, delay: Duration) {
        self.link.on_ack(delay);
    }

    pub fn restart_video(&mut self) {
        if self.stream.take().is_some() {
            if let Some(hot) = self.hot.filter(|h| h.lossy_sent) {
                self.add_damage(hot.rect);
            }
        }
    }

    fn observe(&mut self, rects: &[Rect], whole: bool, layers: &[Layer]) -> Option<Rect> {
        #[cfg(feature = "profile")]
        let _span = span(Stage::Choose);
        let big = rects.iter().copied().filter(|r| area(*r) >= LOSSY_MIN_AREA).max_by_key(|r| area(*r));
        match (&mut self.hot, big) {
            (Some(hot), Some(b)) if overlap(hot.rect, b) >= LOSSY_SAME_REGION => {
                hot.history = (hot.history << 1) | 1;
                hot.row = if whole { 0 } else { hot.row + 1 };
                if area(b) as f64 <= area(hot.rect) as f64 * LOSSY_FOLLOW_GROWTH {
                    hot.rect = b;
                }
                hot.quiet = 0;
            }
            (Some(hot), b) => {
                hot.history <<= 1;
                hot.row = 0;
                if let Some(b) = b {
                    if !hot.lossy_sent && !hot.is_hot() {
                        *hot = Hot::new(b, whole);
                    }
                }
            }
            (None, Some(b)) => {
                self.hot = Some(Hot::new(b, whole));
            }
            (None, None) => {}
        }
        self.hot
            .filter(|h| h.is_video(self.says_video(h.rect, layers)))
            .map(|h| h.rect)
    }

    /// Whether `r` lies on a surface whose app says that it shows a video or a game.
    fn says_video(&self, r: Rect, layers: &[Layer]) -> bool {
        layers.iter().filter(|l| l.image.says_video).any(|l| {
            clip_signed(
                l.x,
                l.y,
                l.width as i32,
                l.height as i32,
                self.width,
                self.height,
            )
            .is_some_and(|on| contains(on, r))
        })
    }

    fn opaque(&self, r: Rect) -> bool {
        #[cfg(feature = "profile")]
        let _span = span(Stage::Choose);
        (r.y..r.y + r.h).all(|row| {
            let start = (row as usize * self.width as usize + r.x as usize) * 4;
            self.rgba[start..start + r.w as usize * 4].chunks_exact(4).all(|p| p[3] == 255)
        })
    }

    pub fn send_whole(&mut self) {
        self.whole = true;
        self.damage_all();
    }

    pub fn damage_all(&mut self) {
        if self.width > 0 && self.height > 0 {
            self.damage = vec![Rect {
                x: 0,
                y: 0,
                w: self.width,
                h: self.height,
            }];
        }
    }

    pub fn damage(&mut self, x: i32, y: i32, w: u32, h: u32) {
        if let Some(r) = clip_signed(x, y, w as i32, h as i32, self.width, self.height) {
            self.add_damage(r);
        }
    }

    fn add_damage(&mut self, r: Rect) {
        if self.damage.iter().any(|d| contains(*d, r)) {
            return;
        }
        self.damage.retain(|d| !contains(r, *d));
        self.damage.push(r);
        if self.damage.len() > MAX_RECTS {
            let all = self.damage.iter().copied().reduce(union).expect("non-empty");
            self.damage = vec![all];
        }
    }

    pub fn take_frame(&mut self, layers: &[Layer], encoding: Encoding, how: Lossy) -> Vec<EncodedRect> {
        let mut rects = std::mem::take(&mut self.damage);
        let whole = std::mem::take(&mut self.whole);
        let lossy_shown = self.stream.is_some() || self.hot.is_some_and(|h| h.lossy_sent);
        let before = if self.copies && !whole && !lossy_shown { self.scroll_candidate(&rects) } else { None };
        for r in &rects {
            self.compose(*r, layers);
        }
        let mut out = Vec::with_capacity(rects.len() + 1);
        if let Some((r, old)) = before {
            if let Some((copies, fresh)) = self.find_scroll(r, &old) {
                for (dest, src_y) in copies {
                    let mut data = Vec::with_capacity(8);
                    data.extend_from_slice(&dest.x.to_le_bytes());
                    data.extend_from_slice(&src_y.to_le_bytes());
                    out.push(EncodedRect { rect: dest, encoding: ENC_COPY, data });
                }
                rects.retain(|x| *x != r);
                rects.extend(fresh);
            }
        }
        let lossy = if encoding == Encoding::Webp && !std::mem::take(&mut self.settle) {
            self.observe(&rects, whole, layers)
        } else {
            None
        };
        if how == Lossy::Vp8 {
            if let Some(frame) = lossy.and_then(|h| self.take_video_frame(&rects, h, encoding)) {
                out.extend(frame);
                return out;
            }
        }
        for rect in rects {
            let inside = lossy.and_then(|h| intersect(rect, h)).filter(|r| self.opaque(*r));
            match inside {
                Some(part) => {
                    out.push(self.encode_jpeg(part));
                    for rest in subtract(rect, part) {
                        out.push(self.encode_lossless(rest, encoding));
                    }
                    if let Some(hot) = self.hot.as_mut() {
                        hot.lossy_sent = true;
                    }
                }
                None => out.push(self.encode_lossless(rect, encoding)),
            }
        }
        out
    }

    fn take_video_frame(&mut self, rects: &[Rect], hot: Rect, encoding: Encoding) -> Option<Vec<EncodedRect>> {
        let video = Rect { w: hot.w & !1, h: hot.h & !1, ..hot };
        if !rects.iter().any(|r| intersect(*r, video).is_some()) || !self.opaque(video) {
            return None;
        }
        if self.stream.as_ref().map(|s| s.rect()) != Some(video) {
            self.stream = Vp8Stream::new(video, self.link.factor());
        }
        let factor = self.link.factor();
        let width = self.width as usize;
        let data = match self.stream.as_mut()?.encode(&self.rgba, width, factor) {
            Some(data) => data,
            None => {
                self.stream = None;
                return None;
            }
        };
        let mut out = vec![EncodedRect { rect: video, encoding: ENC_VP8, data }];
        for r in rects {
            match intersect(*r, video) {
                Some(inside) => {
                    for rest in subtract(*r, inside) {
                        out.push(self.encode_lossless(rest, encoding));
                    }
                }
                None => out.push(self.encode_lossless(*r, encoding)),
            }
        }
        if let Some(hot) = self.hot.as_mut() {
            hot.lossy_sent = true;
        }
        Some(out)
    }

    fn scroll_candidate(&self, rects: &[Rect]) -> Option<(Rect, Vec<u8>)> {
        #[cfg(feature = "profile")]
        let _span = span(Stage::Scroll);
        let r = rects.iter().copied().filter(|r| r.h >= SCROLL_MIN_ROWS).max_by_key(|r| area(*r))?;
        Some((r, self.extract(r)))
    }

    fn find_scroll(&self, r: Rect, old: &[u8]) -> Option<(Vec<(Rect, u32)>, Vec<Rect>)> {
        #[cfg(feature = "profile")]
        let _span = span(Stage::Scroll);
        let span = r.w as usize * 4;
        let h = r.h as usize;
        let width = self.width as usize;
        let new_row = |i: usize| {
            let start = ((r.y as usize + i) * width + r.x as usize) * 4;
            &self.rgba[start..start + span]
        };
        let old_row = |i: usize| &old[i * span..(i + 1) * span];
        let old_hash: Vec<u64> = (0..h).map(|i| row_hash(old_row(i))).collect();
        let new_hash: Vec<u64> = (0..h).map(|i| row_hash(new_row(i))).collect();
        let mut seen: std::collections::HashMap<u64, Option<usize>> = std::collections::HashMap::with_capacity(h);
        for (i, &hash) in old_hash.iter().enumerate() {
            seen.entry(hash).and_modify(|at| *at = None).or_insert(Some(i));
        }
        let mut votes: std::collections::HashMap<isize, u32> = std::collections::HashMap::new();
        for i in 0..h {
            if new_hash[i] == old_hash[i] {
                continue;
            }
            if let Some(Some(j)) = seen.get(&new_hash[i]) {
                *votes.entry(*j as isize - i as isize).or_default() += 1;
            }
        }
        let (dy, n) = votes.into_iter().max_by_key(|&(dy, n)| (n, -dy.abs()))?;
        if n < SCROLL_MIN_VOTES {
            return None;
        }
        let moved = |i: usize| {
            let j = i as isize + dy;
            j >= 0 && (j as usize) < h && new_hash[i] == old_hash[j as usize] && new_row(i) == old_row(j as usize)
        };
        let mut runs: Vec<(usize, usize)> = Vec::new();
        let mut start = None;
        for i in 0..=h {
            match (i < h && moved(i), start) {
                (true, None) => start = Some(i),
                (false, Some(s)) => {
                    if (i - s) as u32 >= SCROLL_MIN_RUN {
                        runs.push((s, i));
                    }
                    start = None;
                }
                _ => {}
            }
        }
        if runs.is_empty() {
            return None;
        }
        let mut bands = Bands::new(r.x);
        let mut in_run = runs.iter().peekable();
        for i in 0..h {
            while in_run.peek().is_some_and(|&&(_, b)| b <= i) {
                in_run.next();
            }
            if in_run.peek().is_some_and(|&&(a, _)| a <= i) {
                continue;
            }
            if let Some((first, last)) = changed_span(new_row(i), old_row(i)) {
                bands.push(r.y + i as u32, first, last);
            }
        }
        if dy < 0 {
            runs.reverse();
        }
        let copies = runs
            .into_iter()
            .map(|(a, b)| {
                let dest = Rect { x: r.x, y: r.y + a as u32, w: r.w, h: (b - a) as u32 };
                (dest, (r.y as isize + a as isize + dy) as u32)
            })
            .collect();
        Some((copies, bands.finish()))
    }

    fn encode_jpeg(&self, rect: Rect) -> EncodedRect {
        #[cfg(feature = "profile")]
        let _span = span(Stage::Jpeg);
        EncodedRect { rect, encoding: ENC_JPEG, data: jpeg(&self.extract(rect), rect.w, rect.h) }
    }

    fn encode_lossless(&self, rect: Rect, encoding: Encoding) -> EncodedRect {
        #[cfg(feature = "profile")]
        let _span = span(Stage::Lossless);
        let pixels = self.extract(rect);
        match encoding {
            Encoding::Deflate => EncodedRect {
                rect,
                encoding: ENC_DEFLATE_RGBA,
                data: deflate(&pixels),
            },
            Encoding::Webp => EncodedRect {
                rect,
                encoding: ENC_WEBP_LOSSLESS,
                data: webp_lossless(&pixels, rect.w, rect.h),
            },
        }
    }

    fn compose(&mut self, r: Rect, layers: &[Layer]) {
        #[cfg(feature = "profile")]
        let _span = span(Stage::Compose);
        let w = self.width as usize;
        for row in r.y..r.y + r.h {
            let start = (row as usize * w + r.x as usize) * 4;
            self.rgba[start..start + r.w as usize * 4].fill(0);
        }
        let mut scaled_row = Vec::new();
        for (i, layer) in layers.iter().enumerate() {
            let img = layer.image;
            if img.is_empty() || layer.width == 0 || layer.height == 0 {
                continue;
            }
            let x0 = (layer.x.max(r.x as i32)) as i64;
            let y0 = (layer.y.max(r.y as i32)) as i64;
            let x1 = (layer.x as i64 + layer.width as i64).min((r.x + r.w) as i64);
            let y1 = (layer.y as i64 + layer.height as i64).min((r.y + r.h) as i64);
            if x1 <= x0 || y1 <= y0 {
                continue;
            }
            let span = (x1 - x0) as usize * 4;
            let exact = layer.width == img.width && layer.height == img.height;
            for y in y0..y1 {
                let src: &[u8] = if exact {
                    let sy = (y - layer.y as i64) as usize;
                    let sx = (x0 - layer.x as i64) as usize;
                    let src_start = (sy * img.width as usize + sx) * 4;
                    &img.rgba[src_start..src_start + span]
                } else {
                    let sy = ((y - layer.y as i64) * img.height as i64 / layer.height as i64) as usize;
                    scaled_row.clear();
                    for x in x0..x1 {
                        let sx = ((x - layer.x as i64) * img.width as i64 / layer.width as i64) as usize;
                        let at = (sy * img.width as usize + sx) * 4;
                        scaled_row.extend_from_slice(&img.rgba[at..at + 4]);
                    }
                    &scaled_row
                };
                let dst_start = (y as usize * w + x0 as usize) * 4;
                let dst = &mut self.rgba[dst_start..dst_start + span];
                if i == 0 {
                    dst.copy_from_slice(src);
                } else {
                    blend_over(src, dst);
                }
            }
        }
    }

    fn extract(&self, r: Rect) -> Vec<u8> {
        let mut out = Vec::with_capacity(r.w as usize * r.h as usize * 4);
        for row in r.y..r.y + r.h {
            let start = (row as usize * self.width as usize + r.x as usize) * 4;
            out.extend_from_slice(&self.rgba[start..start + r.w as usize * 4]);
        }
        out
    }
}

fn changed_span(a: &[u8], b: &[u8]) -> Option<(u32, u32)> {
    let first = a.chunks_exact(4).zip(b.chunks_exact(4)).position(|(p, q)| p != q)?;
    let last = a.chunks_exact(4).zip(b.chunks_exact(4)).rposition(|(p, q)| p != q).unwrap_or(first);
    Some((first as u32, last as u32))
}

struct Bands {
    x: u32,
    open: Option<(u32, u32, u32, u32)>,
    out: Vec<Rect>,
}

impl Bands {
    fn new(x: u32) -> Bands {
        Bands { x, open: None, out: Vec::new() }
    }

    fn push(&mut self, row: u32, first: u32, last: u32) {
        self.open = match self.open {
            Some((y0, y1, x0, x1)) if row - y1 <= BAND_GAP => Some((y0, row, x0.min(first), x1.max(last))),
            other => {
                self.close(other);
                Some((row, row, first, last))
            }
        };
    }

    fn close(&mut self, band: Option<(u32, u32, u32, u32)>) {
        if let Some((y0, y1, x0, x1)) = band {
            self.out.push(Rect { x: self.x + x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
        }
    }

    fn finish(mut self) -> Vec<Rect> {
        let open = self.open.take();
        self.close(open);
        self.out
    }
}

fn row_hash(px: &[u8]) -> u64 {
    let mut h: u64 = px.len() as u64;
    let mut words = px.chunks_exact(8);
    for w in &mut words {
        let v = u64::from_le_bytes(w.try_into().expect("8 bytes"));
        h = (h.rotate_left(5) ^ v).wrapping_mul(0x51_7c_c1_b7_27_22_0a_95);
    }
    for &b in words.remainder() {
        h = (h.rotate_left(5) ^ b as u64).wrapping_mul(0x51_7c_c1_b7_27_22_0a_95);
    }
    h
}

fn blend_over(src: &[u8], dst: &mut [u8]) {
    for (s, d) in src.chunks_exact(4).zip(dst.chunks_exact_mut(4)) {
        let a = s[3] as u32;
        if a == 255 {
            d.copy_from_slice(s);
        } else if a != 0 || s[0] | s[1] | s[2] != 0 {
            let keep = 255 - a;
            for c in 0..4 {
                d[c] = (s[c] as u32 + (d[c] as u32 * keep + 127) / 255).min(255) as u8;
            }
        }
    }
}

pub fn convert_row(src: &[u8], dst: &mut [u8], format: ShmFormat) {
    for (s, d) in src.chunks_exact(4).zip(dst.chunks_exact_mut(4)) {
        d[0] = s[2];
        d[1] = s[1];
        d[2] = s[0];
        d[3] = match format {
            ShmFormat::Argb8888 => s[3],
            ShmFormat::Xrgb8888 => 0xff,
        };
    }
}

pub fn clip(r: Rect, width: u32, height: u32) -> Option<Rect> {
    let x0 = r.x.min(width);
    let y0 = r.y.min(height);
    let x1 = r.x.saturating_add(r.w).min(width);
    let y1 = r.y.saturating_add(r.h).min(height);
    (x1 > x0 && y1 > y0).then_some(Rect { x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
}

pub fn clip_signed(x: i32, y: i32, w: i32, h: i32, width: u32, height: u32) -> Option<Rect> {
    if w <= 0 || h <= 0 {
        return None;
    }
    let x0 = x.max(0) as u32;
    let y0 = y.max(0) as u32;
    let x1 = (x.saturating_add(w)).max(0) as u32;
    let y1 = (y.saturating_add(h)).max(0) as u32;
    if x1 <= x0 || y1 <= y0 {
        return None;
    }
    clip(Rect { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, width, height)
}


pub const MAX_SCALE: u32 = 2;

pub fn output_scale(ratio: f64) -> u32 {
    if !ratio.is_finite() || ratio <= 1.0 {
        return 1;
    }
    ((ratio - 0.01).ceil() as u32).clamp(1, MAX_SCALE)
}

pub fn surface_size(buffer: (u32, u32), buffer_scale: i32, viewport: Option<(i32, i32)>) -> (u32, u32) {
    if let Some((w, h)) = viewport.filter(|(w, h)| *w > 0 && *h > 0) {
        return (w as u32, h as u32);
    }
    let s = buffer_scale.max(1) as u32;
    ((buffer.0 / s).max(1), (buffer.1 / s).max(1))
}

pub fn window_scale(buffer_width: u32, surface_width: u32) -> u32 {
    if surface_width == 0 {
        return 1;
    }
    ((buffer_width as f64 / surface_width as f64).round() as u32).clamp(1, MAX_SCALE)
}

/// The scale of the window on this root. A stretched one, such as a single pixel under a video, says nothing about what
/// lies on it, so its window is as sharp as the screen.
pub fn root_scale(root: &SurfaceImage, screen: u32) -> u32 {
    if root.surface_width > root.width || root.surface_height > root.height {
        return screen;
    }
    window_scale(root.width, root.surface_width)
}

pub fn map_rect(r: Rect, from: (u32, u32), to: (u32, u32)) -> Rect {
    if from == to || from.0 == 0 || from.1 == 0 {
        return r;
    }
    let (fw, fh, tw, th) = (from.0 as u64, from.1 as u64, to.0 as u64, to.1 as u64);
    let x0 = r.x as u64 * tw / fw;
    let y0 = r.y as u64 * th / fh;
    let x1 = ((r.x as u64 + r.w as u64) * tw).div_ceil(fw);
    let y1 = ((r.y as u64 + r.h as u64) * th).div_ceil(fh);
    Rect { x: x0 as u32, y: y0 as u32, w: (x1 - x0) as u32, h: (y1 - y0) as u32 }
}

fn contains(outer: Rect, inner: Rect) -> bool {
    inner.x >= outer.x
        && inner.y >= outer.y
        && inner.x + inner.w <= outer.x + outer.w
        && inner.y + inner.h <= outer.y + outer.h
}

fn area(r: Rect) -> u64 {
    r.w as u64 * r.h as u64
}

pub fn intersect(a: Rect, b: Rect) -> Option<Rect> {
    let x0 = a.x.max(b.x);
    let y0 = a.y.max(b.y);
    let x1 = (a.x + a.w).min(b.x + b.w);
    let y1 = (a.y + a.h).min(b.y + b.h);
    (x1 > x0 && y1 > y0).then(|| Rect { x: x0, y: y0, w: x1 - x0, h: y1 - y0 })
}

fn overlap(a: Rect, b: Rect) -> f64 {
    match (intersect(a, b), area(a)) {
        (Some(i), total) if total > 0 => area(i) as f64 / total as f64,
        _ => 0.0,
    }
}

fn subtract(outer: Rect, inner: Rect) -> Vec<Rect> {
    let mut out = Vec::with_capacity(4);
    let (ox1, oy1) = (outer.x + outer.w, outer.y + outer.h);
    let (ix1, iy1) = (inner.x + inner.w, inner.y + inner.h);
    if inner.y > outer.y {
        out.push(Rect { x: outer.x, y: outer.y, w: outer.w, h: inner.y - outer.y });
    }
    if iy1 < oy1 {
        out.push(Rect { x: outer.x, y: iy1, w: outer.w, h: oy1 - iy1 });
    }
    if inner.x > outer.x {
        out.push(Rect { x: outer.x, y: inner.y, w: inner.x - outer.x, h: inner.h });
    }
    if ix1 < ox1 {
        out.push(Rect { x: ix1, y: inner.y, w: ox1 - ix1, h: inner.h });
    }
    out
}

fn union(a: Rect, b: Rect) -> Rect {
    let x0 = a.x.min(b.x);
    let y0 = a.y.min(b.y);
    let x1 = (a.x + a.w).max(b.x + b.w);
    let y1 = (a.y + a.h).max(b.y + b.h);
    Rect { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

pub fn deflate(pixels: &[u8]) -> Vec<u8> {
    let mut enc = flate2::write::ZlibEncoder::new(Vec::new(), flate2::Compression::fast());
    enc.write_all(pixels).expect("writing to a Vec");
    enc.finish().expect("writing to a Vec")
}

pub fn jpeg(pixels: &[u8], width: u32, height: u32) -> Vec<u8> {
    let mut out = Vec::new();
    jpeg_encoder::Encoder::new(&mut out, JPEG_QUALITY)
        .encode(pixels, width as u16, height as u16, jpeg_encoder::ColorType::Rgba)
        .expect("RGBA8 of the stated size encodes");
    out
}

pub fn webp_lossless(pixels: &[u8], width: u32, height: u32) -> Vec<u8> {
    let mut out = Vec::new();
    image_webp::WebPEncoder::new(&mut out)
        .encode(pixels, width, height, image_webp::ColorType::Rgba8)
        .expect("RGBA8 of the stated size encodes");
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    fn bgra_pool(width: u32, height: u32, stride: usize, f: impl Fn(u32, u32) -> [u8; 4]) -> Vec<u8> {
        let mut pool = vec![0u8; stride * height as usize];
        for y in 0..height {
            for x in 0..width {
                let o = y as usize * stride + x as usize * 4;
                pool[o..o + 4].copy_from_slice(&f(x, y));
            }
        }
        pool
    }

    #[test]
    fn shm_words_become_rgba() {
        let mut dst = [0u8; 8];
        convert_row(&[1, 2, 3, 4, 5, 6, 7, 8], &mut dst, ShmFormat::Argb8888);
        assert_eq!(dst, [3, 2, 1, 4, 7, 6, 5, 8]);
        convert_row(&[1, 2, 3, 4, 5, 6, 7, 8], &mut dst, ShmFormat::Xrgb8888);
        assert_eq!(dst, [3, 2, 1, 255, 7, 6, 5, 255]);
    }

    fn one_layer(pool: &[u8], w: u32, h: u32, stride: usize) -> (SurfaceImage, Canvas) {
        let mut img = SurfaceImage::default();
        img.copy_from_shm(pool, 0, w, h, stride, ShmFormat::Argb8888, &[])
            .unwrap();
        let mut c = Canvas::default();
        c.resize(w, h);
        (img, c)
    }

    #[test]
    fn a_first_buffer_damages_everything_then_only_what_changed() {
        let pool = bgra_pool(4, 3, 20, |x, y| [x as u8, y as u8, 9, 255]);
        let mut img = SurfaceImage::default();
        let rects = img.copy_from_shm(
            &pool,
            0,
            4,
            3,
            20,
            ShmFormat::Argb8888,
            &[Rect { x: 1, y: 1, w: 1, h: 1 }],
        );
        assert_eq!(rects, Some(vec![Rect { x: 0, y: 0, w: 4, h: 3 }]));
        let mut c = Canvas::default();
        c.resize(4, 3);
        let frame = c.take_frame(&[Layer::at(0, 0, &img)], Encoding::Deflate, Lossy::Jpeg);
        assert_eq!(frame.len(), 1);
        assert_eq!(frame[0].rect, Rect { x: 0, y: 0, w: 4, h: 3 });
        let mut raw = Vec::new();
        flate2::read::ZlibDecoder::new(&frame[0].data[..])
            .read_to_end(&mut raw)
            .unwrap();
        assert_eq!(raw.len(), 4 * 3 * 4);
        let o = (4 + 2) * 4;
        assert_eq!(&raw[o..o + 4], &[9, 1, 2, 255]);
        assert!(!c.has_damage());

        let pool = bgra_pool(4, 3, 20, |x, y| {
            let red = if y == 1 && (1..=2).contains(&x) { 7 } else { 9 };
            [x as u8, y as u8, red, 255]
        });
        let rects = img.copy_from_shm(
            &pool,
            0,
            4,
            3,
            20,
            ShmFormat::Argb8888,
            &[Rect { x: 1, y: 1, w: 2, h: 1 }],
        );
        assert_eq!(rects, Some(vec![Rect { x: 1, y: 1, w: 2, h: 1 }]));
        c.damage(1, 1, 2, 1);
        let frame = c.take_frame(&[Layer::at(0, 0, &img)], Encoding::Webp, Lossy::Jpeg);
        assert_eq!(frame[0].rect, Rect { x: 1, y: 1, w: 2, h: 1 });
        assert_eq!(&frame[0].data[0..4], b"RIFF");
    }

    #[test]
    fn damage_shrinks_to_the_pixels_that_changed() {
        let base = |x: u32, y: u32| [(x * 3) as u8, (y * 5) as u8, 40, 255];
        let pool = bgra_pool(40, 64, 160, base);
        let mut img = SurfaceImage::default();
        img.copy_from_shm(&pool, 0, 40, 64, 160, ShmFormat::Argb8888, &[]).unwrap();
        let all = [Rect { x: 0, y: 0, w: 40, h: 64 }];

        assert_eq!(img.copy_from_shm(&pool, 0, 40, 64, 160, ShmFormat::Argb8888, &all), Some(vec![]));

        let edited = bgra_pool(40, 64, 160, |x, y| {
            if (10..=12).contains(&y) && (5..=20).contains(&x) { [1, 2, 3, 255] } else { base(x, y) }
        });
        assert_eq!(
            img.copy_from_shm(&edited, 0, 40, 64, 160, ShmFormat::Argb8888, &all),
            Some(vec![Rect { x: 5, y: 10, w: 16, h: 3 }])
        );
        assert_eq!(&img.rgba()[(11 * 40 + 6) * 4..(11 * 40 + 6) * 4 + 4], &[3, 2, 1, 255]);

        let two = |gap: u32| {
            bgra_pool(40, 64, 160, move |x, y| {
                if (y == 2 && x == 3) || (y == 2 + gap && x == 30) { [9, 9, 9, 255] } else { base(x, y) }
            })
        };
        let mut near = SurfaceImage::default();
        near.copy_from_shm(&pool, 0, 40, 64, 160, ShmFormat::Argb8888, &[]).unwrap();
        assert_eq!(
            near.copy_from_shm(&two(BAND_GAP), 0, 40, 64, 160, ShmFormat::Argb8888, &all),
            Some(vec![Rect { x: 3, y: 2, w: 28, h: BAND_GAP + 1 }])
        );
        let mut far = SurfaceImage::default();
        far.copy_from_shm(&pool, 0, 40, 64, 160, ShmFormat::Argb8888, &[]).unwrap();
        assert_eq!(
            far.copy_from_shm(&two(BAND_GAP + 1), 0, 40, 64, 160, ShmFormat::Argb8888, &all),
            Some(vec![Rect { x: 3, y: 2, w: 1, h: 1 }, Rect { x: 30, y: 3 + BAND_GAP, w: 1, h: 1 }])
        );

        let mut img = SurfaceImage::default();
        img.copy_from_shm(&pool, 0, 40, 64, 160, ShmFormat::Argb8888, &[]).unwrap();
        assert_eq!(
            img.copy_from_shm(&edited, 0, 40, 64, 160, ShmFormat::Argb8888, &[Rect { x: 0, y: 30, w: 40, h: 10 }]),
            Some(vec![])
        );
    }

    fn apply(frame: &[EncodedRect], tab: &mut [u8], width: u32) {
        let w = width as usize;
        for r in frame {
            let (x, y, rw, rh) = (r.rect.x as usize, r.rect.y as usize, r.rect.w as usize, r.rect.h as usize);
            let px: Vec<u8> = match r.encoding {
                ENC_COPY => {
                    let sx = u32::from_le_bytes(r.data[0..4].try_into().unwrap()) as usize;
                    let sy = u32::from_le_bytes(r.data[4..8].try_into().unwrap()) as usize;
                    let at = |row: usize| ((sy + row) * w + sx) * 4;
                    (0..rh).flat_map(|row| tab[at(row)..at(row) + rw * 4].to_vec()).collect()
                }
                ENC_DEFLATE_RGBA => {
                    let mut raw = Vec::new();
                    flate2::read::ZlibDecoder::new(&r.data[..]).read_to_end(&mut raw).unwrap();
                    raw
                }
                e => panic!("encoding {e} in a deflate test"),
            };
            for row in 0..rh {
                tab[((y + row) * w + x) * 4..((y + row) * w + x + rw) * 4]
                    .copy_from_slice(&px[row * rw * 4..(row + 1) * rw * 4]);
            }
        }
    }

    fn page(w: u32, h: u32, top: u32) -> Vec<u8> {
        bgra_pool(w, h, w as usize * 4, move |x, y| [(y + top) as u8, ((y + top) >> 8) as u8, x as u8, 255])
    }

    fn redraw(c: &mut Canvas, img: &mut SurfaceImage, pool: &[u8], w: u32, h: u32) -> Vec<EncodedRect> {
        let all = [Rect { x: 0, y: 0, w, h }];
        for r in img.copy_from_shm(pool, 0, w, h, w as usize * 4, ShmFormat::Argb8888, &all).unwrap() {
            c.damage(r.x as i32, r.y as i32, r.w, r.h);
        }
        c.take_frame(&[Layer::at(0, 0, img)], Encoding::Deflate, Lossy::Jpeg)
    }

    #[test]
    fn a_scroll_goes_as_a_move_of_the_tabs_pixels_and_the_new_rows() {
        let (w, h) = (32, 100);
        let mut img = SurfaceImage::default();
        img.copy_from_shm(&page(w, h, 0), 0, w, h, w as usize * 4, ShmFormat::Argb8888, &[]).unwrap();
        let mut c = Canvas::default();
        c.resize(w, h);
        c.copies = true;
        let mut tab = vec![0u8; (w * h * 4) as usize];
        let first = c.take_frame(&[Layer::at(0, 0, &img)], Encoding::Deflate, Lossy::Jpeg);
        assert!(first.iter().all(|r| r.encoding == ENC_DEFLATE_RGBA));
        apply(&first, &mut tab, w);

        let frame = redraw(&mut c, &mut img, &page(w, h, 6), w, h);
        assert_eq!(frame[0].encoding, ENC_COPY);
        assert_eq!(frame[0].rect, Rect { x: 0, y: 0, w, h: h - 6 });
        assert_eq!(frame[0].data, [0, 0, 0, 0, 6, 0, 0, 0]);
        let sent: u32 = frame[1..].iter().map(|r| r.rect.w * r.rect.h).sum();
        assert_eq!(sent, w * 6);
        apply(&frame, &mut tab, w);
        assert_eq!(tab, c.rgba);

        let frame = redraw(&mut c, &mut img, &page(w, h, 0), w, h);
        assert_eq!(frame[0].encoding, ENC_COPY);
        assert_eq!(frame[0].rect, Rect { x: 0, y: 6, w, h: h - 6 });
        assert_eq!(frame[0].data, [0, 0, 0, 0, 0, 0, 0, 0]);
        apply(&frame, &mut tab, w);
        assert_eq!(tab, c.rgba);
    }

    #[test]
    fn a_marker_over_a_scrolled_page_splits_the_move_in_two() {
        let (w, h) = (32, 120);
        let marked = |top: u32, at: u32| {
            bgra_pool(w, h, w as usize * 4, move |x, y| {
                if (at..at + 6).contains(&y) && x > 24 {
                    [255, 255, 255, 255]
                } else {
                    [(y + top) as u8, ((y + top) >> 8) as u8, x as u8, 255]
                }
            })
        };
        let mut img = SurfaceImage::default();
        img.copy_from_shm(&marked(0, 20), 0, w, h, w as usize * 4, ShmFormat::Argb8888, &[]).unwrap();
        let mut c = Canvas::default();
        c.resize(w, h);
        c.copies = true;
        let mut tab = vec![0u8; (w * h * 4) as usize];
        apply(&c.take_frame(&[Layer::at(0, 0, &img)], Encoding::Deflate, Lossy::Jpeg), &mut tab, w);
        for (top, at) in [(9, 50), (18, 70), (6, 40), (0, 30)] {
            let frame = redraw(&mut c, &mut img, &marked(top, at), w, h);
            let copies = frame.iter().filter(|r| r.encoding == ENC_COPY).count();
            assert!(copies >= 2, "top {top}: {copies} copies");
            apply(&frame, &mut tab, w);
            assert_eq!(tab, c.rgba, "top {top}");
        }
    }

    #[test]
    fn nothing_moves_for_a_tab_that_cant_or_after_a_redraw_of_everything() {
        let (w, h) = (32, 100);
        let mut img = SurfaceImage::default();
        img.copy_from_shm(&page(w, h, 0), 0, w, h, w as usize * 4, ShmFormat::Argb8888, &[]).unwrap();
        let mut c = Canvas::default();
        c.resize(w, h);
        c.take_frame(&[Layer::at(0, 0, &img)], Encoding::Deflate, Lossy::Jpeg);
        let frame = redraw(&mut c, &mut img, &page(w, h, 6), w, h);
        assert!(frame.iter().all(|r| r.encoding != ENC_COPY));
        c.copies = true;
        c.send_whole();
        let frame = redraw(&mut c, &mut img, &page(w, h, 12), w, h);
        assert!(frame.iter().all(|r| r.encoding != ENC_COPY));
        let frame = redraw(&mut c, &mut img, &page(w, h, 18), w, h);
        assert_eq!(frame[0].encoding, ENC_COPY);
        c.damage_all();
        let frame = redraw(&mut c, &mut img, &page(w, h, 24), w, h);
        assert_eq!(frame[0].encoding, ENC_COPY);
    }

    #[test]
    fn rows_that_look_alike_or_change_in_place_are_not_moved() {
        let (w, h) = (32, 100);
        let stripes = |top: u32| bgra_pool(w, h, w as usize * 4, move |_, y| [((y + top) / 20 * 40) as u8, 0, 0, 255]);
        let mut img = SurfaceImage::default();
        img.copy_from_shm(&stripes(0), 0, w, h, w as usize * 4, ShmFormat::Argb8888, &[]).unwrap();
        let mut c = Canvas::default();
        c.resize(w, h);
        c.copies = true;
        let mut tab = vec![0u8; (w * h * 4) as usize];
        apply(&c.take_frame(&[Layer::at(0, 0, &img)], Encoding::Deflate, Lossy::Jpeg), &mut tab, w);
        let frame = redraw(&mut c, &mut img, &stripes(7), w, h);
        assert!(frame.iter().all(|r| r.encoding != ENC_COPY));
        apply(&frame, &mut tab, w);
        assert_eq!(tab, c.rgba);
        let other = bgra_pool(w, h, w as usize * 4, |x, y| [x as u8, y as u8, 200, 255]);
        let frame = redraw(&mut c, &mut img, &other, w, h);
        assert!(frame.iter().all(|r| r.encoding != ENC_COPY));
        apply(&frame, &mut tab, w);
        assert_eq!(tab, c.rgba);
    }

    #[test]
    fn a_short_pool_is_refused() {
        let mut img = SurfaceImage::default();
        assert!(img
            .copy_from_shm(&[0; 10], 0, 4, 3, 16, ShmFormat::Argb8888, &[])
            .is_none());
    }

    #[test]
    fn damage_is_clipped_merged_and_collapsed() {
        assert_eq!(clip_signed(-5, -5, 10, 10, 4, 4), Some(Rect { x: 0, y: 0, w: 4, h: 4 }));
        assert_eq!(clip_signed(10, 10, 10, 10, 4, 4), None);
        assert_eq!(
            clip_signed(0, 0, i32::MAX, i32::MAX, 4, 4),
            Some(Rect { x: 0, y: 0, w: 4, h: 4 })
        );

        let pool = bgra_pool(64, 64, 256, |_, _| [0, 0, 0, 255]);
        let (img, mut c) = one_layer(&pool, 64, 64, 256);
        c.take_frame(&[Layer::at(0, 0, &img)], Encoding::Deflate, Lossy::Jpeg);
        c.damage(0, 0, 10, 10);
        c.damage(2, 2, 2, 2);
        assert_eq!(c.damage.len(), 1);
        for i in 0..20 {
            c.damage(i * 3, i * 3, 1, 1);
        }
        assert_eq!(c.damage.len(), 1);
        assert_eq!(
            c.damage[0],
            Rect {
                x: 0,
                y: 0,
                w: 58,
                h: 58
            }
        );
        c.take_frame(&[Layer::at(0, 0, &img)], Encoding::Deflate, Lossy::Jpeg);
        c.damage(-10, 60, 20, 20);
        assert_eq!(
            c.damage,
            vec![Rect {
                x: 0,
                y: 60,
                w: 10,
                h: 4
            }]
        );
    }

    #[test]
    fn subsurfaces_are_composed_over_the_root_in_order_and_clipped() {
        let root_pool = bgra_pool(4, 4, 16, |_, _| [255, 0, 0, 255]);
        let red_pool = bgra_pool(2, 2, 8, |_, _| [0, 0, 255, 255]);
        let veil_pool = bgra_pool(1, 1, 4, |_, _| [128, 128, 128, 128]);
        let (root, mut c) = one_layer(&root_pool, 4, 4, 16);
        let mut red = SurfaceImage::default();
        red.copy_from_shm(&red_pool, 0, 2, 2, 8, ShmFormat::Argb8888, &[])
            .unwrap();
        let mut veil = SurfaceImage::default();
        veil.copy_from_shm(&veil_pool, 0, 1, 1, 4, ShmFormat::Argb8888, &[])
            .unwrap();
        let layers = [
            Layer::at(0, 0, &root),
            Layer::at(3, 3, &red),
            Layer::at(0, 0, &veil),
        ];
        let frame = c.take_frame(&layers, Encoding::Deflate, Lossy::Jpeg);
        let mut raw = Vec::new();
        flate2::read::ZlibDecoder::new(&frame[0].data[..])
            .read_to_end(&mut raw)
            .unwrap();
        let px = |x: usize, y: usize| &raw[(y * 4 + x) * 4..(y * 4 + x) * 4 + 4];
        assert_eq!(px(1, 1), &[0, 0, 255, 255]);
        assert_eq!(px(3, 3), &[255, 0, 0, 255]);
        assert_eq!(px(0, 0), &[128, 128, 255, 255]);
    }

    #[test]
    fn a_surface_at_a_lower_scale_than_its_window_is_drawn_larger() {
        let checker = bgra_pool(2, 2, 8, |x, y| if (x + y) % 2 == 0 { [0, 0, 255, 255] } else { [255, 0, 0, 255] });
        let mut img = SurfaceImage::default();
        img.copy_from_shm(&checker, 0, 2, 2, 8, ShmFormat::Argb8888, &[]).unwrap();
        let mut c = Canvas::default();
        c.resize(4, 4);
        let frame = c.take_frame(&[Layer { x: 0, y: 0, width: 4, height: 4, image: &img }], Encoding::Deflate, Lossy::Jpeg);
        let mut raw = Vec::new();
        flate2::read::ZlibDecoder::new(&frame[0].data[..]).read_to_end(&mut raw).unwrap();
        let red = |x: usize, y: usize| raw[(y * 4 + x) * 4] == 255;
        for (x, y) in [(0, 0), (1, 0), (0, 1), (1, 1), (2, 2), (3, 3)] {
            assert!(red(x, y), "({x}, {y}) is red");
        }
        for (x, y) in [(2, 0), (3, 1), (0, 2), (1, 3)] {
            assert!(!red(x, y), "({x}, {y}) is blue");
        }
    }

    #[test]
    fn the_output_scale_is_the_ratios_ceiling() {
        for (ratio, scale) in [
            (1.0, 1),
            (0.5, 1),
            (f64::NAN, 1),
            (1.000_000_1, 1),
            (1.1, 2),
            (1.25, 2),
            (1.5, 2),
            (2.0, 2),
            (2.000_001, 2),
            (2.625, 2),
            (3.5, 2),
            (8.0, MAX_SCALE),
        ] {
            assert_eq!(output_scale(ratio), scale, "ratio {ratio}");
        }
    }

    #[test]
    fn a_surfaces_size_is_its_buffer_over_its_scale_or_its_viewport() {
        assert_eq!(surface_size((200, 100), 1, None), (200, 100));
        assert_eq!(surface_size((200, 100), 2, None), (100, 50));
        assert_eq!(surface_size((200, 100), 0, None), (200, 100));
        assert_eq!(surface_size((1, 1), 2, None), (1, 1));
        assert_eq!(surface_size((200, 100), 1, Some((100, 50))), (100, 50));
        assert_eq!(surface_size((200, 100), 2, Some((0, 50))), (100, 50));
    }

    #[test]
    fn a_windows_scale_is_its_root_buffer_over_its_surface() {
        assert_eq!(window_scale(640, 640), 1);
        assert_eq!(window_scale(1280, 640), 2);
        assert_eq!(window_scale(1921, 640), MAX_SCALE);
        assert_eq!(window_scale(9000, 640), MAX_SCALE);
        assert_eq!(window_scale(640, 0), 1);
    }

    #[test]
    fn a_stretched_roots_window_has_the_screens_scale() {
        let root = |pixels: (u32, u32), size: (u32, u32)| SurfaceImage {
            width: pixels.0,
            height: pixels.1,
            surface_width: size.0,
            surface_height: size.1,
            ..SurfaceImage::default()
        };
        assert_eq!(root_scale(&root((1, 1), (640, 360)), 2), 2);
        assert_eq!(root_scale(&root((1, 1), (640, 360)), 1), 1);
        assert_eq!(root_scale(&root((640, 1), (640, 360)), 2), 2);
        assert_eq!(root_scale(&root((640, 360), (640, 360)), 2), 1);
        assert_eq!(root_scale(&root((1280, 720), (640, 360)), 1), 2);
    }

    #[test]
    fn a_crop_takes_every_pixel_it_touches_and_none_outside_the_buffer() {
        let part = |source: [f64; 4], scale: i32| {
            Crop::new(Some(source), scale, (100, 50)).pixels((100, 50))
        };
        assert_eq!(
            Crop::new(None, 2, (100, 50)).pixels((100, 50)),
            Some(Rect {
                x: 0,
                y: 0,
                w: 100,
                h: 50
            })
        );
        assert_eq!(
            part([10.0, 5.0, 20.0, 10.0], 1),
            Some(Rect {
                x: 10,
                y: 5,
                w: 20,
                h: 10
            })
        );
        assert_eq!(
            part([10.0, 5.0, 20.0, 10.0], 2),
            Some(Rect {
                x: 20,
                y: 10,
                w: 40,
                h: 20
            })
        );
        assert_eq!(
            part([10.5, 5.25, 20.0, 10.0], 1),
            Some(Rect {
                x: 10,
                y: 5,
                w: 21,
                h: 11
            })
        );
        assert_eq!(
            part([10.5, 5.5, 20.0, 10.0], 2),
            Some(Rect {
                x: 21,
                y: 11,
                w: 40,
                h: 20
            })
        );
        assert_eq!(
            part([90.0, 40.0, 20.0, 20.0], 1),
            Some(Rect {
                x: 90,
                y: 40,
                w: 10,
                h: 10
            })
        );
        assert_eq!(part([100.0, 0.0, 20.0, 20.0], 1), None);
    }

    #[test]
    fn a_place_on_a_cropped_surface_is_found_in_its_buffer() {
        let at = |x, y, w, h| Rect { x, y, w, h };
        let crop = Crop::new(Some([10.5, 0.0, 10.0, 20.0]), 1, (100, 50));
        assert_eq!(crop.under(at(0, 0, 10, 20), (10, 20)), at(10, 0, 11, 20));
        assert_eq!(crop.under(at(3, 4, 1, 1), (10, 20)), at(13, 4, 2, 1));
        assert_eq!(crop.under(at(4, 4, 2, 2), (20, 40)), at(12, 2, 2, 1));
        let whole = Crop::new(None, 1, (4, 4));
        assert_eq!(whole.under(at(1, 1, 1, 1), (3, 3)), at(1, 1, 2, 2));
    }

    #[test]
    fn rectangles_map_between_scales_grown_to_whole_pixels() {
        let r = Rect { x: 1, y: 1, w: 1, h: 1 };
        assert_eq!(map_rect(r, (10, 10), (10, 10)), r);
        assert_eq!(map_rect(r, (10, 10), (20, 20)), Rect { x: 2, y: 2, w: 2, h: 2 });
        assert_eq!(map_rect(r, (3, 3), (4, 4)), Rect { x: 1, y: 1, w: 2, h: 2 });
        assert_eq!(map_rect(Rect { x: 2, y: 2, w: 2, h: 2 }, (20, 20), (10, 10)), r);
    }


    fn video_window(alpha: u8) -> (SurfaceImage, Canvas) {
        let pool = bgra_pool(640, 480, 640 * 4, |x, y| [(x * 7) as u8, (y * 3) as u8, (x ^ y) as u8, alpha]);
        let (img, mut c) = one_layer(&pool, 640, 480, 640 * 4);
        c.tick();
        let first = c.take_frame(&[Layer::at(0, 0, &img)], Encoding::Webp, Lossy::Jpeg);
        assert!(first.iter().all(|r| r.encoding == ENC_WEBP_LOSSLESS));
        (img, c)
    }

    const VIDEO: Rect = Rect { x: 80, y: 60, w: 480, h: 270 };

    fn frame(c: &mut Canvas, img: &SurfaceImage, damage: &[Rect]) -> Vec<EncodedRect> {
        frame_as(c, img, damage, Lossy::Jpeg)
    }

    fn frame_as(c: &mut Canvas, img: &SurfaceImage, damage: &[Rect], how: Lossy) -> Vec<EncodedRect> {
        c.tick();
        for r in damage {
            c.damage(r.x as i32, r.y as i32, r.w, r.h);
        }
        c.take_frame(&[Layer::at(0, 0, img)], Encoding::Webp, how)
    }

    fn vp8_frame(c: &mut Canvas, img: &SurfaceImage, damage: &[Rect]) -> Vec<EncodedRect> {
        frame_as(c, img, damage, Lossy::Vp8)
    }

    fn keyframe(r: &EncodedRect) -> bool {
        r.encoding == ENC_VP8 && crate::video::is_keyframe(&r.data)
    }

    fn encodings(frame: &[EncodedRect]) -> Vec<u8> {
        frame.iter().map(|r| r.encoding).collect()
    }

    #[test]
    fn a_window_that_isnt_playing_anything_stays_lossless_byte_for_byte() {
        let (img, mut c) = video_window(255);
        for _ in 0..12 {
            let f = frame(&mut c, &img, &[Rect { x: 10, y: 400, w: 300, h: 18 }]);
            assert_eq!(encodings(&f), [ENC_WEBP_LOSSLESS]);
            assert_eq!(f[0].data, webp_lossless(&c.extract(f[0].rect), f[0].rect.w, f[0].rect.h));
        }
        for i in 0..12 {
            let damage = if i % 4 == 0 { vec![VIDEO] } else { vec![] };
            for r in frame(&mut c, &img, &damage) {
                assert_eq!(r.encoding, ENC_WEBP_LOSSLESS);
            }
        }
        for _ in 0..20 {
            assert!(frame(&mut c, &img, &[]).is_empty());
        }
    }

    #[test]
    fn a_large_region_redrawn_on_most_frames_goes_lossy() {
        let (img, mut c) = video_window(255);
        let sent: Vec<Vec<u8>> = (0..8).map(|_| encodings(&frame(&mut c, &img, &[VIDEO]))).collect();
        assert_eq!(sent[..5], vec![vec![ENC_WEBP_LOSSLESS]; 5]);
        assert_eq!(sent[5..], vec![vec![ENC_JPEG]; 3]);
        let f = frame(&mut c, &img, &[VIDEO]);
        assert_eq!(f[0].rect, VIDEO);
        assert_eq!(&f[0].data[..2], &[0xff, 0xd8], "a JPEG");
        let lossless = webp_lossless(&c.extract(VIDEO), VIDEO.w, VIDEO.h);
        assert!(f[0].data.len() < lossless.len());
    }

    #[test]
    fn text_beside_a_video_stays_lossless() {
        let (img, mut c) = video_window(255);
        for _ in 0..6 {
            frame(&mut c, &img, &[VIDEO]);
        }
        let merged = Rect { x: 0, y: 40, w: 640, h: 330 };
        let f = frame(&mut c, &img, &[merged]);
        let jpeg: Vec<Rect> = f.iter().filter(|r| r.encoding == ENC_JPEG).map(|r| r.rect).collect();
        assert_eq!(jpeg, [VIDEO]);
        let rest: u64 = f.iter().filter(|r| r.encoding == ENC_WEBP_LOSSLESS).map(|r| area(r.rect)).sum();
        assert_eq!(rest + area(VIDEO), area(merged));
        assert!(f.iter().filter(|r| r.encoding != ENC_JPEG).all(|r| intersect(r.rect, VIDEO).is_none()));
    }

    #[test]
    fn a_region_that_stops_changing_is_sent_once_more_lossless() {
        let (img, mut c) = video_window(255);
        for _ in 0..8 {
            frame(&mut c, &img, &[VIDEO]);
        }
        for _ in 0..LOSSY_SETTLE_TICKS - 1 {
            assert!(frame(&mut c, &img, &[]).is_empty());
        }
        let sharp = frame(&mut c, &img, &[]);
        assert_eq!(encodings(&sharp), [ENC_WEBP_LOSSLESS]);
        assert_eq!(sharp[0].rect, VIDEO);
        assert_eq!(sharp[0].data, webp_lossless(&c.extract(VIDEO), VIDEO.w, VIDEO.h));
        for _ in 0..20 {
            assert!(frame(&mut c, &img, &[]).is_empty());
        }
        assert_eq!(encodings(&frame(&mut c, &img, &[VIDEO])), [ENC_WEBP_LOSSLESS]);
    }

    #[test]
    fn a_region_with_transparency_or_on_deflate_stays_lossless() {
        let (img, mut c) = video_window(200);
        for _ in 0..10 {
            assert_eq!(encodings(&frame(&mut c, &img, &[VIDEO])), [ENC_WEBP_LOSSLESS]);
        }
        let pool = bgra_pool(640, 480, 640 * 4, |_, _| [1, 2, 3, 255]);
        let (img, mut c) = one_layer(&pool, 640, 480, 640 * 4);
        for _ in 0..10 {
            c.tick();
            c.damage(VIDEO.x as i32, VIDEO.y as i32, VIDEO.w, VIDEO.h);
            let f = c.take_frame(&[Layer::at(0, 0, &img)], Encoding::Deflate, Lossy::Jpeg);
            assert!(f.iter().all(|r| r.encoding == ENC_DEFLATE_RGBA));
        }
    }

    #[test]
    fn a_video_region_goes_as_a_vp8_stream_for_a_tab_that_decodes_it() {
        let (img, mut c) = video_window(255);
        let sent: Vec<Vec<u8>> = (0..5).map(|_| encodings(&vp8_frame(&mut c, &img, &[VIDEO]))).collect();
        assert_eq!(sent, vec![vec![ENC_WEBP_LOSSLESS]; 5], "lossless until it has changed in six of eight");
        let first = vp8_frame(&mut c, &img, &[VIDEO]);
        assert_eq!(encodings(&first), [ENC_VP8]);
        assert_eq!(first[0].rect, VIDEO);
        assert!(keyframe(&first[0]), "a stream starts with a keyframe");
        for _ in 0..4 {
            let next = vp8_frame(&mut c, &img, &[VIDEO]);
            assert_eq!(encodings(&next), [ENC_VP8]);
            assert!(!keyframe(&next[0]), "then deltas");
        }
    }

    fn said_video(alpha: u8) -> (SurfaceImage, Canvas) {
        let (mut img, c) = video_window(alpha);
        img.says_video = true;
        (img, c)
    }

    #[test]
    fn a_video_its_app_names_goes_lossy_at_its_second_change_in_a_row() {
        let (img, mut c) = said_video(255);
        let words = Rect {
            x: 0,
            y: 400,
            w: 300,
            h: 18,
        };
        assert_eq!(
            encodings(&vp8_frame(&mut c, &img, &[VIDEO])),
            [ENC_WEBP_LOSSLESS]
        );
        assert_eq!(
            encodings(&vp8_frame(&mut c, &img, &[words])),
            [ENC_WEBP_LOSSLESS]
        );
        assert_eq!(
            encodings(&vp8_frame(&mut c, &img, &[VIDEO])),
            [ENC_WEBP_LOSSLESS],
            "not in a row"
        );
        let second = vp8_frame(&mut c, &img, &[VIDEO]);
        assert!(keyframe(&second[0]));
        // It stays a video while other parts of the window change between its pictures.
        assert_eq!(
            encodings(&vp8_frame(&mut c, &img, &[words])),
            [ENC_WEBP_LOSSLESS]
        );
        assert_eq!(encodings(&vp8_frame(&mut c, &img, &[VIDEO])), [ENC_VP8]);
    }

    #[test]
    fn a_picture_the_host_sends_whole_by_itself_is_no_change_of_a_named_video() {
        let (img, mut c) = said_video(255);
        let whole = Rect {
            x: 0,
            y: 0,
            w: 640,
            h: 480,
        };
        c.send_whole();
        assert_eq!(
            encodings(&vp8_frame(&mut c, &img, &[])),
            [ENC_WEBP_LOSSLESS]
        );
        assert_eq!(
            encodings(&vp8_frame(&mut c, &img, &[whole])),
            [ENC_WEBP_LOSSLESS]
        );
        assert_eq!(encodings(&vp8_frame(&mut c, &img, &[whole])), [ENC_VP8]);
    }

    #[test]
    fn a_named_video_still_has_to_be_large_and_opaque_and_ends_sharp() {
        let (img, mut c) = said_video(200);
        for _ in 0..5 {
            assert_eq!(
                encodings(&vp8_frame(&mut c, &img, &[VIDEO])),
                [ENC_WEBP_LOSSLESS]
            );
        }
        let (img, mut c) = said_video(255);
        for _ in 0..5 {
            let small = Rect {
                w: 239,
                h: 135,
                ..VIDEO
            };
            assert_eq!(
                encodings(&vp8_frame(&mut c, &img, &[small])),
                [ENC_WEBP_LOSSLESS]
            );
        }
        for _ in 0..3 {
            vp8_frame(&mut c, &img, &[VIDEO]);
        }
        for _ in 0..LOSSY_SETTLE_TICKS - 1 {
            assert!(vp8_frame(&mut c, &img, &[]).is_empty());
        }
        assert_eq!(
            encodings(&vp8_frame(&mut c, &img, &[])),
            [ENC_WEBP_LOSSLESS]
        );
    }

    #[test]
    fn only_what_lies_on_the_surface_that_says_video_counts_sooner() {
        let (page, mut c) = video_window(255);
        let pool = bgra_pool(480, 270, 480 * 4, |x, y| [x as u8, y as u8, 9, 255]);
        let mut video = SurfaceImage::default();
        video
            .copy_from_shm(&pool, 0, 480, 270, 480 * 4, ShmFormat::Argb8888, &[])
            .unwrap();
        video.says_video = true;
        let mut draw = |damage: Rect| {
            c.tick();
            c.damage(damage.x as i32, damage.y as i32, damage.w, damage.h);
            let layers = [
                Layer::at(0, 0, &page),
                Layer::at(VIDEO.x as i32, VIDEO.y as i32, &video),
            ];
            encodings(&c.take_frame(&layers, Encoding::Webp, Lossy::Vp8))
        };
        let beside = Rect { x: 60, ..VIDEO };
        assert_eq!(
            [draw(beside), draw(beside), draw(beside)],
            [[ENC_WEBP_LOSSLESS]; 3]
        );
        assert_eq!(draw(VIDEO), [ENC_VP8]);
    }

    #[test]
    fn text_beside_a_vp8_video_stays_lossless() {
        let (img, mut c) = video_window(255);
        for _ in 0..6 {
            vp8_frame(&mut c, &img, &[VIDEO]);
        }
        let merged = Rect { x: 0, y: 40, w: 640, h: 330 };
        let f = vp8_frame(&mut c, &img, &[merged]);
        assert_eq!(f[0].encoding, ENC_VP8);
        assert_eq!(f[0].rect, VIDEO);
        let rest: u64 = f[1..].iter().map(|r| {
            assert_eq!(r.encoding, ENC_WEBP_LOSSLESS);
            assert!(intersect(r.rect, VIDEO).is_none());
            area(r.rect)
        }).sum();
        assert_eq!(rest + area(VIDEO), area(merged));
    }

    #[test]
    fn a_paused_vp8_video_ends_sharp_and_plays_again_from_a_keyframe() {
        let (img, mut c) = video_window(255);
        for _ in 0..8 {
            vp8_frame(&mut c, &img, &[VIDEO]);
        }
        for _ in 0..LOSSY_SETTLE_TICKS - 1 {
            assert!(vp8_frame(&mut c, &img, &[]).is_empty());
        }
        let sharp = vp8_frame(&mut c, &img, &[]);
        assert_eq!(encodings(&sharp), [ENC_WEBP_LOSSLESS]);
        assert_eq!(sharp[0].data, webp_lossless(&c.extract(VIDEO), VIDEO.w, VIDEO.h));
        let again: Vec<EncodedRect> = (0..6).flat_map(|_| vp8_frame(&mut c, &img, &[VIDEO])).collect();
        let video: Vec<&EncodedRect> = again.iter().filter(|r| r.encoding == ENC_VP8).collect();
        assert!(!video.is_empty());
        assert!(keyframe(video[0]), "the new play starts with a keyframe");
    }

    #[test]
    fn a_moved_or_resized_vp8_region_restarts_with_a_keyframe() {
        let (img, mut c) = video_window(255);
        for _ in 0..7 {
            vp8_frame(&mut c, &img, &[VIDEO]);
        }
        let moved = Rect { x: 100, y: 80, ..VIDEO };
        let f = vp8_frame(&mut c, &img, &[moved]);
        let video = f.iter().find(|r| r.encoding == ENC_VP8).expect("still video");
        assert_eq!(video.rect, moved);
        assert!(keyframe(video));
        assert!(!keyframe(&vp8_frame(&mut c, &img, &[moved])[0]));
        let grown = Rect { w: 520, h: 300, ..moved };
        let f = vp8_frame(&mut c, &img, &[grown]);
        assert_eq!(f[0].rect, grown);
        assert!(keyframe(&f[0]));
    }

    #[test]
    fn an_odd_sized_vp8_region_sends_its_last_row_and_column_lossless() {
        let (img, mut c) = video_window(255);
        let odd = Rect { w: 481, h: 271, ..VIDEO };
        let f: Vec<EncodedRect> = (0..7).map(|_| vp8_frame(&mut c, &img, &[odd])).last().unwrap();
        assert_eq!(f[0].rect, VIDEO, "rounded down to an even size");
        assert_eq!(f[0].encoding, ENC_VP8);
        let rest: u64 = f[1..].iter().map(|r| area(r.rect)).sum();
        assert_eq!(rest + area(VIDEO), area(odd));
        assert!(f[1..].iter().all(|r| r.encoding == ENC_WEBP_LOSSLESS));
    }

    #[test]
    fn a_restarted_vp8_stream_resends_its_region_from_a_keyframe() {
        let (img, mut c) = video_window(255);
        for _ in 0..8 {
            vp8_frame(&mut c, &img, &[VIDEO]);
        }
        c.restart_video();
        let f = vp8_frame(&mut c, &img, &[]);
        assert_eq!(f[0].rect, VIDEO);
        assert!(keyframe(&f[0]));
    }

    #[test]
    fn a_tab_without_vp8_still_gets_jpeg() {
        let (img, mut c) = video_window(255);
        let f: Vec<EncodedRect> = (0..7).map(|_| frame(&mut c, &img, &[VIDEO])).last().unwrap();
        assert_eq!(encodings(&f), [ENC_JPEG]);
    }

    #[test]
    fn subtracting_a_rectangle_leaves_the_rest_whole() {
        let outer = Rect { x: 0, y: 0, w: 100, h: 50 };
        let inner = Rect { x: 20, y: 10, w: 30, h: 20 };
        let parts = subtract(outer, inner);
        assert_eq!(parts.iter().map(|r| area(*r)).sum::<u64>() + area(inner), area(outer));
        for (i, a) in parts.iter().enumerate() {
            assert!(intersect(*a, inner).is_none());
            for b in &parts[i + 1..] {
                assert!(intersect(*a, *b).is_none());
            }
        }
        assert!(subtract(outer, outer).is_empty());
    }
}
