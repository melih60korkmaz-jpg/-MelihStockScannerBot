# Kalite kapisi bilerek bozulmus paketleri yakalamali
import sys, zipfile, subprocess, json, shutil, os, re
src, work = sys.argv[1], sys.argv[2]; os.makedirs(work, exist_ok=True)
def run(p):
    r = subprocess.run(['node','verify_node.mjs',p],capture_output=True,text=True); 
    try: j=json.loads(r.stdout.strip().splitlines()[-1])
    except Exception: j={'ok':None,'errors':[r.stderr[-200:]]}
    return j
def rewrite(dst, fn):
    zi=zipfile.ZipFile(src); zo=zipfile.ZipFile(dst,'w')
    for n in zi.namelist():
        d=fn(n,zi.read(n))
        if d is None: continue
        zo.writestr(zipfile.ZipInfo(n) if False else n, d, compress_type=zipfile.ZIP_STORED if n=='mimetype' else zipfile.ZIP_DEFLATED)
    zo.close()
cases = {
 'eksik_bolum': lambda n,d: None if n.endswith('c0001.xhtml') else d,
 'bos_bolum': lambda n,d: (b'<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8"/><title>x</title></head><body></body></html>' if n.endswith('c0001.xhtml') else d),
 'bozuk_utf8': lambda n,d: (d.replace('ç'.encode(),'ç'.encode('latin-1','ignore') or b'\xe7',1) if n.endswith('c0001.xhtml') else d),
 'fffd': lambda n,d: (d.replace(b'<body>',b'<body><p>bozuk \xef\xbf\xbd harf</p>',1) if n.endswith('c0001.xhtml') else d),
 'nav_yok': lambda n,d: None if n.endswith('nav.xhtml') else d,
 'kirik_nav_baglanti': lambda n,d: (d.replace(b'href="c0001.xhtml',b'href="c9999.xhtml',1) if n.endswith('nav.xhtml') else d),
 'gorsel_yok': lambda n,d: None if n.startswith('OEBPS/images/') else d,
 'cift_bolum': lambda n,d: (re.sub(rb'(<itemref [^>]*/>)',rb'\1\1',d,count=1) if n.endswith('.opf') else d),
 'cift_kimlik': lambda n,d: (re.sub(rb'(<item [^>]*/>)',rb'\1\1',d,count=1) if n.endswith('.opf') else d),
 'kimlik_yok': lambda n,d: (re.sub(rb'<dc:identifier.*?</dc:identifier>',b'',d) if n.endswith('.opf') else d),
 'denetim_karakteri': lambda n,d: (d.replace(b'<body>',b'<body><p>a\x02b</p>',1) if n.endswith('c0001.xhtml') else d),
 'bicim_yok': lambda n,d: (d.replace(b'style.css',b'yok.css') if n.endswith('c0001.xhtml') else d),
 'container_yok': lambda n,d: None if n.endswith('container.xml') else d,
}
bad=0
for k,fn in cases.items():
    dst=f'{work}/{k}.epub'; rewrite(dst,fn); j=run(dst)
    yakalandi = j['ok'] is False
    print(f"  {k}: {'YAKALANDI' if yakalandi else 'KACTI'} {(j['errors'] or [''])[0][:90]}"); bad += 0 if yakalandi else 1
open(f'{work}/bos.epub','wb').close(); j=run(f'{work}/bos.epub'); print('  bos_dosya:', 'YAKALANDI' if j['ok'] is False else 'KACTI'); bad += j['ok'] is not False
open(f'{work}/cop.epub','wb').write(b'PK\x03\x04'+os.urandom(200)); j=run(f'{work}/cop.epub'); print('  cop_dosya:', 'YAKALANDI' if j['ok'] is False else 'KACTI'); bad += j['ok'] is not False
sys.exit(1 if bad else 0)
