package api.financas.controllers;

import api.financas.services.RegistrationUseCase;
import api.financas.dtos.UserCreateDTO;
import api.financas.dtos.request.LoginRequest;
import api.financas.dtos.request.RegisterRequest;
import api.financas.dtos.response.AuthTokenResponse;
import api.financas.dtos.response.RegisterResponse;
import api.financas.entity.UserEntity;
import api.financas.services.auth.JwtTokenProvider;
import api.financas.services.auth.RefreshTokenService;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import lombok.RequiredArgsConstructor;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {
  private static final String REFRESH_COOKIE_NAME = "refresh_token";
  private static final String AUTH_COOKIE_PATH = "/api/v1/auth";

  private final RegistrationUseCase registrationUseCase;
  private final AuthenticationManager authenticationManager;
  private final JwtTokenProvider jwtTokenProvider;
  private final RefreshTokenService refreshTokenService;

  @PostMapping("/register")
  @ResponseStatus(HttpStatus.CREATED)
  public RegisterResponse signup(@Valid @RequestBody RegisterRequest request) {

    var userData = new UserCreateDTO(
        request.name(),
        request.email(),
        request.password()
    );

    var user = registrationUseCase.execute(userData);

    return new RegisterResponse(user.id());
  }

  @PostMapping("/login")
  @ResponseStatus(HttpStatus.OK)
  public ResponseEntity<AuthTokenResponse> login(@Valid @RequestBody LoginRequest request) {

    UsernamePasswordAuthenticationToken userAndPass = new UsernamePasswordAuthenticationToken(request.email(), request.password());

    Authentication authentication = authenticationManager.authenticate(userAndPass);

    if (!(authentication.getPrincipal() instanceof UserEntity user)) {
      throw new IllegalStateException("Authenticated principal is not a persisted user");
    }

    var tokens = refreshTokenService.issue(user);

    return ResponseEntity.ok()
        .header(HttpHeaders.SET_COOKIE, refreshCookie(tokens))
        .body(tokenResponse(tokens));
  }

  @PostMapping("/refresh")
  public ResponseEntity<?> refresh(
      @CookieValue(name = REFRESH_COOKIE_NAME, required = false) String refreshToken
  ) {
    if (refreshToken == null || refreshToken.isBlank()) {
      return unauthorizedAndClearCookie();
    }

    var tokenAndRefresh = refreshTokenService.rotate(refreshToken);

    if (tokenAndRefresh.isEmpty()) {
      return unauthorizedAndClearCookie();
    }

    return ResponseEntity.ok()
        .header(HttpHeaders.SET_COOKIE, refreshCookie(tokenAndRefresh.get()))
        .body(tokenResponse(tokenAndRefresh.get()));
  }

  @PostMapping("/logout")
  public ResponseEntity<Void> logout(
      @CookieValue(name = REFRESH_COOKIE_NAME, required = false) String refreshToken
  ) {

    refreshTokenService.revoke(refreshToken);

    var cookie = ResponseCookie.from(REFRESH_COOKIE_NAME, "")
        .path(AUTH_COOKIE_PATH)
        .httpOnly(true)
        .secure(true)
        .maxAge(0)
        .sameSite("Strict")
        .build();

    return ResponseEntity.noContent()
        .header(HttpHeaders.SET_COOKIE, cookie.toString())
        .build();
  }

  private AuthTokenResponse tokenResponse(RefreshTokenService.TokenPair tokens) {
    return new AuthTokenResponse(
        tokens.accessToken(),
        "Bearer",
        jwtTokenProvider.getExpirationSeconds()
    );
  }

  private String refreshCookie(RefreshTokenService.TokenPair tokens) {
    return ResponseCookie.from(REFRESH_COOKIE_NAME, tokens.refreshToken())
        .path(AUTH_COOKIE_PATH)
        .httpOnly(true)
        .secure(true)
        .maxAge(tokens.refreshExpiresInSeconds())
        .sameSite("Strict")
        .build()
        .toString();
  }

  private ResponseEntity<Map<String, String>> unauthorizedAndClearCookie() {
    var clearedCookie = ResponseCookie.from(REFRESH_COOKIE_NAME, "")
        .path(AUTH_COOKIE_PATH)
        .httpOnly(true)
        .secure(true)
        .maxAge(0)
        .sameSite("Strict")
        .build();

    return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
        .header(HttpHeaders.SET_COOKIE, clearedCookie.toString())
        .body(Map.of("message", "Refresh token invalido ou expirado"));
  }
}
