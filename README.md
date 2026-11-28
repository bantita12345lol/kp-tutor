# ครู ก.พ. ส่วนตัว · เว็บแอป (PWA)

ติวสอบ ก.พ. ภาค ก ส่วนตัว ใช้บนมือถือ แท็บเล็ต และคอมพิวเตอร์ ติดตั้งลงหน้าจอหลักได้ และใช้ได้แบบออฟไลน์ ไม่ต้องเปิด Claude และไม่ต้องใช้ Claude Pro

**เปิดใช้งาน:** https://bantita12345lol.github.io/kp-tutor/

| | |
|---|---|
| เวอร์ชันแอป | 1.3.0 |
| Schema ข้อมูล | 2 (เดียวกับ Artifact และ Standalone v1.1–1.2 นำเข้าไฟล์สำรองเดิมได้ทันที) |
| ที่เก็บข้อมูล | IndexedDB ในเบราว์เซอร์ (สำรองซ้ำใน LocalStorage) |
| ซิงก์ข้ามเครื่อง | ไม่อัตโนมัติ ใช้ Export / Import JSON |
| Backend | ไม่มี เว็บไซต์มีเฉพาะไฟล์แอป |

## สิ่งที่มีในแอป

ทุกฟังก์ชันของ Artifact v1.2.0 ยังอยู่ครบ: แบบประเมินพื้นฐาน, บทเรียน 38 บท, คลังข้อสอบพร้อมเฉลย A–H (อังกฤษ 80 · กฎหมาย 57 · คิดวิเคราะห์สร้างอัตโนมัติ), Learning / Exam Mode, Mock Exam จับเวลา, สมุดข้อผิดพร้อมนัดทบทวน, Flashcards, แผนการอ่านถึงวันสอบ, Dashboard ความแม่นยำรายวิชาเทียบเป้า, Backup & Restore Center

เพิ่มในเว็บแอป v1.3.0:
- ติดตั้งลงหน้าจอหลัก (manifest + ไอคอน) เปิดแบบเต็มจอ
- ใช้ออฟไลน์ได้ (Service Worker เก็บไฟล์แอปและฟอนต์) พร้อมหน้า Offline Fallback
- แจ้งเตือนเวอร์ชันใหม่ กด "อัปเดต" แล้วแอปบันทึกข้อมูลก่อนโหลดใหม่
- ฟอนต์ฝังในแอป ไม่ต้องโหลดจาก Google
- ค้นหาบทเรียน ข้อสอบ Flashcards พร้อมตัวกรองวิชาและประเภท
- กรองสมุดข้อผิดตามวิชา
- หน้าตั้งค่า (ธีม สว่าง/มืด, ติดตั้งแอป, ตรวจเวอร์ชันใหม่, พื้นที่เก็บข้อมูล) และหน้าคู่มือในแอป
- Export เฉพาะหมวด (JSON, นำเข้าได้แบบ Merge เท่านั้น) และ Export CSV สำหรับ Excel / Google Sheets
- ปรับปุ่มให้สูงอย่างน้อย 40–44 px, ช่องกรอก 16 px (iPhone ไม่ซูมเอง), รองรับแนวนอน, Safe Area ของ iPhone, คอลัมน์กว้างขึ้นบนจอใหญ่

ที่ใช้ไม่ได้นอก Claude: **ครู AI** ("อธิบายอีกแบบ", "ถามครูเรื่องบทนี้") ต้องใช้ Claude เป็นผู้ตอบ ในเว็บแอปปุ่มนี้ถูกซ่อน (ไม่มีปุ่มที่กดแล้วไม่ทำงาน) ใช้เฉลย A–H และบทเรียนแทน ดู "ส่วนเสริม AI" ด้านล่างถ้าต้องการเพิ่มเอง

## โครงสร้างไฟล์

```
kp-tutor/
├── index.html            หน้าแอป (entry point)
├── offline.html          หน้าแสดงเมื่อออฟไลน์และหน้านั้นไม่ได้เก็บไว้
├── manifest.json         ข้อมูลติดตั้งแอป (ชื่อ ไอคอน สี โหมดเต็มจอ)
├── service-worker.js     สร้างจาก service-worker.tmpl.js ด้วย tools/build.py
├── css/  style.css · fonts.css
├── js/   content.js (บทเรียน คลังข้อสอบ Flashcards แผน)
│         script.js  (แอปหลัก: ที่เก็บข้อมูล Backup หน้าจอ)
│         extra.js   (ค้นหา ตั้งค่า คู่มือ)
│         pwa.js     (ลงทะเบียน Service Worker แจ้งอัปเดต ปุ่มติดตั้ง)
├── icons/  icon-192.png · icon-512.png · icon-maskable-512.png · apple-touch-icon.png
├── assets/fonts/  Bai Jamjuree · IBM Plex Sans Thai · IBM Plex Mono (SIL OFL 1.1)
├── docs/   TEST_REPORT.md · KP_Tutor_Backup_TEMPLATE.json
└── tools/build.py
```

