# BenCorp Telemedicina - Pronto Atendimento Digital PWA

Este repositório contém um recorte simplificado de uma plataforma de teleatendimento (Pronto Atendimento Digital - PAD), onde enfermeiros realizam triagens, médicos atendem pacientes por videochamada e emitem prontuários, e administradores gerenciam usuários e visualizam logs de auditoria.

A aplicação foi projetada e implementada como um **PWA (Progressive Web App)** moderno com foco em **segurança de dados clínicos**, garantindo que nenhuma rota, prontuário ou chamada de vídeo seja exposta sem autorização explícita.

---

## 🚀 Como Executar o Projeto

Você pode rodar a aplicação localmente (com banco de dados no Docker ou local) ou totalmente via Docker Compose.

### Opção 1: Execução Completa via Docker (Recomendado)

Essa opção inicia o banco de dados PostgreSQL, o servidor backend em Express/Node.js e o frontend em Next.js de forma integrada.

1. Certifique-se de ter o **Docker** e o **Docker Compose** instalados.
2. Na raiz do projeto, execute o comando:
   ```bash
   docker-compose up --build
   ```
3. Aguarde a inicialização. O backend executará as migrações do banco e o script de seed automaticamente.
4. Acesse o frontend no navegador: [http://localhost:3000](http://localhost:3000)
5. O backend estará disponível em: [http://localhost:4000/api](http://localhost:4000/api)

---

### Opção 2: Execução Local (Modo Desenvolvimento)

Caso queira rodar o frontend e o backend localmente na sua máquina:

#### Passo 1: Iniciar o Banco de Dados (PostgreSQL)
Você pode subir apenas o banco usando o Docker:
```bash
docker run --name telemed-postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=telemed_db -p 5432:5432 -d postgres:15-alpine
```

#### Passo 2: Configurar e Iniciar o Backend
1. Entre na pasta `backend`:
   ```bash
   cd backend
   ```
2. Instale as dependências:
   ```bash
   npm install
   ```
3. Verifique se o arquivo `.env` está correto (ele já vem configurado por padrão):
   ```env
   PORT=4000
   DATABASE_URL="postgresql://postgres:postgres@localhost:5432/telemed_db?schema=public"
   JWT_SECRET="super-secret-jwt-key-bencorp-telemed-2026"
   JWT_EXPIRATION="8h"
   ```
4. Execute as migrações e popule o banco (seeds):
   ```bash
   npx prisma migrate dev
   npm run seed
   ```
5. Inicie o servidor em modo de desenvolvimento:
   ```bash
   npm run dev
   ```

#### Passo 3: Configurar e Iniciar o Frontend
1. Abra outro terminal e entre na pasta `frontend`:
   ```bash
   cd frontend
   ```
2. Instale as dependências:
   ```bash
   npm install
   ```
3. Inicie o servidor Next.js:
   ```bash
   npm run dev
   ```
4. Acesse: [http://localhost:3000](http://localhost:3000)

---

## 🔑 Credenciais para Acesso de Teste

O banco de dados é populado automaticamente com os seguintes usuários:

* **Administrador (Gestão de Usuários e Logs)**
  * **E-mail:** `admin@bencorp.com`
  * **Senha:** `password123`
* **Enfermeiro (Triagem e Encaminhamento)**
  * **E-mail:** `enfermeiro@bencorp.com`
  * **Senha:** `password123`
* **Médico (Consulta, Prescrição e Prontuário)**
  * **E-mail:** `medico@bencorp.com`
  * **Senha:** `password123`

---

## 📐 Decisões Técnicas e Trade-offs Adotados

### 1. Arquitetura Geral
* **Backend:** Express.js com TypeScript e Prisma ORM. Escolhido em vez de NestJS por ser mais leve, possibilitar inicialização rápida (reduzindo dependências extras no contêiner docker) e dar controle absoluto da pipeline de middlewares para autenticação e auditoria de prontuários.
* **Frontend:** Next.js (React) com App Router e **Vanilla CSS** puro. O design foi desenhado sob medida com glassmorphism (efeito translúcido), gradientes modernos de paletas HSL e suporte nativo a PWA. CSS Modules e tags globais garantem velocidade máxima de build sem a necessidade de frameworks utilitários complexos de CSS.
* **Segurança Baseada em Perfil:** Validação dupla. O frontend protege as rotas ocultando elementos e redirecionando usuários sem token, e o backend valida rigidamente a role JWT e a propriedade do atendimento a cada requisição.

### 2. Sincronização em Tempo Real (SSE - Server-Sent Events)
Para a fila do pronto atendimento, implementamos **Server-Sent Events (SSE)** em vez de WebSockets. 
* *Raciocínio:* A fila de pronto atendimento digital precisa apenas de atualizações unilaterais (o backend avisa quando a fila muda e os clientes atualizam seus dados). SSE é nativo do protocolo HTTP/1.1 e HTTP/2, possui reconexão automática embutida nos navegadores, e não requer bibliotecas adicionais complexas, o que o torna a opção mais elegante e eficiente.

### 3. Prevenção de Conflito de Cliques (Double-Click 409)
* *Regra:* Dois cliques simultâneos no botão "Iniciar Atendimento" devem conceder o atendimento a apenas um profissional, retornando status `409` ao outro.
* *Solução:* Implementado via atomicidade no banco de dados com a cláusula `where` no `updateMany` do Prisma. Ao tentar iniciar o atendimento com ID `id` e profissional `profId`, executamos:
  ```typescript
  const result = await prisma.consultation.updateMany({
    where: {
      id: id,
      status: 'AGUARDANDO',
      professionalId: null
    },
    data: {
      status: 'EM_ANDAMENTO',
      professionalId: profId,
      startTime: new Date()
    }
  });
  ```
  Isso traduz-se no PostgreSQL para um comando `UPDATE ... WHERE id = $1 AND status = 'AGUARDANDO' AND professionalId IS NULL`. Devido aos isolamentos de transação ACID do PostgreSQL, a primeira transação altera a linha e bloqueia futuros updates para aquela condição. A segunda transação retorna `0` linhas afetadas, disparando um erro `409 Conflict`.

### 4. Ciclo de Vida da Sala de Vídeo e Link do Paciente
* A sala de vídeo (Jitsi Meet iframe integrado) só fica acessível enquanto o status do atendimento for `EM_ANDAMENTO`.
* O paciente acessa por um link de token opaco expirável (`TTL <= 15min`), vinculado estritamente à sua consulta. 
* Finalizar o atendimento limpa os tokens do banco, revogando o acesso do link do paciente imediatamente.

### 5. Auditoria de Prontuários (Compliance LGPD)
Toda leitura e escrita no histórico e prontuário médico dispara uma trigger que cria um registro na tabela `AuditLog`, registrando quem acessou, quando, de qual IP, qual endpoint e qual paciente foi consultado. Administradores têm acesso a essa tela de auditoria, mas são bloqueados de ver o conteúdo clínico dos prontuários.

---

## ⚠️ Limitações Identificadas & Próximos Passos

1. **Jitsi Meet Public Server:** Para este escopo, usamos o servidor público gratuito do Jitsi (`meet.jit.si`). Para produção, é indispensável hospedar uma instância Jitsi própria com tokens JWT assinados no backend para criptografia e autenticação estrita do stream.
2. **Observabilidade:** Adicionar tracing estruturado (com OpenTelemetry, Jaeger e Grafana) ajudará no rastreamento de gargalos de rede nos streams de vídeo e conexões SSE.
3. **Persistência de Arquivos de Exame:** No futuro, pode-se integrar armazenamento em nuvem (ex: AWS S3) com links pré-assinados temporários para compartilhamento de exames e laudos dentro da sala.
