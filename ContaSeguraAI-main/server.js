const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(express.json());
app.use(cors());

// Serve os arquivos estáticos (HTML, CSS, JS) diretamente pelo servidor Node
app.use(express.static(path.join(__dirname)));

async function validarCpfNoRender(cpf) {
  const baseUrl = process.env.CPF_VALIDATOR_URL;

  if (!baseUrl) {
    throw new Error("Variavel de ambiente CPF_VALIDATOR_URL nao configurada no Render.");
  }

  const endpoint = `${baseUrl.replace(/\/+$/, "")}/api/validar-cpf`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cpf }),
  });

  if (!response.ok) {
    throw new Error(`Falha ao validar CPF no servico externo (HTTP ${response.status})`);
  }

  return response.json();
}

const pool = new Pool(
    process.env.DATABASE_URL
        ? {
              connectionString: process.env.DATABASE_URL,
              ssl: { rejectUnauthorized: false } // Usado apenas na nuvem (Render)
          }
        : {
              user: 'postgres',
              host: 'localhost',
              database: 'postgres',
              password: '1234', // Substitua pela sua senha local se for diferente
              port: 5432,
          }
);

function limparCpf(cpf) {
    return cpf ? cpf.replace(/\D/g, '') : '';
}

// Rota dedicada para validar o CPF via serviço Spring Boot no Render
app.post('/api/validar-cpf', async (req, res) => {
    const { cpf } = req.body;

    try {
        const validacao = await validarCpfNoRender(cpf);

        if (!validacao.valido) {
            return res.status(400).json({
                ok: false,
                codigo: "CPF_INVALIDO",
                mensagem:
                    validacao.mensagemUsuario ||
                    "CPF incorreto. Ajuste o numero para conter 11 digitos numericos e tente novamente.",
                cpf: validacao.cpf,
            });
        }

        return res.json({
            ok: true,
            codigo: "CPF_VALIDO",
            mensagem: validacao.mensagemUsuario || "CPF validado com sucesso.",
            cpf: validacao.cpf,
        });
    } catch (erro) {
        console.error("Erro na validacao de CPF:", erro);
        return res.status(502).json({
            ok: false,
            codigo: "ERRO_VALIDADOR_CPF",
            mensagem:
                "Nao foi possivel validar o CPF agora. Verifique a configuracao do servico no Render e tente novamente.",
        });
    }
});

// Rota de Polling filtrada pelo CPF
app.get('/api/verificar-notificacoes', async (req, res) => {
    const cpfLimpo = limparCpf(req.query.cpf);

    if (!cpfLimpo) {
        return res.status(400).json({ temAlerta: false, erro: "CPF não informado" });
    }

    try {
        // CORRIGIDO: Usando id_ccs_externo em vez de id
        const queryNovos = `
            SELECT * FROM ccs_externo 
            WHERE id_ccs_externo NOT IN (SELECT id_ccs_externo FROM controle_verificacao_2fa)
            ORDER BY data_inicio ASC;
        `;
        const novosRegistros = await pool.query(queryNovos);

        for (let conta of novosRegistros.rows) {
            await pool.query(
                `INSERT INTO controle_verificacao_2fa (id_ccs_externo, cpf_cnpj_cliente, nome_instituicao, status_verificacao) 
                 VALUES ($1, $2, $3, 'PENDENTE_CONFIRMACAO_2FA')`,
                [conta.id_ccs_externo, limparCpf(conta.cpf_cnpj_cliente), conta.nome_instituicao]
            );
        }

        const queryPendente = `
            SELECT * FROM controle_verificacao_2fa 
            WHERE status_verificacao = 'PENDENTE_CONFIRMACAO_2FA' 
            AND REGEXP_REPLACE(cpf_cnpj_cliente, '[^0-9]', '', 'g') = $1
            ORDER BY data_criacao DESC 
            LIMIT 1;
        `;
        const pendente = await pool.query(queryPendente, [cpfLimpo]);

        if (pendente.rows.length > 0) {
            return res.json({
                temAlerta: true,
                alerta: pendente.rows[0]
            });
        }

        return res.json({ temAlerta: false });
    } catch (err) {
        console.error("Erro no processamento:", err);
        res.status(500).json({ erro: "Erro interno no servidor" });
    }
});

