let idControleAtual = null;
let verificandoNotificacao = false;

function normalizarCpfFront(cpf) {
    return cpf ? String(cpf).replace(/\D/g, '') : '';
}

// Verifica a cada 3 segundos se há novos registros de abertura de conta para o CPF logado
setInterval(async () => {
    if (verificandoNotificacao) return;

    const modal = document.getElementById('modalAlerta');
    const bannerSms = document.getElementById('sms-banner');

    // Se o pop-up ou banner já estiver visível, não faz nova requisição para evitar sobreposição
    const modalAberto = modal && modal.style.display === 'flex';
    const bannerAberto = bannerSms && bannerSms.classList.contains('show');
    if (modalAberto || bannerAberto) return;

    const cpfLimpo = normalizarCpfFront(localStorage.getItem('usuario_cpf'));
    if (cpfLimpo.length !== 11) return;

    verificandoNotificacao = true;

    try {
        const url = `/api/verificar-notificacoes?cpf=${encodeURIComponent(cpfLimpo)}`;
        const resposta = await fetch(url);
        if (!resposta.ok) {
            throw new Error(`HTTP ${resposta.status}`);
        }

        const dados = await resposta.json();

        if (dados.temAlerta && dados.alerta) {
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

            // Abre o modal centralizado imediatamente na tela
            if (modal) {
                modal.style.display = 'flex';
            } else if (bannerSms) {
                bannerSms.classList.add('show');
            }
        }
    } catch (error) {
        console.error("Erro ao consultar notificações:", error);
    } finally {
        verificandoNotificacao = false;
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
    if (!idControleAtual) {
        console.warn("Nenhum id_controle ativo para responder.");
        return;
    }

    try {
        const res = await fetch('/api/responder-alerta', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id_controle: idControleAtual,
                resposta: resposta
            })
        });

        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }

        const resultado = await res.json();
        if (resultado.sucesso) {
            idControleAtual = null;
            if (resposta === 'SIM') {
                window.location.href = '02-02-FuiEu.html';
            } else {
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