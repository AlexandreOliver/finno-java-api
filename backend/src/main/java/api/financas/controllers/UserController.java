package api.financas.controllers;

import api.financas.dtos.response.CurrentUserResponse;
import api.financas.entity.UserEntity;
import api.financas.services.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
public class UserController {
  private final UserService userService;

  /** O usuário dono do access token; sem token válido, a segurança responde {@code 401}. */
  @GetMapping("/me")
  public CurrentUserResponse me(@AuthenticationPrincipal UserEntity user) {
    return userService.toCurrentUser(user);
  }
}
