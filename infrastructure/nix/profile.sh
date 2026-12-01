if [ -n "${NIX_STATE_HOME:-}" ]; then
  case ":$PATH:" in
    *":$NIX_STATE_HOME/profile/bin:"*) ;;
    *) PATH="$NIX_STATE_HOME/profile/bin:$PATH" ;;
  esac
  export PATH
fi
