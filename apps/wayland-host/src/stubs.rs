use smithay::delegate_fractional_scale;
use smithay::delegate_viewporter;
use smithay::delegate_xdg_activation;
use smithay::reexports::wayland_server::protocol::wl_surface::WlSurface;
use smithay::reexports::wayland_server::DisplayHandle;
use smithay::wayland::compositor::with_states;
use smithay::wayland::fractional_scale::{with_fractional_scale, FractionalScaleHandler, FractionalScaleManagerState};
use smithay::wayland::viewporter::ViewporterState;
use smithay::wayland::xdg_activation::{
    XdgActivationHandler, XdgActivationState, XdgActivationToken, XdgActivationTokenData,
};

use crate::session::SessionState;

pub struct Stubs {
    pub activation: XdgActivationState,
    _viewporter: ViewporterState,
    _fractional_scale: FractionalScaleManagerState,
}

impl Stubs {
    pub fn new(dh: &DisplayHandle) -> Stubs {
        Stubs {
            activation: XdgActivationState::new::<SessionState>(dh),
            _viewporter: ViewporterState::new::<SessionState>(dh),
            _fractional_scale: FractionalScaleManagerState::new::<SessionState>(dh),
        }
    }
}

impl XdgActivationHandler for SessionState {
    fn activation_state(&mut self) -> &mut XdgActivationState {
        &mut self.stubs_mut().activation
    }

    fn request_activation(
        &mut self,
        _token: XdgActivationToken,
        _token_data: XdgActivationTokenData,
        surface: WlSurface,
    ) {
        self.ask_for_attention(&surface);
    }
}

impl FractionalScaleHandler for SessionState {
    fn new_fractional_scale(&mut self, surface: WlSurface) {
        let scale = self.scale() as f64;
        with_states(&surface, |states| {
            with_fractional_scale(states, |fs| fs.set_preferred_scale(scale))
        });
    }
}

delegate_xdg_activation!(SessionState);
delegate_viewporter!(SessionState);
delegate_fractional_scale!(SessionState);
