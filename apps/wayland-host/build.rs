fn main() {
    println!("cargo:rerun-if-changed=csrc/vp8.c");
    cc::Build::new().file("csrc/vp8.c").compile("imbatranim_vp8");
    println!("cargo:rustc-link-lib=vpx");
}
