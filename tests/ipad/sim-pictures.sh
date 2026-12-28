#!/bin/sh
# Takes the small pictures out of a simulator run's log:  sh tests/ipad/sim-pictures.sh <log file> <folder>
mkdir -p "$2"
python3 - "$1" "$2" <<'P'
import sys, re, base64, os
name, buf = None, []
for line in open(sys.argv[1], encoding='utf-8', errors='replace'):
    t = re.sub(r'^\ufeff?[0-9T:.-]+Z ?', '', line).strip()
    if t.startswith('PIC-START '): name, buf = os.path.basename(t[10:]), []
    elif t == 'PIC-END' and name:
        try: open(os.path.join(sys.argv[2], name + '.jpg'), 'wb').write(base64.b64decode(''.join(buf))); print(name)
        except Exception as e: print('could not read', name, e)
        name = None
    elif name: buf.append(t)
P
