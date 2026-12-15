import csv, hmac, io, ipaddress, json, os, re, secrets, socket, threading, time, unicodedata, webbrowser
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit
import qrcode
from openpyxl import Workbook, load_workbook
ROOT=Path(__file__).resolve().parent
DATA=ROOT/'data'
DATA.mkdir(exist_ok=True)
LOCK=threading.RLock()
PIN=os.getenv('VOLUNTEER_PIN','001')
def norm_id(x):
    s=re.sub(r'[\s-]','',str(x))
    return s[:2]+'-'+s[2:7]+'-'+s[7:] if re.fullmatch(r'[0-9]{8}',s) else None
def norm_name(x):
    return ' '.join(unicodedata.normalize('NFKC',str(x)).casefold().split())
def load_roster():
    p=DATA/'participants.json'
    if p.exists():
        items=json.loads(p.read_text(encoding='utf-8-sig'))
    elif (ROOT/'All_Participants.xlsx').exists():
        wb=load_workbook(ROOT/'All_Participants.xlsx',read_only=True,data_only=True)
        items=[{'student_id':r[0],'name':r[1]} for r in wb.active.iter_rows(min_row=2,values_only=True)]
        wb.close()
    else:
        raise SystemExit('Copy data/participants.json or All_Participants.xlsx into this project first.')
    return {norm_id(x['student_id']):str(x['name']).strip() for x in items if norm_id(x.get('student_id')) and x.get('name') and str(x['name']).strip()}
ROSTER=load_roster()
P=DATA/'arrivals.json'
ARR=json.loads(P.read_text(encoding='utf-8')) if P.exists() else []
TOKENS={}
FAIL={}
def save(rows):
    tmp=P.with_suffix('.tmp')
    with tmp.open('w',encoding='utf-8') as f:
        json.dump(rows,f,ensure_ascii=False);f.flush();os.fsync(f.fileno())
    os.replace(tmp,P)
def urls(port):
    ips=set()
    try:
        with socket.socket(socket.AF_INET,socket.SOCK_DGRAM) as s:
            s.connect(('192.0.2.1',9));ips.add(s.getsockname()[0])
    except OSError: pass
    try: ips.update(socket.gethostbyname_ex(socket.gethostname())[2])
    except OSError: pass
    return ['http://'+ip+':'+str(port)+'/' for ip in sorted(ips) if not ipaddress.ip_address(ip).is_loopback and not ipaddress.ip_address(ip).is_link_local]
def rows():
    a={x['student_id']:x['serial'] for x in ARR}
    return sorted([{'id':i,'name':n,'serial':a.get(i)} for i,n in ROSTER.items()],key=lambda x:(x['serial'] is None,x['serial'] or 0,x['name']))
def qr_svg(url):
    q=qrcode.QRCode(border=4);q.add_data(url);q.make(fit=True);m=q.get_matrix();n=len(m)
    path=''.join(f'M{x} {y}h1v1h-1z' for y,r in enumerate(m) for x,v in enumerate(r) if v)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {n} {n}" shape-rendering="crispEdges"><rect width="{n}" height="{n}" fill="white"/><path d="{path}" fill="black"/></svg>'.encode()
