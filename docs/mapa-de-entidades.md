# Mapa de entidades: protótipo de RH → especificação (§8)

Estado: **documento de preparação**. Nada foi migrado nem alterado no MarkSuite. Serve para o cliente validar o protótipo e para a equipa saber, mais tarde, o que levar para o servidor (Express + Prisma + MySQL, segundo o README do `projeto-angola`).

O protótipo guarda tudo num objecto por empresa no navegador (`localStorage`). Cada colecção abaixo passa a ser uma tabela com `empresa_id`, estado, criador, data de criação e alterações relevantes (§8, primeiro parágrafo).

## 1. Entidades da especificação e onde estão hoje

| Entidade (§8) | No protótipo | Lacunas a tratar na migração |
|---|---|---|
| Empresa | `company` (dados em `state.companies`) | Isolamento por empresa validado no servidor (RF-001, RNF-01) |
| Unidade / departamento | `branches`, `departments` (centro de custo, pai, chefia) | Vigência e histórico da estrutura (RF-002) |
| Pessoa / trabalhador | `employees` (identificação, contactos, IBAN, INSS) | Separar pessoa de vínculo; dados bancários cifrados; IBAN mascarado na interface (feito) |
| Vínculo / contrato | `employees.contract`, `endDate`, `termReason`, `probationEnd`, `history` | Tabela própria com data efectiva e data de registo (RF-021); hoje o vínculo vive na ficha |
| Documento | `documents` (nome, tipo, validade) | Armazenamento seguro, versões e permissão por categoria, também no descarregamento (RF-023) |
| Horário / escala | `holidays`, parâmetros `hr` (horas, almoço) | Horários por vínculo e período (RF-030); turnos são P1 |
| Ausência / férias | `vacations`, `leaves`, `attendance`, `punches` | Saldo com origem, aquisição, uso e ajustes (RF-032) |
| Rubrica / movimento | `allowances` da ficha, `deductions`, variáveis do mês em `payDrafts.vars` | Catálogo de rubricas com incidência, fonte e vigência (RF-040); hoje as rubricas são fixas no código |
| Regra legal / fiscal | `rules` (IRT e INSS, com estados, versão, vigência, evidência) | Alargar a horas extra, subsídios e isenções, hoje em `params.hr` |
| Processamento | `payDrafts` (rascunho e etapas) e `payrolls` (linhas, totais, `versions`) | Tabela de processamento + linhas por vínculo + memória de cálculo (`trace`) |
| Obrigação / comprovativo | `oblig` (estado, histórico, comprovativo) e `remittances` (pagamentos) | RENT e Modelo 2 (RF-053); ficheiros de comprovativo |
| Aprovação | `history` dentro de regras, rectificações, obrigações e folha | Uma tabela única de aprovações com decisor, motivo e hora |
| Evento de auditoria | `audit` | Registo protegido contra modificação, sem segredos nem IBAN completo |

Outras colecções do protótipo, fora do núcleo P0: `vacancies`, `candidates` (recrutamento), `courses`, `trainings`, `competencies`, `reviews` (formação e desempenho), `incidents`, `exams`, `ppe`, `risks` (segurança e saúde), `cases` (disciplina), `requests` (atendimento e portal). Seguem a mesma regra: `empresa_id`, estado e auditoria.

## 2. O que passa para o servidor

O núcleo de cálculo (`Core`, sem DOM, coberto por testes em `tests/irt.test.js`) é o que se leva:

| Função do `Core` | Papel no servidor |
|---|---|
| `calcSpec`, `irt`, `pct`, `round2` | Motor de cálculo determinístico (§7); dinheiro com escala e arredondamento declarados em `Core.MONEY` |
| `activeRule`, `ruleCreate`, `ruleStep`, `ruleImpact` | Registo de regras com ciclo de aprovação (§3.2, §7.4) |
| `payrollPrepare`, `payrollStep`, `runPayroll`, `closePayroll` | Fluxo da folha com segregação de funções (§6.3) |
| `rectifyPropose`, `rectifyStep` | Rectificação como nova versão, com lançamento só da diferença |
| `obligationList`, `obligationStep` | Calendário de obrigações com estados e evidência |

A interface (`pageXxx`, `HRU.click`, `HRU.submit`) é descartável: no MarkSuite seria React.

## 3. Mudanças obrigatórias na passagem do protótipo ao produto

1. **Dinheiro em `DECIMAL(18,2)`**, não em números do JavaScript. O protótipo arredonda a cada passo, o que reproduz o resultado mas não substitui o tipo decimal.
2. **Identidade, perfis e isolamento por empresa no servidor.** No protótipo os perfis só mudam o que o ecrã mostra.
3. **Auditoria protegida**, com acesso de leitura limitado.
4. **Regras e testes homologados** pelo especialista fiscal antes de qualquer folha real. As regras de arranque do protótipo estão marcadas como demonstração e não homologadas.
5. **Dados reais só depois de parecer jurídico** sobre protecção de dados (Lei n.º 22/11) e alojamento.
