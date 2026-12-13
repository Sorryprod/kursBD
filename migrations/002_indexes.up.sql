-- PostgreSQL не строит индекс по столбцу внешнего ключа сам.
-- Эти индексы нужны соединениям, фильтрам списка и отчётам за период.

CREATE INDEX idx_document_status ON document (status);
CREATE INDEX idx_document_uploaded_at ON document (uploaded_at);
CREATE INDEX idx_document_project ON document (project_id);
CREATE INDEX idx_document_counterparty ON document (counterparty_id);
CREATE INDEX idx_document_kind ON document (kind_id);
CREATE INDEX idx_document_uploaded_by ON document (uploaded_by);
CREATE INDEX idx_page_document ON document_page (document_id);
CREATE INDEX idx_employee_department ON employee (department_id);
CREATE INDEX idx_project_department ON project (department_id);
CREATE INDEX idx_note_document ON document_note (document_id);
CREATE INDEX idx_user_role_role ON user_role (role_id);
CREATE INDEX idx_document_role_role ON document_role (role_id);
CREATE INDEX idx_session_user ON user_session (user_id);
