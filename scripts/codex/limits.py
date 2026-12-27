import subprocess,json,sys,threading
p=subprocess.Popen(['/root/codex-cli/node_modules/.bin/codex','app-server'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,text=True)
threading.Timer(30,p.kill).start()
def s(o): p.stdin.write(json.dumps(o)+'\n');p.stdin.flush()
s({"id":1,"method":"initialize","params":{"clientInfo":{"name":"limits-check","version":"1"}}})
for l in p.stdout:
    m=json.loads(l)
    if m.get('id')==1: s({"method":"initialized"}); s({"id":2,"method":"account/rateLimits/read"})
    if m.get('id')==2: print(json.dumps(m.get('result',m.get('error')))[:2500],flush=True); break
p.kill();import os;os._exit(0)
