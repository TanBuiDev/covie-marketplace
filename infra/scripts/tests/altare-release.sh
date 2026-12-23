#!/bin/bash
# Test replacement and rollback with no live services, database or network.
set -euo pipefail
script=${1:-infra/scripts/altare-release.sh}
helper=$(dirname "$script")/altare_space.py
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
sed "s|^cd /opt/covie$|cd '$tmp'|" "$script" > "$tmp/run"
grep -Fxq "cd '$tmp'" "$tmp/run"
cp "$helper" "$tmp/altare_space.py"
cd "$tmp"
mkdir -p secrets web-v2 mock candidate/public candidate/.next/static
touch secrets/google
echo original > web-v2/server.js
echo changed > candidate/server.js
echo offline > candidate/public/sw.js
printf '#!/bin/sh\nexit 0\n' > ctl
cat >mock/curl <<'MOCK'
#!/bin/sh
case "$*" in
  *status*) echo '{"configured":true}' ;;
  *catalog*) echo '{"page":{"items":[{}]}}' ;;
  *health*) test "$FAIL" = 0 ;;
esac
MOCK
chmod +x ctl mock/curl
export PATH="$tmp/mock:$PATH"
jar=covie-api-0.1.0-SNAPSHOT.jar
python3 - "$jar" <<'PY'
import sys,zipfile
for name,content in [(sys.argv[1],b"test\r\n"),("build",b"test\n"),("invalid",b"modified\n")]:
    with zipfile.ZipFile(name,"w") as f:
        f.writestr("BOOT-INF/classes/db/migration/future/V050__fixture.sql",content)
PY
cp "$jar" original
for mode in quota-hold invalid rollback success; do
    id=$(printf %s "$mode" | sha1sum | cut -c1-40)
    dir=releases/$id
    mkdir -p "$dir"
    cp build "$dir/api.jar"
    if [[ $mode == invalid ]]; then cp invalid "$dir/api.jar"; fi
    tar czf "$dir/web.tgz" -C candidate .
    (cd "$dir" && sha256sum api.jar web.tgz > SHA256SUMS)
    if [[ $mode == quota-hold ]]; then
        touch require-app-quota
        if FAIL=0 bash run "$id"; then exit 1; fi
        cmp original "$jar"
        grep -Fxq original web-v2/server.js
        test ! -e "$dir/prior.jar"; test ! -d "$dir/candidate"; test ! -e active-demo
        rm -- require-app-quota
    elif [[ $mode == success ]]; then
        FAIL=0 bash run "$id"
        cmp build "$jar"
        grep -Fxq "$id" active-demo
        grep -Fxq changed web-v2/server.js
    else
        if FAIL=1 bash run "$id"; then exit 1; fi
        cmp original "$jar"
        grep -Fxq original web-v2/server.js
        test ! -e active-demo
        if [[ $mode == rollback ]]; then test -e "$dir/failed-web"; else test ! -e "$dir/prior.jar"; fi
    fi
    echo "PASS $mode"
done
