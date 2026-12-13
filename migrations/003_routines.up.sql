-- Три функции предметной области. Приложение вызывает их, а не копирует правило в Python.

CREATE FUNCTION fn_document_markdown(p_document_id INT) RETURNS TEXT
LANGUAGE sql STABLE AS $$
    SELECT coalesce(string_agg(markdown, E'\n\n' ORDER BY page_no), '')
    FROM document_page
    WHERE document_id = p_document_id;
$$;

CREATE FUNCTION fn_role_ids_for_text(p_text TEXT) RETURNS TABLE(role_id INT)
LANGUAGE sql STABLE AS $$
    SELECT r.id
    FROM role r
    WHERE r.keywords <> ''
      AND EXISTS (
          SELECT 1
          FROM unnest(string_to_array(r.keywords, ',')) AS raw(word)
          WHERE length(btrim(word)) > 0
            AND position(
                replace(lower(btrim(word)), 'ё', 'е')
                IN replace(lower(coalesce(p_text, '')), 'ё', 'е')
            ) > 0
      );
$$;

CREATE FUNCTION fn_department_document_count(
    p_department_id INT, p_from DATE, p_to DATE
) RETURNS INT
LANGUAGE sql STABLE AS $$
    SELECT count(*)::INT
    FROM document d
    JOIN project p ON p.id = d.project_id
    WHERE p.department_id = p_department_id
      AND d.uploaded_at::date BETWEEN p_from AND p_to;
$$;

CREATE FUNCTION trg_document_touch() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

CREATE TRIGGER document_touch
BEFORE UPDATE ON document
FOR EACH ROW EXECUTE FUNCTION trg_document_touch();

CREATE FUNCTION trg_document_status() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status = 'done' AND NOT EXISTS (
        SELECT 1 FROM document_page WHERE document_id = NEW.id
    ) THEN
        RAISE EXCEPTION 'нельзя закрыть документ без страниц';
    END IF;
    RETURN NEW;
END;
$$;

CREATE TRIGGER document_status
BEFORE UPDATE OF status ON document
FOR EACH ROW EXECUTE FUNCTION trg_document_status();
