[ -n "$BASH_VERSION" ] || return 0
[ "$TERM_PROGRAM" = imbatranim ] || return 0
case $- in *i*) ;; *) return 0 ;; esac
[ -z "$__imbatranim_marks" ] || return 0
__imbatranim_marks=1

__imbatranim_urlencode() {
	local LC_ALL=C s=$1 out= c i n
	for ((i = 0; i < ${#s}; i++)); do
		c=${s:i:1}
		case $c in
		[A-Za-z0-9._~/-]) out+=$c ;;
		*)
			printf -v n '%d' "'$c"
			((n &= 255))
			printf -v c '%%%02X' "$n"
			out+=$c
			;;
		esac
	done
	printf '%s' "$out"
}

__imbatranim_prompt() {
	local status=${__imbatranim_status:-$?}
	__imbatranim_status=
	[ -z "$__imbatranim_prompted" ] || printf '\e]133;D;%s\a' "$status"
	__imbatranim_prompted=1
	printf '\e]133;A\a'
	printf '\e]7;file://%s%s\a' "$(__imbatranim_urlencode "$HOSTNAME")" "$(__imbatranim_urlencode "$PWD")"
	local LC_ALL=C title=$PWD
	[ -z "$HOME" ] || [[ $title != "$HOME"* ]] || title="~${title#"$HOME"}"
	printf '\e]2;%s\a' "${title//[[:cntrl:]]/?}"
	[[ $PS1 == *'133;B'* ]] || PS1+='\[\e]133;B\a\]'
}

PROMPT_COMMAND=('__imbatranim_status=$?' "${PROMPT_COMMAND[@]}" __imbatranim_prompt)
PS1+='\[\e]133;B\a\]'
PS0+='\e]133;C\a'
