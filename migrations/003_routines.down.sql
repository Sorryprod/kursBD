DROP TRIGGER IF EXISTS document_status ON document;
DROP TRIGGER IF EXISTS document_touch ON document;
DROP FUNCTION IF EXISTS trg_document_status();
DROP FUNCTION IF EXISTS trg_document_touch();
DROP FUNCTION IF EXISTS fn_department_document_count(INT, DATE, DATE);
DROP FUNCTION IF EXISTS fn_role_ids_for_text(TEXT);
DROP FUNCTION IF EXISTS fn_document_markdown(INT);
