-- ADR 0026, revisão: o planejado diz se as ocorrências entre a data de início e o dia do
-- cadastro aparecem (lançamento retroativo) ou se ele conta só a partir do cadastro.
ALTER TABLE planned_items ADD COLUMN include_past BOOLEAN NOT NULL DEFAULT TRUE;
