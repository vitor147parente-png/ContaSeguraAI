let idControleAtual = null;

// Verifica a cada 3 segundos se há novos registros de abertura de conta para o CPF logado
setInterval(async () => {
    const modal = document.getElementById('modalAlerta');
    const bannerSms = document.getElementById('sms-banner');
    
    // Se o pop-up já estiver aberto, não faz nova requisição para evitar sobreposição
    if (modal && modal.style.display === 'flex') return;

    const cpfUsuario = localStorage.getItem('usuario_cpf');
    if (!cpfUsuario) return;

    try {
        const url = `/api/verificar-notificacoes?cpf=${encodeURIComponent(cpfUsuario)}`;
        const resposta = await fetch(url);
        const dados = await resposta.json();

        if (dados.temAlerta) {
            idControleAtual = dados.alerta.id_controle;
            const nomeInstituicao = dados.alerta.nome_instituicao || 'Instituição Financeira';
            
            // Toca vibração no celular se suportado
            if ("vibrate" in navigator) {
                navigator.vibrate([200, 100, 200, 100, 300]);
            }

            // Atualiza o texto do Banner SMS (caso exista na página)
            const textoMensagem = document.getElementById('sms-mensagem');
            if (textoMensagem) {
                textoMensagem.innerText = `Tentativa de conta detectada no ${nomeInstituicao}. Toque para revisar.`;
            }

            // Atualiza o texto do Modal de Alerta
            const textoModal = document.getElementById('textoAlerta');
            if (textoModal) {
                textoModal.innerText = `Identificamos uma nova tentativa de criação de conta no ${nomeInstituicao} vinculada ao seu CPF. Foi você?`;
            }
            
            // CORREÇÃO: Abre o modal centralizado imediatamente na tela
            if (modal) {
                modal.style.display = 'flex';
            } else if (bannerSms) {
                // Fallback caso o modal não exista: mostra o banner
                bannerSms.classList.add('show');
            }
        }
    } catch (error) {
        console.error("Erro ao consultar notificações:", error);
    }
}, 3000);

// Função acionada caso o usuário clique no Banner SMS
function abrirModalPeloSms() {
    const bannerSms = document.getElementById('sms-banner');
    const modal = document.getElementById('modalAlerta');

    if (bannerSms) bannerSms.classList.remove('show');
    if (modal) modal.style.display = 'flex';
}

// Envia a resposta do usuário (SIM / NAO) de volta para a API
async function responderAlerta(resposta) {
    try {
        const res = await fetch('/api/responder-alerta', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id_controle: idControleAtual,
                resposta: resposta
            })
        });
        
        const resultado = await res.json();
        if (resultado.sucesso) {
            if (resposta === 'SIM') {
                // Caminho relativo seguro para a tela de Sucesso
                window.location.href = '02-02-FuiEu.html';
            } else {
                // Caminho relativo seguro para a tela de Fraude / B.O.
                window.location.href = '02-01-NaoFuiEu.html';
            }
        }
    } catch (error) {
        console.error("Erro ao enviar resposta:", error);
    }
}

function fecharModalApp() {
    const modal = document.getElementById('modalAlerta');
    if (modal) modal.style.display = 'none';
    window.location.reload();
}