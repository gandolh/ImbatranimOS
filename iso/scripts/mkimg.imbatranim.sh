profile_imbatranim() {
	title="ImbatranimOS kiosk"
	desc="ImbatranimOS as a bare-metal kiosk appliance.
		Boots straight into fullscreen chromium showing the login.
		Runs entirely from RAM (diskless)."

	profile_base
	profile_abbrev="imb"
	image_name="imbatranimos"
	image_ext="iso"
	output_format="iso"
	arch="x86_64"

	kernel_flavors="lts"

	kernel_cmdline="modules=loop,squashfs,sd-mod,usb-storage quiet loglevel=3 console=tty1"
	syslinux_timeout="1"

	apks="alpine-base
		imbatranim-os"

	apkovl="genapkovl-imbatranim.sh"
	hostname="imbatranimos"
}
