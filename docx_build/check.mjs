import { PGlite } from '@electric-sql/pglite';
import fs from 'fs';
const db = new PGlite();
await db.exec(fs.readFileSync('create.sql', 'utf8'));
// тестовые данные и главные запросы из schema.sql
const s = fs.readFileSync('C:/Users/asus/Desktop/student/BD/kurs/schema.sql', 'utf8');
await db.exec(s.slice(s.indexOf('-- ===== Тестовые данные')));
const r = await db.query(`SELECT DISTINCT d.id, d.file_name FROM document d JOIN document_role dr ON dr.document_id = d.id JOIN user_role ur ON ur.role_id = dr.role_id WHERE ur.user_id = 2`);
console.log(r.rows);
const t = await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1`);
console.log(t.rows.map(x => x.table_name).join(', '));