ไม่มีระบบ build ที่ต้องติดตั้ง ไฟล์ทั้งหมดเป็น HTML/CSS/JS ธรรมดา ทุก path เป็น relative (`./`) จึงใช้ได้ทั้งที่ `/kp-tutor/` และ root domain

## ข้อมูลของผู้ใช้อยู่ที่ไหน

- ข้อมูลการเรียนอยู่ใน **IndexedDB ของเบราว์เซอร์บนเครื่องนั้น** (`kp-tutor` › `kv` › `state`) และสำเนาใน LocalStorage (`kp-tutor-v1`)
- Repository นี้มีแค่ซอร์สโค้ดและคลังข้อสอบ **ไม่มีข้อมูลการเรียนของใคร** `.gitignore` กันไฟล์สำรองไม่ให้ถูก commit โดยไม่ตั้งใจ
- Service Worker เก็บเฉพาะไฟล์แอปตามรายการใน `service-worker.js` ไม่เก็บข้อมูลการเรียน
- สถานะบันทึกที่หัวจอ: `Saving…` · `Saved · เวลา` (แสดงหลังเขียนสำเร็จจริงเท่านั้น) · `Save failed` · `Last saved: เวลา`

## คู่มือติดตั้งบน iPhone / iPad

1. เปิด **Safari** ไปที่ https://bantita12345lol.github.io/kp-tutor/
2. แตะปุ่ม **แชร์** (สี่เหลี่ยมมีลูกศรชี้ขึ้น) › เลื่อนหา **เพิ่มไปยังหน้าจอโฮม** › **เพิ่ม**
3. เปิดแอปจากไอคอน "ครู ก.พ." บนหน้าจอหลัก (เปิดเต็มจอ ไม่มีแถบ Safari)
4. **สำคัญ:** บน iOS แอปบนหน้าจอหลักกับ Safari **เก็บข้อมูลแยกกัน** ให้ทำขั้นตอนย้ายข้อมูลด้านล่าง *ภายในแอปที่ติดตั้งแล้ว* และใช้แอปนั้นเป็นหลัก
5. เปิดแอปตอนมีเน็ต 1 ครั้งหลังติดตั้ง เพื่อให้เก็บไฟล์ออฟไลน์ครบ

ข้อควรรู้บน iOS: Safari อาจล้างข้อมูลของเว็บที่ไม่ได้เปิดนานหลายสัปดาห์ แอปบนหน้าจอหลักได้รับการยกเว้นมากกว่า แต่ยังควร Export ทุกสัปดาห์ · ลบไอคอนแอป = ลบข้อมูลของแอปนั้น · iOS ไม่มี splash screen แบบกำหนดเองจาก manifest จะเห็นพื้นสีของแอปตอนเปิดแทน

Android Chrome: เปิดลิงก์ › เมนู ⋮ › **ติดตั้งแอป** (หรือปุ่ม "ติดตั้งแอป" ในหน้าตั้งค่า) · คอมพิวเตอร์ Chrome/Edge: ไอคอนติดตั้งท้ายแถบที่อยู่

## คู่มือย้ายข้อมูล (Data Migration)

จาก Artifact ใน Claude หรือไฟล์ `KP_Tutor_Standalone.html` มาเว็บแอป:
1. ที่แอปเดิม: แท็บ **แผน** › **เปิด Backup Center** › **Export Full Backup** ได้ไฟล์ `KP_Tutor_Backup_YYYY-MM-DD.json`
2. ส่งไฟล์ไปที่มือถือ (AirDrop, LINE Keep, Google Drive, อีเมล) แล้วบันทึกลงแอป Files
3. เปิดเว็บแอป (ในแอปที่ติดตั้งแล้ว) › **ตั้งค่า** (รูปเฟือง) › **Backup Center** › **Import Backup** › เลือกไฟล์
4. ดูตารางเปรียบเทียบ "ข้อมูลปัจจุบัน / ในไฟล์" แล้วเลือก
   - **Replace All** เมื่อเครื่องนี้ยังไม่มีข้อมูล (ครั้งแรก)
   - **Merge** เมื่อทั้งสองเครื่องมีข้อมูล (รายการที่ ID ตรงกันไม่ถูกเพิ่มซ้ำ วันที่มีทั้งสองฝั่งใช้ค่าที่มากกว่า)
5. กดยืนยัน ระบบเก็บสำเนาก่อนนำเข้า 1 ชุด ถ้าพลาดกด "ย้อนกลับไปก่อนการนำเข้า"

ระหว่างหลายเครื่อง (เช่น iPhone ↔ คอมพิวเตอร์): Export ที่เครื่องที่ใช้ล่าสุด › Import แบบ Merge ที่อีกเครื่อง ทำก่อนเปลี่ยนเครื่องทุกครั้ง

