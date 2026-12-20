package api.financas;

import api.financas.controllers.AuthController;
import api.financas.dtos.request.LoginRequest;
import api.financas.dtos.response.AuthTokenResponse;
import api.financas.entity.UserEntity;
import api.financas.services.RegistrationUseCase;
import api.financas.services.auth.JwtTokenProvider;
import api.financas.services.auth.RefreshTokenService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;

import java.lang.reflect.Method;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AuthControllerTest {
  @Mock
  private RegistrationUseCase registrationUseCase;

  @Mock
  private AuthenticationManager authenticationManager;

  @Mock
  private JwtTokenProvider jwtTokenProvider;

  @Mock
  private RefreshTokenService refreshTokenService;

  @Mock
  private Authentication authentication;

  private AuthController controller;

  @BeforeEach
  void setUp() {
    controller = new AuthController(
        registrationUseCase,
        authenticationManager,
        jwtTokenProvider,
        refreshTokenService
    );
  }

  @Test
  void loginReturnsRefreshTokenOnlyInScopedHttpOnlyCookie() {
    UserEntity user = new UserEntity();
    when(authenticationManager.authenticate(any(UsernamePasswordAuthenticationToken.class)))
        .thenReturn(authentication);
    when(authentication.getPrincipal()).thenReturn(user);
    when(refreshTokenService.issue(user))
        .thenReturn(new RefreshTokenService.TokenPair("access", "secret-refresh", 1800));
    when(jwtTokenProvider.getExpirationSeconds()).thenReturn(900L);

    ResponseEntity<AuthTokenResponse> response =
        controller.login(new LoginRequest("person@example.com", "password"));

    assertEquals("access", response.getBody().accessToken());
    assertEquals("Bearer", response.getBody().tokenType());
    assertFalse(response.getBody().toString().contains("secret-refresh"));
    String cookie = response.getHeaders().getFirst(HttpHeaders.SET_COOKIE);
    assertNotNull(cookie);
    assertTrue(cookie.contains("secret-refresh"));
    assertTrue(cookie.contains("Path=/api/v1/auth"));
    assertTrue(cookie.contains("Max-Age=1800"));
    assertTrue(cookie.contains("HttpOnly"));
    assertTrue(cookie.contains("Secure"));
    assertTrue(cookie.contains("SameSite=Strict"));
    assertFalse(cookie.contains("Path=/api/v1/auth/refresh"));
  }

  @Test
  void refreshUsesPostAndSetsCookieForRemainingSessionLifetime() {
    when(refreshTokenService.rotate("old-refresh"))
        .thenReturn(Optional.of(new RefreshTokenService.TokenPair("new-access", "new-refresh", 427)));
    when(jwtTokenProvider.getExpirationSeconds()).thenReturn(900L);

    ResponseEntity<?> response = controller.refresh("old-refresh");

    assertEquals(200, response.getStatusCode().value());
    assertInstanceOf(AuthTokenResponse.class, response.getBody());
    AuthTokenResponse body = (AuthTokenResponse) response.getBody();
    assertEquals("new-access", body.accessToken());
    assertFalse(body.toString().contains("new-refresh"));
    String cookie = response.getHeaders().getFirst(HttpHeaders.SET_COOKIE);
    assertTrue(cookie.contains("Path=/api/v1/auth"));
    assertTrue(cookie.contains("Max-Age=427"));
    assertFalse(cookie.contains("Path=/api/v1/auth/refresh"));
    assertPostMapping("refresh");
  }

  @Test
  void logoutRevokesAndClearsCookieWithSamePath() {
    ResponseEntity<Void> response = controller.logout("refresh-token");

    assertEquals(204, response.getStatusCode().value());
    verify(refreshTokenService).revoke("refresh-token");
    String cookie = response.getHeaders().getFirst(HttpHeaders.SET_COOKIE);
    assertNotNull(cookie);
    assertTrue(cookie.contains("Path=/api/v1/auth"));
    assertTrue(cookie.contains("Max-Age=0"));
    assertTrue(cookie.contains("HttpOnly"));
    assertTrue(cookie.contains("Secure"));
    assertTrue(cookie.contains("SameSite=Strict"));
    assertPostMapping("logout");
  }

  @Test
  void refreshWithoutCookieReturnsUnauthorizedAndClearsCookie() {
    ResponseEntity<?> response = controller.refresh(null);

    assertEquals(401, response.getStatusCode().value());
    verifyNoInteractions(refreshTokenService);
    String cookie = response.getHeaders().getFirst(HttpHeaders.SET_COOKIE);
    assertNotNull(cookie);
    assertTrue(cookie.contains("Path=/api/v1/auth"));
    assertTrue(cookie.contains("Max-Age=0"));
  }

  private static void assertPostMapping(String methodName) {
    Method method = java.util.Arrays.stream(AuthController.class.getDeclaredMethods())
        .filter(candidate -> candidate.getName().equals(methodName))
        .findFirst()
        .orElseThrow();
    PostMapping mapping = method.getAnnotation(PostMapping.class);
    assertNotNull(mapping);
    assertArrayEquals(new String[]{"/" + methodName}, mapping.value());
  }
}
