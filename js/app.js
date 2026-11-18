// ContaSegura: solicita localização somente após ação da pessoa usuária.
document.addEventListener('DOMContentLoaded', () => {
  const botao = document.getElementById('allow-location');
  const status = document.getElementById('location-status');
  if (!botao || !status) return;

  botao.addEventListener('click', () => {
    if (!navigator.geolocation) {
      status.textContent = 'Seu navegador não oferece suporte à localização. Use a busca no mapa.';
      return;
    }
    status.textContent = 'Solicitando permissão para acessar sua localização...';
    botao.disabled = true;
    botao.style.opacity = '.7';

    navigator.geolocation.getCurrentPosition(
      ({coords}) => {
        status.textContent = 'Localização encontrada! Abrindo o mapa com delegacias próximas.';
        const url = `https://www.google.com/maps/search/delegacia/@${coords.latitude},${coords.longitude},14z`;
        window.open(url, '_blank', 'noopener');
        botao.disabled = false;
        botao.style.opacity = '1';
      },
      (erro) => {
        const mensagens = {
          1: 'Você não autorizou o acesso à localização. Se preferir, use a busca no mapa.',
          2: 'Não foi possível identificar sua localização. Tente novamente ou use a busca no mapa.',
          3: 'A busca demorou mais que o esperado. Tente novamente.'
        };
        status.textContent = mensagens[erro.code] || 'Ocorreu um erro ao consultar a localização.';
        botao.disabled = false;
        botao.style.opacity = '1';
      },
      {enableHighAccuracy:true, timeout:10000, maximumAge:60000}
    );
  });
});