ความเข้ากันได้: ไฟล์ schema 1 และ 2 นำเข้าได้ (schema 1 ระบบเติม ID ให้) ไฟล์จากเวอร์ชันที่ใหม่กว่าจะถูกปฏิเสธพร้อมข้อความแนะนำให้อัปเดตแอป การอัปเกรดแอปไม่ลบข้อมูล (`migrate()` เติมฟิลด์เท่านั้น)

## คู่มือ Deploy บน GitHub Pages

ครั้งแรก (ทำแล้วสำหรับ repo นี้):
1. สร้าง repository แบบ **Public** ชื่อ `kp-tutor`
2. อัปโหลดไฟล์ทั้งหมดในโฟลเดอร์นี้ไว้ที่ root ของ branch `main` (รวมไฟล์ `.nojekyll`)
3. Settings › **Pages** › Build and deployment › Source: **Deploy from a branch** › Branch: `main` / `(root)` › Save
4. รอ 1–3 นาที เว็บจะอยู่ที่ `https://<ชื่อผู้ใช้>.github.io/kp-tutor/` ดูสถานะได้ที่แท็บ Actions

อัปเดตแอปในอนาคต:
1. แก้ไฟล์ แล้ว **เพิ่ม `version` ใน `APP` ที่ `js/script.js`** (เช่น 1.3.0 → 1.3.1)
2. รัน `python3 tools/build.py` เพื่อสร้าง `service-worker.js` ใหม่ (เลขเวอร์ชันมาจาก hash ของไฟล์ ไฟล์เปลี่ยน = เวอร์ชันเปลี่ยน)
3. commit และ push ไป `main` GitHub Pages deploy ให้อัตโนมัติ
4. ผู้ใช้จะเห็นแถบ "มีเวอร์ชันใหม่" เมื่อเปิดแอป กด **อัปเดต** ข้อมูลใน IndexedDB ไม่ถูกแตะ
5. ถ้าเปลี่ยนรูปแบบข้อมูล: เพิ่ม `APP.schema` และเขียน `migrate()` แบบเติมฟิลด์ ห้ามลบฟิลด์เดิม

ทดสอบในเครื่อง: `python3 -m http.server 8000` ในโฟลเดอร์นี้ แล้วเปิด http://localhost:8000/ (Service Worker ต้องใช้ http(s) เปิดแบบ file:// ใช้ได้แต่ไม่มีโหมดออฟไลน์)

## Cloud Sync (ส่วนเสริม ยังไม่ได้เปิดใช้)

ตอนนี้ใช้ Export/Import JSON เป็นทางซิงก์ เพราะไม่มี backend ถ้าต้องการซิงก์อัตโนมัติในอนาคต แนะนำ **Supabase** (มี free tier):

1. สร้างโปรเจกต์ Supabase › เปิด Auth แบบ Email (magic link)
2. สร้างตาราง
   ```sql
   create table kp_state (
     user_id uuid primary key references auth.users on delete cascade,
     blob jsonb not null,         -- ข้อมูลเดียวกับ data ในไฟล์สำรอง
     ts bigint not null,          -- S.ts เวลาแก้ล่าสุด
     updated_at timestamptz default now()
   );
   alter table kp_state enable row level security;
   create policy "own row" on kp_state for all
     using (auth.uid() = user_id) with check (auth.uid() = user_id);
   ```
3. ใส่ในแอปได้เฉพาะ **Project URL และ anon (public) key** ห้ามใส่ `service_role` key ใน frontend เด็ดขาด ความปลอดภัยมาจาก Row Level Security ด้านบน
4. วิธีผสาน: แอปมีโครงพร้อมแล้ว (`cloudPush` / `initCloud` ใน `js/script.js` ใช้กับบัญชี Claude) เปลี่ยนเป็นเรียก Supabase · ตอนเปิดแอปดึงแถวของผู้ใช้ ถ้า `ts` ในคลาวด์ใหม่กว่าให้ `mergeState()` แทนการเขียนทับ (ไม่เสียข้อมูลจากสองเครื่อง) · เมื่อออฟไลน์ให้ค้างไว้แล้วส่งเมื่อออนไลน์ (`online` event) · แสดง "Last synced" ในหน้า Backup Center

ยังไม่ได้ทำส่วนนี้ เพราะต้องมีบัญชี Supabase ของคุณเอง บอกได้เมื่อพร้อม

## ส่วนเสริม AI (ไม่จำเป็น)

"ครู AI" ใน Artifact ใช้ความสามารถของ Claude ในหน้า claude.ai ถ้าต้องการในเว็บแอป ต้องมี API (เช่น Claude API) และ **ต้องมีเซิร์ฟเวอร์กลาง** (เช่น Cloudflare Worker / Supabase Edge Function) เก็บ API key ไว้ฝั่งเซิร์ฟเวอร์ ห้ามใส่ API key ใน JavaScript ของหน้าเว็บ มีค่าใช้จ่ายตามการใช้งาน

## ใบอนุญาตฟอนต์

Bai Jamjuree, IBM Plex Sans Thai, IBM Plex Mono ใช้ SIL Open Font License 1.1 (`assets/fonts/OFL.txt`)
