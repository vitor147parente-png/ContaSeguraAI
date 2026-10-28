const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

const pool = new Pool({
    user: 'postgres',
    host: 'localhost',
    database: 'postgres',
    password: '1234',
    port: 5432,
});

app.get('/', (req, res) => {
    res.json({ mensagem: "API do Sistema CCS + Controle rodando!" });
});

// Rota de Polling: A cada ciclo, a API verifica o CCS e alimenta a base de controle
app.get('/api/verificar-notificacoes', async (req, res) => {
    try {
        // 1. Busca novos registros no CCS externo que AINDA NÃO estão na base de controle
        const queryNovos = `
            SELECT * FROM ccs_externo 
            WHERE id NOT IN (SELECT id_ccs_externo FROM controle_verificacao_2fa)
            ORDER BY data_inicio ASC;
        `;
        const novosRegistros = await pool.query(queryNovos);

        // 2. Se encontrou dados novos no CCS, insere automaticamente na nossa base de controle
        for (let conta of novosRegistros.rows) {
            await pool.query(
                `INSERT INTO controle_verificacao_2fa (id_ccs_externo, cpf_cnpj_cliente, nome_instituicao, status_verificacao) 
                 VALUES ($1, $2, $3, 'PENDENTE_CONFIRMACAO_2FA')`,
                [conta.id, conta.cpf_cnpj_cliente, conta.nome_instituicao]
            );
        }

        // 3. Agora busca na base de controle se há algum alerta pendente para exibir no app
        const queryPendente = `
            SELECT * FROM controle_verificacao_2fa 
            WHERE status_verificacao = 'PENDENTE_CONFIRMACAO_2FA' 
            ORDER BY data_criacao DESC 
            LIMIT 1;
        `;
        const pendente = await pool.query(queryPendente);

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

// Rota para o usuário responder no App (Aprovar ou Bloquear)
app.post('/api/responder-alerta', async (req, res) => {
    const { id_controle, resposta } = req.body; // resposta: 'SIM' ou 'NAO'
    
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

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});