// Rota para o usuário responder no App
app.post('/api/responder-alerta', async (req, res) => {
    const { id_controle, resposta } = req.body;
    
    try {
        const novoStatus = resposta === 'SIM' ? 'APROVADO' : 'BLOQUEADO_FRAUDE';
        
        await pool.query(
            `UPDATE controle_verificacao_2fa SET status_verificacao = $1 WHERE id_controle = $2`,
            [novoStatus, id_controle]
        );

        res.json({ sucesso: true, mensagem: `Status atualizado para: ${novoStatus}` });
    } catch (err) {
        console.error("Erro ao responder alerta:", err);
        res.status(500).json({ erro: "Erro ao processar resposta" });
    }
});

// Rota para recriar as tabelas do zero no Render (com DROP prévio)
app.get('/api/criar-tabelas', async (req, res) => {
    try {
        // 1. Deleta as tabelas antigas se existirem (CASCADE remove dependências)
        await pool.query(`DROP TABLE IF EXISTS controle_verificacao_2fa CASCADE;`);
        await pool.query(`DROP TABLE IF EXISTS ccs_externo CASCADE;`);

        // 2. Cria a tabela ccs_externo com id_ccs_externo correto
        await pool.query(`
            CREATE TABLE ccs_externo (
                id_ccs_externo SERIAL PRIMARY KEY,
                cpf_cnpj_cliente VARCHAR(20) NOT NULL,
                nome_cliente VARCHAR(150),
                cnpj_instituicao VARCHAR(20),
                nome_instituicao VARCHAR(150),
                data_inicio TIMESTAMP DEFAULT NOW(),
                data_fim TIMESTAMP,
                qualificacao VARCHAR(50)
            );
        `);

        // 3. Cria a tabela controle_verificacao_2fa referenciando id_ccs_externo
        await pool.query(`
            CREATE TABLE controle_verificacao_2fa (
                id_controle SERIAL PRIMARY KEY,
                id_ccs_externo INT REFERENCES ccs_externo(id_ccs_externo),
                cpf_cnpj_cliente VARCHAR(20) NOT NULL,
                nome_instituicao VARCHAR(150),
                status_verificacao VARCHAR(50) DEFAULT 'PENDENTE_CONFIRMACAO_2FA',
                data_criacao TIMESTAMP DEFAULT NOW()
            );
        `);

        res.json({ 
            sucesso: true, 
            mensagem: "Tabelas limpas (DROP) e recriadas com sucesso no Render!" 
        });
    } catch (err) {
        console.error("Erro ao recriar tabelas:", err);
        res.status(500).json({ erro: err.message });
    }
});

// --- ROTA DE TESTE AJUSTADA PARA A TABELA CCS_EXTERNO ---
app.get('/api/testar-alerta/:cpf', async (req, res) => {
    const cpf = req.params.cpf;
    const nomeCliente = "Cliente teste Render";
    const cnpjInstituicao = "00000000000191";
    const nomeInstituicao = "Banco Itau S.A.";
    const qualificacao = "TITULAR";

    try {
        // Insere o registro simulado na tabela ccs_externo com todos os campos exigidos
        let resCcs = await pool.query(
            `INSERT INTO ccs_externo 
             (cpf_cnpj_cliente, nome_cliente, cnpj_instituicao, nome_instituicao, data_inicio, qualificacao) 
             VALUES ($1, $2, $3, $4, NOW(), $5) 
             RETURNING id_ccs_externo`,
            [cpf, nomeCliente, cnpjInstituicao, nomeInstituicao, qualificacao]
        );

        res.json({
            sucesso: true,
            mensagem: `Registro injetado com sucesso para o CPF ${cpf}!`,
            id_ccs_externo: resCcs.rows[0].id_ccs_externo
        });
    } catch (err) {
        console.error("Erro no teste:", err);
        res.status(500).json({ erro: err.message });
    }
});

const PORT = process.env.PORT || 3000;

// Redireciona a raiz para a página inicial de login/identificação
app.get('/', (req, res) => {
    // Altere 'index.html' para o nome exato do seu arquivo de login se for diferente
    res.sendFile(path.join(__dirname, '/HTML/index.html')); 
});
app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});