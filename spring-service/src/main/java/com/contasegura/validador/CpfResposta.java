package com.contasegura.validador;

public class CpfResposta {
    private String cpf;
    private boolean valido;
    private String motivo;
    private String mensagemUsuario;

    public CpfResposta(String cpf, boolean valido, String motivo, String mensagemUsuario) {
        this.cpf = cpf;
        this.valido = valido;
        this.motivo = motivo;
        this.mensagemUsuario = mensagemUsuario;
    }

    public String getCpf() {
        return cpf;
    }

    public boolean isValido() {
        return valido;
    }

    public String getMotivo() {
        return motivo;
    }

    public String getMensagemUsuario() {
        return mensagemUsuario;
    }
}