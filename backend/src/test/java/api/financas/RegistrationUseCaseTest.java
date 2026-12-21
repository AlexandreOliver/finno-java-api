package api.financas;

import api.financas.dtos.UserCreateDTO;
import api.financas.entity.UserEntity;
import api.financas.enums.AccountType;
import api.financas.persistence.UserRepository;
import api.financas.services.RegistrationUseCase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class RegistrationUseCaseTest {
  @Mock
  private UserRepository userRepository;

  @Mock
  private PasswordEncoder passwordEncoder;

  @InjectMocks
  private RegistrationUseCase registrationUseCase;

  @BeforeEach
  void setUp() {
    ReflectionTestUtils.setField(registrationUseCase, "defaultNameAccount", "Principal");
  }

  @Test
  void createsDefaultCashLocationForNewUser() {
    when(userRepository.existsByEmail("ana@example.com")).thenReturn(false);
    when(passwordEncoder.encode("senha-segura")).thenReturn("hashed-password");
    when(userRepository.save(any(UserEntity.class)))
        .thenAnswer(invocation -> invocation.getArgument(0));

    registrationUseCase.execute(new UserCreateDTO("Ana", "ana@example.com", "senha-segura"));

    ArgumentCaptor<UserEntity> userCaptor = ArgumentCaptor.forClass(UserEntity.class);
    verify(userRepository).save(userCaptor.capture());
    UserEntity savedUser = userCaptor.getValue();
    var defaultAccount = savedUser.getAccounts().iterator().next();
    assertEquals("Principal", defaultAccount.getLabel());
    assertEquals(AccountType.CASH, defaultAccount.getType());
    assertEquals(0, defaultAccount.getBalance());
    assertEquals(0, defaultAccount.getOpeningBalance());
    assertEquals(java.time.LocalDate.now(java.time.ZoneOffset.UTC), defaultAccount.getOpenedOn());
  }
}
