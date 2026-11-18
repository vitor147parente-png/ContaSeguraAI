const express = require('express');
const { Pool } = require('pg');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(express.json());
app.use(cors());

// Serve os arquivos estáticos (HTML, CSS, JS) diretamente pelo servidor Node
app.use(express.static(path.join(__dirname)));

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

// Rota de Polling filtrada pelo CPF
app.get('/api/verificar-notificacoes', async (req, res) => {
    const cpfLimpo = limparCpf(req.query.cpf);

    if (!cpfLimpo) {
        return res.status(400).json({ temAlerta: false, erro: "CPF não informado" });
    }

    try {
        const queryNovos = `
            SELECT * FROM ccs_externo 
            WHERE id NOT IN (SELECT id_ccs_externo FROM controle_verificacao_2fa)
            ORDER BY data_inicio ASC;
        `;
        const novosRegistros = await pool.query(queryNovos);

        for (let conta of novosRegistros.rows) {
            await pool.query(
                `INSERT INTO controle_verificacao_2fa (id_ccs_externo, cpf_cnpj_cliente, nome_instituicao, status_verificacao) 
                 VALUES ($1, $2, $3, 'PENDENTE_CONFIRMACAO_2FA')`,
                [conta.id, limparCpf(conta.cpf_cnpj_cliente), conta.nome_instituicao]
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



const PORT = process.env.PORT || 3000;

// Redireciona a raiz para a página inicial de login/identificação
app.get('/', (req, res) => {
    // Altere 'index.html' para o nome exato do seu arquivo de login se for diferente
    res.sendFile(path.join(__dirname, '/HTML/index.html')); 
});
app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});