class H(BaseHTTPRequestHandler):
    def send(self,data,mime='application/json',status=200,extra=None):
        if not isinstance(data,bytes):data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status);self.send_header('Content-Type',mime);self.send_header('Content-Length',str(len(data)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff')
        for k,v in (extra or {}).items():self.send_header(k,v)
        self.end_headers();self.wfile.write(data)
    def auth(self):
        t=self.headers.get('Authorization','').removeprefix('Bearer ')
        with LOCK:return TOKENS.get(t,0)>time.monotonic()
    def do_GET(self):
        p=urlsplit(self.path).path
        allowed={'/':'index.html','/index.html':'index.html','/volunteer.html':'volunteer.html','/leaderboard.html':'volunteer.html','/style.css':'style.css','/participant.js':'participant.js','/volunteer.js':'volunteer.js'}
        if p in allowed:
            f=ROOT/allowed[p];return self.send(f.read_bytes(),{'html':'text/html; charset=utf-8','css':'text/css','js':'text/javascript'}[f.suffix[1:]])
        if p not in ('/api/roster','/api/network','/api/excel'):return self.send({'error':'Not found'},status=404)
        if not self.auth():return self.send({'error':'Unauthorized'},status=401)
        if p=='/api/network':return self.send(urls(self.server.server_port))
        with LOCK:r=rows()
        if p=='/api/roster':return self.send(r)
        w=Workbook();s=w.active;s.title='Attendance';s.append(['Serial','Name','Student ID','Status'])
        for x in r:
            s.append([x['serial'],x['name'],x['id'],'Arrived' if x['serial'] else 'Pending'])
            for c in s[s.max_row][1:3]:c.data_type='s'
        s.freeze_panes='A2';s.auto_filter.ref=s.dimensions
        for col,width in [('A',12),('B',42),('C',20),('D',15)]:s.column_dimensions[col].width=width
        b=io.BytesIO();w.save(b)
        return self.send(b.getvalue(),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',extra={'Content-Disposition':'attachment; filename="Quiz_Mania_Attendance.xlsx"'})
    def do_POST(self):
        p=urlsplit(self.path).path
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=4096 or self.headers.get_content_type()!='application/json':raise ValueError()
            d=json.loads(self.rfile.read(n))
            if not isinstance(d,dict):raise ValueError()
        except (ValueError,UnicodeError):return self.send({'error':'Invalid request'},status=400)
        if p=='/api/checkin':
            i=norm_id(d.get('id'));name=d.get('name')
            if not isinstance(name,str) or not i or i not in ROSTER or norm_name(name)!=norm_name(ROSTER[i]):return self.send({'valid':False})
            with LOCK:
                for x in ARR:
                    if x['student_id']==i:return self.send({'valid':True,'already':True,'serial':x['serial']})
                x={'student_id':i,'name':ROSTER[i],'serial':max([v['serial'] for v in ARR],default=0)+1}
                try:save(ARR+[x])
                except OSError:return self.send({'error':'Storage failure'},status=500)
                ARR.append(x)
                return self.send({'valid':True,'serial':x['serial']})
        if p=='/api/login':
            with LOCK:
                ip=self.client_address[0];now=time.monotonic()
                attempts=[t for t in FAIL.get(ip,[]) if now-t<60]
                if len(attempts)>=5:return self.send({'error':'Try again later'},status=429)
                if not hmac.compare_digest(str(d.get('pin','')).encode(),PIN.encode()):
                    FAIL[ip]=attempts+[now];return self.send({'error':'Incorrect code'},status=401)
                FAIL.pop(ip,None);token=secrets.token_urlsafe(32);TOKENS[token]=now+12*3600
                return self.send({'token':token})
        if not self.auth():return self.send({'error':'Unauthorized'},status=401)
        if p=='/api/logout':
            with LOCK:TOKENS.pop(self.headers.get('Authorization','').removeprefix('Bearer '),None)
            return self.send({'ok':True})
        if p=='/api/qr':
            u=d.get('url')
            if u not in urls(self.server.server_port):return self.send({'error':'Invalid URL'},status=400)
            return self.send(qr_svg(u),'image/svg+xml')
        return self.send({'error':'Not found'},status=404)
if __name__=='__main__':
    s=ThreadingHTTPServer(('0.0.0.0',8000),H)
    print('Eligible:',len(ROSTER),'\nPhone URLs:',*urls(8000),'\nKeep this window open.',flush=True)
    webbrowser.open('http://127.0.0.1:8000/volunteer.html')
    try:s.serve_forever()
    except KeyboardInterrupt:pass
    finally:s.server_close()
