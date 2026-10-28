let idControleAtual = null;

// Verifica a cada 3 segundos se há novos registros de abertura de conta
setInterval(async () => {
    const modal = document.getElementById('modalAlerta');
    
    // Se o pop-up já estiver na tela, não dispara outro
    if (modal && modal.style.display === 'flex') return;

    try {
        const resposta = await fetch('http://localhost:3000/api/verificar-notificacoes');
        const dados = await resposta.json();

        if (dados.temAlerta) {
            idControleAtual = dados.alerta.id_controle;
            
            // Injeta o nome da instituição financeira no texto do pop-up
            document.getElementById('textoAlerta').innerText = 
                `Identificamos uma nova tentativa de criação de conta no ${dados.alerta.nome_instituicao} vinculada ao seu CPF/CNPJ. Foi você?`;
            
            // Exibe o modal flutuante por cima da página
            modal.style.display = 'flex';
        }
    } catch (error) {
        console.error("Erro ao consultar notificações:", error);
    }
}, 3000);

// Envia a resposta do usuário (SIM / NAO) de volta para a API
async function responderAlerta(resposta) {
    try {
        const res = await fetch('http://localhost:3000/api/responder-alerta', {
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
                // Se foi o usuário, redireciona para a tela de confirmação/agradecimento
                window.location.href = '/ContaSeguraAI-main/HTML/02-02-FuiEu.html';
            } else {
                // Se NÃO foi o usuário, redireciona para o guia de fraude
                window.location.href = '/ContaSeguraAI-main/HTML/02-01-NaoFuiEu.html';
            }
        }
    } catch (error) {
        console.error("Erro ao enviar resposta:", error);
    }
}

// Função para sumir com o modal e recarregar a tela
function fecharModalApp() {
    document.getElementById('modalAlerta').style.display = 'none';
    window.location.reload();
}