# Sourced by /root/.profile inside the CoVie demo sandbox only.
# Altare starts /bin/bash -l with piped stdin. Skip SSH, -c and terminal logins.
if [ -n "${BASH_VERSION:-}" ] && [ -z "${SSH_CONNECTION:-}${SSH_CLIENT:-}${SSH_TTY:-}${BASH_EXECUTION_STRING:-}" ] &&
   [ -p /dev/stdin ] && [ -x /opt/covie/start ] && shopt -q login_shell; then
    (
        umask 077
        cd /opt/covie || exit 1
        flock -w 15 -o .startup.lock ./start </dev/null
    ) >>/opt/covie/logs/startup.log 2>&1 || printf '%s\n' 'CoVie startup failed. Check /opt/covie/logs/startup.log.' >&2
fi
