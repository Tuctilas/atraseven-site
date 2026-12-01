-- 0008_tipo_laudo_completo.sql | Tipo de redutor "Laudo completo de redutor",
-- com o checklist de um laudo de recuperação: recebimento, engrenagens,
-- coroa e sem-fim, rolamentos, eixos, vedação, teste e parecer.
-- Folgas sem número fixo: o valor certo é o do manual do fabricante.
-- Vibração pela ISO 20816-3 (zona B = aceitável para operar).
-- A seção "Ensaios opcionais" entra desligada (ativo = 0): o tablet só envia
-- com todos os itens ativos respondidos, então o admin liga cada ensaio na
-- tela do tipo quando a empresa passar a fazê-lo.
-- Não mexe em tipo já existente: se o nome já estiver em uso, ou se o tipo
-- já tiver itens, nada é inserido.

INSERT OR IGNORE INTO tipos_redutor (nome, ativo, criado_em)
VALUES ('Laudo completo de redutor', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

INSERT INTO itens_checklist (tipo_id, secao, ordem, rotulo, formato, unidade, referencia, ativo, criado_em)
SELECT t.id, v.column1, v.column2, v.column3, v.column4, v.column5, v.column6, v.column7, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM tipos_redutor t,
  (VALUES
    ('Recebimento', 1, 'Carcaça (trincas, pintura, fixação)', 'estado', NULL, NULL, 1),
    ('Recebimento', 2, 'Vazamentos (retentores e juntas)', 'estado', NULL, NULL, 1),
    ('Recebimento', 3, 'Nível e aspecto do óleo', 'estado', NULL, NULL, 1),
    ('Recebimento', 4, 'Limalha no bujão magnético', 'estado', NULL, NULL, 1),
    ('Recebimento', 5, 'Giro manual (travamento, ponto duro)', 'estado', NULL, NULL, 1),
    ('Engrenagens', 6, 'Desgaste dos dentes (pitting, lascas, riscos)', 'estado', NULL, NULL, 1),
    ('Engrenagens', 7, 'Marca de contato (método da tinta)', 'estado', NULL, NULL, 1),
    ('Engrenagens', 8, 'Folga entre dentes (backlash)', 'medida', 'mm', 'conforme fabricante', 1),
    ('Coroa e sem-fim', 9, 'Desgaste do bronze da coroa', 'estado', NULL, NULL, 1),
    ('Coroa e sem-fim', 10, 'Folga coroa/sem-fim', 'medida', 'mm', 'conforme fabricante', 1),
    ('Rolamentos', 11, 'Rolamentos do eixo de entrada', 'estado', NULL, NULL, 1),
    ('Rolamentos', 12, 'Rolamentos do eixo intermediário', 'estado', NULL, NULL, 1),
    ('Rolamentos', 13, 'Rolamentos do eixo de saída', 'estado', NULL, NULL, 1),
    ('Rolamentos', 14, 'Folga axial do eixo (endplay)', 'medida', 'mm', 'conforme fabricante', 1),
    ('Eixos', 15, 'Assentos de rolamento e de retentor', 'estado', NULL, NULL, 1),
    ('Eixos', 16, 'Empeno / batimento', 'medida', 'mm', 'conforme fabricante', 1),
    ('Eixos', 17, 'Chavetas e rasgos de chaveta', 'estado', NULL, NULL, 1),
    ('Vedação', 18, 'Retentores, juntas e respiro', 'estado', NULL, NULL, 1),
    ('Teste', 19, 'Temperatura da carcaça', 'medida', '°C', 'até 80', 1),
    ('Teste', 20, 'Vibração (velocidade RMS)', 'medida', 'mm/s', 'zona B da ISO 20816-3', 1),
    ('Teste', 21, 'Ruído anormal', 'estado', NULL, NULL, 1),
    ('Geral', 22, 'Causa provável da falha', 'texto', NULL, NULL, 1),
    ('Geral', 23, 'Parecer técnico', 'texto', NULL, NULL, 1),
    ('Ensaios opcionais', 24, 'Análise de óleo em laboratório', 'texto', NULL, NULL, 0),
    ('Ensaios opcionais', 25, 'Termografia (ponto mais quente)', 'medida', '°C', NULL, 0),
    ('Ensaios opcionais', 26, 'Folga radial dos rolamentos', 'medida', 'mm', 'conforme fabricante', 0),
    ('Ensaios opcionais', 27, 'Trincas por líquido penetrante', 'estado', NULL, NULL, 0),
    ('Ensaios opcionais', 28, 'Ultrassom nos rolamentos', 'estado', NULL, NULL, 0),
    ('Ensaios opcionais', 29, 'Recomendações ao cliente', 'texto', NULL, NULL, 0)
  ) v
WHERE t.nome = 'Laudo completo de redutor'
  AND NOT EXISTS (SELECT 1 FROM itens_checklist i WHERE i.tipo_id = t.id);
