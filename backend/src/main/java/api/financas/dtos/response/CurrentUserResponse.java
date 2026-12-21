package api.financas.dtos.response;

import java.util.UUID;

/** Dados do usuário autenticado. Nunca inclui a senha nem o hash dela. */
public record CurrentUserResponse(UUID id, String name, String email) { }
