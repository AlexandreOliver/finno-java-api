package api.financas.dtos.response;

public record AuthTokenResponse(
    String accessToken,
    String tokenType,
    long expiresIn
) {
}
