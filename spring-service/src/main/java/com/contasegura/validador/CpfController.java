package com.contasegura.validador;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
@RequestMapping("/api")
public class CpfController {

    @PostMapping("/validar-cpf")
    public ResponseEntity<CpfResposta> validarCpf(@RequestBody Map<String, String> payload) {
        String cpfRaw = (payload != null) ? payload.get("cpf") : null;
        String digitos = (cpfRaw != null) ? cpfRaw.replaceAll("\\D", "") : "";
        boolean valido = digitos.length() == 11;

        String motivo = valido
                ? "CPF contem 11 digitos numericos"
                : "CPF nao possui 11 digitos numericos (encontrados: " + digitos.length() + ")";

        String mensagemUsuario = valido
                ? "CPF validado com sucesso."
                : "CPF incorreto. Informe um CPF com exatamente 11 digitos numericos e ajuste o campo para continuar.";

        CpfResposta resposta = new CpfResposta(digitos, valido, motivo, mensagemUsuario);
        return ResponseEntity.ok(resposta);
    }
}