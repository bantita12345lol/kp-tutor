#!/usr/bin/env python3
"""สร้าง service-worker.js: ใส่รายชื่อไฟล์ที่ต้องเก็บออฟไลน์ และเลขเวอร์ชันจาก hash ของไฟล์
รัน: python3 tools/build.py  (ทุกครั้งที่แก้ไฟล์แอป ก่อน commit)"""
import hashlib, json, os, re
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES=['./','./index.html','./offline.html','./manifest.json','./css/fonts.css','./css/style.css',
       './js/pwa.js','./js/sync-config.js','./js/sync.js','./js/content.js','./js/extra.js','./js/youtube.js','./js/skill.js','./js/script.js']
for d in ('icons','assets/fonts'):
    for f in sorted(os.listdir(os.path.join(ROOT,d))):
        if f.endswith(('.png','.woff2')): FILES.append('./'+d+'/'+f)
h=hashlib.sha256()
for f in FILES:
    if f=='./': continue
    h.update(f.encode()); h.update(open(os.path.join(ROOT,f[2:]),'rb').read())
app=re.search(r"version:'([^']+)'",open(os.path.join(ROOT,'js/script.js'),encoding='utf-8').read()).group(1)
ver=app+'-'+h.hexdigest()[:8]
t=open(os.path.join(ROOT,'service-worker.tmpl.js'),encoding='utf-8').read()
t=t.replace('__VERSION__',ver).replace('__FILES__',json.dumps(FILES,indent=1))
open(os.path.join(ROOT,'service-worker.js'),'w',encoding='utf-8').write(t)
print('service-worker.js',ver,len(FILES),'files')
